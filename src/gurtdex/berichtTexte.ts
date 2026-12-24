// Worte des Prüfberichts je Land, wörtlich wie im PDF der GurtDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · DGUV R 112-198 · EN 365',
    spalte: 'Ergebnis (Checkliste angelehnt an DGUV R 112-198 / EN 365)',
    arten: { visual: 'Sicht-/Funktionskontrolle', expert: 'Sachkundigen-Prüfung' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; GurtDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Prüfnachweise über die gesamte Gebrauchsdauer der Ausrüstung aufbewahren (Dokumentation je Artikel, EN 365). Erstellt am {{jetzt}} mit GurtDex — gurtdex.dexware.app. GurtDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · § 14 PSA-V · EN 365',
    spalte: 'Ergebnis (Checkliste angelehnt an EN 365 und Herstellerangaben)',
    arten: { visual: 'Sicht-/Funktionskontrolle', expert: 'Prüfung durch fachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; GurtDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Prüfnachweise über die gesamte Gebrauchsdauer der Ausrüstung aufbewahren (Dokumentation je Artikel, EN 365). Erstellt am {{jetzt}} mit GurtDex — gurtdex.dexware.app. GurtDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · VUV · EN 365 · Herstellerangaben',
    spalte: 'Ergebnis (Checkliste angelehnt an EN 365 und Herstellerangaben)',
    arten: { visual: 'Sicht-/Funktionskontrolle', expert: 'Prüfung durch sachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; GurtDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Prüfnachweise über die gesamte Gebrauchsdauer der Ausrüstung aufbewahren (Dokumentation je Artikel, EN 365). Erstellt am {{jetzt}} mit GurtDex — gurtdex.dexware.app. GurtDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste angelehnt an EN 365 und Herstellerangaben)',
    arten: { visual: 'Sicht-/Funktionskontrolle', expert: 'Prüfung durch fachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; GurtDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Prüfnachweise über die gesamte Gebrauchsdauer der Ausrüstung aufbewahren (Dokumentation je Artikel, EN 365). Erstellt am {{jetzt}} mit GurtDex — gurtdex.dexware.app. GurtDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
