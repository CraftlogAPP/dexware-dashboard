// Land im TourDex-Bereich (Dashboard in 14 Sprachen, 24.12.2026) — dieselbe Liste und dieselbe Vorbelegung wie die App
// (mobile src/constants/countries.ts). Das Land steuert zwei Dinge:
//   - Strecken und Zählerstände in Meilen (Großbritannien) oder Kilometern. Gespeichert wird immer in Kilometern.
//   - den Schlusssatz im Fahrtenbuch-PDF: In „neutralen“ Ländern sagen wir nichts zu Steuer oder Fahrtenbuch-Vorschriften.
// Beträge und km-Sätze rechnet nur die App.
//
// Die App speichert ihr Land auf dem Handy, das Dashboard kennt es nicht. Darum die eigene Wahl auf der Seite „Fahrtenbuch“
// (localStorage, je Browser), sonst eine Vorbelegung: Zeitzone des Computers → Region der Browsersprache → Land zur Sprache →
// Deutschland. Die Zeitzone zählt zuerst, weil nl-NL, fr-FR und de-DE auch auf vielen Computern in Belgien, der Schweiz oder
// Österreich stehen. Ausnahme deutsche Oberfläche: Steht die Zeitzone außerhalb von DE/AT/CH/LI und nennt der Browser eines dieser
// vier Länder, gilt dieses. So bleiben Kilometer und Bericht eines deutschen Betriebs auf Reisen wie bisher.
// Deutsche Oberfläche, Zeitzone und Land in DE/AT/CH/LI: kein Feld „Land“, alles wie bisher.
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

const landDerZone = (zone: string): Land | null => (Object.prototype.hasOwnProperty.call(ZONE_LAND, zone) ? ZONE_LAND[zone] : null);

/** Vorbelegung ohne eigene Wahl */
export function vorbelegtesLand(u: { zone: string; browser: readonly string[]; sprache: string }): Land {
  const regionen = u.browser.map((b) => ({ englisch: /^en\b/i.test(b), land: /-([A-Za-z]{2})$/.exec(b)?.[1]?.toUpperCase() }));
  const zone = landDerZone(u.zone);
  if (u.sprache === 'de' && zone && !DACH.includes(zone)) {
    const heimat = regionen.find((r) => !r.englisch && istLand(r.land))?.land;
    if (istLand(heimat) && DACH.includes(heimat)) return heimat;
  }
  const region = regionen.find((r) => istLand(r.land))?.land;
  return zone ?? (istLand(region) ? region : null) ?? SPRACHE_LAND[u.sprache] ?? 'DE';
}

/** Feld „Land“ in deutscher Oberfläche ohne eigene Wahl: sobald Zeitzone oder erkanntes Land außerhalb von DE/AT/CH/LI liegt (z. B. Südtirol) */
export function feldNoetig(zone: string, erkannt: Land): boolean {
  return !DACH.includes(erkannt) || !DACH.includes(landDerZone(zone) ?? erkannt);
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
let vorgabe: { sprache: string; zone: string; land: Land } | undefined;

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

/** Vorbelegung samt Zeitzone, je Sprache einmal ermittelt */
function erkannt(): { zone: string; land: Land } {
  const s = $sprache();
  if (vorgabe?.sprache !== s) {
    const u = umgebung();
    vorgabe = { sprache: s, zone: u.zone, land: vorbelegtesLand(u) };
  }
  return vorgabe;
}

/** Das eingestellte Land: eigene Wahl, sonst die Vorbelegung */
export const land = (): Land => eigeneWahl() ?? erkannt().land;

export function landWaehlen(l: Land): void {
  wahl = l;
  try {
    localStorage.setItem(LAND_SPEICHER, l);
  } catch {
    /* privates Fenster: gilt bis zum Neuladen */
  }
}

/** Nur für Tests: Wahl und Vorbelegung festlegen (null = keine eigene Wahl, undefined = neu ermitteln) */
export function landFuerTest(l: Land | null | undefined, vorbelegt?: Land, zone = ''): void {
  wahl = l;
  vorgabe = vorbelegt ? { sprache: $sprache(), zone, land: vorbelegt } : undefined;
}

/** Feld „Land“ zeigen? Nicht in deutscher Oberfläche in DE/AT/CH/LI (dort bleibt alles wie bisher), außer es wurde schon gewählt. */
export function landWaehlbar(): boolean {
  return $sprache() !== 'de' || eigeneWahl() !== null || feldNoetig(erkannt().zone, erkannt().land);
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
