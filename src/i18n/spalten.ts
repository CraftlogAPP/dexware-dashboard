// Import von Objektlisten (Mehrsprachigkeit Dashboard, Prüfbericht C13): Vorlage und Export tragen die Spaltenköpfe in der
// Sprache der Oberfläche — der Import erkennt sie in JEDER Sprache wieder (eine Liste aus dem finnischen Export lässt sich
// auch mit deutscher Oberfläche einlesen). Die Tabelle erzeugt tools/i18n/spalten.mjs aus den Wörterbüchern
// (src/i18n/spalten-tabelle.ts, nicht von Hand ändern); deutsche Überschriften erkennt importObjects.ts wie bisher selbst.
import { SPALTEN_AUF_DEUTSCH, SPALTEN_OBJEKTDEX } from './spalten-tabelle.ts';

/** Vergleichsform einer Überschrift: klein, ohne Akzente/Satzzeichen/Leerraum (Groß/Klein, „–“ vs. „-“ egal) */
export const kopfForm = (s: string): string =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Übersetzte Überschrift → deutsche Überschrift (Vorlage/Export); unbekannt → unverändert */
export function kopfAufDeutsch(h: string): string {
  return SPALTEN_AUF_DEUTSCH[kopfForm(h)] ?? h;
}

/** Dasselbe für den Import in ObjektDex: dazu Ansprechpartner vor Ort und die Koordinaten aus der WinterDex-Objektliste */
export function kopfAufDeutschObjektdex(h: string): string {
  return SPALTEN_OBJEKTDEX[kopfForm(h)] ?? kopfAufDeutsch(h);
}
