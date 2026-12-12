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
  zustaendigSetzen,
  type An,
  type Anweisung,
  type Mitglied,
  type Wecken,
} from './einsatzDaten';
import { kurzName, type Rolle, type TeamStand } from './morgenDaten';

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
  const zeigeChef = chef && freigabe.data !== null && !!mitglieder && (mitglieder.length >= 2 || fm || anweisungen.length > 0);
  if (!zeigeChef && !anweisungen.length) return null;

  const melde = (text: string, fehler = false) => setMeldung({ text, fehler });
  const gesehen = async (a: Anweisung) => {
    setLaeuft(`ok${a.id}`);
    const r = await einsatzBestaetigen(client, a.id);
    setLaeuft(null);
    if (!r.ok) return melde(fehlerText(r.fehler), true);
    melde('Bestätigt – die Leitung sieht es.');
    lage.refresh();
  };
  const beenden = async (a: Anweisung) => {
    if (!window.confirm('Einsatz beenden? Die Objekte dieser Anweisung gelten dann nicht mehr als angeordnet. Erledigte Einsätze bleiben im Nachweis.')) return;
    setLaeuft(`ende${a.id}`);
    const r = await einsatzBeenden(client, a.id);
    setLaeuft(null);
    if (!r.ok) return melde(fehlerText(r.fehler), true);
    melde('Einsatz beendet.');
    onStandNeu();
    lage.refresh();
  };
  const jetzt = Date.now();

  return (
    <section className="card wd-einsatz" aria-label="Einsatz-Steuerung">
      <h2 className="wd-einsatz-titel">
        <Megaphone className="i" aria-hidden />
        {chef ? 'Einsatz-Steuerung' : 'Einsatz angeordnet'}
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
        const von = a.ichVon ? 'von dir' : kurzName(a.von) ? `von ${kurzName(a.von)}` : null;
        return (
          <div key={a.id} className={`wd-einsatz-anw${muss ? ' muss' : ''}`}>
            <div className="wd-einsatz-kopf">
              <strong>{Date.parse(a.ab) <= jetzt ? 'Einsatz angeordnet' : 'Einsatz angekündigt'}</strong>
              <span>
                {' · '}
                {beginnText(a.ab, jetzt, tz)} · {objekteText(a, meine)}
              </span>
            </div>
            {a.text && <p className="wd-einsatz-notiz">„{a.text}“</p>}
            {von && (
              <p className="muted small">
                Angeordnet {von} um {uhr(a.erstelltAt, tz)} Uhr
              </p>
            )}
            {wHinweis && <p className="small wd-einsatz-push">{wHinweis}</p>}
            {muss ? (
              <button className="btn" onClick={() => void gesehen(a)} disabled={laeuft === `ok${a.id}`}>
                <CircleCheck className="i" aria-hidden />
                Gesehen
              </button>
            ) : a.ichOk ? (
              <p className="wd-einsatz-ok">Gesehen um {uhr(a.ichOk, tz)} Uhr ✓</p>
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
                  Beenden
                </button>
              </div>
            )}
          </div>
        );
      })}
      {zeigeChef && objekte && (
        <>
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
            <summary>So entsteht „offen“ · Nur auf Anweisung</summary>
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
                      ? 'Nur auf Anweisung freigeben? Ab sofort sind Objekte nur offen, wenn du oder ein Verwalter einen Einsatz anordnet. Alle im Team brauchen dafür die neueste WinterDex-Version.'
                      : 'Wieder jeden Tag offen? Ab sofort gelten alle aktiven Objekte jeden Tag ab 0:00 Uhr als offen, bis ein Einsatz dokumentiert ist.';
                    if (!window.confirm(frage)) return;
                    setLaeuft('fg');
                    const r = await setzeFreigabe(client, orgId, an);
                    setLaeuft(null);
                    if (!r.ok) return melde(fehlerText(r.fehler), true);
                    freigabe.refresh();
                    onStandNeu();
                    melde(r.wert ? 'Nur auf Anweisung – eingeschaltet.' : 'Jeden Tag offen – eingeschaltet.');
                  })()
                }
              />
              Nur auf Anweisung freigeben
            </label>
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
    if (!gewaehlt.length) return setFehler('Bitte mindestens ein Objekt wählen.');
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
    const weckt = r.wert.wecken === 'einsatzzeit' && r.wert.ab ? ` Wecker um ${uhr(r.wert.ab, tz)} Uhr.` : '';
    fertig(
      r.wert.empfaenger
        ? `Angeordnet – ${r.wert.empfaenger} ${r.wert.empfaenger === 1 ? 'Person wird' : 'Personen werden'} benachrichtigt.${weckt}`
        : 'Angeordnet – im Team ist niemand sonst zu benachrichtigen.',
    );
  };

  return (
    <details
      className="wd-einsatz-teil"
      open={offen}
      onToggle={(e) => {
        const o = (e.currentTarget as HTMLDetailsElement).open;
        setOffen(o);
        if (o) {
          setZeiten(beginnVorschlaege(Date.now(), tz));
          setZeitIdx(0);
        }
      }}
    >
      <summary>Einsatz anordnen</summary>
      <p className="muted small">
        Dein Team bekommt eine Mitteilung aufs Handy („Einsatz angeordnet · 5 Objekte · ab 02:30 Uhr“) und bestätigt mit
        „Gesehen“. Unter „Handy klingelt“ legst du fest, ob das Handy sofort, erst zur Einsatzzeit oder gar nicht wie ein
        Wecker klingelt. Namen, Notiz und Objekte stehen nur in der App.
      </p>
      <div className="wd-einsatz-form">
        <label className="field">
          Wann?
          <select value={zeitIdx} onChange={(e) => setZeitIdx(Number(e.target.value))}>
            {zeiten.map((z, i) => (
              <option key={z.label} value={i}>
                {z.ab == null ? 'Jetzt' : `ab ${z.label} Uhr`}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Handy klingelt
          <select value={wecken} onChange={(e) => setWeckenWahl(e.target.value === 'einsatzzeit' || e.target.value === 'nie' ? e.target.value : 'sofort')}>
            {zeit.ab != null && <option value="einsatzzeit">Zur Einsatzzeit ({uhr(zeit.ab, tz)} Uhr)</option>}
            <option value="sofort">Sofort</option>
            <option value="nie">Nicht wecken</option>
          </select>
        </label>
        <label className="field">
          An wen?
          <select value={anSenden} onChange={(e) => setAn(e.target.value === 'alle' || e.target.value === 'auswahl' ? e.target.value : 'zustaendig')}>
            {zustGenutzt && <option value="zustaendig">Zuständige der Objekte</option>}
            <option value="alle">Ganzes Team</option>
            <option value="auswahl">Bestimmte Mitarbeiter</option>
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
            <p className="muted small">Im Team ist sonst noch niemand.</p>
          )}
        </div>
      )}
      <p className="muted small">{anText}</p>
      <label className="checkbox-field">
        <input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} />
        Alle aktiven Objekte ({objekte.length})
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
        Notiz (optional, steht nur in der App)
        <textarea value={notiz} maxLength={300} rows={2} onChange={(e) => setNotiz(e.target.value.slice(0, 300))} placeholder="z. B. Eingänge zuerst, Salz statt Splitt" />
      </label>
      {fehler && <p className="wd-einsatz-meldung fehler">{fehler}</p>}
      <button className="btn" onClick={() => void senden()} disabled={sendet || !gewaehlt.length || (anSenden === 'auswahl' && !empfaenger.length)}>
        <Megaphone className="i" aria-hidden />
        {sendet ? 'Wird angeordnet …' : `Anordnen · ${gewaehlt.length} ${gewaehlt.length === 1 ? 'Objekt' : 'Objekte'} · ${zeit.ab == null ? 'jetzt' : `ab ${zeit.label}`}`}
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
  // gespeicherte Änderungen sofort zeigen (bis die Objekte neu geladen sind)
  const [stand, setStand] = useState<Map<string, string[]>>(new Map());
  const [busy, setBusy] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const z = (o: SteuerObjekt) => stand.get(o.id) ?? o.zustaendig ?? [];
  const umschalten = async (o: SteuerObjekt, u: string) => {
    const alt = z(o);
    const neu = alt.includes(u) ? alt.filter((x) => x !== u) : [...alt, u];
    setBusy(`${o.id}:${u}`);
    setFehler(null);
    const r = await zustaendigSetzen(client, o.id, neu);
    setBusy(null);
    if (!r.ok) return setFehler(fehlerText(r.fehler));
    setStand((m) => new Map(m).set(o.id, r.wert));
    onNeu();
  };
  return (
    <details className="wd-einsatz-teil">
      <summary>Zuständigkeit</summary>
      <p className="muted small">
        Zuständige sehen ihre Objekte in der App unter „Meine“ zuerst, starten „Meine Objekt-Tour“ und bekommen angeordnete Einsätze.
        Mehrere je Objekt sind möglich; Vertretung geht jederzeit – alle sehen und dokumentieren weiterhin alle Objekte.
      </p>
      {fehler && <p className="wd-einsatz-meldung fehler">{fehler}</p>}
      <div className="table-wrap">
        <table className="wd-einsatz-matrix">
          <thead>
            <tr>
              <th scope="col">Objekt</th>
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
                      aria-label={`${m.name} zuständig für ${o.name}`}
                      checked={z(o).includes(m.u)}
                      disabled={busy === `${o.id}:${m.u}`}
                      onChange={() => void umschalten(o, m.u)}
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
