// Weihnachtsgeschenk 2026 im Browser (Alex 26.12.2026): iPhone-Nutzer arbeiten bis zu den iPhone-Apps in Safari und kamen nicht an ihren
// Code. Regeln wie in den Apps (Vorlage ObjektDex/mobile/src/lib/weihnachten.ts): jedes Konto hat EINEN Code, in jeder App einmal 1 Woche
// Pro. Server: Funktion „gutschein“ im Suite-Projekt, Aktionen „weihnachten“ (Stand, legt den Code beim ersten Mal an) und „einloesen“ mit
// „fuer“. Diese Datei: reine Regeln ohne Netz und ohne React (tests/weihnachten-browser.test.mjs). Verbindung: lib/weihnachtenApi.ts,
// Seite und Hinweis: components/Weihnachten.tsx, Zeitraum und Bereiche: lib/weihnachtenWeg.ts.
import { GESCHENK_BEREICHE } from './weihnachtenWeg.ts';

export interface WEinloesung {
  app: string;
  eingeloestAm: string;
  proBis: string;
}
export interface WStand {
  /** Zeitraum läuft (Code abholen und einlösen möglich) */
  aktiv: boolean;
  grund: 'noch_nicht' | 'vorbei' | null;
  start: string;
  ende: string;
  tage: number;
  /** Kürzel, in denen der Server das Geschenk annimmt */
  apps: string[];
  code: string | null;
  einloesungen: WEinloesung[];
}
export type WFehler =
  | 'code_unbekannt'
  | 'nicht_dein_code'
  | 'schon_eingeloest'
  | 'nicht_dabei'
  | 'noch_nicht'
  | 'abgelaufen'
  | 'anmeldung_ungueltig'
  | 'zu_viele_versuche'
  | 'offline'
  | 'server';
export type WErgebnis<T> = { ok: true; wert: T } | { ok: false; fehler: WFehler };

const BEKANNT: readonly WFehler[] = ['code_unbekannt', 'nicht_dein_code', 'schon_eingeloest', 'nicht_dabei', 'noch_nicht', 'abgelaufen', 'anmeldung_ungueltig', 'zu_viele_versuche'];
const CODE_RE = /^WD-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/;
const ISO = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);
const objekt = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Fehler aus Status + Körper (null = kein Netz). */
export function fehlerAus(http: number | null, body: unknown): WFehler {
  if (http === null) return 'offline';
  const f = objekt(body) ? body.fehler : null;
  if (typeof f === 'string' && (BEKANNT as readonly string[]).includes(f)) return f as WFehler;
  if (http === 401) return 'anmeldung_ungueltig';
  if (http === 429) return 'zu_viele_versuche';
  return 'server';
}

/** Antwort der Aktion „weihnachten“ prüfen — unbekannte Felder egal, Kaputtes → server. */
export function standAuswerten(http: number | null, body: unknown): WErgebnis<WStand> {
  if (http !== 200 || !objekt(body)) return { ok: false, fehler: fehlerAus(http, body) };
  const start = ISO(body.start);
  const ende = ISO(body.ende);
  if (typeof body.aktiv !== 'boolean' || !start || !ende) return { ok: false, fehler: 'server' };
  const einloesungen: WEinloesung[] = [];
  if (Array.isArray(body.einloesungen)) {
    for (const e of body.einloesungen) {
      if (!objekt(e) || typeof e.app !== 'string') continue;
      const proBis = ISO(e.pro_bis);
      const am = ISO(e.eingeloest_am);
      if (proBis && am) einloesungen.push({ app: e.app, eingeloestAm: am, proBis });
    }
  }
  return {
    ok: true,
    wert: {
      aktiv: body.aktiv,
      grund: body.grund === 'noch_nicht' || body.grund === 'vorbei' ? body.grund : null,
      start,
      ende,
      tage: typeof body.tage === 'number' && body.tage > 0 ? body.tage : 7,
      apps: Array.isArray(body.apps) ? body.apps.filter((a): a is string => typeof a === 'string') : [],
      code: typeof body.code === 'string' && CODE_RE.test(body.code) ? body.code : null,
      einloesungen,
    },
  };
}

/** Antwort von „einloesen“. */
export function einloesenAuswerten(http: number | null, body: unknown): WErgebnis<{ app: string; proBis: string }> {
  if (http === 200 && objekt(body) && body.ok === true) {
    const proBis = ISO(body.pro_bis);
    return proBis && typeof body.app === 'string' ? { ok: true, wert: { app: body.app, proBis } } : { ok: false, fehler: 'server' };
  }
  return { ok: false, fehler: fehlerAus(http, body) };
}

export const einloesungFuer = (s: WStand | null, app: string): WEinloesung | null => s?.einloesungen.find((e) => e.app === app) ?? null;
export const laeuftNoch = (e: WEinloesung | null, jetzt: number): boolean => !!e && Date.parse(e.proBis) > jetzt;

/** BaumDex hat ein eigenes Portal: dort steht das Feld für den Code (Abo-Seite) — hier nicht einlösen, sondern hinschicken. */
export const BAUMDEX_CODE_FELD = 'https://baumdex.dexware.app/subscribe#gutschein';

/**
 * Apps in der Auswahl: die eigene zuerst, danach (andereApps) die übrigen Bereiche mit Geschenk und BaumDex — nur, was der Server annimmt.
 * andereApps = false (andere Sprache als Deutsch oder Betrieb außerhalb von DE/AT/CH/LI, wie in der App): nur die eigene.
 */
export function sichtbareApps(s: WStand | null, eigene: string, andereApps: boolean): string[] {
  const erlaubt = new Set(s?.apps ?? []);
  const alle = [...GESCHENK_BEREICHE.slice(0, 3), 'baumdex', ...GESCHENK_BEREICHE.slice(3)];
  return [eigene, ...(andereApps ? alle.filter((a) => a !== eigene) : [])].filter((a) => erlaubt.has(a));
}

/** Gibt es noch etwas einzulösen? (die eigene App nur ohne eigenes Pro) */
export function nochEtwasOffen(s: WStand | null, eigene: string, andereApps: boolean, eigenesPro: boolean): boolean {
  if (!s?.aktiv || !s.code) return false;
  return sichtbareApps(s, eigene, andereApps).some((a) => !einloesungFuer(s, a) && !(a === eigene && eigenesPro));
}

/** Hinweis in der Übersicht: solange noch gar nichts eingelöst ist und es etwas einzulösen gibt. */
export const hinweisZeigen = (s: WStand | null, eigene: string, andereApps: boolean, eigenesPro: boolean): boolean =>
  !!s && !s.einloesungen.length && nochEtwasOffen(s, eigene, andereApps, eigenesPro);

/** Kalendertag in Wien wie in der App: „04.01.2027“, auf Englisch „4 Jan 2027“ (in den USA hieße 04.01. sonst 1. April). */
export function wDatum(iso: string | number | null | undefined, sprache: string): string {
  const ms = typeof iso === 'number' ? iso : Date.parse(iso ?? '');
  if (!Number.isFinite(ms)) return '';
  const teile = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Vienna', day: '2-digit', month: sprache === 'en' ? 'short' : '2-digit', year: 'numeric' }).formatToParts(new Date(ms));
  const t = (art: string) => teile.find((x) => x.type === art)?.value ?? '';
  return sprache === 'en' ? `${Number(t('day'))} ${t('month')} ${t('year')}` : `${t('day')}.${t('month')}.${t('year')}`;
}

/** Ende einer jetzt eingelösten Woche (Wiener Kalendertag heute + tage), nur für die Rückfrage vor dem Einlösen. */
export function wocheBis(jetzt: number, tage: number): number {
  const [d, m, j] = wDatum(jetzt, 'de').split('.').map(Number);
  return Date.UTC(j, m - 1, d + tage, 12);
}

/** Kurz-Nutzen der anderen Apps (nur auf Deutsch gezeigt), Wortlaut wie in den Apps. */
export const NUTZEN: Readonly<Record<string, string>> = {
  winterdex: 'Räum- & Streueinsätze dokumentieren',
  objektdex: 'Hausbetreuung, Grünpflege & Reinigung',
  spieldex: 'Spielplatzkontrolle dokumentieren',
  baumdex: 'Baumkataster & Baumkontrolle',
  pruefdex: 'DGUV-V3-Prüfung mit QR & Protokoll',
  leiterdex: 'Leiterprüfung dokumentieren',
  feuerdex: 'Feuerlöscher-Prüfung dokumentieren',
  toredex: 'Tor- & Türprüfung dokumentieren',
  gurtdex: 'PSA gegen Absturz prüfen & dokumentieren',
  geruestdex: 'Gerüstprüfung dokumentieren',
  regaldex: 'Regalinspektion dokumentieren',
  hebedex: 'Anschlag-, Hebe- & Zurrmittel prüfen',
  schutzdex: 'Unterweisungen & Gefährdungsbeurteilung',
  kfzdex: 'Fuhrpark, UVV-Prüfung & Fristen',
  tourdex: 'Automatisches Fahrtenbuch',
  craftdex: 'Projekte, Material & Stunden festhalten',
};
