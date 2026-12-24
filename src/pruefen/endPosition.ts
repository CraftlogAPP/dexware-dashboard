/**
 * End-Position des Nachweises: nur, wenn sie höchstens 2 Minuten alt ist — gleiche Regel wie in den Apps und in WinterDex
 * (src/winterdex/pages/EinsatzErfassen.tsx). Lag der Tab im Hintergrund, war das Handy gesperrt oder der Empfang weg, stand
 * sonst die Position vom Beginn als „Ende“ im Bericht. Ohne frische Position gibt es kein „Ende“, der Beginn bleibt.
 */
export const END_POSITION_MAX_MS = 2 * 60_000;

export function frischeEndPosition<T extends { at: string }>(letzte: T | null | undefined, jetzt = Date.now()): T | null {
  if (!letzte) return null;
  const alter = jetzt - Date.parse(letzte.at);
  return alter <= END_POSITION_MAX_MS ? letzte : null; // unlesbare Zeit (NaN) → kein „Ende“
}
