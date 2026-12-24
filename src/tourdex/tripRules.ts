// Regeln der geschlossenen Form (GoBD) für Fahrten — wie die TourDex-App (AppContext.tsx: bestätigte Fahrten bleiben im
// Fahrtenbuch, nur unbestätigte dürfen verschwinden; Storno statt Löschen). Reine Logik, getestet in
// tests/tourdex-fahrtenbuch.test.mjs.

/** Bestätigung ist endgültig: Einmal bestätigt bleibt bestätigt — auch wenn ein Formular „nein“ schickt. */
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/td.ts';

export function naechsteBestaetigung(vorher: unknown, gewuenscht: boolean): boolean {
  return vorher === true || gewuenscht === true;
}

/** Darf diese Fahrt gelöscht werden? Nur unbestätigte; bestätigte werden storniert und bleiben im Fahrtenbuch. */
export function darfLoeschen(data: Record<string, unknown> | null | undefined): boolean {
  return !!data && data.confirmed !== true;
}

const $LOESCHEN_GESPERRT_TEXT = () => $t('td.tripRules.dieseFahrtIstBestaetigt');
export let LOESCHEN_GESPERRT_TEXT = $LOESCHEN_GESPERRT_TEXT();
$modulText(() => (LOESCHEN_GESPERRT_TEXT = $LOESCHEN_GESPERRT_TEXT()));
