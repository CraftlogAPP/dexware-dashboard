// Stand je Ort für die Listen im Dashboard (Standorte, Objekte, Baustellen, Lager, Spielplätze) — gezählt aus derselben
// Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“ (lib/pruefExport.ts → dueOverview). Reine Logik ohne React,
// getestet in tests/pruef-listen.test.mjs.
import type { PruefConfig } from './config';
import { STATE_ORDER, type UnitState } from './due';

/** Was hier von einer Zeile aus dueOverview().rows gebraucht wird. */
export interface StandZeile {
  siteId: string;
  state: UnitState;
}

export interface OrtStand {
  gesperrt: number;
  ueberfaellig: number;
  nie: number;
  bald: number;
  ok: number;
  /** das Dringendste am Ort; null = nichts zu prüfen (keine Einheiten in Betrieb oder Ort nicht aktiv) */
  stufe: UnitState | null;
}

const FELD: Record<UnitState, 'gesperrt' | 'ueberfaellig' | 'nie' | 'bald' | 'ok'> = {
  blocked: 'gesperrt',
  overdue: 'ueberfaellig',
  never: 'nie',
  soon: 'bald',
  ok: 'ok',
};
const LEER: OrtStand = { gesperrt: 0, ueberfaellig: 0, nie: 0, bald: 0, ok: 0, stufe: null };

export function ortsStaende(rows: readonly StandZeile[]): (siteId: string) => OrtStand {
  const map = new Map<string, OrtStand>();
  for (const r of rows) {
    const s = map.get(r.siteId) ?? { ...LEER };
    s[FELD[r.state]]++;
    if (s.stufe === null || STATE_ORDER[r.state] < STATE_ORDER[s.stufe]) s.stufe = r.state;
    map.set(r.siteId, s);
  }
  return (siteId) => map.get(siteId) ?? LEER;
}

export interface OrtZeile {
  id: string;
  name: string;
  address: string | null;
  operator_name: string | null;
  active: boolean;
}

/** Dringendes zuerst, Orte ohne Bestand dahinter, nicht mehr aktive zuletzt; bei gleichem Stand nach Name. */
export function ortsReihenfolge(stand: (siteId: string) => OrtStand) {
  const rang = (o: OrtZeile) => {
    if (!o.active) return 9;
    const st = stand(o.id).stufe;
    return st === null ? 8 : STATE_ORDER[st];
  };
  return (a: OrtZeile, b: OrtZeile) =>
    rang(a) - rang(b) || a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true }) || (a.id < b.id ? -1 : 1);
}

export type OrtFilter = 'alle' | 'faellig' | 'bald' | 'gesperrt' | 'maengel';

export function ortPasst(filter: OrtFilter, s: OrtStand, offeneMaengel: number): boolean {
  if (filter === 'faellig') return s.ueberfaellig + s.nie > 0;
  if (filter === 'bald') return s.bald > 0;
  if (filter === 'gesperrt') return s.gesperrt > 0;
  if (filter === 'maengel') return offeneMaengel > 0;
  return true;
}

const glatt = (s: string) =>
  s
    .toLocaleLowerCase('de')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');

/** Alle Suchwörter kommen irgendwo in den Texten vor — Groß/klein, Umlautpunkte und Akzente egal, Reihenfolge auch. */
export function sucheTrifft(suche: string, ...texte: (string | null | undefined)[]): boolean {
  const text = glatt(texte.filter(Boolean).join(' '));
  return glatt(suche)
    .split(/\s+/)
    .every((w) => text.includes(w));
}

/** Mängellisten: offene vor behobenen, darin das Schwerste zuerst, darin das Neueste zuerst. */
export function maengelReihenfolge(stufen: readonly { id: string }[]) {
  const rang = (severity: string) => stufen.findIndex((s) => s.id === severity);
  return (
    a: { severity: string; status: string; created_at: string },
    b: { severity: string; status: string; created_at: string },
  ) =>
    Number(a.status !== 'open') - Number(b.status !== 'open') ||
    // behobene nur nach Datum: ihre Einstufung ist erledigt
    (a.status === 'open' ? rang(b.severity) - rang(a.severity) : 0) ||
    Date.parse(b.created_at) - Date.parse(a.created_at);
}

/** Ergebnis-Text der Checkliste („Mängel bei: Plombe, Halterung“) in Abzeichen und Punkte zerlegt. */
export function ergebnisTeile(summary: string): { mangel: boolean; punkte: string } {
  const m = /^Mängel bei: (.+)$/s.exec(summary);
  return { mangel: m !== null, punkte: m?.[1] ?? '' };
}

/** IDs der Einheiten mit offenem Mangel samt Sperr-Vermerk (wie „Vor Ort“); `offen` = offene Mängel bzw. Schäden */
export function gesperrteEinheiten(cfg: Pick<PruefConfig, 'cols'>, offen: readonly object[]): Set<string> {
  const wert = (m: object, spalte: string) => (m as Record<string, unknown>)[spalte];
  return new Set(offen.filter((m) => wert(m, cfg.cols.blocked) === true && wert(m, cfg.cols.unitFk)).map((m) => String(wert(m, cfg.cols.unitFk))));
}

/** Offener Mangel je Einheit, Stufen wie in App und Prüfbericht: „gruen“ nur, wenn alle offenen Mängel grün sind (beobachten). */
export type MangelStufe = 'offen' | 'gruen';
export function mangelStufen(cfg: Pick<PruefConfig, 'cols'>, offen: readonly { severity: string }[]): Map<string, MangelStufe> {
  const stufen = new Map<string, MangelStufe>();
  for (const m of offen) {
    const id = (m as unknown as Record<string, unknown>)[cfg.cols.unitFk];
    if (!id) continue;
    if (m.severity !== 'green') stufen.set(String(id), 'offen');
    else if (!stufen.has(String(id))) stufen.set(String(id), 'gruen');
  }
  return stufen;
}
