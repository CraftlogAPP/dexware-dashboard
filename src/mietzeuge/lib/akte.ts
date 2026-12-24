// Mietzeuge Web — reine Helfer über die geladene Mietakte (ohne React, testbar mit Node: tests/mietzeuge-web.test.mjs).
// Gleiche Regeln wie die App (Mietzeuge/mobile/src/lib/protocols.ts, data/household.ts, lib/entitlement.ts), aber über
// übergebene Listen statt über den Gerätespeicher. Nur lesen — geändert wird in der App.
import type { Defect, FileRef, Flat, Item, PointId, Protocol, ProtocolKind, Reading, Room } from '../types';
import { POINTS, PROTOCOL_KINDS } from '../types';

export const WEB_BASE = 'https://mietzeuge.dexware.app';
/** Link zur öffentlichen Prüfseite (wie die App, lib/protocols.ts → verifyUrl). */
export const verifyUrl = (code: string) => `${WEB_BASE}/verify/?c=${encodeURIComponent(code)}`;

/** Alles, was der Browser von der Mietakte geladen hat (RLS: nur die eigene Mietakte). */
export interface Akte {
  org: { id: string; name: string; land: 'DE' | 'AT' | 'CH' };
  role: 'owner' | 'member';
  flats: Flat[];
  /** Räume einschließlich entfernter (abgeschlossene Protokolle zeigen ihre Räume von damals) */
  rooms: Room[];
  protocols: Protocol[];
  items: Item[];
  readings: Reading[];
  defects: Defect[];
}

/** Wohnungen wie die App: aktuelle (ohne Auszug) zuerst, dann neueste, Beispiel zuletzt. */
export function flatsSorted(flats: Flat[]): Flat[] {
  return flats
    .filter((f) => !f.deleted)
    .sort(
      (a, b) =>
        Number(!!a.is_demo) - Number(!!b.is_demo) ||
        Number(!!a.move_out) - Number(!!b.move_out) ||
        (b.move_in ?? b.created_at ?? '').localeCompare(a.move_in ?? a.created_at ?? ''),
    );
}

/**
 * Wohnungs-Paket freigeschaltet? NUR der Server setzt flat.unlocked_at (Kauf in der App → Webhook → unlock_flat).
 * Beispielwohnungen zeigen in der App alles — hier wie dort. Im Browser gibt es keinen Kauf und keinen Testschalter.
 */
export const isUnlocked = (f?: Pick<Flat, 'unlocked_at' | 'is_demo'> | null) => !!f && (!!f.unlocked_at || !!f.is_demo);

/** Räume der Wohnung (aktuelle, ohne entfernte), sortiert wie die App. */
export function roomsOfFlat(a: Akte, flatId: string): Room[] {
  return a.rooms.filter((r) => r.flat_id === flatId && !r.deleted).sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0) || x.name.localeCompare(y.name));
}

/**
 * Räume, wie sie für DIESES Protokoll gelten (App: protocolRooms). Abgeschlossene Protokolle zeigen ihre Räume mit den
 * Namen vom Abschluss (snap) — auch wenn ein Raum inzwischen umbenannt oder entfernt wurde.
 */
export function protocolRooms(a: Akte, p: Protocol): Room[] {
  if (p.status === 'draft' || !p.snap) return roomsOfFlat(a, p.flat_id);
  const names = p.snap.rooms ?? {};
  return a.rooms
    .filter((r) => r.flat_id === p.flat_id && (names[r.id] != null || !r.deleted))
    .map((r) => (names[r.id] != null ? { ...r, name: names[r.id] } : r))
    .sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0) || x.name.localeCompare(y.name));
}

export const protocolsOf = (a: Akte, flatId: string): Protocol[] =>
  a.protocols
    .filter((p) => p.flat_id === flatId && !p.deleted)
    .sort((x, y) => y.date.localeCompare(x.date) || (y.created_at ?? '').localeCompare(x.created_at ?? ''));

export const itemsOf = (a: Akte, protocolId: string): Item[] => a.items.filter((i) => i.protocol_id === protocolId && !i.deleted);
export const readingsOf = (a: Akte, protocolId: string): Reading[] => a.readings.filter((r) => r.protocol_id === protocolId && !r.deleted);
export const defectsOf = (a: Akte, flatId: string): Defect[] =>
  a.defects
    .filter((d) => d.flat_id === flatId && !d.deleted)
    .sort((x, y) => Number(x.status === 'fixed') - Number(y.status === 'fixed') || (y.found_on ?? '').localeCompare(x.found_on ?? ''));

/** Das (älteste) Einzugsprotokoll und das Auszugsprotokoll einer Wohnung — wie die App. */
export function moveInOf(a: Akte, flatId: string): Protocol | undefined {
  return protocolsOf(a, flatId)
    .filter((p) => p.kind === 'move_in')
    .sort((x, y) => x.date.localeCompare(y.date))[0];
}
export function moveOutOf(a: Akte, flatId: string): Protocol | undefined {
  return protocolsOf(a, flatId).find((p) => p.kind === 'move_out');
}

export interface Progress {
  done: number;
  total: number;
  defects: number;
  photos: number;
  pct: number;
}
export function progress(items: Item[]): Progress {
  const done = items.filter((i) => i.state !== 'open').length;
  const defects = items.filter((i) => i.state === 'defect').length;
  const photos = items.reduce((n, i) => n + (i.files?.length ?? 0), 0);
  return { done, total: items.length, defects, photos, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
}

export const pointLabel = (point: PointId) => POINTS[point]?.label ?? 'Sonstiges';

/** Stand der Unterschriften (SVG-Pfade aus dem Protokoll). */
export function signState(p: Protocol): { tenant: boolean; other: boolean; needsOther: boolean; text: string } {
  const tenant = !!p.sign_tenant_svg;
  const other = !!p.sign_other_svg;
  const needsOther = (p.other_role ?? 'none') !== 'none';
  const text =
    tenant && (other || !needsOther)
      ? needsOther
        ? 'Beide haben unterschrieben'
        : 'Unterschrieben (allein)'
      : tenant
        ? 'Nur Mieter/in hat unterschrieben'
        : other
          ? 'Nur die Gegenseite hat unterschrieben'
          : 'Noch nicht unterschrieben';
  return { tenant, other, needsOther, text };
}

/** Prüfcode-Stand eines Protokolls (Wortwahl wie die App: „Prüfcode“, nicht „fälschungssicher“). */
export function sealState(p: Protocol): 'code' | 'hash' | 'draft' {
  if (p.seal_code) return 'code';
  if (p.chain_hash && p.status !== 'draft') return 'hash';
  return 'draft';
}

// ---------------------------------------------------------------------------- Vergleich Einzug ↔ Auszug (App: compare)
export type CompareKind = 'same' | 'new_defect' | 'preexisting' | 'fixed' | 'unknown';
export interface CompareRow {
  room: Room;
  point: PointId;
  before?: Item;
  after?: Item;
  kind: CompareKind;
}
export function compare(a: Akte, before: Protocol, after: Protocol): CompareRow[] {
  const b = itemsOf(a, before.id);
  const af = itemsOf(a, after.id);
  const out: CompareRow[] = [];
  const roomMap = new Map<string, Room>();
  for (const r of [...protocolRooms(a, before), ...protocolRooms(a, after), ...roomsOfFlat(a, before.flat_id)]) if (!roomMap.has(r.id)) roomMap.set(r.id, r);
  for (const room of [...roomMap.values()].sort((x, y) => (x.sort ?? 0) - (y.sort ?? 0) || x.name.localeCompare(y.name))) {
    const points = new Set<PointId>([...b, ...af].filter((i) => i.room_id === room.id).map((i) => i.point));
    for (const point of points) {
      const bs = b.filter((i) => i.room_id === room.id && i.point === point);
      const as = af.filter((i) => i.room_id === room.id && i.point === point);
      // „Weiteren Prüfpunkt hinzufügen“ gibt es je Raum beliebig oft, alle heißen „Sonstiges“. Welcher vom Einzug zu welchem vom Auszug
      // gehört, ist dann nicht bekannt: jeder eine eigene Zeile, ohne Vergleich. Vorher fehlte jeder ab dem zweiten, auch mit Mangel.
      if (point === 'other' && (bs.length > 1 || as.length > 1)) {
        for (const before of bs) out.push({ room, point, before, kind: 'unknown' });
        for (const after of as) out.push({ room, point, after, kind: 'unknown' });
        continue;
      }
      // Derselbe Punkt doppelt (auf zwei Handys zugleich angelegt): Der Mangel zählt
      const bi = bs.find((i) => i.state === 'defect') ?? bs[0];
      const ai = as.find((i) => i.state === 'defect') ?? as[0];
      let kind: CompareKind = 'unknown';
      if (bi?.state === 'defect' && ai?.state === 'defect') kind = 'preexisting';
      else if (bi?.state === 'defect' && ai?.state === 'ok') kind = 'fixed';
      else if (ai?.state === 'defect') kind = bi?.state === 'ok' ? 'new_defect' : 'unknown';
      // „Unverändert“ nur bei gleichem Zustand: „Nicht vorhanden“ nach einem Mangel ist es nicht
      else if (ai && ai.state !== 'open' && ai.state === bi?.state) kind = 'same';
      out.push({ room, point, before: bi, after: ai, kind });
    }
  }
  return out;
}

/**
 * „Keine Mängel“ gilt nur für geprüfte Punkte. Sind im Einzug oder nachher noch welche offen, steht es dabei (wie App).
 * `rows`: alle Zeilen aus compare(), nicht nur die mit Mangel.
 */
export function offenImVergleich(rows: CompareRow[], nachher: ProtocolKind): string[] {
  const satz = (wo: string, items: (Item | undefined)[]): string | null => {
    const da = items.filter((i) => i);
    const offen = da.filter((i) => i?.state === 'open').length;
    return offen ? `Beim ${wo} ${offen === 1 ? 'ist' : 'sind'} ${offen} von ${da.length} Punkten nicht geprüft.` : null;
  };
  const nach = PROTOCOL_KINDS[nachher] ?? PROTOCOL_KINDS.move_out;
  return [satz(PROTOCOL_KINDS.move_in.short, rows.map((r) => r.before)), satz(nach.short, rows.map((r) => r.after))].filter((s): s is string => !!s);
}

export const COMPARE_LABEL: Record<CompareKind, { label: string; tone: 'green' | 'amber' | 'red' | 'muted' }> = {
  same: { label: 'unverändert', tone: 'green' },
  preexisting: { label: 'war schon beim Einzug', tone: 'amber' },
  new_defect: { label: 'neu seit Einzug', tone: 'red' },
  fixed: { label: 'inzwischen behoben', tone: 'green' },
  unknown: { label: 'ohne Vergleich', tone: 'muted' },
};

// ---------------------------------------------------------------------------- Dateien
/** Alle Speicherpfade (Bucket „mietakte“, „<org>/<datei>“) aus Belegen — nur echte Pfade, keine lokalen Reste. */
export function filePaths(files: (FileRef[] | undefined | null)[]): string[] {
  const out = new Set<string>();
  for (const list of files) for (const f of list ?? []) if (f?.path && !f.path.startsWith('local/') && !/^file:/.test(f.path)) out.add(f.path);
  return [...out];
}

export const isImage = (f: FileRef) => !f.mime || f.mime.startsWith('image/');

/** Gekürzte Prüfsumme wie im PDF der App (#…16 Zeichen). */
export const shortHash = (h?: string | null) => (h ? `#${h.slice(0, 16)}` : '');
