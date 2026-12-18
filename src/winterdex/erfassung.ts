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
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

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

const $TEXT_ERFASSUNG_ERKLAERUNG = () => $t('wd.erfassung.fuerDieAbrechnungNach');
export let TEXT_ERFASSUNG_ERKLAERUNG = $TEXT_ERFASSUNG_ERKLAERUNG();
$modulText(() => (TEXT_ERFASSUNG_ERKLAERUNG = $TEXT_ERFASSUNG_ERKLAERUNG()));
const $TEXT_ERFASSUNG_SERVER_UPDATE = () => $t('wd.erfassung.handGeraetFahrzeugAbfragen');
export let TEXT_ERFASSUNG_SERVER_UPDATE = $TEXT_ERFASSUNG_SERVER_UPDATE();
$modulText(() => (TEXT_ERFASSUNG_SERVER_UPDATE = $TEXT_ERFASSUNG_SERVER_UPDATE()));
const $TEXT_ERFASSUNG_KEINE_RECHTE = () => $t('wd.erfassung.nurInhaberOderVerwalter');
export let TEXT_ERFASSUNG_KEINE_RECHTE = $TEXT_ERFASSUNG_KEINE_RECHTE();
$modulText(() => (TEXT_ERFASSUNG_KEINE_RECHTE = $TEXT_ERFASSUNG_KEINE_RECHTE()));

/** Stand in einem Satz (unter dem Schalter) */
export function erfassungStand(an: boolean): string {
  return an ? $t('wd.erfassung.anBeimErfassenErscheint') : $t('wd.erfassung.ausBeimErfassenWird');
}

/** Antwort von set_ausfuehrung_abfragen auswerten (Fehler des Aufrufs oder {ok, an} / {fehler}). */
export function erfassungAntwort(data: unknown, error: { code?: string; message?: string } | null | undefined): ErfassungErgebnis {
  if (error) {
    if (serverFehlt(error)) return { art: 'fehlt' };
    if (error.code === '42501' || /permission denied|row-level security/i.test(error.message ?? '')) return { art: 'fehler', text: TEXT_ERFASSUNG_KEINE_RECHTE };
    if (/failed to fetch|load failed|networkerror|network request failed|fetch failed|timeout/i.test(error.message ?? '')) return { art: 'fehler', text: TEXT_NETZ };
    return { art: 'fehler', text: $t('wd.erfassung.nichtGespeichert', { w: error.message ?? $t('wd.erfassung.unbekannterFehler') }) };
  }
  const r = (Array.isArray(data) ? data[0] : data) as { ok?: unknown; an?: unknown; fehler?: unknown } | null | undefined;
  if (r && typeof r === 'object' && r.fehler === 'keine_rechte') return { art: 'fehler', text: TEXT_ERFASSUNG_KEINE_RECHTE };
  if (r && typeof r === 'object' && typeof r.fehler === 'string') return { art: 'fehler', text: $t('wd.erfassung.nichtGespeichert2', { fehler: r.fehler }) };
  if (r && typeof r === 'object' && r.ok === true && typeof r.an === 'boolean') return { art: 'ok', an: r.an };
  return { art: 'fehler', text: $t('wd.erfassung.nichtGespeichertUnerwarteteAntwo') };
}
