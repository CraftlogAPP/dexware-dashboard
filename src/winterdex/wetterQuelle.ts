// Herkunft der Wetter-Momentwerte (Snapshot im Einsatz bzw. in der Fahrt) — Bauplan „Wetter staatlich“ P8, wie die App
// (WinterDex mobile/src/lib/wetterQuelle.ts, vc48; Regel 1: dieselben Namen, dieselbe Reihenfolge, derselbe Wortlaut).
//
// Der Server nennt die Herkunft in `weather.source`: bis Worker 0.8.x immer 'open-meteo'; mit dem Snapshot aus der
// Wetter-Basis 'geosphere', 'dwd', 'meteoschweiz' oder eine Kombination mit '+'; fällt die staatliche Kette aus, liefert er
// ersatzweise wieder 'open-meteo'. Optional `quelle_text` (fertiger Vermerk vom Server). CC BY 4.0 verlangt die RICHTIGE
// Namensnennung: Seiten, Listen und PDFs mit nur alten Datensätzen bleiben Zeichen für Zeichen wie bisher
// (WEATHER_SOURCE), neue nennen ihren Dienst.
// Deutschland und Schweiz (Umstellung auf ICON-D2 des Deutschen Wetterdienstes statt Open-Meteo, beschlossen 27.11.): die
// Vorhersage- und Modellwerte kommen als 'dwd' — auch in der Schweiz, dort ggf. mit Messwerten 'dwd+meteoschweiz';
// Österreich bleibt 'geosphere'. Modellnamen (ICON-D2, ICON-EU, MOSMIX) schickt der Server nie als source (Vertrag
// WinterDex backend/src/wetter/quelle.ts: nur diese vier Namen). Im Endzustand gibt es Open-Meteo nur noch in alten Datensätzen.

import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export type WetterAnbieter = 'geosphere' | 'dwd' | 'meteoschweiz' | 'open-meteo';

/** Feste Reihenfolge (wie wg_quelle_text auf dem Server): staatliche Dienste zuerst, Open-Meteo zuletzt. */
export const ANBIETER_REIHE: readonly WetterAnbieter[] = ['geosphere', 'dwd', 'meteoschweiz', 'open-meteo'];

const CC = '<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
/**
 * kurz/vermerk/html: Seiten, Listen, PDFs. karte/karteName: Fußzeile der Karte „Heute Nacht“ (ein Dienst bzw. mehrere hinter
 * „Datenquellen: “) — wortgleich mit SQL wg_quelle_text, WinterDex backend/src/wetter/quelle.ts und der App.
 */
export const ANBIETER: Readonly<Record<WetterAnbieter, { kurz: string; vermerk: string; html: string; karte: string; karteName: string }>> = {
  geosphere: {
    get kurz() { return $t('wd.wetterQuelle.geosphereAustria'); },
    get vermerk() { return $t('wd.wetterQuelle.datenquelleGeosphereAustriaData'); },
    get html() { return `${$t('wd.wetterQuelle.datenquelleGeosphereAustriaData2', { tag1: '<a href="https://data.hub.geosphere.at/">' })}</a> (${CC})`; },
    get karte() { return $t('wd.wetterQuelle.datenquelleGeosphereAustria'); },
    get karteName() { return $t('wd.wetterQuelle.geosphereAustria'); },
  },
  dwd: {
    get kurz() { return $t('wd.wetterQuelle.deutscherWetterdienst'); },
    get vermerk() { return $t('wd.wetterQuelle.datenbasisDeutscherWetterdienstE'); },
    get html() { return `${$t('wd.wetterQuelle.datenbasisDeutscherWetterdienstE3', { tag1: '<a href="https://opendata.dwd.de/">', tag2: '</a>', CC })}`; },
    get karte() { return $t('wd.wetterQuelle.datenbasisDeutscherWetterdienstE2'); },
    get karteName() { return $t('wd.wetterQuelle.deutscherWetterdienstEigeneBerec'); },
  },
  meteoschweiz: {
    kurz: 'MeteoSchweiz',
    get vermerk() { return $t('wd.wetterQuelle.quelleMeteoschweizCcBy'); },
    get html() { return `${$t('wd.wetterQuelle.quelleMeteoschweiz2', { tag1: '<a href="https://opendatadocs.meteoswiss.ch/">' })}</a> (${CC})`; },
    get karte() { return $t('wd.wetterQuelle.quelleMeteoschweiz'); },
    karteName: 'MeteoSchweiz',
  },
  'open-meteo': {
    get kurz() { return $t('wd.wetterQuelle.openMeteo'); },
    get vermerk() { return $t('wd.wetterQuelle.wetterdatenOpenMeteoCom'); },
    get html() { return `${$t('wd.wetterQuelle.wetterdatenOpenMeteoCom3', { tag1: '<a href="https://open-meteo.com/">' })}</a> (${CC})`; },
    get karte() { return $t('wd.wetterQuelle.wetterdatenOpenMeteoCom2'); },
    karteName: 'Open-Meteo.com',
  },
};

/**
 * Fußzeile der Karte aus `heute_nacht.quellen` — dieselbe Regel wie SQL wg_quelle_text (und App/Backend karteQuelleText):
 * nur exakt bekannte Dienste (z. B. 'dwd' für ICON-D2 in DE/CH), feste Reihenfolge, ohne Doppel; ein Dienst → Einzelform,
 * mehrere → „Datenquellen: …“. 'staatlich'/'modell' (Quellwerte der Bewertung) und Unbekanntes nennen keinen Dienst → null.
 */
export function karteQuelleText(quellen: readonly unknown[] | null | undefined): string | null {
  const da = new Set((quellen ?? []).filter((q): q is string => typeof q === 'string'));
  const a = ANBIETER_REIHE.filter((x) => da.has(x));
  if (!a.length) return null;
  return a.length === 1 ? ANBIETER[a[0]].karte : $t('wd.wetterQuelle.datenquellen', { join: a.map((x) => ANBIETER[x].karteName).join(', '), '#': a.length });
}

/** Zusatz, sobald ein staatlicher Dienst genannt wird (kein Anschein einer Billigung; Wortlaut wie QUELLEN_ZEILE). */
const $NICHT_BETEILIGT = () => $t('wd.wetterQuelle.ausgewertetVonWinterdexDie');
export let NICHT_BETEILIGT = $NICHT_BETEILIGT();
$modulText(() => (NICHT_BETEILIGT = $NICHT_BETEILIGT()));

const NAMEN: Readonly<Record<string, WetterAnbieter>> = {
  geosphere: 'geosphere',
  'geosphere-austria': 'geosphere',
  dwd: 'dwd',
  meteoschweiz: 'meteoschweiz',
  'open-meteo': 'open-meteo',
  openmeteo: 'open-meteo',
};

const feld = (w: unknown, k: string): unknown => (w && typeof w === 'object' ? (w as Record<string, unknown>)[k] : undefined);
/** Ein Snapshot zählt, sobald er da ist (das Dashboard zeigt auch Werte ohne Temperatur). */
const istWert = (w: unknown): boolean => !!w && typeof w === 'object';

/**
 * Dienste aus `source`, feste Reihenfolge, ohne Doppel. Fehlt `source` (leer/kein Text), gilt der Datensatz als alt
 * (bis 0.8.x kam jeder Momentwert von Open-Meteo) → ['open-meteo']. Unbekannte Namen zählen nicht (nie falsch zuordnen).
 */
export function anbieterAus(source: unknown): WetterAnbieter[] {
  if (typeof source !== 'string' || !source.trim()) return ['open-meteo'];
  const da = new Set<WetterAnbieter>();
  for (const teil of source.toLowerCase().split(/[+,;/\s]+/)) {
    const a = NAMEN[teil.trim()];
    if (a) da.add(a);
  }
  return ANBIETER_REIHE.filter((a) => da.has(a));
}

/** Vermerk des Servers am Datensatz (optional) — nur kurzer, einzeiliger Text. */
function serverVermerk(w: unknown): string | null {
  const t = feld(w, 'quelle_text');
  if (typeof t !== 'string') return null;
  const s = t.replace(/\s+/g, ' ').trim();
  return s && s.length <= 300 ? s : null;
}

/** Nur Open-Meteo (bzw. alte Datensätze) oder gar kein Wert → alles bleibt wie bisher (WEATHER_SOURCE). Unbekannte zählen nicht. */
export function nurOpenMeteo(ws: readonly unknown[]): boolean {
  return ws.filter(istWert).every((w) => {
    if (serverVermerk(w)) return false;
    const a = anbieterAus(feld(w, 'source'));
    return a.length === 0 || (a.length === 1 && a[0] === 'open-meteo');
  });
}

/** Kurzname(n) für „(…)“ hinter dem Momentwert: „Open-Meteo“, „GeoSphere Austria“, „GeoSphere Austria, MeteoSchweiz“. */
export function momentQuelleKurz(w: unknown): string | null {
  if (!istWert(w)) return null;
  const a = anbieterAus(feld(w, 'source'));
  return a.length ? a.map((x) => ANBIETER[x].kurz).join(', ') : null;
}

/** Überschrift des Momentwerts: alt „Modell-Momentwert bei Beginn“ (Open-Meteo), sonst neutral „Momentwert bei Beginn“. */
export function momentTitel(w: unknown): string {
  return !istWert(w) || nurOpenMeteo([w]) ? $t('wd.wetterQuelle.modellMomentwertBeiBeginn') : $t('wd.wetterQuelle.momentwertBeiBeginn');
}

type Vermerk = { text: string; html: string };
function vermerkeAlle(ws: readonly unknown[]): Vermerk[] {
  const da = new Set<WetterAnbieter>();
  const extra: string[] = [];
  for (const w of ws.filter(istWert)) {
    const sv = serverVermerk(w);
    if (sv) {
      if (!extra.includes(sv)) extra.push(sv);
    } else for (const x of anbieterAus(feld(w, 'source'))) da.add(x);
  }
  const fest = ANBIETER_REIHE.filter((a) => da.has(a)).map((a) => ({ text: ANBIETER[a].vermerk, html: ANBIETER[a].html }));
  return [...fest, ...extra.filter((e) => !fest.some((f) => f.text === e)).map((e) => ({ text: e, html: esc(e) }))];
}

/** Vermerke (CC BY) aller gezeigten Momentwerte — feste Reihenfolge, ohne Doppel; Server-Vermerke danach. */
export function momentVermerke(ws: readonly unknown[]): string[] {
  return vermerkeAlle(ws).map((v) => v.text);
}

/**
 * Quellenzeile unter Tabellen/Seiten und in Excel-Listen: nur alte Datensätze → genau `WEATHER_SOURCE` wie bisher; sonst
 * die vorkommenden Vermerke (mit „nicht beteiligt“; zusatz = false für eine Klammer hinter einem einzelnen Wert).
 */
export function wetterQuelle(ws: readonly unknown[] | unknown, bisher: string, zusatz = true): string {
  const liste = Array.isArray(ws) ? ws : [ws];
  if (nurOpenMeteo(liste)) return bisher;
  const v = momentVermerke(liste).join(' · ');
  return zusatz ? `${v}. ${NICHT_BETEILIGT}` : v;
}

/** Dasselbe als HTML mit Links (Druck-/PDF-Ansichten): nur alte Datensätze → genau `WEATHER_SOURCE_HTML` wie bisher. */
export function wetterQuelleHtml(ws: readonly unknown[], bisherHtml: string): string {
  if (nurOpenMeteo(ws)) return bisherHtml;
  return `${vermerkeAlle(ws).map((v) => v.html).join(' · ')}. ${esc(NICHT_BETEILIGT)}`;
}
