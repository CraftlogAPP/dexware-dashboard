// wie App mobile/src/lib/invoice.ts — wortgleich übernommen (nur Importe angepasst). Änderungen IMMER in beiden Repos.
// Rechnung & Angebot aus dem Einsatz (ROADMAP Phase 5b, A1) — reine Logik ohne RN/Netz, getestet in
// scripts/test-invoice.js. Beträge immer in CENT (ganze Zahlen), Mengen als Dezimalzahl.
//
// Rechtliches (Fakten, keine Zusicherung): Pflichtangaben AT § 11 UStG (Kleinbetragsrechnung bis 400 € brutto),
// DE § 14 Abs. 4 UStG (Kleinbetragsrechnung bis 250 € brutto, § 33 UStDV). Kleinunternehmer AT § 6 Abs. 1 Z 27 UStG,
// DE § 19 UStG. Übergang der Steuerschuld bei Bauleistungen AT § 19 Abs. 1a UStG, DE § 13b UStG.
// E-Rechnung: EN 16931 im Format UN/CEFACT CII (lesbar für XRechnung-/ZUGFeRD-Empfänger).
/** wie App mobile/src/types.ts */
export type Land = 'DE' | 'AT' | 'CH';
/** wie App mobile/src/types.ts (Material im Einsatz) */
export interface MaterialLine {
  name: string;
  qty: string;
  unit?: string;
}

export type InvoiceKind = 'invoice' | 'quote' | 'credit'; // credit = Stornorechnung (vom Server erzeugt)
export type VatMode = 'normal' | 'kleinunternehmer' | 'reverseCharge';
export type LineKind = 'labor' | 'travel' | 'material' | 'flat' | 'other';

export interface InvoiceProfile {
  legalName: string; // Firmenwortlaut
  street: string;
  zip: string;
  city: string;
  land: Land;
  uid?: string; // UID / USt-IdNr. (ATU…, DE…)
  taxNumber?: string; // Steuernummer (DE: Steuernummer ODER USt-IdNr. Pflicht)
  iban?: string;
  bic?: string;
  email?: string;
  phone?: string;
  vatRate: number; // Normalsatz in % (AT 20, DE 19)
  hourlyRateCents?: number; // Stundensatz netto
  travelFlatCents?: number; // Anfahrtspauschale netto
  laborStepMinutes?: number; // Abrechnungstakt (Standard 15)
  paymentDays: number; // Zahlungsziel
  kleinunternehmer?: boolean;
}

export interface InvoiceParty {
  name: string;
  street?: string;
  zip?: string;
  city?: string;
  land?: Land;
  uid?: string;
  email?: string;
  /** Endkunde ist Privatperson (DE: Aufbewahrungshinweis § 14 Abs. 4 Nr. 9 UStG) */
  private?: boolean;
}

export interface InvoiceLine {
  kind: LineKind;
  text: string;
  qty: number;
  unit: string; // „h“, „Stk“, „m“, „pauschal“ …
  unitPriceCents: number; // netto
  vatRate: number; // %
  /**
   * AngebotDex-Editor der App (seit 10.11.2026, App lib/invoice.ts): Rabatt je Position — `unitPriceCents` ist dann
   * schon der Preis NACH Rabatt; `listPriceCents`/`discountPct` nur zum Anzeigen. Das Portal rechnet wie bisher
   * mit unitPriceCents und behält die Felder beim Speichern (sonst gingen sie still verloren).
   */
  listPriceCents?: number;
  discountPct?: number;
  /** Zeile ist der „Rabatt aufs Ganze“ (negativer Einzelpreis, je Steuersatz eine Zeile) */
  totalDiscount?: true;
}

/** Netto + USt einer Abschlagsrechnung bei einem Steuersatz (Cent) */
export interface DeductionPart {
  rate: number;
  netCents: number;
  vatCents: number;
}

/** Abgezogene Abschlagsrechnung — Beträge beim Auswählen aus dem ausgestellten Beleg übernommen (eingefroren). */
export interface InvoiceDeduction {
  /** ID der Abschlagsrechnung (nur zum Wiederfinden, steht nicht auf dem Beleg) */
  id?: string;
  number: string;
  /** Rechnungsdatum JJJJ-MM-TT */
  issuedAt: string;
  byRate: DeductionPart[];
}

export interface InvoiceDraft {
  kind: InvoiceKind;
  recipient: InvoiceParty;
  serviceDate: string; // YYYY-MM-DD (Leistungsdatum) …
  serviceDateTo?: string; // … bis (Leistungszeitraum)
  lines: InvoiceLine[];
  vatMode: VatMode;
  notes?: string;
  /** Einleitungstext über den Positionen (z. B. „Vielen Dank für Ihre Anfrage …“) — Schlusstext steht in notes */
  intro?: string;
  /** Entwurf kam von außen (KI-Assistent / Zeitbuch) — nur Anzeige „bitte prüfen“, nicht auf dem Beleg */
  source?: 'ki' | 'zeitbuch';
  /** Nur Abschlags-/Teilrechnung: Hinweis + Typcode 326 */
  partial?: boolean;
  /** sonst schon bezahlte Beträge (Cent, brutto, frei eingetragen) — werden vom Rechnungsbetrag abgezogen */
  prepaidCents?: number;
  /**
   * Schlussrechnung (DE § 14 Abs. 5 UStG, AT § 11 Abs. 1 Z 4 UStG): listet die gesamte Leistung und zieht die
   * ausgewählten Abschlagsrechnungen je Steuersatz (Netto + USt) wieder ab. Abzüge wirken nur mit `final: true`.
   */
  final?: boolean;
  deductions?: InvoiceDeduction[];
  /** Rechnung aus einem Angebot: dessen Nummer (zählt das Angebot als angenommen, lib/quoteFollowUp.ts) */
  fromQuote?: string;
  /** Stornorechnung: Nummer der stornierten Rechnung + Grund */
  cancels?: string;
  cancelReason?: string;
  /** AngebotDex (App, 10.11.2026): Betreff unter der Überschrift */
  subject?: string;
  /** AngebotDex: Angebot gültig bis JJJJ-MM-TT (seit NACHTRAG-ANGEBOT-GUELTIG auch Ablauf am Server = due_at) */
  validUntil?: string;
  /** AngebotDex: Einstellung „Rabatt aufs Ganze“ — die Beträge stehen als Zeilen mit `totalDiscount` in `lines` */
  totalDiscount?: { pct?: number; amountCents?: number };
  /** AngebotDex: neue Version eines Angebots — Nummer des ersetzten Angebots (nur Hinweis) */
  replacesQuote?: string;
}

const round = (n: number) => Math.round(n + Number.EPSILON * Math.sign(n));

/**
 * Erste Zahl aus einem Mengen-Text, deutsche Schreibweise: „2,5“ → 2,5 · „1.500“ → 1500 · „1.234,5“ → 1234,5 ·
 * „1.5“ → 1,5 · „ca. 3 Stk“ → 3 · „2x3“ → 2 (vorher 0,3 bzw. 23). Unlesbares/0 → null.
 */
export function readQty(s: string | number | undefined | null): number | null {
  if (typeof s === 'number') return Number.isFinite(s) && s > 0 ? s : null;
  const m = /\d[\d.,]*/.exec(String(s ?? ''));
  if (!m) return null;
  let t = m[0].replace(/[.,]+$/, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** „2,5“ / „3“ / „1.5“ → Zahl; Unlesbares → 1 */
export function parseQty(s: string | number | undefined): number {
  return readQty(s) ?? 1;
}

/** Minuten → abzurechnende Stunden im Takt (aufgerundet), z. B. 70 min @15 → 1,25 h.
 *  Auf 2 Stellen gerundet wie in der App: bei 5-Minuten-Takt wäre 85 min = 1,41666… h → Menge × Preis ≠ Zeilensumme. */
export function billableHours(minutes: number, step = 15): number {
  if (!minutes || minutes <= 0) return 0;
  const s = step > 0 ? step : 15;
  return Math.round(((Math.ceil(minutes / s) * s) / 60) * 100) / 100;
}

export const LANDS: readonly Land[] = ['DE', 'AT', 'CH'];

export function defaultVatRate(land: Land): number {
  return land === 'DE' ? 19 : 20;
}

/** Wählbare Steuersätze des Betriebs. DE: 19 % und 7 % (§ 12 UStG), einen 10-%-Satz gibt es nur in AT. */
export const steuersaetze = (land: Land): readonly number[] => (land === 'DE' ? [19, 7] : [20, 13, 10]);

/** Gültiger Steuersatz? 0 % gehört dazu (z. B. Photovoltaik in DE), „fehlt“ nicht. */
export const satzGueltig = (r: unknown): r is number => typeof r === 'number' && Number.isFinite(r) && r >= 0;

/** Satz aus den Firmendaten, sonst der Normalsatz des Landes */
export const satzDesBetriebs = (p: Pick<InvoiceProfile, 'land' | 'vatRate'>): number => (satzGueltig(p.vatRate) ? p.vatRate : defaultVatRate(p.land));

/**
 * Satz für eine neue Position: der, mit dem dieser Beleg schon rechnet. Der Betrieb kann seinen Satz inzwischen umgestellt haben, dann
 * stünden in einem Angebot zwei Sätze (25.12.2026). Hat der Beleg noch keinen oder mehrere, gilt der des Betriebs. Wie App satzFuerNeues.
 */
export function satzFuerNeues(d: Pick<InvoiceDraft, 'vatMode' | 'lines'>, p: Pick<InvoiceProfile, 'land' | 'vatRate'>): number {
  if (d.vatMode !== 'normal') return 0;
  const da = new Set(d.lines.filter((l) => !l.totalDiscount && satzGueltig(l.vatRate) && l.vatRate > 0).map((l) => l.vatRate));
  return da.size === 1 ? [...da][0] : satzDesBetriebs(p);
}

/**
 * Entwurf, in dem einer Position der Steuersatz oder dem Kunden das Land fehlt (AngebotDex bis 1.0.33: nach dem ersten „Als Entwurf
 * speichern“): Er bekommt den Satz des Betriebs, sonst den Normalsatz des Betriebslandes, nie still 0 %, und das Land des Betriebs.
 * Fehlt nichts, kommt derselbe Entwurf zurück. Nur für Entwürfe: Ausgestelltes bleibt, wie es verschickt wurde.
 * Ein Rabatt aufs Ganze steht als eigene Zeile je Satz und zieht mit um (rabattVerteilen), sonst bliebe er bei 0 %. Wie App entwurfErgaenzen.
 */
export function entwurfErgaenzen(d: InvoiceDraft, p: Pick<InvoiceProfile, 'land' | 'vatRate'>): InvoiceDraft {
  const ohneSatz = d.vatMode === 'normal' && d.lines.some((l) => !satzGueltig(l.vatRate));
  if (!ohneSatz && d.recipient.land) return d;
  const satz = satzDesBetriebs(p);
  return {
    ...d,
    recipient: { ...d.recipient, land: d.recipient.land ?? p.land },
    lines: ohneSatz ? rabattVerteilen(d, d.lines.map((l) => (satzGueltig(l.vatRate) ? l : { ...l, vatRate: satz }))) : d.lines,
  };
}

const pctClamp = (p: unknown, max = 100) => {
  const n = Math.round(Number(p) * 100) / 100; // höchstens 2 Nachkommastellen
  return Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0;
};
const pctLabel = (p: number) => String(p).replace('.', ',');

/**
 * Rabatt aufs Ganze neu berechnen: alte Rabatt-Zeilen weg, dann je Steuersatz eine Zeile (% exakt je Satz; ein Betrag
 * wird anteilig auf die Sätze verteilt, Rest-Cent auf den größten). Nie mehr als die Summe der Positionen.
 * Ohne Rabatt (leer/0) kommen nur die Positionen zurück. Rabatt-Zeilen stehen immer am Ende.
 */
function applyTotalDiscount(lines: InvoiceLine[], vatMode: VatMode, disc?: { pct?: number; amountCents?: number }): InvoiceLine[] {
  const items = lines.filter((l) => !l.totalDiscount);
  const pct = pctClamp(disc?.pct ?? 0);
  const amount = Math.max(0, Math.round(Number(disc?.amountCents) || 0));
  if (!(pct > 0) && !(amount > 0)) return items;
  const noVat = vatMode !== 'normal';
  const groups = new Map<number, number>();
  for (const l of items) {
    const r = noVat ? 0 : Number(l.vatRate) || 0;
    groups.set(r, (groups.get(r) ?? 0) + lineNet(l));
  }
  const rates = [...groups.entries()].filter(([, b]) => b > 0).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const totalBase = rates.reduce((s, [, b]) => s + b, 0);
  if (totalBase <= 0) return items;
  const want = pct > 0 ? null : Math.min(amount, totalBase);
  const parts: [number, number][] = rates.map(([r, b]) => [r, pct > 0 ? round((b * pct) / 100) : Math.floor(((want as number) * b) / totalBase)]);
  if (want != null) parts[0][1] += want - parts.reduce((s, [, c]) => s + c, 0); // Rest-Cent auf den größten Satz
  const many = parts.filter(([, c]) => c > 0).length > 1;
  const label = pct > 0 ? `Rabatt ${pctLabel(pct)} %` : 'Rabatt';
  const out: InvoiceLine[] = parts
    .filter(([, c]) => c > 0)
    .map(([r, c]) => ({
      kind: 'other' as const,
      text: many ? `${label} (Positionen mit ${pctLabel(r)} % USt)` : `${label} auf alle Positionen`,
      qty: 1,
      unit: 'pauschal',
      unitPriceCents: -c,
      vatRate: r,
      totalDiscount: true as const,
    }));
  return [...items, ...out];
}

/**
 * Rabatt aufs Ganze auf die ergänzten Steuersätze verteilen: Die App speichert ihn für Positionen ohne Satz mit 0 %. Der Betrag bleibt.
 * Wurde er im Portal von Hand geändert, zählt der geänderte Betrag; ist er gelöscht, kommt er nicht zurück.
 */
function rabattVerteilen(d: InvoiceDraft, lines: InvoiceLine[]): InvoiceLine[] {
  const summe = (x: InvoiceLine[]) => -x.filter((l) => l.totalDiscount).reduce((s, l) => s + lineNet(l), 0);
  const betrag = summe(d.lines);
  if (!(betrag > 0)) return lines;
  const neu = applyTotalDiscount(lines, d.vatMode, d.totalDiscount);
  // je Steuersatz wird einmal gerundet, darum darf die Summe um einzelne Cent abweichen
  return Math.abs(summe(neu) - betrag) <= neu.filter((l) => l.totalDiscount).length ? neu : applyTotalDiscount(lines, d.vatMode, { amountCents: betrag });
}

/** Letztes Netz für Summen ohne Firmendaten (Listen): Normalsatz des Landes auf dem Beleg, sonst der höchste Satz darauf. */
function ersatzSatz(d: InvoiceDraft): number {
  if (d.recipient?.land) return defaultVatRate(d.recipient.land);
  const hoechster = Math.max(0, ...d.lines.map((l) => (satzGueltig(l.vatRate) ? l.vatRate : 0)));
  return hoechster > 0 ? hoechster : defaultVatRate('AT');
}

/**
 * Positionen aus einem Einsatz: Arbeitszeit (Stundensatz), Anfahrt (Pauschale), Material (Preis aus der eigenen
 * Preisliste nach Name, sonst 0 € zum Ausfüllen — die Rechnung zeigt dann eine Warnung).
 */
export function linesFromInspection(
  insp: { workMinutes?: number; materials?: MaterialLine[]; workDone?: string },
  profile: InvoiceProfile,
  priceList: Record<string, number> = {}
): InvoiceLine[] {
  const rate = profile.kleinunternehmer ? 0 : profile.vatRate;
  const lines: InvoiceLine[] = [];
  const h = billableHours(insp.workMinutes ?? 0, profile.laborStepMinutes ?? 15);
  if (h > 0) {
    const what = (insp.workDone ?? '').trim().split(/\n/)[0].slice(0, 80);
    lines.push({ kind: 'labor', text: what ? `Arbeitszeit: ${what}` : 'Arbeitszeit', qty: h, unit: 'h', unitPriceCents: profile.hourlyRateCents ?? 0, vatRate: rate });
  }
  if (profile.travelFlatCents && profile.travelFlatCents > 0) {
    lines.push({ kind: 'travel', text: 'Anfahrt', qty: 1, unit: 'pauschal', unitPriceCents: profile.travelFlatCents, vatRate: rate });
  }
  const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
  const prices = new Map(Object.entries(priceList).map(([k, v]) => [key(k), v]));
  for (const m of insp.materials ?? []) {
    if (!m?.name?.trim()) continue;
    lines.push({ kind: 'material', text: m.name.trim(), qty: parseQty(m.qty), unit: (m.unit ?? 'Stk').trim() || 'Stk', unitPriceCents: prices.get(key(m.name)) ?? 0, vatRate: rate });
  }
  return lines;
}

export const lineNet = (l: InvoiceLine) => round(l.qty * l.unitPriceCents);

/**
 * Faktor je Steuersatz, um den der „Rabatt aufs Ganze“ (App-Zeilen mit totalDiscount) die übrigen Positionen kürzt —
 * für § 35a (Arbeits-/Fahrtkosten). Wortgleich mit App lib/invoice.ts. Ohne Rabatt-Zeilen immer 1.
 */
function totalDiscountFactors(lines: InvoiceLine[], noVat: boolean): (rate: number) => number {
  if (!lines.some((l) => l.totalDiscount === true)) return () => 1;
  const base = new Map<number, number>();
  const disc = new Map<number, number>();
  for (const l of lines) {
    const r = noVat ? 0 : Number(l.vatRate) || 0;
    const m = l.totalDiscount === true ? disc : base;
    m.set(r, (m.get(r) ?? 0) + lineNet(l));
  }
  return (rate: number) => {
    const r = noVat ? 0 : rate;
    const b = base.get(r) ?? 0;
    return b > 0 ? Math.min(1, Math.max(0, (b + (disc.get(r) ?? 0)) / b)) : 1;
  };
}

export interface InvoiceTotals {
  netCents: number;
  vatCents: number;
  grossCents: number;
  byRate: { rate: number; baseCents: number; vatCents: number }[];
  /** DE § 35a EStG: Arbeits- + Fahrtkosten (brutto) — Steuerermäßigung für Privatkunden */
  laborGrossCents: number;
  /** alles schon Bezahlte/Abgezogene brutto: Abschlagsrechnungen + frei eingetragene Zahlungen */
  prepaidCents: number;
  /** zu zahlen = grossCents − prepaidCents (negativ = Überzahlung, validate meldet das) */
  dueCents: number;
  /** Schlussrechnung: abgezogene Abschlagsrechnungen, je Steuersatz zusammengefasst */
  deductedByRate: DeductionPart[];
  deductedNetCents: number;
  deductedVatCents: number;
  deductedGrossCents: number;
  /** Rest je Steuersatz nach dem Abzug (Leistung − Abschläge) */
  restByRate: { rate: number; baseCents: number; vatCents: number }[];
  /** frei eingetragene Zahlungen brutto (Feld prepaidCents) */
  manualPrepaidCents: number;
}

/** Ganze Cent aus beliebigem Wert (jsonb kann alles enthalten) */
const cents = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : 0;
};

/** Die Abzüge, die auf diesem Beleg wirken: nur Schlussrechnung (auch deren Storno), nie beim Angebot. */
export function activeDeductions(d: InvoiceDraft): InvoiceDeduction[] {
  if (!d.final || d.kind === 'quote' || !Array.isArray(d.deductions)) return [];
  return d.deductions.filter((x) => x && typeof x.number === 'string' && x.number.trim() && Array.isArray(x.byRate));
}

/** Brutto einer abgezogenen Abschlagsrechnung */
export const deductionGross = (x: InvoiceDeduction) => x.byRate.reduce((s, p) => s + cents(p.netCents) + cents(p.vatCents), 0);

/** Summen je Steuersatz (Steuer je Satz auf die Summe gerundet — wie in EN 16931 vorgesehen). */
export function totals(d: InvoiceDraft): InvoiceTotals {
  const noVat = d.vatMode !== 'normal';
  // Fehlt ein Steuersatz, darf die Summe weder „NaN €“ noch zu niedrig sein (wie App). Belege mit Zahlen als Satz: dieselben Zeilen wie bisher.
  const istZahl = (r: unknown) => typeof r === 'number' && Number.isFinite(r);
  const lines = noVat || d.lines.every((l) => istZahl(l.vatRate))
    ? d.lines
    : d.lines.map((l) => (istZahl(l.vatRate) ? l : { ...l, vatRate: l.vatRate == null || Number.isNaN(l.vatRate) ? ersatzSatz(d) : 0 }));
  const groups = new Map<number, number>();
  for (const l of lines) {
    const r = noVat ? 0 : l.vatRate;
    groups.set(r, (groups.get(r) ?? 0) + lineNet(l));
  }
  const byRate = [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([rate, baseCents]) => ({ rate, baseCents, vatCents: round((baseCents * rate) / 100) }));
  const netCents = byRate.reduce((s, g) => s + g.baseCents, 0);
  const vatCents = byRate.reduce((s, g) => s + g.vatCents, 0);
  const grossCents = netCents + vatCents;
  // § 35a: brutto je Zeile mit IHREM Steuersatz (wie App) — ohne Arbeitszeit-Zeile kam sonst 0 % USt heraus
  const laborLines = lines.filter((l) => l.kind === 'labor' || l.kind === 'travel');
  // „Rabatt aufs Ganze“ aus der App (Zeilen mit totalDiscount) kürzt Arbeits-/Fahrtkosten anteilig je Steuersatz —
  // gleiche Rechnung wie App lib/invoice.ts totalDiscountFactors; ohne solche Zeilen Faktor 1 (alle alten Belege)
  const labFactor = totalDiscountFactors(lines, noVat);
  const laborGrossCents = noVat
    ? round(laborLines.reduce((s, l) => s + lineNet(l) * labFactor(0), 0))
    : round(laborLines.reduce((s, l) => s + lineNet(l) * labFactor(Number(l.vatRate) || 0) * (1 + (Number(l.vatRate) || 0) / 100), 0));
  // Schlussrechnung: Abschläge je Steuersatz (Beträge exakt wie auf den Abschlagsrechnungen, nicht neu gerechnet)
  const ded = new Map<number, { netCents: number; vatCents: number }>();
  for (const x of activeDeductions(d)) {
    for (const p of x.byRate) {
      const r = noVat ? 0 : Number(p?.rate) || 0;
      const cur = ded.get(r) ?? { netCents: 0, vatCents: 0 };
      ded.set(r, { netCents: cur.netCents + cents(p?.netCents), vatCents: cur.vatCents + cents(p?.vatCents) });
    }
  }
  const deductedByRate = [...ded.entries()].sort((a, b) => b[0] - a[0]).map(([rate, v]) => ({ rate, ...v }));
  const deductedNetCents = deductedByRate.reduce((s, g) => s + g.netCents, 0);
  const deductedVatCents = deductedByRate.reduce((s, g) => s + g.vatCents, 0);
  const deductedGrossCents = deductedNetCents + deductedVatCents;
  const rates = [...new Set([...byRate.map((g) => g.rate), ...deductedByRate.map((g) => g.rate)])].sort((a, b) => b - a);
  const restByRate = rates.map((rate) => {
    const g = byRate.find((x) => x.rate === rate);
    const x = ded.get(rate);
    return { rate, baseCents: (g?.baseCents ?? 0) - (x?.netCents ?? 0), vatCents: (g?.vatCents ?? 0) - (x?.vatCents ?? 0) };
  });
  const manualPrepaidCents = Math.max(0, cents(d.prepaidCents ?? 0));
  const prepaidCents = deductedGrossCents + manualPrepaidCents;
  return {
    netCents, vatCents, grossCents, byRate, laborGrossCents, prepaidCents, dueCents: grossCents - prepaidCents,
    deductedByRate, deductedNetCents, deductedVatCents, deductedGrossCents, restByRate, manualPrepaidCents,
  };
}

/**
 * Angebot → Rechnung: gleiche Positionen und Empfänger, Leistungsdatum `serviceDate`, Hinweis „Laut Angebot …“,
 * Verweis fromQuote. Einleitung/Herkunft des Angebots und alles zu Abschlag/Schlussrechnung/Zahlungen bleiben weg.
 */
export function invoiceDraftFromQuote(q: InvoiceDraft, quoteNumber: string | undefined, serviceDate: string): InvoiceDraft {
  return {
    ...q,
    kind: 'invoice',
    serviceDate,
    notes: quoteNumber ? `Laut Angebot ${quoteNumber}.` : q.notes,
    fromQuote: quoteNumber,
    intro: undefined,
    source: undefined,
    partial: undefined,
    final: undefined,
    deductions: undefined,
    prepaidCents: undefined,
    cancels: undefined,
    cancelReason: undefined,
  };
}

export interface AngebotQuelle {
  data: InvoiceDraft;
  number?: string;
  ohneSatz?: number[];
}
type SatzProfil = Pick<InvoiceProfile, 'land' | 'vatRate'>;

function offeneSaetze(q: AngebotQuelle): number[] {
  if (q.data.vatMode !== 'normal') return [];
  return q.ohneSatz ?? q.data.lines.flatMap((l, i) => (satzGueltig(l.vatRate) ? [] : [i]));
}
const alsFehlend = (d: InvoiceDraft, welche: number[]): InvoiceDraft =>
  welche.length ? { ...d, lines: d.lines.map((l, i) => (welche.includes(i) ? { ...l, vatRate: NaN } : l)) } : d;

/**
 * Angebot → Rechnung im Editor. Ein verschicktes Angebot zeigt eine Position ohne gespeicherten Satz mit 0 % (so ging es hinaus);
 * auf der Rechnung gilt dafür der Satz des Betriebs, sonst käme sie ohne Umsatzsteuer heraus. Eingetragene 0 % bleiben.
 * Gleiche Regel wie in der App (lib/invoice.ts rechnungAusAngebot).
 */
export const rechnungAusAngebot = (q: AngebotQuelle, p: SatzProfil, serviceDate: string): InvoiceDraft =>
  entwurfErgaenzen(invoiceDraftFromQuote(alsFehlend(q.data, offeneSaetze(q)), q.number, serviceDate), p);

/**
 * Wo stehen die Positionen ohne gespeicherten Satz jetzt im Entwurf? Der Betrieb kann inzwischen Zeilen geändert, gelöscht oder ergänzt
 * haben. Jede Zeile zählt nur einmal, die gleiche Stelle geht vor. Reihenfolge: zuerst alles, was im Angebot einen Satz hatte (Text und
 * Satz, dann nur Text), danach die Lücken: gleicher Text, sonst gleiche Stelle (umbenannt), sonst irgendeine übrige Zeile mit 0 %.
 */
function lueckenImEntwurf(q: AngebotQuelle, entwurf: InvoiceDraft): number[] {
  const offen = offeneSaetze(q);
  const alt = q.data.lines.map((l, i) => ({ l, i })).filter((x) => !x.l.totalDiscount);
  const frei = new Set(entwurf.lines.flatMap((l, i) => (l.totalDiscount ? [] : [i])));
  const nimm = (stelle: number, passt: (l: InvoiceLine, i: number) => boolean): number | undefined => {
    const at = [stelle, ...frei].find((i) => frei.has(i) && passt(entwurf.lines[i], i));
    if (at !== undefined) frei.delete(at);
    return at;
  };
  /** nimmt Zeilen in dieser Reihenfolge und gibt zurück, was übrig blieb */
  const runde = (rest: typeof alt, passt: (von: InvoiceLine, l: InvoiceLine, gleicheStelle: boolean) => boolean, treffer?: number[]) =>
    rest.filter(({ l: von, i }) => {
      const at = nimm(i, (l, j) => passt(von, l, i === j));
      if (at !== undefined) treffer?.push(at);
      return at === undefined;
    });
  const text = (von: InvoiceLine, l: InvoiceLine) => von.text.trim() === l.text.trim();
  runde(runde(alt.filter((x) => !offen.includes(x.i)), (von, l) => text(von, l) && von.vatRate === l.vatRate), text);
  const wo: number[] = [];
  runde(runde(runde(alt.filter((x) => offen.includes(x.i)), text, wo), (_v, _l, gleicheStelle) => gleicheStelle, wo), (_v, l) => l.vatRate === 0, wo);
  return wo.sort((a, b) => a - b);
}

/**
 * Was der Betrieb vor dem Ausstellen wissen muss, wenn im Angebot ein Steuersatz fehlte: Satz und beide Summen, wortgleich mit der
 * App. `nullen` sind Positionen, die im Entwurf noch mit 0 % stehen (nullenErsetzen trägt den Satz des Betriebs ein).
 * Wird jedes Mal aus dem Angebot gebildet, gilt also auch für gespeicherte Entwürfe. Hat der Betrieb einen anderen Satz gewählt, zählt die
 * Position nicht mehr mit. Von selbst ändert der Hinweis nichts: Ob 0 % gewollt sind, entscheidet der Betrieb.
 */
export function ohneSatzHinweis(q: AngebotQuelle | null | undefined, entwurf: InvoiceDraft, p: SatzProfil): { text: string; nullen: number[] } | undefined {
  if (!q || entwurf.vatMode !== 'normal') return undefined;
  const offen = offeneSaetze(q);
  if (!offen.length) return undefined;
  const stellen = lueckenImEntwurf(q, entwurf);
  const zahl = (n: number) => (n === 1 ? '1 Position' : `${n} Positionen`);
  const wo = `Im Angebot${q.number ? ` ${q.number}` : ''} fehlte bei`;
  const version = entwurf.kind === 'quote';
  const ende = `Bitte vor dem ${version ? 'Verschicken' : 'Ausstellen'} prüfen.`;
  const nullen = stellen.filter((i) => entwurf.lines[i].vatRate === 0);
  if (nullen.length)
    return { text: `${wo} ${zahl(nullen.length)} der USt-Satz. In ${version ? 'diesem Angebot' : 'dieser Rechnung'} ${nullen.length === 1 ? 'steht sie' : 'stehen sie'} mit 0 %. ${ende}`, nullen };
  const satz = satzDesBetriebs(p);
  const eingesetzt = stellen.filter((i) => entwurf.lines[i].vatRate === satz).length;
  if (!eingesetzt) return undefined;
  const vorher = totals(q.data).grossCents, jetzt = totals(entwurfErgaenzen(alsFehlend(q.data, offen), p)).grossCents;
  const summe = vorher === jetzt || eingesetzt < offen.filter((i) => !q.data.lines[i].totalDiscount).length ? '' : ` Dadurch wurden aus ${euro(vorher)} im Angebot ${euro(jetzt)}.`;
  return { text: `${wo} ${zahl(eingesetzt)} der USt-Satz. Eingesetzt sind ${String(satz).replace('.', ',')} %.${summe} ${ende}`, nullen };
}

/** Diese Positionen bekommen den Satz des Betriebs, alle anderen bleiben (Knopf im Hinweis) */
export const nullenErsetzen = (d: InvoiceDraft, nullen: number[], p: SatzProfil): InvoiceDraft => entwurfErgaenzen(alsFehlend(d, nullen), p);

/** Abzug aus einer ausgestellten Abschlagsrechnung bauen (Netto + USt je Steuersatz, wie auf deren Beleg). */
export function deductionFromInvoice(src: { id?: string; number?: string; issuedAt?: string; data: InvoiceDraft }): InvoiceDeduction {
  const t = totals({ ...src.data, final: false });
  return {
    id: src.id,
    number: src.number ?? '',
    issuedAt: (src.issuedAt ?? '').slice(0, 10),
    byRate: t.byRate.filter((g) => g.baseCents !== 0 || g.vatCents !== 0).map((g) => ({ rate: g.rate, netCents: g.baseCents, vatCents: g.vatCents })),
  };
}

/** Beleg in der Liste (StoredInvoice-Ausschnitt) — für die Auswahl der Abschlagsrechnungen */
export interface AdvanceSource {
  id: string;
  kind: InvoiceKind;
  status: string;
  number?: string;
  issuedAt?: string;
  siteId?: string;
  data: InvoiceDraft;
}

const normName = (s: unknown) => (typeof s === 'string' ? s.trim().toLowerCase().replace(/\s+/g, ' ') : '');

/**
 * Abschlagsrechnungen, die eine Schlussrechnung abziehen kann: ausgestellt oder bezahlt (nicht storniert), noch in
 * keiner anderen gültigen Schlussrechnung abgezogen, und
 * - Schlussrechnung mit Objekt: NUR Abschläge desselben Objekts (eine Hausverwaltung hat oft mehrere Objekte unter
 *   demselben Namen — die Abschläge von Objekt B gehören nicht in die Schlussrechnung von Objekt A),
 * - Schlussrechnung ohne Objekt: Abschläge zum selben Kundennamen.
 */
export function advanceCandidates(all: AdvanceSource[], target: { id?: string; siteId?: string; recipientName?: string }): AdvanceSource[] {
  const name = normName(target.recipientName);
  const used = new Set<string>();
  for (const y of all) {
    if (y.id === target.id || y.kind !== 'invoice' || !(y.status === 'issued' || y.status === 'paid')) continue;
    for (const x of activeDeductions(y.data)) {
      if (x.id) used.add(`id:${x.id}`);
      used.add(`nr:${x.number}`);
    }
  }
  return all
    .filter((x) => x.kind === 'invoice' && x.data.partial === true && !x.data.final && (x.status === 'issued' || x.status === 'paid') && !!x.number && x.id !== target.id)
    .filter((x) => (target.siteId ? x.siteId === target.siteId : !!name && normName(x.data.recipient?.name) === name))
    .filter((x) => !used.has(`id:${x.id}`) && !used.has(`nr:${x.number}`))
    .sort((a, b) => (a.issuedAt ?? '').localeCompare(b.issuedAt ?? '') || (a.number ?? '').localeCompare(b.number ?? ''));
}

/**
 * Welche Kandidaten „Als Schlussrechnung“ automatisch vorwählt: mit Objekt alle (sind ohnehin nur dieses Objekt);
 * ohne Objekt nur, wenn alle zum selben Objekt (oder alle zu keinem) gehören — sonst nichts, der Nutzer wählt selbst.
 */
export function preselectAdvances(cands: AdvanceSource[], target: { siteId?: string }): AdvanceSource[] {
  if (target.siteId) return cands.filter((x) => x.siteId === target.siteId);
  const sites = new Set(cands.map((x) => x.siteId ?? ''));
  return sites.size <= 1 ? cands : [];
}

/**
 * Prüft einen gewählten Abzug gegen die echten Belege (frisch geladen). null = in Ordnung, sonst der Grund — dann darf
 * die Schlussrechnung nicht ausgestellt werden: unbekannte, nicht ausgestellte, stornierte oder schon anderswo
 * abgezogene Abschlagsrechnung, oder Beträge, die nicht (mehr) zur Abschlagsrechnung passen.
 */
export function deductionProblem(x: InvoiceDeduction, all: AdvanceSource[], selfId?: string): string | null {
  const src = all.find((y) => y.kind === 'invoice' && ((!!x.id && y.id === x.id) || (!!x.number && y.number === x.number)));
  if (!src) return 'nicht gefunden';
  if (src.status === 'canceled') return 'storniert';
  if (src.status !== 'issued' && src.status !== 'paid') return 'nicht ausgestellt';
  if (src.data.partial !== true) return 'ist keine Abschlagsrechnung';
  const usedIn = all.find((y) => y.id !== selfId && y.kind === 'invoice' && (y.status === 'issued' || y.status === 'paid') && activeDeductions(y.data).some((z) => (!!x.id && z.id === x.id) || z.number === x.number));
  if (usedIn) return `schon in Schlussrechnung ${usedIn.number ?? ''} abgezogen`.trim();
  const real = deductionFromInvoice(src);
  const norm = (d: InvoiceDeduction) => JSON.stringify([...d.byRate].map((p) => [Number(p.rate), cents(p.netCents), cents(p.vatCents)]).sort((a, b) => b[0] - a[0]));
  if (norm(real) !== norm(x) || (src.issuedAt ?? '').slice(0, 10) !== x.issuedAt) return 'Beträge oder Datum passen nicht zur Abschlagsrechnung'; // fehlermuster-ok: issued_at ist ein Datum (date), kein Zeitstempel
  return null;
}

/** Alle Probleme der gewählten Abzüge als Meldungen (für validate-Ergebnis / Ausstellen) */
export function deductionIssues(d: InvoiceDraft, all: AdvanceSource[], selfId?: string): string[] {
  return activeDeductions(d)
    .map((x) => {
      const why = deductionProblem(x, all, selfId);
      return why ? `Abschlagsrechnung ${x.number}: ${why} — bitte abwählen oder prüfen.` : null;
    })
    .filter((x): x is string => !!x);
}

const deDate = (ymdStr: string) => (/^\d{4}-\d{2}-\d{2}/.test(ymdStr) ? ymdStr.slice(0, 10).split('-').reverse().join('.') : '');
const pctText = (rate: number) => String(Number(rate) || 0).replace('.', ',');

/**
 * Textzeilen zu den Abzügen (E-Rechnung: Hinweise; § 14 Abs. 5 UStG verlangt die abgezogenen Teilentgelte UND die
 * darauf entfallende Steuer). Das PDF zeigt dieselben Angaben als Tabelle.
 */
export function deductionNotes(d: InvoiceDraft): string[] {
  const noVat = d.vatMode !== 'normal';
  return activeDeductions(d).map((x) => {
    const parts = x.byRate.map((p) => (noVat ? `netto ${euro(cents(p.netCents))}` : `netto ${euro(cents(p.netCents))} + ${pctText(p.rate)} % USt ${euro(cents(p.vatCents))}`));
    const date = deDate(x.issuedAt);
    return `Abzüglich Abschlagsrechnung ${x.number}${date ? ` vom ${date}` : ''}: ${parts.join(', ')} = brutto ${euro(deductionGross(x))}.`;
  });
}

export const euro = (cents: number) =>
  `${(cents / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/** Pflicht-Hinweise, die auf die Rechnung gehören (Text in Landessprache). */
export function legalNotes(d: InvoiceDraft, p: InvoiceProfile): string[] {
  const out: string[] = [];
  const at = p.land !== 'DE';
  if (d.kind === 'quote') return out;
  if (d.kind === 'credit') {
    out.push(`Stornorechnung zu Rechnung ${d.cancels ?? ''}${d.cancelReason ? ` (Grund: ${d.cancelReason})` : ''}. Die Beträge werden gutgeschrieben.`.replace('Rechnung  ', 'Rechnung '));
  }
  if (d.vatMode === 'kleinunternehmer') {
    // DE: § 34a Satz 1 Nr. 5 UStDV verlangt den Hinweis auf die Steuerbefreiung (seit 2025 ist § 19 UStG eine Befreiung);
    // gleicher Wortlaut wie ObjektDex (rechnung/kern.ts) und vertragLogik.kleinunternehmerHinweis.
    out.push(at ? 'Umsatzsteuerbefreit – Kleinunternehmer gemäß § 6 Abs. 1 Z 27 UStG.' : 'Steuerfreie Leistung – Steuerbefreiung für Kleinunternehmer nach § 19 Abs. 1 UStG.');
  }
  if (d.vatMode === 'reverseCharge') {
    out.push(at ? 'Übergang der Steuerschuld auf den Leistungsempfänger gemäß § 19 Abs. 1a UStG (Bauleistungen).' : 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG).');
  }
  if (!at && d.recipient.private && d.kind !== 'credit') {
    out.push('Sie sind gesetzlich verpflichtet, diese Rechnung zwei Jahre aufzubewahren (§ 14b Abs. 1 Satz 5 UStG).');
  }
  if (d.partial) out.push('Abschlagsrechnung — die Schlussrechnung folgt nach Fertigstellung.');
  if (activeDeductions(d).length) {
    out.push(
      at
        ? 'Schlussrechnung über die gesamte Leistung: Die Teilentgelte aus den Abschlagsrechnungen und die darauf entfallende Umsatzsteuer sind abgezogen (§ 11 Abs. 1 Z 4 UStG).'
        : 'Schlussrechnung über die gesamte Leistung: Die Abschlagsrechnungen und die darauf entfallende Umsatzsteuer sind abgezogen (§ 14 Abs. 5 UStG).'
    );
  }
  return out;
}

/** Position mit Preis, aber leerer oder unlesbarer Menge (wie App): Sie stünde still mit 0 € auf dem Beleg. Reine Textzeilen zählen nicht. */
export const mengeFehlt = (l: InvoiceLine) => !l.qty && (l.kind !== 'other' || l.unitPriceCents !== 0);

/** Fehlende Pflichtangaben / Plausibilität. Leere Liste = vollständig (keine Rechtsberatung). */
export function validate(d: InvoiceDraft, p: InvoiceProfile): string[] {
  const issues: string[] = [];
  const t = totals(d);
  const at = p.land !== 'DE';
  const small = at ? t.grossCents <= 40000 : t.grossCents <= 25000; // Kleinbetragsrechnung
  if (!p.legalName.trim()) issues.push('Firmenname fehlt (Einstellungen → Rechnung).');
  if (!p.street.trim() || !p.zip.trim() || !p.city.trim()) issues.push('Firmenanschrift fehlt.');
  // Ohne Land gälte jeder Betrieb als österreichisch (Paragrafen, Kleinbetrag) — dann lieber nicht ausstellen
  if (!LANDS.includes(p.land)) issues.push('Land des Betriebs fehlt.');
  if (d.lines.length === 0) issues.push('Keine Positionen.');
  d.lines.forEach((l, i) => {
    if (!l.text.trim()) issues.push(`Position ${i + 1}: Bezeichnung fehlt.`);
    if (l.unitPriceCents <= 0 && l.kind !== 'other') issues.push(`Position ${i + 1} („${l.text.slice(0, 30)}“): Preis fehlt.`);
    if (mengeFehlt(l)) issues.push(`Position ${i + 1} („${l.text.slice(0, 30)}“): Menge fehlt.`);
    if (d.vatMode === 'normal' && !satzGueltig(l.vatRate)) issues.push(`Position ${i + 1} („${l.text.slice(0, 30)}“): USt-Satz fehlt.`);
  });
  if (d.kind === 'quote') return issues;
  if (!d.serviceDate) issues.push('Leistungsdatum fehlt.');
  // Leistungszeitraum: „bis“ nach dem Leistungsdatum (wie App)
  else if (d.serviceDateTo && d.serviceDateTo <= d.serviceDate) issues.push('Leistungszeitraum: „Leistung bis“ muss nach dem Leistungsdatum liegen (oder leer lassen).');
  if (!small && !d.recipient.name.trim()) issues.push('Name des Kunden fehlt.');
  if (!small && !(d.recipient.street?.trim() && d.recipient.city?.trim())) issues.push('Anschrift des Kunden fehlt.');
  if (at) {
    if (!small && d.vatMode !== 'kleinunternehmer' && !p.uid?.trim()) issues.push('Ihre UID-Nummer fehlt (Pflicht über 400 € brutto).');
    if (d.vatMode === 'normal' && t.grossCents > 1000000 && !d.recipient.private && !d.recipient.uid?.trim()) issues.push('UID des Kunden fehlt (Unternehmer, über 10.000 € brutto).');
  } else if (!small && !p.uid?.trim() && !p.taxNumber?.trim()) {
    issues.push('Steuernummer oder USt-IdNr. fehlt.');
  }
  if (d.vatMode === 'reverseCharge') {
    if (!p.uid?.trim()) issues.push('Reverse Charge: Ihre UID-Nummer fehlt.');
    if (!d.recipient.uid?.trim()) issues.push('Reverse Charge: UID des Kunden fehlt.');
    if (d.recipient.private) issues.push('Reverse Charge gilt nur gegenüber Unternehmern.');
  }
  if (d.vatMode === 'kleinunternehmer' && !p.kleinunternehmer) issues.push('Kleinunternehmer-Regelung ist in den Einstellungen nicht aktiviert.');
  if (d.final) {
    const ded = activeDeductions(d);
    if (d.partial) issues.push('Eine Rechnung ist entweder Abschlags- oder Schlussrechnung — bitte eins davon ausschalten.');
    if (!ded.length) issues.push('Schlussrechnung: bitte mindestens eine Abschlagsrechnung zum Abziehen auswählen.');
    const nrs = ded.map((x) => x.number);
    if (new Set(nrs).size !== nrs.length) issues.push('Schlussrechnung: eine Abschlagsrechnung ist doppelt ausgewählt.');
    if (d.vatMode !== 'normal' && t.deductedVatCents !== 0) issues.push('Die Abschläge enthalten Umsatzsteuer, diese Rechnung aber nicht — bitte Steuerart prüfen.');
    for (const g of t.restByRate) {
      if (t.dueCents >= 0 && (g.baseCents < 0 || g.vatCents < 0)) {
        issues.push(`Bei ${pctText(g.rate)} % USt ziehen die Abschläge mehr ab, als die Leistung enthält — bitte Positionen und Steuersätze prüfen.`);
      }
    }
  }
  if (t.dueCents < 0) {
    issues.push(`Überzahlung: Abschläge und Zahlungen (${euro(t.prepaidCents)}) sind höher als die Gesamtleistung (${euro(t.grossCents)}) — ${euro(-t.dueCents)} zu viel. Bitte Auswahl oder Positionen prüfen; zu viel Bezahltes gibst du mit einer Gutschrift zurück.`);
  }
  return issues;
}

// ---------------------------------------------------------------------------------------------------------------
// E-Rechnung (EN 16931, UN/CEFACT CII D16B)
// ---------------------------------------------------------------------------------------------------------------
const xml = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
const amt = (cents: number) => (cents / 100).toFixed(2);
const qtyStr = (n: number) => String(Math.round(n * 10000) / 10000);
const ymd = (iso: string) => iso.slice(0, 10).replace(/-/g, '');
const country = (l?: Land) => (l === 'DE' ? 'DE' : l === 'CH' ? 'CH' : 'AT');

/** „JJJJ-MM-TT“ + n Kalendertage (reine Datumsrechnung, keine Zeitzone) */
export function addDaysYmd(ymdStr: string, n: number): string {
  const [y, m, d] = ymdStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, (m || 1) - 1, d || 1) + n * 86_400_000);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
}

/** Kalendertage von a bis b (beide JJJJ-MM-TT), z. B. Tage überfällig */
export function calendarDaysBetween(aYmd: string, bYmd: string): number {
  const u = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return Date.UTC(y, (m || 1) - 1, d || 1); };
  return Math.round((u(bYmd) - u(aYmd)) / 86_400_000);
}

/** Einheit → UN/ECE Rec. 20 */
export function unitCode(unit: string): string {
  const u = unit.trim().toLowerCase().replace('.', '');
  if (/^(h|std|stunden?)$/.test(u)) return 'HUR';
  if (/^(m|lfm|meter)$/.test(u)) return 'MTR';
  if (/^(m2|m²|qm)$/.test(u)) return 'MTK';
  if (/^(kg)$/.test(u)) return 'KGM';
  if (/^(l|liter)$/.test(u)) return 'LTR';
  if (/^(pauschal|psch|pausch)$/.test(u)) return 'LS';
  if (/^(stk|stück|st|pcs)$/.test(u)) return 'H87';
  return 'C62';
}

function vatCategory(mode: VatMode): { code: string; reason?: string; reasonCode?: string } {
  if (mode === 'kleinunternehmer') return { code: 'E', reason: 'Kleinunternehmer – keine Umsatzsteuer' };
  if (mode === 'reverseCharge') return { code: 'AE', reason: 'Übergang der Steuerschuld (Reverse Charge)', reasonCode: 'VATEX-EU-AE' };
  return { code: 'S' };
}

/** Kategorie je Steuersatz: im Normalmodus 0 % = „Z“ (Nullsatz) — EN 16931 BR-S-05 verbietet „S“ mit 0 %. */
function vatCategoryFor(mode: VatMode, rate: number): { code: string; reason?: string; reasonCode?: string } {
  return mode === 'normal' && rate === 0 ? { code: 'Z' } : vatCategory(mode);
}

/**
 * CII-XML nach EN 16931. `guideline`: 'en16931' (allgemein, z. B. ZUGFeRD EN16931) oder 'xrechnung' (DE, mit
 * Käuferreferenz BT-10 — bei Behörden die Leitweg-ID).
 */
export function toCiiXml(
  d: InvoiceDraft,
  p: InvoiceProfile,
  meta: { number: string; issueDate: string; buyerReference?: string; guideline?: 'en16931' | 'xrechnung' }
): string {
  const t = totals(d);
  const cat = vatCategory(d.vatMode);
  const guide = meta.guideline === 'xrechnung' ? 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0' : 'urn:cen.eu:en16931:2017';
  const credit = d.kind === 'credit';
  const typeCode = credit ? '381' : d.partial ? '326' : '380';
  const dueYmd = addDaysYmd(meta.issueDate.slice(0, 10), p.paymentDays || 0);
  const lines = d.lines
    .map((l, i) => {
      const rate = d.vatMode === 'normal' ? l.vatRate : 0;
      // EN 16931 BR-27: Einzelpreis nie negativ — ein Abzug (z. B. „Rabatt aufs Ganze“ aus der App) steht als negative
      // Menge mit positivem Preis da; der Zeilenbetrag bleibt derselbe (wie App lib/invoice.ts toCiiXml).
      const neg = l.unitPriceCents < 0;
      return `
    <ram:IncludedSupplyChainTradeLineItem>
      <ram:AssociatedDocumentLineDocument><ram:LineID>${i + 1}</ram:LineID></ram:AssociatedDocumentLineDocument>
      <ram:SpecifiedTradeProduct><ram:Name>${xml(l.text)}</ram:Name></ram:SpecifiedTradeProduct>
      <ram:SpecifiedLineTradeAgreement>
        <ram:NetPriceProductTradePrice><ram:ChargeAmount>${amt(neg ? -l.unitPriceCents : l.unitPriceCents)}</ram:ChargeAmount></ram:NetPriceProductTradePrice>
      </ram:SpecifiedLineTradeAgreement>
      <ram:SpecifiedLineTradeDelivery><ram:BilledQuantity unitCode="${unitCode(l.unit)}">${qtyStr(neg ? -l.qty : l.qty)}</ram:BilledQuantity></ram:SpecifiedLineTradeDelivery>
      <ram:SpecifiedLineTradeSettlement>
        <ram:ApplicableTradeTax><ram:TypeCode>VAT</ram:TypeCode><ram:CategoryCode>${vatCategoryFor(d.vatMode, rate).code}</ram:CategoryCode><ram:RateApplicablePercent>${rate}</ram:RateApplicablePercent></ram:ApplicableTradeTax>
        <ram:SpecifiedTradeSettlementLineMonetarySummation><ram:LineTotalAmount>${amt(lineNet(l))}</ram:LineTotalAmount></ram:SpecifiedTradeSettlementLineMonetarySummation>
      </ram:SpecifiedLineTradeSettlement>
    </ram:IncludedSupplyChainTradeLineItem>`;
    })
    .join('');
  const taxes = t.byRate
    .map(
      (g) => `
      <ram:ApplicableTradeTax>
        <ram:CalculatedAmount>${amt(g.vatCents)}</ram:CalculatedAmount>
        <ram:TypeCode>VAT</ram:TypeCode>${cat.reason ? `\n        <ram:ExemptionReason>${xml(cat.reason)}</ram:ExemptionReason>` : ''}
        <ram:BasisAmount>${amt(g.baseCents)}</ram:BasisAmount>
        <ram:CategoryCode>${vatCategoryFor(d.vatMode, g.rate).code}</ram:CategoryCode>${cat.reasonCode ? `\n        <ram:ExemptionReasonCode>${cat.reasonCode}</ram:ExemptionReasonCode>` : ''}
        <ram:RateApplicablePercent>${g.rate}</ram:RateApplicablePercent>
      </ram:ApplicableTradeTax>`
    )
    .join('');
  const party = (x: { name: string; street?: string; zip?: string; city?: string; land?: Land; uid?: string; taxNumber?: string; email?: string }) => `
        <ram:Name>${xml(x.name)}</ram:Name>
        <ram:PostalTradeAddress>
          <ram:PostcodeCode>${xml(x.zip ?? '')}</ram:PostcodeCode>
          <ram:LineOne>${xml(x.street ?? '')}</ram:LineOne>
          <ram:CityName>${xml(x.city ?? '')}</ram:CityName>
          <ram:CountryID>${country(x.land)}</ram:CountryID>
        </ram:PostalTradeAddress>${x.email ? `\n        <ram:URIUniversalCommunication><ram:URIID schemeID="EM">${xml(x.email)}</ram:URIID></ram:URIUniversalCommunication>` : ''}${
          x.uid ? `\n        <ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">${xml(x.uid)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''
        }${x.taxNumber ? `\n        <ram:SpecifiedTaxRegistration><ram:ID schemeID="FC">${xml(x.taxNumber)}</ram:ID></ram:SpecifiedTaxRegistration>` : ''}`;
  const notes = [...legalNotes(d, p), ...deductionNotes(d), ...(d.notes?.trim() ? [d.notes.trim()] : [])]
    .map((n) => `\n    <ram:IncludedNote><ram:Content>${xml(n)}</ram:Content></ram:IncludedNote>`)
    .join('');
  // BG-3 Vorherige Rechnung (BT-25 Nummer, BT-26 Datum): Storno → Original; Schlussrechnung → jede Abschlagsrechnung
  const refs = [...(d.cancels ? [{ number: d.cancels, date: '' }] : []), ...activeDeductions(d).map((x) => ({ number: x.number, date: x.issuedAt }))]
    .map(
      (r) => `
      <ram:InvoiceReferencedDocument><ram:IssuerAssignedID>${xml(r.number)}</ram:IssuerAssignedID>${
        /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? `<ram:FormattedIssueDateTime><qdt:DateTimeString format="102">${ymd(r.date)}</qdt:DateTimeString></ram:FormattedIssueDateTime>` : ''
      }</ram:InvoiceReferencedDocument>`
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:qdt="urn:un:unece:uncefact:data:standard:QualifiedDataType:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>${guide}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>${xml(meta.number)}</ram:ID>
    <ram:TypeCode>${typeCode}</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">${ymd(meta.issueDate)}</udt:DateTimeString></ram:IssueDateTime>${notes}
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>${lines}
    <ram:ApplicableHeaderTradeAgreement>
      <ram:BuyerReference>${xml(meta.buyerReference || d.recipient.name || 'n/a')}</ram:BuyerReference>
      <ram:SellerTradeParty>${party({ name: p.legalName, street: p.street, zip: p.zip, city: p.city, land: p.land, uid: p.uid, taxNumber: p.taxNumber, email: p.email })}
      </ram:SellerTradeParty>
      <ram:BuyerTradeParty>${party(d.recipient)}
      </ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery>
      <ram:ActualDeliverySupplyChainEvent><ram:OccurrenceDateTime><udt:DateTimeString format="102">${ymd(d.serviceDateTo || d.serviceDate)}</udt:DateTimeString></ram:OccurrenceDateTime></ram:ActualDeliverySupplyChainEvent>
    </ram:ApplicableHeaderTradeDelivery>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>${
        p.iban && !credit
          ? `
      <ram:SpecifiedTradeSettlementPaymentMeans>
        <ram:TypeCode>58</ram:TypeCode>
        <ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${xml(p.iban.replace(/\s+/g, ''))}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount>
      </ram:SpecifiedTradeSettlementPaymentMeans>`
          : ''
      }${taxes}${
        credit
          ? ''
          : `
      <ram:SpecifiedTradePaymentTerms>
        <ram:Description>${xml(`Zahlbar bis ${dueYmd.split('-').reverse().join('.')} ohne Abzug.`)}</ram:Description>
        <ram:DueDateDateTime><udt:DateTimeString format="102">${ymd(dueYmd)}</udt:DateTimeString></ram:DueDateDateTime>
      </ram:SpecifiedTradePaymentTerms>`
      }
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:LineTotalAmount>${amt(t.netCents)}</ram:LineTotalAmount>
        <ram:TaxBasisTotalAmount>${amt(t.netCents)}</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">${amt(t.vatCents)}</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>${amt(t.grossCents)}</ram:GrandTotalAmount>
        <ram:TotalPrepaidAmount>${amt(t.prepaidCents)}</ram:TotalPrepaidAmount>
        <ram:DuePayableAmount>${amt(t.dueCents)}</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>${refs}
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
`;
}

export const REMINDER_LABELS = ['Zahlungserinnerung', '1. Mahnung', '2. Mahnung'] as const;

/**
 * Text der nächsten Mahnstufe (level = bisher verschickte Stufen, 0 → freundliche Erinnerung). Sachlich, ohne
 * Drohungen; Verzugszinsen/Gebühren nennt die App nicht von sich aus (Sache des Betriebs).
 */
export function reminderText(level: number, o: { number: string; issuedAt?: string; dueAt?: string; amountCents: number; customer?: string; firm?: string; iban?: string }): { subject: string; body: string } {
  const lv = Math.max(0, Math.min(2, level));
  const de = (iso?: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
  const hello = o.customer?.trim() ? `Guten Tag ${o.customer.trim()},` : 'Guten Tag,';
  const ref = `unsere Rechnung ${o.number}${o.issuedAt ? ` vom ${de(o.issuedAt)}` : ''} über ${euro(o.amountCents)}`;
  const pay = o.iban ? `\nIBAN: ${o.iban}\nVerwendungszweck: ${o.number}` : `\nVerwendungszweck: ${o.number}`;
  const lines = [
    `${hello}\n\nsicher ist es im Alltag untergegangen: ${ref} war am ${de(o.dueAt)} fällig. Wir bitten um Überweisung in den nächsten Tagen.${pay}\n\nFalls Sie bereits bezahlt haben, betrachten Sie diese Nachricht bitte als gegenstandslos.`,
    `${hello}\n\nzu ${ref} (fällig am ${de(o.dueAt)}) konnten wir leider noch keinen Zahlungseingang feststellen. Bitte überweisen Sie den Betrag innerhalb von 7 Tagen.${pay}\n\nFalls sich Ihre Zahlung mit dieser Mahnung überschnitten hat, danke — dann ist alles erledigt.`,
    `${hello}\n\ntrotz unserer Erinnerungen ist ${ref} (fällig am ${de(o.dueAt)}) weiterhin offen. Wir bitten Sie dringend, den Betrag innerhalb von 7 Tagen zu überweisen, und melden uns andernfalls erneut. Bei Fragen zur Rechnung rufen Sie uns gerne an.${pay}`,
  ];
  return { subject: `${REMINDER_LABELS[lv]}: Rechnung ${o.number}`, body: `${lines[lv]}\n\nFreundliche Grüße${o.firm ? `\n${o.firm}` : ''}` };
}

/**
 * EPC-QR-Code („GiroCode“, EPC069-12 Version 002): Banking-Apps füllen Empfänger, IBAN, Betrag und
 * Verwendungszweck aus. Null, wenn keine gültige IBAN oder kein positiver Betrag.
 */
export function epcPayload(p: Pick<InvoiceProfile, 'legalName' | 'iban' | 'bic'>, amountCents: number, reference: string): string | null {
  const iban = (p.iban ?? '').replace(/\s+/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) || !(amountCents > 0) || amountCents > 99999999999) return null;
  const clean = (s: string, n: number) => s.replace(/[\r\n]+/g, ' ').trim().slice(0, n);
  return ['BCD', '002', '1', 'SCT', clean(p.bic ?? '', 11).toUpperCase(), clean(p.legalName || 'Empfänger', 70), iban, `EUR${(amountCents / 100).toFixed(2)}`, '', '', clean(reference, 140), ''].join('\n');
}

/** Nächste Nummer im Format PRÄFIX-JJJJ-0001 (lokal/Offline; mit Konto vergibt der Server lückenlos). */
export function formatNumber(prefix: string, year: number, seq: number): string {
  return `${(prefix || 'RE').replace(/[^A-Za-z0-9]/g, '').slice(0, 6) || 'RE'}-${year}-${String(seq).padStart(4, '0')}`;
}
