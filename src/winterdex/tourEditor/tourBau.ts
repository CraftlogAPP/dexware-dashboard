// Straßen-Tour aus gezeichneten Straßen bauen (Büro, 14.12.2026) — gleiches Format wie die App: EINE Linie (path) und die
// Straßen als Abschnitte von/bis darauf. Zwischen zwei Straßen liegt die Anfahrt (zählt nicht zur Abdeckung): entlang des
// Wegenetzes, wenn es geladen ist, sonst gerade. Beim Bearbeiten einer gespeicherten Tour bleibt die ursprüngliche Anfahrt
// (z. B. die echte GPS-Spur aus der App) erhalten, solange die beiden Straßen unverändert und in derselben Folge bleiben —
// ebenso der Weg vor der ersten und nach der letzten Straße.
// Regeln wie Server (route_tour_bi) und App: von/bis ganzzahlig, bis > von, von ≥ bis der vorigen Straße (eine Ecke darf
// beiden Straßen gehören), höchstens 200 Straßen, Linie höchstens 20.000 Punkte.
import { abstandM, glatt, type LL } from './strassenNetz';
import { TOUR_MAX_ABSCHNITTE, abschnittName, type TourAbschnitt } from '../strassenTour';
import { $t, $deutsch } from '../../i18n/index.ts';
import { laengeWert } from '../../lib/masse.ts';
import '../../i18n/de/wd-tourEditor.ts';

export const STRASSE_MIN_M = 10;
export const TOUR_MAX_PUNKTE = 20000;

export interface BueroStrasse {
  key: string;
  name: string;
  /** Punkte in Fahrrichtung */
  punkte: LL[];
  /** Nummer der Straße in der gespeicherten Tour, solange ihre Linie unverändert ist — sonst null */
  orig: number | null;
  /** Nummer in der gespeicherten Tour, auch wenn sie umgedreht wurde (fehlt = hier gezeichnet) — für den Namen (tourAendern.ts) */
  nr?: number;
}

export interface TourVorlage {
  path: LL[];
  abschnitte: TourAbschnitt[];
}

export interface GebauteTour {
  path: LL[];
  abschnitte: TourAbschnitt[];
  /** Anfahrt-Stücke (Karte: gestrichelt) */
  anfahrten: LL[][];
}

let zaehler = 0;
export const neuerKey = () => `s${Date.now().toString(36)}${(zaehler++).toString(36)}`;

const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Gespeicherte Linie → Vorlage zum Bearbeiten. Alte Strecke ohne Straßenliste = eine Straße über die ganze Linie. */
export function vorlageLesen(path: readonly LL[] | null | undefined, abschnitte: readonly TourAbschnitt[] | null | undefined): TourVorlage | null {
  if (!path || path.length < 2) return null;
  return {
    path: path.slice(),
    abschnitte: abschnitte?.length ? abschnitte.map((a) => ({ ...a })) : [{ name: '', von: 0, bis: path.length - 1 }],
  };
}

export function strassenAusVorlage(v: TourVorlage): BueroStrasse[] {
  return v.abschnitte.map((a, i) => ({ key: neuerKey(), name: a.name, punkte: v.path.slice(a.von, a.bis + 1), orig: i, nr: i }));
}

export function streckeM(p: readonly LL[]): number {
  let m = 0;
  for (let i = 1; i < p.length; i++) m += abstandM(p[i - 1], p[i]);
  return m;
}

/**
 * Linie + Straßenliste bauen. verbinden(a, b) liefert den Weg von a nach b entlang der Straßen (mit a und b) oder null
 * (dann gerade). Die Straßen müssen vorher geprüft sein (tourFehler).
 */
export function tourBauen(
  strassen: readonly BueroStrasse[],
  vorlage: TourVorlage | null,
  verbinden: (a: LL, b: LL) => readonly LL[] | null,
): GebauteTour {
  const path: LL[] = [];
  const abschnitte: TourAbschnitt[] = [];
  const anfahrten: LL[][] = [];
  const va = vorlage?.abschnitte ?? null;
  strassen.forEach((s, i) => {
    const pts = glatt(s.punkte);
    let von: number;
    if (i === 0) {
      // Weg vor der ersten Straße (z. B. vom Hof) behalten, wenn sie die erste der gespeicherten Tour ist
      if (vorlage && va && s.orig === 0 && va[0].von > 0) {
        const vorweg = vorlage.path.slice(0, va[0].von + 1);
        path.push(...vorweg.slice(0, -1));
        anfahrten.push(vorweg);
      }
      von = path.length;
      path.push(...pts);
    } else {
      const vorher = strassen[i - 1];
      const ende = path[path.length - 1];
      let innen: LL[];
      if (vorlage && va && vorher.orig !== null && s.orig === vorher.orig + 1) {
        innen = vorlage.path.slice(va[vorher.orig].bis + 1, va[s.orig].von);
      } else if (abstandM(ende, pts[0]) < 1) {
        innen = [];
      } else {
        const w = verbinden(ende, pts[0]);
        innen = w && w.length >= 2 ? glatt(w).slice(1, -1) : [];
      }
      if (innen.length || abstandM(ende, pts[0]) >= 1) anfahrten.push([ende, ...innen, pts[0]]);
      path.push(...innen);
      if (!innen.length && abstandM(ende, pts[0]) < 1) {
        // Straße beginnt an der Ecke, an der die vorige endet → gemeinsamer Punkt (von = bis der vorigen)
        von = path.length - 1;
        path.push(...pts.slice(1));
      } else {
        von = path.length;
        path.push(...pts);
      }
    }
    abschnitte.push({ name: abschnittName(s.name, $deutsch(() => $t('wd.tourEditor.tourBau.strasse', { w: i + 1 }))), von, bis: path.length - 1 });
  });
  const letzte = strassen[strassen.length - 1];
  if (vorlage && va && letzte && letzte.orig === va.length - 1 && va[letzte.orig].bis < vorlage.path.length - 1) {
    const rest = vorlage.path.slice(va[letzte.orig].bis);
    path.push(...rest.slice(1));
    anfahrten.push(rest);
  }
  return { path: path.map(([a, b]) => [r6(a), r6(b)] as LL), abschnitte, anfahrten };
}

/** Prüfen vor dem Speichern: Text für die Meldung, sonst null */
export function tourFehler(name: string, strassen: readonly BueroStrasse[]): string | null {
  if (!name.trim()) return $t('wd.tourEditor.tourBau.bitteGibDerStrassen');
  if (!strassen.length) return $t('wd.tourEditor.tourBau.zeichneMindestensEineStrasse');
  if (strassen.length > TOUR_MAX_ABSCHNITTE) return $t('wd.tourEditor.tourBau.hoechstensStrassenJeTour', { TOUR_MAX_ABSCHNITTE });
  const kurz = strassen.findIndex((s) => glatt(s.punkte).length < 2 || streckeM(s.punkte) < STRASSE_MIN_M);
  if (kurz >= 0) return $t('wd.tourEditor.tourBau.strasseIstKuerzerAls', { w: kurz + 1, STRASSE_MIN_M: laengeWert(STRASSE_MIN_M) });
  return null;
}

/** Fertige Tour prüfen (nach dem Bauen) — gleiche Regeln wie der Server */
export function bauFehler(t: GebauteTour): string | null {
  if (t.path.length > TOUR_MAX_PUNKTE) return $t('wd.tourEditor.tourBau.dieTourIstZu');
  let vor = -1;
  for (const a of t.abschnitte) {
    if (!Number.isInteger(a.von) || !Number.isInteger(a.bis) || a.von < vor || a.bis <= a.von || a.bis >= t.path.length) {
      return $t('wd.tourEditor.tourBau.dieStrassenPassenNicht');
    }
    vor = a.bis;
  }
  return null;
}
