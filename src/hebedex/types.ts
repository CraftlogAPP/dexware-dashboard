// Domain-Typen des HebeDex-Supabase-Schemas (Spiegel von HebeDex/mobile/src/types.ts,
// aber in DB-Schreibweise snake_case). Org/Role/Member leben in src/lib/orgApi.ts.
// Prüfbuch für Anschlag-, Lastaufnahme- und Zurrmittel.
//  DE: BetrSichV §§ 3, 14 + TRBS 1201/1203, DGUV Regel 109-017 — mindestens alle
//      12 Monate durch eine befähigte Person; Rundstahlketten zusätzlich alle 3 Jahre
//      Rissprüfung. Zurrmittel: BetrSichV, Praxis VDI 2700 Blatt 3.1 (jährlich).
//  AT: AM-VO § 8 Abs. 1 Z 13 — mindestens einmal im Kalenderjahr, längstens 15 Monate.
//  Andere Länder: Abstand je nach Teil-Typ aus recht.ts (z. B. Großbritannien 6 Monate für Anschlagmittel), sonst 12
//      Monate. Die Rissprüfung ist eine deutsche Regel und hat dort keinen Termin.
//  Ablegereife: DGUV Information 209-013 (Kette −10 % / 5 %, Drahtbruch-Tabelle, Haken 10 %).

import type { Org } from '../lib/orgApi';
import type { NeutraleTexte } from '../pruefen/landTexte.ts';
import { istDach, landVon, landVorgabe, naechsterTag } from '../pruefen/abstand.ts';
import { planTag, vorlauf } from '../pruefen/due.ts';
import { RECHT } from './recht.ts';

// ---------------------------------------------------------------------------
// Prüfarten
// ---------------------------------------------------------------------------
export type InspectionType = 'visual' | 'expert' | 'crack';

export const INSPECTION_LABELS: Record<InspectionType, string> = {
  visual: 'Sichtkontrolle vor Gebrauch',
  expert: 'Wiederkehrende Prüfung',
  crack: 'Rissprüfung (Kette)',
};

export const INSPECTION_SHORT: Record<InspectionType, string> = {
  visual: 'Sichtkontrolle',
  expert: 'Wiederkehrende Prüfung',
  crack: 'Rissprüfung',
};

/** Erklärung je Prüfart — wortgleich zur App (mobile/src/types.ts). */
export const INSPECTION_HINTS: Record<InspectionType, string> = {
  visual:
    'Kurze Sicht- und Funktionskontrolle durch die anschlagende Person vor dem Einsatz: Etikett, sichtbare Schäden, Haken-Sicherung. Dokumentation freiwillig, z. B. zu Einsatzbeginn.',
  expert:
    'Prüfung durch eine dafür qualifizierte Person (DE: befähigte, AT: fachkundige, CH: sachkundige Person). Frist laut Gefährdungsbeurteilung: in Deutschland nennt die DGUV Regel 109-017 längstens 12 Monate; in Österreich mindestens einmal im Kalenderjahr, höchstens 15 Monate Abstand (AM-VO § 8). Zusätzlich nach Schadensfällen oder besonderen Vorkommnissen.',
  crack:
    'Rissprüfung von Rundstahlketten (z. B. Magnetpulver- oder Farbeindringverfahren): Frist laut Gefährdungsbeurteilung, die DGUV Regel 109-017 nennt längstens 3 Jahre — meist durch einen Fachbetrieb. Ergebnis hier mit Bescheinigung (Foto) festhalten.',
};

const DAY_MS = 86_400_000;
/** Ab so vielen Tagen Restlaufzeit gilt eine Prüfung als „bald fällig" (wie die App). */
export const DUE_SOON_DAYS = 30;
/** Rissprüfungs-Intervall für Rundstahlketten. */
export const CRACK_INTERVAL_YEARS = 3;

/** Woher die Grenzwerte des Ablegereife-Rechners stammen — wortgleich zur App (pruefung.rechner.quelle), in jedem Land. */
export const RECHNER_QUELLE =
  'Grenzwerte nach DGUV Information 209-013 (Deutschland). Strengere Angaben des Herstellers oder örtliche Vorschriften gehen vor.';

/** Außerhalb von Deutschland, Österreich und der Schweiz — wortgleich zu den neutralen Texten der App (pruefen/landTexte.ts). */
export const NEUTRAL: NeutraleTexte = {
  arten: {
    visual: {
      hint: 'Kurze Sicht- und Funktionskontrolle durch die Person, die die Last anschlägt, vor dem Einsatz: Etikett, sichtbare Schäden, Haken-Sicherung. Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers.',
      tage: 1,
    },
    expert: {
      label: 'Wiederkehrende Prüfung',
      hint: 'Prüfung durch eine Person mit der nötigen Fachkenntnis. Wer prüfen darf und wie oft, regeln die örtlichen Vorschriften und die Angaben des Herstellers. Abstand in der App: {{abstand}}. Zusätzlich nach Schadensfällen oder besonderen Vorkommnissen.',
      // Der Abstand hängt in manchen Ländern vom Teil-Typ ab (recht.ts), z. B. Großbritannien: 6 Monate für Anschlagmittel
      hintGeteilt: 'Prüfung durch eine Person mit der nötigen Fachkenntnis. Wer prüfen darf und wie oft, regeln die örtlichen Vorschriften und die Angaben des Herstellers. Abstand in der App: {{eigen}} oder {{sonst}}. Zusätzlich nach Schadensfällen oder besonderen Vorkommnissen.',
      tage: 365,
    },
    crack: {
      hint: 'Prüfung von Rundstahlketten auf Risse (z. B. Magnetpulver- oder Farbeindringverfahren), meist durch einen Fachbetrieb. Ob und wie oft sie nötig ist, regeln die örtlichen Vorschriften und die Angaben des Herstellers. Ergebnis hier mit Bescheinigung (Foto) festhalten.',
      tage: CRACK_INTERVAL_YEARS * 365,
    },
  },
  qualifikation: 'z. B. prüfende Person für Anschlag- und Zurrmittel',
};

function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getDate();
  r.setDate(1);
  r.setMonth(r.getMonth() + months);
  const last = new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate();
  r.setDate(Math.min(day, last));
  return r;
}

/** Nur Österreich, bei Hebezeugen: im Bericht und bei der Prüfung vor Ort, wortgleich mit der App (types.ts). */
export const AT_HEBEZEUG_HINWEIS =
  'Österreich: Kraftbetriebene Hebezeuge (z. B. Elektrokettenzug, Winde) gehören in der Regel zu § 8 Abs. 1 Z 2 AM-VO. Prüfen eigene fachkundige Mitarbeiter, ist mindestens jedes vierte Jahr eine externe Stelle beizuziehen (§ 8 Abs. 4 i. V. m. § 7 Abs. 3 AM-VO, z. B. Ziviltechniker, zugelassene oder akkreditierte Prüfstelle). Handbetriebene Kettenzüge nennt die Verordnung nicht ausdrücklich – im Zweifel mit der Prüfstelle klären.';

/**
 * Nächster Termin der wiederkehrenden Prüfung (wie die App, lib/due.ts):
 * DE +12 Monate; AT der frühere Termin von +15 Monaten bzw. 31.12. des Folgejahres; andere Länder je nach Teil-Typ (recht.ts).
 */
export function nextExpertDate(last: Date, land: string | null | undefined, kind?: string): Date {
  if (land === 'AT') {
    const by15 = addMonths(last, 15);
    const endNextYear = new Date(last.getFullYear() + 1, 11, 31, 23, 59);
    return by15 < endNextYear ? by15 : endNextYear;
  }
  const eigen = kind ? landVorgabe(RECHT, landVon({ land }), 'expert', kindInfo(kind).id) : null;
  return eigen ? naechsterTag(last, eigen) : addMonths(last, 12);
}

export type DueState = 'never' | 'overdue' | 'soon' | 'ok';

export interface DueInfo {
  state: DueState;
  dueAt: Date | null;
  daysLeft: number | null;
}

function infoFor(dueAt: Date, last: Date): DueInfo {
  // Kalendertage (wie die App): sonst "Fällig in 1 Tag" am Fälligkeitstag selbst.
  const n = new Date();
  const today = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
  const day = new Date(dueAt.getFullYear(), dueAt.getMonth(), dueAt.getDate()).getTime();
  const daysLeft = Math.round((day - today) / DAY_MS);
  const state: DueState = daysLeft <= 0 ? 'overdue' : daysLeft <= vorlauf(last, dueAt, DUE_SOON_DAYS) ? 'soon' : 'ok';
  return { state, dueAt, daysLeft };
}

/**
 * Fälligkeit der wiederkehrenden Prüfung aus der letzten Prüfung (undefined = nie geprüft). `kind` = Teil-Typ, `plan` =
 * Termin aus dem Prüfplan dieser letzten Prüfung (nur Großbritannien), er geht der Frist vor.
 */
export function expertDue(lastExpertAt: string | undefined, land: string | null | undefined, kind?: string, plan?: string): DueInfo {
  if (!lastExpertAt) return { state: 'never', dueAt: null, daysLeft: null };
  const last = new Date(lastExpertAt);
  return infoFor((plan && planTag(plan)) || nextExpertDate(last, land, kind), last);
}

/**
 * Rissprüfung (nur Typen mit crackTest): letzte Rissprüfung + 3 Jahre; ohne Rissprüfung
 * zählt das Herstelljahr bzw. das Anlagedatum als Start. undefined = für den Typ nicht nötig oder Betrieb außerhalb von
 * DE, AT, CH (deutsche Regel, wie crackInfo in der App); ohne Land wie bisher.
 */
export function crackDue(
  item: Pick<LiftingItem, 'kind' | 'build_year' | 'created_at'>,
  lastCrackAt: string | undefined,
  land?: string | null,
): DueInfo | undefined {
  if (!kindInfo(item.kind).crackTest || !mitRissfrist(land)) return undefined;
  let base: Date;
  if (lastCrackAt) base = new Date(lastCrackAt);
  else {
    const y = parseInt(item.build_year ?? '', 10);
    base = y > 1950 && y < 2100 ? new Date(y, 0, 1) : new Date(item.created_at);
  }
  return infoFor(addMonths(base, CRACK_INTERVAL_YEARS * 12), base);
}

/** Hat die Rissprüfung im Land dieses Betriebs einen Termin? */
export function mitRissfrist(land: string | null | undefined): boolean {
  const l = landVon({ land });
  return !l || istDach(l);
}

export function fmtDate(d: Date): string {
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Kurze Fälligkeits-Zeile für Tabellen. */
export function dueLabel(info: DueInfo): string {
  if (info.state === 'never') return 'Noch nie geprüft';
  if (info.state === 'overdue') return `Überfällig seit ${fmtDate(info.dueAt!)}`;
  if (info.state === 'soon') return `Fällig am ${fmtDate(info.dueAt!)}`;
  return `Nächste bis ${fmtDate(info.dueAt!)}`;
}

// ---------------------------------------------------------------------------
// Teil-Typen (identisch zur App, damit gespeicherte kind-Werte aufgelöst werden)
// ---------------------------------------------------------------------------
export type ItemKind =
  | 'chain'
  | 'webbing_sling'
  | 'round_sling'
  | 'wire_rope'
  | 'shackle'
  | 'hook'
  | 'beam'
  | 'clamp'
  | 'hoist'
  | 'lashing_strap'
  | 'lashing_chain'
  | 'other';

export type MeasureKind = 'chain' | 'wire' | 'hook' | null;

export interface KindInfo {
  id: ItemKind;
  label: string;
  emoji: string;
  lashing: boolean;
  crackTest: boolean;
  measure: MeasureKind;
  /** Bezeichnung des Maß-Feldes (Nenndicke / Durchmesser), leer = kein Feld. */
  sizeLabel?: string;
}

export const ITEM_KINDS: KindInfo[] = [
  { id: 'chain', label: 'Rundstahlkette', emoji: '⛓️', lashing: false, crackTest: true, measure: 'chain', sizeLabel: 'Nenndicke d (mm)' },
  { id: 'webbing_sling', label: 'Hebeband', emoji: '🎗️', lashing: false, crackTest: false, measure: null },
  { id: 'round_sling', label: 'Rundschlinge', emoji: '➰', lashing: false, crackTest: false, measure: null },
  { id: 'wire_rope', label: 'Drahtseil', emoji: '🪢', lashing: false, crackTest: false, measure: 'wire', sizeLabel: 'Seil-Nenndurchmesser d (mm)' },
  { id: 'shackle', label: 'Schäkel', emoji: '🔩', lashing: false, crackTest: false, measure: null },
  { id: 'hook', label: 'Lasthaken / Wirbel', emoji: '🪝', lashing: false, crackTest: false, measure: 'hook' },
  { id: 'beam', label: 'Traverse / Lastaufnahmemittel', emoji: '🏗️', lashing: false, crackTest: false, measure: null },
  { id: 'clamp', label: 'Hebeklemme', emoji: '🗜️', lashing: false, crackTest: false, measure: null },
  { id: 'hoist', label: 'Kettenzug / Hebezeug', emoji: '⚙️', lashing: false, crackTest: false, measure: 'hook' },
  { id: 'lashing_strap', label: 'Zurrgurt', emoji: '🚚', lashing: true, crackTest: false, measure: null },
  { id: 'lashing_chain', label: 'Zurrkette', emoji: '🔗', lashing: true, crackTest: false, measure: 'chain', sizeLabel: 'Nenndicke d (mm)' },
  { id: 'other', label: 'Sonstiges', emoji: '📦', lashing: false, crackTest: false, measure: null },
];

const KIND_MAP: Record<string, KindInfo> = Object.fromEntries(ITEM_KINDS.map((k) => [k.id, k]));

/** Typ-Info; unbekannte Werte → „Sonstiges". */
export function kindInfo(kind: string | null | undefined): KindInfo {
  return KIND_MAP[kind ?? ''] ?? KIND_MAP.other;
}

// ---------------------------------------------------------------------------
// Checklisten je Typ (Ablegekriterien nach DGUV I 209-013 / Herstellerangaben)
// ---------------------------------------------------------------------------
export type CheckResult = 'ok' | 'defect' | 'na';

export interface ChecklistItem {
  id: string;
  label: string;
}

const C: Record<string, string> = {
  marking: 'Kennzeichnung / Etikett',
  links: 'Kettenglieder',
  chainWear: 'Verschleiß & Längung',
  fittings: 'Aufhänge- & Verbindungsglieder',
  corrosion: 'Korrosion & Hitze',
  webbing: 'Gewebe / Band',
  seams: 'Tragende Nähte',
  cover: 'Schutzhülle',
  heatChem: 'Hitze & Chemikalien',
  eyes: 'Schlaufen & Beschläge',
  wireBreaks: 'Drahtbrüche',
  strand: 'Litzenbruch',
  ropeDeform: 'Verformung',
  terminations: 'Endverbindungen',
  body: 'Grundkörper',
  pin: 'Bolzen & Sicherung',
  opening: 'Maulaufweitung',
  latch: 'Sicherungsfalle',
  swivel: 'Wirbel & Lager',
  structure: 'Tragkonstruktion',
  suspension: 'Aufhängung & Anschlagpunkte',
  wllPlate: 'Typenschild / Tragfähigkeit',
  jaws: 'Klemmbacken',
  lock: 'Verriegelung & Feder',
  loadChain: 'Lastkette / Seil',
  hooks: 'Haken',
  brake: 'Bremse & Funktion',
  ratchet: 'Ratsche / Spannelement',
  endFittings: 'Endbeschläge',
  tensioner: 'Spannelement',
  condition: 'Zustand',
  func: 'Funktion',
  docs: 'Herstellerangaben & Historie',
};

/** Prüfhinweis je Checklisten-Punkt — wortgleich zur App (mobile/src/types.ts), für „Vor Ort“. */
export const CHECK_HINTS: Record<string, string> = {
  marking: 'Etikett bzw. Anhänger mit Tragfähigkeit (WLL/LC), Hersteller und Kennzeichnung vorhanden und lesbar? Fehlendes oder unlesbares Etikett: Teil nicht mehr verwenden.',
  links: 'Keine Risse, Kerben, Riefen, Verformungen (verbogen, verdreht, gestaucht) oder Schweißspritzer? Glieder frei beweglich?',
  chainWear: 'Glieddicke an der Auflagestelle gemessen, Längung geprüft — Grenzen: Glieddicke −10 %, Längung ≥ 5 % (Rechner unten).',
  fittings: 'Aufhängering, Verbindungsglieder und Verkürzungshaken ohne Verformung, Risse oder Aufweitung? Bolzen und Sicherungen vollständig?',
  corrosion: 'Keine starke Korrosion (Narben), keine Anlauffarben durch Hitze, keine Einwirkung von Säuren/Laugen?',
  webbing: 'Keine Schnitte, Einrisse, Garnbrüche oder Abrieb über 10 % des Querschnitts? Kanten intakt?',
  seams: 'Tragende Nähte vollständig, keine gerissenen oder abgescheuerten Fäden?',
  cover: 'Hülle ohne Schnitte und Löcher? Tragende Einlage (Fasern) nirgends sichtbar?',
  heatChem: 'Keine Schmelz-/Brandstellen, Verhärtungen, Verfärbungen oder Chemikalienschäden?',
  eyes: 'Schlaufen und Endbeschläge ohne Beschädigung, Verformung oder Risse?',
  wireBreaks: 'Sichtbare Drahtbrüche auf 3d / 6d / 30d gezählt — Grenzen siehe Rechner unten.',
  strand: 'Kein gebrochener Litzenstrang (sonst sofort ablegereif)?',
  ropeDeform: 'Keine Knicke, Quetschungen, Klanken, Aufdoldungen, Korbbildung oder Lockerung der äußeren Lage?',
  terminations: 'Pressklemmen, Spleiße und Kauschen ohne Risse, Verschiebung oder herausstehende Drähte?',
  body: 'Keine Verformung, Aufweitung, Risse, Kerben oder starker Verschleiß?',
  pin: 'Bolzen gerade, Gewinde intakt, Bolzen vollständig eingeschraubt bzw. gesichert? Nur Original-Bolzen?',
  opening: 'Hakenmaul gemessen — Aufweitung über 10 % gegenüber neu: ablegereif (Rechner unten).',
  latch: 'Hakensicherung vorhanden, schließt selbsttätig und vollständig?',
  swivel: 'Wirbel dreht leicht, kein übermäßiges Spiel, Mutter/Sicherung vorhanden?',
  structure: 'Träger und Schweißnähte ohne Risse, Verformung oder Korrosion?',
  suspension: 'Aufhängeöse und Lastanschlagpunkte unbeschädigt, Bolzen gesichert?',
  wllPlate: 'Tragfähigkeit und Eigengewicht dauerhaft und lesbar angegeben?',
  jaws: 'Zähne/Klemmsegmente nicht verschlissen oder verschmutzt, Backen ohne Risse?',
  lock: 'Verriegelung rastet ein und hält, Feder spannt, Funktion wie vom Hersteller beschrieben?',
  loadChain: 'Lastkette ohne Verschleiß, Längung, Verformung; geschmiert; läuft sauber über das Kettenrad?',
  hooks: 'Last- und Aufhängehaken ohne Aufweitung, Sicherungsfalle schließt?',
  brake: 'Bremse hält die Last sicher, Endanschläge vorhanden, Bedienung leichtgängig?',
  ratchet: 'Ratsche bzw. Spannelement ohne Risse, Verformung oder starke Korrosion, Sperrklinke rastet ein?',
  endFittings: 'Haken, Ringe und Verbindungsteile ohne Aufweitung (> 5 %), Risse oder Verformung?',
  tensioner: 'Spannschloss/Ratschlastspanner ohne Verformung, Sicherung wirksam?',
  condition: 'Keine Verformung, Risse, Verschleiß oder Korrosion, die die Sicherheit beeinträchtigen?',
  func: 'Bewegliche Teile und Sicherungen funktionieren wie vom Hersteller beschrieben?',
  docs: 'Gebrauchsanleitung verfügbar? Mängel aus der letzten Prüfung behoben?',
};

const KIND_CHECKS: Record<ItemKind, string[]> = {
  chain: ['marking', 'links', 'chainWear', 'fittings', 'corrosion', 'docs'],
  webbing_sling: ['marking', 'webbing', 'seams', 'heatChem', 'eyes', 'docs'],
  round_sling: ['marking', 'cover', 'seams', 'heatChem', 'docs'],
  wire_rope: ['marking', 'wireBreaks', 'strand', 'ropeDeform', 'terminations', 'corrosion', 'docs'],
  shackle: ['marking', 'body', 'pin', 'corrosion', 'docs'],
  hook: ['marking', 'opening', 'latch', 'body', 'swivel', 'docs'],
  beam: ['wllPlate', 'structure', 'suspension', 'pin', 'docs'],
  clamp: ['marking', 'jaws', 'lock', 'body', 'docs'],
  hoist: ['wllPlate', 'loadChain', 'hooks', 'opening', 'brake', 'docs'],
  lashing_strap: ['marking', 'webbing', 'seams', 'ratchet', 'endFittings', 'heatChem'],
  lashing_chain: ['marking', 'links', 'chainWear', 'tensioner', 'endFittings', 'corrosion'],
  other: ['marking', 'condition', 'func', 'docs'],
};

/** Checkliste für einen Teil-Typ (gleiche Punkte und Reihenfolge wie die App). */
export function checklistFor(kind: string | null | undefined): ChecklistItem[] {
  return KIND_CHECKS[kindInfo(kind).id].map((id) => ({ id, label: C[id] }));
}

/** Beschriftung eines Checklisten-Schlüssels (auch für ältere Prüfungen). */
export function checkLabel(id: string): string {
  return C[id] ?? id;
}

// ---------------------------------------------------------------------------
// Ablegereife-Rechner — Auswertung der in der App erfassten Messwerte
// ---------------------------------------------------------------------------
function num(v: unknown): number | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v !== 'string') return undefined;
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function fmtPct(p: number): string {
  return `${p.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: p < 10 ? 1 : 0 })} %`;
}

export interface MeasureResult {
  red: boolean;
  text: string;
}

/** Wie rechner.ts / App (DGUV Regel 109-017, Tabellen 1 und 2): Litzenseil nennt auf 3d keinen Wert. */
export const WIRE_LIMITS: Record<'strand' | 'cable', [number | null, number, number]> = {
  strand: [null, 6, 14],
  cable: [10, 15, 40],
};

export const ROPE_KIND_LABELS: Record<'strand' | 'cable', string> = {
  strand: 'Litzenseil',
  cable: 'Kabelschlagseil',
};

/** Rechner-Ergebnis einer Prüfung (je nach Typ); undefined = kein Rechner oder keine Werte. */
export function measureResult(
  item: Pick<LiftingItem, 'kind' | 'nominal_mm' | 'rope_kind'>,
  m: Record<string, unknown> | null | undefined,
): MeasureResult | undefined {
  const k = kindInfo(item.kind).measure;
  const v = m ?? {};
  if (k === 'chain') {
    const d = num(v.nominal) ?? num(item.nominal_mm);
    const d1 = num(v.d1);
    const d2 = num(v.d2);
    const pm = num(v.pitchMeasured);
    const pn = num(v.pitchNew) ?? (d ? 3 * d : undefined);
    const parts: string[] = [];
    let red = false;
    if (d && d1) {
      const wear = Math.max(0, ((d - (d2 ? (d1 + d2) / 2 : d1)) / d) * 100);
      parts.push(`Glieddicke −${fmtPct(wear)}`);
      if (wear >= 10) red = true;
    }
    if (pn && pm) {
      const elong = Math.max(0, ((pm - pn) / pn) * 100);
      parts.push(`Längung ${fmtPct(elong)}`);
      if (elong >= 5) red = true;
    }
    return parts.length ? { red, text: parts.join(' · ') } : undefined;
  }
  if (k === 'wire') {
    const kind = (v.ropeKind || item.rope_kind) === 'cable' ? 'cable' : 'strand';
    const lim = WIRE_LIMITS[kind];
    const names = ['3d', '6d', '30d'];
    const parts: string[] = [];
    let red = false;
    [v.b3, v.b6, v.b30].forEach((raw, i) => {
      if (raw === '' || raw === undefined || raw === null) return;
      const n = typeof raw === 'number' ? raw : parseInt(String(raw), 10);
      if (!Number.isFinite(n) || n < 0) return;
      const g = lim[i];
      parts.push(g === null ? `${n} auf ${names[i]} (kein Grenzwert)` : `${n} auf ${names[i]} (Grenze ${g})`);
      if (g !== null && n >= g) red = true;
    });
    return parts.length ? { red, text: `${ROPE_KIND_LABELS[kind]}: ${parts.join(', ')}` } : undefined;
  }
  if (k === 'hook') {
    const n = num(v.openingNew);
    const x = num(v.openingMeasured);
    if (!n || !x) return undefined;
    const pct = Math.max(0, ((x - n) / n) * 100);
    return { red: pct > 10, text: `Maulaufweitung ${fmtPct(pct)}` };
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Tragfähigkeit + Farbe (EN 1492)
// ---------------------------------------------------------------------------
/** Tragfähigkeit lesbar: 2000 → „2 t", 750 → „750 kg". */
export function fmtWll(kg?: number | null): string {
  if (!kg || kg <= 0) return '';
  if (kg >= 1000) return `${(kg / 1000).toLocaleString('de-DE', { maximumFractionDigits: 2 })} t`;
  return `${kg} kg`;
}

/** Eingabe „2 t", „2,5t", „750 kg", „2000", „1.000 kg" → kg (Zahl ≤ 100 ohne Einheit = Tonnen). */
export function parseWll(s: string): number | undefined {
  // Kyrillische Einheiten („2 т“, „750 кг“) wie in der App
  let t = s.trim().toLowerCase().replace(/кг$/, 'kg').replace(/т$/, 't');
  // Tausender: „1.000 kg“, „1,000 kg“, „1 000 kg“, „1’000 kg“ — sonst wurde „1.000 kg“ als 1 kg gespeichert. Drei
  // Nachkommastellen hat eine Tragfähigkeit in kg nie; bei „t“ bleibt „2.500 t“ 2,5 t.
  t = t.replace(/(\d)[\s\u00A0\u202F'’](?=\d{3}(?!\d))/g, '$1');
  if (!/t$/.test(t) && !/^0[.,]/.test(t)) t = t.replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');
  t = t.replace(',', '.');
  if (!t) return undefined;
  const m = /^(\d+(?:\.\d+)?)\s*(t|kg)?$/.exec(t);
  if (!m) return undefined;
  const n = parseFloat(m[1]);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (m[2] === 'kg') return Math.round(n);
  if (m[2] === 't' || n <= 100) return Math.round(n * 1000);
  return Math.round(n);
}

export const WLL_COLORS = ['violett', 'grün', 'gelb', 'grau', 'rot', 'braun', 'blau', 'orange'] as const;

/** Kurzbeschreibung: „Hebeband · 2 t · 3 m · grün". */
export function itemSubtitle(
  it: Pick<LiftingItem, 'kind' | 'wll_kg' | 'length_m' | 'nominal_mm' | 'color'>,
): string {
  const k = kindInfo(it.kind);
  const parts = [k.label];
  const w = fmtWll(it.wll_kg);
  if (w) parts.push(w);
  if (it.length_m) parts.push(`${it.length_m} m`);
  if (it.nominal_mm && k.sizeLabel) parts.push(`${k.measure === 'wire' ? 'Ø' : 'd'} ${it.nominal_mm} mm`);
  if (it.color) parts.push(it.color);
  return parts.join(' · ');
}

// ---------------------------------------------------------------------------
// Standort (Lager, Fahrzeug, Baustelle, Kunde …)
// ---------------------------------------------------------------------------
export interface Site {
  id: string;
  org_id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  operator_name: string | null;
  operator_contact: string | null;
  notes: string | null;
  active: boolean;
  is_demo?: boolean;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Teil — Anschlag-, Lastaufnahme- oder Zurrmittel je Standort.
// photo_url / retire_photo (Base64) werden im Dashboard bewusst nie geladen.
// ---------------------------------------------------------------------------
export interface LiftingItem {
  id: string;
  org_id: string;
  site_id: string;
  name: string;
  kind: ItemKind;
  wll_kg: number | null;
  length_m: string | null;
  nominal_mm: string | null;
  rope_kind: 'strand' | 'cable' | null;
  manufacturer: string | null;
  serial_no: string | null;
  build_year: string | null;
  color: string | null;
  notes: string | null;
  retired: boolean;
  retired_at: string | null;
  retire_reason: string | null;
  is_demo: boolean;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Prüfung — je Teil, APPEND-ONLY. photo_urls/signature nur im Detail/Bericht laden!
// ---------------------------------------------------------------------------
export interface Inspection {
  id: string;
  org_id: string;
  site_id: string;
  item_id: string;
  type: InspectionType;
  started_at: string;
  lat: number | null;
  lng: number | null;
  gps_accuracy_m: number | null;
  checklist: Record<string, CheckResult>;
  measurements: Record<string, unknown> | null;
  notes: string | null;
  performed_by: string | null;
  inspector_name: string | null;
  canceled: boolean;
  cancel_reason: string | null;
  canceled_at: string | null;
  created_at: string;
}

export interface InspectionWithPhotos extends Inspection {
  photo_urls: string[];
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie, und keine neuere Prüfung hat es überholt (pruefen/ohneEintrag.ts) */
  ohneEintrag?: true;
  signature?: string | null;
}

// ---------------------------------------------------------------------------
// Mangel — Ampelverfahren, je Teil, lebt bis zur Instandsetzung/Aussonderung.
// ---------------------------------------------------------------------------
export type DefectSeverity = 'green' | 'amber' | 'red';

export const SEVERITY_LABELS: Record<DefectSeverity, string> = {
  green: 'Grün — beobachten',
  amber: 'Orange — instand setzen lassen',
  red: 'Rot — ablegereif, gesperrt',
};

export const SEVERITY_SHORT: Record<DefectSeverity, string> = {
  green: 'Grün',
  amber: 'Orange',
  red: 'Rot',
};

/** Erklärung je Ampel-Stufe — wortgleich zur App (mobile/src/types.ts). */
export const SEVERITY_HINTS: Record<DefectSeverity, string> = {
  green: 'Kleiner Mangel ohne Einfluss auf die Tragfähigkeit (z. B. Verschmutzung, leichter Abrieb) — vermerken und bei der nächsten Prüfung erneut bewerten.',
  amber: 'Sicherheit möglicherweise beeinträchtigt — nur Hersteller oder Fachbetrieb darf instand setzen; bis dahin das Teil nicht benutzen.',
  red: 'Ablegekriterium erreicht — Teil sofort sperren („nicht mehr benutzen"), kennzeichnen und aussondern; Ersatz beschaffen.',
};

export type DefectStatus = 'open' | 'resolved';

export interface Defect {
  id: string;
  org_id: string;
  site_id: string;
  inspection_id: string | null;
  item_id: string;
  title: string;
  description: string | null;
  severity: DefectSeverity;
  item_blocked: boolean;
  status: DefectStatus;
  reported_by: string | null;
  reporter_name: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolver_name: string | null;
  resolution_note: string | null;
  created_at: string;
}

export interface DefectWithPhotos extends Defect {
  photo_urls: string[];
  resolution_photo_urls: string[];
}

// Rechtsgrundlage je Land — Berichtskopf, wortgleich mit der App (mobile/src/pdf/report.ts).
export const LEGAL_BASIS: Record<Org['land'], string> = {
  DE: 'Grundlage: Betriebssicherheitsverordnung (BetrSichV §§ 3, 14) i. V. m. TRBS 1201/1203 und DGUV Regel 109-017 — Lastaufnahme- und Anschlagmittel durch eine befähigte Person prüfen und das Ergebnis aufzeichnen; Frist laut Gefährdungsbeurteilung, die DGUV Regel 109-017 nennt längstens 12\u00a0Monate, für die Rissprüfung von Rundstahlketten längstens 3\u00a0Jahre. Zurrmittel: Arbeitsmittel nach BetrSichV, Prüfung durch eine befähigte Person (Praxis: jährlich, VDI 2700 Blatt 3.1). Ablegekriterien u. a. nach DGUV Information 209-013 und Herstellerangaben.',
  AT: 'Grundlage: ArbeitnehmerInnenschutzgesetz (ASchG) i. V. m. Arbeitsmittelverordnung (AM-VO) § 8 Abs. 1 Z 13 — Lastaufnahmeeinrichtungen und Anschlagmittel mindestens einmal im Kalenderjahr, längstens im Abstand von 15\u00a0Monaten durch eine fachkundige Person wiederkehrend prüfen; Prüfbefund nach § 11 AM-VO. Zurrmittel nach Herstellerangaben und Stand der Technik (Empfehlung: jährlich). Ablegekriterien nach Herstellerangaben.',
  CH: 'Grundlage: Verordnung über die Unfallverhütung (VUV) — Instandhaltungs- und Prüfpflichten für Arbeitsmittel — i. V. m. Herstellerangaben (periodische Prüfung von Anschlagmitteln, üblich jährlich).',
};
