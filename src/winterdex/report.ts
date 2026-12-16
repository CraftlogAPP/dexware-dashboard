// Nachweis-PDF (Kontrollbuch) — HTML-Aufbau nach dem Muster von mobile/src/pdf/report.ts,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { fmtDate, fmtDateTime, fmtTime } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { isSafeImgSrc } from '../lib/imgSrc';
import { gritLabel, quelleFuerHtml, weatherLabel } from './labels';
import { nachweisZone, zonenHinweis } from './nachweisZeit';
import { WETTER_PDF_STYLE, wetterAnhangHtml, wetterZelleHtml, type WetterBeleg, type WetterInfo } from './wetterBeleg';
import { aufEinenBlickHtml } from './aufEinenBlick';
import {
  ACTION_LABELS,
  ausfuehrungText,
  LEGAL_BASIS,
  PRUEF_SEITE,
  zustandText,
  type OperationWithPhotos,
  type Property,
} from './types';
import { $t } from '../i18n/index.ts';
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
  if (lat == null || lng == null) return $t('wd.report.divBBKein', { label });
  const warn: string[] = [];
  if (acc != null && acc > GPS_WEAK_M) warn.push($t('wd.report.ortungUngenauM', { round: Math.round(acc) }));
  if (dist != null && dist > Math.max(100, (acc ?? 0) * 2)) warn.push($t('wd.report.mVomObjektEntfernt', { round: Math.round(dist) }));
  if (mocked) warn.push($t('wd.report.fakeGpsGemeldetAndroid'));
  return `<div><b>${label}</b>${at ? ` ${fmtTime(at, timeZone)}` : ''} · ${lat.toFixed(5)}, ${lng.toFixed(5)}${acc != null ? ` · ±${Math.round(acc)} m` : ''}${
    dist != null ? $t('wd.report.mVomObjekt', { round: Math.round(dist) }) : ''
  } · <a href="${mapLink(lat, lng)}">Karte</a></div>${warn.map((w) => `<div style="color:#B91C1C;font-weight:700">Achtung: ${w}</div>`).join('')}`;
}
function gpsProofCell(op: OperationWithPhotos, timeZone?: string): string {
  if (op.lat == null && op.end_lat == null) return '<span style="color:#B91C1C;font-weight:700">kein GPS-Stempel</span>';
  return stamp($t('wd.report.beginn'), op.lat, op.lng, op.gps_accuracy_m, op.gps_at, op.distance_m, op.gps_mocked, timeZone) +
    (op.end_lat != null
      ? stamp($t('wd.report.ende'), op.end_lat, op.end_lng, op.end_accuracy_m, op.end_gps_at, op.end_distance_m, op.end_mocked, timeZone)
      : // Seit 20.11.2026 nur aus einer höchstens 2 Minuten alten Position — sonst bewusst keiner (z. B. Handy gesperrt).
        // Ausdrücklich nennen, damit das Fehlen nicht wie ein Lesefehler wirkt (gps_at = Einsatz mit Prüfnachweis-Feldern). Wie die App.
        op.gps_at
        ? $t('wd.report.divBEndeB')
        : '');
}
export const PROOF_NOTE = $t('wd.report.pClassSmallStyle', { GPS_WEAK_M, PRUEF_SEITE });

// Kennzeichen „nachgetragen“ setzt der Server beim Eingang (NACHTRAG-PRUEFUNG-2026-11-21.sql), nicht änderbar
export const NACHTRAG_NOTE = $t('wd.report.pClassSmallStyle2');

/** Graue Zeile „Kein Einsatz nötig“ (keinEinsatz.ts lageZeilen): Zeitpunkt, fertige Zeile, wer. */
export interface LageZeile {
  ms: number;
  html: string;
  /** „M. Berger, Inhaber“ */
  wer: string;
}
export const LAGE_STYLE = 'tr.lage td { color: #3f4a55; background: #eef0f2; }';
// „Heute kein Einsatz nötig“ (Einschätzung der Leitung) — ehrlich als Einschätzung, ohne Besuch vor Ort
export const LAGE_NOTE = $t('wd.report.pClassSmallStyle3');
export const LAGE_FEHLER = $t('wd.report.pClassSmallStyle4');

/** Foto-Spalte: nennt die WIRKLICHE Zahl. Fehlen im Bericht welche (nicht ladbar, unsichere Quelle), steht das da —
 *  sonst sähe es aus, als hätte der Einsatz keine Fotos. Gleicher Wortlaut wie die App (pdf/report.ts fotoZelle). */
function fotoZelle(op: OperationWithPhotos, ohneAnhang = false): string {
  const drin = op.photo_urls.filter(isSafeImgSrc).length;
  const gesamt = Math.max(drin, op.photo_total ?? 0);
  if (gesamt === 0) return '—';
  // Bericht bewusst ohne Foto-Anhang (z. B. Ganzjahres-Nachweis „ohne Fotos“): nur die Zahl, kein Warnhinweis
  if (drin === gesamt || ohneAnhang) return $t('wd.report.foto', { gesamt, w: gesamt === 1 ? '' : 's' });
  return $t('wd.report.fotoDivStyleFont', { gesamt, w: gesamt === 1 ? '' : 's', w2: drin === 0 ? $t('wd.report.inDiesemBerichtNicht') : $t('wd.report.davonInDiesemBericht', { drin }) });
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
        ? `<s>${esc(ACTION_LABELS[op.action])}</s><br><b>STORNIERT</b> ${
            op.cancel_reason ? `— ${esc(op.cancel_reason)}` : ''
          }`
        : esc(ACTION_LABELS[op.action]);
      const grit = esc(gritLabel(op.grit_material, op.grit_amount));
      // Über Mitternacht (23:50 – 00:20) das Ende mit Datum, sonst sähe es aus wie ein Einsatz rückwärts (Check 03.12.2026)
      const endeAndererTag = !!op.ended_at && fmtDate(op.ended_at, timeZone) !== fmtDate(op.started_at, timeZone);
      const time = `${fmtDate(op.started_at, timeZone)}<br>${fmtTime(op.started_at, timeZone)}${
        op.ended_at ? ` – ${endeAndererTag ? `${fmtDate(op.ended_at, timeZone)}, ` : ''}${fmtTime(op.ended_at, timeZone)}` : ''
      }`;
      const proof =
        (op.entry_hash
          ? $t('wd.report.brSpanClassSmall', { fmtDateTime: fmtDateTime(op.received_at ?? op.created_at, timeZone), esc: esc(op.entry_hash.slice(0, 12)) })
          : '') + (op.nachgetragen ? '<div style="color:#B91C1C;font-weight:700">Nachgetragen*</div>' : '');
      return `<tr class="${op.canceled ? 'canceled' : ''}">
        <td>${time}${proof}</td>
        <td>${action}${ausfuehrungText(op.ausfuehrung) ? $t('wd.report.divStyleFontSize', { esc: esc(ausfuehrungText(op.ausfuehrung)) }) : ''}${zustandText(op.zustand) ? $t('wd.report.divStyleFontSize2', { esc: esc(zustandText(op.zustand)) }) : ''}${op.notes?.trim() ? `<div style="font-size:10px">Notiz: ${esc(op.notes.trim())}</div>` : ''}</td>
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
  const rows = (ops.length ? '' : lz.length ? $t('wd.report.trTdColspan7') : '') + teile.join('');
  return $t('wd.report.tableTheadTrTh', { w: mitWetter ? $t('wd.report.wetter') : $t('wd.report.wetterlageArchiviert'), w2: rows || $t('wd.report.trTdColspan7') });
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
        <div class="photos">
          ${op.photo_urls.filter(isSafeImgSrc).map((src, i) => `<img src="${esc(src)}" alt="Beweisfoto ${i + 1}">`).join('')}
        </div>
      </div>`,
    )
    .join('');
}

export function buildReportHtml(
  org: Org,
  property: Property,
  ops: OperationWithPhotos[],
  periodLabel: string,
  /** Wetterverlauf je Einsatz (ladeWetter … wetterMap) — null: Nachtrag fehlt/Fehler → wie bisher */
  wetter: Map<string, WetterInfo> | null = null,
  /** graue Zeilen „kein Einsatz nötig“ (keinEinsatz.ts lageZeilenAus) — null: Server ohne Teil 2 → wie bisher */
  lagen: LageZeile[] | 'fehler' | null = null,
): string {
  const lz = Array.isArray(lagen) ? lagen : [];
  const hasProof = ops.some((o) => !!o.entry_hash);
  // Uhrzeiten IMMER in der Ortszeit des Betriebs, nie in der des Geräts — wie der Fahrt-Nachweis (Regel 1 zu Fund 31)
  const tz = nachweisZone(org.land);
  const photoBlocks = fotoAnhang(ops, tz);
  const belege = ops.map((o) => wetter?.get(o.id)?.beleg).filter((b): b is WetterBeleg => !!b);
  // „Auf einen Blick“ über der Tabelle wie im PDF der App (aufEinenBlick.ts, zeichengleich) — zählt wie „Einsätze“ oben,
  // Tage und Uhrzeit in der Ortszeit des Betriebs wie die Tabelle (Optik-Schliff 09.12.2026)
  const blick = aufEinenBlickHtml(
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

  return $t('wd.report.doctypeHtmlHtmlLang', { esc: esc(property.name), LAGE_STYLE, WETTER_PDF_STYLE, esc2: esc(org.name), w: org.address ? ` · ${esc(org.address)}` : '', esc3: esc(property.name), esc4: esc(property.address), w2: property.customer_name ? `<div class="meta">Auftraggeber: ${esc(property.customer_name)}</div>` : '', esc5: esc(periodLabel), length: ops.filter((o) => !o.canceled).length, w3: ops.some((o) => o.canceled)
      ? $t('wd.report.zzglStornierteEintraegeGekennzei', { length: ops.filter((o) => o.canceled).length })
      : '', w4: lz.length ? $t('wd.report.einschaetzungenDerLeitungKein', { length: lz.length }) : '', esc6: esc(zonenHinweis(tz, org.land, ops.map((o) => Date.parse(o.started_at)))), esc7: esc(LEGAL_BASIS[org.land]), blick, einsatzTabelle: einsatzTabelle(ops, false, tz, wetter, lz), w5: lagen === 'fehler' ? LAGE_FEHLER : '', w6: photoBlocks ? `<h2>Foto-Anhang</h2>${photoBlocks}` : '', w7: hasProof ? PROOF_NOTE : '', w8: ops.some((o) => o.nachgetragen) ? NACHTRAG_NOTE : '', w9: lz.length ? LAGE_NOTE : '', wetterAnhangHtml: wetterAnhangHtml(belege), w10: ops.some((o) => o.weather) ? ` · ${quelleFuerHtml(ops.map((o) => o.weather))}` : '', fmtDateTime: fmtDateTime(new Date().toISOString(), tz) });
}
