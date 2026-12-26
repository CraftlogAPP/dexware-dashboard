// Firmendaten für Rechnungen — wie in der App (RechnungEinrichtungScreen): einmal beim ersten „Als Rechnung abrechnen“,
// danach unter Rechnungen → Firmendaten. Vorbelegt aus dem Betrieb. Nur Inhaber/Verwalter; gespeichert wird am Server.
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useOd } from '../context';
import { hintVon } from '../rechnungDaten';
import { einrichtungMitStandard, ibanGueltig, LAND, landOf, nummerLesen, RUNDUNG_MINUTEN, rundungText, type Einrichtung, type EinrichtungDaten } from '../rechnung/kern';

const ZIELE = [0, 7, 14, 30];

export function RechnungEinrichtungSeite() {
  const { role, base, rechnung: api } = useOd();
  const [params] = useSearchParams();
  const nav = useNavigate();
  // weiter = Abfrage der Rechnungsseite (objekt, von, bis) — nach dem Speichern geht es dorthin zurück
  const weiterRoh = params.get('weiter') ?? '';
  const weiter = /^objekt=[0-9a-f-]+&von=\d{4}-\d{2}-\d{2}&bis=\d{4}-\d{2}-\d{2}$/i.test(weiterRoh) ? weiterRoh : '';

  const [e, setE] = useState<Einrichtung | null>(null);
  const [d, setD] = useState<EinrichtungDaten | null>(null);
  const [nummer, setNummer] = useState('');
  const [ladeFehler, setLadeFehler] = useState<unknown>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [gespeichert, setGespeichert] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const geladen = useRef(false);

  useEffect(() => {
    if (!api || !isOwnerOrAdmin(role)) return;
    let alive = true;
    api
      .einrichtung()
      .then((x) => {
        if (!alive) return;
        setE(x);
        setLadeFehler(null);
        if (!geladen.current) {
          geladen.current = true;
          setD(einrichtungMitStandard(x));
          setNummer(x.naechste_nummer);
        }
      })
      .catch((err) => alive && setLadeFehler(err));
    return () => {
      alive = false;
    };
  }, [api, role, tick]);

  if (!isOwnerOrAdmin(role)) return <div className="info-box">Firmendaten für Rechnungen pflegen nur Inhaber und Verwalter des Betriebs.</div>;
  if (!api) return <div className="info-box">Rechnungen sind hier nicht verfügbar.</div>;
  if (ladeFehler && !e) {
    const h = hintVon(ladeFehler);
    return (
      <div className={h === 'rechnung_rolle' || h === 'rechnung_fehlt' ? 'info-box' : 'error-box'}>
        {ladeFehler instanceof Error ? ladeFehler.message : String(ladeFehler)}{' '}
        {h !== 'rechnung_rolle' && h !== 'rechnung_fehlt' && (
          <button className="btn ghost small" onClick={() => setTick((t) => t + 1)}>
            Erneut versuchen
          </button>
        )}
      </div>
    );
  }
  if (!e || !d) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }

  const land = landOf(e.land);
  const regeln = LAND[land];
  const set = <K extends keyof EinrichtungDaten>(k: K, v: EinrichtungDaten[K]) => {
    setD((x) => (x ? { ...x, [k]: v } : x));
    setGespeichert(false);
  };
  const ibanFalsch = !!d.iban.trim() && !ibanGueltig(d.iban);
  const nummerGeaendert = nummer.trim() !== e.naechste_nummer;
  const jahr = new Date().getFullYear();
  const nummerFehler = nummerGeaendert
    ? (() => {
        const r = nummerLesen(nummer, jahr);
        return typeof r === 'string' ? r : null;
      })()
    : null;
  // DE: Steuernummer/USt-IdNr. auch für Kleinunternehmer (§ 34a UStDV); CH: MWST-Nummer nur wenn MWST-pflichtig
  const steuerFehlt = (land === 'DE' && !d.steuernummer.trim() && !d.uid.trim()) || (land === 'CH' && !d.kleinunternehmer && !d.uid.trim());

  async function speichern() {
    if (busy || !d) return;
    setFehler(null);
    if (!d.name.trim()) return setFehler('Bitte den Namen deines Betriebs eintragen — so steht er auf der Rechnung.');
    if (!/\d{4,5}/.test(d.anschrift)) return setFehler('Bitte Straße, PLZ und Ort eintragen — die Anschrift ist Pflicht auf jeder Rechnung.');
    if (ibanFalsch) return setFehler('Die IBAN stimmt nicht (Prüfziffer passt nicht). Bitte noch einmal vergleichen.');
    if (nummerFehler) return setFehler(nummerFehler);
    setBusy(true);
    try {
      const neu = await api!.einrichtungSpeichern(d, nummerGeaendert ? nummer.trim() : null);
      setE(neu);
      setNummer(neu.naechste_nummer);
      if (weiter) nav(`${base}/rechnung?${weiter}`, { replace: true });
      else setGespeichert(true);
    } catch (err) {
      setFehler(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Firmendaten für Rechnungen</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {e.eingerichtet
          ? 'Gilt für alle neuen Rechnungen deines Betriebs — in der App und hier. Schon erstellte Rechnungen bleiben unverändert.'
          : 'Nur einmal nötig — danach entsteht jede Rechnung mit wenigen Klicks. Ändern kannst du alles später unter Rechnungen → Firmendaten.'}
      </p>
      <div className="od-re-raster">
        <div>
          <section className="card od-re-karte">
            <h2>Absender</h2>
            <label className="field">
              Firmenname
              <input value={d.name} onChange={(ev) => set('name', ev.target.value)} placeholder="z. B. Hausmeisterservice Huber" maxLength={120} />
            </label>
            <label className="field">
              Anschrift (Straße, PLZ Ort)
              <textarea value={d.anschrift} onChange={(ev) => set('anschrift', ev.target.value)} placeholder={'Gartenstraße 5\n85221 Dachau'} rows={3} maxLength={300} />
            </label>
            <div className="od-re-zwei">
              <label className="field">
                Telefon (optional)
                <input value={d.telefon} onChange={(ev) => set('telefon', ev.target.value)} type="tel" maxLength={60} />
              </label>
              <label className="field">
                E-Mail (optional)
                <input value={d.email} onChange={(ev) => set('email', ev.target.value)} type="email" maxLength={120} />
              </label>
            </div>
          </section>

          <section className="card od-re-karte">
            <h2>Umsatzsteuer</h2>
            <div className="od-chips" style={{ marginBottom: 12 }}>
              <button type="button" className={`od-chip ${!d.kleinunternehmer ? 'on' : ''}`} onClick={() => set('kleinunternehmer', false)}>
                Mit {regeln.steuerKurz} ({String(regeln.satzBp / 100).replace('.', ',')} %)
              </button>
              <button type="button" className={`od-chip ${d.kleinunternehmer ? 'on' : ''}`} onClick={() => set('kleinunternehmer', true)}>
                {land === 'CH' ? 'Nicht MWST-pflichtig' : 'Kleinunternehmer'}
              </button>
            </div>
            {d.kleinunternehmer && (
              <p className="small muted">
                {regeln.kleinText ? `Auf der Rechnung steht dann: „${regeln.kleinText}“` : `Auf der Rechnung wird dann keine ${regeln.steuerKurz} ausgewiesen.`}
              </p>
            )}
            {land !== 'CH' && (
              <label className="field">
                {land === 'AT' ? 'Steuernummer (optional)' : 'Steuernummer'}
                <input value={d.steuernummer} onChange={(ev) => set('steuernummer', ev.target.value)} placeholder={land === 'AT' ? 'z. B. 12 345/6789' : 'z. B. 107/123/45678'} maxLength={40} />
              </label>
            )}
            <label className="field">
              {land === 'DE' ? 'USt-IdNr. (falls vorhanden)' : land === 'AT' ? 'UID-Nummer' : 'MWST-Nummer'}
              <input
                value={d.uid}
                onChange={(ev) => set('uid', ev.target.value)}
                placeholder={land === 'DE' ? 'DE123456789' : land === 'AT' ? 'ATU12345678' : 'CHE-123.456.789 MWST'}
                maxLength={40}
              />
            </label>
            {steuerFehlt && <div className="od-re-warn">{land === 'DE' ? 'Pflicht auf jeder Rechnung: Steuernummer oder USt-IdNr.' : 'Pflicht auf jeder Rechnung: deine MWST-Nummer.'}</div>}
            {land === 'AT' && !d.kleinunternehmer && !d.uid.trim() && <p className="small muted">Die UID-Nummer ist auf Rechnungen über 400 € brutto Pflicht.</p>}
          </section>

          <section className="card od-re-karte">
            <h2>Bankverbindung</h2>
            <label className="field">
              IBAN
              <input
                value={d.iban}
                onChange={(ev) => set('iban', ev.target.value.toUpperCase())}
                placeholder={land === 'CH' ? 'CH93 0076 2011 6238 5295 7' : land === 'AT' ? 'AT61 1904 3002 3457 3201' : 'DE89 3704 0044 0532 0130 00'}
                maxLength={42}
                spellCheck={false}
                aria-invalid={ibanFalsch}
              />
            </label>
            {ibanFalsch && <div className="error-box">Diese IBAN stimmt nicht (Prüfziffer). Bitte noch einmal vergleichen.</div>}
            <div className="od-re-zwei">
              <label className="field">
                BIC (optional)
                <input value={d.bic} onChange={(ev) => set('bic', ev.target.value.toUpperCase())} maxLength={15} spellCheck={false} />
              </label>
              <label className="field">
                Bank (optional)
                <input value={d.bank} onChange={(ev) => set('bank', ev.target.value)} maxLength={80} />
              </label>
            </div>
            {land !== 'CH' && (
              <p className="small muted">Mit IBAN druckt die Rechnung einen QR-Code: Der Kunde scannt ihn mit der Banking-App — Betrag und Rechnungsnummer sind schon ausgefüllt.</p>
            )}
          </section>
        </div>

        <div>
          <section className="card od-re-karte">
            <h2>Zahlungsziel</h2>
            <div className="od-chips">
              {ZIELE.map((z) => (
                <button key={z} type="button" className={`od-chip ${d.zahlungsziel_tage === z ? 'on' : ''}`} onClick={() => set('zahlungsziel_tage', z)}>
                  {z === 0 ? 'Sofort' : `${z} Tage`}
                </button>
              ))}
            </div>
          </section>

          <section className="card od-re-karte">
            <h2>Nächste Rechnungsnummer</h2>
            <label className="field">
              Nummer der nächsten Rechnung
              <input
                value={nummer}
                onChange={(ev) => {
                  setNummer(ev.target.value);
                  setGespeichert(false);
                }}
                maxLength={30}
                spellCheck={false}
                aria-invalid={!!nummerFehler}
              />
              <span className="field-hint">
                {e.anzahl > 0
                  ? 'Danach wird fortlaufend weitergezählt. Steht das Jahr in der Nummer, beginnt jedes Jahr wieder bei 1. Eine schon vergebene Nummer ist nicht möglich.'
                  : `Wenn du schon Rechnungen geschrieben hast: hier mit der nächsten freien Nummer weitermachen, z. B. ${jahr}-0042 oder RE-118. Steht das Jahr in der Nummer, beginnt jedes Jahr wieder bei 1.`}
              </span>
            </label>
            {nummerFehler && <div className="error-box">{nummerFehler}</div>}
          </section>

          <section className="card od-re-karte">
            <h2>Abrechnung nach Stunden</h2>
            <p className="small muted" style={{ marginTop: 0 }}>
              Dokumentierte Zeit je Einsatz: {rundungText(d.rundung_min)}
            </p>
            <div className="od-chips">
              {RUNDUNG_MINUTEN.map((m) => (
                <button key={m} type="button" className={`od-chip ${d.rundung_min === m ? 'on' : ''}`} onClick={() => set('rundung_min', m)}>
                  {m === 1 ? 'genau' : m === 60 ? 'volle Std.' : `${m} Min.`}
                </button>
              ))}
            </div>
            <p className="small muted">
              Standard: auf 15 Minuten aufrunden (je Einsatz) — die Zeit läuft vom Öffnen bis zum Speichern des Einsatzes. Die genaue Zeit steht immer in der Anlage.
            </p>
            {land === 'DE' && (
              <>
                <b className="small">Arbeitskosten (§ 35a EStG)</b>
                <div className="od-chips">
                  <button type="button" className={`od-chip ${d.arbeitskosten ? 'on' : ''}`} onClick={() => set('arbeitskosten', true)}>
                    Ausweisen
                  </button>
                  <button type="button" className={`od-chip ${!d.arbeitskosten ? 'on' : ''}`} onClick={() => set('arbeitskosten', false)}>
                    Nicht ausweisen
                  </button>
                </div>
                <p className="small muted">
                  Jede Position wird als Arbeitskosten oder Material/Sonstiges gekennzeichnet, die enthaltenen Arbeitskosten stehen unter den Summen — die
                  Hausverwaltung braucht sie für die Nebenkostenabrechnung.
                </p>
              </>
            )}
          </section>

          <section className="card od-re-karte">
            <h2>Fußzeile (optional)</h2>
            <label className="field">
              Fußzeile
              <textarea
                value={d.fusszeile}
                onChange={(ev) => set('fusszeile', ev.target.value)}
                placeholder={land === 'AT' ? 'Inhaber: Sepp Huber · FN 123456a, LG Graz' : 'Inhaber: Sepp Huber · Amtsgericht München HRB 12345'}
                rows={2}
                maxLength={400}
              />
            </label>
            <label className="field">
              Kontoinhaber (falls anders als Firmenname)
              <input value={d.kontoinhaber} onChange={(ev) => set('kontoinhaber', ev.target.value)} maxLength={120} />
            </label>
          </section>
        </div>
      </div>

      <p className="small muted">
        Bitte vor dem Versand prüfen. Keine Steuerberatung. Rechnungen musst du selbst aufbewahren (je nach Land 7 bis 10 Jahre) — als PDF jederzeit unter Rechnungen abrufbar.
      </p>
      {fehler && <div className="error-box">{fehler}</div>}
      {gespeichert && <div className="info-box confirm-ok">Gespeichert. Gilt ab der nächsten Rechnung.</div>}
      <div className="od-re-knoepfe">
        <button type="button" className="btn" disabled={busy} onClick={() => void speichern()}>
          {busy ? 'Wird gespeichert …' : weiter ? 'Speichern und weiter zur Rechnung' : 'Speichern'}
        </button>
        {weiter ? (
          <Link className="btn ghost" to={`${base}/nachweis`}>
            Abbrechen
          </Link>
        ) : (
          <Link className="btn ghost" to={`${base}/rechnungen`}>
            Erstellte Rechnungen ansehen
          </Link>
        )}
      </div>
    </>
  );
}
