// Öffentliche Nachweis-Seite des Kunden-Links (dashboard.dexware.app/nachweis#<Schlüssel>) — Daten und reine Rechnungen.
// Ohne Konto: Abruf NUR über die Edge Function „kunden-link“ des WinterDex-Projekts (WinterDex
// supabase/functions/kunden-link/index.ts → kunden_link_ansicht). Der Schlüssel steht hinter „#“ und geht nur im Rumpf der
// POST-Anfrage an den Server — nie in eine Adresse, ein Protokoll oder einen Referrer.
// Getestet in tests/kunden-link.test.mjs.

import { rechtDeutsch, rechtsUrl } from '../lib/rechtsUrl';
import { ACTION_LABELS, type OperationAction, type WeatherSnapshot } from '../winterdex/types';

export type GpsStand = 'vor_ort' | 'gps' | 'ohne';

export interface NachweisEinsatz {
  id: string;
  beginn: string;
  ende?: string;
  massnahme: OperationAction;
  streumittel?: string;
  menge?: string;
  wetter?: WeatherSnapshot;
  gps: GpsStand;
  nachgetragen?: boolean;
  eingang?: string;
  pruefcode?: string;
  storniert: boolean;
  mitarbeiter?: string;
  /** signierte Links (15 Minuten gültig) */
  fotos: string[];
  fotos_gesamt: number;
}

export interface NachweisDaten {
  status: 'ok';
  /** sprache (ISO 639-1) und zone (IANA): Berichtssprache/Zeitzone des Betriebs — fehlen bei älteren Servern (dann aus dem Land, kundenSprache.ts) */
  betrieb: { name: string; adresse?: string; land?: string; sprache?: string; zone?: string; logo?: string; farbe?: string };
  objekt: { name: string; adresse?: string; flaechen?: string };
  zeitraum: { von: string; bis: string };
  link: { gueltig_bis?: string; namen?: string };
  einsaetze: NachweisEinsatz[];
  gekuerzt: boolean;
  fotos_gekuerzt: boolean;
  stand: string;
  fotos_gueltig_s?: number;
}

export type NachweisAntwort =
  | NachweisDaten
  | { status: 'ruht'; betrieb: { name: string; sprache?: string; land?: string }; objekt: { name: string } }
  | { status: 'ungueltig' }
  | { status: 'gedrosselt'; warten_s: number }
  | { status: 'fehler' }
  | { status: 'kein_link' };

const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

/** Schlüssel aus dem Adress-Anhang („#Ab3…“, auch „#k=Ab3…“). null = fehlt/kaputt. */
export function tokenAusHash(hash: string): string | null {
  let roh: string;
  try {
    roh = decodeURIComponent((hash ?? '').replace(/^#/, '').trim()).replace(/^k=/, '');
  } catch {
    return null; // kaputtes „%“ (abgeschnittener Link) → „Link unvollständig“ statt Fehlerseite
  }
  return TOKEN_RE.test(roh) ? roh : null;
}

/** Adresse der Edge Function aus der Supabase-Adresse des WinterDex-Projekts. */
export function abrufAdresse(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/kunden-link`;
}

const STATI = new Set(['ok', 'ruht', 'ungueltig', 'gedrosselt']);

/** Antwort der Edge Function lesen — alles Unbekannte ist „fehler“ (nie eine halbe Seite). */
export function antwortLesen(httpStatus: number, body: unknown): NachweisAntwort {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const s = typeof b.status === 'string' && STATI.has(b.status) ? b.status : null;
  if (s === 'ungueltig' || (!s && httpStatus === 404)) return { status: 'ungueltig' };
  if (s === 'gedrosselt' || (!s && httpStatus === 429)) {
    const w = Number(b.warten_s);
    return { status: 'gedrosselt', warten_s: Number.isFinite(w) && w > 0 ? Math.min(3600, Math.ceil(w)) : 60 };
  }
  if (s === 'ruht') {
    const name = (x: unknown) => (x && typeof x === 'object' && typeof (x as { name?: unknown }).name === 'string' ? (x as { name: string }).name : '');
    // Sprache/Land nur, wenn der Server sie mitschickt (für die Sprache der Seite) — sonst genau wie bisher nur Namen
    const kurz = (x: unknown, k: string) => (x && typeof x === 'object' && typeof (x as Record<string, unknown>)[k] === 'string' ? ((x as Record<string, unknown>)[k] as string).slice(0, 35) : undefined);
    const sprache = kurz(b.betrieb, 'sprache');
    const land = kurz(b.betrieb, 'land');
    return { status: 'ruht', betrieb: { name: name(b.betrieb), ...(sprache ? { sprache } : {}), ...(land ? { land } : {}) }, objekt: { name: name(b.objekt) } };
  }
  if (s === 'ok' && Array.isArray(b.einsaetze) && b.objekt && b.betrieb && b.zeitraum) {
    const einsaetze = (b.einsaetze as unknown[])
      .filter((e): e is Record<string, unknown> => !!e && typeof e === 'object')
      .map((e) => ({
        ...(e as unknown as NachweisEinsatz),
        storniert: e.storniert === true,
        gps: (e.gps === 'vor_ort' || e.gps === 'gps' ? e.gps : 'ohne') as GpsStand,
        fotos: Array.isArray(e.fotos) ? (e.fotos as unknown[]).filter((u): u is string => typeof u === 'string') : [],
        fotos_gesamt: typeof e.fotos_gesamt === 'number' ? e.fotos_gesamt : 0,
      }))
      .filter((e) => typeof e.beginn === 'string' && e.massnahme in ACTION_LABELS);
    return { ...(b as unknown as NachweisDaten), status: 'ok', einsaetze };
  }
  return { status: 'fehler' };
}

/** Nachweise laden (POST, ohne Konto). fetchFn für Tests. */
export async function ladeNachweis(
  opts: { supabaseUrl: string; anonKey: string; token: string; von?: string | null; bis?: string | null },
  fetchFn: typeof fetch = fetch,
): Promise<NachweisAntwort> {
  try {
    const r = await fetchFn(abrufAdresse(opts.supabaseUrl), {
      method: 'POST',
      // anon-Schlüssel nur, damit die Anfrage auch mit eingeschaltetem „Verify JWT“ durchgeht — Zugang ist der Schlüssel
      headers: { 'Content-Type': 'application/json', apikey: opts.anonKey, Authorization: `Bearer ${opts.anonKey}` },
      body: JSON.stringify({ token: opts.token, von: opts.von ?? null, bis: opts.bis ?? null }),
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      credentials: 'omit',
      // hängendes Netz: nach 20 s „Fehler, erneut versuchen“ statt endlos „Nachweise werden geladen …“
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(20_000) : undefined,
    });
    const body = await r.json().catch(() => null);
    return antwortLesen(r.status, body);
  } catch {
    return { status: 'fehler' };
  }
}

// ---------------------------------------------------------------------------------------------------- Zeitraum
const zwei = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${zwei(m)}-${zwei(d)}`;
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

export interface ZeitraumWahl {
  id: 'saison' | 'monat' | 'vormonat' | 'eigen';
  label: string;
  von: string | null;
  bis: string | null;
}

/** Auswahl für die Leiste. heute = JJJJ-MM-TT (Ortszeit). Saison = ab 1. Oktober (Jan–Sep: Saison des Vorjahres). */
export function zeitraumWahl(heute: string): ZeitraumWahl[] {
  const [y, m] = heute.split('-').map(Number);
  const sy = m >= 10 ? y : y - 1;
  const vm = m === 1 ? 12 : m - 1;
  const vy = m === 1 ? y - 1 : y;
  const letzter = (yy: number, mm: number) => new Date(yy, mm, 0).getDate();
  return [
    { id: 'saison', label: `Saison ${sy}/${String((sy + 1) % 100).padStart(2, '0')}`, von: iso(sy, 10, 1), bis: heute },
    { id: 'monat', label: `${MONATE[m - 1]} ${y}`, von: iso(y, m, 1), bis: heute },
    { id: 'vormonat', label: `${MONATE[vm - 1]} ${vy}`, von: iso(vy, vm, 1), bis: iso(vy, vm, letzter(vy, vm)) },
    { id: 'eigen', label: 'Eigener Zeitraum', von: null, bis: null },
  ];
}

/** JJJJ-MM-TT → „01.10.2026“ */
export function tagText(t: string): string {
  const x = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return x ? `${x[3]}.${x[2]}.${x[1]}` : t;
}

/** Kalendertag (JJJJ-MM-TT) eines Zeitpunkts in einer Zeitzone. */
export function tagIn(isoZeit: string, timeZone: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(isoZeit))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}`;
}

/** „Mittwoch, 02.12.2026“ */
export function tagUeberschrift(tag: string): string {
  const [y, m, d] = tag.split('-').map(Number);
  const wt = new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d, 12)));
  return `${wt}, ${tagText(tag)}`;
}

/** Einsätze je Kalendertag (Ortszeit des Betriebs), neueste Tage zuerst, innerhalb des Tages chronologisch. */
export function nachTagen(einsaetze: NachweisEinsatz[], timeZone: string): { tag: string; einsaetze: NachweisEinsatz[] }[] {
  const m = new Map<string, NachweisEinsatz[]>();
  for (const e of einsaetze) {
    const t = tagIn(e.beginn, timeZone);
    if (!m.has(t)) m.set(t, []);
    m.get(t)!.push(e);
  }
  return [...m.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0))
    .map(([tag, liste]) => ({ tag, einsaetze: [...liste].sort((a, b) => Date.parse(a.beginn) - Date.parse(b.beginn)) }));
}

// ---------------------------------------------------------------------------------------------------- Texte
export function massnahmeText(a: OperationAction): string {
  return ACTION_LABELS[a] ?? a;
}

export const GPS_TEXT: Record<GpsStand, string> = {
  vor_ort: 'Vor Ort per GPS bestätigt',
  gps: 'GPS-Stempel vorhanden, am Objekt nicht bestätigt',
  ohne: 'Ohne GPS-Stempel',
};

export interface Kennzahlen {
  einsaetze: number;
  tage: number;
  vorOrt: number;
  mitFoto: number;
  storniert: number;
  letzter: string | null;
}

export function kennzahlen(einsaetze: NachweisEinsatz[], timeZone: string): Kennzahlen {
  const gueltig = einsaetze.filter((e) => !e.storniert);
  return {
    einsaetze: gueltig.length,
    tage: new Set(gueltig.map((e) => tagIn(e.beginn, timeZone))).size,
    vorOrt: gueltig.filter((e) => e.gps === 'vor_ort').length,
    mitFoto: gueltig.filter((e) => e.fotos_gesamt > 0).length,
    storniert: einsaetze.length - gueltig.length,
    letzter: gueltig.reduce<string | null>((x, e) => (!x || Date.parse(e.beginn) > Date.parse(x) ? e.beginn : x), null),
  };
}

/** Herkunft der Seite für den Werbe-Link „Nachweis erstellt mit WinterDex“ (Auswertung wie die übrigen UTM-Links). */
export const WINTERDEX_LINK = 'https://winterdex.dexware.app/?utm_source=kunden-link&utm_medium=nachweis&utm_campaign=auftraggeber';
/** Sprachseiten der WinterDex-Website (/<code>/, ohne Pakete und Preise) — dieselben 13 Sprachen wie die Kunden-Seite */
const WEB_SPRACHEN: ReadonlySet<string> = new Set(['en', 'fr', 'it', 'nl', 'fi', 'sv', 'nb', 'da', 'pl', 'hu', 'cs', 'ro', 'bg']);
/** Derselbe Link in der Sprache der Seite (17.12.2026): Deutsch = WINTERDEX_LINK wie bisher; sonst die Sprachseite der
 *  Website — die deutsche Startseite zeigt das Ganzjahres-Paket, das es nur für Betriebe in DE/AT/CH/LI gibt. */
export const winterdexLink = (sprache?: string | null): string => {
  if (rechtDeutsch(sprache)) return WINTERDEX_LINK;
  const s = String(sprache).trim().toLowerCase().slice(0, 2);
  return WINTERDEX_LINK.replace('.app/?', `.app/${WEB_SPRACHEN.has(s) ? s : 'en'}/?`);
};

/** Zweite, kleinere Zeile für Auftraggeber mit eigenen Prüfpflichten: Übersicht aller Dexware-Apps (gleiche Herkunft). */
export const DEXWARE_LINK = 'https://dexware.app/?utm_source=kunden-link&utm_medium=nachweis&utm_campaign=auftraggeber';

/** Datenschutz (Abschnitt „k) Kunden-Link“) und Impressum der WinterDex-Seite — Pflichtangaben für Aufrufende ohne Konto. */
export const DATENSCHUTZ_LINK = 'https://winterdex.dexware.app/datenschutz.html#kunden-link';
export const IMPRESSUM_LINK = 'https://winterdex.dexware.app/impressum.html';
/** Dieselben Seiten in der Sprache der Seite (lib/rechtsUrl.ts, gleiche Regel wie App und Mail): Deutsch = die Links oben,
 *  sonst die Fassung der Sprache (12 Sprachen) bzw. die englische, mit demselben Anker. */
export const datenschutzLink = (sprache?: string | null): string => rechtsUrl('datenschutz', sprache, 'kunden-link');
export const impressumLink = (sprache?: string | null): string => rechtsUrl('impressum', sprache);
/** Abschnitt „m) Nachweis per Mail“ (Abmelde-Seite) in der Sprache der Seite — Deutsch = DATENSCHUTZ_LINK mit Anker
 *  #auftraggeber-bericht wie bisher (AbmeldenSeite DATENSCHUTZ_BERICHT_LINK). */
export const datenschutzBerichtLink = (sprache?: string | null): string => rechtsUrl('datenschutz', sprache, 'auftraggeber-bericht');
