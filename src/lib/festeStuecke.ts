// Nachweise zum Drucken: Was zusammengehört, bricht in schmalen Spalten nicht mehr mittendrin um — „06:20 ⏎ Uhr“,
// „13,8 ⏎ km“, „Do ⏎ 03.12.“, „klo ⏎ 17.30“, „11. 12. ⏎ 2026“ (22.12.2026). Läuft einmal beim Drucken über das fertige HTML
// (print.ts, alle Apps) statt an jeder Textstelle einzeln, damit neue Sätze und Sprachen von selbst dabei sind. Geändert wird nur das Leerzeichen dazwischen
// (geschütztes Leerzeichen U+00A0); Attribute, Stil, Skript, Zeichnungen und der Titel (= Dateiname) bleiben unberührt.

/** Einheiten und Uhrzeit-Zusätze, die hinter einer Zahl stehen (alle 14 Sprachen) */
const EINHEIT =
  'mm|cm|km|m|kg|g|l|t|ft|mi|lbs?|yd|in|h|s|K|%|°C|°F|AM|PM|UTC|Uhr|uur|Min|min|Std|std|t|tim|hod|godz|óra|perc|ч|мин|г|м|км|см|мм|кг|л|с';
/** Wörter, die vor einer Uhrzeit stehen („kl. 05:40“, „alle 05:40“) */
const VOR_UHRZEIT = 'kl\\.?|klo|ore|alle|ora|orele|la|at|à|om|um|ab|bis|do|od|v|o|в|до|от';

const REGELN: readonly (readonly [RegExp, string])[] = [
  // Zahl + Einheit: „13,8 km“, „06:20 Uhr“, „±6 m“, „2026 г.“
  [new RegExp(`(\\d) (?=(?:${EINHEIT})(?![\\p{L}\\d]))`, 'gu'), '$1\u00a0'],
  // Wort + Uhrzeit: „klo 17.30“, „ore 16:31“ (kein Datum „3.12.2026“: dahinter keine weitere Zahl)
  [new RegExp(`(?<![\\p{L}\\d])(${VOR_UHRZEIT}) (?=\\d{1,2}[:.]\\d{2}(?!\\.?\\d))`, 'giu'), '$1\u00a0'],
  // Wochentag + Datum: „Do 03.12.“, „čt 03. 12.“, „tors 2026-12-03“, „Thu 12/03“
  [/(?<![\p{L}\d])(\p{L}{2,4}[.,]{0,2}) (?=(?:\d{1,2}\. ?\d{1,2}\.|\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}(?!\d)|\d{4}\. \d{1,2}\.))/gu, '$1\u00a0'],
  // Datum mit Leerzeichen: „03. 12. 2026“, „2026. 12. 03.“
  [/(?<!\d)(\d{1,2}\.|\d{4}\.) (?=\d{1,2}\.(?!\d)|\d{4}(?!\d))/g, '$1\u00a0'],
];

const fest = (text: string): string => REGELN.reduce((s, [von, nach]) => s.replace(von, nach), text);

/** Geschützte Leerzeichen in den sichtbaren Texten eines fertigen HTML-Nachweises (mehrfach anwendbar, Ergebnis gleich). */
export function festeStuecke(html: string): string {
  return html.replace(/<(style|script|svg|title)\b[\s\S]*?<\/\1>|<[^>]*>|[^<]+/gi, (teil) => (teil[0] === '<' ? teil : fest(teil)));
}
