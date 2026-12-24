// Prüfbericht PSA gegen Absturz — HTML-Aufbau nach dem Muster von mobile/src/pdf/report.ts,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { fmtDateTime } from '../lib/format';
import { gpsProofHtml, gpsProofNote, proofStampHtml } from '../lib/gpsProof';
import type { Org } from '../lib/orgApi';
import { checklistSummary, itemTypeLabel, itemMetaLabel } from './labels';
import {
  INSPECTION_LABELS,
  lifespanWarning,
  LEGAL_BASIS,
  SEVERITY_LABELS,
  type Defect,
  type DefectWithPhotos,
  type PsaItem,
  type InspectionWithPhotos,
  type Site,
} from './types';
import { isSafeImgSrc } from '../lib/imgSrc';
import { nurDE, ohneVorschrift, rechtssatzLand } from '../pruefen/berichtLand';
import { altePruefungText } from '../pruefen/ohneEintrag';
import { sonstNichtsOffen, weiterOffenHtml, type WeiterOffen } from '../pruefen/weiterOffen';
import type { InspMeta } from './api';
import { artName } from '../pruefen/landTexte';
import { RECHT } from './recht';
import { GURTDEX_VOR_ORT } from './vorOrt';
import { wasserzeichenHtml } from '../pruefen/wasserzeichen';

/** Nur Österreich: Der Prüfbefund nennt Name und Anschrift der prüfenden Person bzw. Prüfstelle (wie in der App, mobile/src/pdf/report.ts). */
const PRUEFSTELLE_AT = 'Prüfstelle: ';
const ANSCHRIFT_AT = '<div class="meta"><b>Anschrift der prüfenden Person bzw. Prüfstelle</b> (Prüfbefund nach § 14 Abs. 7 PSA-V): ______________________________</div>';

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

function itemName(id: string | null, items: PsaItem[]): string {
  if (!id) return 'Standort allgemein';
  return items.find((e) => e.id === id)?.name ?? 'PSA-Artikel';
}

function inspectionRow(i: InspectionWithPhotos, items: PsaItem[], land: string): string {
  const storno = i.canceled
    ? `<div class="storno">STORNIERT: ${esc(i.cancel_reason ?? '')}${
        i.canceled_at ? ` (${fmtDateTime(i.canceled_at)})` : ''
      }</div>`
    : '';
  return `<tr class="${i.canceled ? 'canceled' : ''}">
    <td>${fmtDateTime(i.started_at)}${proofStampHtml(i, fmtDateTime)}</td>
    <td>${esc(itemName(i.item_id, items))}</td>
    <td>${esc(ohneVorschrift(land, artName(GURTDEX_VOR_ORT, land, i.type, INSPECTION_LABELS[i.type])))}${storno}</td>
    <td>${esc(checklistSummary(i.checklist))}${
      i.notes ? `<div class="note">Notiz: ${esc(i.notes)}</div>` : ''
    }${i.ohneEintrag ? `<div class="open">${esc(altePruefungText(GURTDEX_VOR_ORT))}</div>` : ''}</td>
    <td class="small">${gpsProofHtml(i, 'Standort')}</td>
    <td>${esc(i.inspector_name ?? '—')}</td>
    <td>${i.photo_urls.length || '—'}</td>
  </tr>`;
}

function defectRow(d: Defect, items: PsaItem[]): string {
  const resolution =
    d.status === 'resolved'
      ? `<div class="resolved">✓ Behoben${d.resolved_at ? ` ${fmtDateTime(d.resolved_at)}` : ''}${
          d.resolver_name ? ` von ${esc(d.resolver_name)}` : ''
        }${d.resolution_note ? ` — ${esc(d.resolution_note)}` : ''}</div>`
      : '<div class="open">OFFEN</div>';
  return `<tr>
    <td>${fmtDateTime(d.created_at)}</td>
    <td>${esc(d.title)}${d.description ? `<div class="note">${esc(d.description)}</div>` : ''}${resolution}</td>
    <td>${esc(itemName(d.item_id, items))}${items.find((x) => x.id === d.item_id)?.retired ? '<div class="note">ausgesondert</div>' : ''}${d.item_blocked ? '<div class="storno">Der Benutzung entzogen — gekennzeichnet/aussortiert</div>' : ''}</td>
    <td>${esc(SEVERITY_LABELS[d.severity])}</td>
    <td>${esc(d.reporter_name ?? '—')}</td>
  </tr>`;
}

function photoAppendix(
  inspections: InspectionWithPhotos[],
  defects: DefectWithPhotos[],
  land: string,
): string {
  const blocks: string[] = [];
  for (const i of inspections) {
    if (i.photo_urls.length === 0) continue;
    blocks.push(`<div class="photo-group">
      <h3>${fmtDateTime(i.started_at)} — ${esc(ohneVorschrift(land, artName(GURTDEX_VOR_ORT, land, i.type, INSPECTION_LABELS[i.type])))}${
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
  site: Site,
  inspections: InspectionWithPhotos[],
  defects: DefectWithPhotos[],
  items: PsaItem[],
  periodLabel: string,
  /** Gratis-Betrieb: Wasserzeichen „Erstellt mit GurtDex Free“ wie im App-PDF (Standard Pro = ohne) */
  pro = true,
  /** Was außerhalb des Zeitraums offen ist (fetchWeiterOffen). Fehlt die Angabe, steht nirgends „alle behoben“. */
  offen?: WeiterOffen<Defect, InspMeta>,
): string {
  const rows = inspections.map((i) => inspectionRow(i, items, org.land)).join('');
  const active = inspections.filter((i) => !i.canceled).length;
  const openCount = defects.filter((d) => d.status === 'open').length;

  const activeItems = items.filter((e) => !e.retired);
  const inventory =
    activeItems.length > 0
      ? `<div class="meta"><b>PSA-Inventar:</b> ${activeItems
          .map(
            (e) =>
              `${esc(e.name)} (${esc(itemTypeLabel(e.category, e.manufacturer, e.model))}${
                e.manufacture_date || e.max_life_years || e.wearer_name ? `, ${esc(itemMetaLabel(e.manufacture_date, e.max_life_years, e.wearer_name))}` : ''
              }${e.serial_no ? `, Nr. ${esc(e.serial_no)}` : ''}${lifespanWarning(e) ? `, ⚠ ${esc(lifespanWarning(e)!)}` : ''})`,
          )
          .join(' · ')}</div>`
      : '';

  const kopf = `<thead><tr>
      <th>Gemeldet</th><th>Mangel / Erledigung</th><th>Artikel</th><th>Einstufung (Ampel)</th><th>Gemeldet von</th>
    </tr></thead>`;
  const defectTable =
    defects.length > 0
      ? `<h2>Mängel im Zeitraum (${defects.length}${
          openCount > 0 ? `, davon ${openCount} offen` : inspections.some((i) => i.ohneEintrag) || !sonstNichtsOffen(offen) ? '' : ', alle behoben'
        })</h2>
  <table>
    ${kopf}
    <tbody>${defects.map((d) => defectRow(d, items)).join('')}</tbody>
  </table>`
      : '';
  const frueher = weiterOffenHtml(offen, {
    kopf,
    zeile: (d) => defectRow(d, items),
    teil: (i) => (items.find((e) => e.id === i.item_id)?.retired ? null : esc(itemName(i.item_id, items))),
    datum: fmtDateTime,
    satz: esc(altePruefungText(GURTDEX_VOR_ORT)),
  });

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Prüfbericht PSA gegen Absturz — ${esc(site.name)}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #1b1526; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #BE185D; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
  .meta { color: #6b6478; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #fdf2f8; border-left: 3px solid #DB2777; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #AFA9BA; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f4f0fb; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #948da4; background: #fbfafd; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .note { font-size: 10.5px; color: #6b6478; margin-top: 2px; }
  .storno { color: #dc2626; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .open { color: #d97706; font-size: 10.5px; font-weight: 800; margin-top: 2px; }
  .resolved { color: #16a34a; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photos img { width: 180px; border: 1.5px solid #AFA9BA; border-radius: 4px; }
  .photo-group { break-inside: avoid; }
  .sign { margin-top: 18px; page-break-inside: avoid; font-size: 11px; }
    .sig-grid { display: flex; flex-wrap: wrap; gap: 14px 28px; margin-top: 20px; }
    .sig { width: 46%; }
    .sig-line { border-bottom: 1px solid #333; height: 30px; }
    .sig-img { display: block; height: 46px; max-width: 220px; object-fit: contain; margin-bottom: -34px; }
    .sig-label { font-size: 10px; color: #555; margin-top: 3px; }
    .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #AFA9BA; color: #6b6478; font-size: 10.5px; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  ${wasserzeichenHtml('gurtdex', 'GurtDex', pro)}
  <h1>Prüfbericht PSA gegen Absturz (PSAgA)</h1>
  <div class="meta">${org.land === 'AT' ? PRUEFSTELLE_AT : ''}<b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  ${org.land === 'AT' ? ANSCHRIFT_AT : ''}
  <div class="meta">Standort: <b>${esc(site.name)}</b> · ${esc(site.address)}</div>
  ${
    site.operator_name
      ? `<div class="meta">Betreiber/Auftraggeber: ${esc(site.operator_name)}</div>`
      : ''
  }
  <div class="meta">Zeitraum: ${esc(periodLabel)} · Prüfungen: ${active}${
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
        <th>Artikel</th>
        <th>Prüfart</th>
        <th>Ergebnis (Checkliste angelehnt an ${nurDE(org.land, 'DGUV R 112-198 / ')}EN 365)</th>
        <th>GPS-Stempel</th>
        <th>Geprüft von</th>
        <th>Fotos</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="7">Keine Prüfungen im Zeitraum.</td></tr>'}</tbody>
  </table>

  ${defectTable}${frueher && `\n\n  ${frueher}`}

  ${photoAppendix(inspections, defects, org.land)}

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

  ${gpsProofNote(inspections, 'Standort')}
  <div class="footer">
    <span>Einträge sind append-only dokumentiert; Korrekturen nur als gekennzeichnete Stornos. Erstellt mit GurtDex — gurtdex.dexware.app. GurtDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.</span>
    <span>Erstellt am ${fmtDateTime(new Date().toISOString())}</span>
  </div>
</body>
</html>`;
}
