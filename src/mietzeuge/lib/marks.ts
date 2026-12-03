// KOPIE der reinen Teile aus Mietzeuge/mobile/src/components/PhotoMarks.tsx (Stand 02.12.2026, Mietzeuge e10a499):
// rote Markierungen über einem Beweisfoto als Vektor-Ebene — das Original bleibt unverändert, seine Prüfsumme stimmt weiter.
import type { PhotoMarks } from '../types';

export const MARK_COLOR = '#FF3B30';
export const MARK_W = 1000; // Breite des Koordinatensystems im viewBox

/** Punktfolge (0–1) → SVG-Pfad im viewBox 0 0 1000 (1000/aspect). */
export function strokePath(pts: number[], aspect: number): string {
  if (pts.length < 2) return '';
  const h = MARK_W / aspect;
  let d = `M${(pts[0] * MARK_W).toFixed(1)} ${(pts[1] * h).toFixed(1)}`;
  for (let i = 2; i + 1 < pts.length; i += 2) d += ` L${(pts[i] * MARK_W).toFixed(1)} ${(pts[i + 1] * h).toFixed(1)}`;
  if (pts.length === 2) d += ' l0.1 0'; // einzelner Tipp → Punkt
  return d;
}

/** Nur gültige Markierungen (Zahlen, sinnvolles Seitenverhältnis) — sie landen als SVG in Seite und PDF. */
export function marksOk(m?: PhotoMarks | null): m is PhotoMarks {
  return (
    !!m &&
    typeof m.aspect === 'number' &&
    m.aspect > 0.2 &&
    m.aspect < 5 &&
    Array.isArray(m.strokes) &&
    m.strokes.length > 0 &&
    m.strokes.length < 500 &&
    m.strokes.every((s) => Array.isArray(s) && s.length < 4000 && s.every((n) => typeof n === 'number' && Number.isFinite(n)))
  );
}

/** Für PDF/HTML: Ebene als SVG-String (absolut über dem <img>). Leer bei ungültigen Daten. */
export function marksSvg(marks?: PhotoMarks | null): string {
  if (!marksOk(marks)) return '';
  const h = MARK_W / marks.aspect;
  const paths = marks.strokes
    .map((s) => `<path d="${strokePath(s, marks.aspect)}" stroke="${MARK_COLOR}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`)
    .join('');
  return `<svg class="marks" viewBox="0 0 ${MARK_W} ${h.toFixed(1)}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;
}
