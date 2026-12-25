// Einstellungen speichern: Hinaus geht nur, was hier geändert wurde (25.12.2026).
// Preise und Nummern liegen je in EINEM Feld der Datenbank. Geändertes kommt deshalb in den frisch gelesenen Stand, sonst wären die
// Preise der anderen Anlagentypen wieder die vom Öffnen der Seite. `staende` siehe lib/useStaende.ts.

import { geaendertSeit, gleich } from '../lib/nurGeaendert';
import type { OrgSettingsInput } from './data';

export type OrgSettingsAenderung = Partial<Omit<OrgSettingsInput, 'maintenance_prices'>> & {
  /** Preis je Wartung der hier geänderten Anlagentypen, null = kein Preis mehr */
  preise?: Record<string, number | null>;
};

export function geaenderteEinstellungen(staende: readonly OrgSettingsInput[], jetzt: OrgSettingsInput): OrgSettingsAenderung {
  const { maintenance_prices: neu, ...rest } = jetzt;
  const alt = staende.map((s) => s.maintenance_prices);
  const arten = [...new Set([...Object.keys(neu), ...alt.flatMap((p) => Object.keys(p))])].filter((k) => alt.some((p) => !gleich(p[k], neu[k])));
  return { ...geaendertSeit(staende, rest), ...(arten.length ? { preise: Object.fromEntries(arten.map((k) => [k, neu[k] ?? null])) } : {}) };
}

/** Änderungen in den Stand vom Server; null = Eintrag weg */
export function eintragen<V>(frisch: Record<string, V> | null | undefined, neu: Record<string, V | null>): Record<string, V> {
  return Object.fromEntries(Object.entries({ ...frisch, ...neu }).filter(([, v]) => v !== null)) as Record<string, V>;
}

/** Bundesland und Berechtigungsnummern. Nummern: '' = keine */
export interface RegionInput {
  region: string | null;
  inspectionNo: string;
  fgasCert: string;
}
