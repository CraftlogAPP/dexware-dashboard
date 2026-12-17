// Streumenge lesen und summieren — für den Monatsbericht (Excel-Blatt „Streumittel“, Kundenwunsch 03.12.2026).
//
// grit_amount ist TEXT. App und Außendienst schreiben „<Zahl> <Einheit>“ mit Dezimalkomma ohne Tausenderpunkt
// („12,5 kg“, „1500 kg“, „30 l“, „20 g/m²“, einsatz/amount.ts formToRecord). Älter bzw. „Einsatz nachtragen“ im Dashboard:
// freier Text („ca. 10 kg“, „1.500 kg“, „12.5 kg“, „10kg“, „0,5 t“, „20 Liter“). Gelesen wird nur, was sich eindeutig lesen
// lässt — alles andere zählt als „nicht lesbar“ und wird im Bericht ausgewiesen, nie geraten.
//   • Summiert werden nur gleiche Einheiten: kg (t und g werden umgerechnet) und l (ml umgerechnet).
//   • g/m² ist eine Angabe je Fläche: nie summiert, nur „von–bis“ als Hinweis.
//   • Bereiche („10–15 kg“), mehrere Zahlen, Zahl ohne Einheit, unbekannte Einheit („2 Eimer“) → nicht lesbar.
// Bewusst ohne Laufzeit-Imports: Node-Tests laden die Datei direkt.

import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

import { usMasse, usStreu, usStreuWert } from '../lib/masse.ts';

export type StreuEinheit = 'kg' | 'l' | 'g/m²';

export interface Streumenge {
  menge: number;
  einheit: StreuEinheit;
}

/** Einheiten-Schreibweisen → Einheit + Faktor (alles klein, Leerzeichen und Punkt am Ende entfernt) */
const EINHEITEN: Record<string, [StreuEinheit, number]> = {
  kg: ['kg', 1],
  kilo: ['kg', 1],
  kilos: ['kg', 1],
  kilogramm: ['kg', 1],
  t: ['kg', 1000],
  to: ['kg', 1000],
  tonne: ['kg', 1000],
  tonnen: ['kg', 1000],
  g: ['kg', 0.001],
  gramm: ['kg', 0.001],
  l: ['l', 1],
  ltr: ['l', 1],
  liter: ['l', 1],
  ml: ['l', 0.001],
  'g/m²': ['g/m²', 1],
  'g/m2': ['g/m²', 1],
  'g/qm': ['g/m²', 1],
  'g/m^2': ['g/m²', 1],
  'gr/m²': ['g/m²', 1],
  'gr/m2': ['g/m²', 1],
};

/**
 * Zahl in deutscher (oder versehentlich englischer) Schreibweise:
 *   „12,5“ → 12.5 · „1.500“ → 1500 (Tausenderpunkt: genau drei Ziffern je Gruppe) · „1.500,5“ → 1500.5 · „12.5“ → 12.5
 * Sonst null (z. B. „1,500,5“, „1.50.0“).
 */
export function leseZahl(s: string): number | null {
  const t = s.trim();
  let n: number;
  if (/^\d+(,\d+)?$/.test(t)) n = Number(t.replace(',', '.'));
  else if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
  else if (/^\d+\.\d{1,2}$/.test(t)) n = Number(t); // „12.5“: Punkt als Komma (1–2 Stellen danach)
  else if (/^0\.\d+$/.test(t)) n = Number(t); // „0.125“
  else return null;
  return Number.isFinite(n) ? n : null;
}

/** „12,5 kg“ → { menge: 12.5, einheit: 'kg' }; nicht eindeutig lesbar → null. Leer → null (siehe istLeer). */
export function leseStreumenge(text: string | null | undefined): Streumenge | null {
  if (typeof text !== 'string') return null;
  let t = text.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  // „ca.“, „circa“, „etwa“, „~“, „rund“ vorne erlaubt (Angabe bleibt eine Schätzung, aber eine Zahl)
  t = t.replace(/^(ca\.?|circa|etwa|rund|ungefähr|~)\s*/i, '');
  const m = /^(\d[\d.,]*)\s*([a-zA-Zäöü²^/0-9.]+)$/.exec(t);
  if (!m) return null;
  const zahl = leseZahl(m[1]);
  if (zahl === null || zahl < 0) return null;
  const e = EINHEITEN[m[2].toLowerCase().replace(/\.$/, '')];
  if (!e) return null;
  // auf 3 Nachkommastellen (Gramm genau) — vermeidet 0.1 + 0.2-Reste beim Umrechnen
  return { menge: Math.round(zahl * e[1] * 1000) / 1000, einheit: e[0] };
}

export const istLeer = (text: string | null | undefined): boolean => typeof text !== 'string' || text.trim() === '';

/** Zeile je Objekt + Streumittel (+ Einheit) im Blatt „Streumittel“ */
export interface StreuSumme {
  propertyId: string;
  /** Streumittel wie gespeichert; ohne Angabe: OHNE_STREUMITTEL */
  material: string;
  /** 'kg' | 'l' = summiert; 'g/m²' = nur Spanne; 'unlesbar' / 'ohne' = gezählt */
  art: StreuEinheit | 'unlesbar' | 'ohne';
  /** Summe (nur kg/l), auf 2 Stellen */
  menge: number | null;
  einsaetze: number;
  /** g/m²: kleinster/größter Wert */
  von: number | null;
  bis: number | null;
  /** nicht lesbar: die Original-Texte (verschieden, in Reihenfolge) */
  texte: string[];
}

const $OHNE_STREUMITTEL = () => $t('wd.streumenge.streumittelNichtAngegeben');
export let OHNE_STREUMITTEL = $OHNE_STREUMITTEL();
$modulText(() => (OHNE_STREUMITTEL = $OHNE_STREUMITTEL()));

const ART_REIHE: StreuSumme['art'][] = ['kg', 'l', 'g/m²', 'unlesbar', 'ohne'];

export interface StreuEinsatz {
  property_id: string;
  grit_material: string | null;
  grit_amount: string | null;
  canceled?: boolean;
}

const runde2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Summen je Objekt + Streumittel + Einheit. Nur Einsätze mit Streumittel oder Menge; Stornos zählen nie.
 * Reihenfolge: wie `objektReihe` (Objekt-IDs), darin Streumittel in `materialReihe`, sonst alphabetisch, darin kg, l, g/m²,
 * nicht lesbar, ohne Menge.
 */
export function streuSummen(
  ops: StreuEinsatz[],
  objektReihe: string[] = [],
  materialReihe: readonly string[] = [],
): StreuSumme[] {
  const map = new Map<string, StreuSumme>();
  for (const op of ops) {
    if (op.canceled) continue;
    if (istLeer(op.grit_material) && istLeer(op.grit_amount)) continue;
    const material = istLeer(op.grit_material) ? OHNE_STREUMITTEL : (op.grit_material as string).trim();
    const g = istLeer(op.grit_amount) ? null : leseStreumenge(op.grit_amount);
    const art: StreuSumme['art'] = istLeer(op.grit_amount) ? 'ohne' : g ? g.einheit : 'unlesbar';
    const key = `${op.property_id}\u0000${material}\u0000${art}`;
    let s = map.get(key);
    if (!s) {
      s = { propertyId: op.property_id, material, art, menge: art === 'kg' || art === 'l' ? 0 : null, einsaetze: 0, von: null, bis: null, texte: [] };
      map.set(key, s);
    }
    s.einsaetze++;
    if (g && (art === 'kg' || art === 'l')) s.menge = runde2((s.menge ?? 0) + g.menge);
    if (g && art === 'g/m²') {
      s.von = s.von === null ? g.menge : Math.min(s.von, g.menge);
      s.bis = s.bis === null ? g.menge : Math.max(s.bis, g.menge);
    }
    if (art === 'unlesbar') {
      const t = (op.grit_amount as string).trim();
      if (!s.texte.includes(t)) s.texte.push(t);
    }
  }
  const pos = (arr: readonly string[], v: string) => {
    const i = arr.indexOf(v);
    return i === -1 ? arr.length : i;
  };
  return [...map.values()].sort(
    (a, b) =>
      pos(objektReihe, a.propertyId) - pos(objektReihe, b.propertyId) ||
      (a.propertyId < b.propertyId ? -1 : a.propertyId > b.propertyId ? 1 : 0) ||
      Number(a.material === OHNE_STREUMITTEL) - Number(b.material === OHNE_STREUMITTEL) ||
      pos(materialReihe, a.material) - pos(materialReihe, b.material) ||
      a.material.localeCompare(b.material, $gebiet('de')) ||
      ART_REIHE.indexOf(a.art) - ART_REIHE.indexOf(b.art),
  );
}

/** Gesamt je Streumittel + Einheit über alle Objekte (Info-Blatt): Summe aus den Objekt-Zeilen. */
export function streuGesamt(summen: StreuSumme[], materialReihe: readonly string[] = []): StreuSumme[] {
  const map = new Map<string, StreuSumme>();
  for (const s of summen) {
    const key = `${s.material}\u0000${s.art}`;
    const g = map.get(key);
    if (!g) {
      map.set(key, { ...s, propertyId: '', texte: [...s.texte] });
      continue;
    }
    g.einsaetze += s.einsaetze;
    if (g.menge !== null && s.menge !== null) g.menge = runde2(g.menge + s.menge);
    if (s.von !== null) g.von = g.von === null ? s.von : Math.min(g.von, s.von);
    if (s.bis !== null) g.bis = g.bis === null ? s.bis : Math.max(g.bis, s.bis);
    for (const t of s.texte) if (!g.texte.includes(t)) g.texte.push(t);
  }
  // Streumittel in der Reihenfolge der Auswahl (materialReihe), andere nach erster Erwähnung; darin kg, l, g/m², …
  const pos = (v: string) => {
    const i = materialReihe.indexOf(v);
    return i === -1 ? materialReihe.length : i;
  };
  return [...map.values()].sort(
    (a, b) =>
      Number(a.material === OHNE_STREUMITTEL) - Number(b.material === OHNE_STREUMITTEL) ||
      pos(a.material) - pos(b.material) ||
      summen.findIndex((s) => s.material === a.material) - summen.findIndex((s) => s.material === b.material) ||
      ART_REIHE.indexOf(a.art) - ART_REIHE.indexOf(b.art),
  );
}

const zahlDe = (n: number) => n.toLocaleString($gebiet('de-DE'), { maximumFractionDigits: 2 });

/** Hinweis-Text einer Zeile (leer bei kg/l) */
export function streuHinweis(s: StreuSumme): string {
  // USA: Spanne in lb/1000 ft² (die Einheit im Text trägt die en-US-Überlagerung)
  if (s.art === 'g/m²' && usMasse()) s = { ...s, von: s.von === null ? null : usStreuWert(s.von, 'g/m²'), bis: s.bis === null ? null : usStreuWert(s.bis, 'g/m²') };
  if (s.art === 'g/m²')
    return $t('wd.streumenge.angabeJeMNicht', { w: s.von === s.bis ? `${zahlDe(s.von ?? 0)}` : `${zahlDe(s.von ?? 0)}–${zahlDe(s.bis ?? 0)}` });
  if (s.art === 'unlesbar') {
    const bsp = s.texte.slice(0, 3).map((t) => `„${t}“`).join(', ');
    return $t('wd.streumenge.mengeNichtLesbarNicht', { bsp, w: s.texte.length > 3 ? $t('wd.streumenge.undWeitere', { w: s.texte.length - 3 }) : '' });
  }
  if (s.art === 'ohne') return $t('wd.streumenge.ohneMengenangabe');
  return '';
}

/** Kurztext fürs Info-Blatt, z. B. „1.250,5 kg in 42 Einsätzen“ */
export function streuKurz(s: StreuSumme): string {
  if (s.art === 'kg' || s.art === 'l') {
    // Satz je Sprache: Vorwort und Fall des Zählworts hängen an der Sprache („in 42 Einsätzen“, „w 42 zleceniach“, „při 1 zásahu“)
    const m = usMasse() ? usStreu(s.menge ?? 0, s.art) : `${zahlDe(s.menge ?? 0)} ${s.art === 'l' ? $t('wd.streumenge.liter') : 'kg'}`;
    return s.einsaetze === 1 ? $t('wd.streumenge.mengeInEinem', { m }) : $t('wd.streumenge.mengeInEinsaetzen', { m, n: s.einsaetze, '#': s.einsaetze });
  }
  return `${streuHinweis(s)} – ${s.einsaetze} ${s.einsaetze === 1 ? $t('wd.streumenge.einsatz') : $t('wd.streumenge.einsaetze', { '#': s.einsaetze })}`;
}
