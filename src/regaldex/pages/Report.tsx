import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { ohneQuelle } from '../../pruefen/landTexte';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { fmtDate, parseLocalDate, toInputDate } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import {
  fetchDamagesForReport,
  fetchWeiterOffen,
  fetchInspectionsForReport,
  fetchRacks,
  fetchWarehouses,
} from '../api';
import { buildReportHtml } from '../report';
import type { Warehouse } from '../types';
import { fetchOrgPro } from '../../lib/proStand';

export function Report() {
  const { app, client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [params] = useSearchParams();

  const whsState = useAsync<Warehouse[]>(() => fetchWarehouses(client), [client]);

  const [warehouseId, setWarehouseId] = useAusAdresse(params.get('lager') ?? '');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate() {
    if (!orgCtx || !warehouseId || !from || !to) return;
    const warehouse = whsState.data?.find((w) => w.id === warehouseId);
    if (!warehouse) return;
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const fromDate = parseLocalDate(from);
        const toDate = parseLocalDate(to);
        const [inspections, damages, racks, pro, offen] = await Promise.all([
          fetchInspectionsForReport(client, warehouseId, fromDate, toDate),
          fetchDamagesForReport(client, warehouseId, fromDate, toDate),
          fetchRacks(client, warehouseId),
          // Gratis-Betrieb → Wasserzeichen wie im App-PDF (Pro unklar → letzter sicherer Stand, sonst ohne)
          fetchOrgPro(client, app.id),
          // Älteres, das noch offen ist: eigener Abschnitt, und „alle behoben“ nur, wenn es nichts gibt
          fetchWeiterOffen(client, warehouseId, fromDate, toDate),
        ]);
        const periodLabel = `${fmtDate(fromDate.toISOString())} – ${fmtDate(toDate.toISOString())}`;
        const html = buildReportHtml(
          orgCtx.org,
          warehouse,
          inspections,
          damages,
          racks,
          periodLabel,
          pro,
          offen,
        );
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
      <h1>Prüfbericht-PDF</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Prüfbericht Regalinspektion je Lager und Zeitraum —{' '}
        {ohneQuelle(orgCtx?.org.land, 'mit Rechtsgrundlage (DIN EN 15635 / DGUV Information 208-061)')}, Checklisten-Ergebnissen, Regal-Inventar,
        Schadens-Liste im Ampelverfahren, GPS-Stempeln und Foto-Anhang. {pdfSaveHint()}
      </p>

      <LoadGuard state={whsState}>
        {(warehouses) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              Lager
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
              >
                <option value="">— Lager wählen —</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                Von
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                Bis
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
            {error && <div className="error-box">{error}</div>}
            <button
              className="btn"
              disabled={busy || !warehouseId}
              onClick={() => void onGenerate()}
            >
              {busy ? 'Lade Inspektionen & Fotos …' : <><FileDown className="i" aria-hidden /> Prüfbericht erstellen</>}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              Bei vielen Beweisfotos kann das Laden einen Moment dauern — die Fotos
              werden vollständig in den Bericht eingebettet.
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
