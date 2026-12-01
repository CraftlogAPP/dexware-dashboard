// Auftrags-Kopf im Dashboard wie in der CraftDex-App (Qualitätsrunde 01.12.2026). Reine Logik, getestet in
// tests/craftdex-dashboard.test.mjs.
//   • Termin mit Uhrzeit (App: Datum + Uhrzeit, ProjectDetailScreen parseDateTime). Unveränderter Termin bleibt samt
//     notificationId stehen — sonst verliert die App die geplante Erinnerung. Ein neuer Termin kommt ohne notificationId;
//     die App plant fehlende Erinnerungen selbst nach (ProjectsContext „Geplant wird nur, was fehlt“).
//   • Status ist freiwillig (App: aktiven Status nochmals antippen = kein Status).

export interface Frist {
  date: number;
  notificationId?: string;
}

/**
 * Nächster Termin im Blob: gleiche Minute → alter Eintrag unverändert (das Formularfeld ist minutengenau, die App speichert
 * u. U. mit Sekunden); neue Zeit → nur das Datum; leer → kein Termin.
 */
export function naechsteFrist(vorher: Frist | undefined, neuMs: number | null): Frist | undefined {
  if (neuMs == null) return undefined;
  if (vorher && Math.floor(vorher.date / 60_000) === Math.floor(neuMs / 60_000)) return vorher;
  return { date: neuMs };
}

/** Status aus dem Formular: leer = kein Status (Feld fällt aus dem Blob). */
export function statusAusFormular<S extends string>(wert: string): S | undefined {
  return wert ? (wert as S) : undefined;
}
