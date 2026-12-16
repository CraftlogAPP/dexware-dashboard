// Übersetzungskern des Dashboards (WinterDex-Bereich, Mehrsprachigkeit 16.12.2026). Gleiches Format wie die WinterDex-App
// (flache Schlüssel, {{platzhalter}}), aber eigener kleiner Kern ohne Abhängigkeiten — läuft im Browser und in den
// Node-Tests (tests/*.mjs laden die .ts-Dateien direkt).
//
// DEUTSCH UNVERÄNDERT (Beweis: tests/i18n-deutsch-unveraendert.test.mjs):
//  - Deutsch ist die Quelle: src/i18n/de/<teil>.ts, erzeugt von tools/i18n/umbau.mjs aus den bisherigen Texten.
//  - t() gibt auf Deutsch GENAU den bisherigen Text zurück; Platzhalter werden wie in einem Template-Literal eingesetzt
//    (String(wert), auch null/undefined) — `Noch ${n} Tage` und t('…', { n }) ergeben dasselbe.
//  - tDe() = immer Deutsch: für alles, was gespeichert wird (Datenbank-Werte bleiben sprachneutral = deutscher Wortlaut).
//  - gebiet('de-DE') = Gebietsschema für Datum/Zahl: auf Deutsch genau das übergebene, sonst das der Sprache.
//
// SPRACHE: steht pro Seitenaufruf fest (src/i18n/wahl.ts, Entscheidung im Inline-Skript von index.html vor dem App-Code;
// das Wörterbuch einer anderen Sprache lädt dort als Skript). Ohne Wörterbuch (z. B. offline nicht abgelegt) → Deutsch.

import { SPRACH_SPEICHER } from './wahl.ts';

export type Sprache = 'de' | 'en' | 'cs' | 'da' | 'fr' | 'it' | 'hu' | 'nl' | 'nb' | 'pl' | 'ro' | 'fi' | 'sv' | 'bg';
/** Sprachen wie in der App. Reihenfolge = Anzeige in der Auswahl. */
export const SPRACHEN: readonly Sprache[] = ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'];
/** Eigenname der Sprache (in der Auswahl immer so). */
export const SPRACHNAME: Readonly<Record<Sprache, string>> = {
  de: 'Deutsch',
  en: 'English',
  cs: 'Čeština',
  da: 'Dansk',
  fr: 'Français',
  it: 'Italiano',
  hu: 'Magyar',
  nl: 'Nederlands',
  nb: 'Norsk bokmål',
  pl: 'Polski',
  ro: 'Română',
  fi: 'Suomi',
  sv: 'Svenska',
  bg: 'Български',
};
/** Gebietsschema je Sprache für Datum/Zahl (Browser-Gebiet gleicher Sprache hat Vorrang, z. B. en-US). */
const GEBIET: Readonly<Record<Sprache, string>> = {
  de: 'de-DE',
  en: 'en-GB',
  cs: 'cs-CZ',
  da: 'da-DK',
  fr: 'fr-FR',
  it: 'it-IT',
  hu: 'hu-HU',
  nl: 'nl-NL',
  nb: 'nb-NO',
  pl: 'pl-PL',
  ro: 'ro-RO',
  fi: 'fi-FI',
  sv: 'sv-SE',
  bg: 'bg-BG',
};

type Tabelle = Record<string, string>;
const DE: Tabelle = Object.create(null) as Tabelle;
let FREMD: Readonly<Tabelle> | null = null;
let aktiv: Sprache = 'de';

const istSprache = (s: unknown): s is Sprache => typeof s === 'string' && (SPRACHEN as readonly string[]).includes(s);

// Browser: Entscheidung und Wörterbuch kommen aus index.html (vor dem App-Code geladen)
{
  const g = globalThis as { __dexwareSprache?: unknown; __dexwareWoerter?: unknown };
  if (istSprache(g.__dexwareSprache) && g.__dexwareSprache !== 'de' && g.__dexwareWoerter && typeof g.__dexwareWoerter === 'object') {
    aktiv = g.__dexwareSprache;
    FREMD = g.__dexwareWoerter as Tabelle;
  }
}

/** Deutsche Texte eines Teils anmelden (src/i18n/de/<teil>.ts ruft das beim Laden auf). */
export function registrieren(teil: Readonly<Tabelle>): void {
  for (const k of Object.keys(teil)) DE[k] = teil[k];
}

/** Eingestellte Sprache (außerhalb von WinterDex und in Node-Tests immer Deutsch). */
export function sprache(): Sprache {
  return aktiv;
}

const einsetzen = (s: string, werte?: Readonly<Record<string, unknown>>): string =>
  werte ? s.replace(/\{\{(\w+)\}\}/g, (m, name: string) => (Object.prototype.hasOwnProperty.call(werte, name) ? String(werte[name]) : m)) : s;

/** Text zum Schlüssel in der eingestellten Sprache (fehlt er dort: Deutsch; fehlt er ganz: der Schlüssel). */
export function t(key: string, werte?: Readonly<Record<string, unknown>>): string {
  const s = (FREMD !== null ? FREMD[key] : undefined) ?? DE[key];
  return s === undefined ? key : einsetzen(s, werte);
}

/** Text IMMER auf Deutsch — für Werte, die gespeichert werden (Notizen, Vermerke, Namen in der Datenbank). */
export function tDe(key: string, werte?: Readonly<Record<string, unknown>>): string {
  const s = DE[key];
  return s === undefined ? key : einsetzen(s, werte);
}

/** Gebietsschema für toLocale…/Intl: auf Deutsch genau das bisherige („de-DE“, „de-AT“), sonst das der Sprache. */
export function gebiet(deutsch: string): string {
  if (aktiv === 'de') return deutsch;
  const nav = typeof navigator !== 'undefined' && typeof navigator.language === 'string' ? navigator.language : '';
  return nav && nav.toLowerCase().split('-')[0] === aktiv ? nav : GEBIET[aktiv];
}

const speicher = (): Storage | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

/** Sprache im Kopf gewählt: merken und Seite neu laden (Texte auf Modulebene folgen erst so). */
export function spracheWaehlen(s: Sprache): void {
  if (!istSprache(s)) return;
  speicher()?.setItem(SPRACH_SPEICHER, s);
  if (s !== aktiv && typeof location !== 'undefined') location.reload();
}

/**
 * Sprache des App-Kontos (user_metadata.sprache, schreibt die WinterDex-App): gilt, solange im Dashboard nichts selbst
 * gewählt wurde. Lädt nur neu, wenn sich die gemerkte Sprache dadurch ändert (keine Schleife, auch offline ohne Wörterbuch).
 * Deutsch ohne Angabe: nichts.
 */
export function kontoSprache(meta: unknown): void {
  const c = typeof meta === 'string' ? (meta === 'no' || meta === 'nn' ? 'nb' : meta.toLowerCase()) : '';
  if (!istSprache(c)) return;
  const sp = speicher();
  if (!sp) return;
  const alt = sp.getItem(SPRACH_SPEICHER);
  if (alt && !alt.startsWith('konto:')) return; // selbst gewählt hat Vorrang
  if (alt === `konto:${c}`) return;
  if (!alt && c === aktiv) return; // nichts zu merken (z. B. Deutsch wie bisher)
  sp.setItem(SPRACH_SPEICHER, `konto:${c}`);
  if (c !== aktiv && typeof location !== 'undefined') location.reload();
}

/** Namen im umgebauten Code (tools/i18n/umbau.mjs): „t“ ist dort oft schon eine eigene Variable (touren.map((t) => …)). */
export const $t = t;
/** JSX-Text mit Platzhaltern (Text {x} Text) — gleich wie $t, eigener Name nur für den Rückbau-Beweis */
export const $tj = t;
export const $tDe = tDe;
export const $gebiet = gebiet;

/** Nur für Tests: Sprache und Wörterbuch setzen (im Browser entscheidet index.html). */
export function spracheFuerTest(s: Sprache, woerter: Readonly<Tabelle> | null): void {
  aktiv = s;
  FREMD = s === 'de' ? null : woerter;
}

/** Alle deutschen Texte (Prüfskripte). */
export function deutscheTexte(): Readonly<Tabelle> {
  return DE;
}
