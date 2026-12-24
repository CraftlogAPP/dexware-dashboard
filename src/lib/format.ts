// App-neutrale Formatierungs-Helfer (keine Domain-Imports).
import { sprache } from '../i18n/index.ts';
import { $t, $gebiet } from '../i18n/index.ts';
import { laengeWert, usMasse } from './masse.ts';
import '../i18n/de/rahmen.ts';

/** 24-Stunden-Uhr fest auf Deutsch (wie bisher); andere Sprachen nach dem Gebietsschema (en-US: 12 h) */
const uhr24 = (): Intl.DateTimeFormatOptions => (sprache() === 'de' ? { hourCycle: 'h23' } : {});
/** Zone nur angenommen (UTC: Betrieb außerhalb DE/AT/CH ohne Zeitzone) → Kürzel hinter der Uhrzeit */
const zonenKuerzel = (timeZone?: string): string => (timeZone === 'UTC' ? ' UTC' : '');

// Ohne timeZone: Ortszeit des Geräts (wie bisher überall im Dashboard). Nachweise (WinterDex-Fahrt, PDF) geben seit
// 26.11.2026 die Zeitzone des Betriebs fest mit (winterdex/nachweisZeit.ts) — sonst verschöbe ein Laptop im Urlaub
// oder ein PC auf UTC alle Uhrzeiten im Nachweis.
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmtFuer(art: 'datum' | 'zeit', timeZone?: string): Intl.DateTimeFormat {
  const loc = $gebiet('de-DE');
  const k = `${loc}|${art}|${timeZone ?? ''}`;
  let f = fmtCache.get(k);
  if (!f) {
    const tz = timeZone ? { timeZone } : {};
    f =
      art === 'datum'
        ? new Intl.DateTimeFormat(loc, { day: '2-digit', month: '2-digit', year: 'numeric', ...tz })
        : new Intl.DateTimeFormat(loc, { hour: '2-digit', minute: '2-digit', ...uhr24(), ...tz });
    fmtCache.set(k, f);
  }
  return f;
}

export function fmtDate(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  return fmtFuer('datum', timeZone).format(new Date(iso));
}

export function fmtDateTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return $t('rahmen.lib.format.uhr', { format: fmtFuer('datum', timeZone).format(d), format2: fmtFuer('zeit', timeZone).format(d) }) + zonenKuerzel(timeZone);
}

export function fmtTime(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  return $t('rahmen.lib.format.uhr2', { format: fmtFuer('zeit', timeZone).format(new Date(iso)) }) + zonenKuerzel(timeZone);
}

/** Uhrzeit ohne Zusatz („07:05“) — für Spannen „07:05–07:40 Uhr“ */
export function fmtUhrzeit(iso: string | null | undefined, timeZone?: string): string {
  if (!iso) return '—';
  return fmtFuer('zeit', timeZone).format(new Date(iso));
}

const numCache = new Map<string, Intl.NumberFormat>();

/** Zahl im de-DE-Format, max. 1 Nachkommastelle — überall dieselbe Rundung. */
export function fmtNum(n: number | null | undefined): string {
  if (typeof n !== 'number') return '—';
  const loc = $gebiet('de-DE');
  let f = numCache.get(loc);
  if (!f) {
    f = new Intl.NumberFormat(loc, { maximumFractionDigits: 1 });
    numCache.set(loc, f);
  }
  return f.format(n);
}

export function gpsLabel(
  lat: number | null,
  lng: number | null,
  accuracy: number | null,
): string {
  if (lat == null || lng == null) return '—';
  const acc = accuracy != null ? (usMasse() ? ` (±${laengeWert(Math.round(accuracy))} ft)` : ` (±${Math.round(accuracy)} m)`) : '';
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}${acc}`;
}

/** ISO-Datum (yyyy-mm-dd) für <input type="date"> */
export function toInputDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * 'yyyy-mm-dd' aus <input type="date"> als LOKALE Mitternacht parsen.
 * new Date('yyyy-mm-dd') wäre UTC-Mitternacht — in DE 01:00/02:00 lokal,
 * wodurch Einsätze zwischen 00:00 und 02:00 aus Filtern fallen würden.
 */
export function parseLocalDate(input: string): Date {
  const [y, m, d] = input.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Heutiges LOKALES Datum als yyyy-mm-dd (toISOString wäre UTC → zwischen 0 und 1/2 Uhr „gestern“). */
export function todayLocalISO(): string {
  return toInputDate(new Date());
}

/** Monate auf ein yyyy-mm-dd addieren, Monatsende gekappt (31.08. + 6 = 28./29.02.). */
export function addMonthsLocalISO(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const t = new Date(y, m - 1 + months, 1);
  t.setDate(Math.min(d, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
  return toInputDate(t);
}

/** Anteil (0..1) in ganzen Prozent: 100 nur, wenn wirklich alles erfüllt ist, und 0 nur, wenn gar nichts erfüllt ist. */
export function ganzeProzent(anteil: number): number {
  if (anteil >= 1) return 100;
  if (anteil <= 0) return 0;
  return Math.min(99, Math.max(1, Math.round(anteil * 100)));
}
