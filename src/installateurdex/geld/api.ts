// Datenzugriff „Geld“ (Rechnungen, Angebote, Firmendaten, Material & Preise) — gleiche Tabellen, RPCs und RLS wie
// die App (InstallateurDex supabase/rechnung.sql + material.sql; App-Gegenstück mobile/src/data/invoices.ts und
// mobile/src/data/articles.ts). Nummernvergabe, Ausstellen, Bezahlt/Storno und Mahnstufen laufen NUR über die
// Server-RPCs (invoice_issue / invoice_set_status / invoice_remind) — das Portal rechnet nie selbst Nummern aus.
// Beispieldaten: geld/demo.ts (nur über DemoArea geladen).

import type { SupabaseClient } from '@supabase/supabase-js';
import { dbFehlerArt } from '../../lib/orgApi';
import { geaendertSeit } from '../../lib/nurGeaendert';
import { fetchAllRows } from '../fetchAll';
import type { AccountingSettings } from './accountingExport';
import { articleNoOf, matchArticle, saleCents, type Article, type PricingRule } from './articles';
import { isMissingTable, markFromRow, mergeMarks, rowFromMark, type FollowUpMark, type FollowUpMarks, type FollowUpRow, type OnlineQuote } from './nachfassLogik';
import { quoteLinkUrl } from './angebotLink';
import { localDay } from './util';
import { getApp } from '../../apps/registry';
import { proFehlerText } from '../modusRegel';
import { defaultVatRate, LANDS, satzGueltig, steuersaetze, totals, type InvoiceDeduction, type InvoiceDraft, type InvoiceKind, type InvoiceProfile, type InvoiceLine, type Land, type MaterialLine } from './invoice';

export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'canceled';

/** wie App data/invoices.ts StoredInvoice */
export interface StoredInvoice {
  id: string;
  kind: InvoiceKind;
  number?: string;
  status: InvoiceStatus;
  issuedAt?: string;
  dueAt?: string;
  paidAt?: string;
  canceledReason?: string;
  reminderLevel?: number;
  remindedAt?: string;
  siteId?: string;
  inspectionId?: string;
  cancelsId?: string;
  data: InvoiceDraft;
  /** Verschicktes: Positionen (ab 0), zu denen kein USt-Satz gespeichert ist. In `data` stehen sie mit 0 %, wie sie hinausgingen */
  ohneSatz?: number[];
  profile?: InvoiceProfile;
  netCents: number;
  vatCents: number;
  grossCents: number;
  createdAt: string;
}

/**
 * Offener Betrag einer Rechnung (für „offen“/„überfällig“) — wie App data/invoices.ts openCents: bei Schlussrechnung und
 * eingetragenen Zahlungen der Rest nach Abzug, sonst brutto. Nie negativ.
 */
export function openCents(x: StoredInvoice): number {
  return x.kind === 'invoice' ? Math.max(0, totals(x.data).dueCents) : x.grossCents;
}

/** Firmendaten + mitlernende Materialpreise + Präfixe + Preisregel (org.invoice_profile) — wie App StoredProfile */
export type StoredProfile = InvoiceProfile & {
  prefix?: string;
  quotePrefix?: string;
  materialPrices?: Record<string, number>;
  articlePricing?: PricingRule;
  /** Konten für den DATEV-/BMD-Export (optional — ohne das Feld gelten die Standardwerte aus accountingExport.ts) */
  accounting?: AccountingSettings;
};

/** Geänderte Felder fürs Speichern, oder eine Funktion, die sie aus dem frisch gelesenen Stand rechnet */
export type ProfilAenderung = Partial<StoredProfile> | ((frisch: StoredProfile) => Partial<StoredProfile>);

export type ArtikelEingabe = Pick<Article, 'no' | 'name' | 'unit' | 'priceCents'>;
export type StoredArticle = Article & { id: string; usedAt?: string; updatedAt?: string };
export interface Catalog {
  supplier: string;
  count: number;
  updated?: string;
}

export interface DraftInput {
  id?: string;
  orgId: string;
  kind: InvoiceKind;
  siteId?: string;
  inspectionId?: string;
  data: InvoiceDraft;
}

/** Was eine Rechnung aus einem Einsatz braucht (keine Fotos/Unterschriften). */
export interface InspectionForInvoice {
  id: string;
  siteId: string;
  startedAt: string;
  workMinutes?: number;
  materials?: MaterialLine[];
  workDone?: string;
  canceled: boolean;
}

/**
 * Der Beleg ist schon ausgestellt, der Entwurf auf der Seite ist also veraltet: Beim Ausstellen ging nur die Antwort verloren,
 * oder ein anderes Gerät war schneller. `beleg` ist der Stand vom Server.
 */
export class SchonAusgestellt extends Error {
  beleg: StoredInvoice;
  constructor(beleg: StoredInvoice) {
    super(`${beleg.kind === 'quote' ? 'Angebot' : 'Rechnung'} ${beleg.number ?? ''} ist schon ausgestellt.`);
    this.beleg = beleg;
  }
}

/** Die Verbindung brach mitten im Auftrag ab, und auch das Nachsehen ging nicht: Der Server kann ihn ausgeführt haben. */
export class AusgangOffen extends Error {}

export interface GeldData {
  /** Einsatz für „Rechnung aus Einsatz“ (wie App InvoiceScreen mit inspectionId). */
  inspection(id: string): Promise<InspectionForInvoice | null>;
  /** Neueste 500 Belege (wie die App) bzw. alle mit Belegdatum im Zeitraum [from, to). */
  invoices(range?: { from: string; to: string }): Promise<StoredInvoice[]>;
  /**
   * Für die Kacheln „offen / überfällig / bezahlt im Monat“: ALLE offenen Rechnungen und alle seit `paidSince` (ISO)
   * bezahlten — vollständig, seitenweise (nicht nur aus den neuesten 500 Belegen der Liste).
   */
  tileInvoices(paidSince: string): Promise<StoredInvoice[]>;
  invoice(id: string): Promise<StoredInvoice | null>;
  /** Angebot, aus dem dieser Entwurf entstand (data.fromQuote, neue Version aus der App: data.replacesQuote), gesucht nach der Nummer */
  angebotZu(orgId: string, d: InvoiceDraft): Promise<StoredInvoice | null>;
  /** Stornorechnung zu einer stornierten Rechnung (cancels_id) — gezielt, nicht nur unter den neuesten 500 Belegen. */
  creditFor(id: string): Promise<StoredInvoice | null>;
  /** Entwurf anlegen/ändern (nur Status „draft“, RLS invoice_insert/update). Liefert die ID. */
  saveDraft(input: DraftInput): Promise<string>;
  deleteDraft(id: string): Promise<void>;
  /** RPC invoice_issue: Nummer + Summen + Firmendaten einfrieren. Liefert die Nummer, auch wenn nur die Antwort verloren ging. */
  issue(id: string, profile: StoredProfile): Promise<string>;
  /**
   * RPC invoice_set_status. `paidAt` (JJJJ-MM-TT, nur bei „paid“): Tag des Zahlungseingangs — braucht
   * NACHTRAG-ZAHLUNGSDATUM-2026-11-07.sql. Kennt der Server das noch nicht, wird ohne Datum gebucht (= heute) und
   * `paidDateIgnored` gesetzt. `schon`: Der Beleg war vorher schon in diesem Stand, geändert wurde nichts.
   */
  setStatus(
    id: string,
    status: 'paid' | 'issued' | 'canceled',
    reason?: string,
    paidAt?: string,
  ): Promise<{ creditId?: string; creditNumber?: string; paidDateIgnored?: boolean; schon?: boolean; paidAt?: string }>;
  /**
   * Mahnstufe um eins erhöhen. `stufe` = die Stufe, die auf der Seite steht: Ist am Server schon eine höhere vermerkt, wird
   * nicht noch einmal gezählt (`schon`).
   */
  remind(id: string, stufe: number): Promise<{ level: number; schon?: boolean }>;
  profile(orgId: string, land: Land, fallbackName: string): Promise<StoredProfile>;
  /**
   * Liest das aktuelle Profil frisch und schreibt nur die übergebenen Felder darüber (kein Überschreiben fremder Änderungen).
   * `patch` als Funktion bekommt diesen frischen Stand. Nichts zu ändern → nichts gesendet. Darf nur der Inhaber.
   */
  saveProfile(orgId: string, land: Land, fallbackName: string, patch: ProfilAenderung): Promise<StoredProfile>;

  /** Server-Suche (RPC article_search). onlySupplier: "" = nur eigene Artikel. */
  searchArticles(q: string, limit: number, onlySupplier?: string): Promise<StoredArticle[]>;
  catalogs(): Promise<Catalog[]>;
  saveArticle(orgId: string, a: Article & { id?: string }): Promise<StoredArticle>;
  /** Eigenen Artikel ändern: nur, was sich gegenüber `staende` (lib/useStaende.ts) geändert hat */
  updateArticle(id: string, a: ArtikelEingabe, staende: readonly ArtikelEingabe[]): Promise<void>;
  deleteArticle(id: string): Promise<void>;
  deleteCatalog(orgId: string, supplier: string): Promise<void>;
  /** Import-Baustein: Artikel ohne Nummer dieses Großhändlers vorher entfernen (wie App importArticles). */
  deleteSupplierWithoutNo(orgId: string, supplier: string): Promise<void>;
  /** Import-Baustein: ein Block (≤ 1.000) speichern — upsert über (org, supplier, no) oder insert. */
  writeArticleChunk(orgId: string, rows: Article[], upsert: boolean): Promise<void>;
  /** Artikel in eine Rechnung übernommen → „zuletzt verwendet“ (nur Inhaber darf, sonst still). */
  markUsed(id: string): Promise<void>;

  /**
   * Angebote nachfassen: Merker je Angebot aus quote_follow_up (NACHTRAG-ANGEBOTE-2026-11-07.sql), gemeinsam mit App und
   * Team. null = Tabelle fehlt (42P01/PGRST205) → das Portal zeigt nur an, ohne Merker.
   */
  followUpMarks(): Promise<FollowUpMarks | null>;
  /**
   * Merker eines Angebots speichern: Serverzeile frisch lesen, mit mergeMarks zusammenführen, dann Upsert — wie App
   * data/quoteFollowUp.ts (sonst überschriebe ein älterer Stand z. B. „angenommen“ eines Kollegen). Liefert den
   * gespeicherten (zusammengeführten) Stand.
   */
  setFollowUpMark(orgId: string, quoteId: string, mark: FollowUpMark): Promise<FollowUpMark>;

  /**
   * Angebot online annehmen (quote_link, NACHTRAG-ANGEBOT-ONLINE-2026-11-08.sql): Stand aller Kundenlinks.
   * null = SQL noch nicht eingespielt → das Portal zeigt nichts davon.
   */
  quoteLinks(): Promise<Record<string, OnlineQuote> | null>;
  /** Kundenlink anlegen bzw. den bestehenden holen (renew = neuer Schlüssel, alter ungültig). Liefert die Adresse. */
  quoteLinkCreate(invoiceId: string, renew?: boolean): Promise<string>;
  /** Unterschrift (PNG-Daten-URL) eines online angenommenen Angebots */
  quoteSignature(invoiceId: string): Promise<string | null>;
}

/** quote_link oder die Funktionen fehlen (SQL noch nicht eingespielt) — nicht bei PGRST002/Netz/401 */
export function isMissingQuoteLink(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  if (['42P01', 'PGRST205', 'PGRST202', '42883'].includes(String(e.code ?? ''))) return true;
  if (e.code) return false;
  return /could not find the (table|function)|quote_link.* does not exist/i.test(e.message ?? '');
}

type QuoteLinkRow = { invoice_id: string; viewed_at: string | null; views: number | null; decided_at: string | null; decision: 'accepted' | 'declined' | null; signer_name: string | null; decline_reason: string | null; early_start: boolean | null };
function onlineFromRow(r: QuoteLinkRow, day: (d: Date) => string): OnlineQuote {
  return { viewedAt: r.viewed_at ?? undefined, views: r.views ?? 0, decision: r.decision ?? undefined, decidedAt: r.decided_at ?? undefined, decidedDay: r.decided_at ? day(new Date(r.decided_at)) : undefined, name: r.signer_name ?? undefined, reason: r.decline_reason ?? undefined, earlyStart: r.early_start };
}

// ---------------------------------------------------------------------------------------------------------------
// Gemeinsame Helfer (auch von demo.ts genutzt)
// ---------------------------------------------------------------------------------------------------------------

/** wie App emptyProfile */
export function emptyProfile(land: Land, name = ''): StoredProfile {
  return { legalName: name, street: '', zip: '', city: '', land, vatRate: defaultVatRate(land), paymentDays: 14, laborStepMinutes: 15, prefix: 'RE', quotePrefix: 'AN', materialPrices: {} };
}

/**
 * Gespeicherte Firmendaten über den Vorgaben, Leeres (null) verdeckt keine Vorgabe (wie App vollesProfil).
 * Das Land kommt immer vom Betrieb: Beim Speichern landete es mit im Profil, und nach einem Landwechsel in der App blieben Rechnungen
 * sonst beim alten Land. Dazu gehört der Steuersatz: Passt er nicht zum Land, gilt der Normalsatz. Schweiz: jeder eingetragene Satz.
 */
export function vollesProfil(land: Land, name: string, p?: Partial<StoredProfile> | null): StoredProfile {
  const eigene = Object.fromEntries(Object.entries(p ?? {}).filter(([, v]) => v != null)) as Partial<StoredProfile>;
  const voll: StoredProfile = { ...emptyProfile(land, name), ...eigene, land };
  const passt = land === 'CH' ? satzGueltig(voll.vatRate) : steuersaetze(land).includes(voll.vatRate);
  return passt ? voll : { ...voll, vatRate: defaultVatRate(land) };
}

/**
 * Schnappschuss fürs Ausstellen: ohne Preisliste/Preisregel/Buchhaltungskonten (wie App issueInvoice). Seit 22.11.2026
 * auch ohne die AngebotDex-Felder, die die App ins Firmenprofil schreibt und nie auf einen Beleg gehören: Gewerk,
 * Standardtexte, KI-Regeln, KI-Gewohnheiten (sonst wüchse der Schnappschuss — invoice_issue lehnt ihn über 20.000 Byte ab).
 */
const NOT_ON_DOC = ['trade', 'quoteIntro', 'quoteOutro', 'aiRules', 'aiHabits'] as const;
export function profileSnapshot(p: StoredProfile): StoredProfile {
  const { materialPrices: _m, articlePricing: _p, accounting: _a, ...snapshot } = p;
  void _m;
  void _p;
  void _a;
  const out = { ...snapshot } as StoredProfile & Record<string, unknown>;
  for (const k of NOT_ON_DOC) delete out[k];
  return out;
}

/** wie App learnPrices: Materialpreise aus einem Beleg für das nächste Mal merken (null = nichts Neues). */
export function learnPrices(p: StoredProfile, lines: InvoiceLine[]): Record<string, number> | null {
  const prices = { ...(p.materialPrices ?? {}) };
  let changed = false;
  for (const l of lines) {
    if (l.kind !== 'material' || l.unitPriceCents <= 0) continue;
    const k = l.text.trim().toLowerCase().replace(/\s+/g, ' ');
    if (prices[k] !== l.unitPriceCents) {
      prices[k] = l.unitPriceCents;
      changed = true;
    }
  }
  const keys = Object.keys(prices);
  if (keys.length > 2000) for (const k of keys.slice(0, keys.length - 2000)) delete prices[k];
  return changed ? prices : null;
}

/** Fehlermeldungen der RPCs wie in der App (data/invoices.ts). „pro“ bei einem Angebot = Gratis-Angebote des Monats verbraucht. */
export const ISSUE_ERROR = (code?: string, kind: InvoiceKind = 'invoice') =>
  code === 'unknown'
    ? 'Ausstellen darf nur der Inhaber.'
    : code === 'pro'
      ? proFehlerText(kind, getApp('installateurdex')?.name ?? 'AngebotDex')
      : 'Das Ausstellen ging gerade nicht.';
export const STATUS_ERROR = (code?: string) =>
  code === 'reason'
    ? 'Bitte einen Storno-Grund angeben.'
    : code === 'unknown'
      ? 'Das darf nur der Inhaber.'
      : code === 'paid_future'
        ? 'Das Zahlungsdatum liegt in der Zukunft.'
        : code === 'paid_before_issue'
          ? 'Das Zahlungsdatum liegt vor dem Rechnungsdatum.'
          : 'Dieser Statuswechsel ist nicht möglich.';

/**
 * Server ohne NACHTRAG-ZAHLUNGSDATUM: PostgREST findet die Funktion mit p_paid_at nicht (PGRST202), sie ist mehrdeutig
 * (PGRST203) oder Postgres meldet „function … does not exist“ (42883). Dann ohne Datum wiederholen.
 */
export function isMissingPaidAtParam(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false;
  if (e.code === 'PGRST202' || e.code === 'PGRST203' || e.code === '42883') return true;
  if (e.code) return false; // z. B. PGRST002 (Schema-Cache lädt, 503) ist vorübergehend — kein Rückfall (wie App)
  return /could not find the function|function .*does not exist|best candidate function/i.test(e.message ?? '');
}
export const REMIND_ERROR = (code?: string) =>
  code === 'max' ? 'Die 2. Mahnung ist schon verschickt.' : code === 'not_due' ? 'Die Rechnung ist noch nicht fällig.' : 'Das ging gerade nicht.';

/** wie App data/articles.ts toRow */
export const articleRow = (a: Article, orgId: string) => ({
  org_id: orgId,
  supplier: (a.supplier ?? '').trim(),
  no: a.no?.trim() || null,
  name: a.name.trim().slice(0, 200),
  unit: (a.unit || 'Stk').slice(0, 12),
  price_cents: Math.max(0, Math.round(a.priceCents)),
  price_kind: a.priceKind,
  grp: a.group?.slice(0, 40) || null,
  discount_group: a.discountGroup?.slice(0, 20) || null,
  ean: a.ean && /^\d{8,14}$/.test(a.ean) ? a.ean : null,
});

/**
 * wie App importArticles (Vorbereitung): doppelte Nummern in der Datei → die letzte gilt; Artikel ohne Nummer werden
 * je Großhändler ersetzt (nichts zuzuordnen). Reihenfolge der Datei bleibt erhalten.
 */
export function planArticleImport(list: Article[]): { withNo: Article[]; withoutNo: Article[]; suppliersWithoutNo: string[] } {
  const seen = new Set<string>();
  const withNo: Article[] = [];
  const withoutNo: Article[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if (!a.no) {
      withoutNo.push(a);
      continue;
    }
    const k = `${a.supplier ?? ''}\u0001${a.no}`;
    if (seen.has(k)) continue;
    seen.add(k);
    withNo.push(a);
  }
  withNo.reverse();
  withoutNo.reverse();
  const suppliersWithoutNo = [...new Set(withoutNo.map((a) => (a.supplier ?? '').trim()))].filter(Boolean);
  return { withNo, withoutNo, suppliersWithoutNo };
}

/**
 * wie App data/articles.ts catalogPrices: Material-Positionen ohne Preis (aus dem Einsatz) mit dem Katalogpreis
 * ergänzen — gleiche Artikelnummer oder gleicher Name. Ohne Treffer/bei Fehlern bleibt die Position offen.
 */
export async function catalogPrices(geld: GeldData, lines: InvoiceLine[], rule: PricingRule): Promise<Map<number, number>> {
  const out = new Map<number, number>();
  const todo = lines.map((l, i) => ({ l, i })).filter(({ l }) => l.kind === 'material' && l.unitPriceCents <= 0 && l.text.trim()).slice(0, 30);
  for (const { l, i } of todo) {
    try {
      const q = articleNoOf(l.text) ?? l.text.replace(/\(Art\.-Nr\.[^)]*\)\s*$/, '').trim();
      const items = await geld.searchArticles(q, 5);
      const hit = matchArticle(l.text, items);
      if (hit) out.set(i, saleCents(hit, rule));
    } catch {
      // Preis bleibt offen, der Pflichtangaben-Check zeigt es an
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------------------------------------------

// Liste ohne Firmen-Schnappschuss (profile) — der kommt nur in der Detailansicht.
const LIST_COLS =
  'id,kind,number,status,issued_at,due_at,paid_at,canceled_reason,reminder_level,reminded_at,site_id,inspection_id,cancels_id,data,net_cents,vat_cents,gross_cents,created_at';

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? undefined : String(v));

// invoice.data ist jsonb und kann per API mit beliebigem Inhalt geschrieben werden (z. B. von einem Teammitglied):
// beim Laden auf echte Zahlen/Texte/Enums bringen, damit nichts Fremdes in Anzeige oder Druckfenster gelangt.
const num = (v: unknown, fallback = 0) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};
const txt = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'number' ? String(v) : '');
const opt = (v: unknown) => (typeof v === 'string' ? v : undefined);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const isoDay = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);
const LINE_KINDS = ['labor', 'travel', 'material', 'flat', 'other'] as const;

export function normalizeDraft(raw: unknown, entwurf = false): InvoiceDraft {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const r = (d.recipient && typeof d.recipient === 'object' ? d.recipient : {}) as Record<string, unknown>;
  const lines = Array.isArray(d.lines) ? d.lines : [];
  return {
    kind: oneOf(d.kind, ['invoice', 'quote', 'credit'] as const, 'invoice'),
    recipient: {
      name: txt(r.name),
      street: opt(r.street),
      zip: opt(r.zip),
      city: opt(r.city),
      land: LANDS.includes(r.land as Land) ? (r.land as Land) : undefined,
      uid: opt(r.uid),
      email: opt(r.email),
      private: r.private === true,
    },
    serviceDate: isoDay(d.serviceDate) ?? '',
    serviceDateTo: isoDay(d.serviceDateTo),
    lines: lines.map((x) => {
      const l = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      return {
        kind: oneOf(l.kind, LINE_KINDS, 'other'),
        text: txt(l.text),
        qty: num(l.qty, 1),
        unit: txt(l.unit),
        unitPriceCents: Math.round(num(l.unitPriceCents)),
        // Entwurf ohne Steuersatz: als fehlend weitergeben (entwurfErgaenzen setzt den des Betriebs), nicht still 0 % daraus machen (wie App)
        vatRate: num(l.vatRate, entwurf ? NaN : 0),
        // AngebotDex-Editor der App (Rabatt je Position / Rabatt-Zeile) — wie App data/invoices.ts normalizeDraft
        ...(l.listPriceCents != null && Number.isFinite(num(l.listPriceCents, NaN)) ? { listPriceCents: Math.round(num(l.listPriceCents)) } : {}),
        ...(l.discountPct != null && Number.isFinite(num(l.discountPct, NaN)) ? { discountPct: num(l.discountPct) } : {}),
        ...(l.totalDiscount === true ? { totalDiscount: true as const } : {}),
      };
    }),
    vatMode: oneOf(d.vatMode, ['normal', 'kleinunternehmer', 'reverseCharge'] as const, 'normal'),
    notes: opt(d.notes),
    // Felder aus der App behalten — sonst gingen sie beim Speichern im Portal still verloren (wie App normalizeDraft)
    intro: opt(d.intro),
    source: d.source === 'ki' || d.source === 'zeitbuch' ? d.source : undefined,
    partial: d.partial === true,
    prepaidCents: d.prepaidCents == null ? undefined : Math.round(num(d.prepaidCents)),
    // Schlussrechnung: abgezogene Abschlagsrechnungen — nur Zahlen, Nummer als Text, Datum nur JJJJ-MM-TT
    final: d.final === true ? true : undefined,
    deductions: Array.isArray(d.deductions)
      ? d.deductions
          .slice(0, 50)
          .map((x): InvoiceDeduction => {
            const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
            const parts = Array.isArray(o.byRate) ? o.byRate.slice(0, 10) : [];
            return {
              id: opt(o.id),
              number: txt(o.number).slice(0, 60),
              issuedAt: isoDay(o.issuedAt) ?? '',
              byRate: parts.map((y) => {
                const p = (y && typeof y === 'object' ? y : {}) as Record<string, unknown>;
                return { rate: num(p.rate), netCents: Math.round(num(p.netCents)), vatCents: Math.round(num(p.vatCents)) };
              }),
            };
          })
          .filter((x) => x.number.trim() !== '')
      : undefined,
    cancels: opt(d.cancels),
    cancelReason: opt(d.cancelReason),
    // Rechnung aus einem Angebot: dessen Nummer (wie App data/invoices.ts normalizeDraft)
    fromQuote: typeof d.fromQuote === 'string' && d.fromQuote.trim() ? d.fromQuote.trim().slice(0, 60) : undefined,
    // AngebotDex (App, seit 10.11.2026): Betreff, Gültig bis, Rabatt aufs Ganze, Versions-Hinweis — beim Speichern im
    // Portal behalten (Prüfung 12.11.: gingen sonst still verloren)
    ...(typeof d.subject === 'string' && d.subject.trim() ? { subject: d.subject.slice(0, 200) } : {}),
    ...(isoDay(d.validUntil) ? { validUntil: isoDay(d.validUntil) } : {}),
    ...(totalDiscountOf(d.totalDiscount) ? { totalDiscount: totalDiscountOf(d.totalDiscount) } : {}),
    ...(typeof d.replacesQuote === 'string' && d.replacesQuote.trim() ? { replacesQuote: d.replacesQuote.trim().slice(0, 60) } : {}),
  };
}

/** Rabatt aufs Ganze: Prozent (0–100) ODER Betrag in Cent (> 0), sonst nichts (wie App data/invoices.ts) */
function totalDiscountOf(v: unknown): { pct?: number; amountCents?: number } | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const pct = num(o.pct, NaN);
  const amount = num(o.amountCents, NaN);
  if (Number.isFinite(pct) && pct > 0 && pct <= 100) return { pct };
  if (Number.isFinite(amount) && amount > 0) return { amountCents: Math.round(amount) };
  return undefined;
}

function fromRow(r: Row): StoredInvoice {
  const roh = r.status === 'draft' ? null : normalizeDraft(r.data, true);
  const ohneSatz = roh?.vatMode === 'normal' ? roh.lines.flatMap((l, i) => (satzGueltig(l.vatRate) ? [] : [i])) : [];
  return {
    id: String(r.id),
    kind: r.kind as InvoiceKind,
    number: str(r.number),
    status: r.status as InvoiceStatus,
    issuedAt: str(r.issued_at),
    dueAt: str(r.due_at),
    paidAt: str(r.paid_at),
    canceledReason: str(r.canceled_reason),
    reminderLevel: Number(r.reminder_level ?? 0),
    remindedAt: str(r.reminded_at),
    siteId: str(r.site_id),
    inspectionId: str(r.inspection_id),
    cancelsId: str(r.cancels_id),
    data: normalizeDraft(r.data, r.status === 'draft'),
    ...(ohneSatz.length ? { ohneSatz } : {}),
    profile: (r.profile as InvoiceProfile | null) ?? undefined,
    netCents: Number(r.net_cents ?? 0),
    vatCents: Number(r.vat_cents ?? 0),
    grossCents: Number(r.gross_cents ?? 0),
    createdAt: String(r.created_at),
  };
}

const articleFromRow = (r: Row): StoredArticle => ({
  id: String(r.id),
  supplier: (r.supplier as string) ?? '',
  no: str(r.no),
  name: String(r.name),
  unit: String(r.unit),
  priceCents: Number(r.price_cents ?? 0),
  priceKind: r.price_kind as Article['priceKind'],
  group: str(r.grp),
  discountGroup: str(r.discount_group),
  ean: str(r.ean),
  usedAt: str(r.used_at),
  updatedAt: str(r.updated_at),
});

/** Kein Fehlercode vom Server = keine Antwort (Netz weg, Zwischenstation): Der Auftrag kann trotzdem angekommen sein. */
const ohneAntwort = (e: { message?: string; code?: string }) => !e.code || dbFehlerArt(e) === 'netz';

function dbError(prefix: string, e: { message?: string; code?: string } | null): never {
  const m = e?.message ?? 'unbekannter Fehler';
  if (/Failed to fetch|NetworkError|network/i.test(m)) throw new Error(`${prefix}: keine Verbindung zum Server. Bitte Internet prüfen und erneut versuchen.`);
  if (e?.code === '42501') throw new Error(`${prefix}: dafür fehlt dir die Berechtigung (nur der Inhaber).`);
  throw new Error(`${prefix}: ${m}`);
}

export function supabaseGeld(sb: SupabaseClient): GeldData {
  /** Kennt der Server p_paid_at (NACHTRAG-ZAHLUNGSDATUM)? null = noch nicht ausprobiert */
  let paidAtSupported: boolean | null = null;
  async function readProfile(orgId: string, land: Land, fallbackName: string): Promise<StoredProfile> {
    const { data, error } = await sb.from('org').select('invoice_profile, name, land').eq('id', orgId).maybeSingle();
    if (error) dbError('Rechnungsdaten konnten nicht geladen werden', error);
    const row = (data ?? {}) as { invoice_profile?: Partial<StoredProfile> | null; name?: string; land?: Land | null };
    // Land frisch aus derselben Zeile: Es kann in der App umgestellt worden sein, während das Portal offen ist
    return vollesProfil(LANDS.includes(row.land as Land) ? row.land! : land, row.name ?? fallbackName, row.invoice_profile);
  }

  async function getInvoice(id: string): Promise<StoredInvoice | null> {
    const { data, error } = await sb.from('invoice').select(`${LIST_COLS},profile`).eq('id', id).maybeSingle();
    if (error) dbError('Beleg konnte nicht geladen werden', error);
    return data ? fromRow(data as Row) : null;
  }

  /** Nach einer verlorenen Antwort: Was steht am Server? Geht auch das nicht, ist der Ausgang offen. */
  async function nachsehen(id: string, offen: string): Promise<StoredInvoice | null> {
    try {
      return await getInvoice(id);
    } catch {
      throw new AusgangOffen(offen);
    }
  }

  async function creditFor(id: string): Promise<StoredInvoice | null> {
    const { data, error } = await sb.from('invoice').select(LIST_COLS).eq('kind', 'credit').eq('cancels_id', id).limit(1).maybeSingle();
    if (error) dbError('Stornobeleg konnte nicht geladen werden', error);
    return data ? fromRow(data as Row) : null;
  }

  /** Der Beleg steht schon im gewünschten Stand: gleiche Rückgabe wie nach der Änderung selbst */
  async function schonSoweit(da: StoredInvoice) {
    const credit = da.status === 'canceled' && da.kind === 'invoice' ? await creditFor(da.id).catch(() => null) : null;
    return { creditId: credit?.id, creditNumber: credit?.number, paidAt: da.paidAt };
  }

  return {
    async inspection(id) {
      const { data, error } = await sb.from('inspection').select('id, site_id, started_at, work_minutes, materials, work_done, canceled').eq('id', id).maybeSingle();
      if (error) dbError('Einsatz konnte nicht geladen werden', error);
      if (!data) return null;
      const r = data as Row;
      return {
        id: String(r.id),
        siteId: String(r.site_id),
        startedAt: String(r.started_at),
        workMinutes: r.work_minutes == null ? undefined : Number(r.work_minutes),
        materials: Array.isArray(r.materials) ? (r.materials as MaterialLine[]) : undefined,
        workDone: str(r.work_done),
        canceled: !!r.canceled,
      };
    },
    async invoices(range) {
      if (!range) {
        const { data, error } = await sb.from('invoice').select(LIST_COLS).order('created_at', { ascending: false }).limit(500);
        if (error) dbError('Belege konnten nicht geladen werden', error);
        return ((data ?? []) as Row[]).map(fromRow);
      }
      // Zeitraum: alle Belege mit Belegdatum im Zeitraum, seitenweise bis zu einer leeren Seite (kein 500er-Deckel,
      // auch richtig bei max_rows < 1.000 — Export für den Steuerberater muss vollständig sein)
      const { data, error } = await fetchAllRows<Row>((a, b) =>
        sb.from('invoice').select(LIST_COLS).gte('issued_at', range.from).lt('issued_at', range.to).order('issued_at', { ascending: false }).order('id').range(a, b),
      );
      if (error) dbError('Belege konnten nicht geladen werden', error);
      return data.map(fromRow);
    },
    async tileInvoices(paidSince) {
      // fetchAllRows lädt bis zu einer LEEREN Seite — auch richtig, wenn max_rows im Projekt kleiner als 1.000 ist
      const all = async (label: string, page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>) => {
        const { data, error } = await fetchAllRows<Row>(page);
        if (error) dbError(label, error);
        return data.map(fromRow);
      };
      const [open, paid] = await Promise.all([
        all('Offene Rechnungen konnten nicht geladen werden', (a, b) =>
          sb.from('invoice').select(LIST_COLS).eq('kind', 'invoice').eq('status', 'issued').order('due_at').order('id').range(a, b),
        ),
        all('Bezahlte Rechnungen konnten nicht geladen werden', (a, b) =>
          sb.from('invoice').select(LIST_COLS).eq('kind', 'invoice').eq('status', 'paid').gte('paid_at', paidSince).order('paid_at', { ascending: false }).order('id').range(a, b),
        ),
      ]);
      return [...open, ...paid];
    },
    invoice: getInvoice,
    async angebotZu(orgId, d) {
      const nummer = d.kind === 'quote' ? d.replacesQuote : d.fromQuote;
      if (!nummer) return null;
      const { data, error } = await sb.from('invoice').select(LIST_COLS).eq('org_id', orgId).eq('kind', 'quote').eq('number', nummer).limit(1).maybeSingle();
      if (error) dbError('Angebot konnte nicht geladen werden', error);
      return data ? fromRow(data as Row) : null;
    },
    creditFor,
    async saveDraft(inv) {
      const id = inv.id ?? crypto.randomUUID();
      const t = totals(inv.data);
      const row = {
        id,
        org_id: inv.orgId,
        kind: inv.kind,
        site_id: inv.siteId ?? null,
        inspection_id: inv.inspectionId ?? null,
        data: inv.data,
        net_cents: t.netCents,
        vat_cents: t.vatCents,
        gross_cents: t.grossCents,
      };
      let { error } = await sb.from('invoice').upsert(row);
      // wie App: verknüpfter Einsatz (noch) nicht vorhanden → Entwurf ohne Verknüpfung speichern
      if (error && error.code === '23503') ({ error } = await sb.from('invoice').upsert({ ...row, inspection_id: null }));
      if (error?.code === '42501') {
        // Ausgestellte Belege weist der Server so ab wie fehlende Rechte (RLS invoice_update: nur Entwürfe)
        const da = await getInvoice(id).catch(() => null);
        if (da && da.status !== 'draft') throw new SchonAusgestellt(da);
      }
      if (error) dbError('Entwurf konnte nicht gespeichert werden', error);
      return id;
    },
    async deleteDraft(id) {
      const { error } = await sb.from('invoice').delete().eq('id', id).eq('status', 'draft');
      if (error) dbError('Entwurf konnte nicht gelöscht werden', error);
    },
    async issue(id, profile) {
      const inv = await getInvoice(id);
      if (!inv) throw new Error('Beleg nicht gefunden.');
      // Letzte Sperre: Der Editor hat ergänzt gespeichert. Fehlt der Satz hier, hat ein anderes Gerät dazwischen gespeichert
      if (inv.data.vatMode === 'normal' && inv.data.lines.some((l) => !satzGueltig(l.vatRate))) throw new Error('Bei mindestens einer Position fehlt der USt-Satz. Bitte lade den Beleg neu und prüfe die Summe.');
      const t = totals(inv.data);
      const send = async () => {
        const { data, error } = await sb.rpc('invoice_issue', { p_id: id, p_net: t.netCents, p_vat: t.vatCents, p_gross: t.grossCents, p_profile: profileSnapshot(profile) });
        if (error && ohneAntwort(error)) {
          const da = await nachsehen(id, 'Die Verbindung ist beim Ausstellen abgebrochen. Ob die Nummer schon vergeben ist, lässt sich gerade nicht nachsehen. Bitte Internet prüfen und noch einmal ausstellen. Eine zweite Nummer wird dabei nicht vergeben.');
          if (da?.number) return { number: da.number };
        }
        if (error) dbError('Ausstellen nicht möglich', error);
        return (data ?? {}) as { number?: string; error?: string; detail?: string };
      };
      let r = await send();
      // wie App: Server sagt „kein Pro“ (z. B. gerade gekauft, noch nicht abgeglichen) → Tarif einmal abgleichen, erneut senden
      if (r.error === 'pro') {
        const { error: syncErr } = await sb.rpc('sync_seat_limit');
        if (!syncErr) r = await send();
      }
      // Schlussrechnung: Server prüft die Abzüge (NACHTRAG-SCHLUSSRECHNUNG-2026-11-08) — wie App data/invoices.ts
      if (r.error === 'deductions') throw new Error(`Schlussrechnung nicht ausgestellt: ${String(r.detail ?? 'ein Abzug passt nicht zu den Abschlagsrechnungen')}. Bitte die Abzüge prüfen.`);
      if (!r.number) throw new Error(ISSUE_ERROR(r.error, inv.kind));
      return r.number;
    },
    async setStatus(id, status, reason, paidAt) {
      const base = { p_id: id, p_status: status, p_reason: reason ?? null };
      const wantDate = status === 'paid' && !!paidAt && /^\d{4}-\d{2}-\d{2}$/.test(paidAt);
      let dateIgnored = wantDate && paidAtSupported === false; // einmal festgestellt → nicht bei jeder Zeile neu probieren
      let res = await sb.rpc('invoice_set_status', wantDate && !dateIgnored ? { ...base, p_paid_at: paidAt } : base);
      if (wantDate && !dateIgnored && isMissingPaidAtParam(res.error)) {
        paidAtSupported = false;
        dateIgnored = true;
        res = await sb.rpc('invoice_set_status', base);
      } else if (wantDate && !dateIgnored && !res.error) paidAtSupported = true;
      if (res.error && ohneAntwort(res.error)) {
        const da = await nachsehen(id, 'Die Verbindung ist abgebrochen. Ob die Änderung noch angekommen ist, lässt sich gerade nicht nachsehen. Bitte Internet prüfen und noch einmal versuchen. Doppelt gebucht wird dabei nichts.');
        if (da?.status === status) return { ...(await schonSoweit(da)), paidDateIgnored: dateIgnored || undefined };
      }
      if (res.error) dbError('Status konnte nicht geändert werden', res.error);
      const r = (res.data ?? {}) as { ok?: boolean; error?: string; from?: string; credit_id?: string; credit_number?: string };
      // Von „storniert“ nach „storniert“: Der erste Versuch kam an, nur die Antwort nicht (oder ein anderes Gerät war schneller)
      if (r.error === 'transition' && r.from === status) {
        const da = await getInvoice(id);
        if (da?.status === status) return { ...(await schonSoweit(da)), schon: true };
      }
      if (!r.ok) throw new Error(STATUS_ERROR(r.error));
      return { creditId: r.credit_id, creditNumber: r.credit_number, paidDateIgnored: dateIgnored || undefined };
    },
    async remind(id, stufe) {
      // Der Server erhöht bei jedem Aufruf. Darum erst nachsehen, ob ein früherer Versuch schon gezählt hat
      const vorher = await getInvoice(id).catch((e) => {
        throw new Error(`Mahnstufe nicht vermerkt. ${e instanceof Error ? e.message : String(e)}`);
      });
      if (vorher && (vorher.reminderLevel ?? 0) > stufe) return { level: vorher.reminderLevel ?? 0, schon: true };
      const { data, error } = await sb.rpc('invoice_remind', { p_id: id });
      if (error && ohneAntwort(error)) {
        const da = await nachsehen(id, 'Die Verbindung ist abgebrochen. Ob die Mahnstufe noch vermerkt wurde, lässt sich gerade nicht nachsehen. Beim nächsten Versuch wird zuerst nachgesehen, doppelt gezählt wird nichts.');
        if (da && (da.reminderLevel ?? 0) > stufe) return { level: da.reminderLevel ?? 0 };
      }
      if (error) dbError('Mahnstufe konnte nicht vermerkt werden', error);
      const r = (data ?? {}) as { ok?: boolean; error?: string; level?: number };
      if (!r.ok) throw new Error(REMIND_ERROR(r.error));
      return { level: Number(r.level ?? 0) };
    },
    profile: readProfile,
    async saveProfile(orgId, land, fallbackName, patch) {
      const cur = await readProfile(orgId, land, fallbackName);
      const neu = typeof patch === 'function' ? patch(cur) : patch;
      if (!Object.keys(neu).length) return cur;
      // Steuersatz noch einmal gegen das Land prüfen: Es kann inzwischen in der App umgestellt worden sein
      const next = vollesProfil(cur.land, cur.legalName, { ...cur, ...neu });
      const { data, error } = await sb.from('org').update({ invoice_profile: next }).eq('id', orgId).select('id');
      if (error) dbError('Rechnungsdaten konnten nicht gespeichert werden', error);
      // Fehlt das Recht, ändert der Server still nichts
      if (!data?.length) dbError('Rechnungsdaten konnten nicht gespeichert werden', { code: '42501' });
      return next;
    },

    async searchArticles(q, limit, onlySupplier) {
      const { data, error } = await sb.rpc('article_search', { q, lim: limit, only_supplier: onlySupplier ?? null });
      if (error) dbError('Artikelsuche fehlgeschlagen', error);
      return ((data ?? []) as Row[]).map(articleFromRow);
    },
    async catalogs() {
      const { data, error } = await sb.rpc('article_catalogs');
      if (error) dbError('Kataloge konnten nicht geladen werden', error);
      return ((data ?? []) as Row[]).map((r) => ({ supplier: (r.supplier as string) ?? '', count: Number(r.n ?? 0), updated: str(r.updated) }));
    },
    async saveArticle(orgId, a) {
      const id = a.id ?? crypto.randomUUID();
      const { data, error } = await sb.from('article').upsert({ id, ...articleRow(a, orgId) }).select().single();
      if (error) {
        if (error.code === '23505') throw new Error('Diese Artikelnummer gibt es schon.');
        if (error.code === '42501') throw new Error('Artikel pflegt nur der Inhaber.');
        dbError('Artikel konnte nicht gespeichert werden', error);
      }
      return articleFromRow(data as Row);
    },
    async updateArticle(id, a, staende) {
      const spalten = (x: ArtikelEingabe) => ({ no: x.no?.trim() || null, name: x.name.trim().slice(0, 200), unit: (x.unit || 'Stk').slice(0, 12), price_cents: Math.max(0, Math.round(x.priceCents)) });
      const neu = geaendertSeit(staende.map(spalten), spalten(a));
      if (!Object.keys(neu).length) return;
      const { data, error } = await sb.from('article').update(neu).eq('id', id).select('id');
      if (error?.code === '23505') throw new Error('Diese Artikelnummer gibt es schon.');
      if (error?.code === '42501' || (!error && !data?.length)) throw new Error('Artikel pflegt nur der Inhaber, oder der Artikel ist inzwischen gelöscht. Bitte neu laden.');
      if (error) dbError('Artikel konnte nicht gespeichert werden', error);
    },
    async deleteArticle(id) {
      const { error } = await sb.from('article').delete().eq('id', id);
      if (error) dbError('Artikel konnte nicht gelöscht werden', error);
    },
    async deleteCatalog(orgId, supplier) {
      const { error } = await sb.from('article').delete().eq('org_id', orgId).eq('supplier', supplier);
      if (error) dbError('Katalog konnte nicht entfernt werden', error);
    },
    async deleteSupplierWithoutNo(orgId, supplier) {
      const { error } = await sb.from('article').delete().eq('org_id', orgId).eq('supplier', supplier).is('no', null);
      if (error) dbError('Alte Artikel ohne Nummer konnten nicht ersetzt werden', error);
    },
    async writeArticleChunk(orgId, rows, upsert) {
      const chunk = rows.map((a) => articleRow(a, orgId));
      const { error } = upsert
        ? await sb.from('article').upsert(chunk, { onConflict: 'org_id,supplier,no' })
        : await sb.from('article').insert(chunk);
      if (error) {
        if (error.code === '54000') throw new Error(error.message);
        if (error.code === '42501') throw new Error('Importieren darf nur der Inhaber.');
        dbError('Import unterbrochen', error);
      }
    },
    async markUsed(id) {
      await sb.from('article').update({ used_at: new Date().toISOString() }).eq('id', id);
    },
    async followUpMarks() {
      // seitenweise (1.000er-Grenze); fehlt die Tabelle → null (still, nur ansehen) — wie App data/quoteFollowUp.ts
      const { data, error } = await fetchAllRows<FollowUpRow>((a, b) =>
        sb.from('quote_follow_up').select('invoice_id, snooze_until, nudged_at, nudges, accepted_at').order('invoice_id').range(a, b),
      );
      if (error) {
        if (isMissingTable(error)) return null;
        dbError('Merker zum Nachfassen konnten nicht geladen werden', error);
      }
      const out: FollowUpMarks = {};
      for (const r of data) out[r.invoice_id] = markFromRow(r, (d) => localDay(d));
      return out;
    },
    async setFollowUpMark(orgId, quoteId, mark) {
      const cur = await sb.from('quote_follow_up').select('invoice_id, snooze_until, nudged_at, nudges, accepted_at').eq('invoice_id', quoteId).maybeSingle();
      if (cur.error && isMissingTable(cur.error)) throw new Error('Merker gehen erst, wenn das Nachfassen in der Datenbank eingerichtet ist (NACHTRAG-ANGEBOTE-2026-11-07.sql).');
      if (cur.error) dbError('Merker konnte nicht gelesen werden', cur.error);
      const merged = mergeMarks(cur.data ? markFromRow(cur.data as FollowUpRow, (d) => localDay(d)) : undefined, mark);
      const { error } = await sb.from('quote_follow_up').upsert(rowFromMark(quoteId, orgId, merged), { onConflict: 'invoice_id' });
      if (!error) return merged;
      if (isMissingTable(error)) throw new Error('Merker gehen erst, wenn das Nachfassen in der Datenbank eingerichtet ist (NACHTRAG-ANGEBOTE-2026-11-07.sql).');
      if (error.code === '22023') throw new Error('Merker gehen nur bei ausgestellten Angeboten.');
      dbError('Merker konnte nicht gespeichert werden', error);
    },
    async quoteLinks() {
      const { data, error } = await fetchAllRows<QuoteLinkRow>((a, b) =>
        sb.from('quote_link').select('invoice_id, viewed_at, views, decided_at, decision, signer_name, decline_reason, early_start').order('invoice_id').range(a, b),
      );
      if (error) {
        if (isMissingQuoteLink(error)) return null; // SQL noch nicht eingespielt → ohne Online-Stand
        // Eine Störung nicht als „gibt es nicht“ lesen: Sonst gilt ein online angenommenes Angebot weiter als offen
        dbError('Antworten der Kunden konnten nicht geladen werden', error);
      }
      const out: Record<string, OnlineQuote> = {};
      for (const r of data) out[r.invoice_id] = onlineFromRow(r, (d) => localDay(d));
      return out;
    },
    async quoteLinkCreate(invoiceId, renew = false) {
      const { data, error } = await sb.rpc('quote_link_create', { p_invoice: invoiceId, p_renew: renew });
      if (error) {
        if (isMissingQuoteLink(error)) throw new Error('„Online annehmen“ ist in der Datenbank noch nicht eingerichtet (NACHTRAG-ANGEBOT-ONLINE-2026-11-08.sql).');
        if (error.code === '22023' || error.code === '42501') throw new Error('Den Link gibt es nur für ausgestellte Angebote deines Betriebs.');
        dbError('Link konnte nicht erstellt werden', error);
      }
      const url = quoteLinkUrl(data as string);
      if (!url) throw new Error('Link konnte nicht erstellt werden.');
      return url;
    },
    async quoteSignature(invoiceId) {
      const { data, error } = await sb.from('quote_link').select('signature').eq('invoice_id', invoiceId).maybeSingle();
      if (error) dbError('Unterschrift konnte nicht geladen werden', error);
      const sig = (data as { signature?: string | null } | null)?.signature;
      return typeof sig === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) ? sig : null;
    },
  };
}
