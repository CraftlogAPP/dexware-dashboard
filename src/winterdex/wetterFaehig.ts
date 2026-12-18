// Wetter-Funktionen und Pakete je Betrieb im Büro-Dashboard — dieselbe Regel wie die App (mobile/src/lib/wetterFaehig.ts
// faehigFuer / dexwareAngeboteSichtbar, Paywall dicht 16.12.2026):
//   · Glätte-Frühwarnung, Schnee-Wecker, „Wecken bei“ und amtliche Warnungen nur für Betriebe in DE/AT/CH; Pakete
//     (Ganzjahres-/Kombi-Paket, Nach dem Winter, Dankeschön) für DE/AT/CH/LI und nur in deutscher Oberfläche (die anderen
//     Dexware-Apps gibt es nur auf Deutsch).
//   · Wetter im Ausland (Alex 18.12.2026): in den übrigen Ländern der App-Tabelle gibt es den Wetter-Guide als VORHERSAGE
//     (guideImAusland): die Karte „Heute Nacht“, sobald der Server sie für den Betrieb rechnet, und die Mitteilungen „Schnee
//     kommt“, Eisregen, „Schneefall vorbei“, „Update Schneefall“ erst, wenn der Server sie freigibt (guideMitteilungen).
//   · Land unbekannt (null/leer): deutsche Oberfläche → alles wie bisher; andere Sprachen → nichts davon.
//   · Das Wetter im Nachweis (Einsatz-Dokumentation) ist nicht gemeint — das gibt es überall.
// Bewusst OHNE Import der Länder-Tabelle (appRecht/lib/laender.ts lädt die Ländergrenzen, ~300 KB): die Regel ist hier
// nachgebaut, tests/wetter-faehig.test.mjs prüft sie für jedes Land gegen faehig() der App-Kopie.
import { seitenSprache } from '../i18n/index.ts';

export interface Faehigkeiten {
  glaetteWeckung: boolean;
  wetterGuide: boolean;
  amtlicheWarnungen: boolean;
  pakete: boolean;
}

const ALLE: Faehigkeiten = { glaetteWeckung: true, wetterGuide: true, amtlicheWarnungen: true, pakete: true };
const OHNE_WETTER: Faehigkeiten = { glaetteWeckung: false, wetterGuide: false, amtlicheWarnungen: false, pakete: false };
const WETTER_LAENDER: ReadonlySet<string> = new Set(['DE', 'AT', 'CH']);
/** übrige Länder der App-Tabelle (laender.ts GUIDE_AUSLAND): Wetter-Guide als Vorhersage */
const GUIDE_LAENDER: ReadonlySet<string> = new Set([
  'BE', 'BG', 'CA', 'CZ', 'DK', 'EE', 'FI', 'FR', 'GB', 'HR', 'HU', 'IE', 'IS',
  'IT', 'LI', 'LT', 'LU', 'LV', 'NL', 'NO', 'PL', 'RO', 'SE', 'SI', 'SK', 'US',
]);
const PAKET_LAENDER: ReadonlySet<string> = new Set(['DE', 'AT', 'CH', 'LI']);

/** faehig(land) wie appRecht/lib/laender.ts: kein gültiger Code → alles (wie bisher), sonst je Land. */
export function faehigLand(land: string | null | undefined): Faehigkeiten {
  const c = String(land ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return ALLE;
  const w = WETTER_LAENDER.has(c);
  return { glaetteWeckung: w, wetterGuide: w || GUIDE_LAENDER.has(c), amtlicheWarnungen: w, pakete: PAKET_LAENDER.has(c) };
}

/** Fähigkeiten für das Land des Betriebs mit der App-Regel für „unbekannt“ (nur deutsche Oberfläche = wie bisher). */
export function faehigFuer(land: string | null | undefined): Faehigkeiten {
  if (seitenSprache() !== 'de' && !/^[A-Z]{2}$/.test(String(land ?? '').toUpperCase())) return OHNE_WETTER;
  return faehigLand(land);
}

/** Pakete, „Nach dem Winter“ und Dankeschön (Hinweise auf andere Dexware-Apps) zeigen? */
export function dexwareAngeboteSichtbar(land: string | null | undefined): boolean {
  return seitenSprache() === 'de' && faehigFuer(land).pakete;
}

/**
 * Wetter-Guide im Ausland (18.12.2026): Karte und Guide-Mitteilungen als Vorhersage, aber ohne Frühwarnung, Wecker und
 * amtliche Warnungen (Betrieb außerhalb von DE/AT/CH). In DE/AT/CH und bei unbekanntem Land immer false.
 */
export function guideImAusland(land: string | null | undefined): boolean {
  const f = faehigFuer(land);
  return f.wetterGuide && !f.glaetteWeckung;
}

/**
 * Fertige Sätze vom Server zeigen (Lage-Satz, Glätte-Art, Verlauf, Grund, Mitteilungen — der Server schreibt sie auf Deutsch)?
 * In DE/AT/CH wie bisher immer; im Ausland nur in deutscher Oberfläche.
 */
export function serverSaetzeZeigen(land: string | null | undefined): boolean {
  return faehigFuer(land).glaetteWeckung || seitenSprache() === 'de';
}

/**
 * Guide-Mitteilungen, die es im Ausland geben kann: Schnee kommt (K4), Eisregen/Glätte (K5), Schneefall vorbei (K7), Update
 * Schneefall (K8). Nie K1/K2 (Vorabend/Frühwarnung), K9 (amtlich) und K10 (Schnee-Wecker).
 */
export const AUSLAND_GUIDE_ARTEN: readonly string[] = ['K4', 'K5', 'K7', 'K8'];

/**
 * Gibt es für den Betrieb Wetter-Mitteilungen aufs Handy? DE/AT/CH (und Deutsch ohne bekanntes Land) wie bisher immer; im
 * Ausland erst, wenn der Server dort mindestens eine Guide-Mitteilung freigegeben hat (heute_nacht.guide_live_arten) — nie
 * etwas anbieten, das noch nicht kommt.
 */
export function guideMitteilungen(land: string | null | undefined, arten: readonly string[] | null | undefined): boolean {
  const f = faehigFuer(land);
  return f.glaetteWeckung || (f.wetterGuide && (arten ?? []).some((a) => AUSLAND_GUIDE_ARTEN.includes(a)));
}

/**
 * Die Mitteilungen im Ausland als Pro-Leistung nennen (Abo-Seite)? Wie die App: erst, wenn die Karte freigegeben ist und der
 * Server Schnee (K4) UND Eisregen (K5) liefert — der Text spricht von beidem. In DE/AT/CH immer false.
 */
export function mitteilungenImAusland(land: string | null | undefined, karteLive: boolean, arten: readonly string[] | null | undefined): boolean {
  return guideImAusland(land) && karteLive && ['K4', 'K5'].every((a) => (arten ?? []).includes(a));
}
