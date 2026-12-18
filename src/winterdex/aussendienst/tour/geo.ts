// Geo-Rechnungen für den Strecken-Nachweis. Abdeckung = GLEICHER Algorithmus wie auf dem Server
// (supabase/strecken.sql → wd_route_coverage): Vorlage alle 10 m abtasten, ein Tastpunkt gilt als
// befahren, wenn ein Fahrtpunkt ≤ 25 m entfernt liegt; Lücken ab 2 Tastpunkten (~20 m).
// In der App ist das nur die LIVE-VORSCHAU — maßgeblich ist der Wert, den der Server rechnet.

export type LatLng = [number, number];
/** Fahrtpunkt: [lat, lng, Sekunden seit Start, Genauigkeit in m] */
export type TrackPoint = [number, number, number, number];
/** Fahrt = Teilstücke (bei Pause/Lücke beginnt ein neues). */
export type Track = TrackPoint[][];

export const CORRIDOR_M = 25;
const SAMPLE_M = 10;
const R = 6371008.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** Abstand zweier Punkte in Metern (Haversine, wie geo_distance_m auf dem Server). */
export function distM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function pathLengthM(path: readonly (LatLng | TrackPoint)[]): number {
  let t = 0;
  for (let i = 1; i < path.length; i++) t += distM(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
  return t;
}

/** Fahrtlänge: Summe der Teilstücke — Lücken zählen nicht. */
export function trackLengthM(track: Track): number {
  return track.reduce((s, seg) => s + pathLengthM(seg), 0);
}

/** Alle Fahrtpunkte als flache Linie (für Karte/Abdeckung). */
export function flatTrack(track: Track): LatLng[] {
  const out: LatLng[] = [];
  for (const seg of track) for (const p of seg) out.push([p[0], p[1]]);
  return out;
}

/** Vorlage gleichmäßig alle ~10 m abtasten (Endpunkt inklusive) — identisch zum Server. */
export function samplePath(plan: readonly LatLng[]): LatLng[] {
  if (plan.length < 2) return [];
  const out: LatLng[] = [];
  for (let i = 1; i < plan.length; i++) {
    const [aLat, aLng] = plan[i - 1];
    const [bLat, bLng] = plan[i];
    const steps = Math.max(1, Math.ceil(distM(aLat, aLng, bLat, bLng) / SAMPLE_M));
    for (let k = 0; k < steps; k++) out.push([aLat + ((bLat - aLat) * k) / steps, aLng + ((bLng - aLng) * k) / steps]);
  }
  out.push(plan[plan.length - 1]);
  return out;
}

export interface Coverage {
  pct: number;          // 0–100, eine Nachkommastelle
  missed: LatLng[][];   // nicht befahrene Teilstücke
  missedM: number;
  covered: boolean[];   // je Tastpunkt (für die Live-Karte)
  samples: LatLng[];
}

/**
 * Abdeckung einer Fahrt gegenüber der Vorlage. Rasterbasiert (Zellen ~25 m), damit es
 * auch bei langen Fahrten auf dem Handy flüssig bleibt.
 */
export function coverage(plan: readonly LatLng[], track: Track | LatLng[], corridor = CORRIDOR_M): Coverage | null {
  const samples = samplePath(plan);
  if (samples.length === 0) return null;
  const pts: LatLng[] = Array.isArray(track[0]?.[0]) ? flatTrack(track as Track) : (track as LatLng[]);
  const latStep = corridor / 111320;
  const lngStep = corridor / (111320 * Math.cos(rad(samples[0][0])));
  const grid = new Map<string, LatLng[]>();
  for (const p of pts) {
    const key = `${Math.floor(p[0] / latStep)}:${Math.floor(p[1] / lngStep)}`;
    const cell = grid.get(key);
    if (cell) cell.push(p);
    else grid.set(key, [p]);
  }
  const covered = samples.map(([lat, lng]) => {
    const gi = Math.floor(lat / latStep);
    const gj = Math.floor(lng / lngStep);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const cell = grid.get(`${gi + di}:${gj + dj}`);
        if (cell && cell.some((p) => distM(lat, lng, p[0], p[1]) <= corridor)) return true;
      }
    return false;
  });
  const missed: LatLng[][] = [];
  let run: LatLng[] = [];
  let missedM = 0;
  const close = () => {
    if (run.length >= 2) {
      missed.push(run);
      missedM += pathLengthM(run);
    }
    run = [];
  };
  covered.forEach((c, i) => (c ? close() : run.push(samples[i])));
  close();
  const n = covered.filter(Boolean).length;
  return { pct: Math.round((1000 * n) / samples.length) / 10, missed, missedM, covered, samples };
}

/** Douglas-Peucker: Vorlage auf das Wesentliche kürzen (Toleranz in m), Form bleibt erhalten. */
export function simplify(path: readonly LatLng[], toleranceM = 4): LatLng[] {
  if (path.length <= 2) return path.slice();
  const lat0 = rad(path[0][0]);
  const xy = path.map(([lat, lng]) => [rad(lng) * Math.cos(lat0) * R, rad(lat) * R]);
  const keep = new Uint8Array(path.length);
  keep[0] = keep[path.length - 1] = 1;
  const stack: [number, number][] = [[0, path.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let best = -1;
    let bestD = 0;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
      const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best > 0 && bestD > toleranceM) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return path.filter((_, i) => keep[i]).map(([lat, lng]) => [round6(lat), round6(lng)] as LatLng);
}

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Kartenausschnitt, der alle Punkte mit Rand umschließt. */
export function regionFor(points: readonly LatLng[], pad = 1.4) {
  if (points.length === 0) return null;
  let minLat = points[0][0], maxLat = minLat, minLng = points[0][1], maxLng = minLng;
  for (const [lat, lng] of points) {
    minLat = Math.min(minLat, lat); maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng); maxLng = Math.max(maxLng, lng);
  }
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: Math.max((maxLat - minLat) * pad, 0.004),
    longitudeDelta: Math.max((maxLng - minLng) * pad, 0.004),
  };
}

/**
 * Anzeige-Formate für fmtDistance/fmtDuration. Standard = Deutsch, Zeichen für Zeichen wie bisher (App und Büro-Ansicht).
 * Ohne Importe, damit die Büro-Ansicht die Datei unverändert übernimmt: Andere Sprachen setzt die App über
 * setzeGeoTexte (src/i18n/kopien/geo.ts); setzeGeoTexte({}) stellt wieder Deutsch ein.
 */
export interface GeoTexte {
  /** Strecke in Metern (endliche Zahl) → „2,4 km“ / „850 m“ */
  distanz: (m: number) => string;
  /** ganze Sekunden unter einer Minute → „45 Sek.“ */
  sek: (s: number) => string;
  /** ganze Minuten unter einer Stunde → „12 Min.“ */
  min: (min: number) => string;
  /** Stunden und Minuten → „1 Std. 5 Min.“ */
  stdMin: (std: number, min: number) => string;
}

const GEO_TEXTE_DE: GeoTexte = {
  distanz: (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0).replace('.', ',')} km`),
  sek: (s) => `${s} Sek.`,
  min: (min) => `${min} Min.`,
  stdMin: (std, min) => `${std} Std. ${min} Min.`,
};

const geoTexte: GeoTexte = { ...GEO_TEXTE_DE };

/** Formate setzen (fehlende Teile = Deutsch); setzeGeoTexte({}) = wieder Deutsch. */
export function setzeGeoTexte(teil: Partial<GeoTexte>): void {
  Object.assign(geoTexte, GEO_TEXTE_DE, teil);
}

/** „2,4 km" / „850 m" — so, wie man es im Alltag sagt. */
export function fmtDistance(m: number | null | undefined): string {
  if (m == null || !isFinite(m)) return '—';
  return geoTexte.distanz(m);
}

/** „1 Std. 5 Min." / „12 Min." / „45 Sek." */
export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return geoTexte.sek(s);
  const min = Math.floor(s / 60);
  if (min < 60) return geoTexte.min(min);
  return geoTexte.stdMin(Math.floor(min / 60), min % 60);
}

/** Luftlinien-Vorlage aus Objekten (Reihenfolge = Fahrreihenfolge). */
export function pathFromPoints(points: readonly { lat?: number; lng?: number }[]): LatLng[] {
  return points.filter((p) => p.lat != null && p.lng != null).map((p) => [round6(p.lat!), round6(p.lng!)] as LatLng);
}
