// Prüf-Paket (Dexware Suite) im Browser kaufen — Paddle über RevenueCat (Alex 02.12.2026: „Paddle und Google Play“).
//
// Wie es läuft:
//  · Paddle hängt nur im RevenueCat-Projekt winterdex (Eintrag „winterdex (Paddle Live)“, derselbe öffentliche pdl_-Schlüssel
//    wie die WinterDex-Kasse). Das Prüf-Paket hat dort eine EIGENE Berechtigung `pruefpaket` — nie `suite` und nie `pro`:
//    Die WinterDex-App und der WinterDex-Server werten `suite`/`pro` in diesem Projekt als WinterDex Pro.
//  · Gekauft wird unter der Dexware-ID (sha256 der E-Mail). Der RevenueCat-Webhook (Suite-Server) schreibt den Kauf in
//    app_pro_status (app = 'pruefpaket'); suite-status zählt ihn in den 9 Prüf-Apps als Suite (App, Server, Dashboard).
//  · Die Kasse steht auf der Abo-Seite jeder Prüf-App (Konto der jeweiligen App, gleiche E-Mail = gilt in allen 9).
//
// SCHALTER PRUEFPAKET_WEB_LIVE: false = keine Live-Kasse (die Abo-Seite zeigt den Weg über Google Play und auf Rechnung).
// Sandbox-Probe geht auch mit Schalter aus: Adresse …/abo?kasse=sandbox UND Sandbox-Schlüssel (VITE_RC_PADDLE_SANDBOX_KEY in
// .env.local oder PRUEFPAKET_KASSE.sandbox.rcKey). Zusätzlich bleibt die Kasse aus, solange der Suite-Server den Web-Kauf nicht
// kennt (suite-status ohne Feld `pruefpaket_web`) — so wird nie verkauft, bevor ein Kauf auch freischaltet.
// Einschalten: Klickliste (Paddle-Produkt, RevenueCat-Angebote), Server ausrollen, Sandbox-Probekauf, dann hier true.
//
// Laufzeit-Imports nur registry.ts und paddleKasse.ts (beide ohne weitere): tests/pruefpaket-kauf.test.mjs lädt die Datei direkt.
import { APPS, type AppConfig, type WebPlan } from '../apps/registry';
import { kasseKonfig, type KasseKonfig, type PaddleKasseEinstellung } from './paddleKasse';

/**
 * Kauf des Prüf-Pakets im Browser freigeschaltet? (Live-Kasse) — LIVE seit 02.12.2026 (Alex-Go): Paddle-Produkt + Preise
 * (199,99 €/Jahr, 24,99 €/Monat), RevenueCat-Berechtigung pruefpaket + Angebot web_pruefpaket_live, Suite-Server
 * (suite-status, revenuecat-webhook) ausgerollt, Sandbox-Probekauf bestanden.
 * Rückweg: false — bestehende Web-Abos laufen weiter und schalten weiter frei.
 */
export const PRUEFPAKET_WEB_LIVE = true;

/** RevenueCat-Berechtigung des Prüf-Pakets im Projekt winterdex (Webhook: PRUEFPAKET_ENTITLEMENT) */
export const PRUEFPAKET_BERECHTIGUNG = 'pruefpaket';

/**
 * Paddle-Einträge in RevenueCat (Projekt winterdex): dieselben öffentlichen Schlüssel wie die WinterDex-Kasse (registry.ts →
 * winterdex.paddleKasse, eine Stelle für beide), eigene Angebote: Live web_pruefpaket_live, Sandbox web_pruefpaket. Preise kommen
 * aus dem Angebot. Sandbox-Schlüssel für die Probe in .env.local (VITE_RC_PADDLE_SANDBOX_KEY) oder in der registry, danach leeren.
 */
const WD_PADDLE = APPS.find((a) => a.id === 'winterdex')?.paddleKasse;
export const PRUEFPAKET_KASSE: PaddleKasseEinstellung = {
  live: { rcKey: WD_PADDLE?.live?.rcKey ?? '', offering: 'web_pruefpaket_live' },
  sandbox: { rcKey: WD_PADDLE?.sandbox?.rcKey ?? '', offering: 'web_pruefpaket' },
};

/** Tarif-Texte (Titel, Hinweis, Reihenfolge) — die Preise zeigt die Kasse IMMER aus dem RevenueCat-Angebot */
export const PRUEFPAKET_PLAENE: WebPlan[] = [
  { pkg: '$rc_annual', title: 'Jährlich', price: '', per: 'pro Jahr', note: 'alle Prüf-Apps, ein Jahr lang', best: true, tag: 'Meist gewählt' },
  { pkg: '$rc_monthly', title: 'Monatlich', price: '', per: 'pro Monat', note: 'monatlich kündbar' },
];

/**
 * Preise des Prüf-Pakets für Texte OHNE Kasse (Weg in der App, Einstiegsseite) — wie bei Google Play und auf dexware.app
 * (landing-system/suite.js → suite, Neukunden seit 26.11.2026). Die Kasse selbst zeigt nur die Preise aus RevenueCat.
 */
export const PRUEFPAKET_PREISE = { monat: '24,99 €', jahr: '199,99 €' } as const;

/** Play-Adresse der App (ohne Herkunfts-Parameter — die gehören nur auf die Webseiten, landing-system/play-link.js) */
export function playAdresse(app: Pick<AppConfig, 'playId'>): string | null {
  return app.playId ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(app.playId)}` : null;
}

/** Einstieg vom Hub (dexware.app → „Im Browser kaufen“): Seite mit der Auswahl der Prüf-App für die Anmeldung */
export const PRUEFPAKET_EINSTIEG = '/pruefpaket';

/**
 * Kasse für das Prüf-Paket an — und womit? null = aus.
 *  · ?kasse=sandbox: nur mit Sandbox-Schlüssel (auch bei Schalter aus — für den Probekauf vor dem Start), nie Live.
 *  · sonst Live nur mit Schalter an UND gültigem pdl_-Schlüssel.
 */
export function pruefpaketKonfig(
  opt: { env?: Record<string, unknown>; search?: string } = {},
  live: boolean = PRUEFPAKET_WEB_LIVE,
): KasseKonfig | null {
  const sandbox = new URLSearchParams(opt.search ?? '').get('kasse') === 'sandbox';
  if (!sandbox && !live) return null;
  return kasseKonfig(PRUEFPAKET_KASSE, opt);
}

/** Was die Abo-Seite über das Konto wissen muss, bevor sie das Prüf-Paket im Browser verkauft (lib/pruefpaketStand.ts) */
export interface PruefpaketStand {
  /** suite-status kennt den Web-Kauf (Feld pruefpaket_web vorhanden) — sonst würde ein Kauf nichts freischalten */
  serverBereit: boolean;
  /** Suite aktiv laut Suite-Server (Play, Rechnung, Promo oder schon im Browser gekauft) */
  suiteAktiv: boolean;
  /** Prüf-Apps, in denen an diesem Konto ein Abo läuft (RevenueCat: pro, team…, suite) — Google Play rechnet nichts an */
  aboIn: string[];
  /** Prüf-Apps, deren Pro/Team im Browser gekauft wurde (Paddle, Einzel-Kasse seit 02.12.2026) — Paddle rechnet nichts an */
  webIn?: string[];
  /** Eine der Abfragen ist gescheitert → nichts verkaufen */
  unklar: boolean;
}

export type PruefpaketEntscheid =
  | { zeigen: true }
  | { zeigen: false; grund: 'laden' | 'server' | 'suite' | 'abo' | 'unklar'; text: string | null };

function aufzaehlen(namen: string[]): string {
  return namen.length > 1 ? `${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}` : (namen[0] ?? '');
}

/**
 * Darf das Prüf-Paket hier im Browser verkauft werden? Kein Doppelkauf: Paddle kann ein Google-Play-Abo nicht verrechnen —
 * läuft in einer der 9 Prüf-Apps schon ein Abo (Pro, Team oder Suite) oder die Suite (auch auf Rechnung), gibt es keine Kasse,
 * sondern einen Hinweis. Unklare Lage (Netz, Server) → keine Kasse. Server ohne Web-Kauf → keine Kasse (ohne Text).
 */
export function pruefpaketWebAngebot(stand: PruefpaketStand | null | undefined): PruefpaketEntscheid {
  if (!stand) return { zeigen: false, grund: 'laden', text: null };
  if (stand.unklar) {
    return {
      zeigen: false,
      grund: 'unklar',
      text: 'Ob an deinem Konto schon ein Abo einer Prüf-App läuft, konnten wir gerade nicht prüfen. Bitte lade die Seite später neu, bevor du das Prüf-Paket im Browser kaufst.',
    };
  }
  if (stand.suiteAktiv) return { zeigen: false, grund: 'suite', text: null };
  if (stand.aboIn.length > 0) {
    const n = aufzaehlen(stand.aboIn);
    return {
      zeigen: false,
      grund: 'abo',
      text: `An deinem Konto läuft schon ein Abo für ${n} (Google Play). Damit du nicht doppelt zahlst, gibt es das Prüf-Paket im Browser nur ohne laufendes Abo. So wechselst du: Kündige dein Abo bei Google Play (Play Store → Profilbild → Zahlungen & Abos → Abos) – sobald es abgelaufen ist, kannst du das Prüf-Paket hier kaufen. Oder wähle das Prüf-Paket gleich in der App (Reiter „Mehr“ → Kaufseite) und kündige danach dein bisheriges Abo bei Google Play. Fragen dazu: support@dexware.app.`,
    };
  }
  if (stand.webIn && stand.webIn.length > 0) {
    const n = aufzaehlen(stand.webIn);
    return {
      zeigen: false,
      grund: 'abo',
      text: `An deinem Konto läuft schon ein im Browser gekauftes Abo für ${n} (Paddle). Damit du nicht doppelt zahlst, gibt es das Prüf-Paket im Browser nur ohne laufendes Abo. So wechselst du: Kündige das Abo auf der Abo-Seite von ${n} („Abo bei Paddle verwalten“) oder über den Link in der Kaufbestätigung – sobald es abgelaufen ist, kannst du das Prüf-Paket hier kaufen. Fragen dazu: support@dexware.app.`,
    };
  }
  if (!stand.serverBereit) return { zeigen: false, grund: 'server', text: null };
  return { zeigen: true };
}
