// Worte des Prüfberichts je Land, wörtlich wie im PDF der GerüstDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · BetrSichV § 14 · TRBS 2121-1 · DGUV Information 201-011',
    spalte: 'Ergebnis (Checkliste angelehnt an TRBS 2121-1)',
    arten: { visual: 'Inaugenscheinnahme (Nutzer)', expert: 'Prüfung durch befähigte Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine befähigte Person; GerüstDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zum Abbau des Gerüsts und darüber hinaus aufbewahren. Erstellt am {{jetzt}} mit GerüstDex — geruestdex.dexware.app. GerüstDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · BauV § 61 · ÖNORM EN 12811-1',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Kontrolle vor der Benützung (Nutzer)', expert: 'Prüfung durch fachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; GerüstDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zum Abbau des Gerüsts und darüber hinaus aufbewahren. Erstellt am {{jetzt}} mit GerüstDex — geruestdex.dexware.app. GerüstDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · BauAV · SN EN 12811-1',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Kontrolle vor der Benutzung (Nutzer)', expert: 'Prüfung durch sachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; GerüstDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zum Abbau des Gerüsts und darüber hinaus aufbewahren. Erstellt am {{jetzt}} mit GerüstDex — geruestdex.dexware.app. GerüstDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Kontrolle vor der Benutzung (Nutzer)', expert: 'Gründliche Prüfung (prüfende Person)' },
    fuss: 'Prüfung und Bewertung erfolgen durch die prüfende Person; GerüstDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfberichte mindestens bis zum Abbau des Gerüsts und darüber hinaus aufbewahren. Erstellt am {{jetzt}} mit GerüstDex — geruestdex.dexware.app. GerüstDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
