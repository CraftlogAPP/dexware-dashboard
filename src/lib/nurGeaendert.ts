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

/**
 * Für Speicher-Funktionen, die eine ganze Zeile bauen (z. B. ladderRow aus Formular + geladenem Stand): nur die Spalten,
 * die sich gegenüber dem geladenen Stand geändert haben — ohne Schlüssel- und Anlage-Felder. So bleibt z. B. „retired“
 * unangetastet, wenn das Häkchen nicht geändert wurde (sonst nähme ein altes Formular eine in der App ausgesonderte
 * Einheit wieder in Betrieb — an der Gratis-Grenze vorbei).
 */
export function geaenderteSpalten<T extends object>(
  vorher: object,
  zeile: T,
  ohne: string[] = ['id', 'org_id', 'created_at'],
): Partial<T> {
  const v = vorher as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, wert] of Object.entries(zeile as Record<string, unknown>)) {
    if (ohne.includes(k)) continue;
    if (!gleich(v[k], wert)) out[k] = wert;
  }
  return out as Partial<T>;
}

/**
 * Adresse eines Orts geändert → alte Koordinaten verwerfen, wie die Apps (SiteFormScreen: „Adresse geändert → alte
 * Koordinaten verwerfen. Vorher blieb der erste GPS-Punkt für immer, und der Abgleich im Prüfbericht zeigte den alten
 * Ort“). Das Dashboard bestimmt keine neuen (kein Web-Geocoding, Datenschutz) — ohne Koordinaten zeigt der Nachweis
 * keinen Abstand statt eines falschen; die App setzt sie beim nächsten Speichern des Orts bzw. „vor Ort neu festlegen“.
 * Gleiche Regel wie ObjektDex (q-business 6dc28c4). Ändert `diff` direkt und gibt ihn zurück.
 */
export function koordinatenBeiNeuerAdresse<T extends Record<string, unknown>>(diff: T): T {
  if ('address' in diff) Object.assign(diff, { lat: null, lng: null });
  return diff;
}
