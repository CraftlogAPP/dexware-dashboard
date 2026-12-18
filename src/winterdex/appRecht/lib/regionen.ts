// Region aus der Kartenposition (Mehrsprachigkeit, 16.12.2026): einige Regionen haben eigenes Recht und bekommen im
// PDF-Nachweis einen eigenen Rechtstext (Québec, Ontario, Südtirol, Elsass-Mosel, Schottland, Nordirland).
//
// Offline aus vereinfachten Grenzen (data/regionenGrenzen.ts, Natural Earth 10m Admin-1, gemeinfrei), kein fremder Dienst.
// Ohne React-Native-Importe (läuft auch in den Node-Tests).
//
// Regel (regionAusPosition): die Region nur, wenn der Punkt SICHER drin liegt. Näher als 3 km an der Grenze zu einem
// fremden Gebiet (anderes Land, andere Provinz/Region — auch über schmales Wasser) → null = unbekannt; der Aufrufer nimmt
// dann den allgemeinen Text des Landes. Die eigene Küste zählt nicht als Grenze (Edinburgh, Belfast, Québec liegen am
// Wasser). Die 3 km decken die Vereinfachung der Grenzen (≤ ~0,35 km), die Ungenauigkeit der Quelle (an bekannten
// Grenzpunkten meist 0,1–0,9 km, am Ottawa-Fluss bis ~2 km gemessen) und den Ortungsfehler ab.
import { REGIONEN_GRENZEN } from '../data/regionenGrenzen';

export type RegionCode = 'CA-QC' | 'CA-ON' | 'IT-BZ' | 'FR-AM' | 'GB-SCT' | 'GB-NIR';

/** Land der Region (ISO-3166-1 alpha-2): 'CA-QC' → 'CA', 'GB-SCT' → 'GB'. */
export function regionLand(r: RegionCode): string {
  return r.slice(0, 2);
}

type Punkt = [number, number]; // [lng, lat]
type Box = [number, number, number, number]; // minLng, minLat, maxLng, maxLat
interface Zug {
  punkte: Punkt[];
  box: Box;
}
interface Region {
  code: RegionCode;
  /** Außengrenze (gerade/ungerade Regel über alle Ringe) */
  ringe: Zug[];
  /** Grenzlinien fremder Gebiete nahe der Region */
  fremd: Zug[];
  box: Box;
}

let entpackt: Region[] | null = null;

function zug(s: string): Zug {
  const z = s.split(',').map(Number);
  const punkte: Punkt[] = [];
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < z.length; i += 2) {
    x += z[i];
    y += z[i + 1];
    const p: Punkt = [x / 1000, y / 1000];
    punkte.push(p);
    if (p[0] < box[0]) box[0] = p[0];
    if (p[1] < box[1]) box[1] = p[1];
    if (p[0] > box[2]) box[2] = p[0];
    if (p[1] > box[3]) box[3] = p[1];
  }
  return { punkte, box };
}

/** Grenzen erst beim ersten Aufruf entpacken (App-Start bleibt schnell). */
function entpacke(): Region[] {
  if (entpackt) return entpackt;
  entpackt = Object.entries(REGIONEN_GRENZEN).map(([code, g]) => {
    const ringe = g.ringe.map(zug);
    const fremd = g.fremd.map(zug);
    const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const r of ringe) {
      box[0] = Math.min(box[0], r.box[0]);
      box[1] = Math.min(box[1], r.box[1]);
      box[2] = Math.max(box[2], r.box[2]);
      box[3] = Math.max(box[3], r.box[3]);
    }
    return { code: code as RegionCode, ringe, fremd, box };
  });
  return entpackt;
}

function imRing(lng: number, lat: number, r: Punkt[]): boolean {
  let innen = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}

/** Abstand Punkt–Linienzug in km (Näherung in der Ebene, für wenige km genau genug); `zu` = Ring schließen. */
function abstandKm(lng: number, lat: number, r: Punkt[], zu: boolean): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let min = Infinity;
  for (let i = zu ? 0 : 1, j = zu ? r.length - 1 : 0; i < r.length; j = i++) {
    const ax = (r[j][0] - lng) * kx;
    const ay = (r[j][1] - lat) * ky;
    const bx = (r[i][0] - lng) * kx;
    const by = (r[i][1] - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < min) min = d;
  }
  return min;
}

/** Liegt der Punkt (mit Rand `km`) im Rechteck? */
function inBox(lng: number, lat: number, b: Box, km: number): boolean {
  const gy = km / 110.57;
  const gx = km / (111.32 * Math.max(0.1, Math.cos((lat * Math.PI) / 180)));
  return lng >= b[0] - gx && lng <= b[2] + gx && lat >= b[1] - gy && lat <= b[3] + gy;
}

const gueltig = (lat: unknown, lng: unknown): lat is number =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
  // 0/0 = Rest eines gescheiterten Ortsabgleichs
  !(Math.abs(lat) < 0.5 && Math.abs(lng) < 0.5);

/** Bis zu diesem Abstand von einer fremden Grenze gilt die Region als unsicher (Quelle + Vereinfachung + Ortung). */
const GRENZ_KM = 3;
/**
 * Höchstens so weit außerhalb der (vereinfachten) eigenen Küste zählt ein Punkt noch zur Region (Hafen, Ufer, Steg) —
 * nur wenn kein fremdes Gebiet näher als GRENZ_KM ist. Muss ≤ GRENZ_KM sein (sonst könnte ein Punkt jenseits schmalen
 * Wassers durchrutschen).
 */
const UFER_KM = 2;

/**
 * Region eines Punkts, nur wenn er sicher drin liegt; sonst null (unbekannt → allgemeiner Text des Landes).
 *  - ungültige Zahl, 0/0, außerhalb aller Regionen → null
 *  - näher als 3 km an einer fremden Grenze (Landgrenze oder fremdes Ufer über schmales Wasser) → null
 *  - knapp außerhalb der vereinfachten eigenen Küste (bis 2 km) zählt noch zur Region
 */
export function regionAusPosition(lat: unknown, lng: unknown): RegionCode | null {
  if (!gueltig(lat, lng)) return null;
  const y = lat;
  const x = lng as number;
  for (const r of entpacke()) {
    if (!inBox(x, y, r.box, UFER_KM)) continue;
    // drin? (gerade/ungerade Regel über alle Ringe; ein Ring, in dessen Rechteck der Punkt nicht liegt, enthält ihn nicht)
    let kreuzungen = 0;
    for (const ring of r.ringe) {
      if (inBox(x, y, ring.box, 0) && imRing(x, y, ring.punkte)) kreuzungen++;
    }
    let drin = kreuzungen % 2 === 1;
    if (!drin) {
      for (const ring of r.ringe) {
        if (inBox(x, y, ring.box, UFER_KM) && abstandKm(x, y, ring.punkte, true) <= UFER_KM) {
          drin = true;
          break;
        }
      }
    }
    if (!drin) continue;
    for (const f of r.fremd) {
      if (inBox(x, y, f.box, GRENZ_KM) && abstandKm(x, y, f.punkte, false) < GRENZ_KM) return null;
    }
    return r.code;
  }
  return null;
}

/**
 * Regionen, in denen ein Punkt liegen KÖNNTE, wenn regionAusPosition unsicher ist (Grenzfluss, Ufer, Grenznähe): der
 * Punkt liegt in der Region oder näher als 3 km an ihrer Grenze. Leer, wenn die Region sicher ist (regionAusPosition)
 * oder der Punkt weit weg von jeder Region liegt. Nur dafür: die Provinz aus der Betriebs-Einstellung gilt, wenn sie eine
 * dieser Regionen ist (lib/recht.ts rechtsGebiet) — sonst der allgemeine Text des Landes, nie raten.
 */
export function regionUnsicher(lat: unknown, lng: unknown): RegionCode[] {
  if (!gueltig(lat, lng) || regionAusPosition(lat, lng)) return [];
  const y = lat;
  const x = lng as number;
  const out: RegionCode[] = [];
  for (const r of entpacke()) {
    if (!inBox(x, y, r.box, GRENZ_KM)) continue;
    let kreuzungen = 0;
    for (const ring of r.ringe) if (inBox(x, y, ring.box, 0) && imRing(x, y, ring.punkte)) kreuzungen++;
    let nah = kreuzungen % 2 === 1;
    if (!nah)
      for (const ring of r.ringe)
        if (inBox(x, y, ring.box, GRENZ_KM) && abstandKm(x, y, ring.punkte, true) < GRENZ_KM) {
          nah = true;
          break;
        }
    if (nah) out.push(r.code);
  }
  return out;
}
