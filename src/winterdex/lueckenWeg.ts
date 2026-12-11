// Wahrscheinlicher Weg in einer Unterbrechung der Aufzeichnung (seit 12/2026; Anlass: im Browser am iPhone zeichnet
// Safari bei gesperrtem Handy nichts auf). Hat die Fahrt eine Strecken-Vorlage und liegen die letzte Position vor und
// die erste nach der Unterbrechung beide nah an der Vorlage, zeichnen Karte und PDF die Unterbrechung entlang der
// Vorlage statt als gerade Linie — weiter gelb GEPUNKTET und beschriftet als „ergänzt, nicht gemessen“.
//
// NUR ANZEIGE. Länge, Abdeckung, nicht befahrene Abschnitte und Prüfcode rechnet der Server allein aus den gemessenen
// Punkten; daran ändert sich nichts, und nichts hiervon wird gespeichert.
//
// Bewusst vorsichtig: genommen wird der KÜRZESTE Weg entlang der Vorlage, der zu beiden Enden passt (nie mehr
// unterstellen als nötig), und nur, wenn er zur Luftlinie und zur Dauer der Unterbrechung passt. Sonst bleibt es bei
// der bisherigen geraden gepunkteten Verbindung. Getestet: tests/iphone-strecke.test.mjs.

import type { LatLng } from './routes';
import type { FahrtDaten } from './fahrtZeit';

const M_PRO_GRAD = 111195;
/** So nah (m) müssen die Positionen vor und nach der Unterbrechung an der Vorlage liegen */
export const NAH_M = 35;
/** Höchstens so schnell (m/s, 90 km/h) — sonst passt der Weg nicht zur Dauer der Unterbrechung */
const MAX_TEMPO_MS = 25;
/** Weg entlang der Vorlage höchstens 3× so lang wie die Luftlinie bzw. Luftlinie + 400 m */
const UMWEG_FAKTOR = 3;
const UMWEG_PLUS_M = 400;
/** Kürzer lohnt es nicht — dann genügt die gerade Verbindung */
const MIN_M = 20;

export interface ErgaenzterWeg {
  /** zum Zeichnen: letzte Position davor → entlang der Vorlage → erste Position danach */
  punkte: LatLng[];
  /** Länge entlang der Vorlage in m (ungefähr, nur Anzeige) */
  m: number;
}

interface Treffer {
  /** Meter entlang der Vorlage */
  s: number;
  /** Abstand zur Vorlage in m */
  d: number;
}

/**
 * Wahrscheinlicher Weg entlang der Vorlage zwischen `ab` (letzte Position vor der Unterbrechung) und `an` (erste danach).
 * `dauerMs` = Dauer der Unterbrechung (NaN = unbekannt, dann nur die Prüfung gegen die Luftlinie). null = passt nicht.
 */
export function lueckenWeg(plan: readonly LatLng[], ab: LatLng, an: LatLng, dauerMs: number): ErgaenzterWeg | null {
  const n = plan.length;
  if (n < 2 || !ok(ab) || !ok(an)) return null;
  // lokale Meter um `ab` (abstandstreu genug für ein paar Kilometer)
  const kx = Math.cos((ab[0] * Math.PI) / 180);
  const X = (p: LatLng) => (p[1] - ab[1]) * kx * M_PRO_GRAD;
  const Y = (p: LatLng) => (p[0] - ab[0]) * M_PRO_GRAD;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  const S = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (!ok(plan[i])) return null;
    px[i] = X(plan[i]);
    py[i] = Y(plan[i]);
    if (i) S[i] = S[i - 1] + Math.hypot(px[i] - px[i - 1], py[i] - py[i - 1]);
  }
  const L = S[n - 1];
  if (!(L > 0)) return null;

  const A = treffer(px, py, S, X(ab), Y(ab));
  const B = treffer(px, py, S, X(an), Y(an));
  if (!A.length || !B.length) return null;
  const luft = Math.hypot(X(an), Y(an));
  const rund = Math.hypot(px[n - 1] - px[0], py[n - 1] - py[0]) <= NAH_M; // Rundkurs: auch über Ende/Anfang
  const maxM = Math.min(
    Math.max(luft * UMWEG_FAKTOR, luft + UMWEG_PLUS_M),
    Number.isFinite(dauerMs) && dauerMs > 0 ? (dauerMs / 1000) * MAX_TEMPO_MS + 2 * NAH_M : Infinity,
  );

  // Der kürzeste Weg entlang der Vorlage zählt — ist ER zu kurz (kaum bewegt) oder zu lang, wird nichts ergänzt
  // (nicht auf eine längere Variante ausweichen, z. B. „einmal um den Block“ bei Stillstand).
  let best: { a: Treffer; b: Treffer; m: number; ueberEnde: boolean } | null = null;
  for (const a of A) {
    for (const b of B) {
      const direkt = Math.abs(b.s - a.s);
      const wege: [number, boolean][] = [[direkt, false]];
      if (rund) wege.push([L - direkt, true]);
      for (const [m, ueberEnde] of wege) {
        // kürzer als die Luftlinie zwischen den Lotpunkten geht nicht (Rundungsreserve 5 m)
        if (m < luft - a.d - b.d - 5) continue;
        if (!best || m < best.m) best = { a, b, m, ueberEnde };
      }
    }
  }
  if (!best || best.m < MIN_M || best.m > maxM) return null;

  const { a, b, ueberEnde } = best;
  let mitte: LatLng[];
  if (!ueberEnde) {
    mitte = a.s <= b.s ? stueck(plan, S, a.s, b.s) : stueck(plan, S, b.s, a.s).reverse();
  } else if (a.s > b.s) {
    // vorwärts über das Ende: a → Ende, Anfang → b
    mitte = [...stueck(plan, S, a.s, L), ...stueck(plan, S, 0, b.s).slice(1)];
  } else {
    // rückwärts über den Anfang: a → Anfang, Ende → b
    mitte = [...stueck(plan, S, b.s, L), ...stueck(plan, S, 0, a.s).slice(1)].reverse();
  }
  return { punkte: [ab, ...mitte, an], m: Math.round(best.m) };
}

/** Je Unterbrechung der Fahrt (gleiche Reihenfolge wie F.unterbrechungen) der ergänzte Weg oder null. */
export function ergaenzteWege(F: FahrtDaten, plan: readonly LatLng[] | null | undefined): (ErgaenzterWeg | null)[] {
  if (!plan || plan.length < 2) return F.unterbrechungen.map(() => null);
  return F.unterbrechungen.map((u) => {
    if (!u.ab || !u.an) return null;
    try {
      return lueckenWeg(plan, u.ab, u.an, Number.isFinite(u.von) && Number.isFinite(u.bis) ? u.bis - u.von : NaN);
    } catch {
      return null; // nie den Bericht stoppen — dann die gerade Verbindung
    }
  });
}

function ok(p: unknown): p is LatLng {
  return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]);
}

/** Lotpunkte auf der Vorlage im Umkreis NAH_M — je Durchgang (Vorbeifahrt) nur der nächste */
function treffer(px: Float64Array, py: Float64Array, S: Float64Array, x: number, y: number): Treffer[] {
  const roh: Treffer[] = [];
  for (let i = 0; i + 1 < px.length; i++) {
    const dx = px[i + 1] - px[i];
    const dy = py[i + 1] - py[i];
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - px[i]) * dx + (y - py[i]) * dy) / len2)) : 0;
    const d = Math.hypot(px[i] + t * dx - x, py[i] + t * dy - y);
    if (d <= NAH_M) roh.push({ s: S[i] + t * Math.sqrt(len2), d });
  }
  // aufeinanderfolgende Treffer gehören zur selben Vorbeifahrt → den nächsten behalten
  roh.sort((p, q) => p.s - q.s);
  const out: Treffer[] = [];
  for (const r of roh) {
    const letzter = out[out.length - 1];
    if (letzter && r.s - letzter.s <= 2 * NAH_M) {
      if (r.d < letzter.d) out[out.length - 1] = r;
    } else out.push(r);
  }
  return out;
}

/** Ort bei s Metern entlang der Vorlage */
function ortBei(plan: readonly LatLng[], S: Float64Array, s: number): LatLng {
  let k = 0;
  while (k + 2 < S.length && S[k + 1] < s) k++;
  const len = S[k + 1] - S[k];
  const q = len > 0 ? Math.max(0, Math.min(1, (s - S[k]) / len)) : 0;
  return [plan[k][0] + (plan[k + 1][0] - plan[k][0]) * q, plan[k][1] + (plan[k + 1][1] - plan[k][1]) * q];
}

/** Vorlage zwischen s1 ≤ s2: Ort bei s1, alle Knoten dazwischen, Ort bei s2 */
function stueck(plan: readonly LatLng[], S: Float64Array, s1: number, s2: number): LatLng[] {
  const out: LatLng[] = [ortBei(plan, S, s1)];
  for (let k = 0; k < S.length; k++) if (S[k] > s1 && S[k] < s2) out.push([plan[k][0], plan[k][1]]);
  out.push(ortBei(plan, S, s2));
  return out;
}
