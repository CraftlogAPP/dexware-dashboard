// Standorte, Einheiten, Fälligkeit und offene Mängel laden. Der letzte Stand wird je Konto im Browser gemerkt:
// Ist das Netz weg (Keller, Halle), lässt sich trotzdem eine Prüfung erfassen — mit dem Stand vom letzten Laden.

import { isNetworkError, type OpenDefect, type PruefBackend, type Site, type Unit } from './backend';
import { dueFkOf, isSiteMode, siteFkOf, type PruefConfig } from './config';
import type { InspMeta } from './due';
import { teileOhneErfasstenMangel } from './mangelPunkte';
import { mangelStaende, type MangelStand } from './ortsStand';
import { letzteMessung } from './rows';
import type { Pending } from './store';

export interface PruefData {
  sites: Site[];
  units: Unit[];
  meta: InspMeta[];
  openDefects: OpenDefect[];
  /** true = ohne Netz aus dem Gerätespeicher geladen (Stand vom letzten Laden) */
  offline: boolean;
}

const cacheKey = (app: string, userId: string) => `dexware-${app}-vorort:${userId}`;

export async function loadPruefData(be: PruefBackend, app: string, userId: string): Promise<PruefData> {
  try {
    const [sites, units, meta, openDefects] = await Promise.all([
      be.listSites(),
      be.listUnits(),
      be.listInspectionMeta(),
      be.listOpenDefects(),
    ]);
    try {
      localStorage.setItem(cacheKey(app, userId), JSON.stringify({ sites, units, meta, openDefects }));
    } catch {
      /* nur Komfort */
    }
    return { sites, units, meta, openDefects, offline: false };
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    let cached: Omit<PruefData, 'offline'> | null = null;
    try {
      cached = JSON.parse(localStorage.getItem(cacheKey(app, userId)) ?? 'null') as Omit<PruefData, 'offline'> | null;
    } catch {
      cached = null;
    }
    if (!cached?.sites || !cached.units) throw new Error('Keine Verbindung zum Server. Bitte Internet prüfen und erneut versuchen.');
    return { sites: cached.sites, units: cached.units, meta: cached.meta ?? [], openDefects: cached.openDefects ?? [], offline: true };
  }
}

// --- Messwerte der letzten Prüfung (nur Apps mit cfg.measure) — je Konto gemerkt, damit die Vorbelegung auch im Funkloch da ist ----

const measureKey = (app: string, userId: string) => `dexware-${app}-messwerte:${userId}`;

function measureCache(app: string, userId: string): Record<string, Record<string, string>> {
  try {
    const v = JSON.parse(localStorage.getItem(measureKey(app, userId)) ?? 'null') as Record<string, Record<string, string>> | null;
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/**
 * Messwerte der jüngsten gültigen Prüfung mit Messung — erst wartende (noch nicht übertragene) Prüfungen dieses
 * Geräts, dann der Server, ohne Netz der zuletzt geladene Stand. Nie ein Fehler: Die Vorbelegung ist nur Komfort.
 */
export async function loadLastMeasurements(
  be: PruefBackend,
  app: string,
  userId: string,
  unitId: string,
  unitFk: string,
  pending: Pending[],
): Promise<Record<string, string>> {
  const own = pending
    .filter((p) => String(p.inspection[unitFk]) === unitId)
    .sort((a, b) => b.inspection.started_at.localeCompare(a.inspection.started_at))
    .map((p) => p.inspection);
  const eigene = letzteMessung(own);
  if (eigene) return eigene as Record<string, string>;
  if (!be.lastMeasurements) return {};
  try {
    const m = (await be.lastMeasurements(unitId)) ?? {};
    try {
      localStorage.setItem(measureKey(app, userId), JSON.stringify({ ...measureCache(app, userId), [unitId]: m }));
    } catch {
      /* nur Komfort */
    }
    return m;
  } catch {
    return measureCache(app, userId)[unitId] ?? {};
  }
}

// --- „Geprüft von“, Qualifikation und Unterschrift: je Konto auf diesem Gerät gemerkt (wie in der App) ---------

export interface InspectorPrefs {
  name: string;
  qualification: string;
  /** PNG-Daten-URI oder '' */
  signature: string;
}

const prefsKey = (app: string, userId: string) => `dexware-${app}-pruefer:${userId}`;

export function getPrefs(app: string, userId: string): InspectorPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(prefsKey(app, userId)) ?? 'null') as Partial<InspectorPrefs> | null;
    return {
      name: typeof v?.name === 'string' ? v.name : '',
      qualification: typeof v?.qualification === 'string' ? v.qualification : '',
      signature: typeof v?.signature === 'string' ? v.signature : '',
    };
  } catch {
    return { name: '', qualification: '', signature: '' };
  }
}

export function setPrefs(app: string, userId: string, patch: Partial<InspectorPrefs>): void {
  try {
    localStorage.setItem(prefsKey(app, userId), JSON.stringify({ ...getPrefs(app, userId), ...patch }));
  } catch {
    /* nur Komfort */
  }
}

export function newId(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === 'function') return c.randomUUID();
  // Ersatz für ältere Browser (UUID v4)
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Wartende (noch nicht übertragene) Prüfungen zählen für die Fälligkeit schon mit. Ist eine davon schon am Server (nur ihre
 * Mängel fehlen noch), gilt die hier: Ihre Mängel stehen in withPendingDefects.
 * @param unitFk Spalte, an der die Fälligkeit hängt — dueFkOf(cfg): die Einheit, im Orts-Modus der Ort.
 */
export function withPendingMeta(meta: InspMeta[], pending: Pending[], unitFk: string): InspMeta[] {
  const wartend = new Set(pending.map((p) => p.inspection.id));
  return [
    ...meta.filter((m) => !m.id || !wartend.has(m.id)),
    ...pending.map((p) => ({
      id: p.inspection.id,
      unitId: String(p.inspection[unitFk]),
      type: p.inspection.type,
      startedAt: p.inspection.started_at,
      canceled: false,
      // gesichert, bevor „Trotzdem speichern“ die Mängel selbst eintrug
      ...(p.defects.length === 0 && Object.values(p.inspection.checklist ?? {}).includes('defect') ? { ohneEintrag: true as const } : {}),
    })),
  ];
}

/** Offene Mängel samt denen der wartenden Prüfungen: Auch ohne Netz darf danach nichts grün sein. */
export function withPendingDefects(offen: OpenDefect[], pending: Pending[], cfg: PruefConfig): OpenDefect[] {
  const da = new Set(offen.map((d) => d.id));
  return [
    ...offen,
    ...pending.flatMap((p) =>
      p.defects
        .filter(({ row }) => !da.has(row.id))
        .map(({ row }) => ({
          id: row.id,
          siteId: String(row[siteFkOf(cfg)]),
          unitId: typeof row[cfg.cols.unitFk] === 'string' ? String(row[cfg.cols.unitFk]) : null,
          severity: row.severity,
          blocked: row[cfg.cols.blocked] === true,
        })),
    ),
  ];
}

export interface VorOrtStand {
  /** Prüfungen und offene Mängel samt Wartendem */
  meta: InspMeta[];
  offen: OpenDefect[];
  /** „Mangel offen“ je Teil, an dem die Prüfung hängt: Einheit, im Orts-Modus Ort */
  mangel: Map<string, MangelStand>;
  /** false = gemerkter Stand von vor dem 24.12.2026: Ob Mängel fehlen, ist unbekannt, also kein Grün */
  gruenErlaubt: boolean;
}

/** Eine Rechnung für alle Listen von „Vor Ort“. */
export function vorOrtStand(cfg: PruefConfig, data: Pick<PruefData, 'meta' | 'openDefects'>, pending: Pending[]): VorOrtStand {
  const meta = withPendingMeta(data.meta, pending, dueFkOf(cfg));
  const offen = withPendingDefects(data.openDefects, pending, cfg);
  // Dieselbe Regel wie am Server-Stand noch einmal: Eine wartende neue Prüfung überholt die alte ohne Eintrag.
  const alt = teileOhneErfasstenMangel(
    meta.map((m) => ({ id: m.id ?? '', type: m.type, startedAt: m.startedAt, canceled: m.canceled, checklist: m.ohneEintrag ? { punkt: 'defect' } : undefined, teil: m.unitId })),
    [],
    (p) => p.teil,
    cfg.dueKind,
  );
  return {
    meta,
    offen,
    mangel: mangelStaende(cfg, offen, (d) => (isSiteMode(cfg) ? d.siteId : d.unitId), alt),
    gruenErlaubt: data.meta.every((m) => !!m.id),
  };
}
