import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { fetchCustomers, fetchDevices, fetchInspectionMeta, saveOrgLand } from '../api';
import { LandWahl, type PdLand } from '../LandWahl';
import { lastInspectionByDevice } from '../labels';
import { buildReportHtml, type DeviceRow } from '../report';
import type { Customer } from '../types';
import type { OrgContextData } from '../../lib/orgApi';

export function Report() {
  const { client } = useAppAuth();
  const { data: orgCtx, refresh: orgNeuLaden } = useOrg();
  /** Eben hier gespeichertes Land: gilt sofort und nur so lange, bis die Betriebsdaten neu geladen sind (dann gilt der Server) */
  const [gespeichert, setGespeichert] = useState<{ land: PdLand; stand: OrgContextData } | null>(null);
  const land = gespeichert && gespeichert.stand === orgCtx ? gespeichert.land : orgCtx?.org.land;
  /** Dieses Land geht gerade an den Server. Es ist schon markiert, deshalb wartet „Prüfliste erstellen“ so lange. */
  const [landUnterwegs, setLandUnterwegs] = useState<PdLand | null>(null);
  const [landFehler, setLandFehler] = useState<string | null>(null);
  const [params] = useSearchParams();

  const custState = useAsync<Customer[]>(() => fetchCustomers(client), [client]);

  const [customerId, setCustomerId] = useAusAdresse(params.get('kunde') ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onLand(neu: PdLand) {
    if (!orgCtx || landUnterwegs) return;
    setLandUnterwegs(neu);
    setLandFehler(null);
    try {
      await saveOrgLand(client, orgCtx.org.id, neu);
      setGespeichert({ land: neu, stand: orgCtx });
    } catch (e) {
      setLandFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setLandUnterwegs(null);
      // Auch nach einem Fehler: Ging nur die Antwort verloren, steht das neue Land schon am Server
      orgNeuLaden();
    }
  }

  async function onGenerate() {
    if (!orgCtx || landUnterwegs) return;
    const customer = custState.data?.find((c) => c.id === customerId) ?? null;
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const [devices, meta] = await Promise.all([
          fetchDevices(client, { customerId: customerId || undefined }),
          fetchInspectionMeta(client),
        ]);
        const lastByDevice = lastInspectionByDevice(meta);
        const rows: DeviceRow[] = devices.map((device) => {
          const last = lastByDevice.get(device.id);
          return {
            device,
            lastInspectedAt: last?.inspected_at ?? null,
            lastResult: last?.result ?? null,
          };
        });
        const html = buildReportHtml({ ...orgCtx.org, land: land ?? orgCtx.org.land }, customer, rows);
        return html;
      });
      if (!opened) {
        setError(
          'Der Browser hat das Berichtsfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.',
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Prüflisten-PDF</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Geräteliste mit Prüfstatus je Kunde/Standort — QR-Kennzeichnung,
        Schutzklasse, letzte Prüfung und Fälligkeit auf einen Blick. Die
        Einzelprotokolle je Prüfung erzeugt die App. {pdfSaveHint()}
      </p>

      <LoadGuard state={custState}>
        {(customers) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              Kunde/Standort
              <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Alle Geräte des Betriebs</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            {orgCtx?.role === 'owner' && (
              <LandWahl land={land} unterwegs={landUnterwegs} gesperrt={busy} fehler={landFehler} onWahl={(l) => void onLand(l)} />
            )}
            {error && <div className="error-box">{error}</div>}
            <button className="btn" disabled={busy || !!landUnterwegs} onClick={() => void onGenerate()}>
              {busy ? 'Lade Geräte …' : <><FileDown className="i" aria-hidden /> Prüfliste erstellen</>}
            </button>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
