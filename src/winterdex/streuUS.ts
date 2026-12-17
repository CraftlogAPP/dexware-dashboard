// Streumengen in den USA: Anzeige und Eingabe (Update 2, lb/gal — Alex 17.12.2026: kompletter Umfang).
// Gespeichert bleibt metrisch wie bisher: grit_amount „<Zahl> <Einheit>“ mit Dezimalkomma ohne Tausenderpunkt
// („4,536 kg“, „37,854 l“, „14,647 g/m²“, einsatz/amount.ts formToRecord). In den USA (usMasse()):
//   • Anzeige: jede lesbare Menge (streumenge.ts leseStreumenge) in lb, gal bzw. lb/1000 ft² („10 lb“, „~22.05 lb“);
//     nicht Lesbares („eine Schaufel“, „2 Eimer“) bleibt, wie es eingegeben wurde.
//   • Eingabe im Formular: Zahl in lb/gal/lb/1000 ft² mit Dezimalpunkt (höchstens 2 Nachkommastellen) → metrisch gespeichert.
//   • Freitext („Einsatz nachtragen“): „20 lb“, „5 gal“, „3 lb/1000 ft²“ → metrisch gespeichert; alles andere unverändert.
// Umrechnung und Rundung: src/lib/masse.ts (Streumengen) — 10 lb → 4,536 kg → 10 lb.
// Deutsch und jede Sprache außer amerikanischem Englisch: jede Funktion liefert genau das bisherige Ergebnis.
import { STREU_EINHEIT_US, metrischStreuWert, usMasse, usStreu, type StreuMass } from '../lib/masse.ts';
import { leseStreumenge, leseZahl } from './streumenge';

/** Zahl in der Speicherform wie die App: Dezimalkomma, ohne Tausenderpunkt („4,536“, „1500“) */
export const speicherZahl = (n: number): string => String(n).replace('.', ',');

/** „ca.“ und Verwandte vorne (wie streumenge.ts leseStreumenge, dazu englisch „approx.“, „about“, „around“) */
const UNGEFAEHR = /^(ca\.?|circa|etwa|rund|ungefähr|approx\.?|approximately|about|around|~)\s*/i;

/**
 * Gespeicherte Menge anzeigen. USA: lesbare Menge in US-Einheiten („4,536 kg“ → „10 lb“, „ca. 10 kg“ → „~22.05 lb“),
 * sonst unverändert. Außerhalb der USA immer unverändert. `zahl`: Zahlformat der Kunden-Seite (sonst das des Gebiets).
 */
export function streuMengeText<T extends string | null | undefined>(text: T, us: boolean = usMasse(), zahl?: (x: number) => string): T {
  if (!us || typeof text !== 'string') return text;
  const g = leseStreumenge(text);
  if (!g) return text;
  const ca = UNGEFAEHR.test(text.trim()) ? '~' : '';
  return `${ca}${usStreu(g.menge, g.einheit, zahl)}` as T;
}

/** Beschriftung der Einheit im Formular: USA „lb“, „gal“, „lb/1000 ft²“; sonst null (dann die bisherige Beschriftung) */
export const usEinheitText = (e: StreuMass, us: boolean = usMasse()): string | null => (us ? STREU_EINHEIT_US[e] : null);

/** Tippen im Mengenfeld (USA): Ziffern und ein Dezimalpunkt, höchstens 2 Nachkommastellen; Komma = Tausendertrenner (weg) */
export function usBetragSaeubern(input: string): string {
  const raw = input.replace(/[^0-9.]/g, '');
  const i = raw.indexOf('.');
  return i === -1 ? raw : raw.slice(0, i + 1) + raw.slice(i + 1).replace(/\./g, '').slice(0, 2);
}

/** US-Zahl lesen: „12.5“, „1,500“, „1,500.25“; ein Komma ohne Dreiergruppe („1,5“) ist ein Dezimalkomma */
export function usZahl(s: string): number | null {
  const t = s.trim();
  if (/^\d+(\.\d+)?$/.test(t) || /^\.\d+$/.test(t)) return Number(t);
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) return Number(t.replace(/,/g, ''));
  return leseZahl(t);
}

/**
 * Formular → Speicherform. Außerhalb der USA genau wie bisher `${betrag} ${einheit}`. USA: Betrag in US-Einheiten
 * („10“ lb) → metrisch („4,536 kg“). Nicht lesbar (sollte nach usBetragSaeubern nicht vorkommen) → wie bisher.
 */
export function streuMengeSpeichern(betrag: string, einheit: StreuMass, us: boolean = usMasse()): string {
  if (!us) return `${betrag} ${einheit}`;
  const n = usZahl(betrag);
  if (n === null || n < 0) return `${betrag} ${einheit}`;
  return `${speicherZahl(metrischStreuWert(n, einheit))} ${einheit}`;
}

/** US-Einheiten im Freitext (klein, ohne Leerzeichen, ² → 2, „sq ft“ → „ft2“, „1,000“ → „1000“) */
const US_EINHEITEN: Record<string, StreuMass> = {
  lb: 'kg',
  lbs: 'kg',
  pound: 'kg',
  pounds: 'kg',
  gal: 'l',
  gals: 'l',
  gallon: 'l',
  gallons: 'l',
  'lb/1000ft2': 'g/m²',
  'lbs/1000ft2': 'g/m²',
};

/**
 * Freitext der Streumenge vor dem Speichern („Einsatz nachtragen“). USA: „20 lb“, „ca. 5 gal“, „3 lb/1,000 sq ft“ →
 * „9,072 kg“, „ca. 18,927 l“, „14,647 g/m²“; alles andere (auch „10 kg“) unverändert. Außerhalb der USA immer unverändert.
 */
export function streuFreitextSpeichern<T extends string | null | undefined>(text: T, us: boolean = usMasse()): T {
  if (!us || typeof text !== 'string') return text;
  let t = text.trim().replace(/\s+/g, ' ');
  const ca = UNGEFAEHR.test(t);
  t = t.replace(UNGEFAEHR, '');
  const m = /^(\d[\d.,]*|\.\d+)\s*([a-zA-Z][a-zA-Z0-9²/.,^ ]*)$/.exec(t);
  if (!m) return text;
  const einheitRoh = m[2].toLowerCase().replace(/\s+/g, '').replace(/²|\^2/g, '2').replace(/sq\.?ft\.?/g, 'ft2').replace(/1,000/g, '1000').replace(/\.$/, '');
  const e = US_EINHEITEN[einheitRoh];
  const n = e ? usZahl(m[1]) : null;
  if (!e || n === null || n < 0) return text;
  return `${ca ? 'ca. ' : ''}${speicherZahl(metrischStreuWert(n, e))} ${e}` as T;
}
