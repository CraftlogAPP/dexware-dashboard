// Außenanlagen-Paket (SpielDex + BaumDex) im Browser kaufen — Paddle über RevenueCat (Alex 04.12.2026: „ja das Außenanlagen
// kannst du machen“, Preise 01.12.2026). Muster: Prüf-Paket im Browser (lib/pruefpaket.ts).
//
// Wie es läuft:
//  · Paddle hängt nur im RevenueCat-Projekt winterdex (dieselben öffentlichen pdl_-Schlüssel wie die WinterDex-Kasse). Das Paket
//    hat dort EIGENE Berechtigungen: `aussen` (Pro) und zusätzlich `aussen_team` (Team) — nie `pro`, `suite`, `team…`,
//    `baumdex_pro` oder `spieldex_…` (das wären WinterDex Pro bzw. die Einzel-Käufe).
//  · Gekauft wird unter der Dexware-ID (sha256 der E-Mail). Der Suite-Webhook schreibt app_pro_status (Zeile aussenweb);
//    suite-status zählt sie mit &app=spieldex und &app=baumdex als Pro (Feld `paket`). SpielDex-Team-Plätze: App-Server-Nachtrag.
//    BaumDex: Abo-Spiegel (der ganze Betrieb).
//  · Die Kasse steht auf der SpielDex-Abo-Seite (Konto der SpielDex-App) und auf /aussenanlagen (Einstieg vom Hub).
//
// SCHALTER AUSSEN_PAKET_WEB_LIVE: false = keine Live-Kasse (die Seite nennt Google Play/Rechnung bzw. „Bescheid geben“).
// Sandbox-Probe auch mit Schalter aus: …?kasse=sandbox UND Sandbox-Schlüssel (wie beim Prüf-Paket). Zusätzlich bleibt die Kasse
// aus, solange der Suite-Server das Paket nicht kennt (suite-status ohne Feld `paket`) — nie verkaufen, bevor ein Kauf freischaltet.
// Einschalten: Klickliste (Paddle-Produkte, RevenueCat-Berechtigungen + Angebot), Server ausrollen, Sandbox-Probekauf, dann true.
//
// Laufzeit-Imports nur paddleKasse.ts und registry.ts (wie pruefpaket.ts): tests/aussen-paket.test.mjs lädt die Datei direkt.
import type { WebPlan } from '../apps/registry';
import { APPS } from '../apps/registry';
import { kasseKonfig, type KasseKonfig, type PaddleKasseEinstellung } from './paddleKasse';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Kauf des Außenanlagen-Pakets im Browser freigeschaltet? (Live-Kasse) — AN seit 04.12.2026 (Sandbox-Probekauf Team Monat bestanden). */
export const AUSSEN_PAKET_WEB_LIVE = true;

/** Apps, auf deren Abo-Seite das Paket angeboten wird (Konten des Dashboards; BaumDex hat sein eigenes Portal) */
export const AUSSEN_ABO_APPS = ['spieldex'];

/** RevenueCat-Berechtigungen im Projekt winterdex (Webhook: _shared/aussen-paket.ts) */
export const AUSSEN_BERECHTIGUNG = 'aussen';
export const AUSSEN_TEAM_BERECHTIGUNG = 'aussen_team';

/** Paket-Kennungen im Angebot (RevenueCat): Pro = Standard-Kennungen, Team = eigene */
export const AUSSEN_PAKETE = {
  proJahr: '$rc_annual',
  proMonat: '$rc_monthly',
  teamJahr: 'team_jahr',
  teamMonat: 'team_monat',
} as const;

const WD_PADDLE = APPS.find((a) => a.id === 'winterdex')?.paddleKasse;
export const AUSSEN_KASSE: PaddleKasseEinstellung = {
  live: { rcKey: WD_PADDLE?.live?.rcKey ?? '', offering: 'web_aussen_live' },
  sandbox: { rcKey: WD_PADDLE?.sandbox?.rcKey ?? '', offering: 'web_aussen' },
};

/** Preise für Texte ohne Kasse (wie Hub, SpielDex-Landing und BaumDex-Portal: landing-system/aussenanlagen-paket-bald.js) */
export const AUSSEN_PREISE = {
  pro: { jahr: '119,99 €', monat: '19,99 €', einzelJahr: '169,98 €' },
  team: { jahr: '159,99 €', monat: '24,99 €', einzelJahr: '209,98 €' },
} as const;

/** Tarif-Texte; die Preise zeigt die Kasse IMMER aus dem RevenueCat-Angebot */
export const AUSSEN_PLAENE: WebPlan[] = [
  { pkg: AUSSEN_PAKETE.proJahr, get title() { return $t('rahmen.lib.aussenPaket.jaehrlich'); }, price: '', get per() { return $t('rahmen.lib.aussenPaket.proJahr'); }, get note() { return $t('rahmen.lib.aussenPaket.spieldexProBaumdexEin'); }, best: true, get tag() { return $t('rahmen.lib.aussenPaket.meistGewaehlt'); } },
  { pkg: AUSSEN_PAKETE.proMonat, get title() { return $t('rahmen.lib.aussenPaket.monatlich'); }, price: '', get per() { return $t('rahmen.lib.aussenPaket.proMonat'); }, get note() { return $t('rahmen.lib.aussenPaket.monatlichKuendbar'); } },
  { pkg: AUSSEN_PAKETE.teamJahr, get title() { return $t('rahmen.lib.aussenPaket.jaehrlich'); }, price: '', get per() { return $t('rahmen.lib.aussenPaket.proJahr'); }, get note() { return $t('rahmen.lib.aussenPaket.spieldexBis50Mitarbeiter'); }, best: true },
  { pkg: AUSSEN_PAKETE.teamMonat, get title() { return $t('rahmen.lib.aussenPaket.monatlich'); }, price: '', get per() { return $t('rahmen.lib.aussenPaket.proMonat'); }, get note() { return $t('rahmen.lib.aussenPaket.monatlichKuendbar'); } },
];

export const AUSSEN_GRUPPEN = [
  { get titel() { return $t('rahmen.lib.aussenPaket.aussenanlagenPaketPro'); }, get lead() { return $t('rahmen.lib.aussenPaket.spieldexProBis20'); }, pakete: [AUSSEN_PAKETE.proJahr, AUSSEN_PAKETE.proMonat] },
  { get titel() { return $t('rahmen.lib.aussenPaket.aussenanlagenPaketTeam'); }, get lead() { return $t('rahmen.lib.aussenPaket.spieldexTeamBis50'); }, pakete: [AUSSEN_PAKETE.teamJahr, AUSSEN_PAKETE.teamMonat] },
];

/** Berechtigung, die ein Paket-Kauf freischalten muss (Bestätigung nach dem Kauf) */
export function aussenBerechtigungFuer(pkg: string): string {
  return pkg === AUSSEN_PAKETE.teamJahr || pkg === AUSSEN_PAKETE.teamMonat ? AUSSEN_TEAM_BERECHTIGUNG : AUSSEN_BERECHTIGUNG;
}

/** Einstieg vom Hub (dexware.app → „Im Browser kaufen“) */
export const AUSSEN_EINSTIEG = '/aussenanlagen';

/**
 * Kasse für das Paket an — und womit? null = aus.
 *  · ?kasse=sandbox: nur mit Sandbox-Schlüssel (auch bei Schalter aus — Probekauf vor dem Start), nie Live.
 *  · sonst Live nur mit Schalter an UND gültigem pdl_-Schlüssel.
 */
export function aussenKonfig(opt: { env?: Record<string, unknown>; search?: string } = {}, live: boolean = AUSSEN_PAKET_WEB_LIVE): KasseKonfig | null {
  const sandbox = new URLSearchParams(opt.search ?? '').get('kasse') === 'sandbox';
  if (!sandbox && !live) return null;
  return kasseKonfig(AUSSEN_KASSE, opt);
}

/** Was der Suite-Server zu SpielDex bzw. BaumDex meldet (suite-status &app=…) */
export interface AussenAppLage {
  /** Server kennt das Paket (Feld `paket` vorhanden) */
  bereit: boolean;
  /** Paket läuft schon ('pro' | 'team') */
  paket: 'pro' | 'team' | null;
  /** eigenes Abo der App (Google Play, Browser, Sammel-App) — app_pro ohne Paket */
  eigenesAbo: boolean;
  /** Dexware Suite zählt hier (Bestand vom 26.11.2026) */
  suite: boolean;
  /** Ablauf laut Server */
  bis: string | null;
}

export interface AussenStand {
  spieldex: AussenAppLage | null;
  baumdex: AussenAppLage | null;
  /** eine Abfrage gescheitert → nichts verkaufen */
  unklar: boolean;
}

export type AussenEntscheid =
  | { zeigen: true }
  | { zeigen: false; grund: 'laden' | 'server' | 'paket' | 'abo' | 'unklar'; text: string | null };

/**
 * Darf das Paket hier im Browser verkauft werden? Kein Doppelkauf: Paddle kann ein laufendes Abo (Google Play oder Browser)
 * nicht verrechnen — läuft SpielDex oder BaumDex schon (eigenes Abo, Suite-Bestand, Rechnung) oder das Paket selbst, gibt es
 * keine Kasse, sondern einen Hinweis. Unklare Lage → keine Kasse. Server kennt das Paket nicht → keine Kasse (ohne Text).
 * Die BaumDex-Testphase (14 Tage im Portal) zählt nicht als Abo — wer testet, darf das Paket kaufen.
 */
export function aussenWebAngebot(stand: AussenStand | null | undefined): AussenEntscheid {
  if (!stand) return { zeigen: false, grund: 'laden', text: null };
  if (stand.unklar || !stand.spieldex || !stand.baumdex) {
    return {
      zeigen: false,
      grund: 'unklar',
      text: $t('rahmen.lib.aussenPaket.obAnDeinemKonto'),
    };
  }
  if (!stand.spieldex.bereit || !stand.baumdex.bereit) return { zeigen: false, grund: 'server', text: null };
  if (stand.spieldex.paket || stand.baumdex.paket) return { zeigen: false, grund: 'paket', text: null };
  const laeuft = [stand.spieldex.eigenesAbo || stand.spieldex.suite ? 'SpielDex' : null, stand.baumdex.eigenesAbo || stand.baumdex.suite ? 'BaumDex' : null]
    .filter(Boolean) as string[];
  if (laeuft.length) {
    const n = laeuft.join(' und ');
    return {
      zeigen: false,
      grund: 'abo',
      text: $t('rahmen.lib.aussenPaket.anDeinemKontoLaeuft', { n }),
    };
  }
  return { zeigen: true };
}

/** Antwort von suite-status → Lage einer App (null = unbrauchbare Antwort) */
export function aussenAppLage(j: unknown): AussenAppLage | null {
  if (!j || typeof j !== 'object') return null;
  const o = j as Record<string, unknown>;
  if (typeof o.active !== 'boolean') return null;
  const paket = o.paket === 'team' ? 'team' : o.paket === 'pro' ? 'pro' : null;
  return {
    bereit: 'paket' in o,
    paket,
    // app_pro schließt seit 04.12.2026 das Paket ein → eigenes Abo nur, wenn kein Paket läuft
    eigenesAbo: o.app_pro === true && !paket,
    suite: o.suite === true,
    bis: typeof o.expires_at === 'string' ? o.expires_at : null,
  };
}

type Holer = (url: string, init?: RequestInit) => Promise<Response>;

/** Lage für die Kauf-Entscheidung: suite-status mit &app=spieldex und &app=baumdex (Webhook-Stand aller Kaufwege) */
export async function ladeAussenStand(dexId: string, suite: { url: string; anon: string }, holen: Holer = (u, i) => fetch(u, i)): Promise<AussenStand> {
  let unklar = false;
  const frage = async (app: string): Promise<AussenAppLage | null> => {
    try {
      const res = await holen(`${suite.url}/suite-status?app_user_id=${encodeURIComponent(dexId)}&app=${app}`, {
        headers: { Authorization: `Bearer ${suite.anon}`, apikey: suite.anon },
      });
      if (!res.ok) throw new Error(`suite-status ${res.status}`);
      const lage = aussenAppLage(await res.json());
      if (!lage) unklar = true;
      return lage;
    } catch {
      unklar = true;
      return null;
    }
  };
  const [spieldex, baumdex] = await Promise.all([frage('spieldex'), frage('baumdex')]);
  return { spieldex, baumdex, unklar };
}
