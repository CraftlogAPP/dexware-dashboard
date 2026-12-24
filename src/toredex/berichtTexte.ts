// Worte des Prüfberichts je Land, wörtlich wie im PDF der ToreDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · ASR A1.7 / DGUV I 208-022 · BetrSichV',
    spalte: 'Ergebnis (Checkliste angelehnt an ASR A1.7 / DGUV I 208-022)',
    arten: { visual: 'Sichtkontrolle', expert: 'Sachkundigen-Prüfung (ASR A1.7)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige bzw. befähigte Person; ToreDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit ToreDex — toredex.dexware.app. ToreDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · § 8 AM-VO',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Wiederkehrende Prüfung durch fachkundige Person (§ 8 AM-VO)' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine fachkundige Person; ToreDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit ToreDex — toredex.dexware.app. ToreDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · VUV · Herstellerangaben',
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Periodische Prüfung durch sachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch eine sachkundige Person; ToreDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise mindestens bis zur übernächsten regelmäßigen Prüfung aufbewahren. Erstellt am {{jetzt}} mit ToreDex — toredex.dexware.app. ToreDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste)',
    arten: { visual: 'Sichtkontrolle', expert: 'Prüfung durch fachkundige Person' },
    fuss: 'Prüfung und Bewertung erfolgen durch die eingetragene Person; ToreDex dient der Dokumentation. Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen mit Vermerk, Name und Zeitstempel. Prüfnachweise so lange aufbewahren, wie es die örtlichen Vorschriften verlangen. Erstellt am {{jetzt}} mit ToreDex — toredex.dexware.app. ToreDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
