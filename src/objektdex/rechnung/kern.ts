// Rechnung aus dem Leistungsnachweis — Rechenkern. GEMEINSAME DATEI: byte-gleich in der App
// (mobile/src/rechnung/kern.ts) und im Dashboard (src/objektdex/rechnung/kern.ts); ein Test vergleicht beide.
// Keine Abhängigkeiten (kein React, kein Intl) — gleiche Zahlen und Texte auf jedem Gerät, auch direkt in Node.
//
// Was der SERVER entscheidet (NACHTRAG-RECHNUNG-2026-12-02.sql, rechnung_erstellen): Nummer, Datum, Absender, Steuersatz,
// Summen und die Anlage. Hier dieselben Regeln für Vorschlag und Vorschau — die Tests rechnen beides gegeneinander.
//
// Rundung (festgelegt, getestet):
//  · Beträge in Cent (ganze Zahlen). Menge höchstens 2 Nachkommastellen.
//  · Positionsbetrag = Menge × Einzelpreis, kaufmännisch auf den Cent (bei ,5 vom Null weg — wie round() in Postgres).
//  · Netto = Summe der Positionsbeträge. Steuer = Netto × Satz, EINMAL je Rechnung kaufmännisch gerundet
//    (nicht je Position — sonst Rundungsdifferenzen). Brutto = Netto + Steuer.
//  · Stornorechnung = gleiche Positionen mit negativer Menge → jede Summe genau das Negative der Rechnung.
//  · Zeit: dokumentierte Minuten = (Ende − Beginn) in ganzen Sekunden, auf die Minute gerundet; abgerechnet je Einsatz auf
//    die gewählte Einheit AUFGERUNDET (Standard 15 Min.), Stunden mit 2 Nachkommastellen.

export type Land = 'DE' | 'AT' | 'CH';
export type Waehrung = 'EUR' | 'CHF';
/** Abrechnungsart einer Leistung bzw. des Objekts. 'keine' = nicht abrechnen (z. B. in einer Pauschale enthalten). */
export type PreisArt = 'stunde' | 'einsatz' | 'monat' | 'keine';
export type PositionsArt = 'arbeit' | 'material';
/** DE § 35a EStG: Kennzeichnung jeder Position und Zeile unter den Summen (nur wenn Arbeitskosten ausgewiesen werden). */
export const ART_TEXT: Record<PositionsArt, string> = { arbeit: 'Arbeitskosten', material: 'Material/Sonstiges' };
export const ARBEITSKOSTEN_TEXT = 'Darin enthaltene Arbeitskosten (§ 35a EStG)';
/** Positionen zusammengefasst je Leistung oder einzeln je Einsatz. */
export type Modus = 'je_leistung' | 'je_einsatz';

export const RUNDUNG_MINUTEN = [1, 6, 15, 30, 60] as const;
export const RUNDUNG_STANDARD = 15;
export const ZAHLUNGSZIEL_STANDARD = 14;
/** Grenzen wie am Server (rechnung_erstellen). */
export const MAX_POSITIONEN = 200;
export const MAX_MENGE = 99999.99;
export const MAX_PREIS_CENT = 99999999; // 999.999,99

export interface LandRegeln {
  /** Regelsteuersatz in Basispunkten (1900 = 19 %) für Hausbetreuung, Reinigung, Winterdienst, Grünpflege */
  satzBp: number;
  waehrung: Waehrung;
  /** „USt.“ bzw. „MWST“ */
  steuerKurz: string;
  /** Bezeichnung der Umsatzsteuer-Identifikationsnummer */
  uidLabel: string;
  /** Schalter-Text „Kleinunternehmer“ in den Firmendaten */
  kleinLabel: string;
  /** Hinweis auf der Rechnung, wenn keine Steuer ausgewiesen wird ('' = kein Hinweis) */
  kleinText: string;
}

/**
 * Stand 12/2026 (Quellen im Bericht): DE § 12 Abs. 1 UStG 19 %, Kleinunternehmer § 19 UStG (seit 01.01.2025);
 * AT § 10 Abs. 1 UStG 20 %, Kleinunternehmer § 6 Abs. 1 Z 27 UStG; CH Art. 25 MWSTG 8,1 % (seit 01.01.2024),
 * von der Steuerpflicht befreit nach Art. 10 Abs. 2 lit. a MWSTG (Umsatz unter CHF 100 000).
 */
export const LAND: Record<Land, LandRegeln> = {
  DE: {
    satzBp: 1900,
    waehrung: 'EUR',
    steuerKurz: 'USt.',
    uidLabel: 'USt-IdNr.',
    kleinLabel: 'Kleinunternehmer (§ 19 UStG)',
    // § 34a Satz 1 Nr. 5 UStDV: Hinweis auf die Steuerbefreiung (seit 2025 ist § 19 UStG eine Befreiung)
    kleinText: 'Steuerfreie Leistung – Steuerbefreiung für Kleinunternehmer nach § 19 Abs. 1 UStG.',
  },
  AT: {
    satzBp: 2000,
    waehrung: 'EUR',
    steuerKurz: 'USt.',
    uidLabel: 'UID-Nr.',
    kleinLabel: 'Kleinunternehmer (§ 6 Abs. 1 Z 27 UStG)',
    kleinText: 'Umsatzsteuerbefreit – Kleinunternehmer gemäß § 6 Abs. 1 Z 27 UStG.',
  },
  CH: {
    satzBp: 810,
    waehrung: 'CHF',
    steuerKurz: 'MWST',
    uidLabel: 'MWST-Nr.',
    kleinLabel: 'Nicht MWST-pflichtig (Umsatz unter CHF 100 000)',
    // nicht MWST-pflichtig: keine Steuer, kein Steuerhinweis auf der Rechnung (Festlegung 02.12.2026)
    kleinText: '',
  },
};
export const landOf = (x: unknown): Land => (x === 'AT' || x === 'CH' ? x : 'DE');

/**
 * DE § 14 Abs. 4 Satz 1 Nr. 9 UStG: steuerpflichtige Leistung im Zusammenhang mit einem Grundstück an Privatkunden —
 * Hinweis auf deren Aufbewahrungspflicht (§ 14b Abs. 1 Satz 5). Kein amtlicher Wortlaut; gedruckt nur, wenn beim Empfänger
 * „Privatperson / WEG ohne Unternehmereigenschaft“ gewählt ist — nicht bei Kleinunternehmern (steuerfrei → keine Pflicht)
 * und nicht auf Stornorechnungen.
 */
export const HINWEIS_AUFBEWAHRUNG_DE =
  'Hinweis: Sie sind gesetzlich verpflichtet, diese Rechnung, einen Zahlungsbeleg oder eine andere beweiskräftige Unterlage zwei Jahre aufzubewahren, gerechnet ab dem Ende des Jahres der Rechnungsausstellung (§ 14b Abs. 1 Satz 5 UStG).';

/**
 * DE E-Rechnung, Dezember-Lücke: § 27 Abs. 38 Nr. 1 UStG erlaubt PDF für Umsätze aus 2025/26 nur bei Übermittlung bis
 * 31.12.2026, Nr. 2 (800.000-€-Grenze) gilt nur für 2027 ausgeführte Umsätze. Der einzige E-Rechnungs-Hinweis in v1
 * (Festlegung 02.12.2026): nur DE, Empfänger Unternehmen, kein Kleinunternehmer, keine Storno, Leistung vor 2027, Datum ab 2027,
 * brutto über 250 € (bis 250 € keine E-Rechnungspflicht, § 33 Satz 4 UStDV).
 */
export const HINWEIS_E_RECHNUNG_2026 =
  'Leistungen aus 2026 an Unternehmen dürfen ab 2027 nach dem Gesetzeswortlaut nicht mehr als PDF abgerechnet werden (§ 27 Abs. 38 UStG). Bitte mit deiner Steuerberatung klären.';

/**
 * DE Reverse Charge bei Gebäudereinigung (§ 13b Abs. 2 Nr. 8, Abs. 5 UStG): Erbringt der Empfänger selbst nachhaltig
 * Gebäudereinigung, schuldet ER die Steuer — nicht bei Kleinunternehmern (§ 13b Abs. 5 UStG, letzter Satz).
 * v1 hat dafür keinen eigenen Modus: nur dieser Hinweis in der App (DE, Empfänger Unternehmen, kein Kleinunternehmer).
 */
export const HINWEIS_REVERSE_CHARGE_DE =
  'Reverse Charge: Bietet dein Auftraggeber selbst Gebäudereinigung an (z. B. du arbeitest als Subunternehmer für einen Reinigungsbetrieb), schuldet er die Umsatzsteuer (§ 13b Abs. 2 Nr. 8 UStG). Dann gehört keine USt. auf die Rechnung, sondern der Hinweis „Steuerschuldnerschaft des Leistungsempfängers“ – das kann die Rechnung hier noch nicht. Bitte mit deiner Steuerberatung klären.';

// ---------------------------------------------------------------------------- Daten der Rechnung (Schnappschuss)

export interface Absender {
  name: string;
  /** mehrzeilig: Straße, PLZ Ort (Land) */
  anschrift: string;
  telefon: string;
  email: string;
  steuernummer: string;
  uid: string;
  kontoinhaber: string;
  iban: string;
  bic: string;
  bank: string;
  /** z. B. Firmenbuch/Handelsregister, Geschäftsführung */
  fusszeile: string;
}
export interface Empfaenger {
  name: string;
  anschrift: string;
  uid: string;
  /** DE: Privatperson / WEG ohne Unternehmereigenschaft → Hinweis zur Aufbewahrungspflicht (§ 14 Abs. 4 Satz 1 Nr. 9 UStG) */
  privat?: boolean;
}
export interface Position {
  nr: number;
  text: string;
  detail: string;
  menge: number;
  einheit: string;
  einzelpreis_cent: number;
  betrag_cent: number;
  art: PositionsArt;
}
export interface Summen {
  netto_cent: number;
  steuer_cent: number;
  brutto_cent: number;
}
/** Ein abgerechneter Einsatz in der Anlage — Zeiten als Berliner Ortszeit (vom Server). */
export interface AnlageEinsatz {
  id: string;
  tag: string; // JJJJ-MM-TT
  von: string; // HH:MM
  bis: string; // HH:MM oder ''
  minuten: number;
  minuten_abgerechnet: number;
  person: string;
  leistungen: string[];
  pruefcode: string;
}
export interface RechnungDaten {
  v: 1;
  art: 'rechnung' | 'storno';
  /** leer = Vorschau (Nummer vergibt erst der Server) */
  nummer: string;
  datum: string;
  faellig_am: string;
  zahlungsziel_tage: number;
  land: Land;
  waehrung: Waehrung;
  leistung_von: string;
  leistung_bis: string;
  absender: Absender;
  empfaenger: Empfaenger;
  objekt: { name: string; anschrift: string };
  positionen: Position[];
  summen: Summen;
  steuersatz_bp: number;
  kleinunternehmer: boolean;
  /** DE § 35a EStG: enthaltene Arbeitskosten (brutto) — null = nicht ausweisen */
  arbeitskosten_cent: number | null;
  bemerkung: string;
  rundung_min: number;
  storno_von: { nummer: string; datum: string; grund: string } | null;
  anlage: AnlageEinsatz[];
}

// ---------------------------------------------------------------------------- Geld

/** a / b kaufmännisch gerundet (bei ,5 vom Null weg). a, b ganze Zahlen, b > 0. */
export function divRund(a: number, b: number): number {
  const s = a < 0 ? -1 : 1;
  const q = Math.floor((Math.abs(a) * 2 + b) / (2 * b));
  return s * q || 0;
}
/** Menge mit höchstens 2 Nachkommastellen → Hundertstel als ganze Zahl (1,25 → 125). */
export function mengeX100(menge: number): number {
  return Math.round(menge * 100);
}
export function positionsBetrag(menge: number, einzelpreisCent: number): number {
  return divRund(mengeX100(menge) * einzelpreisCent, 100);
}
export function steuerBetrag(nettoCent: number, satzBp: number): number {
  return divRund(nettoCent * satzBp, 10000);
}
export function summen(positionen: { menge: number; einzelpreis_cent: number }[], satzBp: number): Summen {
  const netto = positionen.reduce((n, p) => n + positionsBetrag(p.menge, p.einzelpreis_cent), 0);
  const steuer = steuerBetrag(netto, satzBp);
  return { netto_cent: netto, steuer_cent: steuer, brutto_cent: netto + steuer };
}

const tausender = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
/** 123456 → „1.234,56 €“ (DE/AT) bzw. „CHF 1’234.56“ (CH). */
export function geld(cent: number, waehrung: Waehrung): string {
  const neg = cent < 0;
  const a = Math.abs(Math.round(cent));
  const ganz = Math.floor(a / 100);
  const rest = String(a % 100).padStart(2, '0');
  if (waehrung === 'CHF') return `${neg ? '−' : ''}CHF ${tausender(ganz, '’')}.${rest}`;
  return `${neg ? '−' : ''}${tausender(ganz, '.')},${rest} €`;
}
/** Zahl ohne Währung, deutsch: 1.25 → „1,25“, 3 → „3“, 0.5 → „0,5“ — höchstens 2 Nachkommastellen. */
export function zahl(x: number): string {
  const neg = x < 0;
  const h = Math.abs(mengeX100(x));
  const ganz = Math.floor(h / 100);
  let rest = String(h % 100).padStart(2, '0').replace(/0+$/, '');
  if (rest) rest = ',' + rest;
  return `${neg ? '−' : ''}${tausender(ganz, '.')}${rest}`;
}
/** Eingabe „38“, „38,5“, „1.234,50“, „38.50“ → Cent; null = unlesbar. Negative Werte nur mit erlaubtNegativ. */
export function centAusText(text: string, erlaubtNegativ = false): number | null {
  let t = String(text ?? '').trim().replace(/[€\s]|CHF|Fr\./gi, '').replace(/[’']/g, '').replace(/^−/, '-');
  if (!t) return null;
  const neg = t.startsWith('-');
  if (neg) t = t.slice(1);
  if (neg && !erlaubtNegativ) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+(,\d{1,2})?$/.test(t)) t = t.replace(',', '.');
  else if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [g, n = ''] = t.split('.');
  const cent = Number(g) * 100 + Number((n + '00').slice(0, 2));
  if (!Number.isFinite(cent) || cent > MAX_PREIS_CENT) return null;
  return neg ? -cent : cent;
}
/** Menge „1,5“ / „2“ / „0,25“ → Zahl mit höchstens 2 Nachkommastellen; null = unlesbar. */
export function mengeAusText(text: string): number | null {
  const t = String(text ?? '').trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null;
  const x = Number(t);
  return x > 0 && x <= MAX_MENGE ? x : null;
}
export const centAlsEingabe = (cent: number): string =>
  cent % 100 === 0 ? String(cent / 100) : `${Math.trunc(cent / 100)},${String(Math.abs(cent % 100)).padStart(2, '0')}`;

// ---------------------------------------------------------------------------- Tage (JJJJ-MM-TT, ohne Zeitzone)

const pad2 = (n: number) => String(n).padStart(2, '0');
const tagUtc = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, dd);
};
export function tagPlus(d: string, n: number): string {
  const x = new Date(tagUtc(d) + n * 86400000);
  return `${x.getUTCFullYear()}-${pad2(x.getUTCMonth() + 1)}-${pad2(x.getUTCDate())}`;
}
/** „2026-12-02“ → „02.12.2026“ */
export const tagText = (d: string): string => (/^\d{4}-\d{2}-\d{2}/.test(d ?? '') ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '');
const tageImMonat = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/** Anteil Monate im Zeitraum (beide Tage einschließlich): voller Monat = 1, 01.–15.11. = 0,5 — auf 2 Stellen. */
export function monateImZeitraum(von: string, bis: string): number {
  if (!von || !bis || bis < von) return 0;
  let summe = 0;
  let [y, m] = von.split('-').map(Number);
  for (let i = 0; i < 400; i += 1) {
    const erster = `${y}-${pad2(m)}-01`;
    const letzter = `${y}-${pad2(m)}-${pad2(tageImMonat(y, m))}`;
    if (erster > bis) break;
    const a = von > erster ? von : erster;
    const b = bis < letzter ? bis : letzter;
    summe += (Math.round((tagUtc(b) - tagUtc(a)) / 86400000) + 1) / tageImMonat(y, m);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return Math.round(summe * 100) / 100;
}
/** „01.11.2026 – 30.11.2026“ bzw. „November 2026“, wenn es genau ein Kalendermonat ist. */
export function zeitraumText(von: string, bis: string): string {
  const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const [y, m] = von.split('-').map(Number);
  if (von.endsWith('-01') && bis === `${y}-${pad2(m)}-${pad2(tageImMonat(y, m))}`) return `${MONATE[m - 1]} ${y}`;
  return von === bis ? tagText(von) : `${tagText(von)} – ${tagText(bis)}`;
}

// ---------------------------------------------------------------------------- Zeit

/** Dokumentierte Minuten: ganze Sekunden (abgeschnitten), dann auf die Minute gerundet. Wie am Server. */
export function minutenZwischen(beginnIso: string, endeIso: string | null | undefined): number {
  if (!endeIso) return 0;
  const a = Math.floor(Date.parse(beginnIso) / 1000);
  const b = Math.floor(Date.parse(endeIso) / 1000);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.floor((b - a + 30) / 60);
}
/** Je Einsatz auf die Einheit AUFrunden (1 = genau). 0 Minuten bleiben 0. */
export function minutenAbgerechnet(minuten: number, einheit: number): number {
  const e = (RUNDUNG_MINUTEN as readonly number[]).includes(einheit) ? einheit : RUNDUNG_STANDARD;
  if (minuten <= 0) return 0;
  return Math.ceil(minuten / e) * e;
}
/** Minuten → Stunden mit 2 Nachkommastellen (90 → 1,5; 5 → 0,08). */
export const stundenAus = (minuten: number): number => divRund(minuten * 100, 60) / 100;
/** 95 → „1:35 Std.“ */
export const dauerText = (minuten: number): string => `${Math.floor(minuten / 60)}:${pad2(minuten % 60)} Std.`;
export function rundungText(einheit: number): string {
  if (einheit === 1) return 'minutengenau';
  if (einheit === 60) return 'je Einsatz auf volle Stunden aufgerundet';
  return `je Einsatz auf ${einheit} Min. aufgerundet`;
}

// ---------------------------------------------------------------------------- Rechnungsnummer

export interface NummerFormat {
  /** Präfix, „{JAHR}“ wird durch das Jahr des Rechnungsdatums ersetzt */
  praefix: string;
  stellen: number;
  naechste: number;
}
/** Nummer aus Format + laufender Zahl (zu kurze Zahl mit Nullen aufgefüllt, längere nie abgeschnitten). */
export function nummerText(f: { praefix: string; stellen: number }, lauf: number, jahr: number): string {
  const z = String(lauf);
  return f.praefix.split('{JAHR}').join(String(jahr)) + (z.length >= f.stellen ? z : z.padStart(f.stellen, '0'));
}
/**
 * Eingabe „nächste Rechnungsnummer“ (z. B. „2026-0042“, „RE-118“, „7“) → Format. Steht das laufende Jahr im Präfix,
 * beginnt die Zählung jedes Jahr neu bei 1 („2027-0001“). Gleiche Regel am Server (rechnung_nummer_lesen).
 */
export function nummerLesen(eingabe: string, jahr: number): NummerFormat | string {
  const t = String(eingabe ?? '').trim();
  if (!t) return 'Bitte die nächste Rechnungsnummer eingeben, z. B. ' + jahr + '-0001.';
  if (t.length > 30) return 'Die Rechnungsnummer ist zu lang (höchstens 30 Zeichen).';
  if (t.includes('{') || t.includes('}')) return 'Die Zeichen { und } sind in der Rechnungsnummer nicht möglich.';
  const m = /^(.*?)(\d+)$/.exec(t);
  if (!m) return 'Die Rechnungsnummer muss mit einer Zahl enden, z. B. ' + jahr + '-0001 oder RE-118.';
  if (m[2].length > 9) return 'Die laufende Zahl am Ende ist zu lang (höchstens 9 Ziffern).';
  const naechste = Number(m[2]);
  if (naechste < 1) return 'Die laufende Zahl am Ende muss mindestens 1 sein.';
  if (!/^[A-Za-z0-9ÄÖÜäöüß ._/#-]*$/.test(m[1])) return 'Erlaubt sind Buchstaben, Ziffern, Leerzeichen und . _ / # -';
  const praefix = m[1].replace(new RegExp(`(^|\\D)${jahr}(?=\\D|$)`), `$1{JAHR}`);
  return { praefix, stellen: m[2].length, naechste };
}

// ---------------------------------------------------------------------------- Preise + Vorschlag

export interface PreisRegel {
  art: PreisArt;
  cent: number;
}
/** Je Objekt gespeichert (rechnung_objekt.preise): Regel fürs Objekt + je Leistung (Schlüssel = Leistungs-ID). */
export interface PreisListe {
  objekt: PreisRegel | null;
  leistungen: Record<string, PreisRegel>;
}
export interface LeistungInfo {
  id: string;
  name: string;
  /** Nachfolgerin nach Turnus-Wechsel — der Preis wandert mit */
  ersetztDurch?: string | null;
}
export interface EinsatzInfo {
  id: string;
  beginn: string; // ISO
  ende: string | null;
  tag: string; // JJJJ-MM-TT (Berlin)
  von: string; // HH:MM
  bis: string; // HH:MM oder ''
  leistungen: { id: string; name: string }[];
  person: string;
  pruefcode: string;
  /** Eintrag ohne Leistung, zu dem ein Mangel gemeldet ist: heißt „Mangel gemeldet“ statt „Kontrolle vor Ort“ */
  mangel?: boolean;
}
export interface PositionEntwurf {
  text: string;
  detail: string;
  menge: number;
  einheit: string;
  einzelpreis_cent: number;
  art: PositionsArt;
}
export interface AbrechnungsZeile {
  /** Leistungs-ID (erste im Zeitraum) bzw. OBJEKT_SCHLUESSEL */
  schluessel: string;
  name: string;
  /** gültige Regel (eigene oder die des Objekts) */
  regel: PreisRegel;
  /** true = eigene Regel der Leistung, false = gilt „wie Objekt“ */
  eigene: boolean;
  einsaetze: number;
  minuten: number;
}
export interface Vorschlag {
  positionen: PositionEntwurf[];
  /** abgerechnete Einsätze (Anlage) */
  einsatzIds: string[];
  /** je Leistung im Zeitraum (+ Objekt): Regel, Einsätze, dokumentierte Minuten — für die Anzeige „Abrechnung“ */
  zeilen: AbrechnungsZeile[];
  /** Positionen ohne Preis (0,00) — vor dem Erstellen ausfüllen */
  ohnePreis: string[];
  /** Einsätze mit sehr kurzer Dauer (unter 5 Min.) bei Stundensatz */
  kurz: string[];
}

export const OBJEKT_SCHLUESSEL = '_objekt';
const OHNE_LEISTUNG = 'Kontrolle vor Ort';
const NUR_MANGEL = 'Mangel gemeldet';
const nurMangelInfo = (op: EinsatzInfo) => op.mangel === true && op.leistungen.length === 0;

/**
 * Regel einer Leistung: eigene Regel → Regel einer Vorgängerin/Nachfolgerin (ein Turnus-Wechsel legt eine neue Leistung
 * an) → Leistung mit gleichem Namen → Regel des Objekts → Stundensatz ohne Preis. eigene = nicht vom Objekt geerbt.
 */
export function regelFuer(id: string, name: string, leistungen: LeistungInfo[], preise: PreisListe): { regel: PreisRegel; eigene: boolean } {
  const direkt = preise.leistungen[id];
  if (direkt) return { regel: direkt, eigene: true };
  const verwandt = new Set<string>([id]);
  for (let i = 0; i < 20; i += 1) {
    const vorher = verwandt.size;
    for (const l of leistungen) {
      if (l.ersetztDurch && verwandt.has(l.ersetztDurch)) verwandt.add(l.id);
      if (verwandt.has(l.id) && l.ersetztDurch) verwandt.add(l.ersetztDurch);
    }
    if (verwandt.size === vorher) break;
  }
  for (const v of verwandt) if (preise.leistungen[v]) return { regel: preise.leistungen[v], eigene: true };
  const n = name.trim().toLowerCase();
  for (const l of leistungen) if (l.name.trim().toLowerCase() === n && preise.leistungen[l.id]) return { regel: preise.leistungen[l.id], eigene: true };
  return { regel: preise.objekt ?? { art: 'stunde', cent: 0 }, eigene: false };
}

const plural = (n: number, eins: string, viele: string) => `${zahl(n)} ${n === 1 ? eins : viele}`;
const uhrzeit = (op: EinsatzInfo) => `${op.von}${op.bis && op.bis !== op.von ? '–' + op.bis : ''} Uhr`;

/**
 * Positionen aus den Einsätzen des Zeitraums. Regeln:
 *  · Stundensatz: Die Dauer jedes Einsatzes zählt EINMAL — zum Satz der ersten Leistung mit Stundensatz (Reihenfolge wie
 *    im Einsatz); Einsatz ohne Leistung: Regel des Objekts.
 *  · Preis je Einsatz: eigene Regel → je Leistung die Zahl der Einsätze, in denen sie erledigt wurde; Regel des Objekts →
 *    jeder Einsatz EINMAL, egal wie viele Leistungen.
 *  · Monatspauschale: eigene Regel → EINE Position je Leistung; Regel des Objekts → EINE Position fürs Objekt (gilt auch
 *    ohne Einsatz). Menge = Monate im Zeitraum. Die Einsätze kommen in die Anlage (Nachweis), ohne eigenen Betrag.
 *  · 'keine': nicht abrechnen. Ein Einsatz nur mit solchen Leistungen kommt nicht in die Anlage.
 */
export function positionenVorschlagen(p: {
  einsaetze: EinsatzInfo[];
  leistungen: LeistungInfo[];
  preise: PreisListe;
  modus: Modus;
  rundungMin: number;
  von: string;
  bis: string;
}): Vorschlag {
  const ops = [...p.einsaetze].sort((a, b) => (a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : a.id < b.id ? -1 : 1));
  const objektRegel: PreisRegel = p.preise.objekt ?? { art: 'stunde', cent: 0 };
  const zeitraum = zeitraumText(p.von, p.bis);
  const monate = monateImZeitraum(p.von, p.bis);
  const rundung = p.rundungMin > 1 ? ' · ' + rundungText(p.rundungMin) : '';

  const zeilen = new Map<string, AbrechnungsZeile>();
  zeilen.set(OBJEKT_SCHLUESSEL, {
    schluessel: OBJEKT_SCHLUESSEL,
    name: 'Objekt (alle Leistungen ohne eigenen Preis)',
    regel: objektRegel,
    eigene: true,
    einsaetze: 0,
    minuten: 0,
  });
  const stunden = new Map<string, { name: string; cent: number; minuten: number; dokumentiert: number; anzahl: number; namen: Set<string> }>();
  const jeEinsatz = new Map<string, { name: string; cent: number; anzahl: number; namen: Set<string>; ohne: boolean }>();
  const pauschalen = new Map<string, { name: string; cent: number }>();
  const einzeln: PositionEntwurf[] = [];
  const abgerechnet: string[] = [];
  const kurz: string[] = [];

  for (const op of ops) {
    const dok = minutenZwischen(op.beginn, op.ende);
    const min = minutenAbgerechnet(dok, p.rundungMin);
    const nurM = nurMangelInfo(op);
    const namen = nurM ? [NUR_MANGEL] : op.leistungen.map((l) => l.name);
    const teile = op.leistungen.length
      ? op.leistungen.map((l) => {
          const r = regelFuer(l.id, l.name, p.leistungen, p.preise);
          return { id: l.id, name: l.name, key: 'n:' + l.name.trim().toLowerCase(), ...r };
        })
      : [{ id: OBJEKT_SCHLUESSEL, name: nurM ? NUR_MANGEL : OHNE_LEISTUNG, key: OBJEKT_SCHLUESSEL, regel: objektRegel, eigene: false }];
    let zaehlt = false;
    let zeitVergeben = false;
    let objektEinsatzVergeben = false;
    for (const t of teile) {
      if (t.key !== OBJEKT_SCHLUESSEL && !zeilen.has(t.key)) {
        zeilen.set(t.key, { schluessel: t.id, name: t.name, regel: t.regel, eigene: t.eigene, einsaetze: 0, minuten: 0 });
      }
      const z = zeilen.get(t.key)!;
      if (t.regel.art === 'keine') continue;
      zaehlt = true;
      z.einsaetze += 1;
      const g = (t.eigene ? t.key : OBJEKT_SCHLUESSEL) + '|' + t.regel.cent;
      if (t.regel.art === 'stunde') {
        if (zeitVergeben) continue;
        zeitVergeben = true;
        z.minuten += dok;
        if (dok < 5) kurz.push(`${tagText(op.tag)}, ${op.von} Uhr: ${dok} Min.`);
        if (p.modus === 'je_einsatz') {
          einzeln.push({
            text: `${tagText(op.tag)}: ${namen.join(', ') || OHNE_LEISTUNG}`,
            detail: `${uhrzeit(op)} · dokumentiert ${dauerText(dok)}${rundung}`,
            menge: stundenAus(min),
            einheit: 'Std.',
            einzelpreis_cent: t.regel.cent,
            art: 'arbeit',
          });
        } else {
          const gs = `${t.key}|${nurM ? 'mangel|' : ''}${t.regel.cent}`;
          const s = stunden.get(gs) ?? { name: t.name, cent: t.regel.cent, minuten: 0, dokumentiert: 0, anzahl: 0, namen: new Set<string>() };
          s.minuten += min;
          s.dokumentiert += dok;
          s.anzahl += 1;
          namen.forEach((n) => s.namen.add(n));
          stunden.set(gs, s);
        }
      } else if (t.regel.art === 'einsatz') {
        if (!t.eigene) {
          if (objektEinsatzVergeben) continue;
          objektEinsatzVergeben = true;
        }
        if (p.modus === 'je_einsatz') {
          einzeln.push({
            text: `${tagText(op.tag)}: ${t.eigene ? t.name : namen.join(', ') || OHNE_LEISTUNG}`,
            detail: uhrzeit(op),
            menge: 1,
            einheit: 'Einsatz',
            einzelpreis_cent: t.regel.cent,
            art: 'arbeit',
          });
        } else {
          const s = jeEinsatz.get(g) ?? { name: t.eigene ? t.name : '', cent: t.regel.cent, anzahl: 0, namen: new Set<string>(), ohne: false };
          s.anzahl += 1;
          if (!namen.length) s.ohne = true;
          namen.forEach((n) => s.namen.add(n));
          jeEinsatz.set(g, s);
        }
      } else if (t.regel.art === 'monat') {
        if (!pauschalen.has(g)) pauschalen.set(g, { name: t.eigene ? t.name : '', cent: t.regel.cent });
      }
    }
    if (zaehlt) abgerechnet.push(op.id);
  }
  // Monatspauschale des Objekts gilt auch ohne Einsatz im Zeitraum (der Vertrag läuft weiter)
  if (objektRegel.art === 'monat') {
    const g = OBJEKT_SCHLUESSEL + '|' + objektRegel.cent;
    if (!pauschalen.has(g)) pauschalen.set(g, { name: '', cent: objektRegel.cent });
  }

  const out: PositionEntwurf[] = [];
  for (const s of pauschalen.values()) {
    out.push({
      text: s.name ? `Monatspauschale ${s.name}` : 'Monatspauschale Hausbetreuung',
      detail: `Leistungszeitraum ${zeitraum}`,
      menge: monate,
      einheit: 'Monat',
      einzelpreis_cent: s.cent,
      art: 'arbeit',
    });
  }
  for (const s of stunden.values()) {
    const weitere = [...s.namen].filter((n) => n !== s.name);
    out.push({
      text: s.name === OHNE_LEISTUNG ? 'Kontrolle vor Ort (Arbeitszeit)' : s.name === NUR_MANGEL ? 'Mangel gemeldet (Arbeitszeit)' : s.name,
      detail: `${plural(s.anzahl, 'Einsatz', 'Einsätze')}${weitere.length ? ' (dabei auch: ' + weitere.join(', ') + ')' : ''} · dokumentiert ${dauerText(s.dokumentiert)}${rundung}`,
      menge: stundenAus(s.minuten),
      einheit: 'Std.',
      einzelpreis_cent: s.cent,
      art: 'arbeit',
    });
  }
  for (const s of jeEinsatz.values()) {
    // Kontrollen stehen nur dabei, wenn es sonst keine Leistung gibt
    const was = [...(s.ohne && [...s.namen].every((n) => n === NUR_MANGEL) ? [OHNE_LEISTUNG] : []), ...s.namen];
    out.push({
      text: s.name || 'Einsätze lt. Leistungsnachweis',
      detail: s.name ? `Preis je Einsatz · ${zeitraum}` : `${was.join(', ')} · ${zeitraum}`,
      menge: s.anzahl,
      einheit: 'Einsatz',
      einzelpreis_cent: s.cent,
      art: 'arbeit',
    });
  }
  out.push(...einzeln);
  const alle = out.filter((x) => x.menge > 0);
  return {
    positionen: alle,
    einsatzIds: abgerechnet,
    zeilen: [...zeilen.values()],
    ohnePreis: alle.filter((x) => x.einzelpreis_cent <= 0).map((x) => x.text),
    kurz,
  };
}

// ---------------------------------------------------------------------------- Vorschau + Prüfung

export interface EinrichtungDaten extends Absender {
  kleinunternehmer: boolean;
  zahlungsziel_tage: number;
  rundung_min: number;
  modus: Modus;
  /** DE: enthaltene Arbeitskosten (§ 35a EStG) ausweisen */
  arbeitskosten: boolean;
}

/** Rechnungsdaten wie der Server sie bildet (für die Vorschau vor dem Erstellen und für die Tests). */
export function rechnungBauen(x: {
  land: Land;
  einrichtung: EinrichtungDaten;
  empfaenger: Empfaenger;
  objekt: { name: string; anschrift: string };
  positionen: PositionEntwurf[];
  von: string;
  bis: string;
  datum: string;
  nummer?: string;
  bemerkung?: string;
  anlage?: AnlageEinsatz[];
}): RechnungDaten {
  const regeln = LAND[x.land];
  const klein = !!x.einrichtung.kleinunternehmer;
  const satz = klein ? 0 : regeln.satzBp;
  const pos: Position[] = x.positionen.map((p, i) => ({
    nr: i + 1,
    text: p.text.trim(),
    detail: (p.detail ?? '').trim(),
    menge: p.menge,
    einheit: p.einheit.trim(),
    einzelpreis_cent: p.einzelpreis_cent,
    betrag_cent: positionsBetrag(p.menge, p.einzelpreis_cent),
    art: p.art === 'material' ? 'material' : 'arbeit',
  }));
  const s = summen(pos, satz);
  const ziel = Math.max(0, Math.min(90, Math.round(x.einrichtung.zahlungsziel_tage)));
  const arbeitNetto = pos.filter((p) => p.art === 'arbeit').reduce((n, p) => n + p.betrag_cent, 0);
  const e = x.einrichtung;
  return {
    v: 1,
    art: 'rechnung',
    nummer: x.nummer ?? '',
    datum: x.datum,
    faellig_am: tagPlus(x.datum, ziel),
    zahlungsziel_tage: ziel,
    land: x.land,
    waehrung: regeln.waehrung,
    leistung_von: x.von,
    leistung_bis: x.bis,
    absender: {
      name: e.name.trim(),
      anschrift: e.anschrift.trim(),
      telefon: e.telefon.trim(),
      email: e.email.trim(),
      steuernummer: e.steuernummer.trim(),
      uid: e.uid.trim(),
      kontoinhaber: e.kontoinhaber.trim(),
      iban: ibanKompakt(e.iban),
      bic: e.bic.trim().toUpperCase(),
      bank: e.bank.trim(),
      fusszeile: e.fusszeile.trim(),
    },
    empfaenger: {
      name: x.empfaenger.name.trim(),
      anschrift: x.empfaenger.anschrift.trim(),
      uid: x.empfaenger.uid.trim(),
      privat: x.empfaenger.privat === true,
    },
    objekt: { name: x.objekt.name.trim(), anschrift: x.objekt.anschrift.trim() },
    positionen: pos,
    summen: s,
    steuersatz_bp: satz,
    kleinunternehmer: klein,
    arbeitskosten_cent: x.land === 'DE' && e.arbeitskosten && arbeitNetto > 0 ? arbeitNetto + steuerBetrag(arbeitNetto, satz) : null,
    bemerkung: (x.bemerkung ?? '').trim(),
    rundung_min: (RUNDUNG_MINUTEN as readonly number[]).includes(e.rundung_min) ? e.rundung_min : RUNDUNG_STANDARD,
    storno_von: null,
    anlage: x.anlage ?? [],
  };
}

export const ibanKompakt = (iban: string): string => String(iban ?? '').replace(/\s+/g, '').toUpperCase();
/** IBAN-Prüfsumme (ISO 13616, mod 97) — erkennt Tippfehler. */
export function ibanGueltig(iban: string): boolean {
  const s = ibanKompakt(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let rest = 0;
  for (const ch of r) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rest = (rest * 10 + Number(d)) % 97;
  }
  return rest === 1;
}
/** „DE89370400440532013000“ → „DE89 3704 0044 0532 0130 00“ */
export const ibanText = (iban: string): string => ibanKompakt(iban).replace(/(.{4})(?=.)/g, '$1 ');

export interface Pruefung {
  /** verhindern das Erstellen (Pflichtangaben) */
  fehler: string[];
  /** Hinweise (Erstellen möglich) */
  hinweise: string[];
}

/**
 * Pflichtangaben je Land (Stand 12/2026, Quellen im Bericht) — gleiche harte Regeln prüft der Server.
 *  DE § 14 Abs. 4 UStG · AT § 11 Abs. 1 UStG · CH Art. 26 Abs. 2 MWSTG. Keine Steuerberatung.
 */
export function rechnungPruefen(d: RechnungDaten): Pruefung {
  const fehler: string[] = [];
  const hinweise: string[] = [];
  const a = d.absender;
  if (!a.name) fehler.push('Firmenname fehlt (Firmendaten).');
  if (!/\d{4,5}/.test(a.anschrift) || a.anschrift.length < 8) fehler.push('Anschrift deines Betriebs fehlt oder ist unvollständig (Straße, PLZ, Ort).');
  if (!d.empfaenger.name) fehler.push('Name des Rechnungsempfängers fehlt.');
  if (!/\d{4,5}/.test(d.empfaenger.anschrift) || d.empfaenger.anschrift.length < 8)
    fehler.push('Anschrift des Rechnungsempfängers fehlt oder ist unvollständig (Straße, PLZ, Ort).');
  if (!d.positionen.length) fehler.push('Keine Position — bitte Preise eintragen oder eine Position hinzufügen.');
  if (d.positionen.length > MAX_POSITIONEN) fehler.push(`Höchstens ${MAX_POSITIONEN} Positionen je Rechnung — bitte „Je Leistung“ wählen.`);
  if (d.positionen.some((p) => !p.text)) fehler.push('Jede Position braucht eine Bezeichnung.');
  if (d.art === 'rechnung' && d.summen.brutto_cent <= 0) fehler.push('Der Rechnungsbetrag muss größer als 0 sein.');
  if (!d.leistung_von || !d.leistung_bis) fehler.push('Leistungszeitraum fehlt.');
  if (d.land === 'DE' && !a.steuernummer && !a.uid)
    fehler.push(
      d.kleinunternehmer
        ? 'Steuernummer oder USt-IdNr. fehlt (auch für Kleinunternehmer Pflicht, § 34a UStDV).'
        : 'Steuernummer oder USt-IdNr. fehlt (Pflicht nach § 14 Abs. 4 UStG).',
    );
  if (d.land === 'AT' && !d.kleinunternehmer && !a.uid && d.summen.brutto_cent > 40000)
    fehler.push('UID-Nummer deines Betriebs fehlt (Pflicht über 400 € brutto, § 11 Abs. 1 Z 3 lit. i UStG).');
  if (d.land === 'AT' && d.summen.brutto_cent > 1000000 && !d.empfaenger.uid)
    hinweise.push('Über 10.000 € brutto: Ist der Empfänger ein Unternehmen, gehört seine UID-Nummer auf die Rechnung.');
  if (d.land === 'CH' && !d.kleinunternehmer && !a.uid) fehler.push('MWST-Nummer deines Betriebs fehlt (Art. 26 Abs. 2 lit. a MWSTG).');
  if (
    d.land === 'DE' &&
    d.empfaenger.privat !== true &&
    !d.kleinunternehmer &&
    d.art === 'rechnung' &&
    !!d.leistung_von &&
    d.leistung_von < '2027-01-01' &&
    d.datum >= '2027-01-01' &&
    d.summen.brutto_cent > 25000
  )
    hinweise.push(HINWEIS_E_RECHNUNG_2026);
  if (d.positionen.some((p) => p.einzelpreis_cent === 0)) hinweise.push('Mindestens eine Position hat noch keinen Preis (0,00).');
  if (!a.iban) hinweise.push('Ohne IBAN steht keine Bankverbindung auf der Rechnung.');
  else if (!ibanGueltig(a.iban)) fehler.push('Die IBAN in den Firmendaten ist ungültig (Prüfziffer passt nicht).');
  return { fehler, hinweise };
}

// ---------------------------------------------------------------------------- EPC-QR (GiroCode)

/** SEPA-Länder für den EPC-QR: IBAN-Ländercode (EWR + CH, GB, MC, SM, …) — nur EUR-Überweisungen. */
const SEPA = new Set(
  'AD AT BE BG CH CY CZ DE DK EE ES FI FR GB GI GR HR HU IE IS IT LI LT LU LV MC MT NL NO PL PT RO SE SI SK SM VA'.split(' '),
);
/**
 * Inhalt des EPC-QR-Codes (EPC069-12 v3.0, Version 002, UTF-8): BCD · 002 · 1 · SCT · BIC (darf leer sein) · Name (≤ 70)
 * · IBAN · EUR-Betrag · Zweck (leer) · strukturierte Referenz (leer) · Verwendungszweck (≤ 140) — Zeilen mit LF.
 * null = kein QR (nicht EUR, keine/ungültige IBAN, Betrag außerhalb 0,01–999.999.999,99, Storno).
 */
export function epcText(d: RechnungDaten): string | null {
  if (d.waehrung !== 'EUR' || d.art !== 'rechnung' || !d.nummer) return null;
  const iban = ibanKompakt(d.absender.iban);
  if (!ibanGueltig(iban) || !SEPA.has(iban.slice(0, 2))) return null;
  const cent = d.summen.brutto_cent;
  if (cent < 1 || cent > 99999999999) return null;
  const bic = d.absender.bic.replace(/\s+/g, '').toUpperCase();
  const name = (d.absender.kontoinhaber || d.absender.name).replace(/[\r\n]+/g, ' ').trim().slice(0, 70);
  const betrag = `EUR${Math.floor(cent / 100)}.${String(cent % 100).padStart(2, '0')}`;
  const zweck = `Rechnung ${d.nummer}`.slice(0, 140);
  return ['BCD', '002', '1', 'SCT', /^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(bic) ? bic : '', name, iban, betrag, '', '', zweck].join('\n');
}

// ---------------------------------------------------------------------------- Antworten des Servers (gleich in App + Web)

/** rechnung_einrichtung() / rechnung_einrichtung_speichern() */
export interface Einrichtung {
  eingerichtet: boolean;
  land: Land;
  rolle: string;
  daten: Partial<EinrichtungDaten>;
  /** Vorschlag aus dem Betrieb (Name, Anschrift, E-Mail des Kontos) für das erste Ausfüllen */
  vorschlag: { name: string; anschrift: string; email: string };
  naechste_nummer: string;
  /** Zahl der Rechnungen + Stornorechnungen des Betriebs */
  anzahl: number;
}
/** rechnung_objekt_laden() */
export interface ObjektRechnung {
  gespeichert: boolean;
  empfaenger: Empfaenger;
  preise: PreisListe;
  modus: Modus;
  objekt: { name: string; anschrift: string; auftraggeber: string; kontakt: string };
}
/** eine Zeile aus rechnung_liste() */
export interface RechnungZeile {
  id: string;
  property_id: string | null;
  objekt: string;
  art: 'rechnung' | 'storno';
  nummer: string;
  datum: string;
  leistung_von: string;
  leistung_bis: string;
  empfaenger: string;
  waehrung: Waehrung;
  brutto_cent: number;
  storno_von: string | null;
  storno_von_nummer: string | null;
  storniert_durch: string | null;
  einsatz_ids: string[];
  einsaetze_spaeter_storniert: number;
  erstellt_am: string;
}
/** rechnung_erstellen() / rechnung_stornieren() / rechnung_laden() */
export interface GespeicherteRechnung {
  id: string;
  nummer: string;
  daten: RechnungDaten;
  pruefcode: string;
}

/** Vollständige Firmendaten mit Standardwerten (Zahlungsziel 14 Tage, Rundung 15 Min., § 35a an). */
export function einrichtungMitStandard(e: Pick<Einrichtung, 'daten' | 'vorschlag'> | null): EinrichtungDaten {
  const d = e?.daten ?? {};
  const v = e?.vorschlag;
  const t = (x: unknown, alt = '') => (typeof x === 'string' ? x : alt);
  return {
    name: t(d.name, v?.name ?? ''),
    anschrift: t(d.anschrift, v?.anschrift ?? ''),
    telefon: t(d.telefon),
    email: t(d.email, v?.email ?? ''),
    steuernummer: t(d.steuernummer),
    uid: t(d.uid),
    kontoinhaber: t(d.kontoinhaber),
    iban: t(d.iban),
    bic: t(d.bic),
    bank: t(d.bank),
    fusszeile: t(d.fusszeile),
    kleinunternehmer: d.kleinunternehmer === true,
    zahlungsziel_tage: typeof d.zahlungsziel_tage === 'number' ? d.zahlungsziel_tage : ZAHLUNGSZIEL_STANDARD,
    rundung_min: typeof d.rundung_min === 'number' ? d.rundung_min : RUNDUNG_STANDARD,
    modus: d.modus === 'je_einsatz' ? 'je_einsatz' : 'je_leistung',
    arbeitskosten: d.arbeitskosten !== false,
  };
}

/** Anlage für die VORSCHAU — die gespeicherte Rechnung bildet der Server aus denselben Feldern (gleiche Reihenfolge). */
export function anlageAus(ops: EinsatzInfo[], ids: string[], rundungMin: number): AnlageEinsatz[] {
  const set = new Set(ids);
  return ops
    .filter((o) => set.has(o.id))
    .sort((a, b) => (a.beginn < b.beginn ? -1 : a.beginn > b.beginn ? 1 : a.id < b.id ? -1 : 1))
    .map((o) => {
      const min = minutenZwischen(o.beginn, o.ende);
      return {
        id: o.id,
        tag: o.tag,
        von: o.von,
        bis: o.bis,
        minuten: min,
        minuten_abgerechnet: minutenAbgerechnet(min, rundungMin),
        person: o.person,
        leistungen: nurMangelInfo(o) ? [NUR_MANGEL] : o.leistungen.map((l) => l.name),
        pruefcode: o.pruefcode,
      };
    });
}

/** Einsatz-ID → Nummer der (nicht stornierten) Rechnung, in der er schon steht (keine Doppelabrechnung). */
export function schonAbgerechnet(liste: Pick<RechnungZeile, 'art' | 'storniert_durch' | 'einsatz_ids' | 'nummer'>[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const r of liste) {
    if (r.art !== 'rechnung' || r.storniert_durch) continue;
    for (const id of r.einsatz_ids ?? []) m.set(id, r.nummer);
  }
  return m;
}
