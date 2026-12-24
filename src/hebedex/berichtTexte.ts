// Worte des Prüfberichts je Land, wörtlich wie im PDF der HebeDex-App (mobile/src/types.ts, i18n/de/pdf.ts). Bitte immer dort ändern und
// hierher übernehmen; tests/bericht-wie-app.test.mjs vergleicht beide. Den Rechtssatz selbst nennt LEGAL_BASIS in types.ts.
import type { BerichtTexte } from '../pruefen/berichtLand.ts';

export const BERICHT_TEXTE: BerichtTexte = {
  DE: {
    kopf: ' · DGUV Regel 109-017 · BetrSichV',
    spalte: 'Ergebnis (Checkliste / Messwerte)',
    arten: { visual: 'Sichtkontrolle vor Gebrauch', expert: 'Wiederkehrende Prüfung', crack: 'Rissprüfung (Kette)' },
    fuss: 'Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Die Bewertung der Teile liegt bei der befähigten bzw. fachkundigen Person; HebeDex dokumentiert Termin, Ergebnis und Messwerte. Erstellt am {{jetzt}} mit HebeDex — hebedex.dexware.app. HebeDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  AT: {
    kopf: ' · AM-VO § 8',
    spalte: 'Ergebnis (Checkliste / Messwerte)',
    arten: { visual: 'Sichtkontrolle vor Gebrauch', expert: 'Wiederkehrende Prüfung', crack: 'Rissprüfung (Kette)' },
    fuss: 'Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Die Bewertung der Teile liegt bei der befähigten bzw. fachkundigen Person; HebeDex dokumentiert Termin, Ergebnis und Messwerte. Erstellt am {{jetzt}} mit HebeDex — hebedex.dexware.app. HebeDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  CH: {
    kopf: ' · VUV',
    spalte: 'Ergebnis (Checkliste / Messwerte)',
    arten: { visual: 'Sichtkontrolle vor Gebrauch', expert: 'Wiederkehrende Prüfung', crack: 'Rissprüfung (Kette)' },
    fuss: 'Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Die Bewertung der Teile liegt bei der befähigten bzw. fachkundigen Person; HebeDex dokumentiert Termin, Ergebnis und Messwerte. Erstellt am {{jetzt}} mit HebeDex — hebedex.dexware.app. HebeDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
  sonst: {
    spalte: 'Ergebnis (Checkliste / Messwerte)',
    arten: { visual: 'Sichtkontrolle vor Gebrauch', expert: 'Wiederkehrende Prüfung', crack: 'Rissprüfung (Kette)' },
    fuss: 'Einträge sind unveränderlich; Korrekturen nur als gekennzeichnete Stornierung mit Begründung, Instandsetzungen und Aussonderungen mit Vermerk, Name und Zeitstempel. Die Bewertung der Teile liegt bei der prüfenden Person; HebeDex dokumentiert Termin, Ergebnis und Messwerte. Erstellt am {{jetzt}} mit HebeDex — hebedex.dexware.app. HebeDex ist ein privates Produkt von Dexware, keine Behörden-App und keine Rechtsberatung.',
  },
};
