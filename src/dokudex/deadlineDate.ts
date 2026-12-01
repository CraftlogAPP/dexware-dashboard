// Fristen-Datum aus dem Fristen-Text — aus der DokuDex-App übernommen (DokuDex/src/services/deadlineDate.js), nur mit
// TypeScript-Typen. Das Dashboard zeigt so dieselben „nächsten Fristen“ wie die Startseite der App (HomeScreen: erkanntes
// Datum ab heute, früheste zuerst). Logik nur in der App ändern und hierher übernehmen; tests/dokudex-fristen.test.mjs
// vergleicht beide Fassungen an vielen Beispielen Wert für Wert.

/** Ein gefundenes Datum im Text */
interface Fund {
  index: number;
  end: number;
  date: Date;
  guessed: boolean;
}

// Fristdatum aus einem Fristtext der KI lesen — REINE Funktionen (keine Importe, mit node testbar).
//
// Grundsatz: lieber zu früh erinnern als zu spät, und lieber „kein Datum erkannt“ sagen als raten.
//  - „vom 01.01.2025 bis 31.03.2025“ / „01.01.–31.03.2025“ → das ENDE zählt (31.03.), nicht das erste Datum.
//  - Datum hinter „bis / spätestens / fällig / until / by / due …“ ist die Frist.
//  - Datum hinter „vom / ab / seit / from / dated …“ ist ein Beginn/Briefdatum und zählt nur, wenn
//    es das einzige ist.
//  - Mehrere Daten ohne Signalwort: das FRÜHESTE, das noch nicht vorbei ist (eine zu frühe Erinnerung
//    schadet nicht, eine zu späte schon); sind alle vorbei, das späteste.
//  - Ungültige Kalendertage (31.02., 31.04.) werden abgelehnt statt in den Folgemonat zu rollen.
//  - Zweistelliges Jahr („15.01.25“) = 20xx. Ohne Jahr („bis 15.01.“) gilt das nächste solche Datum
//    ab dem Bezugstag (bis 31 Tage zurück bleibt es im selben Jahr).
//  - Schrägstrich-Daten nur, wenn eindeutig (13/01/2025, 01/15/2025); 03/04/2025 → nicht erkannt.

const MONTHS: Record<string, number> = {
  januar: 1, january: 1, jänner: 1, jaenner: 1, jan: 1,
  februar: 2, february: 2, feber: 2, feb: 2,
  märz: 3, maerz: 3, march: 3, mrz: 3, mar: 3,
  april: 4, apr: 4,
  mai: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  juli: 7, july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sept: 9, sep: 9,
  oktober: 10, october: 10, okt: 10, oct: 10,
  november: 11, nov: 11,
  dezember: 12, december: 12, dez: 12, dec: 12,
};
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const LETTER = /[a-zäöüß]/i;

const END_WORDS = /(\bbis\b|sp(?:ä|ae)testens|f(?:ä|ae)llig|\bendet\b|\bablauf|l(?:ä|ae)uft ab|\bstichtag|frist\b|\bvor dem\b|\buntil\b|\btill\b|\bby\b|\bbefore\b|\bdue\b|no later than|\bdeadline\b|\bexpir\w*|\bends?\b)[^0-9]{0,14}$/i;
const START_WORDS = /(\bvom\b|\bab\b|\bseit\b|\bbeginn\w*|\bdatiert\b|\bausgestellt\b|\beingegangen\b|\berhalten\b|rechnungsdatum|\bfrom\b|\bsince\b|\bdated\b|\bstart\w*|\breceived\b|\bissued\b|invoice date)[^0-9]{0,14}$/i;
const RANGE_BEFORE = /(?:[–—-]|\bbis\b|\bto\b|\buntil\b)\s*(?:zum\s+|the\s+)?$/i;

const pad = (n: number) => String(n).padStart(2, '0');

// Lokaler Kalendertag oder null (kein Rollen: 31.02. → null).
export function makeDate(y: number, m: number, d: number): Date | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}

export function isoOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 'YYYY-MM-DD' (streng) → lokaler Kalendertag oder null.
export function parseIsoDay(s: unknown): Date | null {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? makeDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Datum ohne Jahr: nächstes Vorkommen ab dem Bezugstag (bis 31 Tage zurück = selbes Jahr).
function withGuessedYear(m: number, d: number, ref: Date): Date | null {
  const floor = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 31);
  for (let y = ref.getFullYear(); y <= ref.getFullYear() + 4; y++) {
    const dt = makeDate(y, m, d);
    if (dt && dt >= floor) return dt;
  }
  return null;
}

// Alle Datumsangaben im Text: [{ index, end, date, guessed }], nach Position sortiert, ohne Überlappung.
export function findDates(text: string, ref: Date = new Date()): Fund[] {
  if (typeof text !== 'string' || !text) return [];
  const found: Fund[] = [];
  const add = (index: number, len: number, date: Date | null, guessed = false) => {
    if (date) found.push({ index, end: index + len, date, guessed });
  };
  const digitBefore = (i: number) => i > 0 && /\d/.test(text[i - 1]);
  const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));
  let m: RegExpExecArray | null;

  // 2025-01-15
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
  while ((m = iso.exec(text))) {
    if (digitBefore(m.index)) continue;
    add(m.index, m[0].length, makeDate(Number(m[1]), Number(m[2]), Number(m[3])));
  }

  // 15.01.2025 · 15. 01. 2025 · 15.01.25 · 15.01. (ohne Jahr)
  const dmy = /(\d{1,2})\.\s?(\d{1,2})\.(?:(\s?\d{4})(?!\d)|(\d{2})(?![\d:.]))?/g;
  while ((m = dmy.exec(text))) {
    if (digitBefore(m.index)) continue;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = m[3] ? m[3].trim() : m[4];
    if (y) {
      add(m.index, m[0].length, makeDate(year(y), mo, d));
    } else {
      // Ohne Jahr nur, wenn danach keine weitere Ziffer klebt (sonst „1.2.3“-Gliederungsnummern).
      if (/\d/.test(text[m.index + m[0].length] || '')) continue;
      add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
    }
  }

  // 13/01/2025 bzw. 01/15/2025 — nur wenn eindeutig, was Tag und was Monat ist.
  const slash = /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/g;
  while ((m = slash.exec(text))) {
    if (digitBefore(m.index)) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = year(m[3]);
    if (a === b) add(m.index, m[0].length, makeDate(y, a, a));
    else if (a > 12 && b <= 12) add(m.index, m[0].length, makeDate(y, b, a));
    else if (b > 12 && a <= 12) add(m.index, m[0].length, makeDate(y, a, b));
    // sonst mehrdeutig → nicht erkannt
  }

  // 15. Januar 2025 · 15 January 2025 · 15th of January · 15. Jan.
  const dMonth = new RegExp(`(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_ALT})(?![a-zäöüß])\\.?(?:,?\\s+(\\d{4})(?!\\d))?`, 'gi');
  while ((m = dMonth.exec(text))) {
    if (digitBefore(m.index)) continue;
    const mo = MONTHS[m[2].toLowerCase()];
    const d = Number(m[1]);
    if (m[3]) add(m.index, m[0].length, makeDate(Number(m[3]), mo, d));
    else add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
  }

  // January 15, 2025 · Jan 15th
  const monthD = new RegExp(`(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4})(?!\\d))?`, 'gi');
  while ((m = monthD.exec(text))) {
    if (m.index > 0 && LETTER.test(text[m.index - 1])) continue; // Wortteil, kein Monatsname
    const mo = MONTHS[m[1].toLowerCase()];
    const d = Number(m[2]);
    if (m[3]) add(m.index, m[0].length, makeDate(Number(m[3]), mo, d));
    else add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
  }

  found.sort((a, b) => a.index - b.index || b.end - a.end);
  const out: Fund[] = [];
  for (const f of found) {
    if (out.length && f.index < out[out.length - 1].end) continue; // überlappt mit dem vorherigen Treffer
    out.push(f);
  }
  return out;
}

const lastPos = (re: RegExp, s: string): number => {
  const m = s.match(re);
  return m ? (m.index ?? -1) : -1;
};

// Das früheste Datum, das am Bezugstag noch nicht vorbei ist; sonst das späteste.
function pickConservative(dates: Date[], ref: Date): Date | null {
  if (!dates.length) return null;
  const today = dayStart(ref);
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  return sorted.find((d) => d >= today) || sorted[sorted.length - 1];
}

/**
 * Fristdatum eines Fristtexts.
 * opts.ref    Bezugstag (Standard: jetzt) — für Daten ohne Jahr und „noch nicht vorbei“.
 * opts.aiDate optionales ISO-Datum der KI (deadlineDates[i]). Wird genutzt, wenn es ein gültiger
 *             Kalendertag ist; weicht es vom Datum im Text ab, gilt das frühere noch nicht verstrichene.
 * Rückgabe { date: Date|null, source: 'text'|'ai'|null, guessedYear: boolean }
 */
export function parseDeadlineDate(
  text: string,
  opts: { ref?: Date; aiDate?: unknown } = {},
): { date: Date | null; source: 'text' | 'ai' | null; guessedYear: boolean } {
  const ref = opts.ref instanceof Date && !isNaN(opts.ref.getTime()) ? opts.ref : new Date();
  const tokens = findDates(text, ref);

  // Rolle je Datum: 'end' (Fristende), 'start' (Beginn/Briefdatum) oder null.
  const roles: ('end' | 'start' | null)[] = tokens.map((t, i) => {
    const from = Math.max(i > 0 ? tokens[i - 1].end : 0, t.index - 40);
    const before = text.slice(from, t.index);
    const e = lastPos(END_WORDS, before);
    const s = lastPos(START_WORDS, before);
    if (e >= 0 && e >= s) return 'end';
    if (s >= 0) return 'start';
    return null;
  });
  // Bereich „A – B“ / „A bis B“: A ist der Beginn, B das Ende.
  for (let i = 1; i < tokens.length; i++) {
    const between = text.slice(tokens[i - 1].end, tokens[i].index);
    if (between.length <= 12 && RANGE_BEFORE.test(between)) {
      roles[i] = 'end';
      if (roles[i - 1] !== 'end') roles[i - 1] = 'start';
    }
  }

  let pool = tokens.filter((_, i) => roles[i] === 'end');
  if (!pool.length) pool = tokens.filter((_, i) => roles[i] !== 'start');
  if (!pool.length) pool = tokens;
  const textDate = pickConservative(pool.map((t) => t.date), ref);
  const guessedYear = !!textDate && pool.some((t) => t.date === textDate && t.guessed);

  const aiDate = parseIsoDay(opts.aiDate);
  if (aiDate && textDate) {
    if (isoOf(aiDate) === isoOf(textDate)) return { date: textDate, source: 'text', guessedYear: false };
    const chosen = pickConservative([aiDate, textDate], ref);
    return chosen === aiDate
      ? { date: aiDate, source: 'ai', guessedYear: false }
      : { date: textDate, source: 'text', guessedYear };
  }
  if (aiDate) return { date: aiDate, source: 'ai', guessedYear: false };
  if (textDate) return { date: textDate, source: 'text', guessedYear };
  return { date: null, source: null, guessedYear: false };
}

/**
 * Wann erinnern? Normal 3 Kalendertage vorher um 9 Uhr. Ist das schon vorbei, die Frist aber noch
 * nicht: heute 9 Uhr (falls noch nicht 9), sonst morgen 9 Uhr, und ist die Frist HEUTE: in einer Minute.
 * Rückgabe { at: Date, kind: 'early'|'soon' } oder null (Frist vorbei).
 */
export function reminderTimeFor(date: Date, now: Date = new Date()): { at: Date; kind: 'early' | 'soon' } | null {
  if (!(date instanceof Date) || isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const mo = date.getMonth();
  const d = date.getDate();
  const early = new Date(y, mo, d - 3, 9, 0, 0);
  if (early > now) return { at: early, kind: 'early' };
  const endOfDeadline = new Date(y, mo, d, 23, 59, 59);
  if (now > endOfDeadline) return null;
  const today9 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
  if (now < today9) return { at: today9, kind: 'soon' };
  const tomorrow9 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  if (tomorrow9 <= endOfDeadline) return { at: tomorrow9, kind: 'soon' };
  return { at: new Date(now.getTime() + 60 * 1000), kind: 'soon' };
}

// Ganze Kalendertage vom Erinnerungstag bis zum Fristtag (0 = Frist am selben Tag). Für den Titel der Erinnerung
// („Frist heute / morgen / in N Tagen“, Mitteilungs-Paket M12): vorher stand immer „Frist in 3 Tagen“, auch wenn die
// Erinnerung bei naher Frist erst am Fristtag kam. Kalendertage statt 24-h-Blöcke (sommerzeitfest).
export function daysUntilDeadline(date: Date, at: Date): number | null {
  if (!(date instanceof Date) || isNaN(date.getTime()) || !(at instanceof Date) || isNaN(at.getTime())) return null;
  const a = Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());
  const b = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((b - a) / 86400000);
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// „15.01.2025“ (de) bzw. „15 Jan 2025“ (en, unmissverständlich) — ohne Intl, überall gleich.
export function formatDay(date: Date, language = 'de'): string {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  if (language === 'en') return `${date.getDate()} ${EN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

// Für die Anzeige: je Frist das erkannte Datum. [{ text, date, guessedYear }]
export function describeDeadlines(
  analysis: { deadlines?: unknown; deadlineDates?: unknown } | null | undefined,
  ref: Date = new Date(),
): { text: string; date: Date | null; guessedYear: boolean }[] {
  const list = Array.isArray(analysis?.deadlines) ? analysis.deadlines : [];
  const ai = Array.isArray(analysis?.deadlineDates) ? analysis.deadlineDates : [];
  return list.map((text: unknown, i: number) => {
    const r = parseDeadlineDate(typeof text === 'string' ? text : '', { ref, aiDate: ai[i] });
    return { text: typeof text === 'string' ? text : '', date: r.date, guessedYear: r.guessedYear };
  });
}
