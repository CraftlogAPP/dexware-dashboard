// ============================================================================
//  Abo-Status fürs Dashboard — liest RevenueCat (per App) + Suite-Backend.
//
//  Identitäten (Suite-Standard, gleich wie in den Mobile-Apps):
//   - Supabase-User-ID          → Purchases.logIn(session.user.id) in der App
//   - Dexware-ID = sha256(email) → configureSuiteIdentity(email) in der App
//  Beide sind in RevenueCat Aliase desselben Kunden; wir fragen beide ab und
//  mergen die Entitlements (nimmt jeweils das mit dem spätesten Ablauf).
//
//  Käufe/Kündigungen laufen ausschließlich über den Store (Google Play) —
//  das Dashboard zeigt nur an und verlinkt zur Verwaltung.
//
//  Suite-Umstellung 26.11.2026 (Alex): Das Suite-Abo umfasst nur noch 9 Apps (registry: inSuite). Für die Apps, die
//  herausgefallen sind (registry: suiteNurBestand), gilt Bestandsschutz — eine Suite zählt dort nur,
//   - wenn der Suite-Server sie mit &app=<id> für diese App bestätigt (Server prüft die Stichtags-Liste suite_bestand), oder
//   - wenn sie im RevenueCat-Projekt DIESER App bis zum Ende des Stichtags gekauft wurde (suiteImBestand).
//  Bei Störungen gilt wie überall: lieber zu großzügig als einen Bestandskunden aussperren.
// ============================================================================
import type { Session } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Suite-Backend (eigenes Supabase-Projekt) — Werte identisch zu den App-Builds. */
export const SUITE_URL = 'https://jsrfxentjqfmpusaubyw.supabase.co/functions/v1';
export const SUITE_ANON =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpzcmZ4ZW50anFmbXB1c2F1Ynl3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODMxMTk4OTAsImV4cCI6MjA5ODY5NTg5MH0.Tj7ezscGHn-naqMpsR7oMf-iYgiDfbK8LNZn3H5tqJI';

/** Entitlement-Kennungen im RevenueCat-Dashboard (Suite-Standard). */
const ENTITLEMENT_PRO = 'pro';
const ENTITLEMENT_SUITE = 'suite';

export type AboStore = 'play_store' | 'app_store' | 'promotional' | 'stripe' | 'paddle' | string;

export interface EntitlementInfo {
  active: boolean;
  /** null = lebenslang / kein Ablauf hinterlegt */
  expiresDate: string | null;
  /** Verlängert sich automatisch (keine Kündigung erkannt, kein Zahlungsproblem)? */
  willRenew: boolean;
  /** Kündigung im Store erkannt — läuft zum Ablaufdatum aus */
  unsubscribed: boolean;
  /** trial | normal | intro */
  periodType: string | null;
  store: AboStore | null;
  productId: string | null;
  /** Test-/Sandbox-Kauf (kein echter Store-Kauf) */
  sandbox: boolean;
  /** Ursprünglicher Kauf (bleibt bei Verlängerungen gleich) — für den Suite-Bestandsschutz; null = unbekannt */
  originalPurchaseDate: string | null;
}

export interface AboInfo {
  /** Einzel-Abo dieser App */
  pro: EntitlementInfo | null;
  /** Suite-Abo, gekauft in DIESER App (RevenueCat-Entitlement) — bei suiteNurBestand nur Bestand (siehe oben) */
  suite: EntitlementInfo | null;
  /** Suite-Abo laut Suite-Backend, das für DIESE App zählt (deckt Käufe in anderen Apps ab; bei suiteNurBestand nur Bestand) */
  suiteBackendActive: boolean;
  suiteBackendExpires: string | null;
  /** Suite-Server hat nicht geantwortet — „nicht aktiv“ ist dann keine sichere Auskunft */
  suiteBackendUnknown: boolean;
  /**
   * Pro DIESER App laut Suite-Server — nur bekannt, wenn mit &app gefragt wurde (Apps mit suiteNurBestand): gekauft in der
   * Sammel-App „Dexware“ ('sammelapp') oder per eingelöstem Dankeschön-Code ('gutschein'); null = nein bzw. unbekannt.
   * Seit 28.11.2026 (WinterDex/ObjektDex): Ganzjahres-Paket ('paket', in einer der beiden Apps gekauft) bzw. Kombi-Preis
   * ('kombi', in beiden Apps für Jahreskunden der jeweils anderen) — beides entscheidet der Server (paket_lage).
   */
  appProBackend: 'sammelapp' | 'gutschein' | 'weihnachten' | 'paket' | 'kombi' | null;
  appProBackendExpires: string | null;
  /** Ein Suite-Abo besteht, gilt aber NICHT für diese App (nach dem Stichtag abgeschlossen, kein Bestand) */
  suiteNichtHier: boolean;
  /** Mit welchem &app der Suite-Server gefragt wurde (null = ohne &app oder gar nicht) */
  suiteAppParam: string | null;
  /** Store-Verwaltungslink des Abos (Google Play), falls RevenueCat einen kennt */
  managementUrl: string | null;
}

/** Dexware-ID: SHA-256 der normalisierten E-Mail (identisch zu den Apps). */
export async function dexwareId(email: string): Promise<string> {
  const norm = email.trim().toLowerCase();
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// --- RevenueCat REST (v1, öffentlicher SDK-Key) -----------------------------

interface RcEntitlement {
  expires_date: string | null;
  purchase_date: string;
  product_identifier: string;
}

interface RcSubscription {
  expires_date: string | null;
  /** Erster Kauf dieses Produkts (RevenueCat REST v1) — Verlängerungen ändern ihn nicht */
  original_purchase_date?: string | null;
  unsubscribe_detected_at: string | null;
  billing_issues_detected_at: string | null;
  period_type: string;
  store: string;
  is_sandbox: boolean;
}

interface RcSubscriber {
  entitlements: Record<string, RcEntitlement>;
  subscriptions: Record<string, RcSubscription>;
  management_url: string | null;
}

async function fetchSubscriber(rcKey: string, appUserId: string): Promise<RcSubscriber | null> {
  const res = await fetch(
    `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(appUserId)}`,
    { headers: { Authorization: `Bearer ${rcKey}` } },
  );
  if (!res.ok) return null;
  const body = (await res.json()) as { subscriber?: RcSubscriber };
  return body.subscriber ?? null;
}

function toInfo(sub: RcSubscriber, key: string): EntitlementInfo | null {
  const ent = sub.entitlements[key];
  if (!ent) return null;
  const subscription = sub.subscriptions[ent.product_identifier] ?? null;
  const expires = ent.expires_date;
  const active = !expires || new Date(expires) > new Date();
  const unsubscribed = !!subscription?.unsubscribe_detected_at;
  return {
    active,
    expiresDate: expires,
    willRenew:
      active && !!subscription && !unsubscribed && !subscription.billing_issues_detected_at,
    unsubscribed,
    periodType: subscription?.period_type ?? null,
    store: subscription?.store ?? (expires ? null : 'promotional'),
    productId: ent.product_identifier,
    sandbox: !!subscription?.is_sandbox,
    originalPurchaseDate: subscription?.original_purchase_date ?? null,
  };
}

/** Von zwei Abfragen (User-ID / Dexware-ID) das „bessere" Entitlement behalten. */
function better(a: EntitlementInfo | null, b: EntitlementInfo | null): EntitlementInfo | null {
  if (!a) return b;
  if (!b) return a;
  if (a.active !== b.active) return a.active ? a : b;
  if (!a.expiresDate) return a; // lebenslang schlägt befristet
  if (!b.expiresDate) return b;
  return new Date(a.expiresDate) >= new Date(b.expiresDate) ? a : b;
}

// --- Suite-Bestandsschutz (Alex, 26.11.2026) ----------------------------------

/**
 * Ende des Stichtags der Suite-Umstellung: 27.11.2026, 00:00 Uhr Berliner Zeit. Eine Suite aus dem RevenueCat-Projekt
 * einer App mit suiteNurBestand zählt dort nur, wenn sie VORHER gekauft wurde (ursprünglicher Kauf — Verlängerungen
 * ändern ihn nicht). Wer am 26.11. selbst gekauft hat, gehört noch dazu („wer an diesem Tag eine Suite hat“).
 */
export const SUITE_STICHTAG_ENDE = '2026-11-27T00:00:00+01:00';

/** Zählt diese Suite aus dem RevenueCat-Projekt der App als Bestand? Ohne lesbares Kaufdatum: ja (nie aussperren). */
export function suiteImBestand(info: Pick<EntitlementInfo, 'originalPurchaseDate'>): boolean {
  const t = info.originalPurchaseDate ? Date.parse(info.originalPurchaseDate) : NaN;
  return !(t >= Date.parse(SUITE_STICHTAG_ENDE));
}

// --- Suite-Backend -----------------------------------------------------------

/** Antwort von suite-status (dexware-suite/supabase/functions/suite-status/index.ts) — Felder bewusst lose geprüft. */
export interface SuiteStatusAntwort {
  active?: unknown;
  expires_at?: unknown;
  /**
   * Ein Suite-Abo besteht. Ab der Server-Fassung zur Umstellung (26.11.2026) meldet `suite` bei Apps mit suiteNurBestand,
   * ob die Suite HIER zählt (Bestand) — beides wird unten richtig gelesen.
   */
  suite?: unknown;
  /** Pro dieser App aus einem anderen RevenueCat-Projekt (Sammel-App „Dexware“) — nur mit &app */
  app_pro?: unknown;
  /** Eingelöster Dankeschön-Code für diese App — nur mit &app */
  bonus?: unknown;
  gutschein?: unknown;
  /** Eingelöstes Weihnachtsgeschenk 2026 (1 Woche Pro) für diese App — nur mit &app (seit 20.12.2026). Geht vor app_pro: Für Apps,
   *  die nur app_pro lesen, meldet der Server die Gratiswoche auch dort. */
  weihnachten?: unknown;
  /** Kennung steht in der Stichtags-Liste suite_bestand (Suite-Umstellung 26.11.2026) */
  bestand?: unknown;
  /** Ganzjahres-Paket WinterDex + ObjektDex läuft: 'pro' | 'team' | null — nur mit &app=winterdex|objektdex (28.11.2026) */
  paket?: unknown;
  /** Kombi-Preis DIESER App zählt (WinterDex: für ObjektDex-Jahreskunden, ObjektDex: für WinterDex-Jahreskunden) */
  kombi?: unknown;
  /** Stufe des Kombi-Preises: 'pro' | 'team' (28.11.2026) */
  kombi_stufe?: unknown;
}

export interface SuiteStand {
  /** Die Suite zählt für DIESE App */
  aktiv: boolean;
  ablauf: string | null;
  /** Pro dieser App aus der Sammel-App, per Dankeschön-Code, Ganzjahres-Paket oder Kombi-Preis (nur mit &app bekannt) */
  appPro: 'sammelapp' | 'gutschein' | 'weihnachten' | 'paket' | 'kombi' | null;
  appProAblauf: string | null;
  /** Ein Suite-Abo besteht, gilt aber nicht für diese App */
  nichtHier: boolean;
}

/**
 * Wertet eine suite-status-Antwort aus. Ohne &app ist `active` der reine Suite-Stand. Mit &app ist `active` = Suite
 * (sofern sie für die App zählt — bei Apps mit suiteNurBestand nur der Bestand) ODER Pro dieser App ODER Dankeschön-Code;
 * getrennt wird über die Zusatzfelder. Im Zweifel zählt `active` als Suite — nie aussperren.
 */
export function suiteStand(r: SuiteStatusAntwort | null | undefined, mitApp: boolean): SuiteStand {
  const nein: SuiteStand = { aktiv: false, ablauf: null, appPro: null, appProAblauf: null, nichtHier: false };
  if (!r) return nein;
  const active = r.active === true;
  const ablauf = typeof r.expires_at === 'string' ? r.expires_at : null;
  if (!mitApp) return { ...nein, aktiv: active, ablauf };
  // Paket vor Sammel-App: Ein Paket aus DIESER App schreibt auch die Pro-Zeile der App (app_pro) — das Paket ist die
  // genauere Auskunft. Kombi: der Server meldet nur den Kombi DIESER App.
  const appPro: SuiteStand['appPro'] = !active
    ? null
    : r.paket === 'pro' || r.paket === 'team'
      ? 'paket'
      : r.kombi === true
        ? 'kombi'
        : r.weihnachten === true
          ? 'weihnachten'
          : r.app_pro === true
          ? 'sammelapp'
          : r.bonus === true || r.gutschein === true
            ? 'gutschein'
            : null;
  // active nur wegen Pro dieser App/Gutschein? Dann zählt die Suite nur, wenn der Server den Bestand ausdrücklich meldet —
  // oder der heutige Server (noch ohne Feld `bestand`) eine Suite meldet: der zählt sie in diesen Apps noch überall mit.
  const alterServer = r.bestand === undefined;
  const aktiv = active && (r.bestand === true || (alterServer && r.suite === true) || !appPro);
  return {
    aktiv,
    ablauf: aktiv ? ablauf : null,
    appPro,
    appProAblauf: appPro && !aktiv ? ablauf : null,
    nichtHier: !aktiv && r.suite === true && (!active || r.bestand === false),
  };
}

async function fetchSuiteStatus(
  id: string,
  appParam: string | null,
): Promise<{ antwort: SuiteStatusAntwort | null; unknown: boolean }> {
  try {
    const mitApp = appParam ? `&app=${encodeURIComponent(appParam)}` : '';
    const res = await fetch(`${SUITE_URL}/suite-status?app_user_id=${id}${mitApp}`, {
      headers: { Authorization: `Bearer ${SUITE_ANON}`, apikey: SUITE_ANON },
    });
    if (!res.ok) return { antwort: null, unknown: true };
    return { antwort: (await res.json()) as SuiteStatusAntwort, unknown: false };
  } catch {
    // Offline/CORS → Suite unbekannt, Anzeige degradiert zu „nicht aktiv".
    return { antwort: null, unknown: true };
  }
}

// --- Öffentliche API ----------------------------------------------------------

export async function loadAboInfo(app: AppConfig, session: Session): Promise<AboInfo> {
  if (!app.revenueCat) {
    throw new Error($t('rahmen.lib.abo.fuerIstKeinRevenuecat', { name: app.name }));
  }
  const email = session.user.email ?? '';
  const dexId = email ? await dexwareId(email) : null;

  // Apps außerhalb des Suite-Abos (registry: notInSuite) fragen den Suite-Server gar nicht erst. Apps, die seit 26.11.2026
  // nicht mehr in der Suite sind (registry: suiteNurBestand), fragen ihn mit &app=<id>: Der Server zählt die Suite dort
  // nur für Bestandskunden (Stichtags-Liste) und meldet zugleich Pro dieser App aus der Sammel-App bzw. per Gutschein.
  const suiteCounts = !app.notInSuite;
  const appParam = suiteCounts && app.suiteNurBestand ? app.id : null;
  const [byUid, byDexId, suiteRes] = await Promise.all([
    fetchSubscriber(app.revenueCat, session.user.id),
    dexId ? fetchSubscriber(app.revenueCat, dexId) : Promise.resolve(null),
    dexId && suiteCounts ? fetchSuiteStatus(dexId, appParam) : Promise.resolve({ antwort: null, unknown: false }),
  ]);

  // Käufe hängen an der Dexware-ID (App, Web-Kauf, Server). Fehlt genau diese Antwort, wäre „Free“ nur geraten —
  // lieber Fehler mit „Erneut versuchen“, als einem zahlenden Konto „kostenlose Version“ samt Kauf-Kacheln zu zeigen.
  if ((!byUid && !byDexId) || (dexId && !byDexId)) {
    throw new Error($t('rahmen.lib.abo.aboStatusKonnteNicht'));
  }

  // Team-Stufen (InstallateurDex: team3/team5/team10) schalten Pro mit frei — wie isProActive() in der App,
  // auch wenn ein Team-Produkt in RevenueCat nur am Team-Entitlement hängt.
  const proOf = (sub: RcSubscriber | null) =>
    sub
      ? [ENTITLEMENT_PRO, ...Object.keys(sub.entitlements).filter((k) => /^team\d+$/.test(k))]
          .map((k) => toInfo(sub, k))
          .reduce<EntitlementInfo | null>((a, b) => better(a, b), null)
      : null;
  const pro = better(proOf(byUid), proOf(byDexId));
  const st = suiteStand(suiteRes.antwort, !!appParam);

  // Suite aus dem RevenueCat-Projekt DIESER App. Bei suiteNurBestand zählt sie nur als Bestand: gekauft bis Ende des
  // Stichtags — oder der Suite-Server bestätigt die Suite für diese App ohnehin (dann gilt auch die Kauf-Angabe hier).
  // Antwortet der Suite-Server nicht, zählt sie ebenfalls: Er könnte den Bestand bestätigen (z. B. Kauf zwischen Stichtag
  // und Abschalten der Play-Tarife, der noch in suite_bestand steht) — Lesefehler → Suite zählen, nie aussperren.
  const rcSuites = suiteCounts
    ? [byUid ? toInfo(byUid, ENTITLEMENT_SUITE) : null, byDexId ? toInfo(byDexId, ENTITLEMENT_SUITE) : null]
    : [];
  const zaehlt = (i: EntitlementInfo | null) =>
    i && (!app.suiteNurBestand || st.aktiv || suiteRes.unknown || suiteImBestand(i)) ? i : null;
  const suite = suiteCounts ? better(zaehlt(rcSuites[0] ?? null), zaehlt(rcSuites[1] ?? null)) : null;
  const rcSuiteNeu = rcSuites.some((i) => !!i?.active && !zaehlt(i));

  return {
    pro,
    suite,
    suiteBackendActive: st.aktiv,
    suiteBackendExpires: st.ablauf,
    suiteBackendUnknown: suiteRes.unknown,
    appProBackend: st.appPro,
    appProBackendExpires: st.appProAblauf,
    // Hinweis nur bei sicherer Auskunft — antwortet der Suite-Server nicht, könnte er den Bestand ja noch bestätigen
    suiteNichtHier: !suite?.active && !st.aktiv && !suiteRes.unknown && (st.nichtHier || rcSuiteNeu),
    suiteAppParam: dexId && appParam ? appParam : null,
    managementUrl: byDexId?.management_url ?? byUid?.management_url ?? null,
  };
}

/** Google-Play-Abo-Übersicht — funktioniert am Handy und im Browser (gleiches Google-Konto). */
/** Adresse des Web-Kaufs für dieses Konto: RevenueCat-Kauf-Link + Dexware-ID (+ Tarif). */
export function webCheckoutUrl(link: string, dexId: string, pkg?: string): string {
  const base = link.endsWith('/') ? link.slice(0, -1) : link;
  // Mit Paket-Kennung direkt zur Kasse (überspringt die schlichte Auswahlseite von RevenueCat).
  return pkg ? `${base}/${dexId}/checkout?package_id=${encodeURIComponent(pkg)}` : `${base}/${dexId}`;
}

export const PLAY_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions';

/** Abrechnung in Worten: Testphase/Einführung, sonst die Laufzeit aus der Produkt-Kennung (…_yearly, …_monthly, :annual …). */
export function periodLabel(period: string | null, productId: string | null = null): string {
  if (period === 'trial') return $t('rahmen.lib.abo.testphase');
  if (period === 'intro') return $t('rahmen.lib.abo.einfuehrungsangebot');
  const p = (productId ?? '').toLowerCase();
  if (/(year|annual|jahr|p1y)/.test(p)) return $t('rahmen.lib.abo.jahresabo');
  if (/(six_month|halfyear|halbjahr|p6m)/.test(p)) return $t('rahmen.lib.abo.halbjahresabo');
  if (/(month|monat|p1m)/.test(p)) return $t('rahmen.lib.abo.monatsabo');
  return $t('rahmen.lib.abo.abo');
}
