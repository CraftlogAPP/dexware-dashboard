// Betrieb im Browser anlegen — in allen Ziel-Ländern wie die App (17.12.2026; App: mobile/src/screens/OnboardingScreen.tsx,
// types.ts landAuswahl, data/supabaseRepository.ts createOrg + zoneMelden, i18n/bericht.ts berichtsSpracheBeimAnlegen):
//  - Länder zur Wahl: deutsche Oberfläche wie bisher DE/AT/CH (Liste unverändert); andere Sprachen alle Länder der
//    Länder-Tabelle der App (ohne „auswahl: false“) — DE/AT/CH zuerst, dann nach den Namen der App (landNamen.ts, erzeugt
//    aus ihren Wörterbüchern). DE/AT/CH heißen wie bisher (LAND_LABELS). Die Liste steht hier (WAEHLBAR), damit das
//    Onboarding die Länder-Tabelle samt Grenzen (appRecht, ~300 KB) nicht lädt — tests/onboarding-laender.test.mjs [Liste]
//    vergleicht sie mit der App-Kopie appRecht/lib/laender.ts.
//  - Vorauswahl: deutsche Oberfläche wie bisher Deutschland; sonst das Land des Browsers, wenn es zur Wahl steht.
//  - Nach dem Anlegen außerhalb DE/AT/CH/LI: Berichtssprache einmal festlegen (set_berichtssprache) und in USA/Kanada (mehrere
//    Zeitzonen) die Zeitzone des Browsers melden (set_betrieb_zeitzone). DE/AT/CH/LI: keine Anfrage (wie bisher). Wirft nie —
//    scheitert es, gilt am Server „automatisch aus dem Land“, und die App meldet die Zone beim nächsten Start nach.
//  - Betrieb ohne Wetter-Dienste: kein Schritt „Wetter-Guide & Mitteilungen“ (Paywall dicht, wie die App); nur ein
//    abgelehnter Empfehlungs-Code wird noch gezeigt (OhneWetterSchritt.tsx).
import type { SupabaseClient } from '@supabase/supabase-js';
import { seitenSprache } from '../i18n/index.ts';
import { berichtsSpracheBeimAnlegen } from '../i18n/bericht.ts';
import { LAND_NAMEN } from './landNamen';
import { LAND_LABELS, landLabel } from './types';

/** Länder, die die App außerhalb DE/AT/CH als Land des Betriebs anbietet (laender.ts LAENDER ohne „auswahl: false“) */
export const WAEHLBAR: readonly string[] = ['BE', 'BG', 'CA', 'CZ', 'DK', 'FI', 'FR', 'GB', 'HU', 'IE', 'IT', 'LI', 'LU', 'NO', 'PL', 'RO', 'SE', 'US'];

const istDach = (l: string): l is 'DE' | 'AT' | 'CH' => l === 'DE' || l === 'AT' || l === 'CH';

/** Länder mit mehreren Zeitzonen: Zone des Betriebs vom Gerät des Inhabers (wie die App ZONE_VOM_HANDY) */
export const ZONE_VOM_GERAET: ReadonlySet<string> = new Set(['US', 'CA']);

/** Name eines Landes zur Wahl: DE/AT/CH wie bisher (LAND_LABELS), sonst wie die App (typen.landName), sonst Intl. */
export function landNameWeb(land: string): string {
  if (istDach(land)) return LAND_LABELS[land];
  return LAND_NAMEN[seitenSprache()]?.[land] ?? landLabel(land);
}

/** Länder zur Auswahl beim Anlegen. Deutsch: genau `dach` (wie bisher); sonst alle wählbaren Länder der App-Tabelle. */
export function landAuswahlWeb(dach: readonly string[]): string[] {
  if (seitenSprache() === 'de') return [...dach];
  return [...dach, ...[...WAEHLBAR].sort((a, b) => landNameWeb(a).localeCompare(landNameWeb(b)))];
}

/** Deutsche Oberfläche (19.12.2026, wie die App landAuswahlWeitere): weitere Länder hinter „Anderes Land …“, z. B. Italien
 *  für Südtirol; DE/AT/CH bleiben vorn wie bisher. Andere Sprachen: leer (dort steht schon alles in landAuswahlWeb). */
export function landAuswahlWeitereWeb(): string[] {
  if (seitenSprache() !== 'de') return [];
  return [...WAEHLBAR].sort((a, b) => landNameWeb(a).localeCompare(landNameWeb(b)));
}

/** Gebiet aus den Browser-Sprachen („fi-FI“ → FI), das zur Wahl steht; sonst null */
function browserLand(auswahl: readonly string[], sprachen: readonly string[]): string | null {
  for (const s of sprachen) {
    const r = /^[a-z]{2,3}[-_]([A-Za-z]{2})\b/.exec(String(s))?.[1]?.toUpperCase();
    if (r && auswahl.includes(r)) return r;
  }
  return null;
}

/** Land der Zeitzone, wo sie eindeutig ist (USA/Kanada: nicht, dort entscheidet das Gebiet der Browser-Sprache) */
const ZONE_LAND: Readonly<Record<string, string>> = {
  'Europe/Berlin': 'DE', 'Europe/Busingen': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Vaduz': 'LI',
  'Europe/Brussels': 'BE', 'Europe/Sofia': 'BG', 'Europe/Prague': 'CZ', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI',
  'Europe/Paris': 'FR', 'Europe/Budapest': 'HU', 'Europe/Dublin': 'IE', 'Europe/Rome': 'IT', 'Europe/Luxembourg': 'LU',
  'Europe/Oslo': 'NO', 'Europe/Warsaw': 'PL', 'Europe/Bucharest': 'RO', 'Europe/Stockholm': 'SE', 'Europe/London': 'GB',
};
/** Gebiete, die oft nur die Voreinstellung des Browsers sind und nichts über den Betrieb sagen */
const VOREINSTELLUNG = /^(en[-_]|de[-_]DE)/i;

/**
 * Land des Betriebs, wie es der Browser verrät — null, wenn er nichts Brauchbares sagt. Reihenfolge: Gebiet der Sprache
 * („de-AT“, „fi-FI“), dann die Zeitzone (ein Wiener Browser mit „de-DE“ → AT), zuletzt en-US/en-GB/de-DE. Deutsche
 * Oberfläche: nur DE/AT/CH. Vom Land hängen Rechtstexte und Wetterdienst ab, es darf nicht still falsch stehen (wie die
 * App, lib/onboardingLand startLandOnboarding).
 */
export function landVorwahl(dach: readonly string[], sprachen: readonly string[] = browserSprachen(), zone: string | null = browserZone()): string | null {
  const auswahl = landAuswahlWeb(dach);
  const ausZone = zone ? ZONE_LAND[zone] : undefined;
  return (
    browserLand(auswahl, sprachen.filter((s) => !VOREINSTELLUNG.test(String(s)))) ??
    (ausZone && auswahl.includes(ausZone) ? ausZone : null) ??
    browserLand(auswahl, sprachen)
  );
}

/** Vorauswahl beim Anlegen: landVorwahl, sonst das erste Land der Liste (Deutschland). */
export function startLand(dach: readonly string[], sprachen: readonly string[] = browserSprachen(), zone: string | null = browserZone()): string {
  return landVorwahl(dach, sprachen, zone) ?? dach[0];
}

function browserSprachen(): readonly string[] {
  if (typeof navigator === 'undefined') return [];
  return navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
}

function browserZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/**
 * Nach create_org_with_owner (wie die App createOrg + zoneMelden): außerhalb DE/AT/CH/LI die Berichtssprache, in USA/Kanada
 * die Zeitzone des Browsers. Gibt zurück, was angefragt wurde (für Tests). Wirft nie.
 */
export async function nachDemAnlegen(
  client: Pick<SupabaseClient, 'rpc'>,
  orgId: unknown,
  land: string,
  zone: string | null = browserZone(),
): Promise<string[]> {
  const gefragt: string[] = [];
  const b = berichtsSpracheBeimAnlegen(land, seitenSprache());
  if (b) {
    gefragt.push(`set_berichtssprache:${b}`);
    try {
      await client.rpc('set_berichtssprache', { p_sprache: b });
    } catch {
      // Funkloch/älterer Server: am Server gilt „automatisch aus dem Land“
    }
  }
  if (ZONE_VOM_GERAET.has(land) && zone && typeof orgId === 'string' && orgId) {
    gefragt.push(`set_betrieb_zeitzone:${zone}`);
    try {
      await client.rpc('set_betrieb_zeitzone', { p_org: orgId, p_zone: zone });
    } catch {
      // Server ohne Stufe 1 oder Funkloch: die App meldet die Zone beim nächsten Start (zoneMelden)
    }
  }
  return gefragt;
}
