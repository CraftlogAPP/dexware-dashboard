// „Nachweis automatisch per Mail“ (Auftraggeber-Bericht, 15.12.2026) — Teil der Karte „Kunden-Link“ auf der Objekt-Seite.
// Der Betrieb trägt die Mailadresse des Auftraggebers ein und schaltet ein; dann kommt nach jedem Tag mit Einsatz gegen
// 18 Uhr eine Mail mit den Einsätzen und dem Link zur Nachweis-Seite (eine Sammelmail je Adresse). Gleiche Einstellung,
// gleiche Server-Funktionen und Texte wie in der App (WinterDex mobile/src/components/AuftraggeberBerichtKarte.tsx).
// Nur Inhaber/Verwalter (die Karte blendet sich sonst aus; der Server prüft selbst). Einschalten nur mit Pro (prüft der
// Server; Gratis sieht den Hinweis mit Weg zu „Abo“). Vorschau „So sieht die Mail aus“: die echte Mail-HTML aus
// auftraggeberMail.ts (dieselbe Quelle wie der Versand) in einem abgeschotteten Rahmen (sandbox, keine Skripte).
// Logik + Texte: auftraggeberBericht.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Mail } from 'lucide-react';
import { Modal } from '../components/form';
import { absenderAnzeige, berichtHtml, berichtModell, tagLang, type BerichtModell } from './auftraggeberMail';
import {
  MAX_RUECKLAUF,
  TEXT_ADRESSE,
  TEXT_ADRESSE_ANTWORT,
  TEXT_ADRESSE_AUFTRAGGEBER,
  TEXT_BERICHT_FREISCHALTUNG,
  TEXT_BERICHT_PRO,
  adresseNormal,
  berichtFehler,
  einschaltFrage,
  mailZeile,
  plakette,
  vorschauDaten,
  zustandText,
  type BerichtApi,
  type BerichtStand,
  type VorschauEinsatz,
} from './auftraggeberBericht';

type Phase = 'laden' | 'bereit' | 'fehler' | 'freischaltung';
type Meldung = { tone: 'error' | 'info' | 'pro'; text: string };

export function AuftraggeberBerichtTeil({
  propertyId,
  objektName,
  objektAdresse,
  betrieb,
  zone,
  pro,
  api,
  ops,
  neuLaden,
  onLinkGeaendert,
}: {
  propertyId: string;
  objektName: string;
  objektAdresse?: string | null;
  betrieb: string;
  /** Zeitzone des Betriebs (nachweisZone) — Uhrzeiten in Vorschau und „zuletzt“ */
  zone: string;
  /** Pro für die ANZEIGE (Gratis-Hinweis); einschalten prüft der Server selbst */
  pro: boolean;
  api: BerichtApi;
  /** Einsätze des Objekts (Objekt-Seite) — für die Vorschau mit dem letzten Einsatztag */
  ops?: readonly VorschauEinsatz[];
  /** ändert sich (Kunden-Link erstellt, widerrufen, geändert) → Stand neu laden — ohne Link pausiert die Mail */
  neuLaden?: string;
  /** Einschalten hat einen Kunden-Link erzeugt → Karte lädt den Link neu */
  onLinkGeaendert: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('laden');
  const [stand, setStand] = useState<BerichtStand | null>(null);
  const [email, setEmail] = useState('');
  const [antwortOffen, setAntwortOffen] = useState(false);
  const [antwort, setAntwort] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Meldung | null>(null);
  const [vorschau, setVorschau] = useState<{ modell: BerichtModell; html: string; beispiel: boolean; tag: string } | null>(null);
  const laeuft = useRef(false);

  const uebernehmen = useCallback((s: BerichtStand) => {
    setStand(s);
    setEmail(s.email ?? s.vorschlag ?? '');
    setAntwort(s.antwortAnEigen ? (s.antwortAn ?? '') : '');
  }, []);

  const laden = useCallback(async () => {
    try {
      uebernehmen(await api.stand(propertyId));
      setPhase('bereit');
    } catch (e) {
      setPhase(berichtFehler(e).art === 'freischaltung' ? 'freischaltung' : 'fehler');
    }
  }, [api, propertyId, uebernehmen]);

  useEffect(() => {
    void laden();
  }, [laden, neuLaden]);

  /** Ein Server-Aufruf nach dem anderen; Ergebnis-Satz als Meldung, Fehler als Satz (Pro → Hinweis mit Weg zu „Abo“). */
  const ausfuehren = async (fn: () => Promise<string | null>) => {
    if (laeuft.current) return;
    laeuft.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ tone: 'info', text });
    } catch (e) {
      const f = berichtFehler(e);
      if (f.art === 'freischaltung') setPhase('freischaltung');
      else setMsg({ tone: f.art === 'pro' ? 'pro' : 'error', text: f.message });
      if (f.art === 'abgemeldet' || f.art === 'ruecklauf' || f.art === 'objekt') void laden();
    } finally {
      laeuft.current = false;
      setBusy(false);
    }
  };

  const nachSetzen = (s: BerichtStand, vorher: BerichtStand | null) => {
    uebernehmen(s);
    if (s.link && !vorher?.link) onLinkGeaendert();
  };

  const einschalten = () => {
    const a = adresseNormal(email);
    if (!a) return setMsg({ tone: 'error', text: TEXT_ADRESSE_AUFTRAGGEBER });
    if (!pro) return setMsg({ tone: 'pro', text: TEXT_BERICHT_PRO });
    if (!window.confirm(einschaltFrage(a, objektName))) return;
    void ausfuehren(async () => {
      const vorher = stand;
      nachSetzen(await api.setzen(propertyId, a, true, false), vorher);
      return 'Nachweis per Mail eingeschaltet.';
    });
  };

  const ausschalten = () =>
    void ausfuehren(async () => {
      nachSetzen(await api.setzen(propertyId, adresseNormal(email) ?? stand?.email ?? '', false, false), stand);
      return 'Nachweis per Mail ausgeschaltet.';
    });

  const adresseSpeichern = () => {
    const a = adresseNormal(email);
    if (!a) return setMsg({ tone: 'error', text: TEXT_ADRESSE });
    void ausfuehren(async () => {
      nachSetzen(await api.setzen(propertyId, a, true, false), stand);
      return 'Neue Adresse gespeichert.';
    });
  };

  const erneut = () =>
    void ausfuehren(async () => {
      if (!stand?.email) return null;
      nachSetzen(await api.setzen(propertyId, stand.email, true, true), stand);
      return 'Adresse wieder freigegeben.';
    });

  const antwortSpeichern = () => {
    const leer = !antwort.trim();
    if (!leer && !adresseNormal(antwort)) return setMsg({ tone: 'error', text: TEXT_ADRESSE_ANTWORT });
    void ausfuehren(async () => {
      uebernehmen(await api.antwortAn(propertyId, leer ? '' : antwort));
      setAntwortOffen(false);
      return 'Gespeichert.';
    });
  };

  const vorschauZeigen = () =>
    void ausfuehren(async () => {
      const basis = { betrieb, objekt: objektName, adresse: objektAdresse ?? null, zone, ops: ops ?? [] };
      const erst = vorschauDaten(basis);
      const fotos = erst.ids.length ? await api.fotos(erst.ids).catch(() => ({})) : {};
      const { daten, beispiel, tag } = vorschauDaten({ ...basis, fotos });
      const modell = berichtModell(daten);
      setVorschau({ modell, html: berichtHtml(modell), beispiel, tag });
      return null;
    });

  // ------------------------------------------------------------------------------------------------- Ansicht
  const kopf = (
    <div className="kpi-label">
      <Mail className="i" aria-hidden /> Nachweis automatisch per Mail
    </div>
  );
  const meldung = msg && (
    <div className={msg.tone === 'error' ? 'error-box' : 'info-box'} style={{ marginTop: 10 }} role={msg.tone === 'error' ? 'alert' : 'status'}>
      {msg.text}
      {msg.tone === 'pro' && (
        <>
          {' '}
          <Link to="../abo">Zu Pro</Link>
        </>
      )}
    </div>
  );

  if (phase !== 'bereit' || !stand)
    return (
      <div className="wd-bericht" data-bericht={phase}>
        {kopf}
        {phase === 'laden' ? (
          <div className="muted small" style={{ marginTop: 6 }}>
            Wird geladen …
          </div>
        ) : (
          <div className={phase === 'freischaltung' ? 'info-box' : 'error-box'} style={{ marginTop: 8 }}>
            {phase === 'freischaltung' ? TEXT_BERICHT_FREISCHALTUNG : 'Die Einstellung konnte nicht geladen werden. Ist das Internet an?'}{' '}
            <button type="button" className="btn ghost small" onClick={() => void laden()}>
              Erneut versuchen
            </button>
          </div>
        )}
      </div>
    );

  const s = stand;
  const an = !!s.email && s.an;
  const zustand = zustandText(s);
  const marke = plakette(s);
  const geaendert = an && adresseNormal(email) !== s.email;
  const zeile = mailZeile(s, zone);
  const ohnePro = !pro;

  return (
    <div className="wd-bericht" data-bericht={an ? 'an' : 'aus'}>
      {kopf}
      <p className="muted small" style={{ margin: '6px 0 10px' }}>
        {s.auftraggeber ? `${s.auftraggeber} bekommt` : 'Dein Auftraggeber bekommt'} nach jedem Tag mit Einsatz gegen 18 Uhr den Nachweis per Mail – mit
        Uhrzeit, GPS-Bestätigung und Link zu den Fotos. Ohne Konto, ohne App.
      </p>

      {ohnePro && !an ? (
        <div className="info-box" data-bericht-pro>
          {TEXT_BERICHT_PRO} <Link to="../abo">Zu Pro</Link>
        </div>
      ) : (
        <>
          <label className="checkbox-field" style={{ fontWeight: 650 }}>
            <input type="checkbox" checked={an} disabled={busy} onChange={(ev) => (ev.target.checked ? einschalten() : ausschalten())} />
            Nachweis automatisch schicken
          </label>
          <form
            className="row"
            style={{ gap: 8, alignItems: 'flex-end', marginTop: 8 }}
            onSubmit={(ev) => {
              ev.preventDefault();
              if (geaendert) adresseSpeichern();
            }}
          >
            <label className="field" style={{ margin: 0, flex: '1 1 260px', minWidth: 0 }}>
              Mailadresse des Auftraggebers
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="name@firma.at"
                value={email}
                disabled={busy}
                onChange={(ev) => setEmail(ev.target.value)}
              />
            </label>
            {geaendert && (
              <button type="submit" className="btn small" disabled={busy}>
                Neue Adresse speichern
              </button>
            )}
          </form>
          {!s.email && s.vorschlag && email === s.vorschlag && <div className="muted small" style={{ marginTop: 4 }}>Aus „Kontakt“ des Objekts übernommen – bitte prüfen.</div>}

          {s.email && (
            <div className="row" style={{ gap: 8, marginTop: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }} data-bericht-zustand>
              <span className={`badge${marke.ton === 'muted' ? '' : ` ${marke.ton}`}`}>{marke.text}</span>
              <span className="muted small" style={{ flex: 1, minWidth: 0 }}>
                {zustand.text}
              </span>
            </div>
          )}
          {an && s.status === 'ruecklauf' && s.ruecklaufN < MAX_RUECKLAUF && (
            <button type="button" className="btn ghost small" style={{ marginTop: 8 }} disabled={busy} onClick={erneut}>
              Adresse geprüft – erneut versuchen
            </button>
          )}
          {an && ohnePro && (
            <div className="muted small" style={{ marginTop: 6 }}>
              Ohne WinterDex Pro gehen keine Mails raus, bis Pro wieder aktiv ist. <Link to="../abo">Pro verlängern</Link>
            </div>
          )}
          {zeile && <div className="muted small" style={{ marginTop: 6 }}>{zeile}</div>}
          {an && s.weitereObjekte > 0 && (
            <div className="muted small" style={{ marginTop: 4 }}>
              Gemeinsame Mail mit {s.weitereObjekte === 1 ? '1 weiteren Objekt' : `${s.weitereObjekte} weiteren Objekten`} an diese Adresse.
            </div>
          )}
        </>
      )}

      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        <button type="button" className="btn ghost small" disabled={busy} onClick={vorschauZeigen}>
          <Eye className="i" aria-hidden /> So sieht die Mail aus
        </button>
      </div>

      {(!ohnePro || an) && (
        <div className="small" style={{ marginTop: 10 }} data-bericht-antwort>
          <span className="muted">Antworten deines Auftraggebers gehen an: {s.antwortAn || 'deine Anmelde-Adresse'}</span>{' '}
          {!antwortOffen && (
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => setAntwortOffen(true)}>
              Ändern
            </button>
          )}
          {antwortOffen && (
            <form
              className="row"
              style={{ gap: 8, alignItems: 'flex-end', marginTop: 8 }}
              onSubmit={(ev) => {
                ev.preventDefault();
                antwortSpeichern();
              }}
            >
              <label className="field" style={{ margin: 0, flex: '1 1 260px', minWidth: 0 }}>
                Antworten gehen an (gilt für alle Objekte)
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  spellCheck={false}
                  placeholder={s.antwortAnEigen ? '' : 'leer = deine Anmelde-Adresse'}
                  value={antwort}
                  disabled={busy}
                  autoFocus
                  onChange={(ev) => setAntwort(ev.target.value)}
                />
              </label>
              <button type="submit" className="btn small" disabled={busy}>
                Übernehmen
              </button>
              <button type="button" className="btn ghost small" disabled={busy} onClick={() => setAntwortOffen(false)}>
                Abbrechen
              </button>
            </form>
          )}
        </div>
      )}
      {meldung}
      <p className="muted small" style={{ margin: '10px 0 0' }}>
        Die Mail kommt von Dexware im Namen deines Betriebs. Dein Auftraggeber kann sie mit einem Klick abbestellen – dann kannst du sie nicht wieder einschalten.
      </p>

      {vorschau && (
        <Modal title="So sieht die Mail aus" onClose={() => setVorschau(null)} dirty={false}>
          <div className="wd-bericht-vorschau">
            {vorschau.beispiel ? (
              <div className="info-box" style={{ marginBottom: 10 }}>
                Beispiel – sobald es an diesem Objekt Einsätze gibt, zeigt die Vorschau die echten des letzten Einsatztags.
              </div>
            ) : (
              <div className="muted small" style={{ marginBottom: 10 }}>
                Mit den Einsätzen vom {tagLang(vorschau.tag)} – so käme die Mail am Abend dieses Tages.
              </div>
            )}
            <div className="small" style={{ display: 'grid', gap: 2, marginBottom: 10 }}>
              <div>
                <span className="muted">Von: </span>
                {absenderAnzeige(vorschau.modell.betrieb)}
              </div>
              <div>
                <span className="muted">An: </span>
                {adresseNormal(email) || 'Adresse deines Auftraggebers'}
              </div>
              {s.antwortAn && (
                <div>
                  <span className="muted">Antwort an: </span>
                  {s.antwortAn}
                </div>
              )}
              <div style={{ fontWeight: 650 }}>
                <span className="muted" style={{ fontWeight: 400 }}>
                  Betreff:{' '}
                </span>
                {vorschau.modell.betreff}
              </div>
            </div>
            <iframe
              title="Vorschau der Mail"
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={vorschau.html}
              style={{ width: '100%', height: '62vh', border: '1px solid var(--border)', borderRadius: 12, background: '#fff', display: 'block' }}
            />
            <p className="muted small" style={{ margin: '8px 0 0' }}>
              Links sind in der Vorschau Platzhalter. In der echten Mail führt der Knopf zur Nachweis-Seite dieses Objekts.
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="btn small" onClick={() => setVorschau(null)}>
                Schließen
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
