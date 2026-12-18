// Länder-Tabelle und Land aus der Kartenposition (Mehrsprachigkeit Phase 1, 16.12.2026).
//
// Land = ISO-3166-Code (zwei Großbuchstaben). DE/AT/CH haben eigene Rechtstexte, Räumzeiten und Quellen (wie bisher).
// Rechtstexte im PDF: lib/recht.ts + lib/rechtLaender.ts (wörtlich aus der Recherche 16.12., sonst neutral). Phase 2 füllt die
// Felder hier mit recherchierten Angaben samt Quelle (nie erfinden).
//
// Land je Objekt: offline aus vereinfachten Grenzen (data/laenderGrenzen.ts, Natural Earth), kein fremder Dienst.
// Regel (landFuerObjekt): Betrieb in DE/AT/CH → Land des Betriebs (exakt wie bisher, auch für Objekte im Ausland —
// Entscheidung 16.12.2026 für Phase 1; Schalter DACH_LAND_JE_OBJEKT); sonst das Land der Objekt-Position, ohne Position das
// des Betriebs.
import type { DutyTimes } from '../types';
import { LAENDER_GRENZEN } from '../data/laenderGrenzen';

export type DachLand = 'DE' | 'AT' | 'CH';

/**
 * Kennt der Server ISO-Länder? Ja: der SQL-Nachtrag supabase/NACHTRAG-LAND-ISO-2026-12-16.sql ist seit 16.12.2026
 * eingespielt (org.land check, create_org_with_owner). Deutsch bleibt die Auswahl DE/AT/CH (types.ts landAuswahl).
 * Veröffentlichen erst mit den Server-Teilen aus Phase 3 (Zeitzonen/Push/Wetter für Länder außerhalb DE/AT/CH).
 */
export const SERVER_LAND_ISO = true;
export const istDach = (l: unknown): l is DachLand => l === 'DE' || l === 'AT' || l === 'CH';

/**
 * VORGEMERKT (Entscheidung 16.12.2026, entscheidet Alex nach der Saison): auch Betriebe in DE/AT/CH bekommen „Land je
 * Objekt“ (z. B. Salzburger Betrieb mit Objekt in Bayern → deutsches Recht im Nachweis). Bis dahin false = wie bisher.
 * Beim Umstellen: test-deutsch-unveraendert zeigt die betroffenen Nachweise (nur Objekte außerhalb des eigenen Landes).
 */
export const DACH_LAND_JE_OBJEKT = false;

export interface LandInfo {
  /** ISO-3166-1 alpha-2 */
  code: string;
  /** DE/AT/CH: eigener Rechtstext im Wörterbuch (recht.basis.<code>); alle anderen: lib/rechtLaender.ts */
  rechtstext: boolean;
  /** Räumzeiten-Vorschlag mit eigener Rechtsgrundlage (nur mit Quelle); fehlt = neutraler Vorschlag */
  raeumzeiten?: DutyTimes;
  /** Ratgeber-Seite auf winterdex.dexware.app (nur wo es eine gibt) */
  ratgeber?: string;
  /** Maße (Anzeige-Standard, Nutzer kann umstellen) */
  einheiten: 'metrisch' | 'imperial';
  /** Papierformat der Nachweise */
  papier: 'A4' | 'Letter';
  /** Amtssprachen (ISO 639-1), für Phase 2 (Rechtstext in Landessprache) */
  sprachen: string[];
  /** Haupt-Zeitzone (Phase 3: Server-Zeitpläne; USA/Kanada haben mehrere — dort je Objekt aus der Position) */
  zeitzone: string;
  /** false = Land nicht auf der Länderliste (16.12.2026 „raus“): nicht als Land des Betriebs wählbar, Objekte dort
   *  bekommen den neutralen Rechtstext */
  auswahl?: false;
  /** Was die Wetter-Dienste des Servers für dieses Land können und ob es die Pakete gibt (Paywall dicht: nie bewerben, was
   *  nicht geht) */
  faehig: Faehigkeiten;
}

/**
 * Wetter-Funktionen je Land (Alex-Grundsatz „Paywall dicht“, 16.12.2026: nie Funktionen bewerben, die nicht gehen).
 * Glätte-Frühwarnung, Vorabend-Lage, Glätte-/Schnee-Wecker, gemessene Glätte und die amtlichen Warnungen rechnet der
 * Server nur für DE/AT/CH (Wettermodelle, Messstationen, Warnquellen GeoSphere/DWD/MeteoSchweiz).
 * Wetter im Ausland (Alex 18.12.2026, Stufe 1 + 2): in den übrigen Ländern der Tabelle gibt es den Wetter-Guide als
 * VORHERSAGE (Open-Meteo) — Karte „Heute Nacht“ und die Mitteilungen „Schnee kommt“, Eisregen, „Schneefall vorbei“ und
 * „Update Schneefall“ (K4/K5/K7/K8), nie nachts weckend. Frühwarnung (K1/K2), Wecker (K10), gemessene Glätte, amtliche
 * Warnungen (K9) und die Kostprobe bleiben DE/AT/CH. Das Wetter im Nachweis (Open-Meteo) geht weltweit und ist hier nicht
 * gemeint.
 */
export interface Faehigkeiten {
  /**
   * Alles, was früh warnt oder weckt — nur DE/AT/CH: Glätte-Frühwarnung und Vorabend-Lage (K1/K2), Glätte-Wecker, gemessene
   * Glätte, Schnee-Wecker (K10), Kostprobe — als Mitteilung aufs Handy (Pro)
   */
  glaetteWeckung: boolean;
  /**
   * Wetter-Guide: Karte „Heute Nacht“ und die Guide-Mitteilungen (Schnee kommt, Eisregen, Schneefall vorbei, Update). In
   * DE/AT/CH mit allem drum herum; ohne glaetteWeckung als Vorhersage ohne Frühwarnung und Wecker (wetterFaehig
   * guideImAusland).
   */
  wetterGuide: boolean;
  /** Amtliche Warnungen (GeoSphere Austria, DWD, MeteoSchweiz) in Karte und Mitteilungen */
  amtlicheWarnungen: boolean;
  /**
   * Pakete mit den anderen Dexware-Apps (Ganzjahres-/Kombi-Paket, Prüf-Paket, Außenanlagen-Paket, Suite) und die Hinweise
   * auf diese Apps („Mehr von Dexware“, Nach dem Winter, Dankeschön-Gutschein). Die anderen Apps gibt es nur auf Deutsch
   * und für DE/AT/CH/LI (Entscheidung 16.12.2026): außerhalb verkauft WinterDex nur Pro, Team und Team XL.
   */
  pakete: boolean;
}
const ALLE_WETTER: Faehigkeiten = { glaetteWeckung: true, wetterGuide: true, amtlicheWarnungen: true, pakete: true };
const KEIN_WETTER: Faehigkeiten = { glaetteWeckung: false, wetterGuide: false, amtlicheWarnungen: false, pakete: false };
/** Länder der Tabelle außerhalb von DE/AT/CH (18.12.2026): Wetter-Guide als Vorhersage, sonst nichts */
const GUIDE_AUSLAND: Faehigkeiten = { ...KEIN_WETTER, wetterGuide: true };

const L = (code: string, sprachen: string[], zeitzone: string, extra: Partial<LandInfo> = {}): LandInfo => ({
  code,
  rechtstext: false,
  einheiten: 'metrisch',
  papier: 'A4',
  sprachen,
  zeitzone,
  faehig: GUIDE_AUSLAND,
  ...extra,
});

/**
 * Länder mit Winterdienst und Kaufkraft (Plan 16.12.2026). Reihenfolge = Auswahl in der App (nach DE/AT/CH alphabetisch
 * im Code; die Anzeige sortiert nach dem übersetzten Namen).
 */
export const LAENDER: LandInfo[] = [
  L('DE', ['de'], 'Europe/Berlin', { rechtstext: true, faehig: ALLE_WETTER, raeumzeiten: { mo_fr: '07:00-20:00', sa: '07:00-20:00', so: '08:00-20:00' }, ratgeber: 'ratgeber-raeum-streupflicht.html' }),
  L('AT', ['de'], 'Europe/Vienna', { rechtstext: true, faehig: ALLE_WETTER, raeumzeiten: { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' }, ratgeber: 'ratgeber-schneeraeumung-oesterreich.html' }),
  L('CH', ['de', 'fr', 'it'], 'Europe/Zurich', { rechtstext: true, faehig: ALLE_WETTER, raeumzeiten: { mo_fr: '07:00-21:00', sa: '07:00-21:00', so: '08:00-20:00' }, ratgeber: 'ratgeber-schneeraeumung-schweiz.html' }),
  L('BE', ['nl', 'fr', 'de'], 'Europe/Brussels'),
  L('BG', ['bg'], 'Europe/Sofia'),
  L('CA', ['en', 'fr'], 'America/Toronto', { papier: 'Letter' }),
  L('CZ', ['cs'], 'Europe/Prague'),
  L('DK', ['da'], 'Europe/Copenhagen'),
  L('EE', ['et'], 'Europe/Tallinn', { auswahl: false }),
  L('FI', ['fi', 'sv'], 'Europe/Helsinki'),
  L('FR', ['fr'], 'Europe/Paris'),
  L('GB', ['en'], 'Europe/London'),
  L('HR', ['hr'], 'Europe/Zagreb', { auswahl: false }),
  L('HU', ['hu'], 'Europe/Budapest'),
  L('IE', ['en'], 'Europe/Dublin'),
  L('IS', ['is'], 'Atlantic/Reykjavik', { auswahl: false }),
  L('IT', ['it', 'de'], 'Europe/Rome'),
  // Liechtenstein: Wetter wie die anderen Länder außerhalb von DE/AT/CH (Vorhersage, keine Frühwarnung — Server rechnet die
  // nur für DE/AT/CH), die Pakete aber schon (deutschsprachig)
  L('LI', ['de'], 'Europe/Vaduz', { faehig: { ...GUIDE_AUSLAND, pakete: true } }),
  L('LT', ['lt'], 'Europe/Vilnius', { auswahl: false }),
  L('LU', ['fr', 'de', 'lb'], 'Europe/Luxembourg'),
  L('LV', ['lv'], 'Europe/Riga', { auswahl: false }),
  L('NL', ['nl'], 'Europe/Amsterdam', { auswahl: false }),
  L('NO', ['nb'], 'Europe/Oslo'),
  L('PL', ['pl'], 'Europe/Warsaw'),
  L('RO', ['ro'], 'Europe/Bucharest'),
  L('SE', ['sv'], 'Europe/Stockholm'),
  L('SI', ['sl'], 'Europe/Ljubljana', { auswahl: false }),
  L('SK', ['sk'], 'Europe/Bratislava', { auswahl: false }),
  L('US', ['en'], 'America/New_York', { einheiten: 'imperial', papier: 'Letter' }),
];

const NACH_CODE = new Map(LAENDER.map((l) => [l.code, l]));

/** Eintrag zum Code; unbekannte Länder bekommen einen neutralen Eintrag (kein Rechtstext, metrisch, A4). */
export function landInfo(code: string | null | undefined): LandInfo {
  const c = String(code ?? '').toUpperCase();
  return NACH_CODE.get(c) ?? L(c || 'XX', [], 'UTC');
}

/**
 * Provinzen zur Auswahl am Betrieb (ISO 3166-2, Phase 2): Kanada — Rechtstext Ontario/Québec/übrige (lib/recht.ts), wenn
 * die Lage eines Objekts unsicher ist oder es keinen Standort hat. USA-Bundesstaaten erst, wenn sie etwas bewirken
 * (Phase 3: Zeitzonen der Mitteilungen) — keine Einstellung ohne Wirkung. Namen: Wörterbuch typen.region.<Code ohne Strich>.
 */
export const BETRIEB_REGIONEN: Readonly<Record<string, readonly string[]>> = {
  CA: ['AB', 'BC', 'MB', 'NB', 'NL', 'NS', 'NT', 'NU', 'ON', 'PE', 'QC', 'SK', 'YT'].map((r) => `CA-${r}`),
};

/**
 * Wetter-Funktionen und Pakete für ein Land des Betriebs. Unbekannt (null, noch nicht geladen) → alles wie bisher
 * (DE/AT/CH): so ändert sich für deutschsprachige Betriebe nie etwas, nur ein bekanntes Land außerhalb von DE/AT/CH blendet
 * aus (Pakete: außerhalb von DE/AT/CH/LI). Länder der Tabelle außerhalb von DE/AT/CH: Wetter-Guide als Vorhersage
 * (GUIDE_AUSLAND); ein gültiger Code, der nicht in der Tabelle steht: nichts.
 */
export function faehig(land: string | null | undefined): Faehigkeiten {
  const c = String(land ?? '').toUpperCase();
  if (!istLandCode(c)) return ALLE_WETTER;
  return NACH_CODE.get(c)?.faehig ?? KEIN_WETTER;
}

/** Gibt es eine Ratgeber-Seite für das Land (winterdex.dexware.app)? */
export const hatRatgeber = (code: string): boolean => !!landInfo(code).ratgeber;

/** Gültiger ISO-Code (zwei Buchstaben)? */
export const istLandCode = (c: unknown): c is string => typeof c === 'string' && /^[A-Z]{2}$/.test(c);

/** Flagge aus dem Code (Regional-Indicator-Zeichen): 'AT' → 🇦🇹. */
export function flagge(code: string): string {
  if (!istLandCode(code)) return '';
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

// --- Land aus der Position -------------------------------------------------------------------------------------------

interface Teil {
  /** Ringe als [lng, lat][] */
  ringe: [number, number][][];
  box: [number, number, number, number]; // minLng, minLat, maxLng, maxLat
}
let entpackt: Map<string, Teil[]> | null = null;

function entpacke(): Map<string, Teil[]> {
  if (entpackt) return entpackt;
  const m = new Map<string, Teil[]>();
  for (const [code, polys] of Object.entries(LAENDER_GRENZEN)) {
    m.set(
      code,
      polys.map((ringe) => {
        const rs = ringe.map((s) => {
          const z = s.split(',').map(Number);
          const out: [number, number][] = [];
          let x = 0;
          let y = 0;
          for (let i = 0; i + 1 < z.length; i += 2) {
            x += z[i];
            y += z[i + 1];
            out.push([x / 1000, y / 1000]);
          }
          return out;
        });
        const a = rs[0];
        const box: Teil['box'] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, y] of a) {
          if (x < box[0]) box[0] = x;
          if (y < box[1]) box[1] = y;
          if (x > box[2]) box[2] = x;
          if (y > box[3]) box[3] = y;
        }
        return { ringe: rs, box };
      })
    );
  }
  entpackt = m;
  return m;
}

function imRing(lng: number, lat: number, r: [number, number][]): boolean {
  let innen = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) innen = !innen;
  }
  return innen;
}

/** Abstand Punkt–Ring in km (Näherung in der Ebene, für wenige km genau genug). */
function abstandKm(lng: number, lat: number, r: [number, number][]): number {
  const kx = 111.32 * Math.cos((lat * Math.PI) / 180);
  const ky = 110.57;
  let min = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const ax = (r[j][0] - lng) * kx;
    const ay = (r[j][1] - lat) * ky;
    const bx = (r[i][0] - lng) * kx;
    const by = (r[i][1] - lat) * ky;
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
    const d = Math.hypot(ax + t * dx, ay + t * dy);
    if (d < min) min = d;
  }
  return min;
}

const gueltig = (lat: unknown, lng: unknown): lat is number =>
  typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 &&
  // 0/0 = Rest eines gescheiterten Ortsabgleichs
  !(Math.abs(lat) < 0.5 && Math.abs(lng) < 0.5);

/**
 * Länder um einen Punkt: das Land, in dem er liegt (falls eines), und alle Länder, deren Grenze näher als `umKm` ist —
 * jeweils mit Abstand (0 = innen). Sortiert nach Abstand.
 */
export function laenderUm(lat: number, lng: number, umKm: number): { code: string; km: number }[] {
  const grad = umKm / 70 + 0.01;
  const out = new Map<string, number>();
  for (const [code, teile] of entpacke()) {
    for (const t of teile) {
      if (lng < t.box[0] - grad * 1.6 || lng > t.box[2] + grad * 1.6 || lat < t.box[1] - grad || lat > t.box[3] + grad) continue;
      const innen = imRing(lng, lat, t.ringe[0]) && !t.ringe.slice(1).some((loch) => imRing(lng, lat, loch));
      const km = innen ? 0 : abstandKm(lng, lat, t.ringe[0]);
      if (km <= umKm && km < (out.get(code) ?? Infinity)) out.set(code, km);
    }
  }
  return [...out].map(([code, km]) => ({ code, km })).sort((a, b) => a.km - b.km);
}

/** Höchstens so weit vor der (vereinfachten) Küste/Grenze zählt ein Punkt noch zum Land (Inselchen, Ufer, Hafen). */
const UFER_KM = 8;

/**
 * Land eines Punkts aus den vereinfachten Grenzen; null = unbekannt (offenes Meer, Land außerhalb der Tabelle,
 * ungültige Zahl). Liegt der Punkt knapp außerhalb (vereinfachte Küste, kleine Insel), zählt das nächste Land bis 8 km.
 * Die Grenzen sind auf ~0,5–1 km vereinfacht: direkt an einer Grenze kann das Ergebnis danebenliegen (landFuerObjekt
 * berücksichtigt das).
 */
export function landAusPosition(lat: unknown, lng: unknown): string | null {
  if (!gueltig(lat, lng)) return null;
  return laenderUm(lat, lng as number, UFER_KM)[0]?.code ?? null;
}

/** Bis zu diesem Abstand von einer Grenze gilt das Land als unsicher (Vereinfachung der Grenzen + Ortungsfehler). */
const GRENZ_KM = 3;

/**
 * Land, dessen Rechtstext/Räumzeiten für ein Objekt gelten.
 *  - Betrieb in DE/AT/CH: das Land des Betriebs — exakt wie bisher (Entscheidung zu Objekten im Ausland steht aus).
 *  - Objekt ohne (erkennbare) Position: das Land des Betriebs.
 *  - Objekt nahe einer Grenze (≤ 3 km) und das Land des Betriebs ist eines der Länder dort: das Land des Betriebs.
 *  - sonst: das Land der Objekt-Position.
 */
export function landFuerObjekt(betriebsLand: string, objekt?: { lat?: number | null; lng?: number | null } | null): string {
  if (istDach(betriebsLand) && !DACH_LAND_JE_OBJEKT) return betriebsLand;
  const lat = objekt?.lat;
  const lng = objekt?.lng;
  if (!gueltig(lat, lng)) return betriebsLand;
  const um = laenderUm(lat, lng as number, UFER_KM);
  if (!um.length) return betriebsLand;
  if (um.some((x) => x.code === betriebsLand && x.km <= GRENZ_KM)) return betriebsLand;
  return um[0].code;
}
