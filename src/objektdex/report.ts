// Nachweis-PDF je Objekt und Zeitraum — Aufbau wie in der App (ObjektDex/mobile/src/pdf/report.ts):
// Kopf, Soll/Ist je Leistung, Einsätze mit Person/GPS/Prüfcode, Fotos, Mängel, Erklärung des Prüfcodes.
// Ausgabe über openReportWindow (Browser-Druckdialog → „Als PDF speichern“). Ehrlich: „Leistungsnachweis“.
// Ohne Pro wie die App: Hinweis „Erstellt mit ObjektDex – Gratis-Version“ (GRATIS_HINWEIS). Die Tabellen-Bausteine nutzt
// auch der Ganzjahres-Nachweis (jahresnachweisPdf.ts).
import { isSafeImgSrc } from '../lib/imgSrc';
import { standortText, standortWarnungen } from './gpsOrt';
import { einsaetzeMitMangel, nurMangel } from './nachweisRegeln';
import { fmtDateTimeB, fmtTimeB } from './parts';
import { cadenceText, dayOf, formatDay, isoDow, WEEKDAY_SHORT } from './turnus';
import type { OdDefect, OdOperation, OdProperty, OdService, OdSollIstRow } from './types';
import { $t, $sprache, $modulText } from '../i18n/index.ts';
import '../i18n/de/od.ts';

const esc = (v: unknown) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Unteilbares Stück in schmalen Spalten („Di 01.12.2026“, „02.12.2026, 09:20 Uhr“). Stil direkt am Element: Die Tabellen stehen auch im Ganzjahres-Nachweis. */
const nw = (html: string) => `<span style="white-space:nowrap">${html}</span>`;
/** Zahl und Einheit bleiben zusammen („12 m vom Objekt“) */
const fest = (text: string) => text.replace(/(\d) (?=\p{L})/gu, '$1\u00a0');

export interface ReportInput {
  orgName: string;
  property: OdProperty;
  periodLabel: string;
  sollIst: OdSollIstRow[];
  services: OdService[];
  ops: OdOperation[];
  defects: OdDefect[];
  /** Einsätze, zu denen ein Mangel gemeldet ist, aus ALLEN Mängeln des Objekts; fehlt es, zählen die Mängel oben */
  mitMangel?: ReadonlySet<string>;
  opPhotos: Map<string, string[]>;
  defectPhotos: Map<string, string[]>;
  /** Pro laut Server: false = Gratis-Hinweis wie die App; null (unklar) zählt wie Pro — nie einen zahlenden Betrieb kennzeichnen */
  pro?: boolean | null;
}

/** Wie die App ohne Pro (ObjektDex/mobile/src/pdf/report.ts) */
const $GRATIS_HINWEIS = () => $t('od.report.erstelltMitObjektdexGratis');
export let GRATIS_HINWEIS = $GRATIS_HINWEIS();
$modulText(() => (GRATIS_HINWEIS = $GRATIS_HINWEIS()));

/** Erklärung des Prüfcodes (ohne Fußzeile) */
const $PRUEFCODE_HINWEIS = () => `<b>${$t('od.report.zumPruefcodeJederEinsatz', { tag1: '</b>' })}`;
export let PRUEFCODE_HINWEIS = $PRUEFCODE_HINWEIS();
$modulText(() => (PRUEFCODE_HINWEIS = $PRUEFCODE_HINWEIS()));

function sollIstCell(r: OdSollIstRow): string {
  if (r.soll == null) return $t('od.report.nachBedarf', { ist: r.ist });
  if (r.soll === 0) return $t('od.report.nochNichtFaellig', { w: r.ist ? $t('od.report.erledigt', { ist: r.ist }) : '' });
  const color = r.ist >= r.soll ? '#047857' : r.ist === 0 ? '#B91C1C' : '#C2410C';
  return `<b style="color:${color}">${$t('od.report.von', { ist: r.ist, soll: r.soll })}</b>`;
}

/** Soll/Ist je Leistung als Tabelle (oder „Keine Leistungen im Zeitraum.“) */
export function sollIstTabelle(sollIst: OdSollIstRow[], services: OdService[]): string {
  const siRows = sollIst
    .map((r) => {
      const sv = services.find((s) => s.id === r.service_id);
      return `<tr><td>${esc(r.name)}</td><td>${esc(sv ? cadenceText({ cadence: sv.cadence, weekdays: sv.weekdays, monthDay: sv.month_day, monthInterval: sv.month_interval, startOn: sv.start_on }) : '')}</td><td style="text-align:right">${sollIstCell(r)}</td></tr>`;
    })
    .join('');
  return siRows
    ? `<table><thead><tr><th>${$t('od.report.leistung')}</th><th>${$t('od.report.turnus')}</th><th style="text-align:right">${$t('od.report.erledigt2')}</th></tr></thead><tbody>${siRows}</tbody></table>`
    : `<p class="muted">${$t('od.report.keineLeistungenImZeitraum')}</p>`;
}

const OHNE_MANGEL: ReadonlySet<string> = new Set();

/** Leistungen eines Einsatzes; ohne Leistung „Mangel gemeldet“ bzw. „Kontrolle vor Ort“ */
const leistungen = (o: OdOperation, mitMangel: ReadonlySet<string>) =>
  esc(o.services.map((s) => s.name).join(', ') || $t(nurMangel(o, mitMangel) ? 'od.report.mangelGemeldet' : 'od.report.kontrolleVorOrt'));

/** Einsätze (Datum, Leistungen, Person, Standort, Prüfcode) als Tabelle, älteste zuerst. Klassen: cx, small, mono. */
export function einsatzTabelle(ops: OdOperation[], mitMangel: ReadonlySet<string> = OHNE_MANGEL): string {
  const opRows = [...ops]
    .sort((a, b) => (a.started_at < b.started_at ? -1 : 1))
    .map((o) => {
      const d = dayOf(o.started_at);
      const what = o.canceled
        ? `<s>${leistungen(o, mitMangel)}</s><br><b style="color:#B91C1C">${$t('od.report.storniert')}</b> — ${esc(o.cancel_reason)}`
        : leistungen(o, mitMangel) + (o.notes ? `<div class="small">${esc(o.notes)}</div>` : '');
      const gps =
        o.lat == null
          ? `<span style="color:#B45309">${$t('od.report.keinGpsStempel')}</span>`
          : fest(esc(standortText(o))) +
            standortWarnungen(o).map((w) => `<br><b style="color:#B45309">${esc(w)}</b>`).join('') +
            (o.gps_mocked ? `<br><b style="color:#B91C1C">${$t('od.report.fakeGpsGemeldet')}</b>` : '');
      return `<tr${o.canceled ? ' class="cx"' : ''}><td>${nw(`${WEEKDAY_SHORT[isoDow(d)]} ${formatDay(d)}`)}<br><span class="small">${nw(`${fmtTimeB(o.started_at)}${o.ended_at ? `–${fmtTimeB(o.ended_at)}` : ''}`)}</span></td><td>${what}</td><td>${esc(o.performer_name ?? '—')}</td><td class="small">${gps}</td><td class="mono small">${esc((o.entry_hash ?? '').slice(0, 12))}</td></tr>`;
    })
    .join('');
  return opRows
    ? `<table><thead><tr><th>${$t('od.report.datum')}</th><th>${$t('od.report.leistungen')}</th><th>${$t('od.report.person')}</th><th>${$t('od.report.standort')}</th><th>${$t('od.report.pruefcode')}</th></tr></thead><tbody>${opRows}</tbody></table>`
    : `<p class="muted">${$t('od.report.keineEinsaetzeImZeitraum')}</p>`;
}

/** Fotos je Einsatz (leer, wenn keine anzeigbaren). Klassen: pg, small. */
export function fotoBloecke(ops: OdOperation[], opPhotos: Map<string, string[]>, mitMangel: ReadonlySet<string> = OHNE_MANGEL): string {
  return [...ops]
    .filter((o) => (opPhotos.get(o.id) ?? []).some(isSafeImgSrc))
    .map(
      (o) =>
        `<div class="pg"><div class="small"><b>${formatDay(dayOf(o.started_at))} ${fmtTimeB(o.started_at)}</b> · ${leistungen(o, mitMangel)}</div>${(opPhotos.get(o.id) ?? [])
          .filter(isSafeImgSrc)
          .map((u) => `<img src="${esc(u)}" alt="">`)
          .join('')}</div>`,
    )
    .join('');
}

/** Mängel (gemeldet, Text mit Fotos, Stand) als Tabelle (oder „Keine Mängel im Zeitraum.“). Klasse: dimg. */
export function maengelTabelle(defects: OdDefect[], defectPhotos: Map<string, string[]>): string {
  const defectRows = defects
    .map((d) => {
      const imgs = (defectPhotos.get(d.id) ?? []).filter(isSafeImgSrc).map((u) => `<img class="dimg" src="${esc(u)}" alt="">`).join('');
      return `<tr><td>${nw(fmtDateTimeB(d.created_at))}</td><td>${esc(d.text)}${imgs ? `<div>${imgs}</div>` : ''}</td><td>${
        d.status === 'done' ? `<b style="color:#047857">${$t('od.report.mangelErledigt')}</b> ${nw(fmtDateTimeB(d.resolved_at))}${d.resolved_note ? `<div class="small">${esc(d.resolved_note)}</div>` : ''}` : `<b style="color:#C2410C">${$t('od.report.offen')}</b>`
      }</td></tr>`;
    })
    .join('');
  return defectRows
    ? `<table><thead><tr><th>${$t('od.report.gemeldet')}</th><th>${$t('od.report.mangel')}</th><th>${$t('od.report.stand')}</th></tr></thead><tbody>${defectRows}</tbody></table>`
    : `<p class="muted">${$t('od.report.keineMaengelImZeitraum')}</p>`;
}

export function buildReportHtml(x: ReportInput): string {
  const p = x.property;
  const mitMangel = x.mitMangel ?? einsaetzeMitMangel(x.defects);
  // Wer nur einen Mangel gemeldet hat, steht in der Liste, zählt aber nicht als Einsatz
  const gezaehlt = x.ops.filter((o) => !nurMangel(o, mitMangel));
  const valid = gezaehlt.filter((o) => !o.canceled);
  const photoBlocks = fotoBloecke(x.ops, x.opPhotos, mitMangel);

  return `<!doctype html><html lang="${$sprache()}"><head><meta charset="utf-8"><title>${$t('od.report.leistungsnachweis', { esc: esc(p.name), esc2: esc(x.periodLabel) })}</title>
<style>
  body{font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#0E2421;margin:28px;font-size:12.5px}
  h1{font-size:22px;margin:0 0 2px} h2{font-size:15px;margin:22px 0 8px;color:#0B3B36;border-bottom:2px solid #0B8A68;padding-bottom:4px}
  .muted{color:#55706A} .small{font-size:11px;color:#55706A} .mono{font-family:Consolas,monospace}
  table{width:100%;border-collapse:collapse} th,td{border-bottom:1px solid #D6E4DF;padding:6px 6px;text-align:left;vertical-align:top}
  th{background:#F1F6F4;font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#55706A}
  tr.cx td{color:#8a9a96} .head{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}
  .kpis{display:flex;gap:10px;margin:12px 0} .kpi{border:1px solid #D6E4DF;border-radius:10px;padding:8px 12px;min-width:110px}
  .kpi b{font-size:18px;display:block} .pg{page-break-inside:avoid;margin:8px 0} .pg img{height:150px;margin:4px 6px 0 0;border-radius:6px}
  .dimg{height:90px;margin:4px 6px 0 0;border-radius:6px} .note{border:1.5px solid #AFC9C1;border-radius:8px;padding:8px 12px;margin-top:20px;page-break-inside:avoid}
  .free{margin-top:6px;font-size:10px;color:#55706A}
  @page{margin:14mm}
</style></head><body>
<div class="head"><div><h1>${$t('od.report.leistungsnachweis2')}</h1><div class="muted">${esc(x.orgName)}</div></div>
<div style="text-align:right"><b>${esc(p.name)}</b><div class="muted">${esc(p.address)}</div>${p.customer_name ? `<div class="muted">${$t('od.report.fuer', { esc: esc(p.customer_name) })}</div>` : ''}<div><b>${$t('od.report.zeitraum')}</b> ${esc(x.periodLabel)}</div></div></div>
<div class="kpis"><div class="kpi"><span class="small">${$t('od.report.einsaetze')}</span><b>${valid.length}</b></div><div class="kpi"><span class="small">${$t('od.report.storniert2')}</span><b>${gezaehlt.length - valid.length}</b></div><div class="kpi"><span class="small">${$t('od.report.maengelOffenImZeitraum')}</span><b>${x.defects.length}</b></div></div>
<h2>${$t('od.report.sollIstJeLeistung')}</h2>
${sollIstTabelle(x.sollIst, x.services)}
<h2>${$t('od.report.einsaetze')}</h2>
${einsatzTabelle(x.ops, mitMangel)}
${photoBlocks ? `<h2>${$t('od.report.fotos')}</h2>${photoBlocks}` : ''}
<h2>${$t('od.report.maengel')}</h2>
${maengelTabelle(x.defects, x.defectPhotos)}
<div class="note small">${$t('od.report.erstelltMitObjektdex', { PRUEFCODE_HINWEIS, esc7: esc(fmtDateTimeB(new Date().toISOString())), w4: x.pro === false ? `<div class="free">${GRATIS_HINWEIS}</div>` : '' })}</div>
</body></html>`;
}
