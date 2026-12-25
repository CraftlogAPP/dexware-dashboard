// Touren (WinterDex 12.12.2026, Straßen-Touren — nicht die Objekt-Tour in ./tour.ts) — Lese-Seite fürs Dashboard. Eine Tour ist eine Strecke mit markierten Straßen
// (route.abschnitte = [{ name, von, bis }], Indizes in route.path); alles dazwischen ist Anfahrt und zählt nicht.
// Eine Fahrt einer Tour ist EIN Nachweis (route_run) mit Straßenliste route_run.abschnitte — gerechnet und versiegelt vom
// Server (WinterDex supabase/NACHTRAG-TOUREN-2026-12-12.sql), hier nur gelesen und angezeigt.
// „Läuft gerade“: RPC tour_lauf_stand (keine Orte, keine Spur). Gleiche Regeln wie die App (mobile/src/lib/strassenTour.ts).
// Rein (ohne Browser/Supabase) — getestet in tests/touren.test.mjs.
import type { LatLng } from './routes';
import { $t, $tDe, $gebiet, $deutsch } from '../i18n/index.ts';
import { usMasse, usMeter } from '../lib/masse.ts';
import '../i18n/de/wd.ts';

export const TOUR_NAME_MAX = 80;
export const TOUR_MAX_ABSCHNITTE = 200;
/** ab so viel % einer Straße gilt sie als gefahren (Server: tour_gefahren_pct) */
export const TOUR_GEFAHREN_PCT = 80;

export interface TourAbschnitt {
  name: string;
  von: number;
  bis: number;
}

export type StrassenStatus = 'gefahren' | 'teilweise' | 'offen' | 'ausgelassen';

export interface TourStrasseErgebnis {
  art: 'strasse';
  nr: number;
  name: string;
  status: StrassenStatus;
  beginn?: string;
  ende?: string;
  pct: number;
  befahrungen: number;
  ausgelassen?: boolean;
  /** Bereich in der eingefrorenen Linie (vom Server, NACHTRAG-TOUREN) — für Karte/PDF: Straßen vs. Anfahrt */
  von?: number;
  bis?: number;
}
export interface TourZusatzErgebnis {
  art: 'zusatz';
  name: string;
  beginn: string;
  ende: string;
  m: number;
}
export interface TourAnfahrtErgebnis {
  art: 'anfahrt';
  beginn: string;
  ende: string;
  m: number;
}
export type TourEintrag = TourStrasseErgebnis | TourZusatzErgebnis | TourAnfahrtErgebnis;

const isoOk = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const zahl = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Name säubern: Leerraum zusammenfassen, Steuerzeichen weg, höchstens TOUR_NAME_MAX Zeichen */
export function abschnittName(raw: unknown, ersatz: string): string {
  const s = typeof raw === 'string' ? raw.replace(/[\s\p{Cc}]+/gu, ' ').trim().slice(0, TOUR_NAME_MAX).trim() : '';
  return s || ersatz;
}

/** Straßen einer Vorlage lesen; ungültig oder leer → null (= alte Strecke = eine Straße). Regeln wie der Server. */
export function leseAbschnitte(raw: unknown, punkte: number): TourAbschnitt[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > TOUR_MAX_ABSCHNITTE) return null;
  const out: TourAbschnitt[] = [];
  let vorBis = -1;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i] as Record<string, unknown> | null;
    if (!a || typeof a !== 'object') return null;
    const von = a.von;
    const bis = a.bis;
    if (!Number.isInteger(von) || !Number.isInteger(bis)) return null;
    const v = von as number;
    const b = bis as number;
    if (v < 0 || b >= punkte || b <= v || v < vorBis) return null;
    out.push({ name: abschnittName(a.name, $deutsch(() => $t('wd.strassenTour.strasse', { w: i + 1 }))), von: v, bis: b });
    vorBis = b;
  }
  return out;
}

export const abschnittPfad = (path: readonly LatLng[], a: TourAbschnitt): LatLng[] => path.slice(a.von, a.bis + 1) as LatLng[];

/** Anfahrt-Stücke der Vorlage (Karte: grau gestrichelt) = alles zwischen den Straßen */
export function anfahrtPfade(path: readonly LatLng[], abschnitte: readonly TourAbschnitt[] | null | undefined): LatLng[][] {
  if (!abschnitte?.length) return [];
  const out: LatLng[][] = [];
  let ab = 0;
  for (const a of abschnitte) {
    if (a.von > ab) out.push(path.slice(ab, a.von + 1) as LatLng[]);
    ab = a.bis;
  }
  if (ab < path.length - 1) out.push(path.slice(ab) as LatLng[]);
  return out.filter((s) => s.length >= 2);
}

/**
 * Karte/PDF eines Tour-Nachweises (wie die App): Straßen (Vorlage) und Anfahrt dazwischen aus von/bis der Straßenliste des
 * Nachweises und der eingefrorenen Linie. Passt etwas nicht → null (dann wie bisher die ganze Linie als Vorlage).
 */
export function tourTeileAusNachweis(
  path: readonly LatLng[] | null | undefined,
  abschnitte: readonly TourEintrag[] | null | undefined
): { plans: LatLng[][]; anfahrt: LatLng[][] } | null {
  if (!path || path.length < 2 || !abschnitte?.length) return null;
  const str = abschnitte.filter((a): a is TourStrasseErgebnis => a.art === 'strasse').sort((a, b) => a.nr - b.nr);
  if (!str.length) return null;
  const ab: TourAbschnitt[] = [];
  let vorBis = -1;
  for (const s of str) {
    const { von, bis } = s;
    if (!Number.isInteger(von) || !Number.isInteger(bis) || von! < 0 || bis! >= path.length || bis! <= von! || von! < vorBis) return null;
    ab.push({ name: s.name, von: von!, bis: bis! });
    vorBis = bis!;
  }
  return { plans: ab.map((a) => abschnittPfad(path, a)), anfahrt: anfahrtPfade(path, ab) };
}

const statusVon = (pct: number, befahrungen: number): StrassenStatus =>
  pct >= TOUR_GEFAHREN_PCT ? 'gefahren' : befahrungen > 0 ? 'teilweise' : 'offen';

/** Straßenliste eines Nachweises lesen — Unbrauchbares fällt weg; nichts → null (alte Fahrt) */
export function leseNachweisAbschnitte(raw: unknown): TourEintrag[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const out: TourEintrag[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const a = x as Record<string, unknown>;
    if (a.art === 'strasse' && Number.isInteger(a.nr)) {
      const nr = a.nr as number;
      const status: StrassenStatus = ['gefahren', 'teilweise', 'offen', 'ausgelassen'].includes(a.status as string)
        ? (a.status as StrassenStatus)
        : statusVon(zahl(a.pct), zahl(a.befahrungen));
      out.push({
        art: 'strasse',
        nr,
        name: abschnittName(a.name, $deutsch(() => $t('wd.strassenTour.strasse', { w: nr + 1 }))),
        status,
        ...(isoOk(a.beginn) && isoOk(a.ende) ? { beginn: a.beginn, ende: a.ende } : {}),
        pct: zahl(a.pct),
        befahrungen: zahl(a.befahrungen),
        ...(a.ausgelassen === true ? { ausgelassen: true } : {}),
        ...(Number.isInteger(a.von) && Number.isInteger(a.bis) ? { von: a.von as number, bis: a.bis as number } : {}),
      });
    } else if ((a.art === 'zusatz' || a.art === 'anfahrt') && isoOk(a.beginn) && isoOk(a.ende)) {
      if (a.art === 'zusatz') out.push({ art: 'zusatz', name: abschnittName(a.name, $tDe('wd.strassenTour.zusaetzlicheStrasse')), beginn: a.beginn, ende: a.ende, m: zahl(a.m) });
      else out.push({ art: 'anfahrt', beginn: a.beginn, ende: a.ende, m: zahl(a.m) });
    }
  }
  return out.length ? out : null;
}

// ------------------------------------------------------------------------------------------------ Texte (wie die App)
export const STATUS_TEXT: Record<StrassenStatus, string> = {
  get gefahren() { return $t('wd.strassenTour.gefahren'); },
  get teilweise() { return $t('wd.strassenTour.teilweiseGefahren'); },
  get offen() { return $t('wd.strassenTour.nichtGefahren'); },
  get ausgelassen() { return $t('wd.strassenTour.nichtGeraeumtAngabeFahrer'); },
};
export const STATUS_ZEICHEN: Record<StrassenStatus, string> = { gefahren: '✓', teilweise: '◐', offen: '✗', ausgelassen: '–' };

/** Spaltenkopf der Straßen-Tabelle im Nachweis: „Strecke“ = gefahrene Länge (eigener Text — sonst meint „Strecke“ im Nachweis die Vorlage) */
export const streckeSpalte = (): string => $t('wd.strassenTour.strecke');

export const strassenWort = (n: number) => `${n} ${n === 1 ? $t('wd.strassenTour.strasse2') : $t('wd.strassenTour.strassen', { '#': n })}`;

/** Straßen gefahren/gesamt eines Nachweises (null = alte Fahrt ohne Liste) */
export function nachweisZahlen(abschnitte: readonly TourEintrag[] | null | undefined): { gefahren: number; gesamt: number } | null {
  const s = (abschnitte ?? []).filter((x): x is TourStrasseErgebnis => x.art === 'strasse');
  return s.length ? { gefahren: s.filter((x) => x.status === 'gefahren').length, gesamt: s.length } : null;
}

export interface TourStand {
  art: 'alle' | 'teil' | 'unbekannt';
  /** gefahrene und alle Straßen (0 ohne Straßenliste) */
  g: number;
  n: number;
}

/**
 * Heute gefahrene Tour: alle Straßen, erst ein Teil oder unbekannt (die Straßenliste der Fahrt ist nicht geladen). Unbekannt heißt
 * kein Haken und kein Grün, sonst bleiben Straßen liegen. Eine Strecke ohne Straßen gilt als gefahren. Gleiche Regel wie die App.
 */
export function heuteStand(
  tour: { abschnitte?: readonly unknown[] | null },
  fahrt: { abschnitte?: readonly TourEintrag[] | null; strassenFehlen?: true },
): TourStand {
  const z = nachweisZahlen(fahrt.abschnitte);
  if (z) return { art: z.gefahren < z.gesamt ? 'teil' : 'alle', g: z.gefahren, n: z.gesamt };
  return { art: fahrt.strassenFehlen && tour.abschnitte?.length ? 'unbekannt' : 'alle', g: 0, n: 0 };
}

export interface HeutigeFahrt {
  route_id: string | null;
  started_at: string;
  canceled?: boolean;
  abschnitte?: readonly TourEintrag[] | null;
  strassenFehlen?: true;
}

/**
 * Stand je Straßen-Tour von heute; fehlt eine Tour, ist sie heute noch nicht gefahren. Einzige Stelle dieser Regel für Büro,
 * Außendienst und Karte: Wie in der App zählt die letzte gültige Fahrt des Tages, an dem sie begann, nicht die Summe.
 */
export function tourenHeute(
  touren: readonly { id: string; abschnitte?: readonly unknown[] | null }[],
  fahrten: readonly HeutigeFahrt[],
  istHeute: (iso: string) => boolean,
): Map<string, TourStand & { at: string }> {
  const letzte = new Map<string, HeutigeFahrt>();
  for (const f of fahrten) {
    if (!f.route_id || f.canceled || !istHeute(f.started_at)) continue;
    const bisher = letzte.get(f.route_id);
    if (!bisher || Date.parse(f.started_at) > Date.parse(bisher.started_at)) letzte.set(f.route_id, f);
  }
  const out = new Map<string, TourStand & { at: string }>();
  for (const t of touren) {
    const f = letzte.get(t.id);
    if (f) out.set(t.id, { ...heuteStand(t, f), at: f.started_at });
  }
  return out;
}

/** „Heute 3/7“ */
export const heuteTeilText = (s: TourStand) => $t('wd.strassenTour.heuteTeil', { g: s.g, n: s.n });
/** Feld ohne Haken, solange die Straßenliste fehlt, und der Satz dazu */
export const tourHeuteGefahrenText = () => $t('wd.strassenTour.tourHeuteGefahren');
export const strassenNichtGeladenText = () => $t('wd.strassenTour.strassenNichtGeladen');
/** „Bei 2 Straßen-Touren fehlen heute noch Straßen.“ */
export const tourenFehlenText = (n: number) =>
  n === 1 ? $t('wd.strassenTour.t1TourFehlenStrassen', { anzahl: n }) : $t('wd.strassenTour.tourenFehlenStrassen', { anzahl: n, '#': n });

export interface NachweisZeile {
  art: 'strasse' | 'zusatz' | 'anfahrt';
  titel: string;
  beginn?: string;
  ende?: string;
  text: string;
  status?: StrassenStatus;
  /** grau darstellen (Anfahrt) */
  grau: boolean;
  pct?: number;
}

const meterText = (m: number) => (usMasse() ? usMeter(m) : m >= 1000 ? `${(Math.round(m / 100) / 10).toLocaleString($gebiet('de-DE'))} km` : `${Math.round(m)} m`);

/**
 * Straßenliste als Zeilen: alles mit Uhrzeit chronologisch (Straßen, zusätzliche Straßen, Anfahrt grau), danach die nicht
 * gefahrenen Straßen in Tour-Reihenfolge — wie App und App-PDF.
 */
export function nachweisZeilen(abschnitte: readonly TourEintrag[] | null | undefined): NachweisZeile[] {
  if (!abschnitte?.length) return [];
  const mitZeit: NachweisZeile[] = [];
  const ohneZeit: NachweisZeile[] = [];
  for (const a of abschnitte) {
    if (a.art === 'strasse') {
      const z: NachweisZeile = {
        art: 'strasse',
        titel: a.name,
        text: STATUS_TEXT[a.status],
        status: a.status,
        grau: false,
        ...(a.status === 'teilweise' ? { pct: a.pct } : {}),
        ...(a.beginn && a.ende && a.status !== 'offen' && a.status !== 'ausgelassen' ? { beginn: a.beginn, ende: a.ende } : {}),
      };
      (z.beginn ? mitZeit : ohneZeit).push(z);
    } else if (a.art === 'zusatz') {
      // vom Fahrer selbst markiert (nicht Teil der Tour) — Meter rechnet der Server aus der Spur (NACHTRAG-TOUREN)
      mitZeit.push({ art: 'zusatz', titel: a.name, beginn: a.beginn, ende: a.ende, text: $t('wd.strassenTour.zusaetzlichVomFahrerMarkiert', { meterText: meterText(a.m) }), grau: false });
    } else {
      mitZeit.push({ art: 'anfahrt', titel: $t('wd.strassenTour.anfahrt'), beginn: a.beginn, ende: a.ende, text: $t('wd.strassenTour.zaehltNicht', { meterText: meterText(a.m) }), grau: true });
    }
  }
  mitZeit.sort((x, y) => Date.parse(x.beginn!) - Date.parse(y.beginn!) || (x.art === 'anfahrt' ? -1 : 1));
  return [...mitZeit, ...ohneZeit];
}

// ------------------------------------------------------------------------------------------------ Team: „läuft gerade“
/** beendet_offen = automatisch beendet (Stillstand/Dauer), Nachweis noch nicht gespeichert */
export type TourLaufStatus = 'laeuft' | 'unterbrochen' | 'fertig' | 'abgebrochen' | 'beendet_offen';

export interface TourLauf {
  id: string;
  routeId: string | null;
  ich: boolean;
  name: string | null;
  art: 'tour' | 'frei';
  gestartet: string;
  herzschlag: string;
  fertig: number;
  gesamt: number;
  status: TourLaufStatus;
  beendet: string | null;
}

const LAUF_STATI: TourLaufStatus[] = ['laeuft', 'unterbrochen', 'fertig', 'abgebrochen', 'beendet_offen'];

/** Antwort von tour_lauf_stand lesen — Unbrauchbares fällt weg */
export function leseTourLaeufe(raw: unknown): TourLauf[] {
  if (!Array.isArray(raw)) return [];
  const out: TourLauf[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const a = x as Record<string, unknown>;
    if (typeof a.id !== 'string' || typeof a.gestartet !== 'string' || !Number.isFinite(Date.parse(a.gestartet))) continue;
    out.push({
      id: a.id,
      routeId: typeof a.route_id === 'string' ? a.route_id : null,
      ich: a.ich === true,
      name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : null,
      art: a.art === 'frei' ? 'frei' : 'tour',
      gestartet: a.gestartet,
      herzschlag: typeof a.herzschlag === 'string' && Number.isFinite(Date.parse(a.herzschlag)) ? a.herzschlag : a.gestartet,
      fertig: typeof a.fertig === 'number' && Number.isFinite(a.fertig) ? a.fertig : 0,
      gesamt: typeof a.gesamt === 'number' && Number.isFinite(a.gesamt) ? a.gesamt : 0,
      status: LAUF_STATI.includes(a.status as TourLaufStatus) ? (a.status as TourLaufStatus) : 'laeuft',
      beendet: typeof a.beendet === 'string' ? a.beendet : null,
    });
  }
  return out;
}

/** Uhrzeit „05:34“ in der Zeitzone des Betriebs */
export const uhrIn = (iso: string, timeZone?: string) =>
  new Date(iso).toLocaleTimeString($gebiet('de-DE'), { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) });

/** „Läuft gerade – Mathias seit 05:34 Uhr, 3 von 7 Straßen“ (Dashboard: nie „Du“, immer der Name) */
export function laufText(l: TourLauf, timeZone?: string): string {
  const wer = l.name || (l.ich ? $t('wd.strassenTour.du') : $t('wd.strassenTour.jemandAusDemTeam'));
  const uhr = (iso: string) => uhrIn(iso, timeZone);
  const strassen = l.art === 'tour' && l.gesamt > 0 ? $t('wd.strassenTour.von', { fertig: l.fertig, strassenWort: strassenWort(l.gesamt) }) : '';
  if (l.status === 'unterbrochen') return $t('wd.strassenTour.unterbrochenZuletztUhr', { wer, uhr: uhr(l.herzschlag), strassen });
  if (l.status === 'fertig') return $t('wd.strassenTour.fertigUhr', { wer, uhr: uhr(l.gestartet), uhr2: uhr(l.beendet ?? l.herzschlag), strassen });
  if (l.status === 'abgebrochen') return $t('wd.strassenTour.abgebrochenUhr', { wer, uhr: uhr(l.gestartet) });
  if (l.status === 'beendet_offen') return $t('wd.strassenTour.beendetNichtGespeichertUhr', { wer, uhr: uhr(l.gestartet), uhr2: uhr(l.beendet ?? l.herzschlag), strassen });
  return $t('wd.strassenTour.seitUhr', { w: l.art === 'frei' ? $t('wd.strassenTour.freieFahrtLaeuft') : $t('wd.strassenTour.laeuftGerade'), wer, uhr: uhr(l.gestartet), strassen });
}
