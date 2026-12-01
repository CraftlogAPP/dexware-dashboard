// Bearbeiten-Formulare schicken nur, was die Person wirklich geändert hat (Qualitätsrunde 01.12.2026).
// Grund: Ein Formular zeigt den Stand vom Öffnen. Hat die App inzwischen etwas fortgeschrieben (z. B. last_uvv nach einer
// neuen UVV-Prüfung, retired nach dem Aussondern), darf ein späteres Speichern im Dashboard das nicht mit dem alten Wert
// zurücksetzen. Leer, null und undefined gelten als gleich; Zahlen und Texte werden als Text verglichen ('6' = 6).

const norm = (v: unknown): string | null => {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

/** Gleicher Wert im Sinne eines Formulars? */
export function gleich(a: unknown, b: unknown): boolean {
  return norm(a) === norm(b);
}

/**
 * Nur die Felder aus `nachher`, die sich gegenüber `vorher` (dem geladenen Stand) geändert haben.
 * Felder, die `vorher` gar nicht kennt, zählen als geändert, sobald sie einen Wert haben.
 */
export function nurGeaendert<T extends Record<string, unknown>>(vorher: Record<string, unknown>, nachher: T): Partial<T> {
  const out: Partial<T> = {};
  for (const k of Object.keys(nachher) as (keyof T & string)[]) {
    if (!gleich(vorher[k], nachher[k])) out[k] = nachher[k];
  }
  return out;
}
