// Strecken-Aufzeichnung im Browser — gleiche Punkt-Regeln wie die App (mobile/src/screens/RouteRunScreen.tsx):
// nur Punkte bis ±35 m, neuer Punkt ab 3 m Bewegung oder alle 15 s (Stillstand), GPS-Sprünge (> 200 km/h
// oder > 150 m) werden erst übernommen, wenn der nächste Punkt sie bestätigt.
//
// WICHTIGER UNTERSCHIED ZUR APP: Ein Browser darf im Hintergrund nicht orten. Aufgezeichnet wird nur,
// solange diese Seite sichtbar ist. Darum hält die Seite den Bildschirm wach (Wake Lock); wird sie trotzdem
// verlassen oder das Handy gesperrt, wird das wie in der App ehrlich als Pause im Nachweis vermerkt.
// Seit 12/2026 (iPhone im Browser): mit Grund im Nachweis ('hidden' = Seite lief nicht, 'gps' = kein Empfang), auch
// erkannt, wenn der Browser die Seite ohne Meldung anhält (Herzschlag), und mit deutlichem Hinweis bei der Rückkehr.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Gap, Track } from '../routes';
import { distM, round6, type TrackPoint } from './geo';

const MAX_ACC_M = 35; // ungenauere Punkte werden nicht aufgezeichnet
const MIN_STEP_M = 3; // neuer Punkt ab 3 m Bewegung …
const MAX_IDLE_S = 15; // … oder spätestens alle 15 s (Stillstand dokumentieren)
const MAX_SPEED_MS = 55; // > 200 km/h = GPS-Sprung
const MAX_JUMP_M = 150;
// Kurzer Signal-Abriss wird überbrückt — wie in der App (RouteRunScreen): höchstens 45 s und 400 m, mit Zwischenpunkten
const JOIN_MAX_S = 45;
const JOIN_MAX_M = 400;
const JOIN_STEP_M = 15;
const GAP_MIN_MS = 10000; // kürzere Unterbrechungen nicht als Pause vermerken
// Herzschlag (1 s): Lief die Seite so lange nicht, ohne dass der Browser „verdeckt“ gemeldet hat (iPhone: Sperren,
// Abdunkeln, Kontrollzentrum …), gilt das wie ein Verlassen der Seite — sonst würde die Spur über die Lücke verbunden.
const STILL_MS = GAP_MIN_MS;
// So lange keine brauchbare Position (≤ ±35 m) WÄHREND der Aufzeichnung → im Nachweis als Unterbrechung vermerken
// (wie die App seit 20./21.11.2026, RouteRunScreen GPS_HOLE_MS)
export const GPS_HOLE_MS = 45000;
const STALE_FIX_MS = 15000;
const REWATCH_MS = 20000; // so lange ohne Position → Ortung neu anmelden

export type GpsLive =
  | { state: 'wait' }
  | { state: 'ok'; acc: number }
  /** since: seit wann ununterbrochen nur ungenaue Positionen kommen (für die Anleitung „Genauer Standort“) */
  | { state: 'weak'; acc: number; since: number }
  | { state: 'lost'; since: number }
  | { state: 'denied' }
  | { state: 'unsupported' };

export interface RecorderData {
  startedAt: string;
  track: Track;
  gaps: Gap[];
  lengthM: number;
}

/** Gerade vermerkte Unterbrechung, weil die Seite nicht lief — für den Hinweis bei der Rückkehr */
export interface PauseHinweis {
  von: string;
  bis: string;
}

type WakeLockSentinelLike = { release: () => Promise<void>; addEventListener?: (type: 'release', fn: () => void) => void };
const REWAKE_MIN_MS = 10000; // vom System freigegeben: höchstens so oft von selbst neu anfordern

/**
 * GPS-Loch von `from` bis `to` (ms) als Unterbrechung eintragen — wie die App: nur über 45 s und nur, wenn die Zeit
 * nicht schon als Pause (Seite verlassen/gesperrt) vermerkt ist. Gibt true zurück, wenn eingetragen wurde.
 */
export function addGpsHole(gaps: Gap[], from: number, to: number): boolean {
  if (to - from <= GPS_HOLE_MS) return false;
  const von = new Date(from).toISOString();
  const bis = new Date(to).toISOString();
  if (gaps.some(([a, b]) => a < bis && b > von)) return false;
  gaps.push([von, bis, 'gps']);
  return true;
}

/**
 * Zeit, in der die Seite nicht lief (Handy gesperrt, Bildschirm aus, andere App), als Unterbrechung mit Grund 'hidden'
 * eintragen — ab 10 s und nur, wenn die Zeit nicht schon vermerkt ist. Gibt die eingetragene Unterbrechung zurück.
 */
export function addPause(gaps: Gap[], from: number, to: number): PauseHinweis | null {
  if (!(to - from >= GAP_MIN_MS)) return null;
  const von = new Date(from).toISOString();
  const bis = new Date(to).toISOString();
  if (gaps.some(([a, b]) => a < bis && b > von)) return null;
  gaps.push([von, bis, 'hidden']);
  return { von, bis };
}

export function useRecorder(onFirstGoodFix: (lat: number, lng: number) => void) {
  const [recording, setRecording] = useState(false);
  const [gps, setGps] = useState<GpsLive>({ state: 'wait' });
  const [awake, setAwake] = useState<boolean | null>(null);
  const [, setTick] = useState(0);
  const recordingRef = useRef(false);
  const dataRef = useRef<RecorderData>({ startedAt: '', track: [[]], gaps: [], lengthM: 0 });
  const lastRef = useRef<TrackPoint | null>(null);
  const jumpRef = useRef<TrackPoint | null>(null);
  const lastFixAtRef = useRef(0);
  const lastPosRef = useRef<{ lat: number; lng: number } | null>(null);
  const pausedAtRef = useRef<string | null>(null);
  // Zeit (Messzeitpunkt) der letzten brauchbaren Position während der Aufzeichnung — für das GPS-Loch
  const lastHeardRef = useRef<number | null>(null);
  const weatherAskedRef = useRef(false);
  const wakeRef = useRef<WakeLockSentinelLike | null>(null);
  const onFirstRef = useRef(onFirstGoodFix);
  onFirstRef.current = onFirstGoodFix;
  // Hinweis „Aufzeichnung war X Min. unterbrochen“ — bleibt stehen, bis er bestätigt wird
  const [pause, setPause] = useState<PauseHinweis | null>(null);
  // letzter Herzschlag der Seite (ms) — siehe STILL_MS
  const lebtRef = useRef(Date.now());

  /** Die Seite lief von `from` bis `to` nicht: vermerken (ab 10 s), neues Teilstück, Hinweis zeigen. */
  const pauseVermerken = useCallback((from: number, to: number) => {
    const d0 = dataRef.current;
    const p = addPause(d0.gaps, from, to);
    if (p) setPause(p);
    if (d0.track[d0.track.length - 1]?.length) d0.track.push([]);
    jumpRef.current = null;
    lebtRef.current = Date.now();
    setTick((n) => n + 1);
  }, []);

  /** Herzschlag (jede Sekunde und bei jeder Position): Stand die sichtbare Seite still, wie ein Verlassen behandeln. */
  const herzschlag = useCallback(() => {
    const jetzt = Date.now();
    const vorher = lebtRef.current;
    lebtRef.current = jetzt;
    if (jetzt - vorher >= STILL_MS && recordingRef.current && !pausedAtRef.current && document.visibilityState === 'visible') {
      pauseVermerken(vorher, jetzt);
    }
  }, [pauseVermerken]);
  const herzschlagRef = useRef(herzschlag);
  herzschlagRef.current = herzschlag;

  const recordFix = useCallback((lat: number, lng: number, acc: number, ts: number) => {
    if (!recordingRef.current || pausedAtRef.current) return;
    // erst prüfen, ob die Seite eben stillstand — sonst würde diese Position über die Lücke hinweg verbunden
    herzschlagRef.current();
    if (acc > MAX_ACC_M) return;
    const d0 = dataRef.current;
    // GPS-Loch bei LAUFENDER Aufzeichnung (Halle, Tiefgarage, „Genauer Standort“ aus): sonst wirkte die Fahrt im
    // Nachweis lückenlos — ein Fahrer, der 3 Minuten in einer Halle steht und < 150 m weiter wieder auftaucht, wurde
    // einfach gerade verbunden. Jetzt wie in der App als Unterbrechung vermerkt, außer sie ist schon als Pause erfasst.
    const heard = lastHeardRef.current;
    if (heard != null && addGpsHole(d0.gaps, heard, ts)) setTick((n) => n + 1);
    if (heard == null || ts > heard) lastHeardRef.current = ts;
    const t = Math.round((ts - Date.parse(d0.startedAt)) / 1000);
    const p: TrackPoint = [round6(lat), round6(lng), t, Math.round(acc)];
    const last = lastRef.current;
    if (last && t <= last[2]) return; // nie rückwärts / gleiche Sekunde
    let seg = d0.track[d0.track.length - 1];
    if (!seg) {
      seg = [];
      d0.track.push(seg);
    }
    // Erster Punkt eines Teilstücks (Start oder nach einer Pause): ohne Verbindung zum vorherigen
    if (!last || seg.length === 0) {
      seg.push(p);
      lastRef.current = p;
      jumpRef.current = null;
      return;
    }
    const d = distM(last[0], last[1], p[0], p[1]);
    const dt = Math.max(1, t - last[2]);
    if (d / dt > MAX_SPEED_MS || d > MAX_JUMP_M) {
      // GPS-Sprung: merken; erst wenn der nächste Punkt dazu passt, gilt die neue Position
      const j = jumpRef.current;
      if (j) {
        const jd = distM(j[0], j[1], p[0], p[1]);
        const jdt = Math.max(1, t - j[2]);
        if (jd / jdt <= MAX_SPEED_MS && jd <= MAX_JUMP_M) {
          const jl = distM(last[0], last[1], j[0], j[1]);
          const ljdt = Math.max(1, j[2] - last[2]);
          if (seg.length >= 2 && jl / ljdt <= MAX_SPEED_MS && ljdt <= JOIN_MAX_S && jl <= JOIN_MAX_M) {
            // Zwischenpunkte einfügen (20.11.2026): die Abdeckung rechnet nur mit Punkten — ohne sie zählte das Stück zur
            // Länge, stand im Nachweis aber als „nicht befahren“. Höchstens ein Punkt je Sekunde.
            const n = Math.max(0, Math.min(Math.floor(jl / JOIN_STEP_M) - 1, ljdt - 1));
            for (let k = 1; k <= n; k++) {
              const q = k / (n + 1);
              seg.push([round6(last[0] + (j[0] - last[0]) * q), round6(last[1] + (j[1] - last[1]) * q), last[2] + Math.max(1, Math.round(ljdt * q)), MAX_ACC_M]);
            }
            seg.push(j, p); // plausibel verbunden (kurzer Empfangsausfall) → Strecke zählt
            d0.lengthM += jl + jd;
          } else {
            if (seg.length <= 1) d0.track.pop();
            d0.track.push([j, p]); // neues Teilstück, die Lücke zählt nicht als gefahren
            d0.lengthM += jd;
          }
          lastRef.current = p;
          jumpRef.current = null;
          return;
        }
      }
      jumpRef.current = p;
      return;
    }
    jumpRef.current = null;
    if (d < Math.max(MIN_STEP_M, acc / 2)) {
      if (t - last[2] < MAX_IDLE_S) return;
      const still: TrackPoint = [last[0], last[1], t, Math.round(acc)]; // Stillstand: gleiche Stelle, 0 m
      seg.push(still);
      lastRef.current = still;
      return;
    }
    seg.push(p);
    d0.lengthM += d;
    lastRef.current = p;
  }, []);

  // Ortung läuft, solange die Seite offen ist (auch vor „Start“ — dann ist beim Losfahren schon Empfang da).
  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setGps({ state: 'unsupported' });
      return;
    }
    let id = 0;
    let watchedAt = 0;
    const watch = () => {
      if (id) navigator.geolocation.clearWatch(id);
      watchedAt = Date.now();
      id = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : 999;
        const raw = Number(pos.timestamp);
        const ts = Number.isFinite(raw) && Math.abs(raw - Date.now()) < 5 * 60 * 1000 ? raw : Date.now();
        lastFixAtRef.current = Date.now();
        lastPosRef.current = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const a = Math.round(acc);
        setGps((prev) => (acc <= MAX_ACC_M ? { state: 'ok', acc: a } : { state: 'weak', acc: a, since: prev.state === 'weak' ? prev.since : Date.now() }));
        if (!weatherAskedRef.current && acc <= 100) {
          weatherAskedRef.current = true;
          onFirstRef.current(pos.coords.latitude, pos.coords.longitude);
        }
        recordFix(pos.coords.latitude, pos.coords.longitude, acc, ts);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGps({ state: 'denied' });
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
      );
    };
    watch();
    const timer = setInterval(() => {
      herzschlagRef.current();
      setTick((n) => n + 1); // Uhr/Strecke in der Anzeige weiterzählen
      const at = lastFixAtRef.current;
      if (at && Date.now() - at > STALE_FIX_MS) setGps({ state: 'lost', since: at });
      // Verstummt (z. B. nach dem Entsperren am iPhone): Ortung neu anmelden, solange die Seite sichtbar ist
      if (document.visibilityState === 'visible' && Date.now() - Math.max(at, watchedAt) > REWATCH_MS) watch();
    }, 1000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') watch();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      navigator.geolocation.clearWatch(id);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [recordFix]);

  // Bildschirm wach halten, solange aufgezeichnet wird (sonst sperrt das Handy und die Aufzeichnung pausiert).
  // Gibt das System die Sperre frei (Stromsparen, Seite verdeckt), meldet das Sperr-Objekt „release“ — dann steht
  // nicht mehr „bleibt von selbst an“, sondern die Anleitung; bei sichtbarer Seite wird neu angefordert.
  const lastWakeAskRef = useRef(0);
  const keepAwakeRef = useRef<() => Promise<void>>(async () => undefined);
  const keepAwake = useCallback(async () => {
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } }).wakeLock;
    if (!wl) return setAwake(false);
    lastWakeAskRef.current = Date.now();
    try {
      const s = await wl.request('screen');
      wakeRef.current = s;
      setAwake(true);
      s.addEventListener?.('release', () => {
        if (wakeRef.current !== s) return; // selbst freigegeben (Fahrt beendet) oder schon ersetzt
        wakeRef.current = null;
        setAwake(false);
        if (recordingRef.current && document.visibilityState === 'visible' && Date.now() - lastWakeAskRef.current > REWAKE_MIN_MS) {
          void keepAwakeRef.current();
        }
      });
    } catch {
      setAwake(false);
    }
  }, []);
  keepAwakeRef.current = keepAwake;
  const letSleep = useCallback(() => {
    const s = wakeRef.current;
    wakeRef.current = null;
    void s?.release().catch(() => undefined);
  }, []);

  // Seite verlassen / Handy gesperrt = Pause (wird im Nachweis vermerkt, wenn sie länger als 10 s dauert).
  useEffect(() => {
    const onVis = () => {
      if (!recordingRef.current) return;
      if (document.visibilityState === 'hidden') {
        if (!pausedAtRef.current) pausedAtRef.current = new Date().toISOString();
      } else if (pausedAtRef.current) {
        const from = Date.parse(pausedAtRef.current);
        pausedAtRef.current = null;
        pauseVermerken(from, Date.now());
        void keepAwake(); // der Browser gibt die Wachhalte-Sperre beim Verlassen frei
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [keepAwake, pauseVermerken]);
  useEffect(() => letSleep, [letSleep]);

  // Ohne Wachhalte-Sperre (z. B. nach dem Entsperren am iPhone ohne Antippen abgelehnt): die nächste Berührung
  // irgendwo auf der Seite fordert sie erneut an — mit einer Geste klappt es am zuverlässigsten.
  useEffect(() => {
    if (!recording || awake !== false || !('wakeLock' in navigator)) return;
    const nochmal = () => void keepAwakeRef.current();
    document.addEventListener('pointerdown', nochmal, true);
    return () => document.removeEventListener('pointerdown', nochmal, true);
  }, [recording, awake]);

  /** Hinweis „Aufzeichnung war unterbrochen“ gesehen — die Berührung nutzt gleich für die Wachhalte-Sperre. */
  const pauseGesehen = useCallback(() => {
    setPause(null);
    if (recordingRef.current && !wakeRef.current) void keepAwakeRef.current();
  }, []);

  /** Neue Aufzeichnung beginnen. */
  const start = useCallback(() => {
    dataRef.current = { startedAt: new Date().toISOString(), track: [[]], gaps: [], lengthM: 0 };
    lastRef.current = null;
    jumpRef.current = null;
    pausedAtRef.current = null;
    lastHeardRef.current = null;
    lebtRef.current = Date.now();
    setPause(null);
    recordingRef.current = true;
    setRecording(true);
    void keepAwake();
  }, [keepAwake]);

  /** Unterbrochene Aufzeichnung fortsetzen: neues Teilstück, die Unterbrechung wird als Pause vermerkt. */
  const resume = useCallback(
    (saved: RecorderData, savedAt: string) => {
      const track = saved.track.map((s) => s.slice());
      const gaps = saved.gaps.slice();
      // Seite war zu (neu geladen, vom Browser beendet, Handy gesperrt) — Grund 'hidden' wie beim Verlassen
      setPause(addPause(gaps, Date.parse(savedAt), Date.now()));
      if (track[track.length - 1]?.length) track.push([]);
      dataRef.current = { startedAt: saved.startedAt, track, gaps, lengthM: saved.lengthM };
      const flat = track.flat();
      lastRef.current = (flat[flat.length - 1] as TrackPoint | undefined) ?? null;
      jumpRef.current = null;
      pausedAtRef.current = null;
      lastHeardRef.current = null; // wie die App: die Unterbrechung bis jetzt ist oben schon vermerkt
      lebtRef.current = Date.now();
      recordingRef.current = true;
      setRecording(true);
      void keepAwake();
    },
    [keepAwake],
  );

  /** Beendete Aufzeichnung nur laden (Abschlussformular nach Neuladen). */
  const load = useCallback((saved: RecorderData) => {
    dataRef.current = { ...saved };
    recordingRef.current = false;
    setRecording(false);
  }, []);

  /**
   * Aufzeichnung beenden. `gpsHoleUntil` (Stopp-Zeitpunkt, nur bei Fahrten — nicht beim Aufnehmen einer Strecke):
   * Kam bis zum Beenden länger als 45 s keine brauchbare Position (z. B. am Ende in der Halle), wird das wie mitten in
   * der Fahrt als Unterbrechung vermerkt — sonst hörte die Spur still vor der Endzeit auf (App seit 21.11.2026).
   */
  const stop = useCallback(
    (gpsHoleUntil?: number) => {
      herzschlagRef.current(); // stand die Seite bis eben still (Tipp auf „Beenden“ gleich nach dem Entsperren)?
      const heard = lastHeardRef.current;
      if (gpsHoleUntil != null && recordingRef.current && heard != null && !pausedAtRef.current) {
        addGpsHole(dataRef.current.gaps, heard, gpsHoleUntil);
      }
      recordingRef.current = false;
      setRecording(false);
      setPause(null);
      letSleep();
    },
    [letSleep],
  );

  const points = dataRef.current.track.reduce((n, s) => n + s.length, 0);
  return { recording, gps, awake, keepAwake, pause, pauseGesehen, data: dataRef.current, points, lastPos: lastPosRef.current, start, resume, load, stop };
}
