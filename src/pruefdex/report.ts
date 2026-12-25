// Prüfliste (Geräteliste mit Prüfstatus) je Kunde — Ausgabe über
// openReportWindow (src/lib/print.ts) im Browser-Druckdialog.
// Einzelprotokolle je Prüfung erzeugt die App; die Prüfliste ist der
// Dashboard-Mehrwert: alle Geräte eines Kunden mit Fristen auf einen Blick.

import { fmtDate, fmtDateTime } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { berichtLand } from './berichtLand';
import { geraeteStand, skLabel, type GeraeteStand } from './labels';
import {
  RESULT_LABELS,
  type Customer,
  type Device,
  type InspectionResult,
} from './types';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const DUE_TEXT: Record<GeraeteStand, string> = {
  failed: 'NICHT BESTANDEN',
  ok: 'ok',
  soon: 'bald fällig',
  overdue: 'ÜBERFÄLLIG',
  none: 'ungeprüft',
};

export interface DeviceRow {
  device: Device;
  lastInspectedAt: string | null;
  lastResult: InspectionResult | null;
}

export function buildReportHtml(
  org: Org,
  customer: Customer | null,
  rows: DeviceRow[],
): string {
  const { titel, grundlage } = berichtLand(org.land);
  const stand = (r: DeviceRow) => geraeteStand(r.device.next_due_date, r.lastResult);
  const overdue = rows.filter((r) => stand(r) === 'overdue');
  const failed = rows.filter((r) => stand(r) === 'failed');
  const nie = rows.filter((r) => stand(r) === 'none');
  // Kopf nennt nur, was es gibt; „keine überfällig“ nie neben nicht bestandenen (Frist ebenfalls vorbei) oder nie geprüften Geräten
  const offen = [
    failed.length > 0 ? `${failed.length} NICHT BESTANDEN` : '',
    overdue.length > 0 ? `${overdue.length} ÜBERFÄLLIG` : '',
    nie.length > 0 ? `${nie.length} ungeprüft` : '',
  ].filter(Boolean);

  const tableRows = rows
    .map((r) => {
      const { device: d, lastInspectedAt, lastResult } = r;
      const st = stand(r);
      return `<tr class="${st === 'overdue' || st === 'failed' ? 'overdue' : ''}">
        <td>${esc(d.name)}${d.device_type ? `<div class="note">${esc(d.device_type)}</div>` : ''}</td>
        <td class="mono">${esc(d.qr_code ?? '—')}</td>
        <td>${esc(skLabel(d.protection_class))}</td>
        <td>${esc(d.location_note ?? '—')}</td>
        <td>${lastInspectedAt ? fmtDate(lastInspectedAt) : '—'}${
          lastResult ? `<div class="note">${esc(RESULT_LABELS[lastResult])}</div>` : ''
        }</td>
        <td>${d.next_due_date ? fmtDate(d.next_due_date) : '—'} · ${DUE_TEXT[st]}</td>
        <td>alle ${d.interval_months} Monate</td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${titel} — ${esc(customer?.name ?? 'Alle Geräte')}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #1d4ed8; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #eff4fd; border-left: 3px solid #1d4ed8; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9CA2AD; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #e8eefa; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.overdue td { background: #fdf1f0; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .note { font-size: 10.5px; color: #51606f; margin-top: 2px; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9CA2AD; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>${titel}</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  ${
    customer
      ? `<div class="meta">Kunde/Standort: <b>${esc(customer.name)}</b>${
          customer.address ? ` · ${esc(customer.address)}` : ''
        }</div>`
      : '<div class="meta">Alle Geräte des Betriebs</div>'
  }
  <div class="meta">Geräte: ${rows.length} · ${offen.join(' · ') || 'keine überfällig'}</div>
  <div class="legal">${esc(grundlage)}</div>

  <table>
    <thead>
      <tr>
        <th>Gerät</th>
        <th>QR/Etikett</th>
        <th>Schutzklasse</th>
        <th>Standort</th>
        <th>Letzte Prüfung</th>
        <th>Nächste Prüfung</th>
        <th>Intervall</th>
      </tr>
    </thead>
    <tbody>${tableRows || '<tr><td colspan="7">Keine Geräte erfasst.</td></tr>'}</tbody>
  </table>

  <div class="footer">
    <span>Erstellt mit PrüfDex — pruefdex.dexware.app</span>
    <span>Erstellt am ${fmtDateTime(new Date().toISOString())}</span>
  </div>
</body>
</html>`;
}
