// Übersetzungskern des Dashboards (WinterDex-Bereich, Mehrsprachigkeit 16.12.2026). Gleiches Format wie die WinterDex-App
// (flache Schlüssel, {{platzhalter}}), aber eigener kleiner Kern ohne Abhängigkeiten — läuft im Browser und in den
// Node-Tests (tests/*.mjs laden die .ts-Dateien direkt).
//
// DEUTSCH UNVERÄNDERT (Beweis: tests/i18n-deutsch-unveraendert.test.mjs):
//  - Deutsch ist die Quelle: src/i18n/de/<teil>.ts, erzeugt von tools/i18n/umbau.mjs aus den bisherigen Texten.
//  - t() gibt auf Deutsch GENAU den bisherigen Text zurück; Platzhalter werden wie in einem Template-Literal eingesetzt
//    (String(wert), auch null/undefined) — `Noch ${n} Tage` und t('…', { n }) ergeben dasselbe. Einzige Ausnahme (22.12.2026,
//    wie die App): endet ein Wert selbst mit Punkt („Huber e.U.“), entfällt der Satzpunkt direkt dahinter (sonst „e.U..“) —
//    nicht in gespeicherten Texten (tDe, $deutsch), Beweis tests/i18n-satzpunkt.test.mjs.
//  - tDe() = immer Deutsch: für alles, was gespeichert wird (Datenbank-Werte bleiben sprachneutral = deutscher Wortlaut).
//  - gebiet('de-DE') = Gebietsschema für Datum/Zahl: auf Deutsch genau das übergebene, sonst das der Sprache — in einem
//    Nachweis (mitRegion, src/i18n/bericht.ts) das der Sprache im Land des Betriebs (en-US, en-CA, fr-CA, sv-FI …).
//  - Englisch ist britisch wie die App; für die USA (im Nachweis das Land des Betriebs, sonst ein Browser „en-US“) gilt eine
//    kleine Überlagerung mit amerikanischer Schreibweise und Monat vor Tag (usTabelle, tools/i18n/enUS.mjs).
//  - Ersatz-Texte je Schlüssel (textErsatzSetzen): Betriebe außerhalb DE/AT/CH bekommen neutrale Zeiten statt
//    „Pflichtzeiten“ (src/winterdex/zeitenNeutral.ts). Ohne Ersatz (Standard, DE/AT/CH, ohne Land) wirkt nichts.
//
// SPRACHE: steht pro Seitenaufruf fest (src/i18n/wahl.ts, Entscheidung im Inline-Skript von index.html vor dem App-Code;
// das Wörterbuch einer anderen Sprache lädt dort als Skript). Ohne Wörterbuch (z. B. offline nicht abgelegt) → Deutsch.
// VORÜBERGEHEND ANDERE SPRACHE (synchron, danach wieder die eingestellte):
//  - $deutsch(() => …): gespeicherte Werte — alles darin Deutsch (auch Getter-Tabellen und verschachtelte Texte)
//  - inSprache(s, () => …): Nachweise/Kundentexte in der Berichtssprache des Betriebs (src/i18n/bericht.ts); das
//    Wörterbuch von s vorher mit spracheLaden(s) holen — fehlt es, bleibt die eingestellte Sprache (nie ein halbes Gemisch
//    aus zwei Fremdsprachen).

import { LINK_SPEICHER, linkGemerkt, SPRACH_SPEICHER } from './wahl.ts';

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

type Fenster = {
  __dexwareSprache?: unknown;
  __dexwareWoerter?: unknown;
  __dexwareWb?: Record<string, unknown>;
  __dexwareSprachDateien?: Record<string, string>;
  /** Amerikanisches Englisch: Abweichungen vom britischen Wörterbuch (kommt mit dem englischen Wörterbuch-Skript) */
  __dexwareEnUS?: unknown;
};
const G = globalThis as Fenster;

// Browser: Entscheidung und Wörterbuch kommen aus index.html (vor dem App-Code geladen)
if (istSprache(G.__dexwareSprache) && G.__dexwareSprache !== 'de' && G.__dexwareWoerter && typeof G.__dexwareWoerter === 'object') {
  aktiv = G.__dexwareSprache;
  FREMD = G.__dexwareWoerter as Tabelle;
}
/** eingestellte Sprache des Seitenaufrufs (inSprache/$deutsch ändern nur vorübergehend) */
const seite: { s: Sprache; w: Readonly<Tabelle> | null } = { s: aktiv, w: FREMD };

/** Wörterbuch einer Sprache, falls geladen (Seiten-Sprache oder nachgeladen per spracheLaden) */
function woerterbuch(s: Sprache): Readonly<Tabelle> | null {
  if (s === 'de') return null;
  if (s === seite.s) return seite.w;
  const w = G.__dexwareWb?.[s];
  return w && typeof w === 'object' ? (w as Tabelle) : null;
}

/** Ist die Sprache sofort benutzbar (Deutsch, Seiten-Sprache oder schon nachgeladen)? */
export function spracheBereit(s: Sprache): boolean {
  return s === 'de' || woerterbuch(s) !== null;
}

/**
 * Wörterbuch einer weiteren Sprache nachladen (Nachweise in der Berichtssprache). true = bereit. Ohne Browser, ohne
 * Datei (Entwicklung ohne Wörterbuch) oder offline ohne abgelegte Datei: false — inSprache bleibt dann bei der Seite.
 */
export async function spracheLaden(s: Sprache): Promise<boolean> {
  if (spracheBereit(s)) return true;
  const url = G.__dexwareSprachDateien?.[s];
  if (!url || typeof document === 'undefined') return false;
  await new Promise<void>((fertig) => {
    const el = document.createElement('script');
    el.src = url;
    el.onload = () => fertig();
    el.onerror = () => fertig();
    document.head.appendChild(el);
  });
  return spracheBereit(s);
}

/** Text-Konstanten auf Modulebene (vom Umbau erzeugt, tools/i18n/lib.mjs modulTexteBauen) — bei jedem Sprachwechsel neu */
const MODUL_TEXTE: Array<() => unknown> = [];
export function modulText(neu: () => unknown): void {
  MODUL_TEXTE.push(neu);
}
function modulTexteNeu(): void {
  for (const neu of MODUL_TEXTE) neu();
}

/**
 * `baue` vorübergehend in Sprache s ausführen (synchron!) — Texte, Getter-Tabellen, Text-Konstanten der Module und gebiet() folgen s. Ist das
 * Wörterbuch von s nicht geladen, gilt weiter die eingestellte Sprache. Nicht für async-Funktionen (die Sprache gälte nur
 * bis zum ersten await) — der Typ verbietet ein Promise als Ergebnis.
 */
export function inSprache<T>(s: Sprache, baue: () => T): T extends PromiseLike<unknown> ? never : T {
  return wechseln(s, baue, false);
}

/** Gespeicherte Werte: alles darin Deutsch (Platzhalter-Teile, Getter-Tabellen) — auf Deutsch ohne Wirkung. */
export function deutsch<T>(baue: () => T): T extends PromiseLike<unknown> ? never : T {
  return wechseln('de', baue, true);
}

/**
 * Läuft gerade $deutsch (Text wird gespeichert)? Dann setzt einsetzen() Werte Zeichen für Zeichen wie bisher ein (auch der
 * Satzpunkt hinter „Huber e.U.“ bleibt). Gesetzt VOR dem Neubilden der Modul-Texte beim Hinweg und zurückgenommen VOR dem
 * beim Rückweg — sonst behielten die Text-Konstanten der Oberfläche nach einem $deutsch den doppelten Punkt.
 */
let gespeichert = false;

function wechseln<T>(s: Sprache, baue: () => T, speichern: boolean): T extends PromiseLike<unknown> ? never : T {
  type R = T extends PromiseLike<unknown> ? never : T;
  const ziel: Sprache = istSprache(s) && spracheBereit(s) ? s : aktiv;
  const altGespeichert = gespeichert;
  const neuGespeichert = altGespeichert || speichern;
  if (ziel === aktiv) {
    gespeichert = neuGespeichert;
    try {
      return baue() as R;
    } finally {
      gespeichert = altGespeichert;
    }
  }
  const alt = { s: aktiv, w: FREMD };
  aktiv = ziel;
  FREMD = woerterbuch(ziel);
  gespeichert = neuGespeichert;
  modulTexteNeu();
  try {
    return baue() as R;
  } finally {
    aktiv = alt.s;
    FREMD = alt.w;
    gespeichert = altGespeichert;
    modulTexteNeu();
  }
}

/** Deutsche Texte eines Teils anmelden (src/i18n/de/<teil>.ts ruft das beim Laden auf). */
export function registrieren(teil: Readonly<Tabelle>): void {
  for (const k of Object.keys(teil)) DE[k] = teil[k];
}

/** Eingestellte Sprache (außerhalb von WinterDex und in Node-Tests immer Deutsch); in inSprache/$deutsch die dortige. */
export function sprache(): Sprache {
  return aktiv;
}

/** Sprache des Seitenaufrufs (Oberfläche) — auch innerhalb von inSprache. */
export function seitenSprache(): Sprache {
  return seite.s;
}

/**
 * Werte einsetzen. Endet ein Wert selbst mit Punkt (Firma „Huber e.U.“, bulgarisch „01.12.2026 г.“, ungarisch
 * „2026. 12. 01.“), entfällt der Satzpunkt direkt dahinter (22.12.2026, wie die App) — nur am Satzende (danach Leerraum,
 * Textende oder ein schließendes Zeichen), nie in Dateinamen („{{name}}.pdf“) und nie in gespeicherten Texten (tDe, $deutsch).
 */
const einsetzen = (s: string, werte?: Readonly<Record<string, unknown>>, satzpunkt = !gespeichert): string =>
  werte
    ? s.replace(/\{\{(\w+)\}\}(\.(?=\s|$|[“”"’»)<]))?/g, (m, name: string, punkt: string = '') => {
        if (!Object.prototype.hasOwnProperty.call(werte, name)) return m;
        const wert = String(werte[name]);
        return wert + (satzpunkt && wert.endsWith('.') ? '' : punkt);
      })
    : s;

const pluralRegeln = new Map<string, Intl.PluralRules>();

/**
 * Mehrzahl-Form einer Zahl in Sprache s nach Intl.PluralRules (CLDR, wie die App): Polnisch 2 → „few“, 5 → „many“,
 * Tschechisch 3 → „few“, Rumänisch 0/2–19 → „few“, Französisch 0 → „one“; null, wenn nicht bestimmbar.
 */
export function mehrzahlForm(s: string, zahl: number): Intl.LDMLPluralRule | null {
  if (!Number.isFinite(zahl)) return null;
  try {
    let r = pluralRegeln.get(s);
    if (!r) {
      r = new Intl.PluralRules(s);
      pluralRegeln.set(s, r);
    }
    return r.select(zahl);
  } catch {
    return null;
  }
}

/**
 * Text zum Schlüssel in der eingestellten Sprache (fehlt er dort: Deutsch; fehlt er ganz: der Schlüssel).
 * MEHRZAHL: werte['#'] = Zählwert (setzt der Umbau an den Mehrzahl-Zweig der Zähl-Ternäre, tools/i18n/lib.mjs
 * mehrzahlMarkieren). In einer anderen Sprache gilt dann „<schlüssel>#<form>“, wenn das Wörterbuch der Sprache diese Form
 * führt (Polnisch „…#few“/„…#many“), sonst der Schlüssel selbst. Deutsch: ohne Wirkung (eins/sonst steht schon im Code).
 */
export function t(key: string, werte?: Readonly<Record<string, unknown>>): string {
  const e = ersatz?.[key];
  if (e) return e();
  const us = usTabelle();
  if (FREMD !== null && werte && typeof werte['#'] === 'number') {
    const form = mehrzahlForm(aktiv, werte['#']);
    const eigen = form ? (us?.[`${key}#${form}`] ?? FREMD[`${key}#${form}`]) : undefined;
    if (eigen !== undefined) return einsetzen(eigen, werte);
  }
  const s = us?.[key] ?? (FREMD !== null ? FREMD[key] : undefined) ?? DE[key];
  return s === undefined ? key : einsetzen(s, werte);
}

/**
 * Ersatz-Texte je Schlüssel (17.12.2026): gesetzt von src/winterdex/zeitenNeutral.ts für Betriebe außerhalb DE/AT/CH
 * (keine erfundene Pflicht: neutrale Zeiten statt „Pflichtzeiten“), null = keiner (Standard). Gilt in jeder Sprache,
 * auch in inSprache/imBericht; tDe (gespeicherte Werte) bleibt unberührt. Bei einem Wechsel werden die Text-Konstanten der
 * Module neu gebildet (z. B. die Vorlage der Objektliste, importObjects.ts TEMPLATE_HEADER) — sonst behielten Module, die vor
 * dem Laden des Betriebs geladen wurden, den alten Wortlaut; gleicher Ersatz noch einmal (jedes Rendern) = nichts.
 */
let ersatz: Readonly<Record<string, () => string>> | null = null;
export function textErsatzSetzen(e: Readonly<Record<string, () => string>> | null): void {
  if (e === ersatz) return;
  ersatz = e;
  modulTexteNeu();
}

/** Text IMMER auf Deutsch — für Werte, die gespeichert werden (Notizen, Vermerke, Namen in der Datenbank). */
export function tDe(key: string, werte?: Readonly<Record<string, unknown>>): string {
  const s = DE[key];
  return s === undefined ? key : einsetzen(s, werte, false);
}

/** Englisch-Varianten mit eigenen Formaten (wie die App, i18n/format.ts EN_REGIONEN); andere Länder → britisches Englisch */
const EN_REGIONEN: ReadonlySet<string> = new Set(['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'ZA', 'IN', 'SG']);

/** Land des Betriebs während eines Nachweises (mitRegion) — Formate wie im Land des Betriebs, nicht wie im Browser */
let region: string | null = null;

/** Gebiet eines englischen Browsers („en-US“ → 'US'; andere Sprache oder ohne Gebiet → null) — einmal gelesen */
let browserGebiet: string | null | undefined;
function browserRegion(): string | null {
  if (browserGebiet === undefined) {
    const nav = typeof navigator !== 'undefined' && typeof navigator.language === 'string' ? navigator.language : '';
    const [l, r] = nav.split('-');
    browserGebiet = l?.toLowerCase() === 'en' && r && /^[A-Za-z]{2}$/.test(r) ? r.toUpperCase() : null;
  }
  return browserGebiet;
}

/**
 * Amerikanisches Englisch (17.12.2026, wie die App i18n/enUS.ts): „en“ ist britisch (colour, cancelled, litres, pavements,
 * Tag vor Monat). Ist die Region US — im Nachweis das Land des Betriebs (mitRegion), sonst ein englischer Browser „en-US“ —,
 * gelten zuerst die Abweichungen der Überlagerung. Sie kommt mit dem englischen Wörterbuch-Skript (vite.config.ts,
 * __dexwareEnUS; erzeugt aus der Wortliste der App, tools/i18n/enUS.mjs). Ohne Überlagerung: britisch.
 */
function usTabelle(): Readonly<Tabelle> | null {
  if (aktiv !== 'en' || FREMD === null) return null;
  const us = G.__dexwareEnUS;
  if (!us || typeof us !== 'object') return null;
  return (region ?? browserRegion()) === 'US' ? (us as Tabelle) : null;
}

/**
 * Sprache samt Variante, wo es eine eigene gibt (wie die App sprachTag): „en-US“, wenn die amerikanische Überlagerung gilt
 * (Region US — im Nachweis das Land des Betriebs, sonst ein Browser „en-US“), sonst die Sprache selbst. Für Daten-Tabellen
 * außerhalb des Wörterbuchs, z. B. den neutralen Rechtssatz (appRecht/lib/rechtLaender.ts NEUTRAL['en-US']).
 */
export function sprachTag(): string {
  return usTabelle() !== null ? 'en-US' : aktiv;
}
/**
 * Maße der USA (°F, in, mph, ft, mi — Update 2, wie die App i18n/format.ts einheiten() und die Kunden-Seite): genau dann,
 * wenn das amerikanische Englisch gilt (Region US — im Nachweis das Land des Betriebs, sonst ein Browser „en-US“). Text und
 * Zahl wechseln so immer gemeinsam: die Überlagerung trägt die Einheit (tools/i18n/enUS.mjs MASSE_US), src/lib/masse.ts
 * rechnet den Wert um. Deutsch und jede andere Sprache: metrisch, unverändert.
 */
export function usMasse(): boolean {
  return usTabelle() !== null;
}

/** Kennt Intl dieses Gebietsschema selbst (fr-CA ja; fr-AT nein — dann das übliche der Sprache)? */
function intlKennt(tag: string): boolean {
  try {
    return new Intl.DateTimeFormat(tag).resolvedOptions().locale === tag;
  } catch {
    return false;
  }
}

/**
 * `baue` mit den Formaten des Landes `land` (Nachweise für Kunden: wie die App, Datum/12-24 h nach dem Land des Betriebs).
 * Deutsch bleibt unverändert (gebiet gibt dort immer das übergebene zurück). Synchron wie inSprache.
 */
export function mitRegion<T>(land: string | null | undefined, baue: () => T): T extends PromiseLike<unknown> ? never : T {
  type R = T extends PromiseLike<unknown> ? never : T;
  const r = typeof land === 'string' && /^[A-Za-z]{2}$/.test(land) ? land.toUpperCase() : null;
  const alt = region;
  const usVorher = usTabelle() !== null;
  region = r;
  // Englisch: wechselt dabei britisch ↔ amerikanisch, folgen auch die Texte auf Modulebene (wie bei inSprache)
  const wechsel = (usTabelle() !== null) !== usVorher;
  if (wechsel) modulTexteNeu();
  try {
    return baue() as R;
  } finally {
    region = alt;
    if (wechsel) modulTexteNeu();
  }
}

/** Gebietsschema für toLocale…/Intl: auf Deutsch genau das bisherige („de-DE“, „de-AT“), sonst das der Sprache. */
export function gebiet(deutsch: string): string {
  if (aktiv === 'de') return deutsch;
  if (region) {
    if (aktiv === 'en') return EN_REGIONEN.has(region) ? `en-${region}` : 'en-GB';
    const tag = `${aktiv}-${region}`;
    return intlKennt(tag) ? tag : GEBIET[aktiv];
  }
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

/** Selbst gewählt geht vor: gemerkte Sprache aus einem Link vergessen und „?l=“ aus der Adresse nehmen (sonst gewänne es beim Neuladen) */
function linkSpracheVergessen(): void {
  try {
    sessionStorage.removeItem(LINK_SPEICHER);
  } catch {
    /* gesperrter Speicher: nichts gemerkt */
  }
  try {
    const u = new URL(location.href);
    if (!u.searchParams.has('l')) return;
    u.searchParams.delete('l');
    history.replaceState(history.state, '', u.pathname + u.search + u.hash);
  } catch {
    /* ohne Browser (Tests) */
  }
}

/** Sprache im Kopf gewählt: merken und Seite neu laden (Texte auf Modulebene folgen erst so). */
export function spracheWaehlen(s: Sprache): void {
  if (!istSprache(s)) return;
  speicher()?.setItem(SPRACH_SPEICHER, s);
  linkSpracheVergessen();
  if (s !== seite.s && typeof location !== 'undefined') location.reload();
}

/**
 * Sprache des App-Kontos (user_metadata.sprache, schreibt die WinterDex-App): gilt, solange im Dashboard nichts selbst
 * gewählt wurde. Lädt nur neu, wenn sich die gemerkte Sprache dadurch ändert (keine Schleife, auch offline ohne Wörterbuch).
 * Deutsch ohne Angabe: nichts.
 */
export function kontoSprache(meta: unknown): void {
  // Spanisch gibt es nur in der CraftDex-App: im Dashboard Englisch, nicht Deutsch
  const c = typeof meta === 'string' ? (meta === 'no' || meta === 'nn' ? 'nb' : /^es(-|$)/i.test(meta) ? 'en' : meta.toLowerCase()) : '';
  if (!istSprache(c)) return;
  const sp = speicher();
  if (!sp) return;
  const alt = sp.getItem(SPRACH_SPEICHER);
  if (alt && !alt.startsWith('konto:')) return; // selbst gewählt hat Vorrang
  if (alt === `konto:${c}`) return;
  if (!alt && c === seite.s) return; // nichts zu merken (z. B. Deutsch wie bisher)
  sp.setItem(SPRACH_SPEICHER, `konto:${c}`);
  if (linkGemerkt()) return; // Sprache aus einem Link gilt in diesem Tab weiter: neu laden änderte nichts
  if (c !== seite.s && typeof location !== 'undefined') location.reload();
}

/** Namen im umgebauten Code (tools/i18n/umbau.mjs): „t“ ist dort oft schon eine eigene Variable (touren.map((t) => …)). */
export const $t = t;
/** JSX-Text mit Platzhaltern (Text {x} Text) — gleich wie $t, eigener Name nur für den Rückbau-Beweis */
export const $tj = t;
export const $tDe = tDe;
export const $gebiet = gebiet;
export const $deutsch = deutsch;
export const $sprache = sprache;
export const $modulText = modulText;

/** Nur für Tests: Sprache und Wörterbuch setzen (im Browser entscheidet index.html). */
export function spracheFuerTest(s: Sprache, woerter: Readonly<Tabelle> | null): void {
  aktiv = s;
  FREMD = s === 'de' ? null : woerter;
  seite.s = aktiv;
  seite.w = FREMD;
  modulTexteNeu();
}

/** Nur für Tests: Gebiet des Browsers festlegen (z. B. 'US' = englischer Browser „en-US“; null = keins). */
export function browserRegionFuerTest(r: string | null): void {
  browserGebiet = r;
}

/** Alle deutschen Texte (Prüfskripte). */
export function deutscheTexte(): Readonly<Tabelle> {
  return DE;
}
