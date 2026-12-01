// Regeln der geschlossenen Form (GoBD) für Fahrten — wie die TourDex-App (AppContext.tsx: bestätigte Fahrten bleiben im
// Fahrtenbuch, nur unbestätigte dürfen verschwinden; Storno statt Löschen). Reine Logik, getestet in
// tests/tourdex-fahrtenbuch.test.mjs.

/** Bestätigung ist endgültig: Einmal bestätigt bleibt bestätigt — auch wenn ein Formular „nein“ schickt. */
export function naechsteBestaetigung(vorher: unknown, gewuenscht: boolean): boolean {
  return vorher === true || gewuenscht === true;
}

/** Darf diese Fahrt gelöscht werden? Nur unbestätigte; bestätigte werden storniert und bleiben im Fahrtenbuch. */
export function darfLoeschen(data: Record<string, unknown> | null | undefined): boolean {
  return !!data && data.confirmed !== true;
}

export const LOESCHEN_GESPERRT_TEXT =
  'Diese Fahrt ist bestätigt und bleibt im Fahrtenbuch (unveränderbares Fahrtenbuch). Statt zu löschen bitte stornieren.';
