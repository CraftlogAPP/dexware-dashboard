// Hinweis auf die anderen Dexware-Apps im Fuß der Nachweis-Seite (Kunden-Link, „Weitere Apps für Objektbetreuung und
// Prüfpflichten: dexware.app“) — 17.12.2026 dieselbe Regel wie die Menüeinträge des Dashboards (winterdex/wetterFaehig.ts
// dexwareAngeboteSichtbar): nur auf einer deutschen Seite und für Betriebe in DE/AT/CH/LI oder ohne (gültiges) Land.
// Grund: die anderen Apps gibt es nur auf Deutsch, ihre Prüfpflichten (DGUV, TRBS, ÖNORM …) gelten nur dort — anderswo
// wäre der Hinweis Werbung für etwas, das nicht geht, und eine Pflicht, die es dort so nicht gibt.
// Eigene kleine Datei: die Kunden-Seite lädt den Übersetzungskern des Dashboards nicht (src/i18n/index.ts).
export function dexwareHinweisZeigen(sprache: string, land: string | null | undefined): boolean {
  if (sprache !== 'de') return false;
  const c = String(land ?? '').toUpperCase();
  return !/^[A-Z]{2}$/.test(c) || c === 'DE' || c === 'AT' || c === 'CH' || c === 'LI';
}
