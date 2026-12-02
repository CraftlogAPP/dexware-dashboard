// KOPIE aus Wechselplan/mobile/src/lib/plan.ts (Stand 02.12.2026, Wechselplan c9e8429) — gleiche Rechnung/Texte wie die App, nur dort ändern und hierher kopieren.
// Plan-Rechnung als reine Funktionen (ohne React, ohne Speicher) — läuft in der App und in den Unit-Tests
// (node --test tests/). Muster + Ausnahmen → wer hat welchen Tag, nächste Übergabe, Anteil Nächte.
//
// Kalendertage sind Texte „JJJJ-MM-TT“. Gerechnet wird mit einer Tagesnummer auf UTC-Basis (Date.UTC), damit
// Sommerzeit-Umstellungen nie einen Tag verschieben. Ein Tag „gehört“ dem Elternteil, bei dem das Kind die
// Nacht verbringt, die an diesem Tag beginnt. Gewechselt wird zur Übergabe-Uhrzeit.
import type { PlanOverride, PlanPattern, Slot } from '../types';

// --------------------------------------------------------------------------------------------------
// Tage
// --------------------------------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
const DAY_MS = 86_400_000;

/** „JJJJ-MM-TT“ → [Jahr, Monat (1–12), Tag] oder null, wenn es den Tag nicht gibt. */
export function splitDay(day: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return [y, mo, d];
}

export const isDay = (day: string | null | undefined): day is string => !!day && splitDay(day) !== null;

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, month: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

/** Fortlaufende Tagesnummer (Tage seit 1970-01-01), zeitzonenfrei. */
export function dayNum(day: string): number {
  const p = splitDay(day);
  if (!p) return NaN;
  return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / DAY_MS);
}

export function fromDayNum(n: number): string {
  const d = new Date(n * DAY_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function makeDay(y: number, month: number, d: number): string {
  return `${y}-${pad(month)}-${pad(d)}`;
}

export function addDays(day: string, n: number): string {
  return fromDayNum(dayNum(day) + n);
}

/** Abstand in Kalendertagen (b − a). */
export function diffDays(a: string, b: string): number {
  return dayNum(b) - dayNum(a);
}

/** Wochentag: 0 = Montag … 6 = Sonntag. */
export function weekday(day: string): number {
  return (((dayNum(day) + 3) % 7) + 7) % 7; // 1970-01-01 war ein Donnerstag
}

/** Montag der Woche, in der `day` liegt. */
export function mondayOf(day: string): string {
  return addDays(day, -weekday(day));
}

/** Kalendertag eines Zeitpunkts in der Ortszeit des Geräts (nie über toISOString). */
export function localDay(d: Date = new Date()): string {
  return makeDay(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Alle Tage von `from` bis `to` (einschließlich). */
export function dayRange(from: string, to: string): string[] {
  const a = dayNum(from);
  const b = dayNum(to);
  const out: string[] = [];
  for (let n = a; n <= b && out.length < 800; n++) out.push(fromDayNum(n));
  return out;
}

/** Monatsraster (Montag zuerst): Wochen à 7 Felder, Tage außerhalb des Monats = null. */
export function monthGrid(y: number, month: number): (string | null)[][] {
  const first = makeDay(y, month, 1);
  const lead = weekday(first);
  const count = daysInMonth(y, month);
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= count; d++) cells.push(makeDay(y, month, d));
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Monat verschieben: (2026, 12) + 1 → (2027, 1). */
export function shiftMonth(y: number, month: number, by: number): [number, number] {
  const idx = y * 12 + (month - 1) + by;
  return [Math.floor(idx / 12), (idx % 12) + 1];
}

/** „18:00“ / „18:00:00“ → Minuten seit Mitternacht (Unsinn → 18:00). */
export function timeToMinutes(t: string | null | undefined): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
  if (!m) return 18 * 60;
  return Math.min(23, Number(m[1])) * 60 + Math.min(59, Number(m[2]));
}

export function shortTime(t: string | null | undefined): string {
  const min = timeToMinutes(t);
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
}

export const otherSlot = (s: Slot): Slot => (s === 'a' ? 'b' : 'a');

// --------------------------------------------------------------------------------------------------
// Wer hat welchen Tag?
// --------------------------------------------------------------------------------------------------
export interface Resolved {
  slot: Slot;
  source: 'pattern' | 'override';
  pattern: PlanPattern | null;
  override: PlanOverride | null;
}

const appliesTo = (rowChild: string | null, childId: string | null) => rowChild === null || rowChild === childId;

/** Muster, das an `day` für dieses Kind gilt: eigenes Muster des Kindes vor „alle Kinder“, sonst das jüngste. */
export function patternFor(day: string, childId: string | null, patterns: PlanPattern[]): PlanPattern | null {
  const n = dayNum(day);
  let best: PlanPattern | null = null;
  let bestRank = -1;
  for (const p of patterns) {
    if (!appliesTo(p.child_id, childId)) continue;
    const s = dayNum(p.start_date);
    if (!(s <= n)) continue;
    if (p.valid_until && dayNum(p.valid_until) < n) continue;
    const rank = (p.child_id !== null && p.child_id === childId ? 1 : 0) * 1e9 + s;
    if (rank > bestRank || (rank === bestRank && best && p.created_at > best.created_at)) {
      best = p;
      bestRank = rank;
    }
  }
  return best;
}

export function patternSlot(p: PlanPattern, day: string): Slot | null {
  if (!p.cycle_days || p.slots.length !== p.cycle_days) return null;
  const off = diffDays(p.start_date, day);
  if (off < 0) return null;
  return p.slots[off % p.cycle_days] ?? null;
}

/** Ausnahme an `day`: bei Überschneidung gewinnt die zuletzt angelegte. */
export function overrideFor(day: string, childId: string | null, overrides: PlanOverride[]): PlanOverride | null {
  let best: PlanOverride | null = null;
  for (const o of overrides) {
    if (o.deleted_at || !appliesTo(o.child_id, childId)) continue;
    if (day < o.from_date || day > o.to_date) continue; // JJJJ-MM-TT ist als Text sortierbar
    if (!best || o.created_at >= best.created_at) best = o;
  }
  return best;
}

export function resolveDay(day: string, childId: string | null, patterns: PlanPattern[], overrides: PlanOverride[]): Resolved | null {
  const o = overrideFor(day, childId, overrides);
  const p = patternFor(day, childId, patterns);
  if (o) return { slot: o.slot, source: 'override', pattern: p, override: o };
  if (!p) return null;
  const slot = patternSlot(p, day);
  return slot ? { slot, source: 'pattern', pattern: p, override: null } : null;
}

/** Schnelle Auflösung für viele Tage (Kalender): vorgefiltert und mit Zwischenspeicher. */
export function makeResolver(patterns: PlanPattern[], overrides: PlanOverride[], childId: string | null) {
  const ps = patterns.filter((p) => appliesTo(p.child_id, childId));
  const os = overrides.filter((o) => !o.deleted_at && appliesTo(o.child_id, childId));
  const cache = new Map<string, Resolved | null>();
  return (day: string): Resolved | null => {
    if (cache.has(day)) return cache.get(day)!;
    const r = resolveDay(day, childId, ps, os);
    cache.set(day, r);
    return r;
  };
}

export type Resolver = ReturnType<typeof makeResolver>;

/** Übergabe-Uhrzeit an einem Tag (Muster des Tages, sonst das letzte bekannte, sonst 18:00). */
export function handoverTimeOn(day: string, childId: string | null, patterns: PlanPattern[]): string {
  const p = patternFor(day, childId, patterns) ?? [...patterns].filter((x) => appliesTo(x.child_id, childId)).sort((a, b) => (a.start_date < b.start_date ? 1 : -1))[0];
  return shortTime(p?.handover_time ?? '18:00');
}

export function handoverPlaceOn(day: string, childId: string | null, patterns: PlanPattern[]): string | null {
  return patternFor(day, childId, patterns)?.handover_place ?? null;
}

/** Ist an diesem Tag Übergabe (anderer Elternteil als am Vortag)? */
export function isHandoverDay(day: string, resolve: Resolver): boolean {
  const t = resolve(day);
  const y = resolve(addDays(day, -1));
  return !!t && !!y && t.slot !== y.slot;
}

/** Bei wem ist das Kind gerade (vor der Übergabe-Uhrzeit noch beim Elternteil des Vortags)? */
export function holderAt(now: Date, childId: string | null, patterns: PlanPattern[], overrides: PlanOverride[]): Slot | null {
  const resolve = makeResolver(patterns, overrides, childId);
  const today = localDay(now);
  const t = resolve(today);
  const y = resolve(addDays(today, -1));
  if (!t) return y?.slot ?? null;
  if (y && y.slot !== t.slot) {
    const minutes = now.getHours() * 60 + now.getMinutes();
    if (minutes < timeToMinutes(handoverTimeOn(today, childId, patterns))) return y.slot;
  }
  return t.slot;
}

export interface Handover {
  day: string;
  time: string;
  place: string | null;
  from: Slot;
  to: Slot;
}

/** Nächste Übergabe ab jetzt (heute zählt nur, wenn die Uhrzeit noch nicht vorbei ist). Sucht bis 1 Jahr voraus. */
export function nextHandover(now: Date, childId: string | null, patterns: PlanPattern[], overrides: PlanOverride[]): Handover | null {
  const resolve = makeResolver(patterns, overrides, childId);
  const today = localDay(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  let prev = resolve(addDays(today, -1));
  for (let i = 0; i <= 366; i++) {
    const day = addDays(today, i);
    const cur = resolve(day);
    if (cur && prev && cur.slot !== prev.slot) {
      const time = handoverTimeOn(day, childId, patterns);
      if (i > 0 || minutes < timeToMinutes(time)) return { day, time, place: handoverPlaceOn(day, childId, patterns), from: prev.slot, to: cur.slot };
    }
    prev = cur;
  }
  return null;
}

export interface Share {
  a: number;
  b: number;
  open: number; // Tage ohne Plan
}

/** Nächte je Elternteil im Zeitraum (einschließlich). Nur Zahlen, keine Wertung. */
export function nightsShare(from: string, to: string, resolve: Resolver): Share {
  const out: Share = { a: 0, b: 0, open: 0 };
  for (const day of dayRange(from, to)) {
    const r = resolve(day);
    if (r) out[r.slot]++;
    else out.open++;
  }
  return out;
}

/** Zusammenhängende Abschnitte (für PDF/Übersichten): [{from, to, slot}]. */
export function segments(from: string, to: string, resolve: Resolver): { from: string; to: string; slot: Slot | null }[] {
  const out: { from: string; to: string; slot: Slot | null }[] = [];
  for (const day of dayRange(from, to)) {
    const s = resolve(day)?.slot ?? null;
    const last = out[out.length - 1];
    if (last && last.slot === s) last.to = day;
    else out.push({ from: day, to: day, slot: s });
  }
  return out;
}

// --------------------------------------------------------------------------------------------------
// Muster-Vorlagen (beginnen am Montag; „wer fängt an“ tauscht a/b)
// --------------------------------------------------------------------------------------------------
export interface Preset {
  id: 'week' | '223' | '2255' | 'weekend' | 'custom';
  label: string;
  hint: string;
  slots: Slot[];
}

const S = (s: string): Slot[] => s.split('').map((c) => (c === 'a' ? 'a' : 'b'));

export const PRESETS: Preset[] = [
  { id: 'week', label: 'Woche / Woche', hint: 'Eine Woche hier, eine Woche dort (7/7).', slots: S('aaaaaaabbbbbbb') },
  { id: '223', label: '2-2-3', hint: 'Zwei Tage, zwei Tage, drei Tage — im Wechsel.', slots: S('aabbaaabbaabbb') },
  { id: '2255', label: '2-2-5-5', hint: 'Feste Wochentage plus abwechselnd langes Wochenende.', slots: S('aabbaaaaabbbbb') },
  // Woche 1: Mittwoch-Nacht beim anderen; Woche 2: Mittwoch- sowie Freitag- und Samstag-Nacht beim anderen
  { id: 'weekend', label: 'Jedes zweite Wochenende', hint: 'Unter der Woche bei einem; jedes zweite Wochenende und mittwochs beim anderen.', slots: S('aabaaaa' + 'aababba') },
  { id: 'custom', label: 'Eigenes Muster', hint: '1 bis 4 Wochen, Tage selbst antippen.', slots: S('aaaaaaabbbbbbb') },
];

export function invertSlots(slots: Slot[]): Slot[] {
  return slots.map(otherSlot);
}
