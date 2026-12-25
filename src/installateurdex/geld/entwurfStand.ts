// Entwurf speichern: Hat ihn inzwischen jemand anderes geändert (App oder zweiter Tab)? (25.12.2026)
// Der Entwurf geht immer als Ganzes hinaus, die Positionen gehören zusammen. Ohne Nachsehen überschriebe ein alter Tab die Positionen,
// die in der App dazugekommen sind. Gefragt wird nur, wenn am Server etwas steht, das hier weder geladen noch gesendet wurde.

import { normalizeDraft, type StoredInvoice } from './api';

export type EntwurfStand = Pick<StoredInvoice, 'kind' | 'siteId' | 'data'>;

export class EntwurfGeaendert extends Error {
  beleg: StoredInvoice;
  constructor(beleg: StoredInvoice) {
    super('Der Entwurf wurde inzwischen an anderer Stelle geändert.');
    this.beleg = beleg;
  }
}

/** Schlüssel geordnet und ohne leere Angaben: Die Datenbank ordnet sie anders als der Browser, und ein leeres Feld ist dasselbe wie keines. */
const text = (v: unknown): string =>
  JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, w]) => w !== undefined && w !== null && w !== '').sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  );
const stand = (x: EntwurfStand) => text({ kind: x.kind, siteId: x.siteId, data: normalizeDraft(x.data, true) });

/** `bekannt` = geladen und alles, was seitdem hinausging, ohne dass eine Antwort kam */
export function istBekannt(server: EntwurfStand, bekannt: readonly EntwurfStand[]): boolean {
  const s = stand(server);
  return bekannt.some((b) => stand(b) === s);
}
