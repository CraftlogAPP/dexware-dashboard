// Einsatz-Steuerung im Dashboard (Kundenwunsch Gebäudereinigung mit Winterdienst, 06.12.2026) — Karte unter dem Tageskopf
// der Übersicht. Gleiche Regeln und Sätze wie die App:
//   · laufende Anweisungen: Beginn, Objekte, Notiz; Mitarbeiter bestätigen mit „Gesehen“; Inhaber/Verwalter sehen, wer wann
//     bestätigt hat, ob die Benachrichtigung zugestellt wurde, und beenden die Anweisung.
//   · Inhaber/Verwalter: „Einsatz anordnen“ (alle oder Auswahl, jetzt oder ab Uhrzeit, an Zuständige/alle, Notiz),
//     „Zuständigkeit“ (Tabelle Objekte × Mitglieder, Häkchen speichert sofort) und „So entsteht offen“ mit dem Schalter
//     „Nur auf Anweisung freigeben“.
//   · Einsatz-Wecker (10.12.2026): „Handy klingelt“ (zur Einsatzzeit / sofort / nicht wecken) und „An wen?“ zusätzlich
//     „Bestimmte Mitarbeiter“; die Leitung sieht den Stand des Weckers, Empfänger „Dein Handy klingelt um 02:30 Uhr.“
// einsatz_lage wird nur geladen, wenn der Team-Stand laufende Anweisungen meldet (ea) — sonst kein Abruf. Fehlt der
// Server-Nachtrag, zeigt die Karte nichts.
import { useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CircleCheck, Megaphone, TriangleAlert, Users } from 'lucide-react';
import { useAppAuthOptional } from '../auth/AppAuthContext';
import { useAsync, useLiveRefresh } from '../components/ui';
import {
  beginnText,
  beginnVorschlaege,
  einsatzAnordnen,
  einsatzBeenden,
  einsatzBestaetigen,
  empfaengerText,
  fehlerText,
  ladeEinsatzLage,
  ladeFreigabe,
  objekteText,
  offenErklaerung,
  offenZuBestaetigen,
  pushWarnung,
  pushZeile,
  quittungName,
  quittungStand,
  quittungZeile,
  setzeFreigabe,
  teamMitglieder,
  uhr,
  weckenErklaerung,
  weckenWirksam,
  weckerHinweis,
  weckerWarnung,
  weckerZeile,
  zustaendigUmschalten,
  type An,
  type Anweisung,
  type Mitglied,
  type Wecken,
} from './einsatzDaten';
import { kurzName, type Rolle, type TeamStand } from './morgenDaten';
import { ANORDNEN_ID, useAnordnenVorwahl } from './AnordnenSprung';
import { GlaetteVorschlag } from './GlaetteVorschlag';
import { WiederholIntervall } from './WiederholIntervall';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export interface SteuerObjekt {
  id: string;
  name: string;
  zustaendig?: string[] | null;
}

export function EinsatzSteuerung({
  client,
  orgId,
  tz,
  rolle,
  stand,
  neuschnee,
  objekte,
  onStandNeu,
  onObjekteNeu,
}: {
  client: SupabaseClient;
  orgId: string;
  tz: string;
  rolle: Rolle;
  /** Team-Stand (vom Tageskopf, ein Abruf) — null = unbekannt bzw. älterer Server */
  stand: TeamStand | null;
  neuschnee: boolean;
  /** aktive Objekte (null = noch nicht geladen) */
  objekte: ReadonlyArray<SteuerObjekt> | null;
  onStandNeu: () => void;
  onObjekteNeu: () => void;
}) {
  const chef = rolle === 'owner' || rolle === 'admin';
  const uid = useAppAuthOptional()?.session?.user.id ?? null;
  const eaKey = (stand?.ea ?? []).map((e) => e.id).join(',');
  const lage = useAsync(() => (eaKey ? ladeEinsatzLage(client, orgId) : Promise.resolve(null)), [client, orgId, eaKey]);
  // Bestätigungen jede Minute still nachziehen (nur mit laufender Anweisung ein Abruf)
  useLiveRefresh([lage.refresh], 60_000);
  const team = useAsync(() => (chef ? teamMitglieder(client, orgId) : Promise.resolve(null)), [client, orgId, chef]);
  const freigabe = useAsync(() => (chef ? ladeFreigabe(client, orgId) : Promise.resolve(null)), [client, orgId, chef]);

  const [laeuft, setLaeuft] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ text: string; fehler: boolean } | null>(null);
  const meine = useMemo(() => new Set((objekte ?? []).filter((o) => !!uid && !!o.zustaendig?.includes(uid)).map((o) => o.id)), [objekte, uid]);

  const l = lage.data === 'fehlt' ? null : lage.data;
  const anweisungen = l?.a ?? [];
  const mitglieder = team.data && team.data.ok ? team.data.wert : null;
  const nachtragFehlt = lage.data === 'fehlt' || (team.data && !team.data.ok && team.data.fehler === 'fehlt');
  if (nachtragFehlt) return null;
  const fm = freigabe.data ?? stand?.fm ?? false;
  // Inhaber/Verwalter sehen die Steuerung immer — auch allein im Betrieb (Alex 19.12.2026: „Einsatz anordnen“ fehlte)
  const zeigeChef = chef && freigabe.data !== null && !!mitglieder;
  if (!zeigeChef && !anweisungen.length) return null;

  const melde = (text: string, fehler = false) => setMeldung({ text, fehler });
  const gesehen = async (a: Anweisung) => {
    setLaeuft(`ok${a.id}`);
    const r = await einsatzBestaetigen(client, a.id);
    setLaeuft(null);
    if (!r.ok) return melde(fehlerText(r.fehler), true);
    melde($t('wd.EinsatzSteuerung.bestaetigtDieLeitungSieht'));
    lage.refresh();
  };
  const beenden = async (a: Anweisung) => {
    if (!window.confirm($t('wd.EinsatzSteuerung.einsatzBeendenDieObjekte'))) return;
    setLaeuft(`ende${a.id}`);
    const r = await einsatzBeenden(client, a.id);
    setLaeuft(null);
    if (!r.ok) return melde(fehlerText(r.fehler), true);
    melde($t('wd.EinsatzSteuerung.einsatzBeendet'));
    onStandNeu();
    lage.refresh();
  };
  const jetzt = Date.now();

  return (
    <section className="card wd-einsatz" aria-label={$t('wd.EinsatzSteuerung.einsatzSteuerung')}>
      <h2 className="wd-einsatz-titel">
        <Megaphone className="i" aria-hidden />
        {chef ? $t('wd.EinsatzSteuerung.einsatzSteuerung') : $t('wd.EinsatzSteuerung.einsatzAngeordnet')}
      </h2>
      {meldung && (
        <p className={`wd-einsatz-meldung${meldung.fehler ? ' fehler' : ''}`} role="status">
          {meldung.text}
        </p>
      )}
      {anweisungen.map((a) => {
        const muss = offenZuBestaetigen(a);
        const q = chef ? quittungZeile(a) : null;
        const p = chef ? pushZeile(a) : null;
        const w = chef ? weckerZeile(a, jetzt, tz) : null;
        const wHinweis = weckerHinweis(a, jetzt, tz);
        const von = a.ichVon ? $t('wd.EinsatzSteuerung.vonDir') : kurzName(a.von) ? $t('wd.EinsatzSteuerung.von', { kurzName: kurzName(a.von) }) : null;
        return (
          <div key={a.id} className={`wd-einsatz-anw${muss ? ' muss' : ''}`}>
            <div className="wd-einsatz-kopf">
              <strong>{Date.parse(a.ab) <= jetzt ? $t('wd.EinsatzSteuerung.einsatzAngeordnet') : $t('wd.EinsatzSteuerung.einsatzAngekuendigt')}</strong>
              <span>
                {' · '}
                {beginnText(a.ab, jetzt, tz)} · {objekteText(a, meine)}
              </span>
            </div>
            {a.text && <p className="wd-einsatz-notiz">„{a.text}“</p>}
            {von && (
              <p className="muted small">
                {$tj('wd.EinsatzSteuerung.angeordnetUmUhr', { von, uhr: uhr(a.erstelltAt, tz) })}
              </p>
            )}
            {wHinweis && <p className="small wd-einsatz-push">{wHinweis}</p>}
            {muss ? (
              <button className="btn" onClick={() => void gesehen(a)} disabled={laeuft === `ok${a.id}`}>
                <CircleCheck className="i" aria-hidden />
                {$t('wd.EinsatzSteuerung.gesehen')}
              </button>
            ) : a.ichOk ? (
              <p className="wd-einsatz-ok">{$tj('wd.EinsatzSteuerung.gesehenUmUhr', { uhr: uhr(a.ichOk, tz) })}</p>
            ) : null}
            {q && (
              <details className="wd-einsatz-quittung">
                <summary>
                  <Users className="i" aria-hidden />
                  {q}
                </summary>
                <ul>
                  {(a.q ?? []).map((x) => (
                    <li key={x.u}>
                      <span>{quittungName(x)}</span>
                      <span className={x.at ? 'ok' : 'muted'}>{quittungStand(x, tz)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {p && (
              <p className={`small wd-einsatz-push${pushWarnung(a) ? ' warn' : ''}`}>
                {pushWarnung(a) && <TriangleAlert className="i" aria-hidden />}
                {p}
              </p>
            )}
            {w && (
              <p className={`small wd-einsatz-push${weckerWarnung(a) ? ' warn' : ''}`}>
                {weckerWarnung(a) && <TriangleAlert className="i" aria-hidden />}
                {w}
              </p>
            )}
            {chef && (
              <div className="row">
                <button className="btn ghost small" onClick={() => void beenden(a)} disabled={laeuft === `ende${a.id}`}>
                  {$t('wd.EinsatzSteuerung.beenden')}
                </button>
              </div>
            )}
          </div>
        );
      })}
      {zeigeChef && objekte && (
        <>
          <GlaetteVorschlag client={client} orgId={orgId} tz={tz} laeuft={anweisungen.length > 0} />
          <Anordnen
            client={client}
            orgId={orgId}
            tz={tz}
            objekte={objekte}
            zustGenutzt={objekte.some((o) => (o.zustaendig?.length ?? 0) > 0)}
            mitglieder={(mitglieder ?? []).filter((m) => m.u !== uid)}
            fertig={(text) => {
              melde(text);
              onStandNeu();
            }}
          />
          {mitglieder && mitglieder.length >= 2 && (
            <Zustaendigkeit client={client} objekte={objekte} mitglieder={mitglieder} onNeu={onObjekteNeu} />
          )}
          <details className="wd-einsatz-teil">
            <summary>{$t('wd.EinsatzSteuerung.soEntstehtOffenNur')}</summary>
            <ul className="wd-einsatz-erklaerung">
              {offenErklaerung({ freigabe: fm, neuschnee }).map((z) => (
                <li key={z}>{z}</li>
              ))}
            </ul>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={fm}
                disabled={laeuft === 'fg'}
                onChange={(e) =>
                  void (async () => {
                    const an = e.target.checked;
                    const frage = an
                      ? $t('wd.EinsatzSteuerung.nurAufAnweisungFreigeben2')
                      : $t('wd.EinsatzSteuerung.wiederJedenTagOffen');
                    if (!window.confirm(frage)) return;
                    setLaeuft('fg');
                    const r = await setzeFreigabe(client, orgId, an);
                    setLaeuft(null);
                    if (!r.ok) return melde(fehlerText(r.fehler), true);
                    freigabe.refresh();
                    onStandNeu();
                    melde(r.wert ? $t('wd.EinsatzSteuerung.nurAufAnweisungEingeschaltet') : $t('wd.EinsatzSteuerung.jedenTagOffenEingeschaltet'));
                  })()
                }
              />
              {$t('wd.EinsatzSteuerung.nurAufAnweisungFreigeben')}
            </label>
            <WiederholIntervall client={client} orgId={orgId} onNeu={onStandNeu} />
          </details>
        </>
      )}
    </section>
  );
}

function Anordnen({
  client,
  orgId,
  tz,
  objekte,
  zustGenutzt,
  mitglieder,
  fertig,
}: {
  client: SupabaseClient;
  orgId: string;
  tz: string;
  objekte: ReadonlyArray<SteuerObjekt>;
  zustGenutzt: boolean;
  /** Mitglieder zur Auswahl „Bestimmte Mitarbeiter“ (ohne die eigene Person) */
  mitglieder: ReadonlyArray<Mitglied>;
  fertig: (text: string) => void;
}) {
  const [offen, setOffen] = useState(false);
  const [alle, setAlle] = useState(true);
  const [wahl, setWahl] = useState<Set<string>>(new Set());
  const [zeiten, setZeiten] = useState(() => beginnVorschlaege(Date.now(), tz));
  const [zeitIdx, setZeitIdx] = useState(0);
  // Vorwahl von der Objektseite (?anordnen=) bzw. aus dem Glätte-Vorschlag (19.12.2026)
  const vorwahl = useAnordnenVorwahl({
    objekte,
    offen,
    tz,
    auswahl: (id) => {
      setAlle(!id);
      setWahl(new Set(id ? [id] : []));
    },
    oeffnen: () => setOffen(true),
    zeit: (z, i) => {
      setZeiten(z);
      setZeitIdx(i);
    },
  });
  // null = Standard (zur Einsatzzeit, wenn der Beginn mehr als 15 Min. voraus liegt, sonst sofort)
  const [weckenWahl, setWeckenWahl] = useState<Wecken | null>(null);
  const [an, setAn] = useState<An>('zustaendig');
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set());
  const [notiz, setNotiz] = useState('');
  const [sendet, setSendet] = useState(false);
  // Sperre gegen Doppelklick: „sendet“ sperrt den Knopf erst nach dem nächsten Zeichnen — zwei schnelle Klicks ergäben
  // sonst zwei Anweisungen (und zwei Wecker)
  const laeuft = useRef(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const gewaehlt = alle ? objekte : objekte.filter((o) => wahl.has(o.id));
  const ohneZust = gewaehlt.filter((o) => !(o.zustaendig?.length ?? 0)).length;
  const zeit = zeiten[zeitIdx] ?? zeiten[0];
  const wecken = weckenWirksam(weckenWahl, zeit.ab, Date.now());
  // gesendet wird: Bestimmte · Zuständige (nur wenn im Betrieb jemand zugewiesen ist) · sonst alle
  const anSenden: An = an === 'auswahl' ? 'auswahl' : zustGenutzt ? an : 'alle';
  const empfaenger = mitglieder.filter((m) => auswahl.has(m.u)).map((m) => m.u);
  const anText = empfaengerText({ an: anSenden, zust: zustGenutzt, ohneZust, auswahl: empfaenger.length });

  const senden = async () => {
    if (laeuft.current) return;
    if (!gewaehlt.length) return setFehler($t('wd.EinsatzSteuerung.bitteMindestensEinObjekt'));
    if (anSenden === 'auswahl' && !empfaenger.length) return setFehler(fehlerText('keine_empfaenger'));
    laeuft.current = true;
    setSendet(true);
    setFehler(null);
    const r = await einsatzAnordnen(client, orgId, {
      objekte: alle ? null : gewaehlt.map((o) => o.id),
      ab: zeit.ab,
      text: notiz,
      an: anSenden,
      empfaenger: anSenden === 'auswahl' ? empfaenger : null,
      wecken,
    }).finally(() => {
      laeuft.current = false;
    });
    setSendet(false);
    if (!r.ok) return setFehler(fehlerText(r.fehler));
    setNotiz('');
    setOffen(false);
    const weckt = r.wert.wecken === 'einsatzzeit' && r.wert.ab ? $t('wd.EinsatzSteuerung.weckerUmUhr', { uhr: uhr(r.wert.ab, tz) }) : '';
    fertig(
      r.wert.empfaenger
        ? $t('wd.EinsatzSteuerung.angeordnetBenachrichtigt', { empfaenger: r.wert.empfaenger, w: r.wert.empfaenger === 1 ? $t('wd.EinsatzSteuerung.personWird') : $t('wd.EinsatzSteuerung.personenWerden', { '#': r.wert.empfaenger }), weckt })
        : $t('wd.EinsatzSteuerung.angeordnetImTeamIst'),
    );
  };

  return (
    <details
      id={ANORDNEN_ID}
      className="wd-einsatz-teil"
      open={offen}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOffen(o);
        if (o) {
          const z = beginnVorschlaege(Date.now(), tz);
          setZeiten(z);
          setZeitIdx(vorwahl.index(z));
        }
      }}
    >
      <summary>{$t('wd.EinsatzSteuerung.einsatzAnordnen')}</summary>
      <p className="muted small">
        {$t('wd.EinsatzSteuerung.deinTeamBekommtEine')}
      </p>
      <div className="wd-einsatz-form">
        <label className="field">
          {$t('wd.EinsatzSteuerung.wann')}
          <select value={zeitIdx} onChange={(e) => setZeitIdx(Number(e.target.value))}>
            {zeiten.map((z, i) => (
              <option key={z.label} value={i}>
                {z.ab == null ? $t('wd.EinsatzSteuerung.jetzt') : $t('wd.EinsatzSteuerung.abUhr', { label: z.label })}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {$t('wd.EinsatzSteuerung.handyKlingelt')}
          <select value={wecken} onChange={(e) => setWeckenWahl(e.target.value === 'einsatzzeit' || e.target.value === 'nie' ? e.target.value : 'sofort')}>
            {zeit.ab != null && <option value="einsatzzeit">{$tj('wd.EinsatzSteuerung.zurEinsatzzeitUhr', { uhr: uhr(zeit.ab, tz) })}</option>}
            <option value="sofort">{$t('wd.EinsatzSteuerung.sofort')}</option>
            <option value="nie">{$t('wd.EinsatzSteuerung.nichtWecken')}</option>
          </select>
        </label>
        <label className="field">
          {$t('wd.EinsatzSteuerung.anWen')}
          <select value={anSenden} onChange={(e) => setAn(e.target.value === 'alle' || e.target.value === 'auswahl' ? e.target.value : 'zustaendig')}>
            {zustGenutzt && <option value="zustaendig">{$t('wd.EinsatzSteuerung.zustaendigeDerObjekte')}</option>}
            <option value="alle">{$t('wd.EinsatzSteuerung.ganzesTeam')}</option>
            <option value="auswahl">{$t('wd.EinsatzSteuerung.bestimmteMitarbeiter')}</option>
          </select>
        </label>
      </div>
      <p className="muted small">{weckenErklaerung(wecken, zeit.ab, tz)}</p>
      {anSenden === 'auswahl' && (
        <div className="wd-einsatz-auswahl">
          {mitglieder.length ? (
            mitglieder.map((m) => (
              <label key={m.u} className="checkbox-field">
                <input
                  type="checkbox"
                  checked={auswahl.has(m.u)}
                  onChange={() =>
                    setAuswahl((w) => {
                      const n = new Set(w);
                      if (n.has(m.u)) n.delete(m.u);
                      else n.add(m.u);
                      return n;
                    })
                  }
                />
                {m.name}
              </label>
            ))
          ) : (
            <p className="muted small">{$t('wd.EinsatzSteuerung.imTeamIstSonst')}</p>
          )}
        </div>
      )}
      <p className="muted small">{anText}</p>
      <label className="checkbox-field">
        <input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} />
        {$tj('wd.EinsatzSteuerung.alleAktivenObjekte', { length: objekte.length })}
      </label>
      {!alle && (
        <div className="wd-einsatz-auswahl">
          {objekte.map((o) => (
            <label key={o.id} className="checkbox-field">
              <input
                type="checkbox"
                checked={wahl.has(o.id)}
                onChange={() =>
                  setWahl((w) => {
                    const n = new Set(w);
                    if (n.has(o.id)) n.delete(o.id);
                    else n.add(o.id);
                    return n;
                  })
                }
              />
              {o.name}
            </label>
          ))}
        </div>
      )}
      <label className="field">
        {$t('wd.EinsatzSteuerung.notizOptionalStehtNur')}
        <textarea value={notiz} maxLength={300} rows={2} onChange={(e) => setNotiz(e.target.value.slice(0, 300))} placeholder={$t('wd.EinsatzSteuerung.zBEingaengeZuerst')} />
      </label>
      {fehler && <p className="wd-einsatz-meldung fehler">{fehler}</p>}
      <button className="btn" onClick={() => void senden()} disabled={sendet || !gewaehlt.length || (anSenden === 'auswahl' && !empfaenger.length)}>
        <Megaphone className="i" aria-hidden />
        {sendet ? $t('wd.EinsatzSteuerung.wirdAngeordnet') : $t('wd.EinsatzSteuerung.anordnen', { length: gewaehlt.length, w: gewaehlt.length === 1 ? $t('wd.EinsatzSteuerung.objekt') : $t('wd.EinsatzSteuerung.objekte', { '#': gewaehlt.length }), w2: zeit.ab == null ? $t('wd.EinsatzSteuerung.jetzt2') : $t('wd.EinsatzSteuerung.ab', { label: zeit.label }) })}
      </button>
    </details>
  );
}

function Zustaendigkeit({
  client,
  objekte,
  mitglieder,
  onNeu,
}: {
  client: SupabaseClient;
  objekte: ReadonlyArray<SteuerObjekt>;
  mitglieder: ReadonlyArray<{ u: string; name: string }>;
  onNeu: () => void;
}) {
  // Gespeicherte Änderungen sofort zeigen, aber nur bis die Objekte neu geladen sind: Dann ist es ein anderes Objekt mit dem
  // Stand vom Server, auch mit dem, was inzwischen jemand anderes geändert hat.
  const [stand, setStand] = useState<ReadonlyMap<SteuerObjekt, string[]>>(new Map());
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const [fehler, setFehler] = useState<string | null>(null);
  const z = (o: SteuerObjekt) => stand.get(o) ?? o.zustaendig ?? [];
  // Der Reihe nach: Jeder Haken liest die Liste vom Server und schreibt sie zurück, zwei gleichzeitig überschrieben sich
  const reihe = useRef<Promise<void>>(Promise.resolve());
  const umschalten = (o: SteuerObjekt, u: string) => {
    const key = `${o.id}:${u}`;
    const an = !z(o).includes(u);
    setBusy((b) => new Set(b).add(key));
    setFehler(null);
    reihe.current = reihe.current.then(async () => {
      const r = await zustaendigUmschalten(client, o.id, u, an);
      setBusy((b) => new Set([...b].filter((x) => x !== key)));
      if (!r.ok) return setFehler(fehlerText(r.fehler));
      setStand((m) => new Map(m).set(o, r.wert));
      onNeu();
    });
  };
  return (
    <details className="wd-einsatz-teil">
      <summary>{$t('wd.EinsatzSteuerung.zustaendigkeit')}</summary>
      <p className="muted small">
        {$t('wd.EinsatzSteuerung.zustaendigeSehenIhreObjekte')}
      </p>
      {fehler && <p className="wd-einsatz-meldung fehler">{fehler}</p>}
      <div className="table-wrap">
        <table className="wd-einsatz-matrix">
          <thead>
            <tr>
              <th scope="col">{$t('wd.EinsatzSteuerung.objekt')}</th>
              {mitglieder.map((m) => (
                <th key={m.u} scope="col">
                  {m.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {objekte.map((o) => (
              <tr key={o.id}>
                <th scope="row">{o.name}</th>
                {mitglieder.map((m) => (
                  <td key={m.u}>
                    <input
                      type="checkbox"
                      aria-label={$t('wd.EinsatzSteuerung.zustaendigFuer', { name: m.name, name2: o.name })}
                      checked={z(o).includes(m.u)}
                      disabled={busy.has(`${o.id}:${m.u}`)}
                      onChange={() => umschalten(o, m.u)}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
