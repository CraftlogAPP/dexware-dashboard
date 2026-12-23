// Objekte suchen und nach Ort ordnen (Objektliste, Abfuhrkalender für mehrere Objekte).
import type { OdProperty } from './types.ts';

const glatt = (s: string) => s.toLocaleLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');

/** alle Suchwörter kommen in Name, Adresse oder Auftraggeber vor (Groß/klein und Akzente egal) */
export const trifft = (p: Pick<OdProperty, 'name' | 'address' | 'customer_name'>, suche: string): boolean => {
  const text = glatt([p.name, p.address, p.customer_name].filter(Boolean).join(' '));
  return glatt(suche).split(/\s+/).every((w) => text.includes(w));
};

/** Postleitzahl und Ort dahinter: „80331 München“, „A-1010 Wien“, „00-001 Warszawa“, „123 45 Stockholm“, „1012 AB Amsterdam“ */
const ORT = /(?:^|[\s,])(?:[A-Z]{1,3}-)?(?:\d{2}-\d{3}|\d{3} \d{2}|\d{4} ?[A-Z]{2}|\d{4,6})\s+(\p{L}[^,;\n\d]*)/gu;
/** „1200 Main Street“: Hausnummer vor der Straße, keine Postleitzahl */
const STRASSE = /\b(street|st|road|rd|avenue|ave|drive|lane|boulevard|blvd|court|way)\b\.?$/i;

/** Ort aus der Adresse; null, wenn keine Postleitzahl mit Ort darin steht */
export function ortVon(adresse: string | null | undefined): string | null {
  const ort = [...(adresse ?? '').matchAll(ORT)].at(-1)?.[1].replace(/[\s.\-–(]+$/, '').trim();
  return ort && !STRASSE.test(ort) ? ort : null;
}

export interface OrtGruppe<T> {
  /** null = Objekte ohne erkennbaren Ort (stehen am Ende) */
  ort: string | null;
  objekte: T[];
}
/** Nach Ort und darin nach Name geordnet. */
export function nachOrt<T extends Pick<OdProperty, 'name' | 'address'>>(objekte: readonly T[]): OrtGruppe<T>[] {
  const m = new Map<string, OrtGruppe<T>>();
  for (const p of objekte) {
    const ort = ortVon(p.address);
    const k = ort ? glatt(ort) : '';
    const g = m.get(k) ?? { ort, objekte: [] };
    g.objekte.push(p);
    m.set(k, g);
  }
  for (const g of m.values()) g.objekte.sort((a, b) => a.name.localeCompare(b.name));
  return [...m.values()].sort((a, b) => Number(!a.ort) - Number(!b.ort) || (a.ort ?? '').localeCompare(b.ort ?? ''));
}
