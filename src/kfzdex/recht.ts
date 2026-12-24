// Rechtsbezug in KfzDex — Wortlaut wie in der App (KfzDex/src/lib/quellen.ts, screens/UvvCheckScreen.tsx). KfzDex hat keine
// Länderwahl: DGUV Vorschrift 70 und § 21 StVG gelten nur in Deutschland. Deshalb steht im Dashboard nie „DGUV Vorschrift 70“
// ohne den Zusatz „(Deutschland)“ oder den Satz zum Geltungsbereich. Test: tests/kfzdex-recht.test.mjs.

/** Kurz, hinter einer Frist */
export const UVV_GRUNDLAGE = 'DGUV Vorschrift 70 (Deutschland)';

/** Geltungsbereich — steht in der App bei der Prüfung und in den Einstellungen */
export const LAENDER_HINWEIS =
  'Für Betriebe in Deutschland (DGUV Vorschrift 70, § 21 StVG). In Österreich und der Schweiz gelten eigene Vorschriften (AT: KFG § 57a und AM-VO § 8).';

/** Über der Checkliste der UVV-Prüfung */
export const CHECKLISTE_HINWEIS = `Checkliste angelehnt an DGUV Vorschrift 70 – den Prüfumfang legt der Sachkundige fest (DGUV Grundsatz 314-003). ${LAENDER_HINWEIS}`;
