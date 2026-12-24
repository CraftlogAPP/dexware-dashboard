// Fahrt bearbeiten: Was niemand angefasst hat, bleibt genau so gespeichert (24.12.2026, gleiche Regel wie die App). Das Formular
// zeigt Zeiten nur auf die Minute und Strecken gerundet. Vorher ging beim Speichern die Sekunde bzw. die Nachkommastelle
// verloren, und der Änderungsnachweis nannte Änderungen, die niemand gemacht hat.
// Getestet in tests/tourdex-fahrtenbuch.test.mjs.
import type { FormValues } from '../components/form';
import { isoFromLocal, localFromIso, num, s } from '../lib/formWerte';
import { inMeilen, streckeAusFeld, streckeFeld } from './land';

type Feld = FormValues[string];

/** Zeitfeld → ISO: unberührt = der gespeicherte Zeitpunkt samt Sekunden (auch in der doppelten Stunde der Zeitumstellung) */
export function zeitAusFeld(v: Feld, bisher: string | null | undefined): string | null {
  return bisher && s(v) === localFromIso(bisher) ? bisher : isoFromLocal(v);
}

/** Textfeld: unberührt (bis auf Leerzeichen am Rand) = der gespeicherte Text */
export function textAusFeld(v: Feld, bisher: string | null | undefined): string {
  return bisher && s(v) === bisher.trim() ? bisher : s(v);
}

/** Streckenfeld → Kilometer: unberührt = der gespeicherte Wert (auch 0), neue Kilometer auf eine Stelle; null = keine gültige Strecke */
export function kmAusFeld(v: Feld, bisher: number | null | undefined): number | null {
  if (bisher != null && s(v) === streckeFeld(bisher, 1)) return bisher;
  const n = num(v);
  if (n == null || n <= 0) return null;
  const km = streckeAusFeld(n, bisher, 1);
  // sehr kurze Strecken nicht auf 0 runden
  return km === bisher || inMeilen() || km < 0.1 ? km : Number(km.toFixed(1));
}

/** „Ende nach Start“ nur prüfen, wenn eine Zeit geändert wurde — sonst ließe sich eine Fahrt ohne Dauer gar nicht mehr bearbeiten */
export function endeVorStart(startTime: string, endTime: string, bisher: { startTime: string; endTime: string } | null): boolean {
  if (bisher && startTime === bisher.startTime && endTime === bisher.endTime) return false;
  return new Date(endTime).getTime() <= new Date(startTime).getTime();
}
