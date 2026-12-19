// Reihenfolge von Zielen (pure Rechnung, ohne React Native — per Node testbar: scripts/test-routenplan.js).
// Luftlinie reicht für die Reihenfolge (Alex 25.11.2026).
type Property = { lat: number | null; lng: number | null }; // Kopie: nur die Felder, die die Rechnung braucht (App: ../types)

export type LatLng = { lat: number; lng: number };

/** Distanz zweier Punkte in km (Haversine) — reicht als Sortierkriterium. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Greedy Nearest-Neighbor: ab dem Startpunkt jeweils das nächstgelegene noch nicht besuchte Objekt anhängen. Keine
 * perfekte kürzeste Tour (TSP), aber genau das „einer nach dem anderen ohne Zickzack"-Verhalten für den Alltag.
 * Objekte ohne Standort bleiben in ihrer Reihenfolge hinten. Ohne Startpunkt: ab dem ersten Objekt mit Standort.
 */
export function orderByNearest<T extends Pick<Property, 'lat' | 'lng'>>(props: readonly T[], start: LatLng | null): T[] {
  const remaining = props.filter((p) => p.lat != null && p.lng != null);
  const ohne = props.filter((p) => p.lat == null || p.lng == null);
  const ordered: T[] = [];
  let cursor = start ?? (remaining[0] ? { lat: remaining[0].lat!, lng: remaining[0].lng! } : null);
  while (cursor && remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = distanceKm(cursor, { lat: remaining[i].lat!, lng: remaining[i].lng! });
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const [next] = remaining.splice(bestIdx, 1);
    ordered.push(next);
    cursor = { lat: next.lat!, lng: next.lng! };
  }
  return [...ordered, ...ohne];
}

/**
 * Zeitsparende Reihenfolge (Alex 25.11.2026: „was am Weg liegt, wie die Route am meisten Sinn macht“): erst
 * Nearest-Neighbor ab dem Startpunkt, dann 2-opt — Abschnitte umdrehen, solange die Strecke kürzer wird. So geht die
 * Route nicht kreuz und quer (keine Überkreuzungen). Offene Route (keine Rückkehr zum Start), Luftlinie.
 * Ohne Startpunkt beginnt sie beim ersten Objekt der übergebenen Liste. Objekte ohne Standort bleiben hinten.
 */
export function routeOptimiert<T extends Pick<Property, 'lat' | 'lng'>>(props: readonly T[], start: LatLng | null): T[] {
  const ohne = props.filter((p) => p.lat == null || p.lng == null);
  const mit = props.filter((p) => p.lat != null && p.lng != null);
  if (mit.length < 2) return [...mit, ...ohne];
  const erster = start ? null : mit[0];
  const nn = erster ? [erster, ...orderByNearest(mit.slice(1), { lat: erster.lat!, lng: erster.lng! })] : orderByNearest(mit, start);
  // Knoten 0 bleibt fest (eigener Standort bzw. erstes Objekt), alles danach darf umgedreht werden
  type K = { p: T | null; lat: number; lng: number };
  const seq: K[] = [
    ...(start ? [{ p: null, lat: start.lat, lng: start.lng }] : []),
    ...nn.map((p) => ({ p, lat: p.lat!, lng: p.lng! })),
  ];
  const d = (a: K, b: K) => distanceKm(a, b);
  let besser = true;
  // Zeitbudget: bei sehr vielen Objekten auf einem schwachen Handy nie spürbar einfrieren (gut genug ist gut genug)
  const bis = Date.now() + 300;
  for (let runde = 0; besser && runde < 60 && Date.now() < bis; runde++) {
    besser = false;
    for (let i = 1; i < seq.length - 1 && Date.now() < bis; i++) {
      for (let k = i + 1; k < seq.length; k++) {
        const a = seq[i - 1];
        const b = seq[i];
        const c = seq[k];
        const e = seq[k + 1];
        const vorher = d(a, b) + (e ? d(c, e) : 0);
        const nachher = d(a, c) + (e ? d(b, e) : 0);
        if (nachher < vorher - 1e-6) {
          // Abschnitt i…k umdrehen
          for (let x = i, y = k; x < y; x++, y--) [seq[x], seq[y]] = [seq[y], seq[x]];
          besser = true;
        }
      }
    }
  }
  return [...seq.filter((k) => k.p).map((k) => k.p as T), ...ohne];
}

/** Luftlinie zweier Punkte in Metern (für „Abstand zum vorherigen Stopp“). */
export function luftlinieM(a: LatLng, b: LatLng): number {
  return distanceKm(a, b) * 1000;
}

