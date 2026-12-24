// Ortung im Browser ohne React — damit die Regeln einzeln prüfbar sind (tests/gps-nachfragen.test.mjs). Benutzt von gps.ts.

import type { GpsFix } from './store';

export const GPS_GOOD_M = 20; // ab hier gilt die Position als genau
export const GPS_WEAK_M = 50; // ungenauer = schwacher Nachweis (PDF warnt ab hier)
/** Ist die letzte Position so alt, wird nachgefragt — vor der Grenze von 2 Minuten, ab der es kein „Ende“ mehr gibt. */
export const GPS_NACHFRAGE_MS = 60_000;
const GPS_PRUEFTAKT_MS = 10_000;
const GPS_PAUSE_MS = 1000;

const genau = (f: GpsFix) => f.accuracy ?? 9999;

/**
 * Beginn-Stempel nach einer neuen Position: Die genaueste der ersten 20 s zählt (früher fertig ab ±10 m). Danach steht ein
 * brauchbarer Beginn fest, spätere Positionen ändern ihn nicht mehr. Nur ein ungenauer (über ±50 m) wird weiter verbessert.
 */
export function waehleBeginn(best: GpsFix | null, fest: boolean, fix: GpsFix, langsam: boolean): { beginn: GpsFix; fest: boolean } {
  if (best && (fest || (langsam && genau(best) <= GPS_WEAK_M))) return { beginn: best, fest: true };
  const beginn = !best || genau(fix) < genau(best) ? fix : best;
  return { beginn, fest: genau(beginn) <= 10 || (langsam && genau(beginn) <= GPS_WEAK_M) };
}

export interface OrtungOpts {
  geo: Pick<Geolocation, 'watchPosition' | 'clearWatch'>;
  sichtbar: () => boolean;
  /** Zeitpunkt der letzten Position (ISO), null = noch keine */
  letzteAt: () => string | null;
  onPosition: (pos: GeolocationPosition) => void;
  onFehler: (err: GeolocationPositionError) => void;
}

/**
 * Dauer-Ortung, die auch bei einem ruhenden Gerät frisch bleibt: Laptop oder Tablet ohne GPS-Chip melden oft minutenlang
 * nichts, solange sie stehen — dann fehlte „Ende“ bei jeder längeren Erfassung. Ist die letzte Position älter als eine
 * Minute und die Seite sichtbar, wird die Ortung ab- und nach einer Sekunde neu angemeldet.
 *
 * Bewusst KEIN getCurrentPosition: Neben einer laufenden Dauer-Ortung fragen Chrome und Edge damit nicht neu, sondern warten auf
 * deren nächste Meldung (ausprobiert 24.12.2026 mit Edge 159: Zeitüberschreitung). Erst wenn niemand mehr zuhört, verwirft der Browser
 * die gemerkte Position und ermittelt sie neu — darum auch die kurze Pause.
 */
export function starteOrtung(o: OrtungOpts): () => void {
  const anmelden = () => o.geo.watchPosition(o.onPosition, o.onFehler, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
  let id: number | null = anmelden();
  let pause: ReturnType<typeof setTimeout> | null = null;
  let gefragt = 0;
  const takt = setInterval(() => {
    const at = o.letzteAt();
    if (!at || pause || id === null || !o.sichtbar()) return;
    const jetzt = Date.now();
    if (jetzt - Math.max(Date.parse(at) || 0, gefragt) < GPS_NACHFRAGE_MS) return;
    gefragt = jetzt;
    o.geo.clearWatch(id);
    id = null;
    pause = setTimeout(() => {
      pause = null;
      id = anmelden();
    }, GPS_PAUSE_MS);
  }, GPS_PRUEFTAKT_MS);
  return () => {
    clearInterval(takt);
    if (pause) clearTimeout(pause);
    if (id !== null) o.geo.clearWatch(id);
  };
}
