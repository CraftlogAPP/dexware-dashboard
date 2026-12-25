// Strecken-Nachweis zum Drucken/als PDF — gleicher Aufbau wie in der App (mobile/src/pdf/routeReport.ts),
// gleicher Druckstil wie das Kontrollbuch (report.ts). Ausgabe über openReportWindow.

import { imBericht } from '../i18n/bericht.ts';
import { fmtDate, fmtDateTime } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { isSafeImgSrc } from '../lib/imgSrc';
import { fotoBezug, fotoZahl } from '../lib/photos';
import { gritLabel, quelleFuerHtml, weatherLabel } from './labels';
import { ACTION_LABELS, PRUEF_SEITE, rechtsBasis, zustandText } from './types';
import { ersterOrt } from './rechtBetrieb';
import { PRUEF_CSS, pruefEintragAbschnitt } from './pruefen';
import { buildSketch, cleanGaps, fmtDistance, fmtDuration, fmtPct, fmtTimeSpan, pathLengthM, ROUTE_COLORS, sketchSvg, type GapGrund, type Route, type Run, type RunMeta } from './routes';
import { ergaenzteWege } from './lueckenWeg';
import { abschnittPfad, anfahrtPfade, nachweisZahlen, nachweisZeilen, STATUS_ZEICHEN, streckeSpalte, strassenWort, tourTeileAusNachweis, uhrIn, type TourEintrag } from './strassenTour';
import {
  fahrtDaten,
  fmtKm,
  fmtSpanne,
  fmtUhr,
  grundText,
  startEndeLabels,
  waehleSchritt,
  zeitleiste,
  zeitMarken,
  unterbrechungsSpannen,
  type FahrtDaten,
  type ZeitMarke,
  type ZeitZeile,
} from './fahrtZeit';
import {
  fmtStrecke,
  ortText,
  STRASSEN_QUELLE,
  strassenAnzeige,
  strassenMeterHinweis,
  strassenMethode,
  strassenPdfNochOffen,
  strasseZu,
  strassenText,
  type StrassenAnzeige,
  type StrassenStand,
} from './strassen';
import { betriebsZone, zonenHinweis } from './nachweisZeit';
import { KARTE_QUELLE, kartenBilder, kartenBilderSammel, MAX_SAMMEL_BILDER, type KartenBild, type KartenBilder } from './kartenBild';
import { WETTER_PDF_STYLE, wetterAnhangHtml, wetterFehlerHtml, wetterKarte, wetterKastenHtml, wetterZelleHtml, type WetterBeleg, type WetterInfo, type WetterJe } from './wetterBeleg';
import { $t, $sprache, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const LEER_F = fahrtDaten([], null);

/**
 * Zeile „Unterbrechungen der Aufzeichnung“: dieselben, auf die Punkte begrenzten Grenzen wie die Zeitleiste (Tagescheck
 * 25.11.2026 Fund 16, Regel 1 aus der App: mobile/src/pdf/routeReport.ts unterbrechungenText) — ohne Punkt-Zeiten die rohen gaps.
 */
export function unterbrechungenFuer(run: Pick<Run, 'gaps'>, F: FahrtDaten | null | undefined): [string, string, GapGrund?][] {
  const roh = cleanGaps(run.gaps);
  if (!roh.length) return [];
  let spannen: [string, string, GapGrund?][] | null = null;
  try {
    spannen = unterbrechungsSpannen(F);
  } catch {
    spannen = null;
  }
  return spannen && spannen.length ? spannen : roh;
}

/**
 * Text „Unterbrechungen der Aufzeichnung …“ (PDF und Fahrt-Detail). Ohne vermerkten Grund (App-Fahrten, ältere Fahrten)
 * genau wie bisher „(Pause oder kein GPS): 09:12–09:18, …“; mit Grund (Browser ab 12/2026) je Zeitraum, z. B.
 * „09:12–09:18 nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund)“.
 */
export function unterbrechungenZeile(liste: readonly (readonly [string, string, GapGrund?])[], spanne: (a: string, b: string) => string): string {
  if (!liste.some((g) => g[2])) return $t('wd.routeReport.unterbrechungenDerAufzeichnungPa', { join: liste.map(([a, b]) => spanne(a, b)).join(', ') });
  return $t('wd.routeReport.unterbrechungenDerAufzeichnung', { join: liste
    .map(([a, b, g]) => `${spanne(a, b)} ${g ? $t('wd.routeReport.nichtAufgezeichnet', { grundText: grundText(g) }) : $t('wd.routeReport.pauseOderKeinGps')}`)
    .join(', ') });
}

/**
 * „Wann war er wo“ fürs PDF (seit 25.11.2026): Zeitmarken für die Skizze + kurze Zeit-Tabelle aus den Punkt-Zeiten.
 * Alte/kaputte Fahrten ohne Zeiten → nichts davon, der Bericht entsteht wie bisher. Fehler hier stoppen nie den Bericht.
 */
function zeitTeile(run: Run, timeZone?: string): { F: FahrtDaten; marken: ZeitMarke[]; zeilen: ZeitZeile[]; schritt: number } {
  let F = LEER_F;
  try {
    F = fahrtDaten(run.track, run.started_at, run.ended_at, run.gaps);
    if (!F.mitZeit || F.n < 2) return { F, marken: [], zeilen: [], schritt: 0 };
    const schritt = waehleSchritt(F.t[0], F.t[F.n - 1]);
    return { F, marken: zeitMarken(F, { schrittMin: schritt, timeZone }), zeilen: zeitleiste(F, { schrittMin: schritt }), schritt };
  } catch (e) {
    console.error('Zeitleiste im Bericht ausgelassen:', e);
    return { F, marken: [], zeilen: [], schritt: 0 };
  }
}

/**
 * Zeit-Tabelle: ab 9 Zeilen zweispaltig nebeneinander, damit sie auf eine Seite passt. Mit Straßenverlauf zusätzlich die
 * Spalte „Straße“ (dann einspaltig — Straßennamen brauchen Platz).
 */
function zeitTabelle(zeilen: ZeitZeile[], schritt: number, timeZone?: string, str?: StrassenAnzeige | null): string {
  if (!zeilen.length) return '';
  const st = str?.art === 'tabelle' ? str : null;
  const strasse = (z: ZeitZeile) => {
    if (!st || z.art === 'luecke') return '';
    const s = strasseZu(st.zeilen, z.t);
    return `<td>${s ? esc(strassenText(s, st.mehrereOrte)) : '—'}</td>`;
  };
  const row = (z: ZeitZeile) =>
    `<tr class="${z.art === 'luecke' ? 'warn' : ''}"><td>${z.bis ? fmtSpanne(z.t, z.bis, timeZone) : fmtUhr(z.t, timeZone)}</td><td>${fmtKm(z.dM)}</td>${
      st && z.art === 'luecke' ? '<td>—</td>' : strasse(z)
    }<td>${esc(
      z.art !== 'luecke' ? z.text : z.grund ? $t('wd.routeReport.nichtAufgezeichnetNichtGewertet', { grundText: grundText(z.grund) }) : $t('wd.routeReport.unterbrechungPauseKeinGps'),
    )}</td></tr>`;
  const table = (zs: ZeitZeile[]) =>
    `<table class="zt"><thead><tr><th>${$t('wd.routeReport.uhrzeit')}</th><th>${$t('wd.routeReport.kmSeitStart')}</th>${st ? `<th>${$t('wd.routeReport.strasse')}</th>` : ''}<th>${$t('wd.routeReport.abschnitt')}</th></tr></thead><tbody>${zs.map(row).join('')}</tbody></table>`;
  const half = Math.ceil(zeilen.length / 2);
  const body = zeilen.length >= 9 && !st ? `<div class="zt-2">${table(zeilen.slice(0, half))}${table(zeilen.slice(half))}</div>` : table(zeilen);
  return `<h2>${$t('wd.routeReport.zeitleisteWannWarDas', { schritt })}</h2>${body}
  <div class="small muted" style="margin:4px 0 12px">${$t('wd.routeReport.uhrzeitenAusDenGps', { w: st ? $t('wd.routeReport.strassennamen', { STRASSEN_QUELLE }) : '' })}</div>`;
}

/**
 * Fußnote zum Straßenverlauf („06:12–06:19 · Hauptstraße · Musterstadt · 1,5 km“): Quellenangabe immer
 * „© OpenStreetMap-Mitwirkende“ (ODbL), das Verfahren je Anbieter (Nominatim bis Verfahren 2, Overpass ab Verfahren 3).
 */
function strassenFussnote(quellen: readonly (string | null)[]): string {
  const methoden = [...new Set((quellen.length ? quellen : [null]).map((q) => strassenMethode(q)))];
  return $t('wd.routeReport.strassennamenOdblUhrzeitenAus', { STRASSEN_QUELLE, join: methoden.join(' bzw. ') });
}

/**
 * Straßenverlauf als Tabelle „Uhrzeit · Straße · Ort · Strecke“ — EINE Darstellung für Einzel- und Sammel-Nachweis.
 * kompakt: ohne Überschrift und Fußnote (Sammel-Nachweis: Überschrift je Fahrt, Fußnote einmal am Ende).
 */
function strassenTabelle(str: StrassenAnzeige | null, timeZone?: string, kompakt = false): string {
  if (!str) return '';
  if (str.art === 'stoerung')
    return `${kompakt ? '' : `<h2>${$t('wd.routeReport.strassenverlauf')}</h2>`}<div class="hinweis">${$t('wd.routeReport.strassenverlaufNichtGeladen')}</div>`;
  if (str.art === 'ermittelt')
    return `${kompakt ? '' : `<h2>${$t('wd.routeReport.strassenverlauf')}</h2>`}<div class="hinweis">${esc(strassenPdfNochOffen(Date.now(), timeZone))}</div>`;
  const rows = str.zeilen
    .map((z) => {
      const von = fmtUhr(z.von, timeZone);
      const bis = fmtUhr(z.bis, timeZone);
      return `<tr><td>${von === bis ? von : `${von}–${bis}`}</td><td><b>${esc(z.strasse)}</b></td><td>${esc(ortText(z))}</td><td class="r">${fmtStrecke(z.m)}</td></tr>`;
    })
    .join('');
  // Summenzeile: jeder Prüfer sieht, dass die Spalte die gefahrenen Meter ergibt (bzw. warum nicht — Hinweis darunter)
  const fuss =
    str.summeM != null
      ? `<tfoot><tr class="summe"><td colspan="3">${$t('wd.routeReport.zusammen', { w: str.gesamtM != null ? $t('wd.routeReport.gefahrenLautGps', { fmtStrecke: fmtStrecke(str.gesamtM) }) : '' })}</td><td class="r">${fmtStrecke(str.summeM)}</td></tr></tfoot>`
      : '';
  const meter = strassenMeterHinweis(str);
  return `${kompakt ? '' : `<h2>${$t('wd.routeReport.strassenverlaufWannAufWelcher')}</h2>`}
  <table class="sv"><thead><tr><th>${$t('wd.routeReport.uhrzeit')}</th><th>${$t('wd.routeReport.strasse')}</th><th>${$t('wd.routeReport.ort')}</th><th class="r">${streckeSpalte()}</th></tr></thead><tbody>${rows}</tbody>${fuss}</table>
  ${kompakt
      ? meter
        ? `<div class="small muted">${esc(meter)}</div>`
        : ''
      : `<div class="small muted" style="margin:4px 0 12px">${strassenFussnote([str.quelle])}${meter ? ` ${esc(meter)}` : ''}</div>`}`;
}

/** Karte: echtes Kartenbild (Übersicht + Ausschnitte) oder — Rückfall — die Skizze. */
function karteHtml(karte: KartenBilder | null | undefined, skizze: string): string {
  if (!karte) return skizze;
  const img = (b: KartenBilder['uebersicht'], alt: string) =>
    `<img src="${b.src}" width="${b.w}" height="${b.h}" alt="${esc(alt)}" style="width:100%;height:auto;display:block">`;
  return `<figure class="karte">${img(karte.uebersicht, $t('wd.routeReport.karteDerFahrtOpenstreetmap'))}</figure>`;
}
function ausschnitteHtml(karte: KartenBilder | null | undefined): string {
  if (!karte?.ausschnitte.length) return '';
  return `<h2>${$t('wd.routeReport.ausschnitteInStrassenZoom')}</h2><div class="ausschnitte">${karte.ausschnitte
    .map(
      (a) =>
        `<figure class="karte"><img src="${a.src}" width="${a.w}" height="${a.h}" alt="Ausschnitt ${esc(a.buchstabe ?? '')}" style="width:100%;height:auto;display:block"><figcaption><b>${$t('wd.routeReport.ausschnitt', { esc2: esc(a.buchstabe ?? '') })}</b>${a.zeiten ? $t('wd.routeReport.dort', { esc: esc(a.zeiten) }) : ''}</figcaption></figure>`,
    )
    .join('')}</div>`;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const $PROOF_NOTE = () => `<div class="proof"><b>${$t('wd.routeReport.streckenNachweisMitGps', { tag1: '</b>', tag2: '<b>', tag3: '</b>', tag4: '<b>', PRUEF_SEITE, tag5: '</b>' })}</div>`;
let PROOF_NOTE = $PROOF_NOTE();
$modulText(() => (PROOF_NOTE = $PROOF_NOTE()));

/** Legenden-Eintrag für Unterbrechungen — nur mit Kartenbild (die Skizze zeichnet keine), wie kartenBilder rechnet */
function lueckeLegende(karte: KartenBilder | null, F: FahrtDaten, plan: Run['planned_path']): false | 'gerade' | 'ergaenzt' {
  if (!karte || !F.unterbrechungen.some((u) => u.ab && u.an)) return false;
  try {
    return plan && ergaenzteWege(F, plan).some(Boolean) ? 'ergaenzt' : 'gerade';
  } catch {
    return 'gerade';
  }
}

/** luecke: Unterbrechungen im Kartenbild — 'gerade' (gepunktete Verbindung) bzw. 'ergaenzt' (mind. eine entlang der Vorlage) */
function legend(
  plan: boolean,
  track: boolean,
  missed: boolean,
  marks = false,
  karte = false,
  ausschnitte = false,
  luecke: false | 'gerade' | 'ergaenzt' = false,
  tour = false,
): string {
  const c = ROUTE_COLORS;
  return `<div class="legend">${[
    plan ? `<span style="color:${karte ? c.planMap : c.plan}">■</span> ${tour ? $t('wd.routeReport.strassenDerTour') : $t('wd.routeReport.streckenVorlage')}` : '',
    plan && tour ? `<span style="color:${karte ? '#64748B' : c.plan}">┄</span> ${$t('wd.routeReport.anfahrtZaehltNicht')}` : '',
    track ? `<span style="color:${c.track}">■</span> ${$t('wd.routeReport.gefahreneStreckeGps')}` : '',
    missed ? `<span style="color:${c.missed}">■</span> ${$t('wd.routeReport.nichtBefahren')}` : '',
    luecke
      ? `<span style="color:#D97706">┈</span> ${$t('wd.routeReport.unterbrechungNichtAufgezeichnet', { w: luecke === 'ergaenzt' ? $t('wd.routeReport.entlangDerVorlageWahrscheinliche') : '' })}`
      : '',
    $t('wd.routeReport.startGruenEndeDunkel'),
    marks ? $t('wd.routeReport.t0945UhrzeitAn') : '',
    ausschnitte ? `<span style="color:#1D4ED8">▭</span> ${$t('wd.routeReport.aBCAusschnitt')}` : '',
    karte ? $t('wd.routeReport.karteOpenstreetmapOrgCopyright', { KARTE_QUELLE }) : '',
  ]
    .filter(Boolean)
    .join(' &nbsp; ')}</div>`;
}

/**
 * momente: die gezeigten Wetter-Momentwerte → Namensnennung je Herkunft (CC BY 4.0; nur alte Datensätze → Open-Meteo wie
 * bisher, wetterQuelle.ts) in der Fußzeile; keine Momentwerte → keine Wetter-Quelle. osm: Karte/Straßennamen aus OSM.
 * timeZone: Zone des Betriebs (auch für „Erstellt am“).
 */
function page(title: string, body: string, momente: readonly unknown[], osm = false, timeZone?: string): string {
  const weather = momente.some(Boolean);
  return `<!doctype html>
<html lang="${$sprache()}">
<head>
<meta charset="utf-8">
<title>${esc(title)}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  html { color-scheme: light; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; background: #fff; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #075985; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 14px; padding: 8px 12px; background: #f0f7fc; border-left: 3px solid #0284c7; font-size: 11px; }
  .kpis { display: flex; gap: 8px; margin: 12px 0; page-break-inside: avoid; }
  .kpi { flex: 1; border: 1.5px solid #AFC1D2; border-radius: 8px; padding: 8px; text-align: center; }
  .kpi b { display: block; font-size: 18px; } .kpi span { font-size: 10px; color: #4A5F73; }
  .legend { font-size: 10px; color: #4A5F73; margin: 4px 0 12px; }
  .box { border: 1.5px solid #AFC1D2; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; page-break-inside: avoid; }
  .box div { margin: 2px 0; }
  .warn { color: #B91C1C; font-weight: 700; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9CA5AD; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eaf2f8; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #8a97a3; background: #fafbfc; }
  .storno { color: #DC2626; font-weight: 700; font-size: 10.5px; }
  .small { font-size: 10.5px; } .muted { color: #51606f; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; word-break: break-all; }${PRUEF_CSS}
  .proof { margin-top: 14px; border: 1.5px solid #AFC1D2; border-radius: 8px; padding: 8px 12px; font-size: 10.5px; page-break-inside: avoid; }
  .photos { display: flex; flex-wrap: wrap; gap: 8px; }
  .photos img { width: 180px; border: 1.5px solid #9CA5AD; border-radius: 4px; }
  svg { page-break-inside: avoid; }
  .zt-2 { display: flex; gap: 10px; align-items: flex-start; }
  .zt-2 .zt { flex: 1; }
  table.zt { margin-bottom: 4px; }
  table.zt th, table.zt td { padding: 3px 6px; font-size: 10.5px; }
  table.zt tr.warn td { color: #B91C1C; }
  table.zt tr.grau td { color: #64748B; background: #F1F5F9; } table.tour th:nth-child(1) { width: 92px; } table.tour th:nth-child(2) { width: 16px; } table.tour th:nth-child(3) { width: 42%; } table.tour td:nth-child(2) { text-align: center; font-weight: 700; }
  table.zt td:first-child { white-space: nowrap; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9CA5AD; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; gap: 12px; }
  figure.karte { margin: 0 0 4px; border: 1.5px solid #AFC1D2; border-radius: 8px; overflow: hidden; page-break-inside: avoid; break-inside: avoid; }
  figure.karte figcaption { padding: 4px 8px; font-size: 10.5px; background: #f6f9fc; border-top: 1px solid #dbe4ec; }
  .ausschnitte { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
  table.sv { margin-bottom: 4px; }
  table.sv th, table.sv td { padding: 3px 6px; font-size: 10.5px; }
  table.sv td:first-child { white-space: nowrap; }
  table.sv tfoot { display: table-row-group; }
  table.sv tr.summe td { font-weight: 700; background: #f6f9fc; }
  table.sv tr.summe td:first-child { white-space: normal; }
  .zone { color: #51606f; font-size: 10.5px; margin-bottom: 4px; }
  td.r, th.r { text-align: right; white-space: nowrap; }
  .hinweis { margin: 0 0 12px; padding: 8px 12px; border: 1.5px dashed #AFC1D2; border-radius: 8px; color: #51606f; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
${WETTER_PDF_STYLE}
  .fahrt { margin: 0 0 12px; padding-top: 6px; border-top: 1px solid #dbe4ec; }
  .fahrt h3 { break-after: avoid; page-break-after: avoid; }
  .fahrt-inhalt { display: flex; gap: 10px; align-items: flex-start; }
  .fahrt-inhalt figure.karte.klein { flex: 0 0 48%; margin: 0; }
  .fahrt-str { flex: 1; min-width: 0; }
  .fahrt-str .hinweis { margin: 0; }
  h2 { break-after: avoid; page-break-after: avoid; }
  @page { size: A4 portrait; margin: 12mm; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>${body}
  <div class="footer">
    <span>${$t('wd.routeReport.erstelltMitWinterdexWinterdex', { w: weather ? ` · ${quelleFuerHtml(momente)}` : '', w2: osm ? ` ${$t('wd.routeReport.karteUndStrassennamen')} <a href="https://www.openstreetmap.org/copyright">${KARTE_QUELLE}</a>` : '', tag1: '</span>', tag2: '<span>', fmtDateTime: fmtDateTime(new Date().toISOString(), timeZone) })}</span>
  </div>
</body>
</html>`;
}

/** Nicht alle gespeicherten Fotos im Bericht (nicht ladbar, unsichere Quelle): ehrlich zählen — wie die App. */
function photoNote(run: Run): string {
  const { drin, gesamt } = fotoZahl(run);
  if (gesamt <= drin) return '';
  const satz = `<div class="warn small" data-foto-satz="${encodeURIComponent(run.id)}" data-drin="${drin}">`;
  return gesamt === 1
    ? `${satz}${$t('wd.routeReport.fotoZuDieserFahrt', { gesamt, drin })}</div>`
    : `${satz}${$t('wd.routeReport.fotosZuDieserFahrt', { gesamt, drin, '#': gesamt })}</div>`;
}

export interface RunBerichtExtra {
  /** Straßenverlauf (route_run_strassen); null/undefiniert = keiner (Abschnitt entfällt) */
  strassen?: StrassenStand | null;
  /** echtes Kartenbild (kartenBild.ts); null = Skizze */
  karte?: KartenBilder | null;
  /** Wetterverlauf (wetter_beleg, Bauplan P3) — Kasten unter dem Kopf; null/undefiniert = keiner (wie bisher), 'fehler' = nicht ladbar */
  wetter?: WetterInfo | 'fehler' | null;
}

/** Straßenverlauf-Anzeige für den Bericht (nie ein Fehler) */
function strassenFuer(run: Run, F: FahrtDaten, stand: StrassenStand | null | undefined): StrassenAnzeige | null {
  try {
    return strassenAnzeige(stand, run, F.mitZeit && F.n >= 2, { F, gefahrenM: run.track_length_m });
  } catch (e) {
    console.error('Straßenverlauf im Bericht ausgelassen:', e);
    return null;
  }
}

/**
 * Einzel-Nachweis einer Fahrt (A4 hoch): Kopf + Kennzahlen, Karte (echtes Kartenbild oder Skizze), Straßenverlauf,
 * Ausschnitte, Zeitleiste, Angaben, Fotos, Prüfcode. Alle Uhrzeiten in der Zone des Betriebs (Land → nachweisZeit.ts),
 * nie in der des Geräts; timeZone überschreibt das (Tests).
 */
/**
 * Tour (WinterDex 12.12.2026): EINE Liste je Fahrt — jede Straße gefahren mit Zeitraum oder nicht gefahren, zusätzliche
 * Straßen, Anfahrt grau mit Uhrzeit (zählt nicht). Wie das App-PDF (mobile/src/pdf/routeReport.ts tourBlock).
 */
export function tourBlock(abschnitte: readonly TourEintrag[] | null | undefined, timeZone?: string, kompakt = false): string {
  const zeilen = nachweisZeilen(abschnitte);
  const zahl = nachweisZahlen(abschnitte);
  if (!zeilen.length || !zahl) return '';
  const titel = zahl.gesamt > 1 ? $t('wd.routeReport.strassenDerTourVon', { gefahren: zahl.gefahren, gesamt: zahl.gesamt, '#': zahl.gesamt }) : $t('wd.routeReport.strasseDerTour');
  const body = zeilen
    .map((z) => {
      const zeichen = z.art === 'anfahrt' ? '↔' : z.art === 'zusatz' ? '+' : STATUS_ZEICHEN[z.status ?? 'offen'];
      const klasse = z.grau ? 'grau' : z.status === 'offen' ? 'warn' : '';
      return `<tr${klasse ? ` class="${klasse}"` : ''}><td>${z.beginn && z.ende ? `${uhrIn(z.beginn, timeZone)}–${uhrIn(z.ende, timeZone)}` : '—'}</td><td>${zeichen}</td><td>${esc(z.titel)}</td><td>${esc(z.text)}${z.pct != null ? ` (${fmtPct(z.pct)})` : ''}</td></tr>`;
    })
    .join('');
  return `${kompakt ? `<div class="small"><b>${titel}</b></div>` : `<h2>${titel}</h2>`}<table class="zt tour"><thead><tr><th>${$t('wd.routeReport.uhrzeit')}</th><th></th><th>${$t('wd.routeReport.strasse')}</th><th>${$t('wd.routeReport.ergebnis')}</th></tr></thead><tbody>${body}</tbody></table>
  <div class="small muted" style="margin:4px 0 12px">${$t('wd.routeReport.gefahrenMind80Der')}</div>`;
}

export function buildRunHtml(...a: Parameters<typeof runHtmlBauen>): string {
  return imBericht(a[0], () => runHtmlBauen(...a));
}
function runHtmlBauen(org: Org, run: Run, timeZone?: string, extra: RunBerichtExtra = {}): string {
  const tz = timeZone ?? betriebsZone(org);
  const plan = run.planned_path && run.planned_path.length >= 2 ? run.planned_path : null;
  const missed = run.missed ?? [];
  const dur = Date.parse(run.ended_at) - Date.parse(run.started_at);
  const name = run.route_name ?? $t('wd.routeReport.freieFahrt');
  const zt = zeitTeile(run, tz);
  const str = strassenFuer(run, zt.F, extra.strassen);
  const karte = extra.karte ?? null;
  const hatSpur = (Array.isArray(run.track) ? run.track : []).some((s) => Array.isArray(s) && s.length >= 2);
  // Tour-Fahrt: Straßenliste, „Tour-Nachweis“, Abdeckung nur der Straßen (Anfahrt zählt nicht)
  const tour = nachweisZahlen(run.abschnitte);
  // Karte/Skizze: Straßen als Vorlage, Anfahrt grau gestrichelt (von/bis vom Server; ohne → ganze Linie wie bisher)
  const teile = tourTeileAusNachweis(plan, run.abschnitte);
  const body = `
  <h1>${$t('wd.routeReport.winterdienst', { w: tour ? $t('wd.routeReport.strassenTourNachweis') : $t('wd.routeReport.streckenNachweis') })}</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  <div class="meta">${tour ? $t('wd.routeReport.strassenTour') : $t('wd.routeReport.strecke')}: <b>${esc(name)}</b> · ${fmtDate(run.started_at, tz)}, ${fmtTimeSpan(run.started_at, run.ended_at, tz)}</div>
  <div class="zone">${esc(zonenHinweis(tz, org.land, [Date.parse(run.started_at), Date.parse(run.ended_at)]))}</div>
  <div class="kpis">
    <div class="kpi"><b>${fmtDistance(run.track_length_m)}</b><span>${$t('wd.routeReport.gefahrenGps')}</span></div>
    <div class="kpi"><b>${fmtDuration(dur)}</b><span>${fmtTimeSpan(run.started_at, run.ended_at, tz)}</span></div>
    ${tour && tour.gesamt > 1 ? `<div class="kpi"><b>${$t('wd.routeReport.vonStrassenGefahren', { gefahren: tour.gefahren, gesamt: tour.gesamt, tag1: '</b>', tag2: '<span>' })}</span></div>` : ''}
    ${plan ? `<div class="kpi"><b>${fmtPct(run.coverage_pct)}</b><span>${$t('wd.routeReport.abgedeckt2', { w: tour ? $t('wd.routeReport.derStrassen') : $t('wd.routeReport.derStrecke') })}</span></div>` : ''}
  </div>
  ${tourBlock(run.abschnitte, tz)}
  ${extra.wetter === 'fehler' ? wetterFehlerHtml('fehler') : wetterKastenHtml(extra.wetter, 'run', tz, run.canceled)}
  ${karteHtml(karte, sketchSvg(buildSketch(plan, run.track, missed, 640, 360, zt.marken, teile)))}
  ${legend(!!plan, hatSpur, missed.some((s) => Array.isArray(s) && s.length >= 2), zt.marken.length > 0, !!karte, !!karte?.ausschnitte.length, lueckeLegende(karte, zt.F, plan), !!teile)}
  ${strassenTabelle(str, tz)}
  ${ausschnitteHtml(karte)}
  ${zeitTabelle(zt.zeilen, zt.schritt, tz, str)}
  <div class="box">
    <div><b>${tour ? $t('wd.routeReport.strassenTour') : $t('wd.routeReport.strecke')}:</b> ${esc(run.route_name ?? $t('wd.routeReport.freieFahrtOhneVorlage'))}${plan ? ` (${tour ? `${strassenWort(tour.gesamt)}, ` : $t('wd.routeReport.vorlage')}${fmtDistance(pathLengthM(plan))}${tour ? $t('wd.routeReport.mitAnfahrt') : ''})` : ''}</div>
    <div><b>${$t('wd.routeReport.massnahmeStreumittel', { tag1: '</b>', esc5: esc(ACTION_LABELS[run.action]), esc6: esc(gritLabel(run.grit_material, run.grit_amount)) })}</div>
    ${zustandText(run.zustand) ? `<div><b>${$t('wd.routeReport.zustandVorOrtBeobachtung', { tag1: '</b>', esc: esc(zustandText(run.zustand)), tag2: '<span class="small">' })}</span></div>` : ''}
    <div><b>${$t('wd.routeReport.wetterlageArchiviert')}</b> ${esc(weatherLabel(run.weather))}</div>
    <div><b>${$t('wd.routeReport.dokumentiertVon')}</b> ${esc(run.performer_name ?? '—')}</div>
    ${run.notes ? `<div><b>${$t('wd.routeReport.notiz')}</b> ${esc(run.notes)}</div>` : ''}
    ${missed.length ? `<div class="warn">${$t('wd.routeReport.nichtBefahrenZusammenRot', { length: missed.length, w: missed.length === 1 ? $t('wd.routeReport.abschnitt') : $t('wd.routeReport.abschnitte', { '#': missed.length }), fmtDistance: fmtDistance(run.missed_m ?? 0) })}</div>` : ''}
    ${unterbrechungenFuer(run, zt.F).length ? `<div class="warn">${esc(unterbrechungenZeile(unterbrechungenFuer(run, zt.F), (a, b) => fmtTimeSpan(a, b, tz)))}</div>` : ''}
    ${run.gps_mocked ? `<div class="warn">${$t('wd.routeReport.achtungDasGeraetHat')}</div>` : ''}
    ${run.nachgetragen ? `<div class="warn">${$t('wd.routeReport.nachgemeldetOhneFahrtpunkteUnd')}</div>` : ''}
    ${run.canceled ? `<div class="storno">${$t('wd.routeReport.storniertAm', { fmtDateTime: fmtDateTime(run.canceled_at, tz), esc: esc(run.cancel_reason ?? '') })}</div>` : ''}
  </div>
  <div class="legal">${esc(rechtsBasis(org.land, ersterOrt(...(Array.isArray(run.track) ? run.track : []), plan)))}</div>
  ${run.photo_urls.some(isSafeImgSrc) ? `<h2>${$t('wd.routeReport.beweisfotos')}</h2><div class="photos" data-bezug="fahrt"${fotoBezug(run.id, run)}>${run.photo_urls.filter(isSafeImgSrc).map((src, i) => `<img src="${esc(src)}" alt="Beweisfoto ${i + 1}">`).join('')}</div>` : ''}
  ${photoNote(run)}
  ${PROOF_NOTE}
  ${wetterAnhangHtml(extra.wetter && extra.wetter !== 'fehler' && extra.wetter.beleg ? [extra.wetter.beleg] : [])}
  ${run.entry_hash ? `<p class="small"><b>${$t('wd.routeReport.pruefcode')}</b> <span class="mono">${esc(run.entry_hash)}</span><br><b>${$t('wd.routeReport.serverEingang')}</b> ${fmtDateTime(run.received_at ?? run.created_at, tz)}</p>${pruefEintragAbschnitt(run.entry_hash)}` : ''}`;
  return page(`${tour ? $t('wd.routeReport.strassenTourNachweis') : $t('wd.routeReport.streckenNachweis')} — ${name}`, body, [run.weather], !!karte || str?.art === 'tabelle', tz);
}

/**
 * Bericht mit echtem Kartenbild (Browser): Kacheln laden + zeichnen (höchstens ~8 s), sonst Skizze. Wirft nie wegen
 * der Karte — das PDF entsteht immer. Uhrzeiten in der Zone des Betriebs (opts.timeZone überschreibt).
 */
export async function buildRunHtmlMitKarte(
  org: Org,
  run: Run,
  strassen: StrassenStand | null | undefined,
  opts: { zeitlimitMs?: number; timeZone?: string; wetter?: WetterInfo | 'fehler' | null } = {},
): Promise<string> {
  const tz = opts.timeZone ?? betriebsZone(org);
  let karte: KartenBilder | null = null;
  try {
    const zt = imBericht(org, () => zeitTeile(run, tz));
    const F = zt.F;
    if (F.n > 0 || (run.planned_path?.length ?? 0) >= 2) {
      karte = await kartenBilder(
        F,
        { plan: run.planned_path, teile: tourTeileAusNachweis(run.planned_path, run.abschnitte), missed: run.missed, marken: zt.marken, ...imBericht(org, () => startEndeLabels(F, tz)) },
        { zeitlimitMs: opts.zeitlimitMs, timeZone: tz, org },
      );
    }
  } catch (e) {
    console.warn('Kartenbild ausgelassen:', e);
    karte = null;
  }
  return buildRunHtml(org, run, tz, { strassen, karte, wetter: opts.wetter ?? null });
}

/** Fahrtenbuch einer Strecke für einen Zeitraum. */
/** Je Fahrt im Fahrtenbuch: Straßenverlauf + kompaktes Kartenbild (beides optional) */
export interface FahrtDetail {
  str: StrassenAnzeige | null;
  bild: KartenBild | null;
}

/** „Die Fahrten im Einzelnen“: je Fahrt Kopfzeile, kompaktes Kartenbild und Straßenverlauf (gleiche Tabelle wie Einzel-PDF). */
function fahrtenImEinzelnen(runs: RunMeta[], details: Map<string, FahrtDetail>, hinweis: string | null, timeZone?: string): string {
  const bloecke = runs
    .filter((r) => !r.canceled)
    .map((r) => {
      const d = details.get(r.id);
      const tb = tourBlock(r.abschnitte, timeZone, true);
      if ((!d || (!d.str && !d.bild)) && !tb) return '';
      const dur = Date.parse(r.ended_at) - Date.parse(r.started_at);
      const kopf = `${fmtDate(r.started_at, timeZone)} · ${fmtTimeSpan(r.started_at, r.ended_at, timeZone)} (${fmtDuration(dur)}) · ${fmtDistance(r.track_length_m)}${
        r.coverage_pct != null ? $t('wd.routeReport.abgedeckt', { fmtPct: fmtPct(r.coverage_pct) }) : ''
      } · ${esc(r.performer_name ?? '—')}`;
      return `<div class="fahrt"><h3>${kopf}</h3><div class="fahrt-inhalt">${
        d?.bild ? `<figure class="karte klein"><img src="${d.bild.src}" width="${d.bild.w}" height="${d.bild.h}" alt="Karte der Fahrt" style="width:100%;height:auto;display:block"></figure>` : ''
      }<div class="fahrt-str">${tb}${d?.str ? strassenTabelle(d.str, timeZone, true) : `<div class="small muted">${$t('wd.routeReport.strassenverlaufNichtVerfuegbar')}</div>`}</div></div></div>`;
    })
    .filter(Boolean);
  if (!bloecke.length && !hinweis) return '';
  const quellen = runs.map((r) => details.get(r.id)?.str).flatMap((s) => (s?.art === 'tabelle' ? [s.quelle] : []));
  return `<h2>${$t('wd.routeReport.dieFahrtenImEinzelnen2')}</h2>
  ${hinweis ? `<div class="hinweis">${esc(hinweis)}</div>` : ''}
  ${bloecke.join('')}
  <div class="small muted" style="margin:4px 0 12px">${$t('wd.routeReport.kartenbilderDieGenaueKarte', { strassenFussnote: strassenFussnote(quellen), KARTE_QUELLE })}</div>`;
}

export function buildRouteLogHtml(...a: Parameters<typeof routeLogHtmlBauen>): string {
  return imBericht(a[0], () => routeLogHtmlBauen(...a));
}
function routeLogHtmlBauen(
  org: Org,
  route: Route,
  runs: RunMeta[],
  periodLabel: string,
  extra: { details?: Map<string, FahrtDetail>; hinweis?: string | null; timeZone?: string; wetter?: WetterJe } = {},
): string {
  const wetterJe = wetterKarte(extra.wetter);
  const tz = extra.timeZone ?? betriebsZone(org);
  const active = runs.filter((r) => !r.canceled);
  const rows = runs
    .map((r) => {
      const dur = Date.parse(r.ended_at) - Date.parse(r.started_at);
      return `<tr class="${r.canceled ? 'canceled' : ''}">
        <td>${fmtDate(r.started_at, tz)}<br>${fmtTimeSpan(r.started_at, r.ended_at, tz)} · ${fmtDuration(dur)}</td>
        <td>${fmtDistance(r.track_length_m)}</td>
        <td>${(() => {
          const z = nachweisZahlen(r.abschnitte);
          return z && z.gesamt > 1 ? `<b>${$t('wd.routeReport.strassen', { gefahren: z.gefahren, gesamt: z.gesamt })}</b><br><span class="small">${fmtPct(r.coverage_pct)}</span>` : fmtPct(r.coverage_pct);
        })()}${r.missed_m ? `<br><span class="small warn">${$t('wd.routeReport.nichtBefahren2', { fmtDistance: fmtDistance(r.missed_m) })}</span>` : ''}</td>
        <td>${esc(ACTION_LABELS[r.action])}<br><span class="small">${esc(gritLabel(r.grit_material, r.grit_amount))}</span>${zustandText(r.zustand) ? `<br><span class="small">${$t('wd.routeReport.zustandVorOrt', { esc: esc(zustandText(r.zustand)) })}</span>` : ''}</td>
        <td class="small">${wetterZelleHtml(wetterJe?.get(r.id), 'run', r.weather, { canceled: r.canceled, kompakt: true, tz }) ?? esc(weatherLabel(r.weather))}</td>
        <td>${esc(r.performer_name ?? '—')}${r.gaps?.length ? `<br><span class="small warn">${$t('wd.routeReport.unterbrechung', { length: r.gaps.length })}</span>` : ''}${r.gps_mocked ? `<br><span class="small warn">${$t('wd.routeReport.fakeGpsGemeldet')}</span>` : ''}${r.nachgetragen ? `<br><span class="small warn">${$t('wd.routeReport.nachgemeldetOhneFahrtpunkte')}</span>` : ''}</td>
        <td class="mono">${r.entry_hash ? esc(r.entry_hash.slice(0, 12)) : '—'}${r.canceled ? `<br><span class="storno">${$t('wd.routeReport.storno', { esc: esc(r.cancel_reason ?? '') })}</span>` : ''}</td>
      </tr>`;
    })
    .join('');
  const plan = route.path && route.path.length >= 2 ? route.path : null;
  // Tour: Übersicht mit Straßen als Vorlage und Anfahrt grau gestrichelt (alte Strecke: wie bisher)
  const vorlageTeile = plan && route.abschnitte?.length ? { plans: route.abschnitte.map((a) => abschnittPfad(plan, a)), anfahrt: anfahrtPfade(plan, route.abschnitte) } : null;
  const body = `
  <h1>${$t('wd.routeReport.fahrtenbuchWinterdienst', { w: (route.abschnitte?.length ?? 0) > 0 ? $t('wd.routeReport.strassenTour') : $t('wd.routeReport.strecke') })}</h1>
  <div class="meta"><b>${esc(org.name)}</b>${org.address ? ` · ${esc(org.address)}` : ''}</div>
  <div class="meta">${(route.abschnitte?.length ?? 0) > 0 ? $t('wd.routeReport.strassenTour') : $t('wd.routeReport.strecke')}: <b>${esc(route.name)}</b> · ${(route.abschnitte?.length ?? 0) > 1 ? `${strassenWort(route.abschnitte!.length)} (${route.abschnitte!.map((a) => esc(a.name)).join(', ')}) · ` : ''}${fmtDistance(route.length_m)}</div>
  <div class="meta">${$t('wd.routeReport.zeitraumFahrten', { esc3: esc(periodLabel), length: active.length, w5: runs.length > active.length ? $t('wd.routeReport.zzglStornierteGekennzeichnet', { w: runs.length - active.length }) : '' })}</div>
  <div class="zone">${esc(zonenHinweis(tz, org.land, runs.flatMap((r) => [Date.parse(r.started_at), Date.parse(r.ended_at)])))}</div>
  ${plan ? sketchSvg(buildSketch(plan, null, null, 640, 360, [], vorlageTeile)) + legend(true, false, false, false, false, false, false, !!vorlageTeile) : ''}
  <div class="legal">${esc(rechtsBasis(org.land, ersterOrt(route.path)))}</div>
  <table>
    <thead><tr><th>${$t('wd.routeReport.datumZeit')}</th><th>${$t('wd.routeReport.gefahren')}</th><th>${$t('wd.routeReport.abdeckung')}</th><th>${$t('wd.routeReport.massnahme')}</th><th>${$t('wd.routeReport.wetter')}</th><th>${$t('wd.routeReport.dokumentiertVon2')}</th><th>${$t('wd.routeReport.pruefcode2')}</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="7">${$t('wd.routeReport.keineFahrtenImZeitraum')}</td></tr>`}</tbody>
  </table>
  ${wetterFehlerHtml(extra.wetter)}${extra.details ? fahrtenImEinzelnen(runs, extra.details, extra.hinweis ?? null, tz) : ''}
  ${PROOF_NOTE}
  ${wetterAnhangHtml(runs.map((r) => wetterJe?.get(r.id)?.beleg).filter((b): b is WetterBeleg => !!b))}`;
  const osm = !!extra.details && [...extra.details.values()].some((d) => d.bild || d.str?.art === 'tabelle');
  return page($t('wd.routeReport.fahrtenbuch', { name: route.name }), body, runs.map((r) => r.weather), osm, tz);
}

/** Datenquelle für die Details im Fahrtenbuch (Dashboard: Supabase, Beispielseite: erfundene Fahrten). */
export interface FahrtenLader {
  /** Spuren (track/gaps/missed) — Map je Fahrt-ID */
  spuren(ids: string[]): Promise<Map<string, Pick<Run, 'track' | 'gaps' | 'missed'>>>;
  /** Straßenverlauf je Fahrt-ID; null = Tabelle fehlt/Fehler (dann ohne Straßenverlauf) */
  strassen(ids: string[]): Promise<Map<string, StrassenStand> | null>;
}

function mitFrist<T>(p: Promise<T>, ms: number, sonst: T): Promise<T> {
  return new Promise((ok) => {
    const t = setTimeout(() => ok(sonst), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        ok(v);
      },
      () => {
        clearTimeout(t);
        ok(sonst);
      },
    );
  });
}

/**
 * Fahrtenbuch mit den Fahrten im Einzelnen: Straßenverlauf für jede Fahrt, kompaktes Kartenbild bis 100 Fahrten
 * (alle auf EINEM Kachelsatz; bis 30 Fahrten in 2-facher, sonst einfacher Auflösung). Laden mit Fristen — das PDF
 * entsteht immer, notfalls ohne Details (mit Hinweis).
 */
export async function buildRouteLogHtmlMitDetails(
  org: Org,
  route: Route,
  runs: RunMeta[],
  periodLabel: string,
  lader: FahrtenLader,
  /** strassenFehlen: die Straßenlisten der Tour ließen sich nicht laden */
  opts: { timeZone?: string; zeitlimitMs?: number; wetter?: WetterJe; strassenFehlen?: boolean } = {},
): Promise<string> {
  const tz = opts.timeZone ?? betriebsZone(org);
  const aktiv = runs.filter((r) => !r.canceled);
  const ids = aktiv.map((r) => r.id);
  const hinweise: string[] = [];
  const details = new Map<string, FahrtDetail>();
  // Angaben zu den Straßen fehlen, der Hinweis dazu steht schon da
  let luecke = false;
  try {
    const mitBildern = aktiv.length <= MAX_SAMMEL_BILDER;
    if (!mitBildern) hinweise.push(imBericht(org, () => $t('wd.routeReport.kartenbilderNurBisFahrten', { MAX_SAMMEL_BILDER })));
    const [strMap, spuren] = await Promise.all([
      mitFrist(lader.strassen(ids), 20000, null),
      mitBildern ? mitFrist(lader.spuren(ids), 30000, new Map<string, Pick<Run, 'track' | 'gaps' | 'missed'>>()) : Promise.resolve(new Map<string, Pick<Run, 'track' | 'gaps' | 'missed'>>()),
    ]);
    // null = nicht geladen (Fehler oder Frist); eine leere Antwort ist eine Map
    luecke = opts.strassenFehlen || !strMap;
    if (luecke) hinweise.push(imBericht(org, () => $t('wd.routeReport.nichtAllesGeladen')));
    if (mitBildern && ids.length && spuren.size < ids.length) hinweise.push(imBericht(org, () => $t('wd.routeReport.nichtAlleSpurenLiessen')));
    const F = new Map<string, FahrtDaten>();
    for (const r of aktiv) {
      const s = spuren.get(r.id);
      if (s) F.set(r.id, fahrtDaten(s.track, r.started_at, r.ended_at, s.gaps));
    }
    const mitSpur = aktiv.filter((r) => (F.get(r.id)?.n ?? 0) > 0);
    const bilder = mitSpur.length
      ? await kartenBilderSammel(
          mitSpur.map((r) => ({ F: F.get(r.id)!, missed: spuren.get(r.id)?.missed })),
          {
            plan: route.path ?? null,
            teile: route.path && route.path.length >= 2 && route.abschnitte?.length ? { plans: route.abschnitte.map((a) => abschnittPfad(route.path!, a)), anfahrt: anfahrtPfade(route.path, route.abschnitte) } : null,
            zeitlimitMs: opts.zeitlimitMs,
            timeZone: tz,
            org,
          },
        )
      : [];
    // der längere Satz nennt den Straßenverlauf vollständig: nicht zusammen mit dem Hinweis oben
    if (mitSpur.length && bilder.every((b) => !b)) hinweise.push(imBericht(org, () => (luecke ? $t('wd.routeReport.kartenbilderAuchNicht') : $t('wd.routeReport.kartenbilderLiessenSichGerade'))));
    const bildVon = new Map(mitSpur.map((r, i) => [r.id, bilder[i] ?? null]));
    for (const r of aktiv) {
      const f = F.get(r.id);
      // ohne geladene Spur: Punkt-Zeiten unbekannt → nach dem Straßenverlauf entscheiden
      const mitZeit = f ? f.mitZeit && f.n >= 2 : (r.track_length_m ?? 0) > 0;
      const stand = strMap ? (strMap.get(r.id) ?? { status: 'in_arbeit' as const, abschnitte: [], quelle: null }) : null;
      details.set(r.id, { str: imBericht(org, () => strassenAnzeige(stand, r, mitZeit, { F: f, gefahrenM: r.track_length_m })), bild: bildVon.get(r.id) ?? null });
    }
  } catch (e) {
    console.error('Fahrten im Einzelnen ausgelassen:', e);
    // der längere Satz nennt die Fahrtenliste vollständig: nicht zusammen mit dem Hinweis zu den Straßen
    hinweise.push(imBericht(org, () => (luecke ? $t('wd.routeReport.einzelheitenAuchNicht') : $t('wd.routeReport.dieFahrtenImEinzelnen'))));
  }
  return buildRouteLogHtml(org, route, runs, periodLabel, { details, hinweis: hinweise.join(' ') || null, timeZone: tz, wetter: opts.wetter ?? null });
}

