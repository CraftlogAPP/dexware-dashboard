// Gratis-Grenze je Straßen-Tour (entschieden 12.12.2026): rein, ohne App-Abhängigkeiten — lib/entitlement reicht sie
// weiter, scripts/test-tour-gratis.js prüft sie.
/**
 * Gratis: bis zu 3 Straßen je Straßen-Tour, mit Pro beliebig viele (bis TOUR_MAX_ABSCHNITTE). Entschieden 12.12.2026
 * (Prüfbericht Punkt 5). Gleicher Wert am Server: public.wd_tour_gratis_max_strassen() (NACHTRAG-TOUREN) — der Server
 * prüft neue Touren und MEHR Straßen als vorher; null = aus.
 * Nach dem Ende von Pro bleiben Touren mit mehr Straßen fahrbar und bearbeitbar (umbenennen, neu aufnehmen mit gleich
 * vielen Straßen) — welche Tour aktiv bleibt, regelt wie bisher die Gratis-Auswahl (1 aktive Tour, lib/gratisGate).
 */
export const TOUR_GRATIS_MAX_STRASSEN: number | null = 3;

/**
 * Erlaubte Zahl an Straßen für diese Tour: die Gratis-Grenze — eine bestehende Tour mit mehr Straßen (aus Pro-Zeiten)
 * behält ihre Zahl (bisher). null = keine Grenze.
 */
export const tourStrassenGrenze = (bisher = 0, max: number | null = TOUR_GRATIS_MAX_STRASSEN): number | null =>
  max == null ? null : Math.max(max, bisher);

/** Darf eine Tour mit `anzahl` Straßen gespeichert werden? Pro oder Grenze aus → immer. */
export const tourStrassenErlaubt = (anzahl: number, pro: boolean, max: number | null = TOUR_GRATIS_MAX_STRASSEN, bisher = 0): boolean => {
  const g = tourStrassenGrenze(bisher, max);
  return pro || g == null || anzahl <= g;
};

/**
 * Beim Anlegen: statt „▶ Straße starten“ den Gratis-Hinweis zeigen? Nur ohne Pro (sicher bekannt: pro === false), wenn
 * keine Straße offen ist und die erlaubte Zahl schon markiert ist. Pro unbekannt (null) → nie sperren (Server entscheidet).
 */
export const tourStrassenGesperrt = (p: { pro: boolean | null; anzahl: number; offen: boolean; bisher?: number; max?: number | null }): boolean => {
  const g = tourStrassenGrenze(p.bisher ?? 0, p.max === undefined ? TOUR_GRATIS_MAX_STRASSEN : p.max);
  return p.pro === false && g != null && !p.offen && p.anzahl >= g;
};

/**
 * Anzeige-Texte (Mehrsprachigkeit 16.12.2026): Standard = Deutsch wie bisher — die Büro-Ansicht übernimmt die Datei 1:1.
 * Die App setzt andere Sprachen mit setzeTourGratisTexte() (src/i18n/kopien/tourGratis.ts). Keine Importe hier.
 */
export const TOUR_GRATIS_TEXTE = {
  grenze: (max: number) => `Gratis: bis zu ${max} Straßen je Tour. Mit Pro beliebig viele.`, // i18n-ok: Standardtext der Büro-Kopie (App: i18n/kopien/tourGratis.ts)
};

/** Texte setzen (App: Sprache gewechselt) — nur die genannten, der Rest bleibt */
export function setzeTourGratisTexte(teil: Partial<typeof TOUR_GRATIS_TEXTE>): void {
  Object.assign(TOUR_GRATIS_TEXTE, teil);
}

export const tourStrassenGrenzeText = (max: number) => TOUR_GRATIS_TEXTE.grenze(max);
