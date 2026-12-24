// Pro (und Team-Stufen) der Einzel-Apps im Browser kaufen — Paddle über RevenueCat (Alex-Go 02.12.2026: „Paddle für alle
// Einzel-Apps“, zusätzlich zu Google Play).
//
// Wie es läuft (Server: dexware-suite supabase/functions/_shared/web-einzel.ts, docs/paddle-einzel-2026-12-02.md):
//  · Paddle hängt nur im RevenueCat-Projekt winterdex (dieselben öffentlichen pdl_-Schlüssel wie die WinterDex-Kasse und das
//    Prüf-Paket). Jede App und jede Stufe hat dort eine EIGENE Berechtigung `<kürzel>_<stufe>` (gurtdex_pro, gurtdex_team,
//    laufzettel_team15 …) — nie pro/suite/team…/familie_pro (die schalten im Projekt winterdex WinterDex frei).
//  · Angebot je App: Live `web_<kürzel>_live`, Sandbox `web_<kürzel>`. Pakete: Pro `$rc_annual`/`$rc_monthly`, jede andere
//    Stufe s `<s>_annual`/`<s>_monthly`. Preise kommen IMMER aus dem Angebot.
//  · Gekauft wird unter der Dexware-ID (sha256 der E-Mail). Der Webhook schreibt eine eigene Zeile je App und Stufe;
//    suite-status (&app=<kürzel>) rechnet sie in `active`/`app_pro` ein und meldet `app_web` (true/false — dass das Feld da
//    ist, heißt: der Server kennt den Web-Kauf) und `app_web_stufe`.
//
// SCHALTER — EINE Stelle: Objekte RUNDE1 (live seit 02.12.2026) und RUNDE2 (Zeilen auskommentiert, je App einkommentieren) unten.
//  · <app>: { live: [Stufen, die live verkauft werden], nachtragOk } — daraus ergeben sich EINZEL_KASSEN[<app>].live und
//    stufen[].live.
//  · nachtragOk — App-DB-Nachtrag NACHTRAG-WEB-KAUF-2026-12-02.sql im Projekt der App eingespielt (Kontrollzeile
//    web_kauf_ok = true). Stufen mit `nachtrag: true` (Team-Plätze, AngebotDex, Laufzettel, Wechselzeit) werden live NUR mit
//    nachtragOk verkauft — sonst käme der Kauf am App-Server nicht an.
//  · Sandbox-Probe geht auch mit Schaltern aus: Adresse …/abo?kasse=sandbox UND Sandbox-Schlüssel (VITE_RC_PADDLE_SANDBOX_KEY in
//    .env.local oder winterdex.paddleKasse.sandbox.rcKey) — dann alle Stufen (kein echtes Geld; der Webhook übernimmt
//    Testkäufe nur für freigegebene Testkonten).
//  · Zusätzlich verkauft die Abo-Seite nur, wenn der Suite-Server den Web-Kauf kennt (Feld app_web) — nie, bevor ein Kauf
//    auch freischaltet.
//
// Kein Doppelkauf (Paddle kann ein Google-Play-Abo nicht verrechnen): läuft für die App schon ein Abo (Play, Sammel-App,
// Suite bzw. Prüf-Paket, Bestand, Browser) oder Pro über den Betrieb → keine Kasse. Unklare Lage → keine Kasse.
//
// Laufzeit-Imports nur registry.ts und paddleKasse.ts (beide ohne weitere): tests/einzel-kasse.test.mjs lädt die Datei direkt.
import { APPS, type WebPlan } from '../apps/registry';
import { kasseKonfig, type KasseKonfig, type PaddleKasseEinstellung } from './paddleKasse';
import { dexwareRechtUrl } from './dexwareRecht';
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export interface EinzelStufe {
  /** Stufe wie im App-eigenen RevenueCat-Projekt bzw. bei Google Play (pro, team, teamxl, team3 …) */
  stufe: string;
  /** Anzeige, z. B. „Pro“, „Team“, „Team 5“ */
  titel: string;
  /** Eine Zeile unter dem Titel (was die Stufe bringt) */
  lead: string;
  /** Verkauf dieser Stufe freigeschaltet (Live) */
  live: boolean;
  /** Kommt erst mit dem App-DB-Nachtrag am App-Server an (Team-Plätze, Tarif, Familie) */
  nachtrag: boolean;
}

export interface EinzelKasse {
  /** Kürzel bei suite-status (&app=…) und Teil der Berechtigungen/Angebote */
  kuerzel: string;
  /** Live-Kasse dieser App */
  live: boolean;
  /** App-DB-Nachtrag (NACHTRAG-WEB-KAUF-2026-12-02.sql) im Projekt der App eingespielt, Kontrollzeile web_kauf_ok = true */
  nachtragOk: boolean;
  /** Stufen in aufsteigender Reihenfolge (wie _shared/web-einzel.ts im Suite-Repo) */
  stufen: EinzelStufe[];
}

const ST = (stufe: string, titel: string, lead: string, nachtrag: boolean): EinzelStufe => ({ stufe, titel, lead, live: false, nachtrag });
/** Prüf-Apps, SpielDex, KfzDex: Pro bis 20 · Team bis 50 · Team XL bis 100 Mitarbeiter (Plätze über sync_seat_limit) */
const PRUEF = (kuerzel: string, proLead: string): EinzelKasse => ({
  kuerzel,
  live: false,
  nachtragOk: false,
  stufen: [
    ST('pro', $t('rahmen.lib.einzelKasse.pro'), proLead, false),
    ST('team', $t('rahmen.lib.einzelKasse.team'), $t('rahmen.lib.einzelKasse.allesAusProTeam'), true),
    ST('teamxl', $t('rahmen.lib.einzelKasse.teamXl'), $t('rahmen.lib.einzelKasse.allesAusProTeam2'), true),
  ],
});
const NUR_PRO = (kuerzel: string, lead: string): EinzelKasse => ({ kuerzel, live: false, nachtragOk: false, stufen: [ST('pro', $t('rahmen.lib.einzelKasse.pro'), lead, false)] });

/** Schalter einer App: `live` = Stufen, die live verkauft werden; `nachtragOk` = App-DB-Nachtrag eingespielt (web_kauf_ok = true) */
export type Schalter = { live: string[]; nachtragOk: boolean };

/**
 * SCHALTER — HIER umlegen (Klickliste, Einrichtungs-Sitzung). Je App (registry-id) eine Zeile; fehlt die App = alles aus.
 * Rückweg: Zeile entfernen bzw. wieder auskommentieren — bestehende Web-Käufe laufen weiter und schalten weiter frei.
 * Runde 1 (Alex-Go 02.12.2026, live seit 02.12.2026 abends): Pro der 14 Apps ohne App-DB-Nachtrag.
 */
const RUNDE1: Record<string, Schalter> = {
  gurtdex: { live: ['pro'], nachtragOk: false },
  toredex: { live: ['pro'], nachtragOk: false },
  geruestdex: { live: ['pro'], nachtragOk: false },
  feuerdex: { live: ['pro'], nachtragOk: false },
  leiterdex: { live: ['pro'], nachtragOk: false },
  regaldex: { live: ['pro'], nachtragOk: false },
  hebedex: { live: ['pro'], nachtragOk: false },
  pruefdex: { live: ['pro'], nachtragOk: false },
  spieldex: { live: ['pro'], nachtragOk: false },
  kfzdex: { live: ['pro'], nachtragOk: false },
  schutzdex: { live: ['pro'], nachtragOk: false },
  tourdex: { live: ['pro'], nachtragOk: false },
  craftdex: { live: ['pro'], nachtragOk: false },
  dokudex: { live: ['pro'], nachtragOk: false },
};

/**
 * Runde 2 (Alex-Go 02.12.2026 22:00): Team-Stufen der 10 Apps mit Team, AngebotDex, Laufzettel, Wechselzeit. Je App ERST
 * einkommentieren, wenn im Projekt der App die Kontrollzeile des Nachtrags `web_kauf_ok = true` war (NACHTRAEGE-JE-KONTO)
 * und Paddle/RevenueCat die Pakete der Stufen haben — die Zeile ersetzt dann die Zeile aus Runde 1. Laufzettel und
 * Wechselzeit: Kaufseite „Tarif“ bzw. „Familie Pro“ im Bereich der App (erscheint erst mit der Zeile).
 * tests/einzel-kasse.test.mjs [1] prüft jede Zeile (auch die auskommentierten) auf genau diese Form.
 */
const RUNDE2: Record<string, Schalter> = {
  gurtdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  toredex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  geruestdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  feuerdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  leiterdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  regaldex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  hebedex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  pruefdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  spieldex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  kfzdex: { live: ['pro', 'team', 'teamxl'], nachtragOk: true },
  installateurdex: { live: ['pro', 'team3', 'team5', 'team10'], nachtragOk: true },
  pinndex: { live: ['team5', 'team15', 'team40'], nachtragOk: true },
  wechselzeit: { live: ['pro'], nachtragOk: true },
};

export const SCHALTER: Record<string, Schalter> = { ...RUNDE1, ...RUNDE2 };

/**
 * Einzel-Kassen je App (Schlüssel = id in registry.ts). NICHT hier: WinterDex (eigene Kasse, registry paddleKasse), BaumDex
 * (eigenes Portal), ObjektDex/Ganzjahres-Paket (eigene Runde), Mietzeuge (Einmalkauf je Wohnung, eigener Weg).
 * HausDex hat keinen Bereich im Dashboard — der Server kennt hausdex_pro schon, eine Kasse braucht erst einen Kaufort.
 */
const BASIS: Record<string, EinzelKasse> = {
  gurtdex: PRUEF('gurtdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon')),
  toredex: PRUEF('toredex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon2')),
  geruestdex: PRUEF('geruestdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon3')),
  feuerdex: PRUEF('feuerdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon4')),
  leiterdex: PRUEF('leiterdex', $t('rahmen.lib.einzelKasse.unbegrenztLeiternUndTritte')),
  regaldex: PRUEF('regaldex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon5')),
  hebedex: PRUEF('hebedex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon6')),
  pruefdex: PRUEF('pruefdex', $t('rahmen.lib.einzelKasse.unbegrenztGeraeteUndPruefungen')),
  spieldex: PRUEF('spieldex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon7')),
  kfzdex: PRUEF('kfzdex', $t('rahmen.lib.einzelKasse.unbegrenztFahrzeugeUndFahrer')),
  schutzdex: NUR_PRO('schutzdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon8')),
  tourdex: NUR_PRO('tourdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon9')),
  craftdex: NUR_PRO('craftdex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon10')),
  dokudex: NUR_PRO('dokudex', $t('rahmen.lib.einzelKasse.alleProFunktionenVon11')),
  // AngebotDex (id installateurdex): Tarif am Server über org.plan (sync_seat_limit) → jede Stufe erst mit dem Nachtrag
  installateurdex: {
    kuerzel: 'installateurdex',
    live: false,
    nachtragOk: false,
    stufen: [
      ST('pro', $t('rahmen.lib.einzelKasse.pro'), $t('rahmen.lib.einzelKasse.alleProFunktionenFuer'), true),
      ST('team3', $t('rahmen.lib.einzelKasse.team3'), $t('rahmen.lib.einzelKasse.allesAusProBis'), true),
      ST('team5', $t('rahmen.lib.einzelKasse.team5'), $t('rahmen.lib.einzelKasse.allesAusProBis2'), true),
      ST('team10', $t('rahmen.lib.einzelKasse.team10'), $t('rahmen.lib.einzelKasse.allesAusProBis3'), true),
    ],
  },
  // Laufzettel (id pinndex): nur Team-Stufen, Plätze über sync_seat_limit — erst mit dem Nachtrag. Bereich ohne Abo-Seite.
  pinndex: {
    kuerzel: 'laufzettel',
    live: false,
    nachtragOk: false,
    stufen: [
      ST('team5', $t('rahmen.lib.einzelKasse.team5'), $t('rahmen.lib.einzelKasse.bis5Monteure'), true),
      ST('team15', $t('rahmen.lib.einzelKasse.team15'), $t('rahmen.lib.einzelKasse.bis15Monteure'), true),
      ST('team40', $t('rahmen.lib.einzelKasse.team40'), $t('rahmen.lib.einzelKasse.bis40Monteure'), true),
    ],
  },
  // Wechselzeit: Familie Pro (family_pro_active) — erst mit dem Nachtrag. Verbraucher-App, Bereich ohne Abo-Seite.
  wechselzeit: {
    kuerzel: 'wechselzeit',
    live: false,
    nachtragOk: false,
    stufen: [ST('pro', $t('rahmen.lib.einzelKasse.familiePro'), $t('rahmen.lib.einzelKasse.fuerBeideElternDer'), true)],
  },
};

/** Schalter auf die Grundtabelle anwenden (rein, für Tests auch mit eigenen Schaltern) */
export function mitSchaltern(
  basis: Record<string, EinzelKasse>,
  schalter: Record<string, Schalter>,
): Record<string, EinzelKasse> {
  return Object.fromEntries(
    Object.entries(basis).map(([id, k]) => {
      const s = Object.prototype.hasOwnProperty.call(schalter, id) ? schalter[id] : null;
      const an = new Set(s?.live ?? []);
      const stufen = k.stufen.map((x) => ({ ...x, live: an.has(x.stufe) }));
      return [id, { ...k, live: stufen.some((x) => x.live), nachtragOk: !!s?.nachtragOk, stufen }];
    }),
  );
}

/** Einzel-Kassen mit den Schaltern oben */
export const EINZEL_KASSEN: Record<string, EinzelKasse> = mitSchaltern(BASIS, SCHALTER);

/** Einzel-Kasse der App (registry-id) oder null */
export function einzelKasseFuer(appId: string): EinzelKasse | null {
  return Object.prototype.hasOwnProperty.call(EINZEL_KASSEN, appId) ? EINZEL_KASSEN[appId] : null;
}

/**
 * „Verträge hier kündigen“ (§ 312k BGB): Apps, deren Website eine Kündigungsseite kuendigen.html hat (Funktion
 * vertrag-kuendigen im Suite-Repo, Tabelle APPS). Wechselzeit seit 03.12.2026; DokuDex, TourDex, CraftDex seit 04.12.2026
 * (Pro im Browser seit 02.12.2026, Verbraucher können kaufen).
 * Seit 09.12.2026: alle übrigen Apps mit Kauf im Browser (und die WinterDex-Kasse) über die zentrale Seite
 * dexware.app/kuendigen.html?app=<kürzel> (vertrag-kuendigen, zentralApp; Liste ZENTRAL in landing-system/kuendigung.js).
 */
export const KUENDIGUNG_SEITE: readonly string[] = ['wechselzeit', 'dokudex', 'tourdex', 'craftdex'];

/** Zentrale Seiten auf dexware.app (09.12.2026): Kündigung (§ 312k BGB) und Widerruf (§ 356a BGB, § 13a FAGG) */
export const ZENTRAL_KUENDIGEN = 'https://dexware.app/kuendigen.html';
export const ZENTRAL_WIDERRUFEN = 'https://dexware.app/widerrufen.html';

/** Kürzel der App für die zentralen Seiten (= Schlüssel in vertrag-kuendigen APPS), solange sie im Browser verkauft wird */
function browserKuerzel(appId: string): string | undefined {
  const k = einzelKasseFuer(appId);
  if (k?.live) return k.kuerzel;
  // WinterDex: eigene Kasse (registry winterdex.paddleKasse), nicht in EINZEL_KASSEN
  if (appId === 'winterdex' && kasseKonfig(APPS.find((a) => a.id === 'winterdex')?.paddleKasse)) return 'winterdex';
  return undefined;
}

/** Ziel des Links „Verträge hier kündigen“ — nur, solange die App im Browser verkauft wird (Kasse live), sonst undefined */
export function kuendigenUrl(app: { id: string; landingUrl: string }): string | undefined {
  const kuerzel = browserKuerzel(app.id);
  if (!kuerzel) return undefined;
  return KUENDIGUNG_SEITE.includes(app.id) ? `${app.landingUrl}/kuendigen.html` : dexwareRechtUrl('kuendigen', `?app=${kuerzel}`);
}

/**
 * „Verträge hier kündigen“ für Pakete aus dem Browser (23.12.2026): Schlüssel in vertrag-kuendigen APPS —
 * ganzjahr = WinterDex + ObjektDex, aussen = SpielDex + BaumDex, dexware = Prüf-Paket (Dexware Suite).
 */
export function paketKuendigenUrl(paket: 'ganzjahr' | 'aussen' | 'dexware'): string {
  return dexwareRechtUrl('kuendigen', `?app=${paket}`);
}

/** Ziel des Links „Vertrag widerrufen“ (zentrale Seite, App vorgewählt) — nur mit Kauf im Browser, sonst undefined */
export function widerrufenUrl(app: { id: string }): string | undefined {
  const kuerzel = browserKuerzel(app.id);
  return kuerzel ? dexwareRechtUrl('widerrufen', `?app=${kuerzel}`) : undefined;
}

/** RevenueCat-Berechtigung einer Stufe im Projekt winterdex */
export function berechtigung(k: Pick<EinzelKasse, 'kuerzel'>, stufe: string): string {
  return `${k.kuerzel}_${stufe}`;
}

/** Paket-Kennungen einer Stufe im Angebot (Jahr, Monat) */
export function paketeDerStufe(stufe: string): [string, string] {
  return stufe === 'pro' ? ['$rc_annual', '$rc_monthly'] : [`${stufe}_annual`, `${stufe}_monthly`];
}

/** Stufe zu einer Paket-Kennung (null = gehört zu keiner Stufe) */
export function stufeDesPakets(pkg: string): string | null {
  if (pkg === '$rc_annual' || pkg === '$rc_monthly') return 'pro';
  const m = /^([a-z0-9]+)_(annual|monthly)$/.exec(pkg);
  return m && m[1] !== 'pro' ? m[1] : null;
}

/** Tarif-Texte je Stufe (Titel, Hinweis, Reihenfolge) — die Preise zeigt die Kasse IMMER aus dem RevenueCat-Angebot */
export function plaeneDerStufe(stufe: string): WebPlan[] {
  const [jahr, monat] = paketeDerStufe(stufe);
  return [
    { pkg: jahr, title: $t('rahmen.lib.einzelKasse.jaehrlich'), price: '', per: $t('rahmen.lib.einzelKasse.proJahr'), note: $t('rahmen.lib.einzelKasse.verlaengertSichAutomatischUm'), best: true, tag: $t('rahmen.lib.einzelKasse.meistGewaehlt') },
    { pkg: monat, title: $t('rahmen.lib.einzelKasse.monatlich'), price: '', per: $t('rahmen.lib.einzelKasse.proMonat'), note: $t('rahmen.lib.einzelKasse.verlaengertSichMonatlichZum') },
  ];
}

/** Paddle-Einträge: dieselben öffentlichen Schlüssel wie die WinterDex-Kasse (registry winterdex.paddleKasse, eine Stelle) */
export function einzelEinstellung(k: Pick<EinzelKasse, 'kuerzel'>): PaddleKasseEinstellung {
  const wd = APPS.find((a) => a.id === 'winterdex')?.paddleKasse;
  return {
    live: { rcKey: wd?.live?.rcKey ?? '', offering: `web_${k.kuerzel}_live` },
    sandbox: { rcKey: wd?.sandbox?.rcKey ?? '', offering: `web_${k.kuerzel}` },
  };
}

/**
 * Bereiche in mehreren Sprachen, in denen wir im Browser nur in deutscher Oberfläche verkaufen (24.12.2026: neue Länder erst
 * mit Freigabe; in den Ländern der App läuft der Kauf über Google Play). Das betrifft NUR die Kaufkarte: Wer schon ein Abo aus
 * dem Browser hat, sieht, verwaltet und kündigt es in jeder Sprache (ladeEinzelServer, kuendigenUrl, widerrufenUrl hängen nicht
 * daran). Test: tests/tourdex-land.test.mjs.
 */
export const KAUF_NUR_DEUTSCH: ReadonlySet<string> = new Set(['tourdex', 'craftdex', 'dokudex', 'kfzdex']);

/**
 * Kasse der App an — und womit? null = aus.
 *  · KAUF_NUR_DEUTSCH: in anderen Sprachen immer aus, auch die Sandbox.
 *  · ?kasse=sandbox: nur mit Sandbox-Schlüssel (auch bei Schalter aus — für den Probekauf vor dem Start), nie Live.
 *  · sonst Live nur mit Schalter an, mindestens einer verkaufbaren Stufe UND gültigem pdl_-Schlüssel.
 */
export function einzelKonfig(
  appId: string,
  opt: { env?: Record<string, unknown>; search?: string } = {},
  kassen: Record<string, EinzelKasse> = EINZEL_KASSEN,
): KasseKonfig | null {
  const k = Object.prototype.hasOwnProperty.call(kassen, appId) ? kassen[appId] : null;
  if (!k) return null;
  if (KAUF_NUR_DEUTSCH.has(appId) && $sprache() !== 'de') return null;
  const sandbox = new URLSearchParams(opt.search ?? '').get('kasse') === 'sandbox';
  if (!sandbox && (!k.live || stufenZumVerkauf(k, 'live').length === 0)) return null;
  return kasseKonfig(einzelEinstellung(k), opt);
}

/**
 * Welche Stufen werden verkauft? Live: Stufe live UND (kein Nachtrag nötig ODER Nachtrag eingespielt). Sandbox: alle
 * (Probekauf ohne echtes Geld).
 */
export function stufenZumVerkauf(k: EinzelKasse, modus: KasseKonfig['modus']): EinzelStufe[] {
  if (modus === 'sandbox') return k.stufen;
  return k.live ? k.stufen.filter((s) => s.live && (!s.nachtrag || k.nachtragOk)) : [];
}

/** Stufe zur Berechtigung bzw. zur Server-Stufe (app_web_stufe) */
export function stufeInfo(k: EinzelKasse, stufe: string | null | undefined): EinzelStufe | null {
  return k.stufen.find((s) => s.stufe === stufe) ?? null;
}

/** Name einer Stufe für Texte: „GurtDex Pro“, „GurtDex Team XL“, „Wechselzeit Familie Pro“ (unbekannt → Pro) */
export function stufenName(app: { name: string }, kasse: EinzelKasse, stufe: string | null | undefined): string {
  return `${app.name} ${stufeInfo(kasse, stufe)?.titel ?? $t('rahmen.lib.einzelKasse.pro')}`;
}

// ---------------------------------------------------------------------------- Lage des Kontos

/** Was die Abo-Seite über das Konto wissen muss, bevor sie die App im Browser verkauft (lib/einzelKasseStand.ts) */
export interface EinzelStand {
  /** suite-status kennt den Web-Kauf (Feld app_web vorhanden) — sonst würde ein Kauf nichts freischalten */
  serverBereit: boolean;
  /** Im Browser gekauft und laufend (Suite-Server, app_web) */
  webAktiv: boolean;
  /** Höchste laufende Web-Stufe laut Suite-Server */
  webStufe: string | null;
  /** Ablauf laut Suite-Server (bei Web-Kauf der spätere Termin aller Quellen) */
  bis: string | null;
  /** Pro dieser App läuft schon (Suite-Server `active` mit &app: Play-Abo, Sammel-App, Suite/Prüf-Paket, Bestand, Gutschein) */
  aktivHier: boolean;
  /** Im RevenueCat-Projekt der App läuft ein Abo (pro, team…, suite) — Google Play rechnet nichts an */
  playAbo: boolean;
  /** Eine der Abfragen ist gescheitert → nichts verkaufen */
  unklar: boolean;
}

export type EinzelEntscheid =
  | { zeigen: true }
  | { zeigen: false; grund: 'laden' | 'unklar' | 'web' | 'aktiv' | 'abo' | 'server'; text: string | null };

/**
 * Darf die App hier im Browser verkauft werden? Kein Doppelkauf: läuft schon ein Abo (auch im Browser) oder Pro aus einer
 * anderen Quelle, gibt es keine Kasse. Laufendes Google-Play-Abo → Hinweis, wie man wechselt. Unklar → keine Kasse (mit
 * Text). Server ohne Web-Kauf → keine Kasse (ohne Text).
 */
export function einzelWebAngebot(appName: string, stand: EinzelStand | null | undefined): EinzelEntscheid {
  if (!stand) return { zeigen: false, grund: 'laden', text: null };
  if (stand.unklar) {
    return {
      zeigen: false,
      grund: 'unklar',
      text: $t('rahmen.lib.einzelKasse.obAnDeinemKonto', { appName }),
    };
  }
  if (stand.webAktiv) return { zeigen: false, grund: 'web', text: null };
  if (stand.playAbo) {
    return {
      zeigen: false,
      grund: 'abo',
      text: $t('rahmen.lib.einzelKasse.anDeinemKontoLaeuft', { appName }),
    };
  }
  if (stand.aktivHier) return { zeigen: false, grund: 'aktiv', text: null };
  if (!stand.serverBereit) return { zeigen: false, grund: 'server', text: null };
  return { zeigen: true };
}
