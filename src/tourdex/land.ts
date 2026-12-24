// Land im TourDex-Bereich (Dashboard in 14 Sprachen, 24.12.2026) — dieselbe Liste und dieselbe Vorbelegung wie die App
// (mobile src/constants/countries.ts). Das Land steuert zwei Dinge:
//   - Strecken und Zählerstände in Meilen (Großbritannien) oder Kilometern. Gespeichert wird immer in Kilometern.
//   - den Schlusssatz im Fahrtenbuch-PDF: In „neutralen“ Ländern sagen wir nichts zu Steuer oder Fahrtenbuch-Vorschriften.
// Beträge und km-Sätze rechnet nur die App.
//
// Die App speichert ihr Land auf dem Handy, das Dashboard kennt es nicht. Darum die eigene Wahl auf der Seite „Fahrtenbuch“
// (localStorage, je Browser), sonst eine Vorbelegung: Region der Browsersprache (wie die App mit der Region des Handys: Auf Reisen
// ändert sich die Zeitzone, nicht das Land des Betriebs) → Zeitzone des Computers → Land zur Sprache → Deutschland. Englisch zählt
// erst nach der Zeitzone: en-GB oder en-US steht auf vielen Computern außerhalb dieser Länder.
// Deutsche Oberfläche in DE/AT/CH/LI: kein Feld, alles wie bisher.
// Getestet in tests/tourdex-land.test.mjs.
import { $gebiet, $sprache } from '../i18n/index.ts';

/** Länder der App. neutral: kein hinterlegter Satz, keine Aussage zu Steuer oder Vorschriften. */
export const LAENDER = {
  DE: { neutral: false, einheit: 'km' },
  AT: { neutral: false, einheit: 'km' },
  CH: { neutral: false, einheit: 'km' },
  GB: { neutral: false, einheit: 'mi' },
  NL: { neutral: false, einheit: 'km' },
  BE: { neutral: true, einheit: 'km' },
  BG: { neutral: true, einheit: 'km' },
  CZ: { neutral: true, einheit: 'km' },
  DK: { neutral: true, einheit: 'km' },
  FR: { neutral: true, einheit: 'km' },
  IE: { neutral: true, einheit: 'km' },
  IT: { neutral: true, einheit: 'km' },
  LI: { neutral: true, einheit: 'km' },
  LU: { neutral: true, einheit: 'km' },
  HU: { neutral: true, einheit: 'km' },
  NO: { neutral: true, einheit: 'km' },
  PL: { neutral: true, einheit: 'km' },
  RO: { neutral: true, einheit: 'km' },
  FI: { neutral: true, einheit: 'km' },
  SE: { neutral: true, einheit: 'km' },
} as const satisfies Record<string, { neutral: boolean; einheit: 'km' | 'mi' }>;
export type Land = keyof typeof LAENDER;

const ZONE_LAND: Readonly<Record<string, Land>> = {
  'Europe/Berlin': 'DE',
  'Europe/Busingen': 'DE',
  'Europe/Vienna': 'AT',
  'Europe/Zurich': 'CH',
  'Europe/Vaduz': 'LI',
  'Europe/London': 'GB',
  'Europe/Belfast': 'GB',
  'Europe/Amsterdam': 'NL',
  'Europe/Brussels': 'BE',
  'Europe/Sofia': 'BG',
  'Europe/Prague': 'CZ',
  'Europe/Copenhagen': 'DK',
  'Europe/Paris': 'FR',
  'Europe/Dublin': 'IE',
  'Europe/Rome': 'IT',
  'Europe/Luxembourg': 'LU',
  'Europe/Budapest': 'HU',
  'Europe/Oslo': 'NO',
  'Europe/Warsaw': 'PL',
  'Europe/Bucharest': 'RO',
  'Europe/Helsinki': 'FI',
  'Europe/Stockholm': 'SE',
};
const SPRACHE_LAND: Readonly<Record<string, Land>> = { it: 'IT', pl: 'PL', cs: 'CZ', hu: 'HU', ro: 'RO', bg: 'BG', fi: 'FI', sv: 'SE', nb: 'NO', da: 'DK' };
const DACH: readonly Land[] = ['DE', 'AT', 'CH', 'LI'];

export const istLand = (x: unknown): x is Land => typeof x === 'string' && Object.prototype.hasOwnProperty.call(LAENDER, x);

/** Vorbelegung ohne eigene Wahl */
export function vorbelegtesLand(u: { zone: string; browser: readonly string[]; sprache: string }): Land {
  const region = (englisch: boolean): Land | null => {
    for (const b of u.browser) {
      const r = /-([A-Za-z]{2})$/.exec(b)?.[1]?.toUpperCase();
      if (/^en\b/i.test(b) === englisch && istLand(r)) return r;
    }
    return null;
  };
  const zone = Object.prototype.hasOwnProperty.call(ZONE_LAND, u.zone) ? ZONE_LAND[u.zone] : null;
  return region(false) ?? zone ?? region(true) ?? SPRACHE_LAND[u.sprache] ?? 'DE';
}

export const LAND_SPEICHER = 'dexware.tourdex.land';

function umgebung(): { zone: string; browser: readonly string[]; sprache: string } {
  let zone = '';
  try {
    zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    /* ohne Zeitzone: weiter mit der Browsersprache */
  }
  const nav = typeof navigator === 'undefined' ? null : navigator;
  return { zone, browser: nav?.languages?.length ? nav.languages : [nav?.language ?? ''], sprache: $sprache() };
}

/** eigene Wahl (null = keine); undefined = noch nicht gelesen */
let wahl: Land | null | undefined;
let vorgabe: { sprache: string; land: Land } | undefined;

function eigeneWahl(): Land | null {
  if (wahl === undefined) {
    try {
      const g = localStorage.getItem(LAND_SPEICHER);
      wahl = istLand(g) ? g : null;
    } catch {
      wahl = null;
    }
  }
  return wahl;
}

/** Das eingestellte Land: eigene Wahl, sonst die Vorbelegung */
export function land(): Land {
  const w = eigeneWahl();
  if (w) return w;
  const s = $sprache();
  if (vorgabe?.sprache !== s) vorgabe = { sprache: s, land: vorbelegtesLand(umgebung()) };
  return vorgabe.land;
}

export function landWaehlen(l: Land): void {
  wahl = l;
  try {
    localStorage.setItem(LAND_SPEICHER, l);
  } catch {
    /* privates Fenster: gilt bis zum Neuladen */
  }
}

/** Nur für Tests: Wahl und Vorbelegung festlegen (null = keine eigene Wahl, undefined = neu ermitteln) */
export function landFuerTest(l: Land | null | undefined, vorbelegt?: Land): void {
  wahl = l;
  vorgabe = vorbelegt ? { sprache: $sprache(), land: vorbelegt } : undefined;
}

/** Feld „Land“ zeigen? Nicht in deutscher Oberfläche in DE/AT/CH/LI (dort bleibt alles wie bisher), außer es wurde schon gewählt. */
export function landWaehlbar(): boolean {
  return $sprache() !== 'de' || eigeneWahl() !== null || !DACH.includes(land());
}

/** Auswahlliste, nach dem Namen in der eingestellten Sprache sortiert */
export function landOptionen(): { value: Land; label: string }[] {
  const gebiet = $gebiet('de-DE');
  let namen: Intl.DisplayNames | null = null;
  try {
    namen = new Intl.DisplayNames([gebiet], { type: 'region' });
  } catch {
    /* sehr alter Browser: Länderkürzel */
  }
  return (Object.keys(LAENDER) as Land[])
    .map((value) => ({ value, label: namen?.of(value) ?? value }))
    .sort((a, b) => a.label.localeCompare(b.label, gebiet));
}

/** Schlusssatz ohne Aussage zum Finanzamt? */
export const landNeutral = (): boolean => LAENDER[land()].neutral;

// ------------------------------------------------------------------------------------------------ Strecken

export const KM_JE_MEILE = 1.60934;
export const inMeilen = (): boolean => LAENDER[land()].einheit === 'mi';

/** Einheit, wie man sie in der Sprache schreibt (Bulgarisch kyrillisch, wie die App) */
export function einheit(): string {
  if ($sprache() === 'bg') return inMeilen() ? 'мили' : 'км';
  return inMeilen() ? 'mi' : 'km';
}

/** gespeicherte Kilometer → Wert zum Anzeigen (leer bleibt leer) */
export const strecke = <T extends number | null | undefined>(km: T): T => (typeof km === 'number' && inMeilen() ? ((km / KM_JE_MEILE) as T) : km);

/** gespeicherte Kilometer → Vorbelegung eines Zahlenfelds: km unverändert, Meilen gerundet (wie die App) */
export function streckeFeld(km: number | null | undefined, stellen: 0 | 1): string {
  if (km == null) return '';
  return inMeilen() ? String(Number((km / KM_JE_MEILE).toFixed(stellen))) : String(km);
}

/** Eingabe → Kilometer zum Speichern. Steht im Feld noch der vorbelegte Wert, bleibt der gespeicherte genau erhalten. */
export function streckeAusFeld(eingabe: number, bisher: number | null | undefined, stellen: 0 | 1): number {
  if (bisher != null && streckeFeld(bisher, stellen) !== '' && Number(streckeFeld(bisher, stellen)) === eingabe) return bisher;
  return inMeilen() ? Number((eingabe * KM_JE_MEILE).toFixed(3)) : eingabe;
}
