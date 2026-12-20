// WinterDex-spezifische Anzeige-Helfer (Domänenwissen bleibt im winterdex-Ordner).

import { fmtNum } from '../lib/format';
import type { WeatherSnapshot } from './types';
import { wetterQuelle, wetterQuelleHtml } from './wetterQuelle';
import { streumittelName } from './streumittel';
import { $t, $modulText } from '../i18n/index.ts';
import { niederschlagZahl, schneeWert, usMasse, usTemp, windWert } from '../lib/masse.ts';
import { streuMengeText } from './streuUS';
import '../i18n/de/wd.ts';

/**
 * Namensnennung der Wetterdaten (Lizenz CC BY 4.0) — überall, wo Wetter steht: PDFs, Excel-Listen, Seiten. Wie die App.
 * Seit „Wetter staatlich“ (P8) gilt sie nur noch für alte bzw. Open-Meteo-Datensätze: Die Stellen unten nehmen
 * quelleFuer/quelleFuerHtml mit den gezeigten Momentwerten (nur alte Datensätze → genau dieser Text).
 */
const $WEATHER_SOURCE = () => $t('wd.labels.wetterdatenOpenMeteoCom');
export let WEATHER_SOURCE = $WEATHER_SOURCE();
$modulText(() => (WEATHER_SOURCE = $WEATHER_SOURCE()));
/** Dasselbe als HTML mit Links (für die Druck-/PDF-Ansichten). */
const $WEATHER_SOURCE_HTML = () => `${$t('wd.labels.wetterdatenOpenMeteoCom2', { tag1: '<a href="https://open-meteo.com/">', tag2: '</a>', tag3: '<a href="https://creativecommons.org/licenses/by/4.0/">' })}</a>)`;
export let WEATHER_SOURCE_HTML = $WEATHER_SOURCE_HTML();
$modulText(() => (WEATHER_SOURCE_HTML = $WEATHER_SOURCE_HTML()));

/** Quellenzeile für die GEZEIGTEN Momentwerte (Herkunft je Datensatz aus weather.source, wetterQuelle.ts) */
export const quelleFuer = (ws: readonly unknown[] | unknown, zusatz = true): string => wetterQuelle(ws, WEATHER_SOURCE, zusatz);
/**
 * Quellenzeile unter einer Liste (Seiten, Excel): ohne einen einzigen Wetterwert '' — dann gibt es nichts zu nennen
 * (wie das App-PDF). Seit 18.12.2026 im Ausland, seit 20.12.2026 auch in DE/AT/CH und ohne Land (vorher stand dort
 * „Wetterdaten: Open-Meteo.com“ unter Listen ganz ohne Wetterwerte). Mit Werten: Quelle je Datensatz (quelleFuer).
 * `land` bleibt im Aufruf, damit die Seiten das Land des Betriebs weiterreichen (Länder-Regeln können folgen).
 */
export const quelleListe = (ws: readonly unknown[], _land: string | null | undefined): string =>
  !ws.some((w) => !!w && typeof w === 'object') ? '' : quelleFuer(ws);
/** Dasselbe als HTML mit Links (Druck-/PDF-Ansichten) */
export const quelleFuerHtml = (ws: readonly unknown[]): string => wetterQuelleHtml(ws, WEATHER_SOURCE_HTML);

/** Kompakte Wetterzeile, gleiche Logik wie mobile lib/weather.ts */
export function weatherLabel(w: WeatherSnapshot | null | undefined): string {
  if (!w) return '—';
  const parts: string[] = [];
  if (typeof w.temp_c === 'number') parts.push(usMasse() ? usTemp(w.temp_c) : `${fmtNum(w.temp_c)} °C`);
  if (typeof w.snowfall_cm === 'number' && w.snowfall_cm > 0) {
    parts.push($t('wd.labels.schneefallCm', { fmtNum: fmtNum(schneeWert(w.snowfall_cm)) }));
  } else if (typeof w.precip_mm === 'number' && w.precip_mm > 0) {
    parts.push($t('wd.labels.niederschlagMm', { fmtNum: niederschlagZahl(w.precip_mm, fmtNum) }));
  }
  if (typeof w.wind_kmh === 'number' && w.wind_kmh >= 20) {
    parts.push($t('wd.labels.windKmH', { fmtNum: fmtNum(windWert(w.wind_kmh)) }));
  }
  return parts.length ? parts.join(' · ') : '—';
}

/** Streumittel-Label, einheitlich in Listen, Detail und PDF. */
export function gritLabel(material: string | null, amount: string | null): string {
  if (!material) return '—';
  const name = streumittelName(material);
  return amount ? `${name} (${streuMengeText(amount)})` : name; // USA: lb/gal (gespeichert metrisch)
}

/**
 * Jüngster nicht-stornierter Einsatz je Objekt.
 * Erwartet ops absteigend nach started_at sortiert (so liefern die Queries).
 */
export function lastOpByProperty<T extends { property_id: string; canceled: boolean }>(
  ops: T[],
): Map<string, T> {
  const map = new Map<string, T>();
  for (const op of ops) {
    if (op.canceled) continue;
    if (!map.has(op.property_id)) map.set(op.property_id, op);
  }
  return map;
}

/** Schnelle Namens-Auflösung property_id → Name für Tabellen. */
export function propertyNameMap(props: { id: string; name: string }[]): Map<string, string> {
  return new Map(props.map((p) => [p.id, p.name]));
}
