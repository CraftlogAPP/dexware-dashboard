// Nachweis-PDF (Kontrollbuch) — HTML-Aufbau nach dem Muster von mobile/src/pdf/report.ts,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { imBericht } from '../i18n/bericht.ts';
import { fmtDate, fmtDateTime, fmtTime } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { isSafeImgSrc } from '../lib/imgSrc';
import { fotoBezug, fotoZahl } from '../lib/photos';
import { gritLabel, quelleFuerHtml, weatherLabel } from './labels';
import { betriebsZone, zonenHinweis } from './nachweisZeit';
import { WETTER_PDF_STYLE, wetterAnhangHtml, wetterFehlerHtml, wetterKarte, wetterZelleHtml, type WetterBeleg, type WetterInfo, type WetterJe } from './wetterBeleg';
import { aufEinenBlickHtml, blickZahlen, type BlickEinsatz } from './aufEinenBlick';
import { sprache } from '../i18n/index.ts';
import { laengeWert, usMasse } from '../lib/masse.ts';
import {
  ACTION_LABELS,
  ausfuehrungText,
  rechtsBasis,
  PRUEF_SEITE,
  zustandText,
  type OperationWithPhotos,
  type Property,
} from './types';
import { $t, $sprache, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}


// ---- Prüffester GPS-Nachweis (wie im PDF der App) ----
const GPS_WEAK_M = 50;
const mapLink = (lat: number, lng: number) =>
  `https://www.google.com/maps/search/?api=1&amp;query=${lat.toFixed(6)},${lng.toFixed(6)}`;
function stamp(label: string, lat?: number | null, lng?: number | null, acc?: number | null, at?: string | null, dist?: number | null, mocked?: boolean | null, timeZone?: string): string {
  if (lat == null || lng == null) return `<div><b>${label}:</b> ${$t('wd.report.keinGps')}</div>`;
  const warn: string[] = [];
  if (acc != null && acc > GPS_WEAK_M) warn.push($t('wd.report.ortungUngenauM', { round: laengeWert(Math.round(acc)) }));
  // Höchstens ±100 m zählen: Sonst fehlte die Warnung gerade bei ungefährem Standort (±2000 m)
  if (dist != null && dist > Math.max(100, Math.min(100, acc ?? 0) * 2)) warn.push($t('wd.report.mVomObjektEntfernt', { round: laengeWert(Math.round(dist)) }));
  if (mocked) warn.push($t('wd.report.fakeGpsGemeldetAndroid'));
  return `<div><b>${label}</b>${at ? ` ${fmtTime(at, timeZone)}` : ''} · ${lat.toFixed(5)}, ${lng.toFixed(5)}${acc != null ? (usMasse() ? ` · ±${laengeWert(Math.round(acc))} ft` : ` · ±${Math.round(acc)} m`) : ''}${dist != null ? $t('wd.report.mVomObjekt', { round: laengeWert(Math.round(dist)) }) : ''} · <a href="${mapLink(lat, lng)}">${$t('wd.report.karte')}</a></div>${warn.map((w) => `<div style="color:#B91C1C;font-weight:700">${$t('wd.report.achtung', { w })}</div>`).join('')}`;
}
function gpsProofCell(op: OperationWithPhotos, timeZone?: string): string {
  if (op.lat == null && op.end_lat == null) return `<span style="color:#B91C1C;font-weight:700">${$t('wd.report.keinGpsStempel')}</span>`;
  return stamp($t('wd.report.beginn'), op.lat, op.lng, op.gps_accuracy_m, op.gps_at, op.distance_m, op.gps_mocked, timeZone) +
    (op.end_lat != null
      ? stamp($t('wd.report.ende'), op.end_lat, op.end_lng, op.end_accuracy_m, op.end_gps_at, op.end_distance_m, op.end_mocked, timeZone)
      : // Seit 20.11.2026 nur aus einer höchstens 2 Minuten alten Position — sonst bewusst keiner (z. B. Handy gesperrt).
        // Ausdrücklich nennen, damit das Fehlen nicht wie ein Lesefehler wirkt (gps_at = Einsatz mit Prüfnachweis-Feldern). Wie die App.
        op.gps_at
        ? `<div><b>${$t('wd.report.endeKeinGpsStempel', { tag1: '</b>' })}</div>`
        : '');
}
const $PROOF_NOTE = () => `<p class="small" style="border:1.5px solid #AFC1D2;border-radius:8px;padding:8px 12px;page-break-inside:avoid">
  <b>${$t('wd.report.gpsNachweisMitZeitstempel', { tag1: '</b>', GPS_WEAK_M: laengeWert(GPS_WEAK_M) })}
  <br><b>${$t('wd.report.unabhaengigPruefenOhneAnmeldung', { tag1: '</b>', tag2: '<b>', PRUEF_SEITE, tag3: '</b>' })}</p>`;
export let PROOF_NOTE = $PROOF_NOTE();
$modulText(() => (PROOF_NOTE = $PROOF_NOTE()));

// Kennzeichen „nachgetragen“ setzt der Server beim Eingang (NACHTRAG-PRUEFUNG-2026-11-21.sql), nicht änderbar
const $NACHTRAG_NOTE = () => `<p class="small" style="page-break-inside:avoid"><b style="color:#B91C1C">${$t('wd.report.nachgetragenDerEinsatzHat', { tag1: '</b>' })}</p>`;
export let NACHTRAG_NOTE = $NACHTRAG_NOTE();
$modulText(() => (NACHTRAG_NOTE = $NACHTRAG_NOTE()));

/** Graue Zeile „Kein Einsatz nötig“ (keinEinsatz.ts lageZeilen): Zeitpunkt, fertige Zeile, wer. */
export interface LageZeile {
  ms: number;
  html: string;
  /** „M. Berger, Inhaber“ */
  wer: string;
}
export const LAGE_STYLE = 'tr.lage td { color: #3f4a55; background: #eef0f2; }';
// „Heute kein Einsatz nötig“ (Einschätzung der Leitung) — ehrlich als Einschätzung, ohne Besuch vor Ort
const $LAGE_NOTE = () => `<p class="small" style="page-break-inside:avoid"><b>${$t('wd.report.graueZeilenKeinEinsatz', { tag1: '</b>' })}</p>`;
export let LAGE_NOTE = $LAGE_NOTE();
$modulText(() => (LAGE_NOTE = $LAGE_NOTE()));
const $LAGE_FEHLER = () => `<p class="small" style="color:#B91C1C;font-weight:700">${$t('wd.report.einschaetzungenDerLeitungKein2')}</p>`;
export let LAGE_FEHLER = $LAGE_FEHLER();
$modulText(() => (LAGE_FEHLER = $LAGE_FEHLER()));

/** Foto-Spalte: nennt die WIRKLICHE Zahl. Fehlen im Bericht welche (nicht ladbar, unsichere Quelle), steht das da —
 *  sonst sähe es aus, als hätte der Einsatz keine Fotos. Gleicher Wortlaut wie die App (pdf/report.ts fotoZelle). */
function fotoZelle(op: OperationWithPhotos, ohneAnhang = false): string {
  const { drin, gesamt } = fotoZahl(op);
  if (gesamt === 0) return '—';
  // Bericht bewusst ohne Foto-Anhang (z. B. Ganzjahres-Nachweis „ohne Fotos“): nur die Zahl, kein Warnhinweis
  const fotos = gesamt === 1 ? $t('wd.report.foto', { gesamt }) : $t('wd.report.fotos', { gesamt, '#': gesamt });
  if (drin === gesamt || ohneAnhang) return fotos;
  return `${fotos}<div data-foto-satz="${encodeURIComponent(op.id)}" data-drin="${drin}" style="font-size:10px;color:#B91C1C;font-weight:700">${$t('wd.report.weiterhinBeimEinsatzGespeichert', { w: drin === 0 ? $t('wd.report.inDiesemBerichtNicht') : $t('wd.report.davonInDiesemBericht', { drin }) })}</div>`;
}

/**
 * Einsatz-Tabelle des Nachweises (Datum/Uhrzeit mit Server-Eingang + Prüfcode, Maßnahme, Streumittel, Wetterlage,
 * GPS-Stempel, Person, Fotos) — auch für den Ganzjahres-Nachweis im ObjektDex-Bereich. Klassen: canceled, small, mono.
 * `ohneFotoAnhang`: Fotos werden nur gezählt, nicht angehängt. `timeZone`: Ortszeit des Betriebs (nachweisZone) — ohne Angabe
 * die Zeitzone des Geräts (wie bisher, z. B. Ganzjahres-Nachweis). `wetter`: Wetterverlauf je Einsatz (wetter_beleg, Bauplan
 * P3) — mit Beleg Kurzsatz (G13) + Wetter-Prüfcode, ohne Beleg der bisherige Schnappschuss (Stand klein darunter); ohne
 * Wetter-Daten (null), „aus“ und „nur_pro“ (Free) genau wie bisher. `lagen`: graue Zeilen „kein Einsatz nötig“ (Einschätzung
 * der Leitung) — nach der Zeit zwischen die Einsätze einsortiert, die Reihenfolge der Einsätze bleibt.
 */
export function einsatzTabelle(
  ops: OperationWithPhotos[],
  ohneFotoAnhang = false,
  timeZone?: string,
  wetter: Map<string, WetterInfo> | null = null,
  lagen: readonly LageZeile[] = [],
): string {
  // Überschrift „Wetter“ nur, wenn mindestens ein Einsatz einen Wetterverlauf hat (sonst bleibt „Wetterlage (archiviert)“)
  const mitWetter = !!wetter && ops.some((o) => !!wetter.get(o.id)?.beleg);
  const opRows = ops
    .map((op) => {
      const action = op.canceled
        ? `<s>${esc(ACTION_LABELS[op.action])}</s><br><b>${$t('wd.report.storniert')}</b> ${op.cancel_reason ? `— ${esc(op.cancel_reason)}` : ''}`
        : esc(ACTION_LABELS[op.action]);
      const grit = esc(gritLabel(op.grit_material, op.grit_amount));
      // Über Mitternacht (23:50 – 00:20) das Ende mit Datum, sonst sähe es aus wie ein Einsatz rückwärts (Check 03.12.2026)
      const endeAndererTag = !!op.ended_at && fmtDate(op.ended_at, timeZone) !== fmtDate(op.started_at, timeZone);
      const time = `${fmtDate(op.started_at, timeZone)}<br>${fmtTime(op.started_at, timeZone)}${
        op.ended_at ? ` – ${endeAndererTag ? `${fmtDate(op.ended_at, timeZone)}, ` : ''}${fmtTime(op.ended_at, timeZone)}` : ''
      }`;
      const proof =
        (op.entry_hash
          ? `<br><span class="small">${$t('wd.report.serverEingang', { fmtDateTime: fmtDateTime(op.received_at ?? op.created_at, timeZone) })}</span><br><span class="small mono">${$t('wd.report.pruefcode', { esc: esc(op.entry_hash.slice(0, 12)) })}</span>`
          : '') + (op.nachgetragen ? `<div style="color:#B91C1C;font-weight:700">${$t('wd.report.nachgetragen')}</div>` : '');
      return `<tr class="${op.canceled ? 'canceled' : ''}">
        <td>${time}${proof}</td>
        <td>${action}${ausfuehrungText(op.ausfuehrung) ? `<div style="font-size:10px">${$t('wd.report.ausfuehrung', { esc: esc(ausfuehrungText(op.ausfuehrung)) })}</div>` : ''}${zustandText(op.zustand) ? `<div style="font-size:10px">${$t('wd.report.zustandVorOrt', { esc: esc(zustandText(op.zustand)) })}</div>` : ''}${op.notes?.trim() ? `<div style="font-size:10px">${$t('wd.report.notiz', { esc: esc(op.notes.trim()) })}</div>` : ''}</td>
        <td>${grit}</td>
        <td>${wetterZelleHtml(wetter?.get(op.id), 'operation', op.weather, { canceled: op.canceled, tz: timeZone }) ?? esc(weatherLabel(op.weather))}</td>
        <td class="small">${gpsProofCell(op, timeZone)}</td>
        <td>${esc(op.performer_name ?? '—')}</td>
        <td>${fotoZelle(op, ohneFotoAnhang)}</td>
      </tr>`;
    });
  // graue Zeilen nach der Zeit dazwischen (vor dem ersten späteren Einsatz)
  const lz = [...lagen].sort((a, b) => a.ms - b.ms);
  const teile: string[] = [];
  let j = 0;
  opRows.forEach((html, i) => {
    const ms = Date.parse(ops[i].started_at);
    while (j < lz.length && lz[j].ms < ms) teile.push(lz[j++].html);
    teile.push(html);
  });
  while (j < lz.length) teile.push(lz[j++].html);
  const rows = (ops.length ? '' : lz.length ? `<tr><td colspan="7">${$t('wd.report.keineEinsaetzeImZeitraum')}</td></tr>` : '') + teile.join('');
  return `<table>
    <thead>
      <tr>
        <th>${$t('wd.report.datumUhrzeit')}</th>
        <th>${$t('wd.report.massnahme')}</th>
        <th>${$t('wd.report.streumittel')}</th>
        <th>${mitWetter ? $t('wd.report.wetter') : $t('wd.report.wetterlageArchiviert')}</th>
        <th>${$t('wd.report.gpsStempel')}</th>
        <th>${$t('wd.report.dokumentiertVon')}</th>
        <th>${$t('wd.report.fotos2')}</th>
      </tr>
    </thead>
    <tbody>${rows || `<tr><td colspan="7">${$t('wd.report.keineEinsaetzeImZeitraum')}</td></tr>`}</tbody>
  </table>`;
}

/** Foto-Anhang (leer, wenn kein Einsatz ein anzeigbares Foto hat). Klassen: photo-group, photos. */
export function fotoAnhang(ops: OperationWithPhotos[], timeZone?: string): string {
  return ops
    .filter((op) => op.photo_urls.some(isSafeImgSrc))
    .map(
      (op) => `<div class="photo-group">
        <h3>${fmtDateTime(op.started_at, timeZone)} — ${esc(ACTION_LABELS[op.action])}${
          op.canceled ? ' (STORNIERT)' : ''
        }</h3>
        <div class="photos"${fotoBezug(op.id, op)}>
          ${op.photo_urls.filter(isSafeImgSrc).map((src, i) => `<img src="${esc(src)}" alt="Beweisfoto ${i + 1}">`).join('')}
        </div>
      </div>`,
    )
    .join('');
}

/**
 * „Auf einen Blick“: Deutsch über aufEinenBlickHtml() (Kopie der App-Datei, zeichengleich, bleibt unverändert); andere
 * Sprachen dieselbe Zeile mit denselben Zahlen (blickZahlen) und übersetzten Texten — wie die App (pdf/report.ts blickHtml).
 */
function blickHtml(ops: BlickEinsatz[], fmt: { tag: (iso: string) => string; zeit: (iso: string) => string }, farbe: string): string {
  if (sprache() === 'de') return aufEinenBlickHtml(ops, fmt, farbe);
  const z = blickZahlen(ops, fmt.tag);
  if (z.einsaetze === 0) return '';
  const kachel = (zahl: string, text: string, breite = 1) =>
    `<div style="flex:${breite};border:1.5px solid #AFC1D2;border-top:3px solid ${farbe};border-radius:8px;padding:6px 10px">` +
    `<div style="font-size:15px;font-weight:800;color:#0C1B2A">${zahl}</div>` +
    `<div style="font-size:10px;color:#4A5F73">${text}</div></div>`;
  return (
    '<div style="margin:0 0 14px;page-break-inside:avoid;break-inside:avoid">' +
    `<div style="font-size:10px;font-weight:700;color:#4A5F73;margin-bottom:4px">${$t('wd.report.aufEinenBlick')}</div>` +
    '<div style="display:flex;gap:8px">' +
    kachel(String(z.einsaetze), z.einsaetze === 1 ? $t('wd.report.einsatz') : $t('wd.report.einsaetze', { '#': z.einsaetze })) +
    kachel(String(z.tage), z.tage === 1 ? $t('wd.report.tagMitEinsatz') : $t('wd.report.tageMitEinsatz', { '#': z.tage })) +
    kachel($t('wd.report.von', { vorOrt: z.vorOrt, einsaetze: z.einsaetze }), $t('wd.report.vorOrtPerGps')) +
    kachel(z.letzter ? fmt.zeit(z.letzter) : '—', $t('wd.report.letzterEinsatz'), 1.5) +
    '</div></div>'
  );
}

export function buildReportHtml(...a: Parameters<typeof reportHtmlBauen>): string {
  return imBericht(a[0], () => reportHtmlBauen(...a));
}
function reportHtmlBauen(
  org: Org,
  property: Property,
  ops: OperationWithPhotos[],
  periodLabel: string,
  /** Wetterverlauf je Einsatz (ladeWetter … wetterFuerBericht) — null: gibt es nicht → wie bisher; 'fehler': steht im Bericht */
  wetterLadung: WetterJe = null,
  /** graue Zeilen „kein Einsatz nötig“ (keinEinsatz.ts lageZeilenAus) — null: Server ohne Teil 2 → wie bisher */
  lagen: LageZeile[] | 'fehler' | null = null,
): string {
  const lz = Array.isArray(lagen) ? lagen : [];
  const wetter = wetterKarte(wetterLadung);
  const hasProof = ops.some((o) => !!o.entry_hash);
  // Uhrzeiten IMMER in der Ortszeit des Betriebs, nie in der des Geräts — wie der Fahrt-Nachweis (Regel 1 zu Fund 31)
  const tz = betriebsZone(org);
  const photoBlocks = fotoAnhang(ops, tz);
  const belege = ops.map((o) => wetter?.get(o.id)?.beleg).filter((b): b is WetterBeleg => !!b);
  // „Auf einen Blick“ über der Tabelle wie im PDF der App (aufEinenBlick.ts, zeichengleich) — zählt wie „Einsätze“ oben,
  // Tage und Uhrzeit in der Ortszeit des Betriebs wie die Tabelle (Optik-Schliff 09.12.2026)
  const blick = blickHtml(
    ops.map((o) => ({
      beginn: o.started_at,
      zaehlt: !o.canceled,
      stempel: [
        { lat: o.lat, abstandM: o.distance_m, genauM: o.gps_accuracy_m, fake: o.gps_mocked },
        { lat: o.end_lat, abstandM: o.end_distance_m, genauM: o.end_accuracy_m, fake: o.end_mocked },
      ],
    })),
    { tag: (iso) => fmtDate(iso, tz), zeit: (iso) => fmtDateTime(iso, tz) },
    '#0284C7',
  );

  return `<!doctype html>
<html lang="${$sprache()}">
<head>
<meta charset="utf-8">
<title>${$t('wd.report.winterdienstNachweis', { esc: esc(property.name) })}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #075985; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #f0f7fc; border-left: 3px solid #0284c7; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9CA5AD; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eaf2f8; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #8a97a3; background: #fafbfc; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photos img { width: 180px; border: 1.5px solid #9CA5AD; border-radius: 4px; }
  .photo-group { break-inside: avoid; }
  ${LAGE_STYLE}
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9CA5AD; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  @page { size: A4 portrait; margin: 12mm; }
  @media print { body { margin: 0; } }
${WETTER_PDF_STYLE}
</style>
</head>
<body>
  <h1>${$t('wd.report.winterdienstNachweis2')}</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  <div class="meta">${$t('wd.report.objekt')} <b>${esc(property.name)}</b> · ${esc(property.address)}</div>
  ${property.customer_name ? `<div class="meta">${$t('wd.report.auftraggeber', { esc: esc(property.customer_name) })}</div>` : ''}
  <div class="meta">${$t('wd.report.zeitraumEinsaetze', { esc5: esc(periodLabel), length: ops.filter((o) => !o.canceled).length, w3: ops.some((o) => o.canceled)
      ? $t('wd.report.zzglStornierteEintraegeGekennzei', { length: ops.filter((o) => o.canceled).length })
      : '', w4: lz.length ? $t('wd.report.einschaetzungenDerLeitungKein', { length: lz.length }) : '' })}</div>
  <div class="meta">${esc(zonenHinweis(tz, org.land, ops.map((o) => Date.parse(o.started_at))))}</div>
  <div class="legal">${esc(rechtsBasis(org.land, property))}</div>
  ${blick}

  ${einsatzTabelle(ops, false, tz, wetter, lz)}
  ${lagen === 'fehler' ? LAGE_FEHLER : ''}${wetterFehlerHtml(wetterLadung)}

  ${photoBlocks ? `<h2>${$t('wd.report.fotoAnhang')}</h2>${photoBlocks}` : ''}
  ${hasProof ? PROOF_NOTE : ''}
  ${ops.some((o) => o.nachgetragen) ? NACHTRAG_NOTE : ''}
  ${lz.length ? LAGE_NOTE : ''}
  ${wetterAnhangHtml(belege)}

  <div class="footer">
    <span>${$t('wd.report.erstelltMitWinterdexWinterdex', { w10: ops.some((o) => o.weather) ? ` · ${quelleFuerHtml(ops.map((o) => o.weather))}` : '', tag1: '</span>', tag2: '<span>', fmtDateTime: fmtDateTime(new Date().toISOString(), tz) })}</span>
  </div>
</body>
</html>`;
}
