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

export interface Kunde {
  name?: string;
  phone?: string;
  address?: string;
}

/** Kunde nach dem Speichern: Ein geleerter Name wird entfernt, Telefon und Adresse aus der App bleiben; ganz leer = kein Kunde. */
export function kundeMitName(vorher: Kunde | undefined, name: string | undefined): Kunde | undefined {
  const k: Kunde = { ...vorher, name };
  return k.name || k.phone || k.address ? k : undefined;
}

/** Unterkategorie gibt es nur im Bereich „Arbeit“; beim Wechsel des Bereichs fällt sie weg (App EditProjectScreen.selectMain). */
export function unterkategorieNach(vorher: { category: string; subcategory?: string }, category: string): string | undefined {
  return category === 'arbeit' && vorher.category === 'arbeit' ? vorher.subcategory : undefined;
}

/** Beträge wie in der App (src/lib/money.ts parsePositiveMoney): größer als 0, auf Cent gerundet; sonst null. */
export function positiverBetrag(wert: number | null): number | null {
  const cent = wert == null ? 0 : Math.round(wert * 100) / 100;
  return cent > 0 ? cent : null;
}

/**
 * Inhalt einer gelöschten Cloud-Zeile — wortgleich mit der App (CraftDex src/storage/merge.ts deletedRowData): ein
 * gültiges, leeres Projekt OHNE Fotos und ohne Kundendaten. Vorher blieb beim Löschen im Dashboard der ganze Auftrag
 * (Kunde, Fotos) in der Cloud liegen, nur mit deleted = true (Datenschutz).
 */
export function deletedRowData(): Record<string, unknown> {
  return {
    title: '',
    category: 'sonstiges',
    estimatedHours: 0,
    loggedHours: 0,
    steps: [],
    materials: [],
    costs: [],
    createdAt: 0,
    updatedAt: 0,
  };
}
