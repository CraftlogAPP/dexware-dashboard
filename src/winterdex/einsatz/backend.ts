// Einsatz erfassen im Browser (Übergang fürs iPhone, 19.11.2026): Datenzugriff hinter einer
// Schnittstelle — Supabase (echter Betrieb) oder Beispieldaten (demo.ts, nur Dev-Server).
// Geschrieben wird EXAKT wie in der Android-App (mobile/src/data/supabaseRepository.ts → pushOperation):
// gleiche Spalten, gleiche Foto-Pfade <org>/<einsatz>/<n>.jpg im privaten Bucket „photos“.
// Abstand zum Objekt, Server-Eingang und Prüfcode ergänzt der Server selbst (Trigger operation_seal).

import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllOf } from '../../lib/completeQueries';
import { zeileDa } from '../../lib/einmal';
import { fetchRoute, fetchRoutes, fetchRun, fetchRuns, mitHeutigenStrassen } from '../routes';
import { fetchStrassen, type StrassenStand } from '../strassen';
import { orgProFuerGrenze } from '../pro';
import { nachTour } from '../tour';
import { aendereTour, type TourFelder } from '../tourAendern';
import type { Ausfuehrung, OperationAction, Property, WeatherSnapshot, Zustand } from '../types';
import { ausfuehrungSpalte, insertMitAusfuehrung } from '../api';
import { isToday } from './amount';
import type { Gap, LatLng, Route, Run, RunMeta, Track } from '../routes';
import { tourNotizKurz, type TourEintrag } from '../aussendienst/tour/strassenTour';
import { deutsch } from '../../i18n/index.ts';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-einsatz.ts';

/** Merkmal „quellen“ im Wetter-Snapshot (M5, wie App vc48 `WETTER_QUELLEN`): Server-Schwelle QUELLEN_STAATLICH_AB = 1. */
export const WETTER_QUELLEN = 1;

export interface TodayOp {
  id: string;
  property_id: string;
  started_at: string;
  canceled: boolean;
}

/** Einsatz-Zeile ohne Fotos — so, wie sie in die Tabelle operation geht. */
export interface OperationRow {
  id: string;
  org_id: string;
  property_id: string;
  started_at: string;
  ended_at: string | null;
  lat: number | null;
  lng: number | null;
  gps_accuracy_m: number | null;
  gps_at: string | null;
  gps_mocked: boolean | null;
  end_lat: number | null;
  end_lng: number | null;
  end_accuracy_m: number | null;
  end_gps_at: string | null;
  end_mocked: boolean | null;
  action: OperationAction;
  grit_material: string | null;
  grit_amount: string | null;
  weather: WeatherSnapshot | null;
  notes: string | null;
  performed_by: string;
  performer_name: string | null;
  created_at: string;
  /** Hand/Gerät/Fahrzeug (optional, NACHTRAG-AUSFUEHRUNG-2026-12-03) — nur gesendet, wenn angegeben; ältere Sicherungen ohne */
  ausfuehrung?: Ausfuehrung | null;
  /** Zustand vor Ort (optional, NACHTRAG-BEWEISKRAFT-2026-12-11) — nur gesendet, wenn angegeben */
  zustand?: Zustand | null;
}

export interface WeatherResult {
  weather: WeatherSnapshot | null;
  /** Server nicht erreicht (Funkloch, Zeitüberschreitung) — ein späterer Versuch kann klappen. */
  netError: boolean;
}

/** Strecke (Vorlage) — die 8 Felder, die auch die App sendet; Länge, Ersteller und Datum setzt der Server. */
export interface RouteRow {
  id: string;
  org_id: string;
  name: string;
  notes: string | null;
  path: LatLng[];
  source: 'recorded' | 'objects';
  property_ids: string[];
  active: boolean;
}

/** Fahrt ohne Fotos — so, wie sie in die Tabelle route_run geht (Abdeckung, Länge, Prüfcode rechnet der Server). */
export interface RunRow {
  id: string;
  org_id: string;
  route_id: string | null;
  started_at: string;
  ended_at: string;
  track: Track;
  gaps: Gap[];
  gps_mocked: true | null;
  action: OperationAction;
  grit_material: string | null;
  grit_amount: string | null;
  weather: WeatherSnapshot | null;
  notes: string | null;
  performed_by: string;
  performer_name: string | null;
  created_at: string;
  /** Straßen-Tour: Straßenliste (NACHTRAG-TOUREN — der Server rechnet die Straßen-% nach und nimmt sie in den Prüfcode) */
  abschnitte?: TourEintrag[];
  /** Zustand vor Ort (optional, NACHTRAG-BEWEISKRAFT-2026-12-11) — nur gesendet, wenn angegeben */
  zustand?: Zustand | null;
}

export interface EinsatzBackend {
  /** Strecken des Betriebs (ohne Linie). Wirft RoutesMissingError, wenn die Datenbank sie noch nicht kennt. */
  listRoutes(): Promise<Route[]>;
  /** Eine Strecke mit Linie. */
  getRoute(id: string): Promise<Route | null>;
  /** Strecke anlegen (nur Inhaber) — Upsert wie die App: ein zweiter Versuch legt nichts doppelt an. */
  saveRoute(row: RouteRow): Promise<void>;
  /** Bestehende Strecke ändern — nur diese Felder, der Rest bleibt, wie er am Server steht (tourAendern.ts). */
  aendereRoute(id: string, felder: TourFelder): Promise<void>;
  /** Fahrten seit lokaler Mitternacht mit ihrer Straßenliste (für „Heute 3/7“); nicht geladen → strassenFehlen. */
  listTodayRuns(): Promise<RunMeta[]>;
  /** Jüngste Fahrten einer Strecke, die von heute mit ihrer Straßenliste. */
  listRouteRuns(routeId: string, limit: number): Promise<RunMeta[]>;
  /** Eine Fahrt mit Spur (Karte der letzten Fahrt auf der Strecken-Seite) */
  getRun?(id: string): Promise<Run | null>;
  /** Straßenverlauf einer Fahrt (route_run_strassen) — wirft nie */
  getStrassen?(id: string): Promise<StrassenStand | null>;
  /** Fahrt anlegen; „ID gibt es schon“ (Wiederholung) zählt als Erfolg. */
  insertRun(row: RunRow, photoUrls: string[]): Promise<void>;
  /** Pro des Betriebs laut Server (Abo, Team, Kommunal-Lizenz, Suite) für Grenzen: unklar → letzter sicherer Stand, sonst ProUnklarError. */
  isPro(): Promise<boolean>;
  listProperties(): Promise<Property[]>;
  /** Einsätze seit lokaler Mitternacht (für „heute erledigt“). */
  listTodayOps(): Promise<TodayOp[]>;
  /** Foto hochladen; „gibt es schon“ (Wiederholung nach Abbruch) zählt als Erfolg. */
  uploadPhoto(path: string, blob: Blob): Promise<void>;
  /** Einsatz anlegen; „ID gibt es schon“ (Wiederholung) zählt als Erfolg. */
  insertOperation(row: OperationRow, photoUrls: string[]): Promise<void>;
  /** Ist diese Kennung schon gespeichert? Nicht zu erfahren (kein Netz) → false */
  schonDa?(tabelle: 'operation' | 'route_run', id: string): Promise<boolean>;
  /** Kennt die Datenbank operation.ausfuehrung? null = unklar (offline) — dann Feld zeigen, Speichern hat einen Rückfall */
  ausfuehrungDa?(): Promise<boolean | null>;
  weather(lat: number, lng: number, timeoutMs?: number): Promise<WeatherResult>;
}

export const PHOTO_BUCKET = 'photos';
export const STORAGE_PREFIX = 'storage:';

const GPS_PROOF_COLS = ['gps_at', 'gps_mocked', 'end_lat', 'end_lng', 'end_accuracy_m', 'end_gps_at', 'end_mocked'] as const;

const missingColumn = (e: { code?: string; message?: string }) =>
  e.code === '42703' || e.code === 'PGRST204' || /does not exist|could not find/i.test(e.message ?? '');

/** Netz weg / Zeitüberschreitung? Dann bleibt der Einsatz auf dem Gerät und wird später gesendet. */
export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const err = e as { name?: string; message?: string; originalError?: unknown } | null;
  if (err?.name === 'StorageUnknownError' || err?.name === 'AbortError') return true;
  const m = String(err?.message ?? e ?? '');
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|timeout|zeitüberschreitung|aborted|offline/i.test(m);
}

function withTimeout<T>(p: PromiseLike<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error($t('wd.einsatz.backend.timeoutZeitueberschreitung'))), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Wetter-Snapshot vom winterdex-backend (Cloudflare Worker → Wetterdienst, Herkunft in `source`, wetterQuelle.ts), wie die App. */
export async function requestWeather(
  cfg: { url: string; token: string } | undefined,
  lat: number,
  lng: number,
  timeoutMs = 12000,
): Promise<WeatherResult> {
  if (!cfg?.url || !cfg.token) return { weather: null, netError: false };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res: Response;
    try {
      res = await fetch(`${cfg.url.replace(/\/+$/, '')}/weather/snapshot`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.token}` },
        // M5 „B13“ (Worker ab 0.9.2): Merkmal „quellen“ — das Dashboard nimmt die Herkunft aus `weather.source`
        // (wetterQuelle.ts, Zweig feat/quelle-staatlich); nur dann liefert der Server staatliche/DWD-Werte.
        body: JSON.stringify({ lat, lng, quellen: WETTER_QUELLEN }),
        signal: controller.signal,
      });
    } catch {
      return { weather: null, netError: true };
    }
    if (!res.ok) return { weather: null, netError: res.status >= 500 || res.status === 429 };
    const data = (await res.json().catch(() => null)) as { weather?: WeatherSnapshot } | null;
    return { weather: data?.weather ?? null, netError: false };
  } finally {
    clearTimeout(timer);
  }
}

export function supabaseBackend(
  sb: SupabaseClient,
  weatherCfg: { url: string; token: string } | undefined,
): EinsatzBackend {
  return {
    async listProperties() {
      const { data, error } = await fetchAllOf(() => sb.from('property').select('*'), [['name']]);
      if (error) throw error;
      // Tour-Reihenfolge (teamweit), leere zuletzt, dann Name
      return ((data ?? []) as Property[]).sort(nachTour);
    },

    async listTodayOps() {
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      const { data, error } = await fetchAllOf(
        () =>
          sb
            .from('operation')
            .select('id, property_id, started_at, canceled')
            .gte('started_at', midnight.toISOString()),
        [['started_at']],
      );
      if (error) throw error;
      return (data ?? []) as unknown as TodayOp[];
    },

    async uploadPhoto(path, blob) {
      const { error } = await withTimeout(
        sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false }),
        60000,
      );
      if (error && !/exists|duplicate/i.test(error.message ?? '')) throw error;
    },

    async insertOperation(row, photoUrls) {
      const full: Record<string, unknown> = { ...row, photo_urls: photoUrls };
      const ins = (r: Record<string, unknown>) => withTimeout(sb.from('operation').insert(r), 30000);
      // Hand/Gerät/Fahrzeug: Datenbank ohne die Spalte → ohne sie erneut, Angabe in der Notiz (api.ts insertMitAusfuehrung)
      let { error } = await insertMitAusfuehrung(ins, full);
      // Datenbank noch ohne GPS-Prüfnachweis-Spalten: ohne sie speichern (Nachweis nie blockieren) — wie die App.
      if (error && missingColumn(error)) {
        for (const k of GPS_PROOF_COLS) delete full[k];
        ({ error } = await insertMitAusfuehrung(ins, full));
      }
      // Datenbank noch ohne „Zustand vor Ort“: ohne ihn speichern (Nachweis nie blockieren)
      if (error && 'zustand' in full && missingColumn(error)) {
        delete full.zustand;
        ({ error } = await insertMitAusfuehrung(ins, full));
      }
      if (error && error.code !== '23505') throw error; // 23505 = ID schon vorhanden (Wiederholung)
    },

    weather: (lat, lng, timeoutMs) => requestWeather(weatherCfg, lat, lng, timeoutMs),
    ausfuehrungDa: () => ausfuehrungSpalte(sb).catch(() => null),
    schonDa: (tabelle, id) => zeileDa(sb, tabelle, id),

    listRoutes: () => fetchRoutes(sb),
    getRoute: (id) => fetchRoute(sb, id),

    async saveRoute(row) {
      const { error } = await withTimeout(sb.from('route').upsert(row), 20000);
      if (error) throw error;
    },

    aendereRoute: (id, felder) => withTimeout(aendereTour(sb, id, felder), 20000),

    async listTodayRuns() {
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      return mitHeutigenStrassen(sb, await fetchRuns(sb, { from: midnight, all: true }), () => true);
    },

    listRouteRuns: async (routeId, limit) => mitHeutigenStrassen(sb, await fetchRuns(sb, { routeId, limit }), (r) => isToday(r.started_at)),
    getRun: (id) => fetchRun(sb, id),
    getStrassen: (id) => fetchStrassen(sb, id),

    async insertRun(row, photoUrls) {
      const full: Record<string, unknown> = { ...row, photo_urls: photoUrls };
      if (!row.abschnitte?.length) delete full.abschnitte;
      const ins = () => withTimeout(sb.from('route_run').insert(full), 30000);
      let { error } = await ins();
      // Datenbank noch ohne Touren: Kurzfassung in die Notiz, ohne Liste nochmal (Nachweis nie blockieren) — wie die App
      if (error && 'abschnitte' in full && missingColumn(error)) {
        const kurz = deutsch(() => tourNotizKurz(row.abschnitte ?? []));
        delete full.abschnitte;
        if (kurz) full.notes = [row.notes, kurz].filter(Boolean).join(' ');
        ({ error } = await ins());
      }
      if (error && 'zustand' in full && missingColumn(error)) {
        delete full.zustand;
        ({ error } = await ins());
      }
      if (error && error.code !== '23505') throw error; // 23505 = ID schon vorhanden (Wiederholung)
    },

    // eine Quelle für alle Grenzen: src/winterdex/pro.ts (frisch gefragt — hier wird über Anlegen/Aktivieren entschieden).
    // Unklar → letzter sicherer Stand, sonst ProUnklarError (nicht mehr „im Zweifel Pro“).
    isPro: () => orgProFuerGrenze(sb),
  };
}
