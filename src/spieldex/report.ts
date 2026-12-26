// Spielplatz-Kontrollbuch — HTML-Aufbau nach dem Muster von mobile/src/pdf/report.ts,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { fmtDateTime } from '../lib/format';
import { gpsProofHtml, gpsProofNote, proofStampHtml } from '../lib/gpsProof';
import type { Org } from '../lib/orgApi';
import { checklistSummary } from './labels';
import {
  INSPECTION_LABELS,
  LEGAL_BASIS,
  SEVERITY_LABELS,
  type Defect,
  type DefectWithPhotos,
  type Equipment,
  type InspectionWithPhotos,
  type Playground,
} from './types';
import { isSafeImgSrc } from '../lib/imgSrc';
import { istDach } from '../pruefen/abstand';
import { rechtssatzLand } from '../pruefen/berichtLand';
import { altePruefungText } from '../pruefen/ohneEintrag';
import { sonstNichtsOffen, weiterOffenHtml, type WeiterOffen } from '../pruefen/weiterOffen';
import type { InspMeta } from './api';
import { wasserzeichenHtml } from '../pruefen/wasserzeichen';
import { RECHT } from './recht';
import { SPIELDEX_VOR_ORT } from './vorOrt';

/** Name der Norm je Land wie im PDF der App; in anderen Ländern nur die Europanorm. */
const NORM_7: Readonly<Record<string, string>> = { DE: 'DIN EN 1176-7', AT: 'ÖNORM EN 1176-7', CH: 'SN EN 1176-7' };

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Bildquelle (Unterschrift kommt roh aus der DB): nur data:image/… oder https://, maskiert — sonst nichts. */
function imgSrc(u: string | null | undefined): string {
  if (!u) return '';
  return isSafeImgSrc(u) ? esc(u) : '';
}

function inspectionRow(i: InspectionWithPhotos): string {
  const storno = i.canceled
    ? `<div class="storno">STORNIERT: ${esc(i.cancel_reason ?? '')}${
        i.canceled_at ? ` (${fmtDateTime(i.canceled_at)})` : ''
      }</div>`
    : '';
  return `<tr class="${i.canceled ? 'canceled' : ''}">
    <td>${fmtDateTime(i.started_at)}${proofStampHtml(i, fmtDateTime)}</td>
    <td>${esc(INSPECTION_LABELS[i.type])}${storno}</td>
    <td>${esc(checklistSummary(i.checklist))}${
      i.notes ? `<div class="note">Notiz: ${esc(i.notes)}</div>` : ''
    }${i.ohneEintrag ? `<div class="open">${esc(altePruefungText(SPIELDEX_VOR_ORT))}</div>` : ''}</td>
    <td class="small">${gpsProofHtml(i, 'Spielplatz')}</td>
    <td>${esc(i.inspector_name ?? '—')}</td>
    <td>${i.photo_urls.length || '—'}</td>
  </tr>`;
}

function defectRow(d: Defect, equipment: Equipment[]): string {
  const where = d.equipment_id
    ? (equipment.find((e) => e.id === d.equipment_id)?.name ?? 'Gerät')
    : 'Fläche allgemein';
  const resolution =
    d.status === 'resolved'
      ? `<div class="resolved">✓ Behoben${d.resolved_at ? ` ${fmtDateTime(d.resolved_at)}` : ''}${
          d.resolver_name ? ` von ${esc(d.resolver_name)}` : ''
        }${d.resolution_note ? ` — ${esc(d.resolution_note)}` : ''}</div>`
      : '<div class="open">OFFEN</div>';
  return `<tr>
    <td>${fmtDateTime(d.created_at)}</td>
    <td>${esc(d.title)}${d.description ? `<div class="note">${esc(d.description)}</div>` : ''}${resolution}</td>
    <td>${esc(where)}${equipment.find((x) => x.id === d.equipment_id)?.retired ? '<div class="note">abgebaut</div>' : ''}${d.equipment_blocked ? '<div class="storno">Gerät gesperrt</div>' : ''}</td>
    <td>${esc(SEVERITY_LABELS[d.severity])}</td>
    <td>${esc(d.reporter_name ?? '—')}</td>
  </tr>`;
}

function photoAppendix(
  inspections: InspectionWithPhotos[],
  defects: DefectWithPhotos[],
): string {
  const blocks: string[] = [];
  for (const i of inspections) {
    if (i.photo_urls.length === 0) continue;
    blocks.push(`<div class="photo-group">
      <h3>${fmtDateTime(i.started_at)} — ${esc(INSPECTION_LABELS[i.type])}${
        i.canceled ? ' (STORNIERT)' : ''
      }</h3>
      <div class="photos">
        ${i.photo_urls.filter(isSafeImgSrc).map((src, n) => `<img src="${esc(src)}" alt="Beweisfoto ${n + 1}">`).join('')}
      </div>
    </div>`);
  }
  for (const d of defects) {
    const photos = [...d.photo_urls, ...d.resolution_photo_urls];
    if (photos.length === 0) continue;
    blocks.push(`<div class="photo-group">
      <h3>Mangel: ${esc(d.title)} (${fmtDateTime(d.created_at)})</h3>
      <div class="photos">
        ${photos.filter(isSafeImgSrc).map((src, n) => `<img src="${esc(src)}" alt="Mangelfoto ${n + 1}">`).join('')}
      </div>
    </div>`);
  }
  return blocks.length ? `<h2>Anhang: Beweisfotos</h2>${blocks.join('')}` : '';
}

export function buildReportHtml(
  org: Org,
  playground: Playground,
  inspections: InspectionWithPhotos[],
  defects: DefectWithPhotos[],
  equipment: Equipment[],
  periodLabel: string,
  /** Gratis-Betrieb: Wasserzeichen „Erstellt mit SpielDex Free“ wie im App-PDF (Standard Pro = ohne) */
  pro = true,
  /** Was außerhalb des Zeitraums offen ist (fetchWeiterOffen). Fehlt die Angabe, steht nirgends „alle behoben“. */
  offen?: WeiterOffen<Defect, InspMeta>,
): string {
  const rows = inspections.map(inspectionRow).join('');
  const active = inspections.filter((i) => !i.canceled).length;
  const openCount = defects.filter((d) => d.status === 'open').length;

  const activeEquipment = equipment.filter((e) => !e.retired);
  const inventory =
    activeEquipment.length > 0
      ? `<div class="meta"><b>Geräte-Inventar:</b> ${activeEquipment
          .map(
            (e) =>
              `${esc(e.name)} (${esc(e.category)}${
                e.install_year ? `, Bj. ${esc(e.install_year)}` : ''
              })`,
          )
          .join(' · ')}</div>`
      : '';

  const kopf = `<thead><tr>
      <th>Gemeldet</th><th>Mangel / Behebung</th><th>Ort / Gerät</th><th>Schweregrad</th><th>Gemeldet von</th>
    </tr></thead>`;
  const defectTable =
    defects.length > 0
      ? `<h2>Mängel im Zeitraum (${defects.length}${
          openCount > 0 ? `, davon ${openCount} offen` : inspections.some((i) => i.ohneEintrag) || !sonstNichtsOffen(offen) ? '' : ', alle behoben'
        })</h2>
  <table>
    ${kopf}
    <tbody>${defects.map((d) => defectRow(d, equipment)).join('')}</tbody>
  </table>`
      : '';
  const frueher = weiterOffenHtml(offen, {
    kopf,
    zeile: (d) => defectRow(d, equipment),
    teil: () => 'Fläche allgemein',
    datum: fmtDateTime,
    satz: esc(altePruefungText(SPIELDEX_VOR_ORT)),
  });

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Spielplatz-Kontrollbuch — ${esc(playground.name)}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #b23c31; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #fdf2f0; border-left: 3px solid #ea5a47; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #AC9D99; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #faeae6; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #8a97a3; background: #fafbfc; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .note { font-size: 10.5px; color: #51606f; margin-top: 2px; }
  .storno { color: #dc2626; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .open { color: #d97706; font-size: 10.5px; font-weight: 800; margin-top: 2px; }
  .resolved { color: #16a34a; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photos img { width: 180px; border: 1.5px solid #AC9D99; border-radius: 4px; }
  .photo-group { break-inside: avoid; }
  .sign { margin-top: 18px; page-break-inside: avoid; font-size: 11px; }
    .sig-grid { display: flex; flex-wrap: wrap; gap: 14px 28px; margin-top: 20px; }
    .sig { width: 46%; }
    .sig-line { border-bottom: 1px solid #333; height: 30px; }
    .sig-img { display: block; height: 46px; max-width: 220px; object-fit: contain; margin-bottom: -34px; }
    .sig-label { font-size: 10px; color: #555; margin-top: 3px; }
    .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #AC9D99; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  ${wasserzeichenHtml('spieldex', 'SpielDex', pro)}
  <h1>Spielplatz-Kontrollbuch</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  <div class="meta">Spielplatz: <b>${esc(playground.name)}</b> · ${esc(playground.address)}</div>
  ${
    playground.operator_name
      ? `<div class="meta">Betreiber/Auftraggeber: ${esc(playground.operator_name)}</div>`
      : ''
  }
  <div class="meta">Zeitraum: ${esc(periodLabel)} · Kontrollen: ${active}${
    inspections.length !== active
      ? ` (zzgl. ${inspections.length - active} stornierte Einträge, gekennzeichnet)`
      : ''
  }</div>
  ${inventory}
  <div class="legal">${rechtssatzLand(LEGAL_BASIS, RECHT, org.land, esc)}</div>

  <table>
    <thead>
      <tr>
        <th>Datum / Uhrzeit</th>
        <th>Kontrollart</th>
        <th>Ergebnis (Checkliste ${NORM_7[org.land] ?? 'EN 1176-7'})</th>
        <th>GPS-Stempel</th>
        <th>Kontrolliert von</th>
        <th>Fotos</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="6">Keine Kontrollen im Zeitraum.</td></tr>'}</tbody>
  </table>

  ${defectTable}${frueher && `\n\n  ${frueher}`}

  ${photoAppendix(inspections, defects)}

  ${(() => {
    // Unterschriftsfeld je prüfender Person im Zeitraum (Prüfaufzeichnung: Name + Unterschrift)
    const valid = inspections.filter((i) => !i.canceled);
    const names = [...new Set(valid.map((i) => (i.inspector_name || '').trim()).filter(Boolean))];
    const sigOf = (n: string) =>
      valid
        .filter((i) => (i.inspector_name || '').trim() === n && i.signature)
        .sort((x, y) => y.started_at.localeCompare(x.started_at))[0]?.signature;
    const fields = (names.length ? names : [''])
      .map((n) => {
        const sig = n ? sigOf(n) : undefined;
        return `<div class="sig">${imgSrc(sig) ? `<img class="sig-img" src="${imgSrc(sig)}" alt="Unterschrift" />` : ''}<div class="sig-line"></div><div class="sig-label">${sig ? 'Elektronisch unterschrieben' : 'Datum, Unterschrift'}${n ? ` — ${esc(n)}` : ' der prüfenden Person'}</div></div>`;
      })
      .join('');
    return `<div class="sign"><b>Bestätigung der prüfenden Person${names.length > 1 ? 'en' : ''}</b><div class="sig-grid">${fields}</div></div>`;
  })()}

  ${gpsProofNote(inspections, 'Spielplatz')}
  <div class="footer">
    <span>Prüfung und Bewertung erfolgen durch ${istDach(org.land) ? 'eine sachkundige' : 'die prüfende'} Person; SpielDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Mangel-Behebungen mit Vermerk, Name und Zeitstempel. Erstellt am ${fmtDateTime(new Date().toISOString())}. SpielDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.</span>
  </div>
</body>
</html>`;
}
