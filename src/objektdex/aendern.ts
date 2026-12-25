// Objekt und Leistung bearbeiten: Hinaus geht nur, was hier geändert wurde (25.12.2026).
// Die Seite lädt einmal. Gingen alle Felder hinaus, wären Ansprechperson, Adresse, Notiz oder der Rhythmus eines Kollegen wieder alt.
// `seit` = der Stand beim Öffnen des Formulars und alles, was seitdem hinausging, ohne dass eine Antwort kam.

import { geaendertSeit } from '../lib/nurGeaendert.ts';
import { turnusSpalten } from './festeTermine.ts';
import type { PropertyInput, ServiceInput } from './types.ts';

const TERMINE = ['due_dates', 'due_until'];

export const objektSpalten = (p: PropertyInput) => ({
  name: p.name.trim(),
  address: (p.address ?? '').trim(),
  customer_name: p.customer_name,
  customer_contact: p.customer_contact,
  contact_person: p.contact_person,
  notes: p.notes,
});

export function geaendertesObjekt(seit: readonly PropertyInput[], p: PropertyInput) {
  return geaendertSeit(seit.map(objektSpalten), objektSpalten(p));
}

export const leistungSpalten = (s: ServiceInput) => ({ name: s.name.trim(), ...turnusSpalten(s), start_on: s.start_on, notes: s.notes });

/**
 * Rhythmus, Wochentage, Monatstag, Abstand und „gilt ab“ gehen immer zusammen: „Alle zwei Wochen“ und „alle n Monate“ zählen ab diesem Tag
 * (turnus.ts). Mit ihnen gehen die festen Termine, wenn sie hier geändert wurden.
 */
export function geaenderteLeistung(seit: readonly ServiceInput[], s: ServiceInput): Partial<ReturnType<typeof leistungSpalten>> {
  const turnus = (x: ServiceInput) => {
    const t = turnusSpalten(x);
    return { ...t, weekdays: [...t.weekdays].sort((a, b) => a - b), start_on: x.start_on };
  };
  const rhythmus = Object.keys(geaendertSeit(seit.map(turnus), turnus(s), TERMINE)).length > 0;
  const { name, start_on, notes } = leistungSpalten(s);
  return { ...geaendertSeit(seit.map(leistungSpalten), { name, notes }), ...(rhythmus || s.due_dates !== undefined ? turnusSpalten(s) : {}), ...(rhythmus ? { start_on } : {}) };
}
