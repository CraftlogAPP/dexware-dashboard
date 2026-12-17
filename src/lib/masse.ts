// Maße der USA im WinterDex-Dashboard (Update 2, U7 — wie die App mobile/src/i18n/format.ts und die Kunden-Seite
// src/kunden/kundenSprache.ts): °F, in, mph, ft, mi — genau dann, wenn das amerikanische Englisch gilt (usMasse: Region US,
// im Nachweis das Land des Betriebs, sonst ein Browser „en-US“). Die Einheit im Text trägt die en-US-Überlagerung
// (tools/i18n/enUS.mjs MASSE_US); hier wird nur der Wert umgerechnet. Deutsch und jede andere Sprache: alle …Wert-Funktionen
// geben den Wert unverändert zurück, die …Text-Funktionen rufen die Aufrufer nur mit usMasse() auf — metrisch bleibt alles
// Zeichen für Zeichen wie bisher. Gespeichert bleibt alles metrisch (nur die Anzeige wird umgerechnet).
import { $gebiet, usMasse } from '../i18n/index.ts';

export { usMasse };

const runde = (x: number, stellen: number): number => {
  const f = 10 ** stellen;
  const r = Math.round(x * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

/** Zahl im Format des Gebiets (en-US: „1,234.5“), höchstens `stellen` Nachkommastellen, mindestens `min` */
export function masseZahl(x: number, stellen: number, min = 0): string {
  return runde(x, stellen).toLocaleString($gebiet('de-DE'), { minimumFractionDigits: min, maximumFractionDigits: stellen });
}

/** Wert umrechnen, nur in den USA und nur, wenn es eine Zahl ist (null/undefined bleiben, wie sie sind) */
const um = <T extends number | null | undefined>(x: T, f: (x: number) => number): T => (typeof x === 'number' && usMasse() ? (f(x) as T) : x);

/** Kurze Länge (GPS-Genauigkeit, Abstand zum Objekt, Schwellen): Meter bzw. Fuß (ganz, wie die App laengeWert). */
export const laengeWert = <T extends number | null | undefined>(m: T): T => um(m, (x) => Math.round(x * 3.28084));
/** Temperatur: °C bzw. °F (eine Nachkommastelle, wie die App tempWert). */
export const tempWert = <T extends number | null | undefined>(c: T): T => um(c, (x) => runde((x * 9) / 5 + 32, 1));
/** Neuschnee: cm bzw. Zoll (eine Nachkommastelle). */
export const schneeWert = <T extends number | null | undefined>(cm: T): T => um(cm, (x) => runde(x / 2.54, 1));
/** Wind: km/h bzw. mph (ganz). */
export const windWert = <T extends number | null | undefined>(kmh: T): T => um(kmh, (x) => Math.round(x / 1.609344));
/** Strecke in km: Kilometer bzw. Meilen. */
export const streckeWert = <T extends number | null | undefined>(km: T): T => um(km, (x) => x / 1.609344);

/** Niederschlag als Zahl-Text: metrisch genau `metrisch(mm)` (wie bisher), in den USA Zoll mit zwei Nachkommastellen. */
export function niederschlagZahl(mm: number, metrisch: (mm: number) => string): string {
  return usMasse() ? masseZahl(mm / 25.4, 2) : metrisch(mm);
}

// --- nur in den USA (Aufrufer prüfen usMasse()) ------------------------------------------------------------------------

/** „27.5 °F“ */
export const usTemp = (c: number): string => `${masseZahl((c * 9) / 5 + 32, 1)} °F`;
/** „0.6 in“ (Neuschnee) */
export const usSchnee = (cm: number): string => `${masseZahl(cm / 2.54, 1)} in`;
/** „0.04 in“ (Niederschlag) */
export const usNiederschlag = (mm: number): string => `${masseZahl(mm / 25.4, 2)} in`;
/** „12 mph“ */
export const usWind = (kmh: number): string => `${masseZahl(kmh / 1.609344, 0)} mph`;

/** Unter so vielen Meilen zeigt die Anzeige Fuß (≈ 528 ft) — wie die App (i18n/kopien/geo.ts) und Navigations-Apps. */
const FUSS_BIS_MEILEN = 0.1;

/** Strecke in Metern wie die App geo.ts distanz: unter 0,1 mi Fuß (auf 10 gerundet), sonst Meilen (unter 10 mit einer Stelle). */
export function usDistanz(m: number): string {
  const mi = Math.max(0, m) / 1609.344;
  if (mi < FUSS_BIS_MEILEN) return `${masseZahl(Math.round((m * 3.28084) / 10) * 10, 0)} ft`;
  const stellen = mi < 10 ? 1 : 0;
  return `${masseZahl(mi, stellen, stellen)} mi`;
}

/** Strecke in Metern wie die App strassenTour meter: ab 1000 m Meilen mit einer Stelle, darunter ganze Fuß. */
export function usMeter(m: number): string {
  return m >= 1000 ? `${masseZahl(Math.round(m / 160.9344) / 10, 1)} mi` : `${masseZahl(Math.round(Math.round(m) * 3.28084), 0)} ft`;
}

/** Meilen immer mit einer Nachkommastelle („2.0 mi“ — Zeitleiste der Fahrt, wie fmtKm). */
export const usMeilen1 = (m: number): string => `${masseZahl(Math.max(0, m) / 1609.344, 1, 1)} mi`;

/** Maßstab einer Karte in Fuß/Meilen: die erste runde Länge, die mindestens `minM` Meter lang ist (wie die metrische Auswahl
 *  10 m … 20 km) → Länge in Metern und Beschriftung („500 ft“, „0.5 mi“, „2 mi“). */
export function usMassstabAb(minM: number): { meter: number; text: string } {
  const STUFEN: readonly [number, string][] = [
    ...[20, 50, 100, 200, 500, 1000, 2000].map((ft): [number, string] => [ft * 0.3048, `${masseZahl(ft, 0)} ft`]),
    ...[0.5, 1, 2, 5, 10].map((mi): [number, string] => [mi * 1609.344, `${masseZahl(mi, 1)} mi`]),
  ];
  const [meter, text] = STUFEN.find(([m]) => m >= minM) ?? STUFEN[STUFEN.length - 1];
  return { meter, text };
}
