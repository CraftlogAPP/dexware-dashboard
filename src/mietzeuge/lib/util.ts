// KOPIE aus Mietzeuge/mobile/src/lib/util.ts (Stand 02.12.2026, Mietzeuge e10a499) — gleiche Regeln/Texte wie die App, nur dort ändern und hierher kopieren.
// Mietzeuge — Datum, Geld, Ampel-Töne.
// Datumsregeln: nie toISOString().slice(0,10) (UTC!), Monatsende kappen.
import type { Land } from '../types';
import { waehrungZeichen } from './landRegeln';

// ---------------------------------------------------------------------------
// Datum
// ---------------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function parseDay(s?: string | null): Date | null {
  if (!s) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
/** Monate addieren, Monatsende kappen (31.01. + 1 M = 28./29.02.). */
export function addMonths(day: string, months: number): string {
  const d = parseDay(day) ?? new Date();
  const y = d.getFullYear();
  const m = d.getMonth() + months;
  const target = new Date(y, m, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return localDay(target);
}
export function addDays(day: string, days: number): string {
  const d = parseDay(day) ?? new Date();
  d.setDate(d.getDate() + days);
  return localDay(d);
}
/** Ganze Kalendertage bis zum Tag (negativ = vorbei). */
export function daysUntil(day?: string | null, from = new Date()): number | null {
  const d = parseDay(day);
  if (!d) return null;
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  return Math.round((d.getTime() - a) / 86400000);
}
export function fmtDay(day?: string | null): string {
  const d = parseDay(day);
  if (!d) return '–';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}
const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_DE = ['Januar', ...MONTHS.slice(1)];
export function monthName(i: number, land: Land = 'DE'): string {
  return (land === 'AT' ? MONTHS : MONTHS_DE)[((i % 12) + 12) % 12];
}
export function fmtMonthYear(day?: string | null, land: Land = 'DE'): string {
  const d = parseDay(day);
  if (!d) return '–';
  return `${monthName(d.getMonth(), land)} ${d.getFullYear()}`;
}
export function relDays(n: number | null): string {
  if (n === null) return '';
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'gestern';
  if (n > 0) return n < 60 ? `in ${n} Tagen` : n < 730 ? `in ${Math.round(n / 30)} Monaten` : `in ${Math.round(n / 365)} Jahren`;
  const a = -n;
  return a < 60 ? `seit ${a} Tagen` : a < 730 ? `seit ${Math.round(a / 30)} Monaten` : `seit ${Math.round(a / 365)} Jahren`;
}
/** Eingabe „12.03.2024“, „2024-03-12“ oder „3/2024“ → YYYY-MM-DD (oder null).
 *  „,“ zählt wie „.“ — der Android-Ziffernblock (decimal-pad) hat je nach Tastatur nur das Komma. */
export function parseUserDay(s: string): string | null {
  const t = s.trim().replace(/,/g, '.');
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(t);
  if (m) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (d.getMonth() !== Number(m[2]) - 1) return null;
    return localDay(d);
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (m) return parseDay(t) ? t : null;
  m = /^(\d{1,2})[./](\d{4})$/.exec(t);
  if (m) return localDay(new Date(Number(m[2]), Number(m[1]) - 1, 1));
  return null;
}
/** Uhrzeit „7:30“, „7.30“, „7,30“ (Android-Ziffernblock hat kein „:“), „0730“, „7“ → „07:30“; null bei Unsinn. */
export function parseUserTime(s: string): string | null {
  const t = s.trim().replace(/[.,h]/g, ':').replace(/\s+/g, '');
  const m = /^(\d{1,2}):(\d{2})$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t) ?? /^(\d{1,2})()$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] || 0);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------------
// Geld
// ---------------------------------------------------------------------------
export function money(v?: number | null, land: Land = 'DE', digits = 0): string {
  if (v === null || v === undefined || !isFinite(v)) return '–';
  const cur = waehrungZeichen(land);
  const vorn = cur === 'CHF'; // Schweiz und Liechtenstein: „CHF 1’500“
  const s = v.toLocaleString(vorn ? 'de-CH' : land === 'AT' ? 'de-AT' : 'de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return vorn ? `${cur} ${s}` : `${s} ${cur}`;
}
/** „1.234,50“ / „1234.5“ / „1 234“ → Zahl */
export function parseMoney(s?: string | null): number | null {
  if (!s) return null;
  let t = s.replace(/[€\s'’]|CHF|EUR|Fr\.?/gi, '');
  // Deutsche Schreibweise: Komma = Dezimaltrenner (auch „341,234“ m³), Punkt davor = Tausender.
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  // Ohne Komma: „1.500“ / „350.000“ sind Tausenderpunkte (sonst würden aus 1.500 € nur 1,50 €).
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  const v = Number(t);
  return isFinite(v) && t !== '' ? v : null;
}
export function moneyInput(v?: number | null): string {
  if (v === null || v === undefined) return '';
  const r = Math.round(v * 100) / 100;
  return (Number.isInteger(r) ? String(r) : r.toFixed(2)).replace('.', ',');
}

// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Ampel
// ---------------------------------------------------------------------------
export const SOON_DAYS = 30;
export type Tone = 'red' | 'amber' | 'green' | 'muted';
const rank: Record<Tone, number> = { muted: 0, green: 1, amber: 2, red: 3 };
export const worst = (a: Tone, b: Tone): Tone => (rank[a] >= rank[b] ? a : b);

/** Ton einer Frist: vorbei = rot, bald = orange, sonst grün. */
export function dueTone(day?: string | null, soon = SOON_DAYS, now = new Date()): Tone {
  const n = daysUntil(day, now);
  if (n === null) return 'muted';
  if (n < 0) return 'red';
  if (n <= soon) return 'amber';
  return 'green';
}

/** „1 Mangel“ / „2 Mängel“, „1 Foto“ / „2 Fotos“ */
export const mangelN = (n: number) => `${n} ${n === 1 ? 'Mangel' : 'Mängel'}`;
export const fotoN = (n: number) => `${n} ${n === 1 ? 'Foto' : 'Fotos'}`;

/** Text, wenn das Laden der Foto-Links fürs PDF zu lange dauert (Netz hängt). */
export const PDF_LADEN_ZU_LANGE = 'Die Fotos für das PDF kamen nicht rechtzeitig. Bitte erneut versuchen.';
/** Wartet höchstens `ms` auf `p`, danach Fehler mit `text` (ein spätes Ergebnis wird verworfen). */
export function mitFrist<T>(p: Promise<T>, ms: number, text: string): Promise<T> {
  return new Promise<T>((ja, nein) => {
    let fertig = false;
    const uhr = setTimeout(() => {
      if (fertig) return;
      fertig = true;
      nein(new Error(text));
    }, ms);
    p.then(
      (v) => {
        if (fertig) return;
        fertig = true;
        clearTimeout(uhr);
        ja(v);
      },
      (e) => {
        if (fertig) return;
        fertig = true;
        clearTimeout(uhr);
        nein(e);
      }
    );
  });
}
