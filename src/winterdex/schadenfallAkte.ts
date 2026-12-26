// Schadenfall-Akte (Dezember 2026): Monate später kommt „Sturz am 03.12. um 07:40 vor Objekt X“ — die Leitung wählt Objekt,
// Datum und Uhrzeit und bekommt EIN PDF mit allem, was WinterDex zu diesem Zeitpunkt gespeichert hat:
//   · Einsätze am Objekt ± 24 Std. (dieselbe Tabelle wie der Nachweis: Uhrzeit, Person, Maßnahme, Streumittel, GPS-Stempel
//     mit Abstand, Prüfcode, Wetter-Prüfcode) und Fahrten, die am Objekt vorbeiführten (nächster Punkt der Spur),
//   · Wetterverlauf der Zelle stündlich (Temperatur, Taupunkt, Niederschlag, Art, Herkunft JE STUNDE — Modell oder Messung),
//     Tageswerte, Niederschlags-Episoden, amtliche Warnungen mit der Quelle JE WARNUNG,
//   · die gesendeten WinterDex-Mitteilungen an den Betrieb (auch „Glätte gemessen“),
//   · oben ein kurzer Kasten „Was die Daten zeigen“: nur Tatsachen mit Uhrzeit, keine Bewertung.
// Wortwahl: nie gerichtsfest/rechtssicher/garantiert/rechtzeitig — die Akte stellt gespeicherte Daten zusammen, mehr nicht.
// An Tagen ohne Einsatz steht das ehrlich da („kein Einsatz dokumentiert“).
// Daten: Einsätze/Fahrten/Wetter-Belege per RLS wie der Nachweis; Wetter-Archiv + Mitteilungen über die Server-Funktion
// schadenfall_akte (WinterDex supabase/NACHTRAG-SCHADENFALL-AKTE-2026-12-11.sql; Wetter nur mit Pro, sonst fehlt der Teil
// still — keine Werbung im PDF). Reine Funktionen (kein Laden) — getestet in tests/schadenfall-akte.test.mjs.
import { imBericht } from '../i18n/bericht.ts';
import { fmtDate, fmtDateTime, fmtNum } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { ortsTeile, uhrzeit, wochentag, wochentagNr } from './heuteNachtDaten';
import { ortsZeit } from './einsatzDaten';
import { gritLabel, quelleFuerHtml } from './labels';
import { betriebsZone, zonenHinweis } from './nachweisZeit';
import { einsatzTabelle, fotoAnhang, LAGE_FEHLER, LAGE_NOTE, LAGE_STYLE, NACHTRAG_NOTE, PROOF_NOTE, type LageZeile } from './report';
import { ACTION_LABELS, rechtsBasis, type OperationAction, type OperationWithPhotos, type Property } from './types';
import { WETTER_PDF_STYLE, wetterAnhangHtml, wetterFehlerHtml, wetterKarte, type WetterBeleg, type WetterJe } from './wetterBeleg';
import { ART_NAME } from './wetterGuide';
import { ANBIETER, NICHT_BETEILIGT, type WetterAnbieter } from './wetterQuelle';
import { fmtPct, type Track } from './routes';
import { $t, $sprache } from '../i18n/index.ts';
import { laengeWert } from '../lib/masse.ts';
import '../i18n/de/wd.ts';

export const STUNDE_MS = 3_600_000;
/** betrachteter Zeitraum: Zeitpunkt ± 24 Stunden */
export const FENSTER_MS = 24 * STUNDE_MS;
/** so lange hält der Server die Stundenwerte (wetter_stunde) */
export const STUNDEN_TAGE = 35;
/** so lange hält der Server die Mitteilungen (wetter_push) */
export const MITTEILUNGEN_MONATE = 13;
/** Fahrt ohne Objekt in der Strecke zählt, wenn die Spur so nah ans Objekt kam (Meter) */
export const FAHRT_NAEHE_M = 100;

// ---------------------------------------------------------------------------------------------- Server-Antwort lesen

export interface AkteStunde {
  /** Stundenbeginn, Unix-Sekunden; die Werte gelten für [ts, ts + 1 Std.) */
  ts: number;
  /** tiefster Wert der Stunde, °C */
  t: number | null;
  td: number | null;
  rh: number | null;
  mm: number | null;
  sf: number | null;
  pt: number | null;
  ww: number | null;
  /** Herkunft: n a m p r c */
  q: string;
}
export interface AkteEpisode {
  art: string;
  beginn: string;
  ende: string | null;
  ende_bestaetigt: boolean;
  menge_mm: number | null;
  schnee_cm_lo: number | null;
  schnee_cm_hi: number | null;
  quelle: string | null;
  /** DWD-Radar-Phase nur stundengenau (keine 10-Min.-Kante) — nur gesetzt, wenn wahr */
  grob?: boolean;
}
export interface AkteTag {
  tag: string;
  tmin: number | null;
  tmax: number | null;
  rr_summe: number | null;
  schnee_cm_lo: number | null;
  schnee_cm_hi: number | null;
  abdeckung_pct: number | null;
}
export interface AkteAmtlich {
  quelle: string;
  typ: number;
  stufe: number;
  beginn: string;
  ende: string;
  text: string | null;
  erstmals_at: string | null;
}
export interface AkteMitteilung {
  id: number;
  kart: string;
  titel: string;
  text: string;
  zeit: string;
  kritisch: boolean;
}
export interface AkteWetter {
  /** null = Objekt ohne Standort */
  zelle: string | null;
  ort: 'warn_ort' | 'objekt' | null;
  land: string | null;
  gemeinde: string | null;
  ortName: string | null;
  /** Wetterzone der Zelle (AT, DE_S, DE_M, DE_N, CH_O, …) — nur gesetzt, wenn der Server sie liefert */
  zone?: string | null;
  /** Deutschland: ab hier (ISO-Zeit) stammen alle Wetterwerte vom DWD, davor die bis dahin gespeicherten — nur gesetzt, wenn geliefert */
  dwdAb?: string;
  stunden: AkteStunde[];
  episoden: AkteEpisode[];
  tage: AkteTag[];
  amtlich: AkteAmtlich[];
}
export interface AkteServer {
  pro: boolean;
  mitteilungen: AkteMitteilung[];
  /** null = ohne Pro (Wetter-Archiv nicht abgefragt) */
  wetter: AkteWetter | null;
}
/** ok · fehlt (Server-Update nicht eingespielt) · abgelehnt (Rechte/Zeitpunkt) · fehler (Netz/unerwartet) */
export type AkteServerStand = { art: 'ok'; d: AkteServer } | { art: 'fehlt' } | { art: 'abgelehnt'; fehler: string } | { art: 'fehler' };

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const zahl = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const text = (x: unknown): string | null => (typeof x === 'string' && x.trim() ? x : null);
const liste = (x: unknown): Record<string, unknown>[] => (Array.isArray(x) ? x.map(obj).filter((o): o is Record<string, unknown> => !!o) : []);
const zeitOk = (x: unknown): x is string => typeof x === 'string' && Number.isFinite(Date.parse(x));

/** Antwort von schadenfall_akte (Vertrag v1) prüfen; unbrauchbar → null. Einzelne kaputte Zeilen fallen weg. */
export function akteLesen(x: unknown): AkteServer | null {
  const o = obj(x);
  if (!o || o.v !== 1 || typeof o.fehler === 'string') return null;
  const mitteilungen: AkteMitteilung[] = liste(o.mitteilungen)
    .filter((m) => zeitOk(m.zeit) && typeof m.kart === 'string')
    .map((m) => ({ id: zahl(m.id) ?? 0, kart: String(m.kart), titel: text(m.titel) ?? '', text: text(m.text) ?? '', zeit: String(m.zeit), kritisch: m.kritisch === true }));
  const w = obj(o.wetter);
  let wetter: AkteWetter | null = null;
  if (w) {
    wetter = {
      zelle: text(w.zelle),
      ort: w.ort === 'warn_ort' || w.ort === 'objekt' ? w.ort : null,
      land: text(w.land),
      gemeinde: text(w.gemeinde),
      ortName: text(w.ort_name),
      ...(text(w.zone) ? { zone: text(w.zone) } : {}),
      ...(zeitOk(w.dwd_ab) ? { dwdAb: w.dwd_ab } : {}),
      stunden: liste(w.stunden)
        .filter((s) => zahl(s.ts) !== null && typeof s.q === 'string')
        .map((s) => ({ ts: zahl(s.ts)!, t: zahl(s.t), td: zahl(s.td), rh: zahl(s.rh), mm: zahl(s.mm), sf: zahl(s.sf), pt: zahl(s.pt), ww: zahl(s.ww), q: String(s.q) }))
        .sort((a, b) => a.ts - b.ts),
      episoden: liste(w.episoden)
        .filter((e) => zeitOk(e.beginn) && typeof e.art === 'string')
        .map((e) => ({
          art: String(e.art),
          beginn: String(e.beginn),
          ende: zeitOk(e.ende) ? e.ende : null,
          ende_bestaetigt: e.ende_bestaetigt === true,
          menge_mm: zahl(e.menge_mm),
          schnee_cm_lo: zahl(e.schnee_cm_lo),
          schnee_cm_hi: zahl(e.schnee_cm_hi),
          quelle: text(e.quelle),
          ...(e.grob === true ? { grob: true } : {}),
        })),
      tage: liste(w.tage)
        .filter((t) => typeof t.tag === 'string')
        .map((t) => ({ tag: String(t.tag), tmin: zahl(t.tmin), tmax: zahl(t.tmax), rr_summe: zahl(t.rr_summe), schnee_cm_lo: zahl(t.schnee_cm_lo), schnee_cm_hi: zahl(t.schnee_cm_hi), abdeckung_pct: zahl(t.abdeckung_pct) })),
      amtlich: liste(w.amtlich)
        .filter((a) => zeitOk(a.beginn) && zeitOk(a.ende) && typeof a.quelle === 'string')
        .map((a) => ({ quelle: String(a.quelle), typ: zahl(a.typ) ?? 0, stufe: zahl(a.stufe) ?? 0, beginn: String(a.beginn), ende: String(a.ende), text: text(a.text), erstmals_at: zeitOk(a.erstmals_at) ? a.erstmals_at : null })),
    };
  }
  return { pro: o.pro === true, mitteilungen, wetter };
}

// ---------------------------------------------------------------------------------------------- Wörter

/** Herkunft ausgeschrieben (Wortlaut nach WinterDex backend/src/wetter/beleg.ts ARCHIV_QUELLE; andere Sprachen übersetzt) */
const HERKUNFT_LANG: Readonly<Record<string, string>> = {
  get n() { return $t('wd.schadenfallAkte.geosphereAustriaWettermodellBere'); },
  get a() { return $t('wd.schadenfallAkte.geosphereAustriaKurzfristAnalyse'); },
  get m() { return $t('wd.schadenfallAkte.deutscherWetterdienstStationsvor'); },
  get p() { return $t('wd.schadenfallAkte.deutscherWetterdienstStationsmel'); },
  get r() { return $t('wd.schadenfallAkte.deutscherWetterdienstRadarNieder'); },
  get c() { return $t('wd.schadenfallAkte.meteoschweizMessnetzSwissmetnetG'); },
};

/** Herkunft je Stunde (wetter_stunde.q) — Wortlaut nach WinterDex backend/src/wetter/beleg.ts ARCHIV_QUELLE */
export const HERKUNFT: Readonly<Record<string, { kurz: string; lang: string; gemessen: boolean; anbieter: WetterAnbieter }>> = {
  n: { kurz: 'GS-Modell', get lang() { return HERKUNFT_LANG.n; }, gemessen: false, anbieter: 'geosphere' },
  a: { kurz: 'GS-Analyse', get lang() { return HERKUNFT_LANG.a; }, gemessen: false, anbieter: 'geosphere' },
  m: { kurz: 'DWD-Modell', get lang() { return HERKUNFT_LANG.m; }, gemessen: false, anbieter: 'dwd' },
  p: { kurz: 'DWD-Station', get lang() { return HERKUNFT_LANG.p; }, gemessen: true, anbieter: 'dwd' },
  r: { kurz: 'DWD-Radar', get lang() { return HERKUNFT_LANG.r; }, gemessen: true, anbieter: 'dwd' },
  // DWD-Verlauf (Worker 0.9.33): Stunden in Deutschland aus ICON-D2 (Menge/Art/Temperatur der Stunde)
  d: { kurz: 'DWD-ICON-D2', lang: 'Deutscher Wetterdienst, Wettermodell ICON-D2 (berechnet, ca. 2-km-Raster)', gemessen: false, anbieter: 'dwd' },
  c: { kurz: 'MCH-Station', get lang() { return HERKUNFT_LANG.c; }, gemessen: true, anbieter: 'meteoschweiz' },
};

/** Niederschlagsart nach GeoSphere-Code (WinterDex backend/src/wetter/codes.ts) */
const PT_NAME: Readonly<Record<number, string>> = {
  get 1() { return $t('wd.schadenfallAkte.regen'); }, get 3() { return $t('wd.schadenfallAkte.gefrierenderRegen'); }, get 5() { return $t('wd.schadenfallAkte.schneeTrocken'); }, get 6() { return $t('wd.schadenfallAkte.schneeNass'); }, get 7() { return $t('wd.schadenfallAkte.schneeregen'); }, get 8() { return $t('wd.schadenfallAkte.eiskoerner'); }, get 9() { return $t('wd.schadenfallAkte.graupel'); }, get 10() { return $t('wd.schadenfallAkte.hagel'); },
  get 11() { return $t('wd.schadenfallAkte.niesel'); }, get 12() { return $t('wd.schadenfallAkte.gefrierenderNiesel'); }, get 193() { return $t('wd.schadenfallAkte.schneeFeucht'); }, get 201() { return $t('wd.schadenfallAkte.zeitweiseRegen'); }, get 205() { return $t('wd.schadenfallAkte.zeitweiseSchnee'); }, get 206() { return $t('wd.schadenfallAkte.zeitweiseSchnee'); },
  get 207() { return $t('wd.schadenfallAkte.zeitweiseSchneeregen'); }, get 213() { return $t('wd.schadenfallAkte.zeitweiseSchneeNass'); },
};
const PT_GRUPPE: Readonly<Record<number, Gruppe>> = {
  1: 'regen', 3: 'gefrierend', 5: 'schnee', 6: 'schnee', 7: 'schneeregen', 8: 'graupel', 9: 'graupel', 10: 'graupel', 11: 'regen', 12: 'gefrierend',
  193: 'schnee', 201: 'regen', 205: 'schnee', 206: 'schnee', 207: 'schneeregen', 213: 'schnee',
};
type Gruppe = 'schnee' | 'schneeregen' | 'regen' | 'gefrierend' | 'graupel';
const GRUPPE_NAME: Record<Gruppe, string> = { get schnee() { return $t('wd.schadenfallAkte.schnee'); }, get schneeregen() { return $t('wd.schadenfallAkte.schneeregen'); }, get regen() { return $t('wd.schadenfallAkte.regen'); }, get gefrierend() { return $t('wd.schadenfallAkte.gefrierenderNiederschlag'); }, get graupel() { return $t('wd.schadenfallAkte.graupel'); } };

/** Wettercode → Gruppe — dieselbe Zuordnung wie WinterDex backend/src/wetter/messung.ts wetterArt (Station 'p' eigene Tabelle) */
function wwGruppe(q: string, ww: number | null): Gruppe | null {
  if (ww === null || !Number.isInteger(ww)) return null;
  if (q === 'p') {
    if (ww === 10 || ww === 11) return 'gefrierend';
    if ([12, 13, 20, 21].includes(ww)) return 'schneeregen';
    if ([14, 15, 16, 22, 23, 24, 25].includes(ww)) return 'schnee';
    if (ww === 17) return 'graupel';
    if ([7, 8, 9, 18, 19].includes(ww)) return 'regen';
    return null;
  }
  if ([56, 57, 66, 67].includes(ww)) return 'gefrierend';
  if ([68, 69, 83, 84].includes(ww)) return 'schneeregen';
  if ((ww >= 70 && ww <= 79) || ww === 85 || ww === 86) return 'schnee';
  if (ww >= 87 && ww <= 90) return 'graupel';
  return null;
}

/** Art der Stunde: GeoSphere-Code, sonst Wettercode, sonst nur „Niederschlag“; trocken bei 0 mm. */
export function stundenArt(s: Pick<AkteStunde, 'mm' | 'pt' | 'ww' | 'q'>): { wort: string; gruppe: Gruppe | null } {
  if (s.pt !== null && PT_NAME[s.pt] && (s.mm ?? 0) > 0) return { wort: PT_NAME[s.pt], gruppe: PT_GRUPPE[s.pt] ?? null };
  const g = wwGruppe(s.q, s.ww);
  if (g && (s.mm === null || s.mm > 0)) return { wort: GRUPPE_NAME[g], gruppe: g };
  if (s.mm !== null && s.mm > 0) return { wort: $t('wd.schadenfallAkte.niederschlag'), gruppe: 'regen' };
  if (s.mm === 0) return { wort: $t('wd.heuteNachtDaten.trocken'), gruppe: null };
  return { wort: '—', gruppe: null };
}

const EPISODE_NAME: Record<string, string> = { get schnee() { return $t('wd.schadenfallAkte.schnee'); }, get schneeregen() { return $t('wd.schadenfallAkte.schneeregen'); }, get eisregen() { return $t('wd.schadenfallAkte.gefrierenderRegen'); }, get regen() { return $t('wd.schadenfallAkte.regen'); } };
/** Name des Dienstes aus einer Quellen-Kennung ('geosphere', 'geosphere-nowcast', 'dwd', …) — Unbekanntes wörtlich */
export function dienstName(q: string | null | undefined): string {
  const s = (q ?? '').toLowerCase();
  if (s.startsWith('geosphere')) return ANBIETER.geosphere.kurz;
  if (s.startsWith('dwd')) return ANBIETER.dwd.kurz;
  if (s.startsWith('meteoschweiz')) return ANBIETER.meteoschweiz.kurz;
  return q?.trim() || $t('wd.schadenfallAkte.quelleUnbekannt');
}
const WARN_TYP: Record<number, string> = { get 3() { return $t('wd.schadenfallAkte.schnee'); }, get 4() { return $t('wd.schadenfallAkte.glatteis'); } };
const GS_STUFE: Record<number, string> = { get 1() { return $t('wd.schadenfallAkte.gelb'); }, get 2() { return $t('wd.schadenfallAkte.orange'); }, get 3() { return $t('wd.schadenfallAkte.rot'); } };
/** „Glatteis, Stufe Gelb“ — Farben nur bei GeoSphere (deren Stufen 1–3), sonst die Zahl */
export function warnungWort(a: Pick<AkteAmtlich, 'quelle' | 'typ' | 'stufe'>): string {
  const typ = WARN_TYP[a.typ] ?? $t('wd.schadenfallAkte.warnungArt', { typ: a.typ });
  const stufe = a.quelle.toLowerCase().startsWith('geosphere') && GS_STUFE[a.stufe] ? GS_STUFE[a.stufe] : String(a.stufe);
  return $t('wd.schadenfallAkte.stufe', { typ, stufe });
}
const GLAETTE_GEMESSEN = /glätte gemessen/i;

// ---------------------------------------------------------------------------------------------- Zeit

const zwei = (n: number) => String(n).padStart(2, '0');
/** „Do 03.12.2026, 07:40 Uhr“ in der Ortszeit des Betriebs */
export function zeitText(ms: number, tz: string): string {
  const z = ortsTeile(ms, tz);
  return $t('wd.schadenfallAkte.uhr', { wochentag: wochentag(ms, tz), zwei: zwei(z.t), zwei2: zwei(z.mo), j: z.j, uhrzeit: uhrzeit(ms, tz) });
}
/** „Do 03.12., 07:40“ (kurz) */
function zeitKurz(ms: number, tz: string): string {
  const z = ortsTeile(ms, tz);
  return `${wochentag(ms, tz)} ${zwei(z.t)}.${zwei(z.mo)}., ${uhrzeit(ms, tz)}`;
}
/** „1 Std. 48 Min.“ / „35 Min.“ / „2 Tage 3 Std.“ */
export function dauerText(ms: number): string {
  const min = Math.round(Math.abs(ms) / 60_000);
  if (min < 60) return $t('wd.schadenfallAkte.min', { min });
  const std = Math.floor(min / 60);
  const rest = min % 60;
  if (std < 48) return rest ? $t('wd.schadenfallAkte.stdMin', { std, rest }) : $t('wd.schadenfallAkte.std', { std });
  return $t('wd.schadenfallAkte.tageStd', { floor: Math.floor(std / 24), w: std % 24 });
}
/** Wanduhr-Zeitpunkt (Datum JJJJ-MM-TT + Uhrzeit HH:MM) in der Zone des Betriebs → ms; ungültig → null */
export function akteZeitpunkt(datum: string, zeit: string, tz: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datum);
  const u = /^(\d{1,2}):(\d{2})$/.exec(zeit);
  if (!d || !u) return null;
  const [j, mo, t, h, mi] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(u[1]), Number(u[2])];
  if (mo < 1 || mo > 12 || t < 1 || t > 31 || h > 23 || mi > 59) return null;
  const ms = ortsZeit(j, mo, t, h, mi, tz);
  const z = ortsTeile(ms, tz);
  return z.j === j && z.mo === mo && z.t === t ? ms : null; // 31.02. o. Ä. → null
}
/** Prüft den gewählten Zeitpunkt; Text für die Seite oder null */
export function zeitpunktFehler(ms: number | null, jetzt: number): string | null {
  if (ms === null) return $t('wd.schadenfallAkte.bitteDatumUndUhrzeit');
  if (ms > jetzt + STUNDE_MS) return $t('wd.schadenfallAkte.derZeitpunktLiegtIn');
  if (ms < jetzt - 6 * 365 * 86_400_000) return $t('wd.schadenfallAkte.derZeitpunktLiegtMehr');
  return null;
}

// ---------------------------------------------------------------------------------------------- Fahrten

export interface AkteFahrt {
  id: string;
  route_name: string | null;
  started_at: string;
  ended_at: string;
  action: OperationAction;
  grit_material: string | null;
  grit_amount: string | null;
  performer_name: string | null;
  canceled: boolean;
  coverage_pct: number | null;
  entry_hash: string | null;
  /** Objekt gehört zur Strecke */
  geplant: boolean;
  /** nächster Punkt der Spur zum Objekt (Meter, Uhrzeit) — null: keine Spur bzw. Objekt ohne Standort */
  naehe: { m: number; at: string } | null;
  /** Spur nicht geladen (Netz/Server) — dann steht das so da, nicht „keine Spur“ */
  spurFehlt?: boolean;
}

/** Geladene Fahrten der Akte; ohneSpur = Fahrten im Zeitraum, bei denen ohne Spur offen bleibt, ob sie das Objekt betreffen */
export interface AkteFahrten {
  liste: AkteFahrt[];
  ohneSpur: number;
}

const RAD = Math.PI / 180;
function distM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const h = Math.sin(((bLat - aLat) * RAD) / 2) ** 2 + Math.cos(aLat * RAD) * Math.cos(bLat * RAD) * Math.sin(((bLng - aLng) * RAD) / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Nächster Punkt einer Spur ([[lat, lng, sekunde, genauigkeit], …] je Teilstück) zum Objekt — mit Uhrzeit des Punkts */
export function fahrtNaehe(track: Track | null | undefined, startedAt: string, lat: number | null, lng: number | null): { m: number; at: string } | null {
  if (lat === null || lng === null || !Array.isArray(track)) return null;
  const t0 = Date.parse(startedAt);
  let best: { m: number; s: number } | null = null;
  for (const teil of track) {
    for (const p of Array.isArray(teil) ? teil : []) {
      if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number') continue;
      const m = distM(lat, lng, p[0], p[1]);
      if (!best || m < best.m) best = { m, s: typeof p[2] === 'number' ? p[2] : 0 };
    }
  }
  return best && Number.isFinite(t0) ? { m: Math.round(best.m), at: new Date(t0 + best.s * 1000).toISOString() } : null;
}
/** Fahrt gehört in die Akte: Objekt in der Strecke ODER die Spur kam bis FAHRT_NAEHE_M heran */
export const fahrtZumObjekt = (f: Pick<AkteFahrt, 'geplant' | 'naehe'>): boolean => f.geplant || (!!f.naehe && f.naehe.m <= FAHRT_NAEHE_M);

// ---------------------------------------------------------------------------------------------- „Was die Daten zeigen“

export interface AkteEingabe {
  org: Pick<Org, 'name' | 'land' | 'address'>;
  objekt: Pick<Property, 'name' | 'address' | 'customer_name' | 'duty_times'>;
  /** gewählter Zeitpunkt (ms) */
  zeitpunkt: number;
  ops: OperationWithPhotos[];
  /** 'fehler' = nicht ladbar: die Akte sagt das im Kasten und im Abschnitt. Leere Liste = es gibt keine. */
  fahrten: AkteFahrt[] | 'fehler';
  /** so viele weitere Fahrten im Zeitraum, deren Spur nicht geladen werden konnte (Bezug zum Objekt offen) */
  fahrtenOhneSpur?: number;
  /** Wetter-Beleg je Einsatz (wie im Nachweis), 'fehler' = nicht ladbar */
  wetterJe: WetterJe;
  server: AkteServerStand;
  /** „Heute kein Einsatz nötig“ der Leitung im Zeitraum (graue Zeilen, keinEinsatz.ts) — null/fehlt: Server ohne Teil 2 */
  lagen?: LageZeile[] | 'fehler' | null;
  /** Erstellt am (ms) */
  erstellt: number;
}

/** Räumzeit des Wochentags aus duty_times (Mo–Fr / Sa / So) — nur was hinterlegt ist */
export function raeumzeitAm(duty: Property['duty_times'] | null | undefined, ms: number, tz: string): string | null {
  const wt = wochentagNr(ms, tz);
  const k = wt === 6 ? 'sa' : wt === 0 ? 'so' : 'mo_fr';
  const v = duty?.[k];
  return typeof v === 'string' && v.trim() ? v.trim().replace(/\s*-\s*/, '–') : null;
}

const gleicheZeit = (a: string | null, b: string | null) => (a ?? '').replace(/[\s–-]+/g, '-') === (b ?? '').replace(/[\s–-]+/g, '-');

/**
 * Satz zur hinterlegten Räumzeit. Montag bis Samstag steht die Zeit für Sonn- und Feiertage dabei, wenn sie anders ist: Ob der
 * Tag ein Feiertag war, rechnet die Akte nicht aus, sie nennt beide. Fehlt eine der zwei Zeiten, steht auch das da.
 */
export function raeumzeitSatz(duty: Property['duty_times'] | null | undefined, ms: number, tz: string): string {
  const tag = wochentag(ms, tz);
  const rz = raeumzeitAm(duty, ms, tz);
  const so = typeof duty?.so === 'string' ? duty.so.trim().replace(/\s*-\s*/, '–') : '';
  if (wochentagNr(ms, tz) !== 0 && !gleicheZeit(rz, so)) {
    if (!rz) return $t('wd.schadenfallAkte.raeumzeitNurFeiertag', { wochentag: tag, feier: so });
    return so ? $t('wd.schadenfallAkte.raeumzeitUndFeiertag', { wochentag: tag, rz, feier: so }) : $t('wd.schadenfallAkte.raeumzeitFeiertagFehlt', { wochentag: tag, rz });
  }
  return rz ? $t('wd.schadenfallAkte.hinterlegteRaeumzeitFuerUhr', { wochentag: tag, rz }) : $t('wd.schadenfallAkte.raeumzeitFuerNichtHinterlegt', { wochentag: tag });
}

const opZeile = (o: OperationWithPhotos, tz: string) =>
  $t('wd.schadenfallAkte.uhr2', { zeitKurz: zeitKurz(Date.parse(o.started_at), tz), w: ACTION_LABELS[o.action] ?? o.action, w2: o.grit_material ? `, ${gritLabel(o.grit_material, o.grit_amount)}` : '', w3: o.performer_name ? `, ${o.performer_name}` : '' });

/** Was sich zu den Fahrten nicht laden ließ — im Kasten und im Abschnitt derselbe Satz */
function fahrtenLuecken(e: Pick<AkteEingabe, 'fahrten' | 'fahrtenOhneSpur'>): string[] {
  if (e.fahrten === 'fehler') return [$t('wd.schadenfallAkte.fahrtenNichtGeladen')];
  return e.fahrtenOhneSpur ? [$t('wd.schadenfallAkte.spurenNichtGeladen', { n: e.fahrtenOhneSpur })] : [];
}

/**
 * Der Kasten oben: ein Satz zu den Einsätzen + Tatsachen-Punkte mit Uhrzeit. Nur, was gespeichert ist — fehlt etwas, steht
 * das so da. Keine Bewertung, keine Schlussfolgerung.
 */
export function akteKern(e: AkteEingabe): { satz: string; punkte: string[] } {
  const tz = betriebsZone(e.org);
  const Z = e.zeitpunkt;
  const gueltig = e.ops.filter((o) => !o.canceled).sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const vor = gueltig.filter((o) => Date.parse(o.started_at) <= Z);
  const nach = gueltig.filter((o) => Date.parse(o.started_at) > Z);
  const letzter = vor.at(-1);
  const erster = nach[0];
  let satz: string;
  if (!gueltig.length) satz = $t('wd.schadenfallAkte.imZeitraum24Stunden');
  else if (letzter)
    satz = $t('wd.schadenfallAkte.letzterDokumentierterEinsatzVor', { opZeile: opZeile(letzter, tz), dauerText: dauerText(Z - Date.parse(letzter.started_at)) });
  else satz = $t('wd.schadenfallAkte.inDen24Stunden');

  const punkte: string[] = [];
  const storno = e.ops.length - gueltig.length;
  punkte.push(
    $t('wd.schadenfallAkte.einsaetzeImZeitraumDavor', { length: gueltig.length, length2: vor.length, length3: nach.length, w: storno ? $t('wd.schadenfallAkte.zusaetzlichStornierteGekennzeich', { storno, w: storno === 1 ? $t('wd.schadenfallAkte.rEintrag') : $t('wd.schadenfallAkte.eintraege', { '#': storno }) }) : '' }),
  );
  if (erster) punkte.push($t('wd.schadenfallAkte.ersterDokumentierterEinsatzNach', { opZeile: opZeile(erster, tz), dauerText: dauerText(Date.parse(erster.started_at) - Z) }));
  const fahrten = e.fahrten === 'fehler' ? [] : e.fahrten.filter((f) => !f.canceled);
  if (fahrten.length) {
    const vorbei = fahrten.filter((f) => f.naehe && Date.parse(f.naehe.at) <= Z).sort((a, b) => Date.parse(a.naehe!.at) - Date.parse(b.naehe!.at)).at(-1);
    punkte.push(
      $t('wd.schadenfallAkte.fahrtenMitBezugZum', { length: fahrten.length, w: vorbei?.naehe ? $t('wd.schadenfallAkte.zuletztVorDemZeitpunkt', { zeitKurz: zeitKurz(Date.parse(vorbei.naehe.at), tz), w: vorbei.route_name ?? $t('wd.schadenfallAkte.freieFahrt'), m: laengeWert(vorbei.naehe.m) }) : '' }),
    );
  }
  punkte.push(...fahrtenLuecken(e));
  // Einschätzung der Leitung „kein Einsatz nötig“ (kein Besuch vor Ort) — die letzte davor, sonst die erste danach
  if (e.lagen === 'fehler') punkte.push($t('wd.report.einschaetzungenDerLeitungKein2'));
  const lagen = Array.isArray(e.lagen) ? [...e.lagen].sort((a, b) => a.ms - b.ms) : [];
  const lVor = lagen.filter((l) => l.ms <= Z).at(-1);
  const lNach = lagen.find((l) => l.ms > Z);
  if (lVor || lNach) {
    const l = (lVor ?? lNach)!;
    punkte.push(
      $t('wd.schadenfallAkte.einschaetzungDerLeitungKein', { w: lVor ? $t('wd.schadenfallAkte.vor') : $t('wd.schadenfallAkte.nach'), zeitKurz: zeitKurz(l.ms, tz), wer: l.wer, dauerText: dauerText(Math.abs(Z - l.ms)), w2: lVor ? $t('wd.schadenfallAkte.vorher') : $t('wd.schadenfallAkte.danach') }),
    );
  }
  punkte.push(raeumzeitSatz(e.objekt.duty_times, Z, tz));

  if (e.server.art === 'ok') {
    const w = e.server.d.wetter;
    if (w && w.stunden.length) {
      const h = w.stunden.find((s) => s.ts * 1000 <= Z && Z < s.ts * 1000 + STUNDE_MS);
      if (h) {
        const her = HERKUNFT[h.q];
        punkte.push(
          $t('wd.schadenfallAkte.stundeDesZeitpunktsUhr', { uhrzeit: uhrzeit(h.ts * 1000, tz), uhrzeit2: uhrzeit(h.ts * 1000 + STUNDE_MS, tz), gradText: gradText(h.t), gradText2: gradText(h.td), mmText: mmText(h.mm), w: her ? ` (${her.gemessen ? $t('wd.schadenfallAkte.gemessen') : $t('wd.schadenfallAkte.berechnet')}, ${her.kurz})` : '' }),
        );
      }
      const davor = w.stunden.filter((s) => s.ts * 1000 < Z && s.ts * 1000 >= Z - FENSTER_MS);
      const kalt = davor.filter((s) => s.t !== null).sort((a, b) => a.t! - b.t! || a.ts - b.ts)[0];
      if (kalt) punkte.push($t('wd.schadenfallAkte.tiefsteTemperaturInDen', { gradText: gradText(kalt.t), zeitKurz: zeitKurz(kalt.ts * 1000, tz) }));
      const nass = davor.filter((s) => (s.mm ?? 0) > 0);
      if (nass.length) {
        const l = nass.at(-1)!;
        const summe = nass.reduce((t, s) => t + (s.mm ?? 0), 0);
        punkte.push(
          $t('wd.schadenfallAkte.niederschlagInDen24', { mmText: mmText(summe), zeitKurz: zeitKurz(l.ts * 1000, tz), uhrzeit: uhrzeit(l.ts * 1000 + STUNDE_MS, tz), wort: stundenArt(l).wort }),
        );
      } else if (davor.length) punkte.push($t('wd.schadenfallAkte.niederschlagInDen242'));
    }
    if (w && w.zelle && (w.land === 'AT' || w.amtlich.length)) {
      const z = w.amtlich.filter((a) => Date.parse(a.beginn) <= Z && Z < Date.parse(a.ende));
      punkte.push(
        z.length
          ? `${z.length > 1 ? $t('wd.schadenfallAkte.zumZeitpunktGueltigeAmtliche', { '#': z.length }) : $t('wd.schadenfallAkte.zumZeitpunktGueltigeAmtliche2')}: ${z.map((a) => $t('wd.schadenfallAkte.quelle', { warnungWort: warnungWort(a), dienstName: dienstName(a.quelle) })).join('; ')}.`
          : $t('wd.schadenfallAkte.zumZeitpunktWarKeine'),
      );
    }
    const m = e.server.d.mitteilungen;
    const mVor = m.filter((x) => Date.parse(x.zeit) <= Z);
    const gem = mVor.filter((x) => GLAETTE_GEMESSEN.test(`${x.titel} ${x.text}`)).at(-1);
    punkte.push(
      m.length
        ? $t('wd.schadenfallAkte.winterdexMitteilungenAnDen', { length: m.length, w: mVor.length ? $t('wd.schadenfallAkte.zuletztVorDemZeitpunkt2', { zeitKurz: zeitKurz(Date.parse(mVor.at(-1)!.zeit), tz), artWort: artWort(mVor.at(-1)!.kart) }) : '', w2: gem ? $t('wd.schadenfallAkte.glaetteGemessenGemeldetUm', { zeitKurz: zeitKurz(Date.parse(gem.zeit), tz) }) : '' })
        : $t('wd.schadenfallAkte.winterdexMitteilungenAnDen2'),
    );
  } else punkte.push($t('wd.schadenfallAkte.wetterverlaufDerZelleAmtliche'));
  return { satz, punkte };
}

const artWort = (k: string) => ART_NAME[k] ?? k;
export const gradText = (t: number | null | undefined): string => (typeof t === 'number' ? `${fmtNum(t)} °C` : '—');
export function mmText(v: number | null | undefined): string {
  if (typeof v !== 'number') return '—';
  if (v === 0) return '0';
  if (v < 0.05) return '< 0,1';
  return fmtNum(v);
}

// ---------------------------------------------------------------------------------------------- PDF (HTML)

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const FARBE: Record<Gruppe, string> = { schnee: '#1D4ED8', schneeregen: '#60A5FA', regen: '#1D4ED8', gefrierend: '#7C3AED', graupel: '#0EA5E9' };
const STUFE_FARBE: Record<number, string> = { 1: '#FACC15', 2: '#F97316', 3: '#DC2626' };

/**
 * Zeitleiste über 48 Stunden: Warn-Band, Niederschlag je Stunde, Temperatur (tiefster Wert je Stunde) mit 0-°C-Linie,
 * Einsätze (grün), Fahrten am Objekt (grün umrandet), Mitteilungen (orange), Zeitpunkt (rote Linie).
 */
export function akteZeitleisteSvg(e: AkteEingabe): string {
  const tz = betriebsZone(e.org);
  const von = e.zeitpunkt - FENSTER_MS;
  const bis = e.zeitpunkt + FENSTER_MS;
  const W = 720;
  const L = 34;
  const R = W - 8;
  const x = (ms: number) => L + ((Math.min(Math.max(ms, von), bis) - von) / (bis - von)) * (R - L);
  const w = e.server.art === 'ok' ? e.server.d.wetter : null;
  const stunden = w?.stunden ?? [];
  const mitTemp = stunden.some((s) => s.t !== null);
  const teile: string[] = [];
  teile.push(
    '<defs><pattern id="ak-schraffur" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill="#1D4ED8"/></pattern>' +
      '<pattern id="ak-schraffur-eis" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="4" fill="#7C3AED"/></pattern></defs>',
  );
  teile.push(`<rect x="0" y="0" width="${W}" height="100%" fill="#ffffff"/>`);
  // Warn-Band
  const yW = 4;
  teile.push(`<text x="${L - 4}" y="${yW + 8}" font-size="8.5" fill="#51606f" text-anchor="end">${$t('wd.schadenfallAkte.warn')}</text>`);
  for (const a of w?.amtlich ?? []) {
    const a0 = x(Date.parse(a.beginn));
    const a1 = x(Date.parse(a.ende));
    if (a1 - a0 < 0.5) continue;
    teile.push(`<rect x="${a0.toFixed(1)}" y="${yW}" width="${(a1 - a0).toFixed(1)}" height="9" rx="2" fill="${STUFE_FARBE[a.stufe] ?? '#FACC15'}" opacity="0.85"><title>${esc(`${warnungWort(a)} · ${dienstName(a.quelle)}`)}</title></rect>`);
  }
  // Niederschlag
  const yN0 = 20;
  const yN1 = 66;
  const maxMm = Math.max(1, ...stunden.map((s) => s.mm ?? 0));
  teile.push(`<text x="${L - 4}" y="${yN0 + 8}" font-size="8.5" fill="#51606f" text-anchor="end">${esc(fmtNum(maxMm))} mm</text>`);
  teile.push(`<line x1="${L}" y1="${yN1}" x2="${R}" y2="${yN1}" stroke="#9CA5AD" stroke-width="1"/>`);
  for (const s of stunden) {
    if ((s.mm ?? 0) <= 0) continue;
    const art = stundenArt(s);
    const g = art.gruppe ?? 'regen';
    const a0 = x(s.ts * 1000);
    const a1 = x(s.ts * 1000 + STUNDE_MS);
    const h = Math.max(2, ((s.mm ?? 0) / maxMm) * (yN1 - yN0));
    const fill = g === 'regen' ? 'url(#ak-schraffur)' : g === 'gefrierend' ? 'url(#ak-schraffur-eis)' : FARBE[g];
    teile.push(
      `<rect x="${(a0 + 0.4).toFixed(1)}" y="${(yN1 - h).toFixed(1)}" width="${Math.max(1, a1 - a0 - 0.8).toFixed(1)}" height="${h.toFixed(1)}" fill="${fill}" stroke="${FARBE[g]}" stroke-width="0.6"><title>${esc(`${uhrzeit(s.ts * 1000, tz)}: ${art.wort}, ${mmText(s.mm)} mm`)}</title></rect>`,
    );
  }
  // Temperatur
  const yT0 = 74;
  const yT1 = 128;
  if (mitTemp) {
    const ts = stunden.filter((s) => s.t !== null).map((s) => s.t!);
    const lo = Math.floor(Math.min(0, ...ts) - 1);
    const hi = Math.ceil(Math.max(0, ...ts) + 1);
    const y = (t: number) => yT1 - ((t - lo) / (hi - lo)) * (yT1 - yT0);
    teile.push(`<line x1="${L}" y1="${y(0).toFixed(1)}" x2="${R}" y2="${y(0).toFixed(1)}" stroke="#7C3AED" stroke-width="0.8" stroke-dasharray="3 2"/>`);
    teile.push(`<text x="${L - 4}" y="${(y(0) + 3).toFixed(1)}" font-size="8.5" fill="#7C3AED" text-anchor="end">0 °C</text>`);
    teile.push(`<text x="${L - 4}" y="${(yT0 + 6).toFixed(1)}" font-size="8.5" fill="#51606f" text-anchor="end">${hi} °C</text>`);
    teile.push(`<text x="${L - 4}" y="${yT1.toFixed(1)}" font-size="8.5" fill="#51606f" text-anchor="end">${lo} °C</text>`);
    // Linie mit Lücken (fehlende Stunden unterbrechen die Linie)
    let pfad = '';
    let vorher: number | null = null;
    for (const s of stunden) {
      if (s.t === null) {
        vorher = null;
        continue;
      }
      const px = x(s.ts * 1000 + STUNDE_MS / 2);
      pfad += `${vorher !== null && s.ts - vorher <= 3600 ? 'L' : 'M'}${px.toFixed(1)} ${y(s.t).toFixed(1)} `;
      vorher = s.ts;
    }
    teile.push(`<path d="${pfad.trim()}" fill="none" stroke="#0C1B2A" stroke-width="1.6" stroke-linejoin="round"/>`);
  } else {
    teile.push(`<text x="${(L + R) / 2}" y="${(yT0 + yT1) / 2}" font-size="10" fill="#8a97a3" text-anchor="middle">${$t('wd.schadenfallAkte.temperaturKeineStundenwerteIn')}</text>`);
  }
  // Einsätze, Fahrten, Mitteilungen
  const yE = 136;
  teile.push(`<text x="${L - 4}" y="${yE + 7}" font-size="8.5" fill="#51606f" text-anchor="end">${$t('wd.schadenfallAkte.eins')}</text>`);
  for (const o of e.ops) {
    const a0 = x(Date.parse(o.started_at));
    const a1 = o.ended_at ? x(Date.parse(o.ended_at)) : a0 + 3;
    teile.push(`<rect x="${a0.toFixed(1)}" y="${yE}" width="${Math.max(3, a1 - a0).toFixed(1)}" height="8" rx="2" fill="${o.canceled ? '#CBD5E1' : '#16A34A'}"><title>${esc(`${uhrzeit(Date.parse(o.started_at), tz)} ${ACTION_LABELS[o.action] ?? ''}${o.canceled ? ' (storniert)' : ''}`)}</title></rect>`);
  }
  for (const f of (e.fahrten === 'fehler' ? [] : e.fahrten).filter((f) => !f.canceled)) {
    const a0 = x(Date.parse(f.started_at));
    const a1 = x(Date.parse(f.ended_at));
    teile.push(`<rect x="${a0.toFixed(1)}" y="${yE + 10}" width="${Math.max(3, a1 - a0).toFixed(1)}" height="6" rx="2" fill="#ffffff" stroke="#16A34A" stroke-width="1.2"/>`);
    if (f.naehe) teile.push(`<circle cx="${x(Date.parse(f.naehe.at)).toFixed(1)}" cy="${yE + 13}" r="2.6" fill="#16A34A"><title>${esc($t('wd.schadenfallAkte.caMVomObjekt', { uhrzeit: uhrzeit(Date.parse(f.naehe.at), tz), m: laengeWert(f.naehe.m) }))}</title></circle>`);
  }
  const yM = 156;
  for (const m of e.server.art === 'ok' ? e.server.d.mitteilungen : []) {
    const px = x(Date.parse(m.zeit));
    teile.push(`<path d="M${px.toFixed(1)} ${yM} l-3.5 6 h7 z" fill="#EA580C"><title>${esc(`${uhrzeit(Date.parse(m.zeit), tz)} ${artWort(m.kart)}`)}</title></path>`);
  }
  // Achse: Stunden alle 3 Std. beschriftet, Mitternacht mit Tag
  const yA = 168;
  teile.push(`<line x1="${L}" y1="${yA}" x2="${R}" y2="${yA}" stroke="#9CA5AD" stroke-width="1"/>`);
  for (let t = Math.ceil(von / STUNDE_MS) * STUNDE_MS; t <= bis; t += STUNDE_MS) {
    const px = x(t);
    const h = ortsTeile(t, tz).h;
    teile.push(`<line x1="${px.toFixed(1)}" y1="${yA}" x2="${px.toFixed(1)}" y2="${yA + (h === 0 ? 7 : 3)}" stroke="#9CA5AD" stroke-width="${h === 0 ? 1.2 : 1}"/>`);
    if (h % 3 === 0 && h !== 0) teile.push(`<text x="${px.toFixed(1)}" y="${yA + 12}" font-size="8.5" fill="#51606f" text-anchor="middle">${zwei(h)}</text>`);
    if (h === 0) teile.push(`<text x="${(px + 2).toFixed(1)}" y="${yA + 21}" font-size="8.5" fill="#16202b">${esc(`${wochentag(t, tz)} ${fmtDate(new Date(t).toISOString(), tz).slice(0, 6)}`)}</text>`);
  }
  // Zeitpunkt
  const pz = x(e.zeitpunkt);
  teile.push(`<line x1="${pz.toFixed(1)}" y1="2" x2="${pz.toFixed(1)}" y2="${yA}" stroke="#DC2626" stroke-width="1.6"/>`);
  teile.push(`<text x="${(pz + 3).toFixed(1)}" y="${yN0 + 4}" font-size="9" font-weight="700" fill="#DC2626">${$t('wd.schadenfallAkte.zeitpunkt', { esc: esc(uhrzeit(e.zeitpunkt, tz)) })}</text>`);
  // Legende
  const yL = 198;
  const leg = [
    ['#1D4ED8', $t('wd.schadenfallAkte.schnee'), false],
    ['url(#ak-schraffur)', $t('wd.schadenfallAkte.regen'), true],
    ['url(#ak-schraffur-eis)', 'gefrierend', true],
    ['#16A34A', $t('wd.schadenfallAkte.einsatz'), false],
  ] as const;
  let lx = L;
  for (const [f, wort] of leg) {
    teile.push(`<rect x="${lx}" y="${yL - 7}" width="9" height="7" fill="${f}" stroke="#51606f" stroke-width="0.4"/><text x="${lx + 12}" y="${yL}" font-size="8.5" fill="#51606f">${wort}</text>`);
    lx += 14 + wort.length * 5.2 + 8;
  }
  teile.push(`<rect x="${lx}" y="${yL - 6}" width="12" height="6" rx="2" fill="#fff" stroke="#16A34A" stroke-width="1.2"/><text x="${lx + 15}" y="${yL}" font-size="8.5" fill="#51606f">${$t('wd.schadenfallAkte.fahrtPunktAmNaechsten')}</text>`);
  lx += 150;
  teile.push(`<path d="M${lx + 4} ${yL - 7} l-3.5 6 h7 z" fill="#EA580C"/><text x="${lx + 11}" y="${yL}" font-size="8.5" fill="#51606f">${$t('wd.schadenfallAkte.mitteilung')}</text>`);
  lx += 66;
  teile.push(`<rect x="${lx}" y="${yL - 7}" width="9" height="7" fill="#FACC15"/><text x="${lx + 12}" y="${yL}" font-size="8.5" fill="#51606f">${$t('wd.schadenfallAkte.amtlWarnung')}</text>`);
  if (mitTemp) teile.push(`<text x="${R}" y="${yL}" font-size="8.5" fill="#51606f" text-anchor="end">${$t('wd.schadenfallAkte.linieTiefsteTemperaturJe')}</text>`);
  const H = 204;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc($t('wd.schadenfallAkte.zeitleiste48StundenUm'))}"><title>${$t('wd.schadenfallAkte.zeitleiste48StundenUm')}</title>${teile.join('')}</svg>`;
}

function stundenTabelle(stunden: AkteStunde[], Z: number, tz: string, kopf: string): string {
  const zeilen = stunden
    .map((s) => {
      const ms = s.ts * 1000;
      const hier = ms <= Z && Z < ms + STUNDE_MS;
      const her = HERKUNFT[s.q];
      return `<tr${hier ? ' class="ak-z"' : ''}><td>${esc(`${wochentag(ms, tz)} ${uhrzeit(ms, tz)}`)}</td><td class="r">${s.t === null ? '—' : esc(fmtNum(s.t))}</td><td class="r">${s.td === null ? '—' : esc(fmtNum(s.td))}</td><td class="r">${esc(mmText(s.mm))}</td><td>${esc(stundenArt(s).wort)}</td><td>${esc(her?.kurz ?? s.q)}</td></tr>`;
    })
    .join('');
  return `<table class="ak-std"><thead><tr><th colspan="6">${esc(kopf)}</th></tr><tr><th>${$t('wd.schadenfallAkte.stundeAb')}</th><th>°C</th><th>${$t('wd.schadenfallAkte.taupkt')}</th><th>mm</th><th>${$t('wd.schadenfallAkte.art')}</th><th>${$t('wd.schadenfallAkte.herkunft')}</th></tr></thead><tbody>${zeilen || `<tr><td colspan="6">${$t('wd.schadenfallAkte.keineStundenwerte')}</td></tr>`}</tbody></table>`;
}

function fahrtenTabelle(fahrten: AkteFahrt[], tz: string): string {
  const zeilen = fahrten
    .map(
      (f) => `<tr class="${f.canceled ? 'canceled' : ''}"><td>${$t('wd.schadenfallAkte.uhr5', { esc: esc(zeitKurz(Date.parse(f.started_at), tz)), esc2: esc(uhrzeit(Date.parse(f.ended_at), tz)), w2: f.entry_hash ? `<br><span class="small mono">${$t('wd.schadenfallAkte.pruefcode', { esc: esc(f.entry_hash.slice(0, 12)) })}</span>` : '' })}</td>
        <td>${esc(f.route_name ?? $t('wd.schadenfallAkte.freieFahrt'))}${f.geplant ? `<div class="small">${$t('wd.schadenfallAkte.objektGehoertZurStrecke')}</div>` : ''}</td>
        <td>${f.canceled ? `<s>${esc(ACTION_LABELS[f.action] ?? '')}</s><br><b>${$t('wd.schadenfallAkte.storniert')}</b>` : esc(ACTION_LABELS[f.action] ?? '')}</td>
        <td>${esc(gritLabel(f.grit_material, f.grit_amount))}</td>
        <td>${f.naehe ? $t('wd.schadenfallAkte.caMUmUhr', { m: laengeWert(f.naehe.m), esc: esc(uhrzeit(Date.parse(f.naehe.at), tz)) }) : f.spurFehlt ? $t('wd.schadenfallAkte.spurNichtGeladen') : $t('wd.schadenfallAkte.keineSpurBzwObjekt')}</td>
        <td>${fmtPct(f.coverage_pct)}</td>
        <td>${esc(f.performer_name ?? '—')}</td></tr>`,
    )
    .join('');
  return `<table><thead><tr><th>${$t('wd.schadenfallAkte.datumUhrzeit')}</th><th>${$t('wd.schadenfallAkte.strecke')}</th><th>${$t('wd.schadenfallAkte.massnahme')}</th><th>${$t('wd.schadenfallAkte.streumittel')}</th><th>${$t('wd.schadenfallAkte.naechsterPunktZumObjekt')}</th><th>${$t('wd.schadenfallAkte.streckeAbgedeckt')}</th><th>${$t('wd.schadenfallAkte.dokumentiertVon')}</th></tr></thead><tbody>${zeilen}</tbody></table>`;
}

/** Wetter-Teil der Akte (Zelle, Zeitleiste kommt separat): Stunden, Tage, Episoden, amtlich, Quellen — oder der ehrliche Grund */
function wetterTeil(e: AkteEingabe, tz: string): string {
  const s = e.server;
  if (s.art === 'fehlt' || s.art === 'fehler' || s.art === 'abgelehnt')
    return `<p class="small">${$t('wd.schadenfallAkte.wetterverlaufDerZelleAmtliche')}</p>`;
  const w = s.d.wetter;
  if (!w) return `<p class="small">${$t('wd.schadenfallAkte.wetterverlaufDerZelleUnd')}</p>`;
  if (!w.zelle) return `<p class="small">${$t('wd.schadenfallAkte.fuerDasObjektIst')}</p>`;
  const Z = e.zeitpunkt;
  const teile: string[] = [];
  const ort = [w.gemeinde, w.ortName].filter(Boolean).join(', ');
  teile.push(
    `<p class="meta">${$t('wd.schadenfallAkte.wetterzelleErmitteltAusRaster', { esc: esc(w.zelle), w: ort ? ` (${esc(ort)})` : '', w2: w.ort === 'objekt' ? $t('wd.schadenfallAkte.denKoordinatenDesObjekts') : $t('wd.schadenfallAkte.demWarnOrtDes') })}</p>`,
  );
  // DWD-Verlauf (Server ab 16.12.2026): Orte in Deutschland ab dem DWD-Start der Zelle nur DWD, davor die bis dahin
  // gespeicherten Werte mit ihrer Quelle — der Wechsel wird immer genannt, wenn das Fenster ihn berührt
  const dwdAb = w.dwdAb ? Date.parse(w.dwdAb) : null;
  const nurDwdZeit = dwdAb !== null && Z - 86_400_000 >= dwdAb;
  if (dwdAb !== null)
    teile.push(
      nurDwdZeit
        ? `<p class="small">${$t('wd.schadenfallAkte.alleWetterwerteDieserAkte')}</p>`
        : `<p class="small">${$t('wd.schadenfallAkte.quellenwechselFuerDiesenOrt', { esc: esc(zeitKurz(dwdAb, tz)), STUNDEN_TAGE })}</p>`,
    );
  if (w.stunden.length) {
    const vor = w.stunden.filter((x) => x.ts * 1000 + STUNDE_MS <= Z);
    const ab = w.stunden.filter((x) => x.ts * 1000 + STUNDE_MS > Z);
    teile.push(`<div class="ak-zwei">${stundenTabelle(vor, Z, tz, $t('wd.schadenfallAkte.t24StundenDavor'))}${stundenTabelle(ab, Z, tz, $t('wd.schadenfallAkte.abDerStundeDes'))}</div>`);
    const qs = [...new Set(w.stunden.map((x) => x.q))].filter((q) => HERKUNFT[q]);
    teile.push(
      `<p class="small">${$t('wd.schadenfallAkte.cTiefsterWertDer', { join: qs.map((q) => `${esc(HERKUNFT[q].kurz)} = ${esc(HERKUNFT[q].lang)}`).join(' · ') })}</p>`,
    );
  } else {
    const alt = !nurDwdZeit && e.erstellt - Z > STUNDEN_TAGE * 86_400_000;
    teile.push(
      `<p class="small">${$t('wd.schadenfallAkte.stundenwerte', { w: alt ? $t('wd.schadenfallAkte.werdenTageAufbewahrtFuer', { STUNDEN_TAGE }) : $t('wd.schadenfallAkte.fuerDiesenZeitraumNicht') })}</p>`,
    );
  }
  if (w.tage.length)
    teile.push(
      `<h3>${$t('wd.schadenfallAkte.tageswerteDerZelle', { w: dwdAb !== null ? $t('wd.schadenfallAkte.geosphereAustriaBisZum') : '' })}</h3><table><thead><tr><th>${$t('wd.schadenfallAkte.tag')}</th><th>${$t('wd.schadenfallAkte.tiefsteHoechsteTemp')}</th><th>${$t('wd.schadenfallAkte.niederschlag')}</th><th>${$t('wd.schadenfallAkte.neuschneeGeschaetzt')}</th><th>${$t('wd.schadenfallAkte.datenabdeckung')}</th></tr></thead><tbody>${w.tage
        .map(
          (t) =>
            `<tr><td>${esc(t.tag.split('-').reverse().join('.'))}</td><td>${esc(gradText(t.tmin))} / ${esc(gradText(t.tmax))}</td><td>${esc(mmText(t.rr_summe))} mm</td><td>${t.schnee_cm_hi === null || t.schnee_cm_hi === 0 ? '—' : `${esc(fmtNum(t.schnee_cm_lo ?? 0))}–${esc(fmtNum(t.schnee_cm_hi))} cm`}</td><td>${t.abdeckung_pct === null ? '—' : `${Math.round(t.abdeckung_pct)} %`}</td></tr>`,
        )
        .join('')}</tbody></table>`,
    );
  if (w.episoden.length)
    teile.push(
      `<h3>${$t('wd.schadenfallAkte.niederschlagsEpisoden')}</h3><ul class="ak-liste">${w.episoden
        .map(
          (p) => {
            // DWD-Radar (RADOLAN, 10-Min.-Kanten): Uhrzeiten wie im Wetterverlauf auf 15 Min. gerundet und mit „ca.“
            const radar = (p.quelle ?? '') === 'dwd-radolan';
            const zt = (iso: string) => (radar ? $t('wd.schadenfallAkte.ca', { zeitKurz: zeitKurz(Math.round(Date.parse(iso) / 900_000) * 900_000, tz) }) : zeitKurz(Date.parse(iso), tz));
            return `<li><b>${esc(EPISODE_NAME[p.art] ?? p.art)}</b>${$t('wd.schadenfallAkte.quelle2', { esc2: esc(zt(p.beginn)), w: p.ende ? $t('wd.schadenfallAkte.uhr3', { esc: esc(zt(p.ende)), w: p.ende_bestaetigt ? '' : $t('wd.schadenfallAkte.endeNichtBestaetigt') }) : $t('wd.schadenfallAkte.endeNichtGespeichert'), w2: p.menge_mm !== null ? ` · ${esc(mmText(p.menge_mm))} mm` : '', w3: p.schnee_cm_hi ? $t('wd.schadenfallAkte.caCmSchneeGeschaetzt', { esc: esc(fmtNum(p.schnee_cm_lo ?? 0)), esc2: esc(fmtNum(p.schnee_cm_hi)) }) : '', w4: radar ? $t('wd.schadenfallAkte.deutscherWetterdienstRadarRadola', { w: p.grob ? $t('wd.schadenfallAkte.nurStundengenau') : '' }) : esc(dienstName(p.quelle)) })}</li>`;
          },
        )
        .join('')}</ul>`,
    );
  teile.push(`<h3>${$t('wd.schadenfallAkte.amtlicheWarnungen')}</h3>`);
  if (w.amtlich.length)
    teile.push(
      `<table><thead><tr><th>${$t('wd.schadenfallAkte.quelle3')}</th><th>${$t('wd.schadenfallAkte.warnung')}</th><th>${$t('wd.schadenfallAkte.gueltig')}</th><th>${$t('wd.schadenfallAkte.gespeichertSeit')}</th><th>${$t('wd.schadenfallAkte.wortlaut')}</th></tr></thead><tbody>${w.amtlich
        .map((a) => {
          const gilt = Date.parse(a.beginn) <= Z && Z < Date.parse(a.ende);
          return `<tr${gilt ? ' class="ak-z"' : ''}><td><b>${esc(dienstName(a.quelle))}</b></td><td>${esc(warnungWort(a))}${gilt ? `<div class="small"><b>${$t('wd.schadenfallAkte.zumZeitpunktGueltig')}</b></div>` : ''}</td><td>${$t('wd.schadenfallAkte.uhr6', { esc3: esc(zeitKurz(Date.parse(a.beginn), tz)), esc4: esc(zeitKurz(Date.parse(a.ende), tz)) })}</td><td>${a.erstmals_at ? esc(zeitKurz(Date.parse(a.erstmals_at), tz)) + $t('wd.schadenfallAkte.uhr4') : '—'}</td><td class="small">${esc(a.text ?? '—')}</td></tr>`;
        })
        .join('')}</tbody></table>`,
    );
  else if (w.land === 'AT') teile.push(`<p class="small">${$t('wd.schadenfallAkte.fuerDieGemeindeDer')}</p>`);
  else teile.push(`<p class="small">${$t('wd.schadenfallAkte.fuerDiesenStandortSpeichert')}</p>`);
  // Quellen (Lizenz CC BY 4.0) — nur die enthaltenen Dienste
  const dienste = new Set<WetterAnbieter>();
  for (const x of w.stunden) if (HERKUNFT[x.q]) dienste.add(HERKUNFT[x.q].anbieter);
  for (const p of w.episoden) if ((p.quelle ?? '').startsWith('geosphere')) dienste.add('geosphere');
  for (const p of w.episoden) if ((p.quelle ?? '').startsWith('dwd')) dienste.add('dwd');
  for (const a of w.amtlich) if (a.quelle.startsWith('geosphere')) dienste.add('geosphere');
  if (w.tage.length && (w.land === 'AT' || w.zone === 'DE_S' || dwdAb !== null)) dienste.add('geosphere');
  if (dienste.size)
    teile.push(`<p class="small">${[...dienste].map((d) => ANBIETER[d].html).join(' · ')}. ${esc(NICHT_BETEILIGT)}</p>`);
  return teile.join('\n');
}

function mitteilungenTeil(e: AkteEingabe, tz: string): string {
  if (e.server.art !== 'ok') return '';
  const m = e.server.d.mitteilungen;
  const alt = e.erstellt - e.zeitpunkt > MITTEILUNGEN_MONATE * 31 * 86_400_000;
  if (!m.length)
    return `<p class="small">${$t('wd.schadenfallAkte.imZeitraumWurdeKeine', { w: alt ? $t('wd.schadenfallAkte.mitteilungenWerdenMonateAufbewah', { MITTEILUNGEN_MONATE }) : '' })}</p>`;
  return `<table><thead><tr><th>${$t('wd.schadenfallAkte.gesendet')}</th><th>${$t('wd.schadenfallAkte.art')}</th><th>${$t('wd.schadenfallAkte.mitteilungWortlaut')}</th></tr></thead><tbody>${m
    .map((x) => {
      const ms = Date.parse(x.zeit);
      const gem = GLAETTE_GEMESSEN.test(`${x.titel} ${x.text}`);
      return `<tr${ms <= e.zeitpunkt && e.zeitpunkt - ms < STUNDE_MS ? ' class="ak-z"' : ''}><td>${$t('wd.schadenfallAkte.uhr7', { esc: esc(zeitKurz(ms, tz)) })}<div class="small">${esc(ms <= e.zeitpunkt ? `${dauerText(e.zeitpunkt - ms)} vorher` : `${dauerText(ms - e.zeitpunkt)} danach`)}</div></td><td>${esc(artWort(x.kart))}${gem ? `<div class="small"><b>${$t('wd.schadenfallAkte.glaetteGemessen')}</b></div>` : ''}</td><td><b>${esc(x.titel)}</b>${x.text ? `<div>${esc(x.text)}</div>` : ''}</td></tr>`;
    })
    .join('')}</tbody></table><p class="small">${$t('wd.schadenfallAkte.mitteilungenDerAppAn')}</p>`;
}

/** Das PDF (HTML für den Druckdialog) — gleiche Optik wie der Winterdienst-Nachweis (report.ts). */
export function buildAkteHtml(...a: Parameters<typeof akteHtmlBauen>): string {
  return imBericht(a[0].org, () => akteHtmlBauen(...a));
}
function akteHtmlBauen(e: AkteEingabe): string {
  const tz = betriebsZone(e.org);
  const Z = e.zeitpunkt;
  const ops = [...e.ops].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  const vor = ops.filter((o) => Date.parse(o.started_at) <= Z);
  const nach = ops.filter((o) => Date.parse(o.started_at) > Z);
  const kern = akteKern({ ...e, ops });
  const fahrten = e.fahrten === 'fehler' ? [] : e.fahrten;
  const luecken = fahrtenLuecken(e);
  const wetterJe = wetterKarte(e.wetterJe);
  const belege = ops.map((o) => wetterJe?.get(o.id)?.beleg).filter((b): b is WetterBeleg => !!b);
  const fotos = fotoAnhang(ops, tz);
  const lagen = Array.isArray(e.lagen) ? e.lagen : [];
  const opTabelle = (liste: OperationWithPhotos[], lz: LageZeile[]) =>
    liste.length || lz.length ? einsatzTabelle(liste, false, tz, wetterJe, lz) : `<p class="ak-leer">${$t('wd.schadenfallAkte.keinEinsatzDokumentiert')}</p>`;

  return `<!doctype html>
<html lang="${$sprache()}">
<head>
<meta charset="utf-8">
<title>${$t('wd.schadenfallAkte.schadenfallAkte', { esc: esc(e.objekt.name), esc2: esc(zeitText(Z, tz)) })}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #075985; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  h3 { font-size: 12px; margin: 14px 0 6px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #f0f7fc; border-left: 3px solid #0284c7; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9CA5AD; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eaf2f8; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  tr.canceled td { color: #8a97a3; background: #fafbfc; }
  .small { font-size: 10.5px; }
  .mono { font-family: Consolas, monospace; font-size: 10.5px; }
  .photos { display: flex; flex-wrap: wrap; gap: 6px; }
  .photos img { width: 120px; border: 1.5px solid #9CA5AD; border-radius: 4px; }
  .photo-group { break-inside: avoid; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9CA5AD; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  .ak-zeitpunkt { font-size: 13px; margin: 6px 0 4px; }
  .ak-zeitpunkt b { color: #B91C1C; }
  .ak-kern { border: 1.5px solid #0284c7; border-radius: 8px; padding: 10px 14px; margin: 0 0 14px; page-break-inside: avoid; }
  .ak-kern h2 { margin: 0 0 6px; color: #075985; }
  .ak-kern .ak-satz { font-size: 13px; font-weight: 700; margin: 0 0 6px; }
  .ak-kern ul { margin: 0 0 6px; padding-left: 18px; }
  .ak-kern li { margin: 2px 0; }
  .ak-kern .ak-ohne { font-size: 10.5px; color: #51606f; margin: 4px 0 0; }
  .ak-leer { padding: 8px 12px; border: 1.5px dashed #9CA5AD; border-radius: 6px; font-weight: 700; }
  .ak-zeitleiste svg { display: block; width: 100%; height: auto; }
  .ak-zwei { display: flex; gap: 10px; align-items: flex-start; }
  .ak-zwei table { width: 50%; }
  table.ak-std th, table.ak-std td { padding: 2px 5px; font-size: 10px; }
  table.ak-std td.r { text-align: right; }
  tr.ak-z td { background: #FEF2F2; font-weight: 700; }
  .ak-liste { margin: 0; padding-left: 18px; }
  .ak-liste li { margin: 2px 0; }
  ${LAGE_STYLE}
  @page { size: A4 portrait; margin: 12mm; }
  @media print { body { margin: 0; } }
${WETTER_PDF_STYLE}
</style>
</head>
<body>
  <h1>${$t('wd.schadenfallAkte.schadenfallAkte2')}</h1>
  <div class="meta"><b>${esc(e.org.name)}</b>${e.org.address ? ` · ${esc(e.org.address)}` : ''}</div>
  <div class="meta">${$t('wd.schadenfallAkte.objekt')} <b>${esc(e.objekt.name)}</b> · ${esc(e.objekt.address)}</div>
  ${e.objekt.customer_name ? `<div class="meta">${$t('wd.schadenfallAkte.auftraggeber', { esc: esc(e.objekt.customer_name) })}</div>` : ''}
  <div class="ak-zeitpunkt">${$t('wd.schadenfallAkte.zeitpunkt2')} <b>${esc(zeitText(Z, tz))}</b></div>
  <div class="meta">${$t('wd.schadenfallAkte.betrachteterZeitraumBis24', { esc7: esc(zeitText(Z - FENSTER_MS, tz)), esc8: esc(zeitText(Z + FENSTER_MS, tz)) })}</div>
  <div class="meta">${esc(zonenHinweis(tz, e.org.land, [Z - FENSTER_MS, Z, Z + FENSTER_MS]))}</div>
  <div class="legal">${esc(rechtsBasis(e.org.land, 'lat' in e.objekt ? e.objekt : null))}</div>

  <div class="ak-kern">
    <h2>${$t('wd.schadenfallAkte.wasDieDatenZeigen')}</h2>
    <p class="ak-satz">${esc(kern.satz)}</p>
    <ul>${kern.punkte.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
    <p class="ak-ohne">${$t('wd.schadenfallAkte.zusammenstellungDerInWinterdex')}</p>
  </div>

  <h2>${$t('wd.schadenfallAkte.zeitleiste48Stunden')}</h2>
  <div class="ak-zeitleiste">${akteZeitleisteSvg({ ...e, ops })}</div>

  <h2>${$t('wd.schadenfallAkte.einsaetzeAmObjekt')}</h2>
  <h3>${$t('wd.schadenfallAkte.vorDemZeitpunktBis', { esc12: esc(zeitKurz(Z - FENSTER_MS, tz)), esc13: esc(zeitKurz(Z, tz)) })}</h3>
  ${opTabelle(vor, lagen.filter((l) => l.ms <= Z))}
  <h3>${$t('wd.schadenfallAkte.nachDemZeitpunktBis', { esc14: esc(zeitKurz(Z + FENSTER_MS, tz)) })}</h3>
  ${opTabelle(nach, lagen.filter((l) => l.ms > Z))}
  ${e.lagen === 'fehler' ? LAGE_FEHLER : ''}${wetterFehlerHtml(e.wetterJe)}
  ${ops.some((o) => !!o.entry_hash) ? PROOF_NOTE : ''}
  ${ops.some((o) => o.nachgetragen) ? NACHTRAG_NOTE : ''}
  ${lagen.length ? LAGE_NOTE : ''}

  ${fahrten.length || luecken.length ? `<h2>${$t('wd.schadenfallAkte.fahrtenMitBezugZum2')}</h2>` : ''}${fahrten.length ? `${fahrtenTabelle(fahrten, tz)}<p class="small">${$t('wd.schadenfallAkte.fahrtenEinerStreckeZu', { FAHRT_NAEHE_M: laengeWert(FAHRT_NAEHE_M) })}</p>` : ''}${luecken.map((l) => `<p class="small" style="color:#B91C1C;font-weight:700">${esc(l)}</p>`).join('')}

  <h2>${$t('wd.schadenfallAkte.wetterAnDerZelle')}</h2>
  ${wetterTeil(e, tz)}

  ${e.server.art === 'ok' ? `<h2>${$t('wd.schadenfallAkte.winterdexMitteilungenAnDen3')}</h2>${mitteilungenTeil(e, tz)}` : ''}

  ${fotos ? `<h2>${$t('wd.schadenfallAkte.fotosDerEinsaetzeVerkleinert')}</h2>${fotos}` : ''}
  ${wetterAnhangHtml(belege)}

  <div class="footer">
    <span>${$t('wd.schadenfallAkte.erstelltMitWinterdexWinterdex', { w10: ops.some((o) => o.weather) ? ` · ${quelleFuerHtml(ops.map((o) => o.weather))}` : '', tag1: '</span>', tag2: '<span>', fmtDateTime: fmtDateTime(new Date(e.erstellt).toISOString(), tz) })}</span>
  </div>
</body>
</html>`;
}
