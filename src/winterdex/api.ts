import type { SupabaseClient } from '@supabase/supabase-js';
import { geaendertSeit } from '../lib/nurGeaendert';
import { signPhotos } from '../lib/photos';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { fail } from '../lib/orgApi';
import { ausfuehrungNotiz, type Ausfuehrung, type DutyTimes, type Operation, type OperationWithPhotos, type Property } from './types';
import { aktivNachTour } from './tour';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

// Spaltenliste für Einsätze OHNE photo_urls (Base64-Fotos, nur im Detail laden!)
const OPERATION_COLS =
  'id, org_id, property_id, started_at, ended_at, lat, lng, gps_accuracy_m, action, grit_material, grit_amount, weather, notes, performed_by, performer_name, canceled, cancel_reason, canceled_at, created_at';

// GPS-Prüfnachweis-Spalten (gps-pruefnachweis.sql). Einmal je Sitzung prüfen, ob die
// Datenbank sie schon hat — sonst wie bisher ohne sie laden.
const GPS_PROOF_COLS =
  'gps_at, gps_mocked, end_lat, end_lng, end_accuracy_m, end_gps_at, end_mocked, distance_m, end_distance_m, received_at, entry_hash';
let gpsProof: boolean | null = null;
// Kennzeichen „nachgetragen“ vom Server (NACHTRAG-PRUEFUNG-2026-11-21.sql: kein GPS-Beginn und Eingang mehr als 15 Min.
// nach dem Ende). Nur mitladen, wenn die Datenbank die Spalte schon hat — sonst schlüge jede Abfrage fehl.
let nachtragCol: boolean | null = null;
// Ausführung Hand/Gerät/Fahrzeug (NACHTRAG-AUSFUEHRUNG-2026-12-03.sql) — wie „nachgetragen“ nur mitladen, wenn die Spalte da ist
let ausfCol: boolean | null = null;
// Zustand vor Ort (NACHTRAG-BEWEISKRAFT-2026-12-11) — ebenso nur mitladen, wenn die Spalte da ist
let zustandCol: boolean | null = null;
async function opCols(sb: SupabaseClient): Promise<string> {
  const [proof, nachtrag, ausf, zustand] = await Promise.all([
    gpsProof === null ? columnExists(sb, 'operation', 'entry_hash') : gpsProof,
    nachtragCol === null ? columnExists(sb, 'operation', 'nachgetragen') : nachtragCol,
    ausfuehrungSpalte(sb),
    zustandCol === null ? columnExists(sb, 'operation', 'zustand') : zustandCol,
  ]);
  if (gpsProof === null) gpsProof = proof !== false; // wie bisher: nur „Spalte fehlt“ schaltet ab
  // unklar (Netz) → mitladen: scheitert die Abfrage dann, steht das da, statt dass „nachgetragen“ oder der Zustand still
  // fehlt. Beim nächsten Mal wird erneut gefragt.
  nachtragCol = nachtrag;
  zustandCol = zustand;
  return `${gpsProof ? `${OPERATION_COLS}, ${GPS_PROOF_COLS}` : OPERATION_COLS}${nachtrag !== false ? ', nachgetragen' : ''}${ausf !== false ? ', ausfuehrung' : ''}${zustand !== false ? ', zustand' : ''}`;
}

/**
 * Kennt die Datenbank operation.ausfuehrung? true/false je Sitzung gemerkt; null = unklar (Netz) → beim nächsten Mal
 * erneut fragen. Formulare zeigen das Feld nur bei true.
 */
export async function ausfuehrungSpalte(sb: SupabaseClient): Promise<boolean | null> {
  if (ausfCol !== null) return ausfCol;
  const da = await columnExists(sb, 'operation', 'ausfuehrung');
  ausfCol = da;
  return da;
}
/** Einsatz mit Angabe gescheitert, weil die Spalte fehlt (PostgREST PGRST204 / Postgres 42703)? */
export const ausfuehrungFehlt = (e: { code?: string; message?: string } | null | undefined): boolean =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /does not exist|could not find/i.test(e.message ?? '')) && /ausfuehrung/.test(e.message ?? '');

/**
 * Einsatz-Zeile einfügen; mit Angabe Hand/Gerät/Fahrzeug und Datenbank ohne die Spalte: ohne sie erneut, Angabe in die Notiz
 * (der Einsatz ist danach unveränderlich — so geht sie nicht verloren). Gibt den Fehler des letzten Versuchs zurück.
 */
export async function insertMitAusfuehrung(
  insert: (row: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message: string } | null }>,
  row: Record<string, unknown>,
): Promise<{ error: { code?: string; message: string } | null; row: Record<string, unknown> }> {
  const a = row.ausfuehrung as Ausfuehrung | null | undefined;
  if (!a) delete row.ausfuehrung; // ohne Angabe: Zeile genau wie bisher
  let { error } = await insert(row);
  if (a && ausfuehrungFehlt(error)) {
    ausfCol = false;
    delete row.ausfuehrung;
    row.notes = [row.notes, ausfuehrungNotiz(a)].filter(Boolean).join(' ');
    ({ error } = await insert(row));
  } else if (a && !error) ausfCol = true;
  return { error, row };
}

/** Hat die Datenbank diese Spalte? null = unklar (z. B. kein Netz). */
export async function columnExists(sb: SupabaseClient, table: string, column: string): Promise<boolean | null> {
  const { error } = await sb.from(table).select(column).limit(1);
  if (!error) return true;
  if (error.code === '42703' || error.code === 'PGRST204' || /does not exist|could not find/i.test(error.message)) return false;
  return null;
}

/** Einzelnes Objekt per Primärschlüssel — statt alle zu laden und zu filtern. */
export async function fetchProperty(
  sb: SupabaseClient,
  id: string,
): Promise<Property | null> {
  const { data, error } = await sb
    .from('property')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) fail($t('wd.api.objektKonnteNichtGeladen'), error);
  return data as Property | null;
}

export async function fetchProperties(sb: SupabaseClient): Promise<Property[]> {
  const { data, error } = await fetchAllOf(() => sb.from('property').select('*'), [['active', false], ['name']]);
  if (error) fail($t('wd.api.objekteKonntenNichtGeladen'), error);
  // Aktive zuerst, dann Tour-Reihenfolge (teamweit, leere zuletzt), dann Name — ohne Spalte wie bisher nach Name
  return ((data ?? []) as Property[]).sort(aktivNachTour);
}

export interface OperationFilter {
  propertyId?: string;
  /** inklusive, lokale Tagesgrenze */
  from?: Date;
  /** inklusive, lokale Tagesgrenze */
  to?: Date;
  limit?: number;
}

export async function fetchOperations(
  sb: SupabaseClient,
  filter: OperationFilter = {},
): Promise<Operation[]> {
  let q = sb
    .from('operation')
    .select(await opCols(sb))
    .order('started_at', { ascending: false })
    .limit(filter.limit ?? 500);
  if (filter.propertyId) q = q.eq('property_id', filter.propertyId);
  if (filter.from) q = q.gte('started_at', filter.from.toISOString());
  if (filter.to) {
    const end = new Date(filter.to);
    end.setHours(23, 59, 59, 999);
    q = q.lte('started_at', end.toISOString());
  }
  const { data, error } = await q;
  if (error) fail($t('wd.api.einsaetzeKonntenNichtGeladen'), error);
  return (data ?? []) as unknown as Operation[];
}

/** Alle Einsätze im Zeitraum, vollständig (seitenweise, ohne 500er-Grenze) und chronologisch — für die Excel-Liste. */
export async function fetchOperationsAll(
  sb: SupabaseClient,
  filter: { propertyId?: string; from: Date; to: Date },
): Promise<Operation[]> {
  const cols = await opCols(sb);
  const end = new Date(filter.to);
  end.setHours(23, 59, 59, 999);
  const { data, error } = await fetchAllOf<Operation>(() => {
    let q = sb.from('operation').select(cols).gte('started_at', filter.from.toISOString()).lte('started_at', end.toISOString());
    if (filter.propertyId) q = q.eq('property_id', filter.propertyId);
    return q;
  }, [['started_at'], ['id']]);
  if (error) fail($t('wd.api.einsaetzeKonntenNichtGeladen'), error);
  return data;
}

/** Minimale Einsatz-Metadaten für KPIs/„letzter Einsatz"-Logik (schmale Spalten, hohes Limit). */
export interface OpMeta {
  id: string;
  property_id: string;
  started_at: string;
  canceled: boolean;
  /** Maßnahme und Streumittel — für den Kontroll-Status der Karte „Heute Nacht“ (gestreut/geräumt/kontrolliert) */
  action: string;
  grit_material: string | null;
}

export async function fetchOperationMeta(sb: SupabaseClient): Promise<OpMeta[]> {
  // Vollständig: alle Einsätze der letzten 31 Tage (Kennzahlen 24 h / 7 Tage) + je Objekt ohne Einsatz
  // darin der jüngste ältere („letzter Einsatz“) — wie mit kompletter Historie.
  const { data, error } = await fetchLatestWindow<OpMeta>({
    sb,
    table: 'operation',
    cols: 'id, property_id, started_at, canceled, action, grit_material',
    dateCol: 'started_at',
    unitCol: 'property_id',
    units: { table: 'property' },
    windowDays: 31,
    canceled: true,
  });
  if (error) fail($t('wd.api.einsatzDatenKonntenNicht'), error);
  return data;
}

/** Einzelner Einsatz inkl. Beweisfotos (Base64-Daten-URIs). */
export async function fetchOperationWithPhotos(
  sb: SupabaseClient,
  id: string,
): Promise<OperationWithPhotos> {
  const { data, error } = await sb
    .from('operation')
    .select(`${await opCols(sb)}, photo_urls`)
    .eq('id', id)
    .single();
  if (error) fail($t('wd.api.einsatzKonnteNichtGeladen'), error);
  return (await signPhotos(sb, withPhotoTotal(data))) as unknown as OperationWithPhotos;
}

// ── Schreiben (Format identisch zur Mobile-App, supabaseRepository.ts) ──────

export interface PropertyInput {
  name: string;
  address: string;
  customer_name: string | null;
  customer_contact: string | null;
  areas: string | null;
  duty_times: DutyTimes;
  notes: string | null;
  active: boolean;
}

/**
 * Feste Kennung für ein NEUES Objekt — einmal je Formular festgelegt (nicht je Speicherversuch): Ging die Antwort
 * des ersten Versuchs verloren (Funkloch, Zeitüberschreitung), schreibt der zweite dieselbe Zeile (Upsert) statt ein
 * zweites Objekt anzulegen bzw. fälschlich an der Gratis-Grenze zu scheitern (wie App 737a926, Tagescheck 26.11.2026).
 */
export interface NeuesObjekt {
  id: string;
  created_at: string;
}
export function neuesObjekt(): NeuesObjekt {
  return { id: crypto.randomUUID(), created_at: new Date().toISOString() };
}

/** Zeile der Tabelle property — EINE Stelle für Formular und Import (Format wie app-seitiges saveProperty). */
export function propertyRow(
  orgId: string,
  input: PropertyInput,
  existing?: Property,
  /** Punkt = setzen · null = leeren · nicht angegeben = der bisherige */
  location?: { lat: number; lng: number } | null,
  neu?: NeuesObjekt,
): Property {
  return {
    id: existing?.id ?? neu?.id ?? crypto.randomUUID(),
    org_id: orgId,
    name: input.name,
    address: input.address,
    lat: location === null ? null : (location?.lat ?? existing?.lat ?? null),
    lng: location === null ? null : (location?.lng ?? existing?.lng ?? null),
    customer_name: input.customer_name,
    customer_contact: input.customer_contact,
    areas: input.areas,
    duty_times: input.duty_times,
    notes: input.notes,
    active: input.active,
    created_at: existing?.created_at ?? neu?.created_at ?? new Date().toISOString(),
  };
}

/** Räumzeiten, die sich gegenüber einem der Stände geändert haben. Fehlend und leer sind gleich, die Reihenfolge ist egal. */
function neueRaeumzeiten(staende: readonly { duty_times?: DutyTimes | null }[], neu: DutyTimes): DutyTimes {
  const out: DutyTimes = {};
  for (const k of ['mo_fr', 'sa', 'so'] as const) {
    if (staende.some((s) => (s.duty_times?.[k] ?? '') !== (neu[k] ?? ''))) out[k] = neu[k] ?? '';
  }
  return out;
}

/**
 * Bestehendes Objekt ändern: schickt nur, was sich gegenüber den Ständen geändert hat (25.12.2026). Bis dahin ging die ganze Zeile
 * hinaus. Ein länger offener Tab setzte damit zurück, was inzwischen jemand anderes eingetragen hatte: Räumzeiten,
 * Ansprechperson, Notiz, und ein pausiertes Objekt war wieder aktiv.
 * Adresse und Standort gehören zusammen: Es steht nie die Adresse von hier neben dem Standort von jemand anderem.
 * @param staende  zuerst das Objekt, wie es hier geöffnet wurde, danach was ohne Antwort gesendet wurde (kann gespeichert sein)
 */
async function aendereProperty(sb: SupabaseClient, staende: readonly Property[], zeile: Property, location: { lat: number; lng: number } | null | undefined): Promise<void> {
  const offen = staende[0];
  const { lat: _lat, lng: _lng, duty_times, ...rest } = zeile;
  const felder: Partial<Property> = geaendertSeit(staende, rest);
  const fehler = (e: { message: string } | null) => fail($t('wd.api.objektKonnteNichtGespeichert'), e);

  // Räumzeiten sind EIN Feld in der Datenbank: nur die hier geänderten Tage in den Stand von jetzt einsetzen
  const zeiten = neueRaeumzeiten(staende, duty_times ?? {});
  if (Object.keys(zeiten).length) {
    const { data, error } = await sb.from('property').select('duty_times').eq('id', offen.id).maybeSingle();
    if (error) fehler(error);
    if (!data) throw new Error($t('wd.objektLoeschen.diesesObjektGibtEs'));
    felder.duty_times = { mo_fr: '', sa: '', so: '', ...((data as { duty_times?: DutyTimes | null }).duty_times ?? {}), ...zeiten };
  }

  const adresseNeu = 'address' in felder;
  const senden = async (f: Partial<Property>, adresse?: string): Promise<boolean> => {
    if (!Object.keys(f).length) return true;
    const q = sb.from('property').update(f).eq('id', offen.id);
    const { data, error } = await (adresse === undefined ? q : q.eq('address', adresse)).select('id');
    if (error) fehler(error);
    return !!data?.length;
  };

  let ok: boolean;
  if (location !== undefined && adresseNeu) {
    ok = await senden({ ...felder, lat: location?.lat ?? null, lng: location?.lng ?? null });
  } else if (adresseNeu) {
    // Standort bleibt: Steht am Server noch die Adresse von hier, gilt der Standort dort (vielleicht inzwischen vor Ort gesetzt).
    // Hat jemand auch die Adresse geändert, gehört sein Standort nicht zu unserer → unserer geht mit.
    ok = (await senden(felder, offen.address)) || (await senden({ ...felder, lat: offen.lat, lng: offen.lng }));
  } else {
    ok = await senden(felder);
    // Adresse unverändert, Standort daraus gefunden: nur nachtragen, wenn er noch fehlt und die Adresse noch dieselbe ist
    if (ok && location) {
      const { error } = await sb.from('property').update({ lat: location.lat, lng: location.lng }).eq('id', offen.id).eq('address', offen.address).is('lat', null).select('id');
      if (error) fehler(error);
    }
  }
  if (!ok) nichtGeaendert(await fetchProperty(sb, offen.id));
}

/** Der Server hat keine Zeile geändert (kein Fehler, nur 0 Zeilen): Das Objekt ist weg, oder es fehlt das Recht. */
function nichtGeaendert(da: Property | null): never {
  if (!da) throw new Error($t('wd.objektLoeschen.diesesObjektGibtEs'));
  return fail($t('wd.api.objektKonnteNichtGespeichert'), { message: 'permission denied' });
}

/** Objekt anlegen — Upsert wie app-seitiges saveProperty. Mit `existing`: ändern, nur das Geänderte (aendereProperty). */
export async function saveProperty(
  sb: SupabaseClient,
  orgId: string,
  input: PropertyInput,
  existing?: Property,
  /** neuer Standort (z. B. „Hier stehe ich“), null = leeren (Adresse geändert und nicht gefunden) — sonst bleibt der bisherige */
  location?: { lat: number; lng: number } | null,
  /** neues Objekt: im Formular einmal festgelegte Kennung (neuesObjekt()) — Wiederholen legt nichts doppelt an */
  neu?: NeuesObjekt,
  /** Ändern: was dieses Formular schon gesendet hat, ohne dass eine Antwort kam — wird hier ergänzt */
  versucht: Property[] = [],
): Promise<void> {
  const zeile = propertyRow(orgId, input, existing, location, neu);
  if (existing) {
    const staende = [existing, ...versucht];
    versucht.push(zeile);
    await aendereProperty(sb, staende, zeile, location);
    return;
  }
  const { error } = await sb.from('property').upsert(zeile);
  if (error) fail($t('wd.api.objektKonnteNichtGespeichert'), error);
}

/**
 * Mehrere neue Objekte auf einmal anlegen (Import). Nur insert — vorhandene Objekte werden nie überschrieben.
 * Eine schon vorhandene id (Paket war angekommen, nur die Antwort ging verloren) zählt als angelegt.
 */
export async function insertProperties(sb: SupabaseClient, rows: Property[]): Promise<void> {
  const { error } = await sb.from('property').insert(rows);
  if (error && !(rows.length === 1 && error.code === '23505')) fail($t('wd.api.objekteKonntenNichtAngelegt'), error);
}

/**
 * Wie die App „Hier stehe ich“: Standort eines Objekts setzen (nur Inhaber — Server-Regel). Sonst geht nichts mit.
 * @param adresse  Standort aus dieser Adresse gesucht → nur setzen, wenn sie am Server noch dieselbe ist (sonst false)
 */
export async function savePropertyLocation(sb: SupabaseClient, id: string, lat: number, lng: number, adresse?: string): Promise<boolean> {
  const q = sb.from('property').update({ lat, lng }).eq('id', id);
  const { data, error } = await (adresse === undefined ? q : q.eq('address', adresse)).select('id');
  if (error) fail($t('wd.api.objektKonnteNichtGespeichert'), error);
  if (data?.length) return true;
  const da = await fetchProperty(sb, id);
  if (da && adresse !== undefined && da.address !== adresse) return false;
  return nichtGeaendert(da);
}

export interface OperationInput {
  property_id: string;
  started_at: string;
  ended_at: string | null;
  action: Operation['action'];
  grit_material: string | null;
  grit_amount: string | null;
  notes: string | null;
  performer_name: string | null;
  /** Hand/Gerät/Fahrzeug (optional); nur gesendet, wenn angegeben */
  ausfuehrung?: Ausfuehrung | null;
  /** feste Kennung je Formular (Regel 1 zu Fund 45): ein zweites „Speichern“ nach verlorener Antwort legt nichts doppelt an */
  id?: string;
}

/** Einsatz nachtragen (append-only, wie app-seitiges addOperation — ohne GPS/Fotos). */
export async function addOperation(
  sb: SupabaseClient,
  orgId: string,
  userId: string,
  input: OperationInput,
): Promise<void> {
  const { error } = await insertMitAusfuehrung((row) => sb.from('operation').insert(row), {
    id: input.id ?? crypto.randomUUID(),
    org_id: orgId,
    property_id: input.property_id,
    started_at: input.started_at,
    ended_at: input.ended_at,
    lat: null,
    lng: null,
    gps_accuracy_m: null,
    action: input.action,
    grit_material: input.grit_material,
    grit_amount: input.grit_amount,
    photo_urls: [],
    weather: null,
    notes: input.notes,
    performed_by: userId,
    performer_name: input.performer_name,
    created_at: new Date().toISOString(),
    ausfuehrung: input.ausfuehrung ?? null,
  });
  if (error) fail($t('wd.api.einsatzKonnteNichtGespeichert'), error);
}

/** Einsatz stornieren — bleibt sichtbar, wird nur gekennzeichnet (RPC wie die App). */
export async function cancelOperation(
  sb: SupabaseClient,
  id: string,
  reason: string,
): Promise<void> {
  const { error } = await sb.rpc('cancel_operation', {
    p_operation: id,
    p_reason: reason,
  });
  if (error) fail($t('wd.api.einsatzKonnteNichtStorniert'), error);
}

/** Einsätze eines Objekts im Zeitraum inkl. Fotos — nur für den PDF-Bericht. */
export async function fetchOperationsForReport(
  sb: SupabaseClient,
  propertyId: string,
  from: Date,
  to: Date,
): Promise<OperationWithPhotos[]> {
  const end = new Date(to);
  end.setHours(23, 59, 59, 999);
  const cols = `${await opCols(sb)}, photo_urls`;
  // Vollständig (auch über 1.000 Einsätze im Zeitraum).
  const { data, error } = await fetchAllOf(
    () =>
      sb
        .from('operation')
        .select(cols)
        .eq('property_id', propertyId)
        .gte('started_at', from.toISOString())
        .lte('started_at', end.toISOString()),
    [['started_at']],
  );
  if (error) fail($t('wd.api.berichtsdatenKonntenNichtGeladen'), error);
  return (await signPhotos(sb, (data ?? []).map(withPhotoTotal))) as unknown as OperationWithPhotos[];
}

/**
 * Einsätze eines Objekts in [abIso, bisVorIso) — Grenzen fertig in der richtigen Zeitzone (Ganzjahres-Nachweis im
 * ObjektDex-Bereich, objektdex/jahresnachweis.ts). Vollständig, älteste zuerst. `fotos` = false: Fotos nur zählen
 * (photo_total), nicht signieren und nicht mitgeben.
 */
export async function fetchOperationsBetween(
  sb: SupabaseClient,
  propertyId: string,
  abIso: string,
  bisVorIso: string,
  fotos: boolean,
): Promise<OperationWithPhotos[]> {
  const cols = `${await opCols(sb)}, photo_urls`;
  const { data, error } = await fetchAllOf(
    () => sb.from('operation').select(cols).eq('property_id', propertyId).gte('started_at', abIso).lt('started_at', bisVorIso),
    [['started_at']],
  );
  if (error) fail($t('wd.api.winterdienstEinsaetzeKonntenNich'), error);
  const rows = (data ?? []).map(withPhotoTotal);
  if (!fotos) return rows.map((r) => ({ ...(r as object), photo_urls: [] })) as unknown as OperationWithPhotos[];
  return (await signPhotos(sb, rows)) as unknown as OperationWithPhotos[];
}

/** Gespeicherte Fotozahl merken, bevor nicht signierbare Pfade beim Signieren wegfallen (Bericht nennt die echte Zahl). */
function withPhotoTotal<T>(row: T): T {
  const r = row as Record<string, unknown>;
  return { ...r, photo_total: Array.isArray(r.photo_urls) ? r.photo_urls.length : 0 } as T;
}

