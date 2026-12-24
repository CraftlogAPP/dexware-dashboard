// Worte des Prüfberichts je Land, wörtlich wie im PDF der LeiterDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · BetrSichV / TRBS 2121-2 · DGUV Information 208-016',
    spalte: 'Ergebnis (Checkliste angelehnt an DGUV-I 208-016)',
    arten: { visual: 'Sichtkontrolle', expert: 'Regelmäßige Prüfung (befähigte Person)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine befähigte Person; LeiterDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit LeiterDex — leiterdex.dexware.app. LeiterDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · AM-VO · ÖNORM EN 131',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Regelmäßige Prüfung (fachkundige Person)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; LeiterDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit LeiterDex — leiterdex.dexware.app. LeiterDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · VUV · SN EN 131',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Regelmäßige Prüfung (sachkundige Person)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; LeiterDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit LeiterDex — leiterdex.dexware.app. LeiterDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Regelmäßige Prüfung (prüfende Person)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine geeignete Person; LeiterDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise so lange aufbewahren, wie es die örtlichen Vorschriften verlangen. Erstellt am {{jetzt}} mit LeiterDex — leiterdex.dexware.app. LeiterDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
