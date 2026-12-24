// Sprache der Unterweisung im Nachweis — Namen und Wortlaut wie in der App (SchutzDex/src/lib/sprachen.ts). Die App zeigt
// eine Übersetzung neben dem deutschen Text; im Dashboard wird nur auf Deutsch unterwiesen.
// Abgleich mit der App: tests/schutzdex-nachweis-pdf.test.mjs

const NAME: Record<string, string> = {
  bg: 'Bulgarisch',
  da: 'Dänisch',
  en: 'Englisch',
  fi: 'Finnisch',
  fr: 'Französisch',
  it: 'Italienisch',
  hr: 'Kroatisch',
  nl: 'Niederländisch',
  nb: 'Norwegisch',
  pl: 'Polnisch',
  ro: 'Rumänisch',
  sv: 'Schwedisch',
  cs: 'Tschechisch',
  tr: 'Türkisch',
  hu: 'Ungarisch',
};

/** Zeile „Sprache“ im Nachweis. null = steht nicht im Nachweis (vor 12/2026). */
export function nachweisSprache(code: string | null | undefined): { text: string; zusatz: string | null } | null {
  if (!code) return null;
  if (code === 'de') return { text: 'Deutsch', zusatz: null };
  // Unbekanntes Kürzel (neuere App-Version hat gespeichert): lieber das Kürzel zeigen als „Deutsch“ behaupten.
  const name = NAME[code] ?? code.toUpperCase();
  return { text: `Deutsch und ${name}`, zusatz: `${name} automatisch übersetzt` };
}
