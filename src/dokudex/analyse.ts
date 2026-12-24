// KI-Ergebnis in eine feste Form bringen — aus der DokuDex-App übernommen (DokuDex/src/services/analysisShape.js), nur mit
// Typen. Die KI liefert „meistens“ das verlangte JSON, aber nicht garantiert: mal ein Text statt einer Liste, mal ein Objekt
// ({ text, date }) in den Fristen, mal fehlt ein Feld. Ein Objekt in der Anzeige lässt die Seite abstürzen. Die App fängt das
// beim Lesen ab, das Dashboard liest dieselben gespeicherten Dokumente. Vergleich mit der App: tests/dokudex-anzeige.test.mjs.
import type { Analysis } from './types';

type Offen = Record<string, unknown>;
const istObjekt = (v: unknown): v is Offen => !!v && typeof v === 'object' && !Array.isArray(v);

const MAX_ITEMS = 50;
const MAX_ITEM_CHARS = 1000;
const MAX_SUMMARY_CHARS = 8000;
const MAX_TYPE_CHARS = 300;

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function validIsoDay(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = v.trim().match(ISO_DAY);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  return y >= 1990 && y <= 2100 && dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
    ? `${m[1]}-${m[2]}-${m[3]}`
    : null;
}

const TEXT_KEYS = ['text', 'title', 'description', 'label', 'name', 'deadline', 'action', 'item', 'point', 'value'];
const DATE_KEYS = ['dueDate', 'date', 'due', 'datum'];

function toText(v: unknown, max: number): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (istObjekt(v)) {
    let text = '';
    for (const k of TEXT_KEYS) {
      const x = v[k];
      if (typeof x === 'string' && x.trim()) { text = x.trim(); break; }
    }
    let date = '';
    for (const k of DATE_KEYS) {
      const x = v[k];
      if (typeof x === 'string' && x.trim()) { date = x.trim(); break; }
    }
    if (text && date && !text.includes(date)) text = `${text} (${date})`;
    return (text || date).slice(0, max);
  }
  return '';
}

function toList(v: unknown): string[] {
  const arr: unknown[] = Array.isArray(v) ? v : v == null || v === '' ? [] : [v];
  const out: string[] = [];
  for (const x of arr) {
    const s = toText(x, MAX_ITEM_CHARS);
    if (s) out.push(s);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

// Fristen + (optional) je Frist ein ISO-Datum der KI, immer gleich lang und zueinander passend.
export function toDeadlines(rawList: unknown, rawDates: unknown): { deadlines: string[]; deadlineDates: (string | null)[] } {
  const arr: unknown[] = Array.isArray(rawList) ? rawList : rawList == null || rawList === '' ? [] : [rawList];
  const dates: unknown[] = Array.isArray(rawDates) ? rawDates : [];
  const deadlines: string[] = [];
  const deadlineDates: (string | null)[] = [];
  arr.forEach((x, i) => {
    if (deadlines.length >= MAX_ITEMS) return;
    const s = toText(x, MAX_ITEM_CHARS);
    if (!s) return;
    let iso = validIsoDay(dates[i]);
    if (!iso && istObjekt(x)) {
      for (const k of DATE_KEYS) {
        iso = validIsoDay(x[k]);
        if (iso) break;
      }
    }
    deadlines.push(s);
    deadlineDates.push(iso);
  });
  return { deadlines, deadlineDates };
}

export function normalizeAnalysis(raw: unknown): Required<Pick<Analysis, 'documentType' | 'summary' | 'keyPoints' | 'deadlines' | 'deadlineDates' | 'actionItems'>> {
  const src: Offen = istObjekt(raw)
    ? raw
    : typeof raw === 'string' && raw.trim() ? { summary: raw } : {};
  const { deadlines, deadlineDates } = toDeadlines(src.deadlines, src.deadlineDates);
  return {
    ...src,
    documentType: toText(src.documentType, MAX_TYPE_CHARS),
    summary: toText(src.summary, MAX_SUMMARY_CHARS),
    keyPoints: toList(src.keyPoints),
    deadlines,
    deadlineDates,
    actionItems: toList(src.actionItems),
  };
}
