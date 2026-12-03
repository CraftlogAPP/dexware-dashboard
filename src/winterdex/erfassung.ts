// Betriebs-Einstellung „Erfassung beim Einsatz“ (03.12.2026): „Hand, Gerät oder Fahrzeug?“ beim Erfassen fragen — für
// Betriebe, die nach Stunden mit Zuschlag je Arbeitsmittel abrechnen. Standard aus: alle anderen sehen das Einsatz-Formular wie bisher.
// Gilt für den ganzen Betrieb; Inhaber und Verwalter schalten auf der Team-Seite um (ErfassungKarte.tsx), App, Dashboard
// und Außendienst fragen nur dann. Gespeicherte Angaben bleiben überall sichtbar, auch wenn die Frage wieder aus ist.
// Server (NACHTRAG-AUSFUEHRUNG-2026-12-03.sql im WinterDex-Repo): Spalte org.ausfuehrung_abfragen boolean (Standard false),
// RPC set_ausfuehrung_abfragen(p_org, p_an) → {ok, an} bzw. {fehler: 'keine_rechte'}. Gelesen wird über die vorhandene
// org-Abfrage (fetchOrgContext: select('*')). Fehlt die Spalte → nie fragen, Karte mit Hinweis „Server-Update“.
//
// Bewusst ohne Laufzeit-Imports außer streumittel.ts (selbst ohne Imports): Node-Tests laden die Datei direkt.
import { serverFehlt, TEXT_NETZ } from './streumittel';

/**
 * org.ausfuehrung_abfragen → an/aus. null = die Spalte fehlt noch (Server-Update nicht eingespielt) bzw. kein Betrieb
 * geladen (Beispieldaten) → nicht fragen.
 */
export function ausfuehrungAbfragenVon(org: unknown): boolean | null {
  if (!org || typeof org !== 'object' || !('ausfuehrung_abfragen' in org)) return null;
  return (org as { ausfuehrung_abfragen?: unknown }).ausfuehrung_abfragen === true;
}

/**
 * Frage beim Erfassen zeigen? Nur wenn der Betrieb sie eingeschaltet hat und die Datenbank die Spalte operation.ausfuehrung
 * nicht sicher NICHT hat (spalte: true = da, null = noch unbekannt, false = fehlt, undefined = Prüfung läuft noch).
 */
export function ausfuehrungFragen(abfragen: boolean | null | undefined, spalte: boolean | null | undefined): boolean {
  return abfragen === true && spalte !== false;
}

export type ErfassungErgebnis =
  | { art: 'ok'; an: boolean }
  /** Spalte/RPC fehlt noch → Hinweis „kommt mit dem nächsten Server-Update“ statt Fehler */
  | { art: 'fehlt' }
  | { art: 'fehler'; text: string };

export const TEXT_ERFASSUNG_ERKLAERUNG =
  'Für die Abrechnung nach Arbeitsmittel: Beim Erfassen eines Einsatzes wird gefragt, ob von Hand, mit einem Gerät (z. B. Schneefräse) oder mit einem Fahrzeug (z. B. Räumschild) gearbeitet wurde – für alle im Team, in der App und im Browser. Die Excel-Liste summiert dann die Stunden je Objekt und je Mitarbeiter.';
export const TEXT_ERFASSUNG_SERVER_UPDATE =
  '„Hand / Gerät / Fahrzeug abfragen“ kommt mit dem nächsten Server-Update. Bis dahin wird beim Erfassen nicht gefragt.';
export const TEXT_ERFASSUNG_KEINE_RECHTE = 'Nur Inhaber oder Verwalter können das ändern.';

/** Stand in einem Satz (unter dem Schalter) */
export function erfassungStand(an: boolean): string {
  return an ? 'An – beim Erfassen erscheint „Hand / Gerät / Fahrzeug“.' : 'Aus – beim Erfassen wird nicht gefragt.';
}

/** Antwort von set_ausfuehrung_abfragen auswerten (Fehler des Aufrufs oder {ok, an} / {fehler}). */
export function erfassungAntwort(data: unknown, error: { code?: string; message?: string } | null | undefined): ErfassungErgebnis {
  if (error) {
    if (serverFehlt(error)) return { art: 'fehlt' };
    if (error.code === '42501' || /permission denied|row-level security/i.test(error.message ?? '')) return { art: 'fehler', text: TEXT_ERFASSUNG_KEINE_RECHTE };
    if (/failed to fetch|load failed|networkerror|network request failed|fetch failed|timeout/i.test(error.message ?? '')) return { art: 'fehler', text: TEXT_NETZ };
    return { art: 'fehler', text: `Nicht gespeichert: ${error.message ?? 'unbekannter Fehler'}` };
  }
  const r = (Array.isArray(data) ? data[0] : data) as { ok?: unknown; an?: unknown; fehler?: unknown } | null | undefined;
  if (r && typeof r === 'object' && r.fehler === 'keine_rechte') return { art: 'fehler', text: TEXT_ERFASSUNG_KEINE_RECHTE };
  if (r && typeof r === 'object' && typeof r.fehler === 'string') return { art: 'fehler', text: `Nicht gespeichert (${r.fehler}).` };
  if (r && typeof r === 'object' && r.ok === true && typeof r.an === 'boolean') return { art: 'ok', an: r.an };
  return { art: 'fehler', text: 'Nicht gespeichert: unerwartete Antwort vom Server.' };
}
