// Betrieb außerhalb von DE/AT/CH (ObjektDex-Dashboard in 14 Sprachen, 21.12.2026) — dieselben Regeln wie die App:
//  - Zeitzone für Tagesgrenzen und Uhrzeiten (mobile/src/i18n/format.ts betriebZone): DE/AT/CH/LI oder Land unbekannt →
//    wie bisher Europe/Berlin; sonst die am Betrieb gespeicherte Zone (org.zeitzone), sonst die des Landes (Liste wie
//    mobile/src/lib/laender.ts und Server od_land_zone).
//  - Rechnungen und Hinweise auf andere Dexware-Apps/Pakete (mobile/src/lib/dach.ts): nur in deutscher Oberfläche —
//    Rechnungen für Betriebe in DE/AT/CH, Übernahme aus WinterDex/Ganzjahres-Nachweis/Dankeschön-Code in DE/AT/CH/LI.
//    Diese Seiten sind bewusst nicht übersetzt (tools/i18n/umbau-od.json „ausgenommen“).
//  - Berichtssprache (mobile/src/i18n/bericht.ts): Was an den Auftraggeber geht (PDF-Nachweis, Text zum Auftraggeber-Link),
//    folgt dem BETRIEB: gespeicherte Wahl (org.berichtssprache), sonst die Sprache der Oberfläche, wenn sie im Land des
//    Betriebs gilt, sonst die erste Landessprache; Land unbekannt → Sprache der Oberfläche.
// Für Betriebe in DE/AT/CH/LI mit deutscher Oberfläche ändert sich nichts.
import { inSprache, mitRegion, sprache, spracheLaden, SPRACHEN, type Sprache } from '../i18n/index.ts';

/** Wie bisher überall fest (Heute, Turnus, Listen, Excel, Server od_today) */
export const DACH_ZONE = 'Europe/Berlin';
const DACH = new Set(['DE', 'AT', 'CH', 'LI']);
/** Rechnungen: nur Länder mit Steuersatz am Server (wie die App) */
const RECHNUNG_LAENDER = new Set(['DE', 'AT', 'CH']);

/** Haupt-Zeitzone je Land — gleich mit mobile/src/lib/laender.ts (ohne DE/AT/CH/LI: die bleiben bei DACH_ZONE) */
const LAND_ZONE: Readonly<Record<string, string>> = {
  BE: 'Europe/Brussels',
  BG: 'Europe/Sofia',
  CZ: 'Europe/Prague',
  DK: 'Europe/Copenhagen',
  FI: 'Europe/Helsinki',
  FR: 'Europe/Paris',
  GB: 'Europe/London',
  HU: 'Europe/Budapest',
  IE: 'Europe/Dublin',
  IT: 'Europe/Rome',
  LU: 'Europe/Luxembourg',
  NL: 'Europe/Amsterdam',
  NO: 'Europe/Oslo',
  PL: 'Europe/Warsaw',
  RO: 'Europe/Bucharest',
  SE: 'Europe/Stockholm',
};

/** Sprachen je Land (erste = Standard) — gleich mit mobile/src/i18n/bericht.ts LAND_SPRACHEN */
const LAND_SPRACHEN: Readonly<Record<string, readonly string[]>> = {
  DE: ['de'], AT: ['de'], CH: ['de', 'fr', 'it'], LI: ['de'], LU: ['fr', 'de'], BE: ['nl', 'fr', 'de'],
  NL: ['nl'], FR: ['fr'], MC: ['fr'], IT: ['it'], SM: ['it'], PL: ['pl'], CZ: ['cs'], HU: ['hu'], RO: ['ro'], BG: ['bg'],
  FI: ['fi', 'sv'], SE: ['sv'], NO: ['nb'], DK: ['da'],
  GB: ['en'], IE: ['en'], US: ['en'], CA: ['en', 'fr'], AU: ['en'], NZ: ['en'],
};

const kann = (s: string): s is Sprache => (SPRACHEN as readonly string[]).includes(s);

function zoneGueltig(z: unknown): z is string {
  if (typeof z !== 'string' || !/^[A-Za-z_]+\/[A-Za-z0-9_+\-/]+$/.test(z)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

/** Angaben des Betriebs (org-Zeile), soweit hier nötig */
export type BetriebAngaben = { land?: unknown; zeitzone?: unknown; berichtssprache?: unknown };

const stand: { land: string | null; zone: string; berichtssprache: Sprache | null } = { land: null, zone: DACH_ZONE, berichtssprache: null };

/** Zone eines Betriebs (ohne ihn zu setzen): DACH/unbekannt → Europe/Berlin */
export function zoneVon(org: BetriebAngaben | null | undefined): string {
  const l = typeof org?.land === 'string' && /^[A-Za-z]{2}$/.test(org.land) ? org.land.toUpperCase() : null;
  if (!l || DACH.has(l)) return DACH_ZONE;
  if (zoneGueltig(org?.zeitzone)) return org.zeitzone;
  return LAND_ZONE[l] ?? DACH_ZONE;
}

/** Betrieb des Bereichs festlegen (ObjektdexArea, sobald der Betrieb geladen ist); null = wie bisher (DACH). */
export function betriebSetzen(org: BetriebAngaben | null | undefined): void {
  stand.land = typeof org?.land === 'string' && /^[A-Za-z]{2}$/.test(org.land) ? org.land.toUpperCase() : null;
  stand.zone = zoneVon(org);
  const roh = typeof org?.berichtssprache === 'string' ? org.berichtssprache.trim().toLowerCase() : '';
  const w = roh === 'no' || roh === 'nn' ? 'nb' : roh;
  stand.berichtssprache = kann(w) ? w : null;
}

/** Land des Betriebs (ISO, groß) oder null (unbekannt) */
export function betriebsLand(): string | null {
  return stand.land;
}

/** Zeitzone für Tagesgrenzen und Uhrzeiten dieses Betriebs */
export function betriebZone(): string {
  return stand.zone;
}

/** Betrieb in DE/AT/CH/LI (oder Land noch unbekannt)? */
export function imDach(): boolean {
  return stand.land == null || DACH.has(stand.land);
}

/** Rechnungen erstellen/ansehen („Als Rechnung abrechnen“, Erstellte Rechnungen, Firmendaten) */
export function rechnungenSichtbar(): boolean {
  return sprache() === 'de' && (stand.land == null || RECHNUNG_LAENDER.has(stand.land));
}

/** Übernahme aus WinterDex, Ganzjahres-Nachweis, Dankeschön-Code (Hinweise auf andere Dexware-Apps/Pakete) */
export function dexwareAngeboteSichtbar(): boolean {
  return sprache() === 'de' && imDach();
}

/** Sprache der Nachweise für den Auftraggeber */
export function berichtsSprache(): Sprache {
  if (stand.berichtssprache) return stand.berichtssprache;
  const oberflaeche = sprache();
  const liste = stand.land ? LAND_SPRACHEN[stand.land] : undefined;
  if (!liste) return oberflaeche;
  const da = liste.filter(kann);
  if ((da as readonly string[]).includes(oberflaeche)) return oberflaeche;
  return da[0] ?? 'en';
}

/** Wörterbuch der Berichtssprache holen (vor imBericht, einmal je Nachweis); false = bleibt bei der Sprache der Oberfläche */
export function berichtVorbereiten(): Promise<boolean> {
  return spracheLaden(berichtsSprache());
}

/** `baue` (synchron) in der Berichtssprache des Betriebs, Datumsform nach seinem Land. Deutsch im DACH-Raum: unverändert. */
export function imBericht<T>(baue: () => T): T extends PromiseLike<unknown> ? never : T {
  return inSprache(berichtsSprache(), () => mitRegion(stand.land, baue)) as T extends PromiseLike<unknown> ? never : T;
}
