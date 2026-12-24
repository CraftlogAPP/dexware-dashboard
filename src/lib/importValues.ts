// Werte aus Import-Listen, die mehrere Apps brauchen (PrüfDex-Geräte, KfzDex-Fuhrpark): Kalendertag als ISO-Datum,
// Intervall in Monaten, Text-oder-leer. Ergänzt lib/tableImport.ts (Lesen, Zuordnen, Plan) — reine Logik ohne React.

import { cap, headerKey, oneLine, parseDay } from './tableImport';
import { norm } from '../installateurdex/importer';

/** Text einer Zelle in einer Zeile, höchstens n Zeichen — leer = null (wie orNull im Formular). */
export function textOrNull(raw: string, n: number): string | null {
  const v = cap(oneLine(raw), n);
  return v ? v : null;
}

/** Kalendertag aus einer Zelle als „JJJJ-MM-TT“ (wie das Datumsfeld im Formular) — null = kein Datum. */
export function dayIso(raw: string): string | null {
  const d = parseDay(raw);
  return d ? `${d.slice(6)}-${d.slice(3, 5)}-${d.slice(0, 2)}` : null;
}

/** „JJJJ-MM-TT“ → „TT.MM.JJJJ“ für Hinweise */
export const dayText = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;

/** Wörter für Intervalle (Vergleichsform headerKey) */
const INTERVAL_WORDS: Record<string, number> = {
  monatlich: 1,
  vierteljaehrlich: 3,
  quartalsweise: 3,
  quartal: 3,
  vierteljahr: 3,
  halbjaehrlich: 6,
  halbjahr: 6,
  halbesjahr: 6,
  jaehrlich: 12,
  jahr: 12,
  einjahr: 12,
  einmaljaehrlich: 12,
  einmalimjahr: 12,
  einmalprojahr: 12,
  jedesjahr: 12,
  jedenmonat: 1,
  zweijaehrlich: 24,
  allezweijahre: 24,
  zweijahre: 24,
  dreijaehrlich: 36,
  alledreijahre: 36,
  vierjaehrlich: 48,
  allevierjahre: 48,
};

/** Jahr und Monat in den anderen Sprachen (ohne Akzente): „1 year“, „2 ans“, „1 rok“, „6 měsíců“, „12 месеца“ */
const JAHR = /^(years?|yrs?|y|ans?|annees?|ann[oi]|jaar|jaren|ar|vuosi|vuotta|vuoden|rok|roky|roku|lata?|leta?|ev|evente|eves|ani|година|години|год|г)$/;
const MONAT = /^(months?|mths?|mois|mes[ei]?|maand|maanden|mnd|mnder|mdr?|mdl|mdn|mte?n?|mnt|man|maned|maneder|manad|manader|kuukausi|kuukautta|kuukauden|kk|miesiac|miesiace|miesiecy|mies|mesic|mesice|mesicu|honap|honapos|honaponta|ho|luna|luni|месец|месеца|месеци|мес)$/;
const JAHR_DE = /^(jahr|jahre|jahren|j|a)$/;
const MONAT_DE = /^(monat|monate|monaten|monatlich|mon|mo|m)$/;
/** Monate je Einheit („Jahre“ = 12, „mois“ = 1); NaN = keine Zeiteinheit, die wir kennen */
const jeEinheit = (w: string): number => (JAHR_DE.test(w) || JAHR.test(w) ? 12 : MONAT_DE.test(w) || MONAT.test(w) ? 1 : NaN);
/** Teile eines Jahres: „½ Jahr“, „1/2 Jahr“, „1/4 year“ */
const BRUCH: Readonly<Record<string, number>> = { '1/2': 6, '1/4': 3, '3/4': 9 };
const ohneAkzent = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').normalize('NFC');
/** Einheit im Spaltenkopf („Interval (years)“, „Turnus in Jahren“): für Zahlen, bei denen keine steht. null = keine oder eine andere */
function monateJe(ueberschrift: string): number | null {
  const w = ohneAkzent(ueberschrift.toLowerCase()).split(/[^\p{L}]+/u);
  // „m“, „a“, „an“ … sind im Kopf keine Einheit, „år“ und „év“ schon
  const eine = (r: RegExp, de: RegExp) => w.some((x) => x.length > 1 && !['an', 'mo', 'ho'].includes(x) && (r.test(x) || de.test(x)));
  if (eine(MONAT, MONAT_DE)) return 1;
  if (eine(JAHR, JAHR_DE)) return 12;
  return w.some((x) => /^(wochen?|tagen?|weeks?|days?|semaines?|jours?|settimane|giorni|weken|dagen|uger|dage|veckor|dagar|uker|viikkoa?|paivaa?|tygodnie|dni|tydny|dny|het|hetek|nap|napok|saptamani|zile|седмици|дни)$/.test(x)) ? NaN : null;
}

/**
 * Intervall in Monaten aus einer Zelle: „6“, „6 Monate“, „12 M“, „1 Jahr“, „2 Jahre“, „1,5 Jahre“, „jährlich“,
 * „halbjährlich“, „24 Monate (Büro)“, „1 year“, „every 2 years“. Ganze Monate von 1 bis `max`; sonst null (nicht erkannt).
 * Steht nach der Zahl ein unbekanntes Wort, wird nicht geraten; reine Zahlen zählen in der Einheit des Spaltenkopfs.
 */
export function monthsFromCell(raw: string, max = 120, ueberschrift = ''): number | null {
  const t = norm(oneLine(raw));
  if (!t) return null;
  const s = ohneAkzent(t).replace(/[½¼¾]/g, (z) => ` ${{ '½': '1/2', '¼': '1/4', '¾': '3/4' }[z]} `).trim();
  const bruch = /^(?:alle )?(\d)?\s*(1\/2|1\/4|3\/4)\s*(\p{L}+)\.?$/u.exec(s);
  if (bruch) return JAHR_DE.test(bruch[3]) || JAHR.test(bruch[3]) ? Number(bruch[1] ?? 0) * 12 + BRUCH[bruch[2]] : null;
  const word = INTERVAL_WORDS[headerKey(t)];
  if (word) return word;
  // „1x jährlich“, „1 x pro Jahr“, „1x par an“; „2x jährlich“ bleibt beim Hinweis
  const einmal = /^1\s*[x×]\s*(?:(?:\p{L}+\s+|\/\s*)?(\p{L}{2,})|(jaehrlich|monatlich))\.?$/u.exec(s);
  if (einmal) return ({ jaehrlich: 12, monatlich: 1 } as Record<string, number>)[einmal[1] ?? einmal[2]] ?? (jeEinheit(einmal[1]) || null);
  if (/woche|tag/.test(t)) return null;
  const m = /^([^\d]{0,20}?)(\d+(?:[.,]\d+)?)(\s*-?\s*)(\p{L}*)(.*)$/u.exec(s);
  if (!m) return null;
  const wort = m[4];
  // „1-2 Jahre“, „1/Jahr“, „2-jährlich“, „1 Jahr 6 Monate“: mehr als eine Zahl mit Einheit → nicht raten. „12-monatlich“ ist klar.
  if ((m[3].includes('-') && !/^monat/.test(wort)) || (!wort && /^\s*[-–/+x×]/.test(m[5]))) return null;
  const je = !wort ? (monateJe(ueberschrift) ?? 1) : jeEinheit(wort);
  // vor der Zahl nur „alle“, „every“, „tous les“ … und nur, wenn danach eine Einheit steht
  if (m[1].trim() && !(m[1].trim() === 'alle' || (wort && /^\p{L}[\p{L} ]*$/u.test(m[1].trim())))) return null;
  const n = Number(m[2].replace(',', '.')) * je;
  // eine zweite Angabe mit Einheit („1 rok 6 měsíců“) nur, wenn sie in Klammern dasselbe sagt („12 Monate (1 Jahr)“)
  const zweite = [...m[5].matchAll(/(\d+(?:[.,]\d+)?)\s*-?\s*(\p{L}+)/gu)].map((x) => Number(x[1].replace(',', '.')) * jeEinheit(x[2])).filter((x) => !Number.isNaN(x));
  if (zweite.length && !(/^\s*[(=]/.test(m[5]) && zweite.every((x) => x === n))) return null;
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}

/** Datum in der Zelle, das schon war (true) oder noch kommt (false); null = kein Datum. Auch „14/03/2025“ und „14-3-2025“. */
export function tagVorbei(raw: string, heute: Date = new Date()): boolean | null {
  const s = raw.trim();
  const z = /^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4})\.?$/.exec(s);
  const tag = dayIso(s) ?? (z ? (dayIso(`${z[1]}.${z[2]}.${z[3]}`) ?? dayIso(`${z[2]}.${z[1]}.${z[3]}`)) : null);
  if (!tag) return null;
  const p = (n: number) => String(n).padStart(2, '0');
  return tag <= `${heute.getFullYear()}-${p(heute.getMonth() + 1)}-${p(heute.getDate())}`;
}

const LAENGE_JE_M: Readonly<Record<string, number>> = { m: 1, м: 1, cm: 100, см: 100, mm: 1000, мм: 1000 };
const FUSS = /^(ft|foot|feet|in|inch|inches|zoll|yd|yards?|фута?)$/;
/**
 * Länge in Metern als Text wie im Formular: „2,5“, „2,5 m“, „250 cm“, bei reinen Zahlen gilt die Einheit im Spaltenkopf.
 * Fuß und Zoll rechnen wir nicht um (Hinweis); was keine Zahl ist („3x9“), bleibt wörtlich.
 */
export function laengeInMetern(raw: string, ueberschrift: string): { value: string | null; note: string } {
  const t = oneLine(raw);
  const z = /^(\d+(?:[.,]\d+)?)\s*(\p{L}*|["'′″])\.?$/u.exec(t);
  if (!z) return { value: textOrNull(t, 20), note: '' };
  const imKopf = ueberschrift.toLowerCase().split(/[^\p{L}]+/u).find((w) => w !== 'in' && w !== 'm' && (w in LAENGE_JE_M || FUSS.test(w)));
  const klammer = /[([]\s*(in)\s*[)\]]/i.test(ueberschrift) ? 'in' : undefined;
  const einheit = z[2].toLowerCase() || imKopf || klammer || 'm';
  if (/["'′″]/.test(einheit) || FUSS.test(einheit)) return { value: null, note: `Länge „${z[2] ? t : `${t} ${einheit}`}“ ist nicht in Metern angegeben — leer gelassen` };
  const je = LAENGE_JE_M[einheit];
  if (!je) return { value: textOrNull(t, 20), note: '' };
  return { value: je === 1 ? z[1] : String(Math.round((Number(z[1].replace(',', '.')) / je) * 1000) / 1000).replace('.', ','), note: '' };
}
