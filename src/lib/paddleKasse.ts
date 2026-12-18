// Kauf im Browser direkt auf der Abo-Seite (WinterDex, Weg A seit 26.11.2026): RevenueCat Web SDK
// (`@revenuecat/purchases-js`) mit Paddle Billing. Das Paket legt die Paddle-Transaktion über RevenueCat an und öffnet die
// Paddle-Kasse als Fenster ÜBER unserer Seite (dashboard.dexware.app ist bei Paddle freigegeben) — die Domain pay.rev.cat
// der Kauf-Links braucht es dafür nicht. Gekauft wird unter der Dexware-ID (sha256 der E-Mail), derselben Kennung wie in
// App, Server und den bisherigen Kauf-Links → App und Server erkennen den Kauf ohne Änderung.
//
// SCHALTER: Ohne öffentlichen RevenueCat-Schlüssel des Paddle-Eintrags (Muster pdl_…) ist die Kasse AUS — die Abo-Seite
// zeigt dann genau das, was sie bisher zeigt (ausgegraute Kacheln „In Kürze“). Schlüssel: registry.ts (paddleKasse) oder
// beim Bauen VITE_RC_PADDLE_KEY / VITE_RC_PADDLE_SANDBOX_KEY. Anleitung: docs/paddle-kasse.md
//
// Preise kommen IMMER aus dem RevenueCat-Angebot (nie aus dem Code). Bestehende Käufe (Play, Promo, Suite-Bestand …)
// berührt dieser Baustein nicht: Ob überhaupt eine Kauf-Karte erscheint, entscheidet darfKaufen() wie bisher.
//
// Bewusst ohne Laufzeit-Imports (nur Typen): Node-Tests laden die Datei direkt (tests/paddle-kasse.test.mjs); das
// SDK (~1,3 MB) wird erst auf der Abo-Seite nachgeladen (Loader von außen, siehe components/PaddleKasse.tsx).

import type { WebPlan } from '../apps/registry';
import { $t, $gebiet, $modulText, seitenSprache } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

// ---------------------------------------------------------------------------- Schalter

/** Öffentlicher RevenueCat-Schlüssel eines Paddle-Eintrags — dasselbe Muster prüft das SDK. */
export const RC_PADDLE_KEY_RE = /^pdl_[a-zA-Z0-9_.-]+$/;
/**
 * GEHEIMER Paddle-API-Schlüssel (pdl_live_apikey_… / pdl_sdbx_apikey_…) — passt auch auf das Muster oben, gehört aber nie
 * in den Browser (und nie ins öffentliche Repo). Wird abgelehnt, die Kasse bleibt dann aus.
 */
export const PADDLE_GEHEIM_RE = /^pdl_(live|sdbx)_apikey_/i;

export type KasseModus = 'live' | 'sandbox';

/** Ein Paddle-Eintrag in RevenueCat: öffentlicher Schlüssel + Angebot (Offering) mit den Paketen. */
export interface PaddleEintrag {
  /** Öffentlicher RevenueCat-Schlüssel des Paddle-Eintrags (pdl_…); leer = nicht eingerichtet */
  rcKey: string;
  /** Kennung des RevenueCat-Angebots, z. B. web_pro_live (leer = kein Pro dieser App im Browser, z. B. ObjektDex) */
  offering: string;
  /** Ganzjahres-Paket WinterDex + ObjektDex (28.11.2026): Angebot im selben Paddle-Eintrag, z. B. web_paket_live */
  paket?: string;
  /** Kombi-Preis DIESER App für Jahreskunden der anderen App, z. B. web_kombi_live / web_kombi_od_live */
  kombi?: string;
}

/** Einstellung je App (registry.ts): Live- und getrennter Sandbox-Eintrag. */
export interface PaddleKasseEinstellung {
  live?: PaddleEintrag;
  sandbox?: PaddleEintrag;
}

export interface KasseKonfig {
  modus: KasseModus;
  rcKey: string;
  /** Pro dieser App; '' = hier kein Pro im Browser */
  offering: string;
  /** Ganzjahres-Paket / Kombi (nur angezeigt, wenn src/lib/ganzjahr.ts paketWebAngebot es erlaubt) */
  paket?: string;
  kombi?: string;
}

const gueltig = (key: string | undefined | null): key is string =>
  typeof key === 'string' && RC_PADDLE_KEY_RE.test(key.trim()) && !PADDLE_GEHEIM_RE.test(key.trim());

/**
 * Ist die Kasse an — und mit welchem Schlüssel? null = AUS (Abo-Seite wie bisher).
 *  · Sandbox nur ausdrücklich per Adresse `?kasse=sandbox` UND mit Sandbox-Schlüssel. Fehlt der Sandbox-Schlüssel, bleibt
 *    die Kasse aus — nie stillschweigend auf Live ausweichen (wer testen will, soll kein echtes Geld zahlen).
 *  · Live, wenn ein gültiger Live-Schlüssel da ist (Bau-Variable vor registry).
 *  · Ungültige Schlüssel (z. B. versehentlich goog_… oder der GEHEIME Paddle-API-Schlüssel pdl_live_apikey_…) zählen als
 *    „nicht da“.
 */
export function kasseKonfig(
  einst: PaddleKasseEinstellung | undefined,
  opt: { env?: Record<string, unknown>; search?: string } = {},
): KasseKonfig | null {
  if (!einst) return null;
  const env = opt.env ?? {};
  const envKey = (name: string) => (typeof env[name] === 'string' ? (env[name] as string).trim() : '');
  const sandboxGewuenscht = new URLSearchParams(opt.search ?? '').get('kasse') === 'sandbox';
  // Paket/Kombi (28.11.2026) nur mitgeben, wenn eingetragen — ohne Pro-Angebot zählt der Eintrag nur mit Paket/Kombi
  const extra = (e: PaddleEintrag | undefined) => ({
    ...(e?.paket?.trim() ? { paket: e.paket.trim() } : {}),
    ...(e?.kombi?.trim() ? { kombi: e.kombi.trim() } : {}),
  });
  if (sandboxGewuenscht) {
    const key = envKey('VITE_RC_PADDLE_SANDBOX_KEY') || einst.sandbox?.rcKey?.trim() || '';
    const offering = einst.sandbox?.offering?.trim() || '';
    const x = extra(einst.sandbox);
    return gueltig(key) && (offering || x.paket || x.kombi) ? { modus: 'sandbox', rcKey: key, offering, ...x } : null;
  }
  const key = envKey('VITE_RC_PADDLE_KEY') || einst.live?.rcKey?.trim() || '';
  const offering = einst.live?.offering?.trim() || '';
  const x = extra(einst.live);
  if (!gueltig(key) || !(offering || x.paket || x.kombi)) return null;
  // Derselbe Schlüssel als Live und Sandbox eingetragen = Verwechslung → lieber aus
  const sandKey = envKey('VITE_RC_PADDLE_SANDBOX_KEY') || einst.sandbox?.rcKey?.trim() || '';
  if (sandKey && sandKey === key) return null;
  return { modus: 'live', rcKey: key, offering, ...x };
}

/**
 * Darf diese Abo-Seite überhaupt eine Kauf-Karte zeigen? (gleiche Regel wie bisher für die Kauf-Kacheln)
 * Nie bei bestehendem Tarif (eigenes Pro aus Play/Web/Promo, Suite bzw. Suite-Bestand, Pro über den Betrieb), nie für
 * Teammitglieder (Pro hängt am Konto des Inhabers), nie, solange der Suite-Server gestört ist („Free“ wäre nur geraten).
 */
export function darfKaufen(s: {
  notOwner: boolean;
  suiteActive: boolean;
  proActive: boolean;
  viaOrg: boolean;
  suiteUnklar: boolean;
  dexId: string | null | undefined;
  email: string | null | undefined;
}): boolean {
  return !s.notOwner && !s.suiteActive && !s.proActive && !s.viaOrg && !s.suiteUnklar && !!s.dexId && !!s.email;
}

/**
 * Zusatzregel NUR für die Kasse (echter Kauf; die ausgegrauten Kacheln bleiben wie bisher): Pro über den Betrieb (auf
 * Rechnung, Kommunal-Lizenz, Bonus, Team …) kennt nur der Server (org_pro_active), und seine Antwort kommt erst NACH dem
 * Aufbau der Abo-Seite. Bis dahin ist viaOrg „false“ — eine Gemeinde mit Pro auf Rechnung sähe sonst kurz „Direkt hier
 * kaufen“ (samt Laden des SDK) und könnte doppelt zahlen; bei einer gestörten Antwort (null) sogar dauerhaft. Deshalb: Kasse
 * erst, wenn der Server für den Betrieb ein klares „kein Pro“ gemeldet hat. Konto ohne Betrieb: nichts zu prüfen.
 */
export function betriebOhneProKlar(hatBetrieb: boolean, orgProServer: boolean | null | undefined): boolean {
  return !hatBetrieb || orgProServer === false;
}

// ---------------------------------------------------------------------------- SDK-Ausschnitt (nur was wir nutzen)

export interface RcPreis {
  amountMicros: number;
  currency: string;
}
export interface RcPeriode {
  number: number;
  unit: string;
}
export interface RcProdukt {
  identifier: string;
  title?: string;
  price: RcPreis | null;
  period: RcPeriode | null;
  freeTrialPhase?: unknown;
  introPricePhase?: unknown;
}
export interface RcPaket {
  identifier: string;
  product: RcProdukt;
}
export interface RcAngebot {
  identifier: string;
  availablePackages: RcPaket[];
}
export interface RcAngebote {
  all: Record<string, RcAngebot>;
  current: RcAngebot | null;
}
export interface RcKundenInfo {
  entitlements: { active: Record<string, unknown> };
}
export interface RcKaufParameter {
  rcPackage: RcPaket;
  customerEmail?: string;
  selectedLocale?: string;
  defaultLocale?: string;
  skipSuccessPage?: boolean;
  metadata?: Record<string, string | null>;
}
export interface RcPurchases {
  getOfferings(params?: { offeringIdentifier?: string }): Promise<RcAngebote>;
  purchase(params: RcKaufParameter): Promise<{ customerInfo: RcKundenInfo }>;
  getCustomerInfo(): Promise<RcKundenInfo>;
  changeUser(appUserId: string): Promise<unknown>;
  getAppUserId(): string;
}
export interface RcModul {
  Purchases: {
    configure(config: {
      apiKey: string;
      appUserId: string;
      flags?: { collectAnalyticsEvents?: boolean; autoCollectUTMAsMetadata?: boolean };
    }): RcPurchases;
  };
}
export type RcLader = () => Promise<RcModul>;

// ---------------------------------------------------------------------------- Pakete aus dem Angebot

export interface KassenPaket {
  /** Paket-Kennung im Angebot ($rc_annual, $rc_monthly, …) */
  pkg: string;
  titel: string;
  /** Preis aus dem Angebot, deutsch formatiert („49,99 €“) */
  preis: string;
  /** „pro Jahr“, „pro Monat“, „für 6 Monate“ … */
  per: string;
  hinweis?: string;
  best?: boolean;
  tag?: string;
  /** Laufzeit in Monaten (zum Sortieren); 0 = unbekannt */
  monate: number;
  /** Das Paket-Objekt des SDK — genau dieses geht an purchase() */
  rcPackage: RcPaket;
}

/** Betrag aus Mikro-Einheiten (9,99 € = 9 990 000) — deutsch formatiert, Währung aus dem Angebot. */
export function preisText(micros: number, currency: string): string {
  const betrag = micros / 1_000_000;
  try {
    return new Intl.NumberFormat($gebiet('de-DE'), { style: 'currency', currency }).format(betrag);
  } catch {
    return `${betrag.toFixed(2).replace('.', ',')} ${currency}`;
  }
}

function monateVon(p: RcPeriode | null): number {
  if (!p || !(p.number > 0)) return 0;
  switch (p.unit) {
    case 'year':
      return p.number * 12;
    case 'month':
      return p.number;
    case 'week':
      return p.number / 4.345;
    case 'day':
      return p.number / 30.4;
    default:
      return 0;
  }
}

/** „pro Jahr“, „pro Monat“, „für 6 Monate“ — leer, wenn keine Laufzeit bekannt ist. */
export function laufzeitText(p: RcPeriode | null): string {
  if (!p || !(p.number > 0)) return '';
  const n = p.number;
  switch (p.unit) {
    case 'year':
      return n === 1 ? $t('rahmen.lib.paddleKasse.proJahr') : $t('rahmen.lib.paddleKasse.fuerJahre', { n, '#': n });
    case 'month':
      return n === 1 ? $t('rahmen.lib.paddleKasse.proMonat') : n === 12 ? $t('rahmen.lib.paddleKasse.proJahr', { '#': n }) : $t('rahmen.lib.paddleKasse.fuerMonate', { n, '#': n });
    case 'week':
      return n === 1 ? $t('rahmen.lib.paddleKasse.proWoche') : $t('rahmen.lib.paddleKasse.fuerWochen', { n, '#': n });
    case 'day':
      return n === 1 ? $t('rahmen.lib.paddleKasse.proTag') : $t('rahmen.lib.paddleKasse.fuerTage', { n, '#': n });
    default:
      return '';
  }
}

function laufzeitTitel(p: RcPeriode | null): string {
  const m = monateVon(p);
  if (m === 12) return $t('rahmen.lib.paddleKasse.jaehrlich');
  if (m === 1) return $t('rahmen.lib.paddleKasse.monatlich');
  if (p && p.unit === 'month') return $t('rahmen.lib.paddleKasse.monate', { number: p.number });
  if (p && p.unit === 'year') return $t('rahmen.lib.paddleKasse.jahre', { number: p.number });
  return $t('rahmen.lib.paddleKasse.tarif');
}

/**
 * Pakete des Angebots für die Kauf-Karte: Preis und Laufzeit IMMER aus dem Angebot; Titel/Hinweis/Markierung aus den
 * Tarif-Texten der registry (gleiche Paket-Kennung), sonst aus der Laufzeit abgeleitet. Reihenfolge wie in der registry,
 * weitere Pakete dahinter (längste Laufzeit zuerst). Pakete ohne Preis oder mit Preis 0 werden nicht angeboten.
 */
export function paketeAusAngebot(angebot: RcAngebot | null | undefined, plaene: WebPlan[] = []): KassenPaket[] {
  if (!angebot || !Array.isArray(angebot.availablePackages)) return [];
  const out: KassenPaket[] = [];
  for (const p of angebot.availablePackages) {
    const preis = p?.product?.price;
    if (!preis || !(preis.amountMicros > 0) || !preis.currency) continue;
    const plan = plaene.find((x) => x.pkg === p.identifier);
    const period = p.product.period ?? null;
    const extra = p.product.freeTrialPhase
      ? $t('rahmen.lib.paddleKasse.mitGratisTestzeitDetails')
      : p.product.introPricePhase
        ? $t('rahmen.lib.paddleKasse.mitEinfuehrungspreisDetailsIn')
        : '';
    out.push({
      pkg: p.identifier,
      titel: plan?.title ?? laufzeitTitel(period),
      preis: preisText(preis.amountMicros, preis.currency),
      per: laufzeitText(period),
      hinweis: [plan?.note, extra].filter(Boolean).join(' · ') || undefined,
      best: plan?.best,
      tag: plan?.tag,
      monate: monateVon(period),
      rcPackage: p,
    });
  }
  const rang = (k: KassenPaket) => {
    const i = plaene.findIndex((x) => x.pkg === k.pkg);
    return i >= 0 ? i : plaene.length;
  };
  return out.sort((a, b) => rang(a) - rang(b) || b.monate - a.monate);
}

// ---------------------------------------------------------------------------- Fehler

/** Fehler-Kennungen des SDK (ErrorCode in @revenuecat/purchases-js — der Test vergleicht sie mit dem Paket). */
export const RC_FEHLER = {
  UnknownError: 0,
  UserCancelledError: 1,
  StoreProblemError: 2,
  PurchaseNotAllowedError: 3,
  PurchaseInvalidError: 4,
  ProductNotAvailableForPurchaseError: 5,
  ProductAlreadyPurchasedError: 6,
  NetworkError: 10,
  InvalidCredentialsError: 11,
  InvalidAppUserIdError: 14,
  OperationAlreadyInProgressError: 15,
  PaymentPendingError: 20,
  ConfigurationError: 23,
  InvalidEmailError: 38,
} as const;

const $KASSE_HILFE = () => $t('rahmen.lib.paddleKasse.hilfeBekommstDuUnter');
export let KASSE_HILFE = $KASSE_HILFE();
$modulText(() => (KASSE_HILFE = $KASSE_HILFE()));

export type FehlerDeutung =
  | { art: 'abbruch' }
  | {
      art: 'fehler';
      text: string;
      /** Kann der Fehler NACH der Zahlung passiert sein? Dann nichts von „nicht abgebucht“ sagen und Pro nachprüfen. */
      vielleichtBezahlt: boolean;
    };

/** Fehler aus Laden/Kauf in ruhigen deutschen Text übersetzen. Abbruch durch den Kunden ist kein Fehler. */
export function fehlerDeutung(e: unknown): FehlerDeutung {
  const code = typeof e === 'object' && e !== null ? (e as { errorCode?: unknown }).errorCode : undefined;
  const F = RC_FEHLER;
  switch (code) {
    case F.UserCancelledError:
      return { art: 'abbruch' };
    case F.NetworkError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.keineVerbindungZumZahlungsdienst'),
        vielleichtBezahlt: true,
      };
    case F.PaymentPendingError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.dieZahlungWirdNoch'),
        vielleichtBezahlt: true,
      };
    case F.ProductAlreadyPurchasedError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.fuerDeinKontoLaeuft'),
        vielleichtBezahlt: true,
      };
    case F.OperationAlreadyInProgressError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.esLaeuftSchonEin'),
        vielleichtBezahlt: true,
      };
    case F.InvalidEmailError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.derZahlungsdienstHatDie', { KASSE_HILFE }),
        vielleichtBezahlt: false,
      };
    case F.InvalidCredentialsError:
    case F.ConfigurationError:
    case F.InvalidAppUserIdError:
    case F.ProductNotAvailableForPurchaseError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.derKaufImBrowser', { KASSE_HILFE }),
        vielleichtBezahlt: false,
      };
    case F.StoreProblemError:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.derZahlungsdienstPaddleMeldet', { KASSE_HILFE }),
        vielleichtBezahlt: true,
      };
    default:
      return {
        art: 'fehler',
        text: $t('rahmen.lib.paddleKasse.derKaufKonnteNicht', { KASSE_HILFE }),
        vielleichtBezahlt: true,
      };
  }
}

/** Fehler beim Öffnen der Kasse ohne passendes Angebot (falsche Angebots-Kennung, Pakete fehlen). */
export class AngebotFehltError extends Error {
  constructor(offering: string) {
    super($t('rahmen.lib.paddleKasse.revenuecatAngebotNichtGefunden', { offering }));
    this.name = 'AngebotFehltError';
  }
}

// ---------------------------------------------------------------------------- SDK einrichten + kaufen

let aktiv: { key: string; user: string; inst: RcPurchases } | null = null;

/** Nur für Tests: gemerkte SDK-Einrichtung vergessen. */
export function kasseZuruecksetzen(): void {
  aktiv = null;
}

/**
 * SDK laden und für dieses Konto einrichten. Einmal je Schlüssel; Kontowechsel im selben Tab → changeUser.
 * Ohne Analyse-Ereignisse und ohne UTM-Sammeln (Datensparsamkeit — gebraucht wird nur der Kauf selbst).
 */
export async function kasseEinrichten(lade: RcLader, konf: KasseKonfig, dexId: string): Promise<RcPurchases> {
  if (aktiv && aktiv.key === konf.rcKey) {
    if (aktiv.user !== dexId) {
      await aktiv.inst.changeUser(dexId);
      aktiv = { ...aktiv, user: dexId };
    }
    return aktiv.inst;
  }
  const mod = await lade();
  const inst = mod.Purchases.configure({
    apiKey: konf.rcKey,
    appUserId: dexId,
    flags: { collectAnalyticsEvents: false, autoCollectUTMAsMetadata: false },
  });
  aktiv = { key: konf.rcKey, user: dexId, inst };
  return inst;
}

/** Pakete des konfigurierten Angebots laden (Preise aus RevenueCat). Wirft AngebotFehltError, wenn es leer ist. */
export async function kassePakete(inst: RcPurchases, konf: KasseKonfig, plaene: WebPlan[]): Promise<KassenPaket[]> {
  const res = await inst.getOfferings({ offeringIdentifier: konf.offering });
  const angebot = res?.all?.[konf.offering] ?? (res?.current?.identifier === konf.offering ? res.current : null);
  const pakete = paketeAusAngebot(angebot, plaene);
  if (pakete.length === 0) throw new AngebotFehltError(konf.offering);
  return pakete;
}

/**
 * Hat der Kunde laut RevenueCat jetzt die gekaufte Berechtigung? Standard 'pro' (WinterDex Pro); das Prüf-Paket im Browser
 * (02.12.2026) hat die eigene Berechtigung 'pruefpaket' — ein vorhandenes WinterDex Pro darf den Kauf nicht „bestätigen“.
 */
export function proInKundenInfo(ci: RcKundenInfo | null | undefined, berechtigung = 'pro'): boolean {
  const active = ci?.entitlements?.active;
  return !!active && typeof active === 'object' && Object.prototype.hasOwnProperty.call(active, berechtigung);
}

/**
 * Sprache des Paddle-Fensters (Update 2, U22): die Sprache der Seite. Deutsch bleibt genau wie bisher ('de'/'de').
 * Paddle kann de, en, fr, it, nl, pl, sv und da; Norwegisch heißt dort (und bei RevenueCat) „no“. cs, hu, ro, bg und fi gibt es
 * bei Paddle nicht → Englisch (der Hinweis „Die Kasse von Paddle erscheint auf Englisch.“ steht vorher auf der Seite, U26).
 * Rückfall für alles andere: Englisch.
 */
export const KASSE_SPRACHEN: readonly string[] = ['de', 'en', 'fr', 'it', 'nl', 'pl', 'sv', 'da'];
export function kassenSprache(s: string = seitenSprache()): { selectedLocale: string; defaultLocale: string } {
  if (s === 'de') return { selectedLocale: 'de', defaultLocale: 'de' };
  const l = s === 'nb' || s === 'no' || s === 'nn' ? 'no' : KASSE_SPRACHEN.includes(s) ? s : 'en';
  return { selectedLocale: l, defaultLocale: 'en' };
}
/** Zeigt Paddle diese Sprache nur auf Englisch (U26 b)? */
export function kasseEnglischStatt(s: string = seitenSprache()): boolean {
  return s !== 'de' && s !== 'en' && kassenSprache(s).selectedLocale === 'en';
}

/**
 * Länder mit dem Euro (Stand 2026: 21 EU-Staaten samt Bulgarien seit 01.01.2026, dazu Andorra, Kosovo, Monaco, Montenegro,
 * San Marino, Vatikan). Außerhalb davon rechnet Paddle in der Landeswährung ab (automatische Umrechnung, Alex 17.12.) —
 * die Kasse sagt das unter den Preisen (Update 2, U24). Land unbekannt oder „XX“ → kein Hinweis (wie bisher).
 */
export const EURO_LAENDER: readonly string[] = ['AT', 'BE', 'BG', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK',
  'AD', 'XK', 'MC', 'ME', 'SM', 'VA'];
export function landNichtEuro(land: string | null | undefined): boolean {
  const l = typeof land === 'string' ? land.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(l) && l !== 'XX' && !EURO_LAENDER.includes(l);
}

export type KaufErgebnis =
  | { art: 'erfolg'; proBestaetigt: boolean }
  | { art: 'abbruch' }
  | { art: 'fehler'; text: string };

const schlafen = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Kauf eines Pakets: Paddle-Fenster über der Seite in der Sprache der Seite (kassenSprache), E-Mail des Kontos vorausgefüllt, ohne RevenueCat-
 * Erfolgsseite (die Danke-Ansicht zeigt die Abo-Seite selbst). Nach Abbruch oder einem Fehler, der nach der Zahlung
 * passiert sein könnte, wird still bei RevenueCat nachgefragt — ist Pro da, gilt der Kauf als erfolgreich (nie einem
 * Zahlenden „abgebrochen“ zeigen). Abbruch: eine sofortige Nachfrage (die Seite fragt danach im Hintergrund weiter);
 * Fehler: `nachpruefen` Runden mit Pause.
 */
export async function kaufen(
  inst: RcPurchases,
  paket: KassenPaket,
  email: string,
  opt: { nachpruefen?: number; pauseMs?: number; warte?: (ms: number) => Promise<void>; berechtigung?: string } = {},
): Promise<KaufErgebnis> {
  const warte = opt.warte ?? schlafen;
  const ber = opt.berechtigung ?? 'pro';
  try {
    const r = await inst.purchase({
      rcPackage: paket.rcPackage,
      customerEmail: email.trim(),
      ...kassenSprache(),
      skipSuccessPage: true,
      metadata: { quelle: 'dashboard' },
    });
    return { art: 'erfolg', proBestaetigt: proInKundenInfo(r?.customerInfo, ber) };
  } catch (e) {
    const d = fehlerDeutung(e);
    if (d.art === 'abbruch' || d.vielleichtBezahlt) {
      const versuche = d.art === 'abbruch' ? 1 : Math.max(1, opt.nachpruefen ?? 2);
      for (let i = 0; i < versuche; i += 1) {
        if (i > 0) await warte(opt.pauseMs ?? 4000);
        try {
          if (proInKundenInfo(await inst.getCustomerInfo(), ber)) return { art: 'erfolg', proBestaetigt: true };
        } catch {
          /* Nachfrage gestört: bei der Deutung bleiben */
        }
      }
    }
    return d.art === 'abbruch' ? { art: 'abbruch' } : { art: 'fehler', text: d.text };
  }
}

/**
 * Nach dem Kauf warten, bis die Pro-Prüfung (Server/Abo-Auskunft) Pro meldet: true sobald eine Antwort true ist; nach
 * `versuche` Runden ohne true → false (die Danke-Ansicht sagt dann „kann noch ein, zwei Minuten dauern“). Fehler der
 * Prüfung zählen als „noch nicht“.
 */
export async function warteAufPro(
  pruefe: () => Promise<boolean | null>,
  opt: { versuche?: number; pauseMs?: number; warte?: (ms: number) => Promise<void>; abbrechen?: () => boolean } = {},
): Promise<boolean> {
  const versuche = Math.max(1, opt.versuche ?? 8);
  const warte = opt.warte ?? schlafen;
  for (let i = 0; i < versuche; i += 1) {
    if (opt.abbrechen?.()) return false;
    if (i > 0) await warte(opt.pauseMs ?? 5000);
    try {
      if ((await pruefe()) === true) return true;
    } catch {
      /* noch nicht */
    }
  }
  return false;
}
