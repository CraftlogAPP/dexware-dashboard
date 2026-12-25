// KOPIE aus Wechselplan/mobile/src/lib/format.ts (Stand 02.12.2026, Wechselplan c9e8429) — gleiche Rechnung/Texte wie die App, nur dort ändern und hierher kopieren.
// Anzeige-Helfer (deutsch). Kalendertage kommen aus plan.ts (Ortszeit, nie über toISOString),
// Zeitpunkte sind ISO-Zeitstempel und werden nur zur Anzeige in Ortszeit umgerechnet.
import { addDays, localDay, splitDay, weekday } from './plan';

const pad = (n: number) => String(n).padStart(2, '0');

export const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** „12.11.2026“ */
export function fmtDay(day: string | null | undefined): string {
  const p = day ? splitDay(day) : null;
  return p ? `${pad(p[2])}.${pad(p[1])}.${p[0]}` : '';
}

/** „Do 12.11.“ (Jahr nur, wenn nicht das laufende) */
export function shortDay(day: string): string {
  const p = splitDay(day);
  if (!p) return day;
  const year = p[0] !== new Date().getFullYear() ? String(p[0]) : '';
  return `${WD_SHORT[weekday(day)]} ${pad(p[2])}.${pad(p[1])}.${year}`;
}

/** „Heute“, „Morgen“, „Gestern“, sonst „Donnerstag, 12. November“ */
export function dayLabel(day: string): string {
  const today = localDay();
  if (day === today) return 'Heute';
  if (day === addDays(today, 1)) return 'Morgen';
  if (day === addDays(today, -1)) return 'Gestern';
  return longDay(day);
}

/** „Donnerstag, 12. November“ (+ Jahr, wenn nicht das laufende) */
export function longDay(day: string): string {
  const p = splitDay(day);
  if (!p) return day;
  const year = p[0] !== new Date().getFullYear() ? ` ${p[0]}` : '';
  return `${WD_LONG[weekday(day)]}, ${p[2]}. ${MONTHS[p[1] - 1]}${year}`;
}

export const monthTitle = (y: number, m: number) => `${MONTHS[m - 1]} ${y}`;

/** Zeitspanne „12.–14.11.“ bzw. „28.11.–03.12.“ */
export function fmtRange(from: string, to: string): string {
  if (from === to) return shortDay(from);
  const a = splitDay(from);
  const b = splitDay(to);
  if (!a || !b) return `${from}–${to}`;
  if (a[0] === b[0] && a[1] === b[1]) return `${pad(a[2])}.–${pad(b[2])}.${pad(b[1])}.`;
  return `${pad(a[2])}.${pad(a[1])}.–${pad(b[2])}.${pad(b[1])}.${a[0] !== b[0] ? b[0] : ''}`;
}

/** Uhrzeit eines Zeitstempels: „08:30“ */
export function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Kalendertag eines Zeitstempels in Ortszeit */
export function dayOf(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : localDay(d);
}

/** „Heute, 08:30 Uhr“ / „Freitag, 14. November, 08:30 Uhr“ */
export function fmtWhen(iso: string | null | undefined): string {
  const day = dayOf(iso);
  if (!day) return '';
  return `${dayLabel(day)}, ${fmtTime(iso)} Uhr`;
}

/** Zeitstempel für Verlauf/PDF: „12.11.2026, 08:30“ */
export function fmtStamp(iso: string | null | undefined): string {
  const day = dayOf(iso);
  return day ? `${fmtDay(day)}, ${fmtTime(iso)}` : '';
}

/** „vor 5 Min.“, „heute 14:02“, „gestern 09:10“, „12.11. 08:30“ */
export function ago(iso: string | null | undefined): string {
  if (!iso) return '';
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(diff)) return '';
  if (diff < 60) return 'gerade eben';
  if (diff < 3600) return `vor ${Math.floor(diff / 60)} Min.`;
  const day = dayOf(iso)!;
  if (day === localDay()) return `heute ${fmtTime(iso)}`;
  if (day === addDays(localDay(), -1)) return `gestern ${fmtTime(iso)}`;
  const p = splitDay(day)!;
  return `${pad(p[2])}.${pad(p[1])}. ${fmtTime(iso)}`;
}

/** „7:30“, „0730“, „7“ → „07:30“; null bei Unsinn. */
export function parseTime(s: string): string | null {
  const c = s.trim().replace(/[.h]/g, ':').replace(/\s+/g, '').replace(/uhr$/i, '');
  let m = /^(\d{1,2}):(\d{2})$/.exec(c) ?? /^(\d{1,2})(\d{2})$/.exec(c);
  if (!m) {
    const only = /^(\d{1,2})$/.exec(c);
    if (only) m = [c, only[1], '00'] as unknown as RegExpExecArray;
  }
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** „TT.MM.JJJJ“ / „TT.MM.“ → JJJJ-MM-TT (ohne Jahr: dieses Jahr). */
export function parseUserDay(s: string): string | null {
  const m = /^\s*(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s*$/.exec(s);
  if (!m) return null;
  let y = m[3] ? Number(m[3]) : new Date().getFullYear();
  if (y < 100) y += 2000;
  const day = `${y}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  return splitDay(day) ? day : null;
}

/** Tag + Uhrzeit (HH:MM) in Ortszeit → ISO-Zeitstempel. */
export function combine(day: string, time: string): string | null {
  const p = splitDay(day);
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!p || !t) return null;
  return new Date(p[0], p[1] - 1, p[2], Number(t[1]), Number(t[2]), 0, 0).toISOString();
}

// Währung der Familie (wie mobile/src/lib/waehrung.ts): Beträge stehen in der kleinsten Einheit, es wird nie umgerechnet
export const WAEHRUNGEN: readonly string[] = ['EUR', 'CHF', 'GBP', 'CZK', 'DKK', 'HUF', 'NOK', 'PLN', 'RON', 'SEK', 'USD', 'CAD', 'AUD', 'NZD'];
let aktiv = 'EUR';
/** Setzt loadFamily (data.ts), sobald die Familie geladen ist. Unbekanntes und Leeres = Euro. */
export function setzeWaehrung(w: string | null | undefined): void {
  aktiv = w && WAEHRUNGEN.includes(w) ? w : 'EUR';
}
/** Für „Betrag in …“: € oder das Kürzel (CHF, PLN …) */
export const waehrungKurz = (): string => (aktiv === 'EUR' ? '€' : aktiv);
/** Höchster Betrag einer Ausgabe (kleinste Einheit) wie am Server: Euro 100.000, sonst mehr (Forint, Kronen). */
export const hoechstBetrag = (): number => (aktiv === 'EUR' ? 10_000_000 : 1_000_000_000);

/** Cent → „84,50 €“ (Währung der Familie) */
export function fmtMoney(cents: number): string {
  try {
    // Forint gibt es nur ganz: „12.500 HUF“ statt „12.500,00 HUF“
    return new Intl.NumberFormat('de-DE', { style: 'currency', currency: aktiv, ...(aktiv === 'HUF' && cents % 100 === 0 ? { minimumFractionDigits: 0 } : {}) }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2).replace('.', ',')} ${waehrungKurz()}`;
  }
}

/** „84,50“ / „84.5“ / „1.234,00“ → Cent; null bei Unsinn. */
export function parseMoney(s: string): number | null {
  let c = s.trim().replace(/\s|€/g, '');
  if (!c) return null;
  if (c.includes(',')) c = c.replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(c)) return null;
  const v = Math.round(Number(c) * 100);
  return v > 0 && v <= hoechstBetrag() ? v : null;
}

/** Alter in Jahren aus dem Geburtstag */
export function ageOf(birthdate: string | null | undefined): number | null {
  const p = birthdate ? splitDay(birthdate) : null;
  if (!p) return null;
  const now = new Date();
  let age = now.getFullYear() - p[0];
  if (now.getMonth() + 1 < p[1] || (now.getMonth() + 1 === p[1] && now.getDate() < p[2])) age--;
  return age >= 0 && age < 30 ? age : null;
}

export const TOPICS: { value: 'handover' | 'health' | 'school' | 'money' | 'other'; label: string }[] = [
  { value: 'handover', label: 'Übergabe' },
  { value: 'health', label: 'Gesundheit' },
  { value: 'school', label: 'Schule' },
  { value: 'money', label: 'Geld' },
  { value: 'other', label: 'Sonstiges' },
];
export const topicLabel = (t: string | null | undefined) => TOPICS.find((x) => x.value === t)?.label ?? null;
