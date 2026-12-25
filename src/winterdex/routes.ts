// Strecken-Nachweis (seit 04.11.2026) — Datenzugriff + Geometrie fürs Dashboard.
// Datenmodell: WinterDex/supabase/strecken.sql. Fahrten (route_run) sind append-only wie
// Einsätze: nie ändern, nur Storno mit Begründung (RPC cancel_route_run).
// Länge, Abdeckung, nicht befahrene Abschnitte und Prüfcode rechnet der SERVER beim Eingang.

import type { SupabaseClient } from '@supabase/supabase-js';
import { fmtTime, fmtUhrzeit } from '../lib/format';
import { signPhotos } from '../lib/photos';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import type { OperationAction, WeatherSnapshot } from './types';
import { columnExists } from './api';
import { glatteLinie } from './fahrtZeit';
import { leseAbschnitte, leseNachweisAbschnitte, leseTourLaeufe, type TourAbschnitt, type TourEintrag, type TourLauf } from './strassenTour';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import { usDistanz, usMasse, usMassstabAb } from '../lib/masse.ts';
import '../i18n/de/wd.ts';

export type LatLng = [number, number];
/** Teilstücke: [[[lat, lng, sekunde, genauigkeit], …], …] */
export type Track = number[][][];
/**
 * Grund einer Unterbrechung — optionales 3. Feld in route_run.gaps (seit 12/2026 aus dem Browser; App-Fahrten und
 * ältere Fahrten haben keins). 'hidden' = die Seite lief nicht (Handy gesperrt, Bildschirm aus, Browser im
 * Hintergrund), 'gps' = die Seite lief, aber über 45 s kam keine brauchbare Position. Ältere Leser (App, frühere
 * Dashboard-Stände) lesen nur die ersten zwei Felder und zeigen dann den allgemeinen Text „Pause oder kein GPS“.
 */
export type GapGrund = 'hidden' | 'gps';
/** Unterbrechung der Aufzeichnung [von_iso, bis_iso] bzw. [von_iso, bis_iso, grund] */
export type Gap = [von: string, bis: string, grund?: GapGrund];

export interface Route {
  id: string;
  org_id: string;
  name: string;
  notes: string | null;
  path?: LatLng[];
  length_m: number | null;
  source: 'recorded' | 'objects';
  property_ids: string[];
  active: boolean;
  created_at: string;
  /** Tour (WinterDex 12.12.2026): Straßen als Abschnitte von path — fehlt/null = alte Strecke (eine Straße) */
  abschnitte?: TourAbschnitt[] | null;
}

export interface RunMeta {
  id: string;
  route_id: string | null;
  route_name: string | null;
  started_at: string;
  ended_at: string;
  gaps: Gap[];
  gps_mocked: boolean | null;
  action: OperationAction;
  grit_material: string | null;
  grit_amount: string | null;
  weather: WeatherSnapshot | null;
  notes: string | null;
  performer_name: string | null;
  canceled: boolean;
  cancel_reason: string | null;
  canceled_at: string | null;
  created_at: string;
  received_at: string | null;
  track_length_m: number | null;
  coverage_pct: number | null;
  missed_m: number | null;
  entry_hash: string | null;
  /** vom Server gesetzt (seit 21.11.2026): keine Fahrtpunkte und Eingang mehr als 15 Min. nach dem Ende */
  nachgetragen?: boolean | null;
  /** Zustand vor Ort (NACHTRAG-BEWEISKRAFT-2026-12-11), optional; fehlt in älteren Datenbanken */
  zustand?: string | null;
  /** Tour-Nachweis: Straßenliste (NACHTRAG-TOUREN-2026-12-12, vom Server gerechnet) — fehlt/null = alte Fahrt */
  abschnitte?: TourEintrag[] | null;
  /** true = die Straßenliste ließ sich nicht laden: Ob alle Straßen gefahren sind, ist offen (heuteStand) */
  strassenFehlen?: true;
}

export interface Run extends RunMeta {
  track: Track;
  planned_path: LatLng[] | null;
  missed: LatLng[][] | null;
  photo_urls: string[];
  /** Zahl der gespeicherten Fotos (vor dem Signieren) */
  photo_total?: number;
}

const ROUTE_LIST_COLS = 'id, org_id, name, notes, length_m, source, property_ids, active, created_at';
// Ohne track/planned_path/missed/photo_urls — die sind groß und nur im Detail nötig.
const RUN_META_COLS =
  'id, route_id, route_name, started_at, ended_at, gaps, gps_mocked, action, grit_material, grit_amount, weather, notes, performer_name, canceled, cancel_reason, canceled_at, created_at, received_at, track_length_m, coverage_pct, missed_m, entry_hash';

/** Datenbank hat die Strecken-Tabellen noch nicht (strecken.sql nicht eingespielt). */
const $ROUTES_MISSING = () => $t('wd.routes.derStreckenNachweisIst');
export let ROUTES_MISSING = $ROUTES_MISSING();
$modulText(() => (ROUTES_MISSING = $ROUTES_MISSING()));
export class RoutesMissingError extends Error {
  constructor() {
    super(ROUTES_MISSING);
  }
}
function isMissing(e: { code?: string; message?: string }): boolean {
  return e.code === '42P01' || e.code === 'PGRST205' || /relation .* does not exist|could not find the table/i.test(e.message ?? '');
}
function fail(msg: string, error: { code?: string; message: string } | null): never {
  if (error && isMissing(error)) throw new RoutesMissingError();
  throw new Error(`${msg}${error ? `: ${error.message}` : ''}`);
}

// Touren (NACHTRAG-TOUREN-2026-12-12): Spalte route.abschnitte / route_run.abschnitte nur mitladen, wenn es sie gibt
let routeTourCol: boolean | null = null;
let runTourCol: boolean | null = null;

/** Straßen einer Vorlage aus der Zeile lesen (ohne path: nur Zahl/Namen glaubwürdig, Indizes ungeprüft) */
function mitAbschnitten(r: Route & { abschnitte?: unknown }): Route {
  if (!Array.isArray(r.abschnitte) || !r.abschnitte.length) return { ...r, abschnitte: null };
  const punkte = Array.isArray(r.path) ? r.path.length : Number.MAX_SAFE_INTEGER;
  return { ...r, abschnitte: leseAbschnitte(r.abschnitte, punkte) };
}

export async function fetchRoutes(sb: SupabaseClient): Promise<Route[]> {
  if (routeTourCol === null) routeTourCol = await columnExists(sb, 'route', 'abschnitte');
  // unklar (Netz) → mitladen, sonst sähe eine Straßen-Tour aus wie eine ohne Straßen
  const cols = routeTourCol !== false ? `${ROUTE_LIST_COLS}, abschnitte` : ROUTE_LIST_COLS;
  const { data, error } = await fetchAllOf(() => sb.from('route').select(cols), [['active', false], ['name']]);
  if (error) fail($t('wd.routes.streckenKonntenNichtGeladen'), error);
  return ((data ?? []) as unknown as Route[]).map(mitAbschnitten);
}

export async function fetchRoute(sb: SupabaseClient, id: string): Promise<Route | null> {
  if (routeTourCol === null) routeTourCol = await columnExists(sb, 'route', 'abschnitte');
  const { data, error } = await sb.from('route').select(`${ROUTE_LIST_COLS}, path${routeTourCol !== false ? ', abschnitte' : ''}`).eq('id', id).maybeSingle();
  if (error) fail($t('wd.routes.streckeKonnteNichtGeladen'), error);
  return data ? mitAbschnitten(data as unknown as Route) : null;
}

/**
 * „Läuft gerade“ / „heute gefahren“ des Betriebs (RPC tour_lauf_stand: laufende + in den letzten 30 h gestartete Fahrten;
 * keine Orte, keine Spur). Ohne Nachtrag, Netz oder Rechte → leer, nie ein Fehler.
 */
export async function fetchTourLaeufe(sb: SupabaseClient, org: string | null | undefined): Promise<TourLauf[]> {
  if (!org) return [];
  try {
    const res = await sb.rpc('tour_lauf_stand', { p_org: org });
    return res.error ? [] : leseTourLaeufe(res.data);
  } catch {
    return [];
  }
}

export interface RunFilter {
  routeId?: string;
  /** nur freie Fahrten (ohne Vorlage) */
  free?: boolean;
  from?: Date;
  /** inklusive, lokale Tagesgrenze */
  to?: Date;
  limit?: number;
  /** true = vollständig (seitenweise, ohne limit) — z. B. für das Strecken-Nachweis-PDF. */
  all?: boolean;
}

/** Standard-Obergrenze der Fahrtenliste (ohne `all`). */
export const RUNS_LIST_LIMIT = 500;

// Kennzeichen „nachgetragen“ (NACHTRAG-PRUEFUNG-2026-11-21.sql) nur mitladen, wenn die Datenbank die Spalte hat.
let runNachtragCol: boolean | null = null;
// Zustand vor Ort (NACHTRAG-BEWEISKRAFT-2026-12-11) ebenso nur mit Spalte
let runZustandCol: boolean | null = null;

export async function fetchRuns(sb: SupabaseClient, f: RunFilter = {}): Promise<RunMeta[]> {
  if (runNachtragCol === null) runNachtragCol = await columnExists(sb, 'route_run', 'nachgetragen');
  if (runZustandCol === null) runZustandCol = await columnExists(sb, 'route_run', 'zustand');
  // unklar (Netz) → mitladen: scheitert die Abfrage dann, steht das da, statt dass die Angabe still fehlt
  const cols = `${runNachtragCol !== false ? `${RUN_META_COLS}, nachgetragen` : RUN_META_COLS}${runZustandCol !== false ? ', zustand' : ''}`;
  const build = () => {
    let q = sb.from('route_run').select(cols);
    if (f.routeId) q = q.eq('route_id', f.routeId);
    // Frei = nie mit Vorlage gefahren. Fahrten einer später gelöschten Strecke haben route_id NULL,
    // behalten aber route_name (ON DELETE SET NULL) — die gehören nicht hierher.
    else if (f.free) q = q.is('route_id', null).is('route_name', null);
    if (f.from) q = q.gte('started_at', f.from.toISOString());
    if (f.to) {
      const end = new Date(f.to);
      end.setHours(23, 59, 59, 999);
      q = q.lte('started_at', end.toISOString());
    }
    return q;
  };
  const { data, error } = f.all
    ? await fetchAllOf(build, [['started_at', false], ['id', false]])
    : await build()
        .order('started_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(f.limit ?? RUNS_LIST_LIMIT);
  if (error) fail($t('wd.routes.fahrtenKonntenNichtGeladen'), error);
  return (data ?? []) as unknown as RunMeta[];
}

/**
 * Straßenlisten (Tour-Nachweis) nur für bestimmte Fahrten nachladen — NICHT in den Listen, die alle 30 s neu laden
 * (eine Tour mit 7 Straßen sind ~1,7 KB je Fahrt; Supabase-Datenverkehr). Gebraucht für „heute g/n“ (nur heutige Fahrten)
 * und das Fahrtenbuch-PDF (einmal beim Erstellen). Ohne Nachtrag → leere Map (dann wie bisher ohne Straßen); scheitert
 * eine Abfrage, wirft es — das Fahrtenbuch nennt die Lücke.
 */
export async function fetchRunAbschnitte(sb: SupabaseClient, ids: readonly string[]): Promise<Map<string, TourEintrag[]>> {
  const out = new Map<string, TourEintrag[]>();
  if (!ids.length) return out;
  if (runTourCol === null) runTourCol = await columnExists(sb, 'route_run', 'abschnitte');
  if (runTourCol === false) return out;
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from('route_run').select('id, abschnitte').in('id', ids.slice(i, i + 100)).not('abschnitte', 'is', null);
    if (error) fail($t('wd.routes.fahrtenKonntenNichtGeladen'), error);
    for (const r of (data ?? []) as { id: string; abschnitte: unknown }[]) {
      const a = leseNachweisAbschnitte(r.abschnitte);
      if (a) out.set(r.id, a);
    }
  }
  return out;
}

/** Fahrten mit ihrer Straßenliste ergänzen (Fahrten ohne bleiben unverändert) */
export const mitStrassenliste = <T extends RunMeta>(runs: readonly T[], m: ReadonlyMap<string, TourEintrag[]>): T[] =>
  runs.map((r) => (m.has(r.id) ? { ...r, abschnitte: m.get(r.id)! } : r));

/** Schon geladene Straßenlisten (null = Fahrt ohne Liste): Eine gespeicherte Fahrt ändert sich nicht mehr, nur ein Storno kommt dazu. */
const strassenlisten = new Map<string, TourEintrag[] | null>();
const STRASSEN_FRIST_MS = 6000;

/**
 * Heutige Tour-Fahrten mit ihrer Straßenliste, für „Heute 3/7“. Wirft nie: Lässt sich eine Liste nicht laden, trägt die Fahrt
 * strassenFehlen, damit nirgends ein Haken steht, den niemand geprüft hat. `heute` wählt die Fahrten aus.
 */
export async function mitHeutigenStrassen<T extends RunMeta>(sb: SupabaseClient, runs: readonly T[], heute: (r: T) => boolean): Promise<T[]> {
  const gemeint = (r: T) => !r.canceled && !!r.route_id && heute(r);
  const heuteIds = runs.filter((r) => gemeint(r) && !strassenlisten.has(r.id)).map((r) => r.id);
  if (heuteIds.length) {
    let uhr: ReturnType<typeof setTimeout> | undefined;
    try {
      // Schwaches Netz: Die Liste der Touren wartet nicht länger auf die Straßen
      const frist = new Promise<never>((_, nein) => (uhr = setTimeout(() => nein(new Error('Frist')), STRASSEN_FRIST_MS)));
      // Kommt die Antwort erst nach der Frist, ist sie trotzdem gemerkt: Beim nächsten Nachladen stimmt es dann
      const geholt = fetchRunAbschnitte(sb, heuteIds).then((m) => {
        for (const id of heuteIds) strassenlisten.set(id, m.get(id) ?? null);
      });
      await Promise.race([geholt, frist]);
    } catch {
      // nicht geladen: strassenFehlen, die nächste Abfrage versucht es wieder
    } finally {
      clearTimeout(uhr);
    }
  }
  return runs.map((r) =>
    !gemeint(r) ? r : strassenlisten.has(r.id) ? { ...r, abschnitte: strassenlisten.get(r.id) } : { ...r, strassenFehlen: true as const },
  );
}

/**
 * Fahrten der letzten 7 Tage vollständig + je Strecke ohne Fahrt darin die jüngste ältere
 * (Kennzahlen „heute gefahren“ / „Fahrten 7 Tage“ / „letzte Fahrt“) — wie mit kompletter Historie.
 */
export async function fetchRecentRuns(sb: SupabaseClient, routeIds: string[]): Promise<RunMeta[]> {
  const { data, error } = await fetchLatestWindow<RunMeta>({
    sb,
    table: 'route_run',
    cols: RUN_META_COLS,
    dateCol: 'started_at',
    unitCol: 'route_id',
    units: routeIds,
    windowDays: 8,
    canceled: true,
  });
  if (error) fail($t('wd.routes.fahrtenKonntenNichtGeladen'), error);
  return data;
}

export async function fetchRun(sb: SupabaseClient, id: string): Promise<Run> {
  const { data, error } = await sb.from('route_run').select('*').eq('id', id).maybeSingle();
  if (error) fail($t('wd.routes.fahrtKonnteNichtGeladen'), error);
  if (!data) throw new Error($t('wd.routes.dieseFahrtWurdeNicht'));
  const photo_total = Array.isArray(data.photo_urls) ? data.photo_urls.length : 0;
  const run = (await signPhotos(sb, data)) as Run;
  // Spur/Unterbrechungen einmal säubern (alte/kaputte Zeilen): Karte, Skizze und PDF dürfen nie daran scheitern
  return { ...run, track: cleanTrack(run.track), gaps: cleanGaps(run.gaps), photo_urls: run.photo_urls ?? [], photo_total, abschnitte: leseNachweisAbschnitte(run.abschnitte) };
}

/**
 * Nur die Spuren vieler Fahrten (Fahrtenbuch mit Kartenbildern) — in kleinen Blöcken, weil Spuren groß sind.
 * Ein Block mit Fehler wird ausgelassen (diese Fahrten dann ohne Kartenbild), nie ein Abbruch.
 */
export async function fetchRunTracks(sb: SupabaseClient, ids: readonly string[]): Promise<Map<string, Pick<Run, 'track' | 'gaps' | 'missed'>>> {
  const out = new Map<string, Pick<Run, 'track' | 'gaps' | 'missed'>>();
  for (let i = 0; i < ids.length; i += 10) {
    try {
      const { data, error } = await sb.from('route_run').select('id, track, gaps, missed').in('id', ids.slice(i, i + 10));
      if (error) continue;
      for (const r of (data ?? []) as { id: string; track: unknown; gaps: unknown; missed: unknown }[])
        out.set(r.id, { track: cleanTrack(r.track), gaps: cleanGaps(r.gaps), missed: Array.isArray(r.missed) ? (r.missed as LatLng[][]) : null });
    } catch {
      /* Block auslassen */
    }
  }
  return out;
}

export async function cancelRun(sb: SupabaseClient, id: string, reason: string): Promise<void> {
  const { error } = await sb.rpc('cancel_route_run', { p_run: id, p_reason: reason });
  if (error) fail($t('wd.routes.stornoFehlgeschlagen'), error);
}

// ---------------------------------------------------------------- Anzeige-Helfer

export function fmtDistance(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return '—';
  if (usMasse()) return usDistanz(m);
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toLocaleString($gebiet('de-DE'), { maximumFractionDigits: 1 })} km`;
}
export function fmtDuration(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return $t('wd.routes.min', { min });
  return $t('wd.routes.stdMin', { floor: Math.floor(min / 60), w: min % 60 });
}
export function fmtPct(n: number | null | undefined): string {
  // „100 %“ nur, wenn es wirklich 100 sind
  if (n != null && n < 100 && n > 99.9) n = 99.9;
  return n == null ? '—' : `${n.toLocaleString($gebiet('de-DE'), { maximumFractionDigits: 1 })} %`;
}
/**
 * „16:10–17:20 Uhr“ (fmtTime hängt selbst „Uhr“ an). Ende an einem anderen Kalendertag bekommt das Datum dazu:
 * „23:40–00:20 Uhr“ wäre sonst mehrdeutig (wie App). Beginn und Ende in derselben Minute: „06:20 Uhr (38 s)“ statt
 * „06:20–06:20 Uhr“ (Tagescheck 26.11.2026, Fund 30).
 * timeZone: Nachweise geben die Zone des Betriebs mit (nachweisZeit.ts) — Tag und Uhrzeit dann in DERSELBEN Zone
 * (vorher: Tag fest Berlin, Uhrzeit Gerät → auf einem UTC-PC „22:25–23.11., 23:30 Uhr“). Ohne: Ortszeit des Geräts.
 */
export function fmtTimeSpan(a: string, b: string, timeZone?: string): string {
  const day = (iso: string) => new Date(iso).toLocaleDateString($gebiet('de-DE'), { ...(timeZone ? { timeZone } : {}), day: '2-digit', month: '2-digit' });
  const gleicherTag = day(a) === day(b);
  if (gleicherTag && fmtTime(a, timeZone) === fmtTime(b, timeZone)) {
    const sek = Math.round((Date.parse(b) - Date.parse(a)) / 1000);
    return sek > 0 ? `${fmtTime(a, timeZone)} (${sek} s)` : fmtTime(a, timeZone);
  }
  const end = gleicherTag ? fmtTime(b, timeZone) : `${day(b)}, ${fmtTime(b, timeZone)}`;
  return `${fmtUhrzeit(a, timeZone)}–${end}`;
}
/** Lokales Datum (yyyy-mm-dd) — „heute gefahren" nach Ortszeit, nicht UTC. */
export function localDay(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function distM(a: number, b: number, c: number, d: number): number {
  const R = 6371000;
  const r = Math.PI / 180;
  const x = Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(x)));
}

/** Länge eines Pfads [[lat,lng],…] in Metern. */
export function pathLengthM(p: readonly LatLng[]): number {
  let m = 0;
  for (let i = 1; i < p.length; i++) m += distM(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1]);
  return m;
}

// ---------------------------------------------------------------- Kartenskizze
// Abstandstreue lokale Projektion, ohne Kartendienst (kein Fremd-Server, druckt sauber).

export interface SketchMark {
  x: number;
  y: number;
  label: string;
  /** Beschriftung (links oben) — null = kein Platz, nur der Punkt */
  lx: number | null;
  ly: number;
}

export interface Sketch {
  w: number;
  h: number;
  plan: string | null;
  /** Tour (12.12.2026): nur die Straßen als Vorlage (statt `plan`) … */
  plans?: string[];
  /** … und die Anfahrt dazwischen dünn grau gestrichelt */
  anfahrt?: string[];
  track: string[];
  missed: string[];
  start: [number, number] | null;
  end: [number, number] | null;
  scale: { px: number; label: string; x: number; y: number };
  /** Zeitmarken „09:45“ (seit 25.11.2026) */
  marks: SketchMark[];
}

const okPt = (p: unknown): p is number[] =>
  Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]);
/** Kaputte Teilstücke/Punkte aus der Datenbank weglassen — die Skizze ist der Rückfall und darf nie abstürzen. */
export function cleanTrack(track: unknown): Track {
  if (!Array.isArray(track)) return [];
  return track.filter((s) => Array.isArray(s)).map((s: unknown[]) => s.filter(okPt));
}
/**
 * Nur Unterbrechungen [von_iso, bis_iso(, grund)] mit lesbaren Zeiten — eine ungültige Zeit ließe die Uhrzeit-Anzeige
 * abstürzen. Ein unbekannter Grund fällt weg (dann gilt der allgemeine Text „Pause oder kein GPS“).
 */
export function cleanGaps(g: unknown): Gap[] {
  if (!Array.isArray(g)) return [];
  return g
    .filter(
      (x): x is [string, string, unknown?] =>
        Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && Number.isFinite(Date.parse(x[0])) && Number.isFinite(Date.parse(x[1])),
    )
    .map((x): Gap => (x[2] === 'hidden' || x[2] === 'gps' ? [x[0], x[1], x[2]] : [x[0], x[1]]));
}
function cleanLine(p: unknown): LatLng[] {
  return Array.isArray(p) ? p.filter(okPt).map((q) => [q[0], q[1]] as LatLng) : [];
}

/** Breite einer Zeitmarken-Beschriftung (Arial 11 px fett, Ziffern ≈ 6,3 px) */
const markW = (label: string) => label.length * 6.3 + 6;

export function buildSketch(
  planIn: LatLng[] | null | undefined,
  trackIn: Track | null | undefined,
  missedIn: LatLng[][] | null | undefined,
  w = 640,
  h = 360,
  marksIn: readonly { lat: number; lng: number; label: string }[] = [],
  /** Tour: Straßen als Vorlage, Anfahrt grau gestrichelt (aus von/bis der Straßenliste; sonst die ganze Linie) */
  teile: { plans: LatLng[][]; anfahrt: LatLng[][] } | null = null,
): Sketch | null {
  const plan = planIn == null ? planIn : cleanLine(planIn);
  const track = cleanTrack(trackIn);
  const missed = Array.isArray(missedIn) ? missedIn.map(cleanLine) : [];
  const pts: LatLng[] = [...(plan ?? [])];
  for (const seg of track) for (const p of seg) pts.push([p[0], p[1]]);
  if (pts.length < 2) return null;
  let minLat = pts[0][0], maxLat = minLat, minLng = pts[0][1], maxLng = minLng;
  for (const [la, ln] of pts) {
    minLat = Math.min(minLat, la); maxLat = Math.max(maxLat, la);
    minLng = Math.min(minLng, ln); maxLng = Math.max(maxLng, ln);
  }
  const k = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLng - minLng) * k, 1e-6);
  const spanY = Math.max(maxLat - minLat, 1e-6);
  // Ränder: unten Platz für den Maßstab, rechts für den Nordpfeil.
  const padL = 28, padR = 44, padT = 24, padB = 48;
  const areaW = w - padL - padR, areaH = h - padT - padB;
  const scale = Math.min(areaW / spanX, areaH / spanY);
  const ox = padL + (areaW - spanX * scale) / 2;
  const oy = padT + (areaH - spanY * scale) / 2;
  const X = (ln: number) => ox + (ln - minLng) * k * scale;
  const Y = (la: number) => oy + (maxLat - la) * scale;
  const thin = <T,>(p: readonly T[], max = 1500) =>
    p.length <= max ? p : p.filter((_, i) => i % Math.ceil(p.length / max) === 0 || i === p.length - 1);
  // glatt mit runden Ecken wie Karte und PDF (seit 07.12.2026 — nur Zeichnung, höchstens 5 m verschoben)
  const line = (p: readonly (readonly number[])[]) => thin(glatteLinie(p)).map((q) => `${X(q[1]).toFixed(1)},${Y(q[0]).toFixed(1)}`).join(' ');

  const metersPerPx = 111195 / scale; // 1° Breite ≈ 111,2 km; Y-Achse nutzt `scale` direkt
  const target = (w / 4) * metersPerPx;
  const nice = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000].find((n) => n >= target * 0.6) ?? 10000;
  const us = usMasse() ? usMassstabAb(target * 0.6) : null;

  const firstSeg = track.find((s) => s.length);
  const lastSeg = [...track].reverse().find((s) => s.length);
  const first = firstSeg?.[0] ?? plan?.[0];
  const last = lastSeg?.[lastSeg.length - 1] ?? (plan && plan.length >= 2 ? plan[plan.length - 1] : undefined);
  const start: [number, number] | null = first ? [X(first[1]), Y(first[0])] : null;
  const end: [number, number] | null = last ? [X(last[1]), Y(last[0])] : null;

  // Zeitmarken: Beschriftung rechts, sonst links, oben, unten neben den Punkt — wo sie nichts überdeckt
  // (andere Beschriftungen, Start/Ende, Maßstab, Nordpfeil). Kein Platz → nur der Punkt; die Zeit steht in der Tabelle.
  type Box = [number, number, number, number];
  const belegt: Box[] = [
    [s0(start, 0), s0(start, 1), 0, 0],
    [s0(end, 0), s0(end, 1), 0, 0],
  ].map(([x, y]) => [x - 9, y - 9, x + 9, y + 9] as Box);
  belegt.push([0, h - 34, w / 4 + 40, h], [w - 34, 0, w, 52]);
  const frei = (b: Box) =>
    b[0] >= 2 && b[1] >= 2 && b[2] <= w - 2 && b[3] <= h - 2 && !belegt.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const marks: SketchMark[] = [];
  for (const m of marksIn) {
    if (!Number.isFinite(m.lat) || !Number.isFinite(m.lng)) continue;
    const x = X(m.lng);
    const y = Y(m.lat);
    const lw = markW(m.label);
    const lh = 15;
    const kandidaten: Box[] = [
      [x + 6, y - lh / 2, x + 6 + lw, y + lh / 2],
      [x - 6 - lw, y - lh / 2, x - 6, y + lh / 2],
      [x - lw / 2, y - 7 - lh, x + lw / 2, y - 7],
      [x - lw / 2, y + 7, x + lw / 2, y + 7 + lh],
    ];
    const b = kandidaten.find(frei);
    belegt.push([x - 4, y - 4, x + 4, y + 4]);
    if (b) belegt.push(b);
    marks.push({ x, y, label: m.label, lx: b ? b[0] : null, ly: b ? b[1] : 0 });
  }
  return {
    w,
    h,
    plan: plan && plan.length >= 2 ? line(plan) : null,
    ...(teile
      ? {
          plans: teile.plans.map(cleanLine).filter((s) => s.length >= 2).map(line),
          anfahrt: teile.anfahrt.map(cleanLine).filter((s) => s.length >= 2).map(line),
        }
      : {}),
    track: track.filter((s) => s.length >= 2).map(line),
    missed: missed.filter((s) => s.length >= 2).map(line),
    start,
    end,
    scale: us ? { px: us.meter / metersPerPx, label: us.text, x: padL, y: h - 14 } : { px: nice / metersPerPx, label: nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, x: padL, y: h - 14 },
    marks,
  };
}
/** Koordinate eines Punkts oder weit außerhalb (belegt dann nichts) */
function s0(p: [number, number] | null, k: 0 | 1): number {
  return p ? p[k] : -1000;
}

/** Erster bekannter Punkt (für „Auf Karte zeigen"). */
export function firstPoint(plan: LatLng[] | null | undefined, track: Track | null | undefined): LatLng | null {
  const t = cleanTrack(track).find((s) => s.length)?.[0];
  if (t) return [t[0], t[1]];
  const p = cleanLine(plan);
  return p.length ? p[0] : null;
}

/** Breite des weißen Schilds hinter einer Zeitmarke (wie die Platzrechnung in buildSketch) */
export const sketchMarkW = markW;

/**
 * Zeitmarken der Skizze als SVG: Punkt + Beschriftung auf weißem Schild (lesbar über Linien). Bewusst kein
 * Text-Rand (stroke): der würde im PDF jede Ziffer doppelt in den Text legen (Kopieren/Suchen „0066::5500“).
 */
export function sketchMarksSvg(s: Sketch): string {
  return s.marks
    .map(
      (m) =>
        `<circle cx="${m.x.toFixed(1)}" cy="${m.y.toFixed(1)}" r="4" fill="${ROUTE_COLORS.end}" stroke="#fff" stroke-width="1.5"/>` +
        (m.lx == null
          ? ''
          : `<rect x="${m.lx.toFixed(1)}" y="${m.ly.toFixed(1)}" width="${markW(m.label).toFixed(1)}" height="15" rx="3" fill="#fff" fill-opacity="0.92" stroke="${ROUTE_COLORS.end}" stroke-opacity="0.35" stroke-width="0.8"/>` +
            `<text x="${(m.lx + 3).toFixed(1)}" y="${(m.ly + 11.5).toFixed(1)}" font-family="Arial" font-size="11" font-weight="700" fill="${ROUTE_COLORS.end}">${m.label.replace(/[<>&"]/g, '')}</text>`),
    )
    .join('');
}

/** planMap: Vorlage auf der echten Karte (Grau ginge zwischen den Straßen unter) */
export const ROUTE_COLORS = { plan: '#94A3B8', planMap: '#475569', track: '#16A34A', missed: '#DC2626', end: '#0C1B2A' };

/** Skizze als SVG-Text (für den Druck/PDF). */
export function sketchSvg(s: Sketch | null): string {
  if (!s) return `<div class="muted">${$t('wd.routes.keineKartenskizzeKeinePositionen')}</div>`;
  const c = ROUTE_COLORS;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${s.w} ${s.h}" style="border:1.5px solid #AFC1D2;border-radius:8px;background:#F8FAFC">
    ${
      s.plans
        ? `${s.plans.map((p) => `<polyline points="${p}" fill="none" stroke="${c.plan}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}${(s.anfahrt ?? []).map((p) => `<polyline points="${p}" fill="none" stroke="${c.plan}" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round"/>`).join('')}`
        : s.plan
          ? `<polyline points="${s.plan}" fill="none" stroke="${c.plan}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`
          : ''
    }
    ${s.track.map((p) => `<polyline points="${p}" fill="none" stroke="${c.track}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`).join('')}
    ${s.missed.map((p) => `<polyline points="${p}" fill="none" stroke="${c.missed}" stroke-width="5" stroke-dasharray="8 6"/>`).join('')}
    ${s.start ? `<circle cx="${s.start[0].toFixed(1)}" cy="${s.start[1].toFixed(1)}" r="7" fill="${c.track}" stroke="#fff" stroke-width="3"/>` : ''}
    ${s.end ? `<circle cx="${s.end[0].toFixed(1)}" cy="${s.end[1].toFixed(1)}" r="7" fill="${c.end}" stroke="#fff" stroke-width="3"/>` : ''}
    ${sketchMarksSvg(s)}
    <g font-family="Arial" font-size="12" fill="#233648">
      <line x1="${s.scale.x}" y1="${s.scale.y}" x2="${(s.scale.x + s.scale.px).toFixed(1)}" y2="${s.scale.y}" stroke="#233648" stroke-width="3"/>
      <text x="${s.scale.x}" y="${s.scale.y - 6}">${s.scale.label}</text>
      <text x="${s.w - 22}" y="22" font-weight="700">N</text>
      <line x1="${s.w - 18}" y1="28" x2="${s.w - 18}" y2="46" stroke="#233648" stroke-width="2"/>
    </g>
  </svg>`;
}
