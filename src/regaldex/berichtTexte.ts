// Worte des Prüfberichts je Land, wörtlich wie im PDF der RegalDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · DIN EN 15635 · DGUV Information 208-061',
    spalte: 'Ergebnis (Checkliste angelehnt an DIN EN 15635)',
    arten: { visual: 'Wöchentliche Sichtkontrolle', expert: 'Experteninspektion' },
    fuss: 'Die Experteninspektion und ihre Bewertung erfolgen durch eine zur Prüfung befähigte Person; RegalDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zur übernächsten Experteninspektion aufbewahren. Erstellt am {{jetzt}} mit RegalDex — regaldex.dexware.app. RegalDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · ÖNORM EN 15635 · AM-VO',
    spalte: 'Ergebnis (Checkliste angelehnt an ÖNORM EN 15635)',
    arten: { visual: 'Wöchentliche Sichtkontrolle', expert: 'Experteninspektion' },
    fuss: 'Die Experteninspektion und ihre Bewertung erfolgen durch eine fachkundige Person; RegalDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zur übernächsten Experteninspektion aufbewahren. Erstellt am {{jetzt}} mit RegalDex — regaldex.dexware.app. RegalDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · SN EN 15635 · VUV',
    spalte: 'Ergebnis (Checkliste angelehnt an SN EN 15635)',
    arten: { visual: 'Wöchentliche Sichtkontrolle', expert: 'Experteninspektion' },
    fuss: 'Die Experteninspektion und ihre Bewertung erfolgen durch eine sachkundige Person; RegalDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zur übernächsten Experteninspektion aufbewahren. Erstellt am {{jetzt}} mit RegalDex — regaldex.dexware.app. RegalDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste angelehnt an EN 15635)',
    arten: { visual: 'Wöchentliche Sichtkontrolle', expert: 'Experteninspektion' },
    fuss: 'Die Experteninspektion und ihre Bewertung erfolgen durch die prüfende Person; RegalDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zur übernächsten Experteninspektion aufbewahren. Erstellt am {{jetzt}} mit RegalDex — regaldex.dexware.app. RegalDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};

const AMPEL_NORM: Readonly<Record<string, string>> = { DE: 'DIN EN 15635', AT: 'ÖNORM EN 15635', CH: 'SN EN 15635' };
/** Erklärung der Ampelfarben unter dem Rechtssatz */
export const ampelText = (land: string): string =>
  `Ampelverfahren nach ${AMPEL_NORM[land] ?? 'EN 15635'}: ` +
  'Grün — Verformung unterhalb der Grenzwerte: kennzeichnen und beobachten. ' +
  'Orange — gefährlich: Feld entlasten, nicht neu belegen, Instandsetzung binnen 4 Wochen. ' +
  'Rot — sehr schwerwiegend: sofort entlasten und sperren.';
