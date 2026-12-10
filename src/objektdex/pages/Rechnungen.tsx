// Erstellte Rechnungen (je Objekt oder alle) — wie in der App (RechnungenScreen): erneut als PDF öffnen, stornieren
// (Stornorechnung mit eigener Nummer). Rechnungen sind unveränderlich; Ansehen und Storno gehen auch ohne Pro.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileDown, Settings } from 'lucide-react';
import { LoadGuard, useAsync } from '../../components/ui';
import { Modal } from '../../components/form';
import { openReportWindow, openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useOd } from '../context';
import { hintVon } from '../rechnungDaten';
import { geld, tagText, zeitraumText, type GespeicherteRechnung, type RechnungZeile } from '../rechnung/kern';
import { rechnungHtml } from '../rechnung/vorlage';

export function RechnungenSeite() {
  const { role, base, rechnung: api } = useOd();
  const [params] = useSearchParams();
  const propertyId = params.get('objekt') || null;
  const state = useAsync(async () => (api ? api.liste(propertyId) : []), [api, propertyId]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [storno, setStorno] = useState<RechnungZeile | null>(null);
  const [grund, setGrund] = useState('');
  const [stornoLaeuft, setStornoLaeuft] = useState(false);
  const [neuStorno, setNeuStorno] = useState<GespeicherteRechnung | null>(null);

  if (!isOwnerOrAdmin(role)) return <div className="info-box">Rechnungen sehen nur Inhaber und Verwalter des Betriebs.</div>;
  if (!api) return <div className="info-box">Rechnungen sind hier nicht verfügbar.</div>;

  async function oeffnen(r: RechnungZeile) {
    setFehler(null);
    try {
      const offen = await openReportWindowAfter(async () => {
        const x = await api!.laden(r.id);
        return rechnungHtml(x.daten, { pruefcode: x.pruefcode });
      });
      if (!offen) setFehler('Der Browser hat das Druckfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    }
  }

  async function stornieren() {
    if (!storno || stornoLaeuft) return;
    if (grund.trim().length < 3) return setFehler('Bitte kurz angeben, warum storniert wird (z. B. „Stundensatz falsch“).');
    setStornoLaeuft(true);
    setFehler(null);
    try {
      const r = await api!.stornieren(storno.id, grund.trim());
      setStorno(null);
      setGrund('');
      setNeuStorno(r);
      state.reload();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
      if (hintVon(e) === 'rechnung_storno') state.reload();
    } finally {
      setStornoLaeuft(false);
    }
  }

  return (
    <>
      <h1>Rechnungen</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Rechnungen sind unveränderlich. Zum Korrigieren stornieren und neu erstellen. Bitte selbst aufbewahren (je nach Land 7 bis 10 Jahre) — als PDF jederzeit hier.{' '}
        {pdfSaveHint()}
      </p>
      <div className="row" style={{ flexWrap: 'wrap', marginBottom: 12 }}>
        <Link className="btn ghost small" to={`${base}/rechnungen/firmendaten`}>
          <Settings className="i" aria-hidden /> Firmendaten für Rechnungen
        </Link>
        {propertyId && (
          <Link className="btn ghost small" to={`${base}/rechnungen`}>
            Alle Objekte anzeigen
          </Link>
        )}
      </div>
      {fehler && !storno && <div className="error-box">{fehler}</div>}
      {neuStorno && (
        <div className="info-box">
          Stornorechnung {neuStorno.nummer} erstellt. Die Einsätze sind wieder frei und können neu abgerechnet werden. Schick die Stornorechnung auch an den Empfänger.{' '}
          <button
            type="button"
            className="btn small"
            onClick={() => {
              if (!openReportWindow(rechnungHtml(neuStorno.daten, { pruefcode: neuStorno.pruefcode }))) setFehler('Der Browser hat das Druckfenster blockiert. Bitte Pop-ups für diese Seite erlauben.');
            }}
          >
            <FileDown className="i" aria-hidden /> Stornorechnung öffnen
          </button>
        </div>
      )}
      <LoadGuard state={state}>
        {(liste) =>
          liste.length === 0 ? (
            <div className="card empty">
              Noch keine Rechnung. Rechnungen entstehen aus dem <Link to={`${base}/nachweis${propertyId ? `?objekt=${propertyId}` : ''}`}>PDF-Nachweis</Link> eines Objekts: „Als
              Rechnung abrechnen“.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="od-ops">
                <thead>
                  <tr>
                    <th>Nummer</th>
                    <th>Datum</th>
                    <th>Empfänger</th>
                    {!propertyId && <th>Objekt</th>}
                    <th>Zeitraum</th>
                    <th style={{ textAlign: 'right' }}>Betrag</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((r) => {
                    const st = r.art === 'storno';
                    return (
                      <tr key={r.id}>
                        <td className="wrap">
                          <b>
                            {st ? 'Storno ' : ''}
                            {r.nummer}
                          </b>
                          <div className="od-re-badges">
                            {r.storniert_durch && <span className="badge red">storniert durch {r.storniert_durch}</span>}
                            {st && r.storno_von_nummer && <span className="badge">zu Rechnung {r.storno_von_nummer}</span>}
                            {!st && !r.storniert_durch && r.einsaetze_spaeter_storniert > 0 && (
                              <span className="badge amber">
                                {r.einsaetze_spaeter_storniert} {r.einsaetze_spaeter_storniert === 1 ? 'Einsatz' : 'Einsätze'} nachträglich storniert
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="muted">{tagText(r.datum)}</td>
                        <td className="wrap">{r.empfaenger}</td>
                        {!propertyId && <td className="wrap">{r.objekt || '—'}</td>}
                        <td className="muted">{zeitraumText(r.leistung_von, r.leistung_bis)}</td>
                        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }} className={st || r.storniert_durch ? 'muted' : ''}>
                          {r.storniert_durch ? <s>{geld(r.brutto_cent, r.waehrung)}</s> : geld(r.brutto_cent, r.waehrung)}
                        </td>
                        <td>
                          <div className="od-actions" style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                            <button type="button" className="btn ghost small" onClick={() => void oeffnen(r)}>
                              <FileDown className="i" aria-hidden /> PDF
                            </button>
                            {!st && !r.storniert_durch && (
                              <button
                                type="button"
                                className="btn ghost small od-danger"
                                onClick={() => {
                                  setFehler(null);
                                  setGrund('');
                                  setStorno(r);
                                }}
                              >
                                Stornieren …
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>

      {storno && (
        <Modal title={`Rechnung ${storno.nummer} stornieren?`} onClose={() => !stornoLaeuft && setStorno(null)}>
          <p className="muted" style={{ marginTop: 0 }}>
            Es entsteht eine Stornorechnung mit eigener Nummer und negativen Beträgen. Die Rechnung selbst bleibt erhalten; ihre Einsätze sind danach wieder abrechenbar.
          </p>
          <label className="field">
            Grund
            <input value={grund} onChange={(e) => setGrund(e.target.value)} placeholder="z. B. Stundensatz falsch" maxLength={300} />
          </label>
          {fehler && <div className="error-box">{fehler}</div>}
          <div className="od-re-knoepfe">
            <button type="button" className="btn od-re-gefahr" disabled={stornoLaeuft} onClick={() => void stornieren()}>
              {stornoLaeuft ? 'Wird storniert …' : 'Stornorechnung erstellen'}
            </button>
            <button type="button" className="btn ghost" disabled={stornoLaeuft} onClick={() => setStorno(null)}>
              Abbrechen
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
