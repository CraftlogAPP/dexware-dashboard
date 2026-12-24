// GPS-Stempel im Browser — gleiche Regeln wie die App (mobile/src/screens/OperationScreen.tsx):
// Die Ortung läuft, solange die Erfassung offen ist. Beginn = genaueste Position der ersten 20 s
// (früher fertig, sobald ±10 m erreicht), Ende = letzte Position beim Speichern. Ist der Beginn nach
// 20 s noch ungenauer als ±50 m, wird er weiter verbessert, bis er brauchbar ist. Meldet ein ruhendes Gerät nichts mehr,
// wird etwa jede Minute nachgefragt (ortung.ts), damit „Ende“ beim Speichern nicht fehlt.

import { useCallback, useEffect, useRef, useState } from 'react';
import { GPS_GOOD_M, GPS_WEAK_M, starteOrtung, waehleBeginn } from './ortung';
import type { GpsFix } from './store';

export { GPS_GOOD_M, GPS_WEAK_M };
const GPS_REFINE_MS = 20000;

export type GpsState =
  | { status: 'loading' }
  | ({ status: 'ok'; refining: boolean; slow: boolean } & GpsFix)
  | { status: 'denied' }
  | { status: 'error' }
  | { status: 'unsupported' };

function toFix(pos: GeolocationPosition): GpsFix {
  // Manche Browser liefern eine unbrauchbare Ortungszeit (andere Zeitbasis) → dann die Uhr des Geräts.
  const t = Number(pos.timestamp);
  const at = Number.isFinite(t) && Math.abs(t - Date.now()) < 5 * 60 * 1000 ? t : Date.now();
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : undefined,
    at: new Date(at).toISOString(),
  };
}

/**
 * @param active   Ortung läuft nur, solange true (Formular offen, noch nicht gespeichert)
 * @param restored Beginn-Stempel eines fortgesetzten Entwurfs — bleibt bestehen, wenn er brauchbar ist
 * @param onFirstFix einmal je Formular, sobald eine grobe Position da ist (für das Wetter)
 */
export function useGpsStamp(active: boolean, restored: GpsFix | null, onFirstFix: (fix: GpsFix) => void) {
  const [gps, setGps] = useState<GpsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [rewatch, setRewatch] = useState(0);
  const lastFixRef = useRef<GpsFix | null>(null);
  const bestRef = useRef<GpsFix | null>(null);
  const lockedRef = useRef(false);
  const firstAtRef = useRef(0);
  const askedRef = useRef(false);
  const onFirstFixRef = useRef(onFirstFix);
  onFirstFixRef.current = onFirstFix;
  const restoredRef = useRef(restored);
  restoredRef.current = restored;

  useEffect(() => {
    if (!active) return;
    if (!('geolocation' in navigator)) {
      setGps({ status: 'unsupported' });
      return;
    }
    let alive = true;
    const r = restoredRef.current;
    if (r && !bestRef.current) {
      bestRef.current = r;
      lockedRef.current = (r.accuracy ?? 9999) <= GPS_WEAK_M;
      setGps({ status: 'ok', refining: false, slow: false, ...r });
    }
    // Erneuter Versuch: ein ungenauer Beginn darf sich wieder verbessern.
    if (attempt > 0 && (bestRef.current?.accuracy ?? 9999) > GPS_WEAK_M) lockedRef.current = false;
    setGps((g) => (g.status === 'denied' || g.status === 'error' ? { status: 'loading' } : g));

    const onFix = (fix: GpsFix) => {
      if (!alive) return;
      lastFixRef.current = fix;
      if (!firstAtRef.current) firstAtRef.current = Date.now();
      const acc = fix.accuracy ?? 9999;
      if (!askedRef.current && acc <= 5000) {
        askedRef.current = true;
        onFirstFixRef.current(fix);
      }
      const slow = Date.now() - firstAtRef.current > GPS_REFINE_MS;
      const { beginn, fest } = waehleBeginn(bestRef.current, lockedRef.current, fix, slow);
      bestRef.current = beginn;
      lockedRef.current = fest;
      setGps({ status: 'ok', refining: !fest && (beginn.accuracy ?? 9999) > GPS_GOOD_M, slow, ...beginn });
    };

    const stopp = starteOrtung({
      geo: navigator.geolocation,
      sichtbar: () => document.visibilityState === 'visible',
      letzteAt: () => lastFixRef.current?.at ?? null,
      onPosition: (pos) => onFix(toFix(pos)),
      onFehler: (err) => {
        if (!alive) return;
        // Nicht erlaubt: ohne Position bleibt nur „kein GPS-Stempel“. Ein schon erfasster Beginn bleibt stehen.
        if (err.code === err.PERMISSION_DENIED && !bestRef.current) setGps({ status: 'denied' });
        // Zeitüberschreitung / gerade nicht verfügbar: die Ortung läuft weiter, siehe Zeitgrenze unten.
      },
    });
    // Nach 30 s ohne jede Position: ehrlich melden (die Ortung läuft im Hintergrund weiter).
    const timer = setTimeout(() => {
      if (alive && !lastFixRef.current && !bestRef.current) {
        setGps((g) => (g.status === 'loading' ? { status: 'error' } : g));
      }
    }, 30000);
    return () => {
      alive = false;
      clearTimeout(timer);
      stopp();
    };
  }, [active, attempt, rewatch]);

  // Zurück auf der Seite (z. B. nach der Kamera): Ortung neu anmelden — am iPhone verstummt sie sonst manchmal,
  // und der End-Stempel beim Speichern wäre veraltet. Der schon erfasste Beginn bleibt unverändert.
  useEffect(() => {
    if (!active) return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') setRewatch((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [active]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { gps, lastFixRef, retry };
}
