// Wetter-Funktionen und Pakete je Betrieb im Büro-Dashboard — dieselbe Regel wie die App (mobile/src/lib/wetterFaehig.ts
// faehigFuer / dexwareAngeboteSichtbar, Paywall dicht 16.12.2026):
//   · Glätte-Frühwarnung, Wetter-Guide (Karte „Heute Nacht“, Schnee-Wecker, „Wecken bei“) und amtliche Warnungen nur für
//     Betriebe in DE/AT/CH; Pakete (Ganzjahres-/Kombi-Paket, Nach dem Winter, Dankeschön) für DE/AT/CH/LI und nur in
//     deutscher Oberfläche (die anderen Dexware-Apps gibt es nur auf Deutsch).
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
const PAKET_LAENDER: ReadonlySet<string> = new Set(['DE', 'AT', 'CH', 'LI']);

/** faehig(land) wie appRecht/lib/laender.ts: kein gültiger Code → alles (wie bisher), sonst je Land. */
export function faehigLand(land: string | null | undefined): Faehigkeiten {
  const c = String(land ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return ALLE;
  const w = WETTER_LAENDER.has(c);
  return { glaetteWeckung: w, wetterGuide: w, amtlicheWarnungen: w, pakete: PAKET_LAENDER.has(c) };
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
