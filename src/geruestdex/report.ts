// Prüfbericht Gerüst — HTML-Aufbau nach dem Muster von mobile/src/pdf/report.ts,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { fmtDateTime } from '../lib/format';
import { gpsProofHtml, gpsProofNote, proofStampHtml } from '../lib/gpsProof';
import type { Org } from '../lib/orgApi';
import { checklistSummary, classLabel, erectedLabel } from './labels';
import {
  berichtMitPflichtangaben,
  INSPECTION_LABELS,
  LEGAL_BASIS,
  SEVERITY_LABELS,
  type Damage,
  type DamageWithPhotos,
  type InspectionWithPhotos,
  type Scaffold,
  type Site,
} from './types';
import { isSafeImgSrc } from '../lib/imgSrc';
import { nurDE, rechtssatzLand } from '../pruefen/berichtLand';
import { altePruefungText } from '../pruefen/ohneEintrag';
import { sonstNichtsOffen, weiterOffenHtml, type WeiterOffen } from '../pruefen/weiterOffen';
import type { InspMeta } from './api';
import { artName } from '../pruefen/landTexte';
import { RECHT } from './recht';
import { GERUESTDEX_VOR_ORT } from './vorOrt';
import { wasserzeichenHtml } from '../pruefen/wasserzeichen';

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

function scaffoldName(id: string | null, scaffolds: Scaffold[]): string {
  if (!id) return 'Baustelle allgemein';
  return scaffolds.find((sc) => sc.id === id)?.name ?? 'Gerüst';
}

function inspectionRow(i: InspectionWithPhotos, land: string): string {
  const storno = i.canceled
    ? `<div class="storno">STORNIERT: ${esc(i.cancel_reason ?? '')}${
        i.canceled_at ? ` (${fmtDateTime(i.canceled_at)})` : ''
      }</div>`
    : '';
  return `<tr class="${i.canceled ? 'canceled' : ''}">
    <td>${fmtDateTime(i.started_at)}${proofStampHtml(i, fmtDateTime)}</td>
    <td>${esc(artName(GERUESTDEX_VOR_ORT, land, i.type, INSPECTION_LABELS[i.type]))}${storno}</td>
    <td>${esc(checklistSummary(i.checklist))}${
      i.notes ? `<div class="note">Notiz: ${esc(i.notes)}</div>` : ''
    }${i.ohneEintrag ? `<div class="open">${esc(altePruefungText(GERUESTDEX_VOR_ORT))}</div>` : ''}</td>
    <td class="small">${gpsProofHtml(i, 'Baustelle')}</td>
    <td>${esc(i.inspector_name ?? '—')}</td>
    <td>${i.photo_urls.length || '—'}</td>
  </tr>`;
}

function damageRow(d: Damage, scaffolds: Scaffold[]): string {
  const resolution =
    d.status === 'resolved'
      ? `<div class="resolved">✓ Behoben${d.resolved_at ? ` ${fmtDateTime(d.resolved_at)}` : ''}${
          d.resolver_name ? ` von ${esc(d.resolver_name)}` : ''
        }${d.resolution_note ? ` — ${esc(d.resolution_note)}` : ''}</div>`
      : '<div class="open">OFFEN</div>';
  return `<tr>
    <td>${fmtDateTime(d.created_at)}</td>
    <td>${esc(d.title)}${d.description ? `<div class="note">${esc(d.description)}</div>` : ''}${resolution}</td>
    <td>${esc(scaffoldName(d.scaffold_id, scaffolds))}${scaffolds.find((x) => x.id === d.scaffold_id)?.retired ? '<div class="note">abgebaut</div>' : ''}${d.scaffold_blocked ? '<div class="storno">Gesperrt — Benutzung untersagt</div>' : ''}</td>
    <td>${esc(SEVERITY_LABELS[d.severity])}</td>
    <td>${esc(d.reporter_name ?? '—')}</td>
  </tr>`;
}

function photoAppendix(
  inspections: InspectionWithPhotos[],
  damages: DamageWithPhotos[],
  land: string,
): string {
  const blocks: string[] = [];
  for (const i of inspections) {
    if (i.photo_urls.length === 0) continue;
    blocks.push(`<div class="photo-group">
      <h3>${fmtDateTime(i.started_at)} — ${esc(artName(GERUESTDEX_VOR_ORT, land, i.type, INSPECTION_LABELS[i.type]))}${
        i.canceled ? ' (STORNIERT)' : ''
      }</h3>
      <div class="photos">
        ${i.photo_urls.filter(isSafeImgSrc).map((src, n) => `<img src="${esc(src)}" alt="Beweisfoto ${n + 1}">`).join('')}
      </div>
    </div>`);
  }
  for (const d of damages) {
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
  damages: DamageWithPhotos[],
  scaffolds: Scaffold[],
  periodLabel: string,
  /** Gratis-Betrieb: Wasserzeichen „Erstellt mit GerüstDex Free“ wie im App-PDF (Standard Pro = ohne) */
  pro = true,
  /** Was außerhalb des Zeitraums offen ist (fetchWeiterOffen). Fehlt die Angabe, steht nirgends „alle behoben“. */
  offen?: WeiterOffen<Damage, InspMeta>,
  /** Alle offenen Mängel der Baustelle, auch von vor dem Zeitraum (nur Großbritannien und Irland, sonst ungenutzt) */
  offeneMaengel: Pick<Damage, 'title' | 'scaffold_id' | 'scaffold_blocked'>[] = damages.filter((d) => d.status === 'open'),
): string {
  const pflicht = berichtMitPflichtangaben(org.land);
  const auftraggeber = [site.operator_name, site.operator_contact].map((x) => (x ?? '').trim()).filter(Boolean).join(', ');
  const massnahmen = pflicht
    ? `<h2>Weitere nötige Maßnahmen</h2>
  ${
    offeneMaengel.length
      ? `<ul>${offeneMaengel
          .map(
            (d) =>
              `<li>${esc(scaffoldName(d.scaffold_id, scaffolds))}: ${esc(d.title)} — ${
                d.scaffold_blocked ? 'Mangel beheben, Bereich bis dahin gesperrt lassen' : 'Mangel beheben'
              }</li>`,
          )
          .join('')}</ul>`
      : '<div>Keine. Es ist kein offener Mangel erfasst.</div>'
  }`
    : '';
  const rows = inspections.map((i) => inspectionRow(i, org.land)).join('');
  const active = inspections.filter((i) => !i.canceled).length;
  const openCount = damages.filter((d) => d.status === 'open').length;

  const activeScaffolds = scaffolds.filter((sc) => !sc.retired);
  const inventory =
    activeScaffolds.length > 0
      ? `<div class="meta"><b>Gerüst-Inventar:</b> ${activeScaffolds
          .map(
            (sc) =>
              `${esc(sc.name)} (${esc(sc.category)}${
                sc.load_class || sc.width_class
                  ? `, ${esc(classLabel(sc.load_class, sc.width_class))}`
                  : ''
              }${
                sc.erected_at || sc.erected_by
                  ? `, aufgebaut ${esc(erectedLabel(sc.erected_at, sc.erected_by))}`
                  : ''
              })`,
          )
          .join(' · ')}</div>`
      : '';

  const kopf = `<thead><tr>
      <th>Gemeldet</th><th>Mangel / Behebung</th><th>Gerüst</th><th>Einstufung (Ampel)</th><th>Gemeldet von</th>
    </tr></thead>`;
  const damageTable =
    damages.length > 0
      ? `<h2>Mängel im Zeitraum (${damages.length}${
          openCount > 0 ? `, davon ${openCount} offen` : inspections.some((i) => i.ohneEintrag) || !sonstNichtsOffen(offen) ? '' : ', alle behoben'
        })</h2>
  <table>
    ${kopf}
    <tbody>${damages.map((d) => damageRow(d, scaffolds)).join('')}</tbody>
  </table>`
      : '';
  const frueher = weiterOffenHtml(offen, {
    kopf,
    zeile: (d) => damageRow(d, scaffolds),
    teil: () => 'Baustelle allgemein',
    datum: fmtDateTime,
    satz: esc(altePruefungText(GERUESTDEX_VOR_ORT)),
  });

  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Prüfbericht Gerüst — ${esc(site.name)}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #14201d; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #0F766E; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
  .meta { color: #5b6b66; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #ecfdf8; border-left: 3px solid #14B8A6; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #A6B2AE; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eef8f5; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #8b9a94; background: #f9fbfa; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .note { font-size: 10.5px; color: #5b6b66; margin-top: 2px; }
  .storno { color: #dc2626; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .open { color: #d97706; font-size: 10.5px; font-weight: 800; margin-top: 2px; }
  .resolved { color: #16a34a; font-size: 10.5px; font-weight: 700; margin-top: 2px; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photos img { width: 180px; border: 1.5px solid #A6B2AE; border-radius: 4px; }
  .photo-group { break-inside: avoid; }
  .sign { margin-top: 18px; page-break-inside: avoid; font-size: 11px; }
    .sig-grid { display: flex; flex-wrap: wrap; gap: 14px 28px; margin-top: 20px; }
    .sig { width: 46%; }
    .sig-line { border-bottom: 1px solid #333; height: 30px; }
    .sig-img { display: block; height: 46px; max-width: 220px; object-fit: contain; margin-bottom: -34px; }
    .sig-label { font-size: 10px; color: #555; margin-top: 3px; }
    .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #A6B2AE; color: #5b6b66; font-size: 10.5px; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  ${wasserzeichenHtml('geruestdex', 'GerüstDex', pro)}
  <h1>Prüfbericht Gerüst</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  <div class="meta">Baustelle: <b>${esc(site.name)}</b> · ${esc(site.address)}</div>
  ${
    pflicht
      ? `<div class="meta">Auftraggeber (Name und Anschrift): ${esc(auftraggeber) || '—'}</div>`
      : site.operator_name
      ? `<div class="meta">Auftraggeber/Bauherr: ${esc(site.operator_name)}</div>`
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
        <th>Prüfart</th>
        <th>Ergebnis (Checkliste${nurDE(org.land, ' angelehnt an TRBS 2121-1')})</th>
        <th>GPS-Stempel</th>
        <th>Geprüft von${pflicht ? ' (Name, Funktion)' : ''}</th>
        <th>Fotos</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="6">Keine Prüfungen im Zeitraum.</td></tr>'}</tbody>
  </table>

  ${damageTable}${frueher && `\n\n  ${frueher}`}
${massnahmen ? `
  ${massnahmen}
` : ''}
  ${photoAppendix(inspections, damages, org.land)}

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

  ${gpsProofNote(inspections, 'Baustelle')}
  <div class="footer">
    <span>Einträge sind append-only dokumentiert; Korrekturen nur als gekennzeichnete Stornos. Erstellt mit GerüstDex — geruestdex.dexware.app. GerüstDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.</span>
    <span>Erstellt am ${fmtDateTime(new Date().toISOString())}</span>
  </div>
</body>
</html>`;
}
