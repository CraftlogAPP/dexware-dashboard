// Prüft das Prüf-Paket im Browser (src/lib/pruefpaket.ts, src/lib/pruefpaketStand.ts, components/PruefpaketKaufweg.tsx,
// AboPage.tsx, pages/PruefpaketKaufen.tsx) — ohne Netz: Suite-Server und RevenueCat sind nachgebaut.
//
// Worum es geht (Alex 02.12.2026: „Paddle und Google Play“, Paywall dicht):
//   • Kasse NUR mit Schalter (bzw. Sandbox nur mit ?kasse=sandbox + Sandbox-Schlüssel), nie mit geheimem Schlüssel
//   • kein Doppelkauf: laufendes Abo in einer der 9 Prüf-Apps oder Suite (Play, Rechnung, Browser) → keine Kasse
//   • unklare Lage (Netz/Server) → keine Kasse; Suite-Server ohne Web-Kauf (kein Feld pruefpaket_web) → keine Kasse
//   • gekauft wird die Berechtigung `pruefpaket` (nie `suite`/`pro` im Projekt winterdex) — ein vorhandenes WinterDex Pro
//     „bestätigt“ den Kauf nicht
//   • Abo-Seite der Prüf-Apps: statt ausgegrauter Preis-Kacheln der Weg über Google Play/Rechnung; Browser-Kauf verwaltet bei Paddle
//
//   Aufruf:  node tests/pruefpaket-kauf.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { appOrdner } from './app-stand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const P = await import(pathToFileURL(path.join(root, 'src/lib/pruefpaket.ts')).href);
const S = await import(pathToFileURL(path.join(root, 'src/lib/pruefpaketStand.ts')).href);
const K = await import(pathToFileURL(path.join(root, 'src/lib/paddleKasse.ts')).href);
const R = await import(pathToFileURL(path.join(root, 'src/apps/registry.ts')).href);

let ok = 0;
let bad = 0;
function check(name, cond, detail) {
  if (cond) ok += 1;
  else bad += 1;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const teil = (t) => console.log(`\n[${t}]`);
const lies = (f) => readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
const SAND = 'pdl_SandBeispiel456';
const WD = R.getApp('winterdex');

// ============================================================================ [1] Schalter
teil('1 Schalter: Kasse nur mit Schalter bzw. ausdrücklicher Sandbox');
check('Stand im Repo: PRUEFPAKET_WEB_LIVE = true (live seit 02.12.2026)', P.PRUEFPAKET_WEB_LIVE === true);
const standard = P.pruefpaketKonfig({ env: {}, search: '' });
check('Stand im Repo (ohne Bau-Variablen) → Live-Kasse mit dem Schlüssel von „winterdex (Paddle Live)“ und Angebot web_pruefpaket_live',
  standard?.modus === 'live' && standard.rcKey === WD?.paddleKasse?.live?.rcKey && /^pdl_LqRQ/.test(standard.rcKey) && standard.offering === 'web_pruefpaket_live', standard);
check('Schalter aus → keine Kasse', P.pruefpaketKonfig({ env: {}, search: '' }, false) === null);
check('Schalter aus, ?kasse=sandbox ohne Sandbox-Schlüssel → keine Kasse (nie stillschweigend Live)', P.pruefpaketKonfig({ env: {}, search: '?kasse=sandbox' }, false) === null);
check('Schalter an, ?kasse=sandbox ohne Sandbox-Schlüssel → keine Kasse (nie stillschweigend Live)', P.pruefpaketKonfig({ env: {}, search: '?kasse=sandbox' }, true) === null);
const sb = P.pruefpaketKonfig({ env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '?kasse=sandbox' }, false);
check('Sandbox-Probe (Schalter aus): ?kasse=sandbox + Sandbox-Schlüssel → Angebot web_pruefpaket', sb?.modus === 'sandbox' && sb.rcKey === SAND && sb.offering === 'web_pruefpaket', sb);
check('Sandbox-Schlüssel allein (ohne ?kasse=sandbox) schaltet nichts ein', P.pruefpaketKonfig({ env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '' }, false) === null);
const sbLive = P.pruefpaketKonfig({ env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '' }, true);
check('Schalter an + Sandbox-Schlüssel ohne ?kasse=sandbox → Live (der Sandbox-Schlüssel wird nie zur Live-Kasse)', sbLive?.modus === 'live' && sbLive.rcKey !== SAND, sbLive);
const live = P.pruefpaketKonfig({ env: {}, search: '' }, true);
check('Schalter an → Live mit dem Schlüssel von „winterdex (Paddle Live)“ (registry, eine Stelle) und Angebot web_pruefpaket_live',
  live?.modus === 'live' && live.rcKey === WD?.paddleKasse?.live?.rcKey && /^pdl_/.test(live.rcKey) && live.offering === 'web_pruefpaket_live', live);
check('Angebot ist NICHT das WinterDex-Angebot (web_pro_live)', live?.offering !== WD?.paddleKasse?.live?.offering);
check('geheimer Paddle-API-Schlüssel als Bau-Variable → keine Kasse', P.pruefpaketKonfig({ env: { VITE_RC_PADDLE_KEY: 'pdl_live_apikey_abc123' }, search: '' }, true) === null);
check('Berechtigung heißt pruefpaket (nie suite/pro: die gelten im Projekt winterdex als WinterDex Pro)', P.PRUEFPAKET_BERECHTIGUNG === 'pruefpaket');

// ============================================================================ [2] Entscheidung
teil('2 Kein Doppelkauf, keine Kasse bei unklarer Lage');
const gut = { serverBereit: true, suiteAktiv: false, aboIn: [], unklar: false };
check('Lage lädt noch → keine Kasse, kein Text', P.pruefpaketWebAngebot(null).zeigen === false && P.pruefpaketWebAngebot(null).text === null);
check('alles frei → Kasse', P.pruefpaketWebAngebot(gut).zeigen === true);
let e = P.pruefpaketWebAngebot({ ...gut, unklar: true });
check('Abfrage gescheitert → keine Kasse + Hinweis „später neu laden“', !e.zeigen && e.grund === 'unklar' && /später neu/.test(e.text ?? ''), e);
e = P.pruefpaketWebAngebot({ ...gut, suiteAktiv: true });
check('Suite läuft (Play, Rechnung, Promo, Browser) → keine Kasse', !e.zeigen && e.grund === 'suite', e);
e = P.pruefpaketWebAngebot({ ...gut, aboIn: ['LeiterDex', 'FeuerDex'] });
check('Abo in anderen Prüf-Apps (Google Play) → keine Kasse, Text nennt die Apps und warum', !e.zeigen && e.grund === 'abo' && /LeiterDex und FeuerDex/.test(e.text) && /nicht doppelt/.test(e.text), e);
e = P.pruefpaketWebAngebot({ ...gut, serverBereit: false });
check('Suite-Server kennt den Web-Kauf noch nicht → keine Kasse (Kauf würde nichts freischalten)', !e.zeigen && e.grund === 'server', e);
e = P.pruefpaketWebAngebot({ serverBereit: false, suiteAktiv: false, aboIn: ['GurtDex'], unklar: false });
check('Abo-Hinweis auch, wenn der Server noch alt ist (Reihenfolge: erst Kunde schützen)', !e.zeigen && e.grund === 'abo', e);

// ============================================================================ [3] Lage laden (Nachbau Suite-Server + RevenueCat)
teil('3 Lage laden: Suite-Server + RevenueCat aller 9 Prüf-Apps');
const APPS9 = R.SUITE_APPS;
check('9 Prüf-Apps mit öffentlichem RevenueCat-Schlüssel', APPS9.length === 9 && APPS9.every((a) => /^goog_/.test(a.revenueCat ?? '')), APPS9.map((a) => a.id));
const JETZT = Date.parse('2026-12-02T12:00:00Z');
function nachbau({ suite = { active: false, suite: false, pruefpaket_web: false }, suiteStatus = 200, rc = {}, rcStatus = {} } = {}) {
  const aufrufe = [];
  const holen = async (url, init) => {
    aufrufe.push(url);
    if (url.startsWith('https://jsrfxentjqfmpusaubyw.supabase.co/functions/v1/suite-status?')) {
      if (/[?&]app=/.test(url)) throw new Error('ohne ?app= erwartet');
      return new Response(JSON.stringify(suite), { status: suiteStatus });
    }
    const m = /^https:\/\/api\.revenuecat\.com\/v1\/subscribers\/([0-9a-f]+)$/.exec(url);
    if (!m) throw new Error('Netz im Test: ' + url);
    const key = String(init?.headers?.Authorization ?? '').replace('Bearer ', '');
    const app = APPS9.find((a) => a.revenueCat === key) ?? (WD?.revenueCat === key ? WD : null);
    if (!app) throw new Error('unbekannter Schlüssel');
    if (rcStatus[app.id]) return new Response('{}', { status: rcStatus[app.id] });
    return new Response(JSON.stringify({ subscriber: { entitlements: rc[app.id] ?? {}, subscriptions: {}, management_url: null } }), { status: 200 });
  };
  return { holen, aufrufe };
}
const ID = 'a'.repeat(64);
let n = nachbau({ suite: { active: false, suite: false } });
let st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('alter Suite-Server (ohne Feld pruefpaket_web) → serverBereit false', st.serverBereit === false && !st.unklar, st);
check('fragt Suite-Server ohne ?app= und alle 9 RevenueCat-Projekte (sonst nichts)', n.aufrufe.length === 10 && n.aufrufe.filter((u) => /revenuecat/.test(u)).length === 9, n.aufrufe);
n = nachbau({ suite: { active: false, suite: false, pruefpaket_web: false } });
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('neuer Server, kein Abo → Kasse', P.pruefpaketWebAngebot(st).zeigen === true, st);
n = nachbau({
  rc: {
    feuerdex: { pro: { expires_date: '2027-01-01T00:00:00Z', product_identifier: 'feuerdex_pro_monthly' } },
    gurtdex: { pro: { expires_date: '2026-11-01T00:00:00Z', product_identifier: 'gurtdex_pro_monthly' } },
    regaldex: { pro: { expires_date: '2026-12-01T00:00:00Z', grace_period_expires_date: '2026-12-10T00:00:00Z', product_identifier: 'x' } },
    toredex: { suite: { expires_date: null, product_identifier: 'rc_promo_suite_lifetime' } },
  },
});
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('laufendes Pro (FeuerDex), Kulanzzeit (RegalDex) und Suite-Promo (ToreDex) zählen; abgelaufenes GurtDex nicht', JSON.stringify(st.aboIn.slice().sort()) === JSON.stringify(['FeuerDex', 'RegalDex', 'ToreDex']), st.aboIn);
check('… → keine Kasse', P.pruefpaketWebAngebot(st).zeigen === false);
n = nachbau({ suite: { active: true, suite: true, pruefpaket_web: false } });
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('Suite laut Server aktiv → keine Kasse', st.suiteAktiv === true && P.pruefpaketWebAngebot(st).grund === 'suite', st);
n = nachbau({ suite: { active: false, suite: false, pruefpaket_web: true } });
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('schon im Browser gekauft (pruefpaket_web true) → keine zweite Kasse', st.suiteAktiv === true && !P.pruefpaketWebAngebot(st).zeigen, st);
n = nachbau({ rcStatus: { hebedex: 500 } });
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('RevenueCat einer App gestört → unklar → keine Kasse', st.unklar === true && P.pruefpaketWebAngebot(st).grund === 'unklar', st);
n = nachbau({ suiteStatus: 503 });
st = await S.ladePruefpaketStand(ID, APPS9, { holen: n.holen, jetzt: JETZT });
check('Suite-Server gestört → unklar → keine Kasse', st.unklar === true && !P.pruefpaketWebAngebot(st).zeigen, st);
st = await S.ladePruefpaketStand(ID, [{ name: 'OhneSchluessel' }], { holen: nachbau().holen, jetzt: JETZT });
check('App ohne RevenueCat-Schlüssel → unklar (nie raten)', st.unklar === true);

// ============================================================================ [4] Im Browser gekauft: Anzeige und Verwalten
teil('4 Im Browser gekauftes Prüf-Paket (RevenueCat-Projekt winterdex)');
const kunde = (ent, sub = {}, url = 'https://customer-portal.paddle.com/abc') => ({
  holen: async () => new Response(JSON.stringify({ subscriber: { entitlements: ent, subscriptions: sub, management_url: url } }), { status: 200 }),
  jetzt: JETZT,
});
let w = await S.ladePruefpaketWebKauf(ID, WD?.revenueCat, kunde({ pruefpaket: { expires_date: '2027-12-02T12:00:00Z', product_identifier: 'p1' } }, { p1: { store: 'paddle', unsubscribe_detected_at: '2026-12-05T00:00:00Z' } }));
check('Berechtigung pruefpaket → aktiv, Ablauf, gekündigt, Verwalten-Link von Paddle', w?.aktiv === true && w.bis === '2027-12-02T12:00:00Z' && w.gekuendigt === true && /paddle/.test(w.verwaltenUrl), w);
w = await S.ladePruefpaketWebKauf(ID, WD?.revenueCat, kunde({ pro: { expires_date: '2027-01-01T00:00:00Z', product_identifier: 'wd' } }));
check('nur WinterDex Pro im Projekt winterdex → kein Prüf-Paket', w === null);
w = await S.ladePruefpaketWebKauf(ID, undefined, kunde({}));
check('ohne Schlüssel → null', w === null);
w = await S.ladePruefpaketWebKauf(ID, 'goog_x', { holen: async () => new Response('', { status: 500 }) });
check('Abfrage gestört → null (Seite zeigt die allgemeinen Wege)', w === null);

// ============================================================================ [5] Kauf bestätigt nur die gekaufte Berechtigung
teil('5 Kauf: nur `pruefpaket` bestätigt (WinterDex Pro zählt nicht)');
check('proInKundenInfo: WinterDex Pro ist kein Prüf-Paket', K.proInKundenInfo({ entitlements: { active: { pro: {} } } }, 'pruefpaket') === false);
check('proInKundenInfo: pruefpaket erkannt', K.proInKundenInfo({ entitlements: { active: { pruefpaket: {} } } }, 'pruefpaket') === true);
check('proInKundenInfo ohne Angabe: wie bisher pro', K.proInKundenInfo({ entitlements: { active: { pro: {} } } }) === true);
const paket = { pkg: '$rc_annual', titel: 'Jährlich', preis: '199,99 €', per: 'pro Jahr', monate: 12, rcPackage: { identifier: '$rc_annual', product: {} } };
const sdk = (ci, fehler) => ({
  purchase: async () => { if (fehler) throw fehler; return { customerInfo: ci }; },
  getCustomerInfo: async () => ci,
});
let r = await K.kaufen(sdk({ entitlements: { active: { pro: {} } } }), paket, 'a@b.at', { berechtigung: 'pruefpaket' });
check('Kauf mit vorhandenem WinterDex Pro: Erfolg, aber nicht als Prüf-Paket bestätigt (Seite wartet auf den Server)', r.art === 'erfolg' && r.proBestaetigt === false, r);
r = await K.kaufen(sdk({ entitlements: { active: { pruefpaket: {} } } }), paket, 'a@b.at', { berechtigung: 'pruefpaket' });
check('Kauf → pruefpaket bestätigt', r.art === 'erfolg' && r.proBestaetigt === true, r);
r = await K.kaufen(sdk({ entitlements: { active: { pro: {} } } }, { errorCode: 1 }), paket, 'a@b.at', { berechtigung: 'pruefpaket', warte: async () => {} });
check('Fenster zu, nur WinterDex Pro vorhanden → „abgebrochen“ (nicht fälschlich „gekauft“)', r.art === 'abbruch', r);
r = await K.kaufen(sdk({ entitlements: { active: { pruefpaket: {} } } }, { errorCode: 1 }), paket, 'a@b.at', { berechtigung: 'pruefpaket', warte: async () => {} });
check('Fenster erst nach der Zahlung zu → doch „gekauft“', r.art === 'erfolg' && r.proBestaetigt === true, r);

// ============================================================================ [6] Einbau (Quelltext)
teil('6 Einbau: Abo-Seite, Einstiegsseite, Route');
const abo = lies('src/components/AboPage.tsx');
const weg = lies('src/components/PruefpaketKaufweg.tsx');
const karte = lies('src/components/PaddleKasse.tsx');
// seit 02.12.2026 steht davor (nur wenn eingeschaltet) die Einzel-Kasse der App (EinzelKasse, lib/einzelKasse.ts)
check('Abo-Seite: Prüf-Apps bekommen PruefpaketKaufweg statt der ausgegrauten Kacheln', /inSuite\(app\) \? \(\s*(\/\/[^\n]*\n\s*)+<>\s*\{einzel && einzelKonf && onGekauft && \(\s*<EinzelKasse [^\n]*\n\s*\)\}\s*<PruefpaketKaufweg /.test(abo), abo.slice(abo.indexOf('inSuite(app) ?'), abo.indexOf('inSuite(app) ?') + 200));
check('Abo-Seite: vorbereitete Tarife ohne Kauf-Link (KfzDex, SpielDex) → Weg in der App statt „In Kürze“', /nurPreise \? \(\s*<KaufwegApp/.test(abo));
check('Kauf-Karte nur nach darfKaufen (bestehende Tarife, Teammitglieder, gestörter Suite-Server: nie)', abo.indexOf('darfKaufen({') > 0 && abo.indexOf('darfKaufen({') < abo.indexOf('<PruefpaketKaufweg'));
check('Kasse im Kaufweg nur mit Konfiguration UND Freigabe (konf && e?.zeigen)', /\{konf && e\?\.zeigen && onGekauft && \(\s*<PaddleKasse/.test(weg));
// berechtigungFuer gibt nur die Einzel-Kasse mit (je Stufe); das Prüf-Paket kauft weiter genau seine Berechtigung
check('Kasse kauft die Berechtigung pruefpaket', /berechtigung=\{PRUEFPAKET_BERECHTIGUNG\}/.test(weg) && !/berechtigungFuer/.test(weg) &&
  /const ber = berechtigungFuer\?\.\(p\.pkg\) \?\? berechtigung;\s*const r = await kaufen\(i, p, email, \{ berechtigung: ber \}\)/.test(karte));
check('Lage wird nur bei eingeschalteter Kasse geladen (keine RevenueCat-Abfragen bei Schalter aus)', /konf \? ladePruefpaketStand\(dexId, SUITE_APPS, \{ web: einzelWebPruefung\(\) \}\) : null/.test(weg));
check('Browser-Kauf: Hinweis + „Abo bei Paddle verwalten“ statt „andere App … Google Play“', /suiteVonAussen && webPaket && <PruefpaketWebHinweis/.test(abo) && /!info\.suite\?\.active && !webPaket/.test(abo) && /paddleUrl \?/.test(abo));
check('nach dem Kauf ohne Betrieb: Suite zählt als „freigeschaltet“', /i\.pro\?\.active \|\| i\.suite\?\.active \|\| i\.suiteBackendActive/.test(abo));
check('Route /pruefpaket in App.tsx (lazy) und als statische Seite (routen-seiten)', /path="\/pruefpaket"/.test(lies('src/App.tsx')) && /pruefpaket: \/path="\\\/pruefpaket"\//.test(lies('scripts/routen-seiten.mjs')));
const seite = lies('src/pages/PruefpaketKaufen.tsx');
check('Einstiegsseite: Anmeldung über die Abo-Seite jeder Prüf-App, Sandbox wird weitergereicht', /to=\{`\/app\/\$\{a\.id\}\/abo\$\{zusatz\}`\}/.test(seite) && /modus === 'sandbox' \? '\?kasse=sandbox'/.test(seite));
check('kein Play-Link mit Herkunft im Dashboard (UTM nur auf den Webseiten)', !/referrer=/.test(weg + seite));
const ohnePlay = R.SUITE_APPS.filter((a) => !P.playAdresse(a)).map((a) => a.name);
check('jede der 9 Prüf-Apps hat einen Play-Link (Einstiegsseite + Abo-Seite; SchutzDex = com.safedex.app)', ohnePlay.length === 0 && R.getApp('schutzdex')?.playId === 'com.safedex.app', ohnePlay);
// Preise wie live (Landing-Baukasten, wenn vorhanden)
const suiteJs = `${appOrdner('dexware-suite')}/landing-system/suite.js`;
if (existsSync(suiteJs)) {
  const t = readFileSync(suiteJs, 'utf8');
  const m = /monthly: '([^']+)',\s*yearly: '([^']+)'/.exec(t);
  check('PRUEFPAKET_PREISE = Preise auf dexware.app (landing-system/suite.js)', m && m[1] === P.PRUEFPAKET_PREISE.monat && m[2] === P.PRUEFPAKET_PREISE.jahr, { suiteJs: m?.slice(1), dashboard: P.PRUEFPAKET_PREISE });
}

console.log(`\n${bad === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad ? 1 : 0);
