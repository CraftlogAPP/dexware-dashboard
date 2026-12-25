// Firmendaten speichern: Hinaus geht nur, was hier geändert wurde (25.12.2026).
// Die Seite lädt einmal, der Stand kann Stunden alt sein. Gingen alle Felder hinaus, setzte ein alter Tab eine inzwischen in der
// App geänderte IBAN oder den Steuersatz zurück, und das stünde auf jeder neuen Rechnung.
// Was zusammengehört, geht zusammen (BLOECKE): keine neue IBAN neben der BIC der alten Bank.

import { geaendertSeit } from '../../lib/nurGeaendert';
import { FIRMA_FELD_PROFIL, parseEuro, type Firma, type FirmaFeld } from '../vertrag/vertragLogik';
import { cleanAccounting, type AccountingSettings } from './accountingExport';
import type { StoredProfile } from './api';

// wie App InvoiceProfileScreen
export const centsToText = (c?: number) => (c ? (c / 100).toFixed(2).replace('.', ',') : '');
// Tausenderpunkt: „1.500“ = 1.500 € — wie App
export const textToCents = (s: string) => {
  const c = parseEuro(s);
  return c != null && c > 0 && c < 10_000_000 ? c : undefined;
};
export const ibanVon = (p: StoredProfile) => p.iban?.replace(/\s+/g, '').toUpperCase() || undefined;

/** Die Felder dieser Seite, so wie sie gespeichert werden. Das Land gehört nicht dazu, es kommt immer vom Betrieb. */
export function firmenFelder(p: StoredProfile, rate = centsToText(p.hourlyRateCents), travel = centsToText(p.travelFlatCents)) {
  return {
    legalName: p.legalName,
    street: p.street,
    zip: p.zip,
    city: p.city,
    phone: p.phone,
    email: p.email,
    uid: p.uid?.trim().toUpperCase() || undefined,
    taxNumber: p.taxNumber,
    kleinunternehmer: !!p.kleinunternehmer,
    vatRate: p.vatRate,
    iban: ibanVon(p),
    bic: p.bic,
    hourlyRateCents: textToCents(rate),
    travelFlatCents: textToCents(travel),
    laborStepMinutes: p.laborStepMinutes,
    paymentDays: p.paymentDays,
    prefix: p.prefix,
    quotePrefix: p.quotePrefix,
    accounting: cleanAccounting(p.accounting),
  };
}
export type FirmenFelder = ReturnType<typeof firmenFelder>;

const BLOECKE: (keyof FirmenFelder)[][] = [
  ['iban', 'bic'],
  ['street', 'zip', 'city'],
  ['kleinunternehmer', 'vatRate'],
];
/** Buchhaltung: Die Nummern vom Steuerberater für sich, die Konten nur zusammen mit ihrem Kontenrahmen */
const KONTEN: (keyof AccountingSettings)[][] = [
  ['beraterNr', 'mandantNr'],
  ['kontenrahmen', 'sachkontenlaenge', 'debitor', 'erloese'],
];

const mitBloecken = <T extends object>(neu: Partial<T>, jetzt: T, bloecke: (keyof T)[][]): Partial<T> => {
  const out = { ...neu };
  for (const b of bloecke) if (b.some((k) => k in neu)) for (const k of b) out[k] = jetzt[k];
  return out;
};

/**
 * Was gespeichert wird. `staende` = der geladene Stand und alles, was schon ohne Antwort hinausging (kann trotzdem gespeichert
 * sein), `frisch` = der Stand am Server. Ein geleertes Feld steht als `undefined` oder '' darin, es überschreibt den alten Wert.
 */
export function geaenderteFirmendaten(staende: readonly FirmenFelder[], jetzt: FirmenFelder, frisch: StoredProfile): Partial<StoredProfile> {
  const { accounting, ...neu } = mitBloecken(geaendertSeit(staende, jetzt), jetzt, BLOECKE);
  const alt = staende.map((s) => s.accounting ?? {});
  const b: AccountingSettings = jetzt.accounting ?? {};
  // Über alle Felder vergleichen: Ein geleertes Konto fehlt in `accounting` ganz
  const voll = Object.fromEntries(KONTEN.flat().map((k) => [k, b[k]])) as AccountingSettings;
  const konten = mitBloecken(geaendertSeit(alt, voll), voll, KONTEN);
  if (!Object.keys(konten).length) return neu;
  return { ...neu, accounting: cleanAccounting({ ...frisch.accounting, ...konten }) };
}

const ANSCHRIFT: FirmaFeld[] = ['street', 'zip', 'city'];

/**
 * Im Wartungsvertrag nachgetragene Firmendaten: nur eintragen, was am Server noch leer ist oder schon von hier stammt (`gesendet`).
 * Hat der Inhaber das Feld inzwischen in der App ausgefüllt, bleibt sein Wert. Die Anschrift geht nur als Ganzes.
 */
export function firmaNachtrag(luecken: readonly FirmaFeld[], firma: Firma, gesendet: readonly Firma[], frisch: Partial<StoredProfile>): Partial<StoredProfile> {
  const amServer = (k: FirmaFeld) => (frisch[FIRMA_FELD_PROFIL[k]] ?? '').trim();
  const frei = (k: FirmaFeld) => !amServer(k) || gesendet.some((g) => (g[k] ?? '').trim() === amServer(k));
  const anschriftFrei = luecken.filter((k) => ANSCHRIFT.includes(k)).every(frei);
  const out: Partial<StoredProfile> = {};
  for (const k of luecken) {
    const neu = (firma[k] ?? '').trim();
    if (neu !== amServer(k) && (ANSCHRIFT.includes(k) ? anschriftFrei : frei(k))) out[FIRMA_FELD_PROFIL[k]] = neu;
  }
  return out;
}
