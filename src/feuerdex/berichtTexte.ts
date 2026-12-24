// Worte des Prüfberichts je Land, wörtlich wie im PDF der FeuerDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · ASR A2.2 / DIN 14406-4 · BetrSichV',
    spalte: 'Ergebnis (Checkliste angelehnt an ASR A2.2 / DIN 14406-4)',
    arten: { visual: 'Sichtkontrolle', expert: 'Sachkundigen-Prüfung (DIN 14406-4)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige bzw. befähigte Person; FeuerDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit FeuerDex — feuerdex.dexware.app. FeuerDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · § 13 AStV · TRVB 124 F',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Überprüfung durch fachkundige Person (§ 13 AStV)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; FeuerDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit FeuerDex — feuerdex.dexware.app. FeuerDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · VKF-Brandschutzvorschriften · VUV · Herstellerangaben',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Wartung durch sachkundige Person (Herstellerangaben)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; FeuerDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit FeuerDex — feuerdex.dexware.app. FeuerDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Prüfung durch fachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch die eingetragene Person; FeuerDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise so lange aufbewahren, wie es die örtlichen Vorschriften verlangen. Erstellt am {{jetzt}} mit FeuerDex — feuerdex.dexware.app. FeuerDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
