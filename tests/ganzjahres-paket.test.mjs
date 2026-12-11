// Test Ganzjahres-Paket WinterDex + ObjektDex im Dashboard (28.11.2026): suite-status-Felder paket/kombi (src/lib/abo.ts
// suiteStand), Tarifname/Text der Abo-Seite (src/lib/aboAnzeige.ts), Info-Block hinter dem Schalter (src/lib/ganzjahr.ts),
// Pro-Quelle der Grenzen (src/lib/aboProStand.ts) zählt das Paket mit.
//   Aufruf:  node tests/ganzjahres-paket.test.mjs     (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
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
const speicher = new Map();
globalThis.localStorage = { getItem: (k) => (speicher.has(k) ? speicher.get(k) : null), setItem: (k, v) => speicher.set(k, String(v)), removeItem: (k) => speicher.delete(k) };
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const liesWeb = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

const R = await web('src/apps/registry.ts');
const ABO = await web('src/lib/abo.ts');
const ANZ = await web('src/lib/aboAnzeige.ts');
const GJ = await web('src/lib/ganzjahr.ts');

let ok = 0;
let bad = 0;
const check = (name, cond, detail) => {
  if (cond) ok++;
  else bad++;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
};
const ZUK = '2027-12-11T10:00:00.000Z';

console.log('\n[1] suiteStand(): paket / kombi');
const st = ABO.suiteStand;
let r = st({ active: true, expires_at: ZUK, suite: false, app_pro: false, bonus: false, bestand: false, paket: 'pro', kombi: false }, true);
check('Paket (aus der anderen App): Pro „paket“, keine Suite', r.aktiv === false && r.appPro === 'paket' && r.appProAblauf === ZUK, r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: true, bonus: false, bestand: false, paket: 'team', kombi: false }, true);
check('Paket aus DIESER App (app_pro auch true): „paket“ geht vor „sammelapp“', r.appPro === 'paket', r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: false, bonus: false, bestand: false, paket: null, kombi: true }, true);
check('Kombi zählt (ObjektDex): Pro „kombi“', r.aktiv === false && r.appPro === 'kombi', r);
r = st({ active: false, expires_at: null, suite: false, app_pro: false, bonus: false, bestand: false, paket: null, kombi: false }, true);
check('nichts aktiv → kein Pro', r.aktiv === false && r.appPro === null, r);
r = st({ active: true, expires_at: ZUK, suite: true, app_pro: false, bonus: false, bestand: true, paket: 'pro', kombi: false }, true);
check('Suite-Bestand + Paket: Suite zählt weiter (aktiv)', r.aktiv === true && r.appPro === 'paket', r);
r = st({ active: true, expires_at: ZUK, suite: false, app_pro: true, bonus: false, bestand: false }, true);
check('Server ohne Paket-Felder (vor 0010): wie bisher „sammelapp“', r.appPro === 'sammelapp', r);

console.log('\n[2] Abo-Seite (aboAnzeige)');
const info = (x = {}) => ({ pro: null, suite: null, suiteBackendActive: false, suiteBackendExpires: null, suiteBackendUnknown: false, appProBackend: null, appProBackendExpires: null, suiteNichtHier: false, suiteAppParam: null, managementUrl: null, ...x });
const ohneOrg = { orgPro: false, bonusUntil: null };
const anz = (id, x) => ANZ.aboAnzeige(R.getApp(id), info(x), ohneOrg);
let a = anz('winterdex', { appProBackend: 'paket', appProBackendExpires: ZUK });
check('WinterDex, Paket aus ObjektDex: „Ganzjahres-Paket (WinterDex + ObjektDex)“, aktiv, Ablauf, verwalten in der Kauf-App',
  a.planName === 'Ganzjahres-Paket (WinterDex + ObjektDex)' && a.proActive && a.text.includes('11.12.2027') && a.text.includes('wo du es gekauft hast') && a.text.includes('Paddle'), a);
a = anz('objektdex', { pro: { active: true, expiresDate: ZUK, willRenew: true, unsubscribed: false, periodType: 'normal', store: 'play_store', productId: 'objektdex_ganzjahr_yearly:jahr', sandbox: false } });
check('ObjektDex, Paket hier gekauft: „Ganzjahres-Paket …“, ohne Hinweis „in der anderen App“', a.planName.startsWith('Ganzjahres-Paket') && !a.text.includes('wo du es gekauft hast'), a);
a = anz('objektdex', { appProBackend: 'kombi', appProBackendExpires: ZUK });
check('ObjektDex, Kombi: „ObjektDex Pro (Kombi-Preis)“ + „solange dein WinterDex-Jahresabo läuft“', a.planName === 'ObjektDex Pro (Kombi-Preis)' && a.text.includes('solange dein WinterDex-Jahresabo läuft'), a);
a = anz('winterdex', { appProBackend: 'kombi', appProBackendExpires: ZUK });
check('WinterDex, Kombi (symmetrisch): „WinterDex Pro (Kombi-Preis)“ + „solange dein ObjektDex-Jahresabo läuft“', a.planName === 'WinterDex Pro (Kombi-Preis)' && a.text.includes('solange dein ObjektDex-Jahresabo läuft'), a);
a = anz('winterdex', { pro: { active: true, expiresDate: ZUK, willRenew: true, unsubscribed: false, periodType: 'normal', store: 'play_store', productId: 'winterdex_pro:jahr', sandbox: false } });
check('WinterDex-Einzelabo unverändert „WinterDex Pro“', a.planName === 'WinterDex Pro' && a.text === 'Dein Pro-Abo für WinterDex ist aktiv.', a);
a = anz('spieldex', { appProBackend: 'gutschein', appProBackendExpires: ZUK });
check('Dankeschön-Code unverändert', a.text.includes('Dankeschön-Code'), a);

console.log('\n[3] Info-Block (Schalter)');
const frei = { suiteActive: false, proActive: false, viaOrg: false };
check('Schalter GANZJAHR_PAKET_LIVE steht ab dem Start auf true', GJ.GANZJAHR_PAKET_LIVE === true);
check('… und ohne Schalter kein Info-Block (je einer aus genügt)', GJ.paketInfoText('winterdex', frei, { live: false, objektdex: true }) === null && GJ.paketInfoText('winterdex', frei, { live: true, objektdex: false }) === null);
check('ab dem Start: Info-Block mit den Schaltern aus dem Quelltext', /Ganzjahres-Paket/.test(GJ.paketInfoText('objektdex', frei) ?? ''));
check('mit beiden Schaltern: Text für Free-Konten in WinterDex und ObjektDex', ['winterdex', 'objektdex'].every((id) => /Ganzjahres-Paket/.test(GJ.paketInfoText(id, frei, { live: true, objektdex: true }) ?? '')));
const tWd = GJ.paketInfoText('winterdex', frei, { live: true, objektdex: true });
const tOd = GJ.paketInfoText('objektdex', frei, { live: true, objektdex: true });
check('… nennt Kauf in der App, gleiche E-Mail und den Kombi-Preis DIESER App (WinterDex 39,99/59,99, ObjektDex 49,99/79,99)', /Google Play/.test(tWd) && /derselben E-Mail-Adresse/.test(tWd) && /39,99/.test(tWd) && /59,99/.test(tWd) && /49,99/.test(tOd) && /79,99/.test(tOd) && /27,99/.test(tWd) && /43,99/.test(tWd));
check('ohne Kasse auf der Seite: nur App (Google Play), kein Browser/Paddle', !/Browser|Paddle/.test(tWd) && !/Browser|Paddle/.test(tOd));
const tWdWeb = GJ.paketInfoText('winterdex', frei, { live: true, objektdex: true }, true);
check('mit Kasse auf der Seite (imBrowser): „oder hier im Browser (Zahlung über Paddle)“ zusätzlich zu Google Play', (tWdWeb ?? '').includes('(Google Play) oder hier im Browser (Zahlung über Paddle)'), tWdWeb);
{
  const abo = liesWeb('src/components/AboPage.tsx');
  check('AboPage: Info-Text und GanzjahrKasse hängen an derselben Bedingung paketImBrowser',
    abo.includes('paketInfoText(app.id, { suiteActive, proActive, viaOrg }, undefined, paketImBrowser)') && abo.includes('{paketImBrowser && kasse && onGekauft && dexId && email && ('));
}
check('ObjektDex noch nicht öffentlich → kein Block', GJ.paketInfoText('winterdex', frei, { live: true, objektdex: false }) === null);
check('andere Apps → kein Block', GJ.paketInfoText('spieldex', frei, { live: true, objektdex: true }) === null);
check('schon Pro/Suite/Betrieb → kein Block', ['suiteActive', 'proActive', 'viaOrg'].every((k) => GJ.paketInfoText('winterdex', { ...frei, [k]: true }, { live: true, objektdex: true }) === null));
check('Preise im Info-Text = Alex-Entscheid 28.11. ~17:20–17:45', GJ.PAKET_PREISE.jahr === '119,99 €' && GJ.PAKET_PREISE.monat === '27,99 €' && GJ.PAKET_PREISE.teamJahr === '179,99 €' && GJ.PAKET_PREISE.teamMonat === '43,99 €' && GJ.PAKET_PREISE.kombiObjektdex === '49,99 €' && GJ.PAKET_PREISE.kombiWinterdex === '39,99 €');
check('Abo-Seite bindet paketInfoText ein, kein Kauf-Knopf für das Paket', /paketInfoText\(app\.id/.test(liesWeb('src/components/AboPage.tsx')) && !/ganzjahr/i.test(liesWeb('src/apps/webOffers.ts')));
check('Grenzen: aboProStand zählt Pro vom Suite-Server (appProBackend) — Paket/Kombi inklusive', /abo\.appProBackend\) return true/.test(liesWeb('src/lib/aboProStand.ts')));

console.log('\n[4] Kauf im Browser (Paddle): Paket + Kombi');
{
  const KASSE = await web('src/lib/paddleKasse.ts');
  const an = { live: true, objektdex: true };
  const st = (o) => GJ.paketWebStandAus({ angebot: 'paket', kombi_stufe: null, eigenes: { pro: false }, andere: { pro: false }, ...o });
  check('Schalter aus → im Browser nichts zusätzlich', JSON.stringify(GJ.paketWebAngebot('winterdex', st({}), { live: false, objektdex: true })) === JSON.stringify({ paket: false, kombi: null }) && JSON.stringify(GJ.paketWebAngebot('winterdex', st({}), { live: true, objektdex: false })) === JSON.stringify({ paket: false, kombi: null }));
  check('ohne Server-Antwort → nichts (nie blind verkaufen)', GJ.paketWebAngebot('winterdex', null, an).paket === false && GJ.paketWebAngebot('winterdex', null, an).kombi === null);
  check('kein Abo in beiden Apps → Paket', GJ.paketWebAngebot('winterdex', st({}), an).paket === true && GJ.paketWebAngebot('objektdex', st({}), an).paket === true);
  check('Abo in der anderen App (Google Play) → kein Paket im Browser (keine Verrechnung möglich)', GJ.paketWebAngebot('winterdex', st({ andere: { pro: true } }), an).paket === false);
  check('eigenes Abo → nichts', GJ.paketWebAngebot('objektdex', st({ eigenes: { pro: true }, angebot: 'kombi', kombi_stufe: 'pro' }), an).kombi === null);
  check('Jahresabo der anderen App bestätigt → Kombi (Stufe vom Server), kein Paket', GJ.paketWebAngebot('objektdex', st({ angebot: 'kombi', kombi_stufe: 'team' }), an).kombi === 'team' && GJ.paketWebAngebot('objektdex', st({ angebot: 'kombi', kombi_stufe: 'team' }), an).paket === false);
  check('symmetrisch: WinterDex-Kombi für ObjektDex-Jahreskunden', GJ.paketWebAngebot('winterdex', st({ angebot: 'kombi', kombi_stufe: 'pro' }), an).kombi === 'pro');
  for (const ang of ['hat_paket', 'hat_kombi', 'kombi_ohne_deckung', 'kombi_nach_probe', 'paket_in_andere', 'kombi_in_andere']) {
    const x = GJ.paketWebAngebot('winterdex', st({ angebot: ang }), an);
    check(`Angebot „${ang}“ → im Browser nichts`, x.paket === false && x.kombi === null);
  }
  check('andere Apps → nichts', GJ.paketWebAngebot('spieldex', st({}), an).paket === false);
  check('paketWebStandAus: Unsinn → null', GJ.paketWebStandAus(null) === null && GJ.paketWebStandAus({}) === null);
  check('Kombi-Pakete im Angebot: Pro $rc_annual, Team team_annual', GJ.KOMBI_WEB_PAKET.pro === '$rc_annual' && GJ.KOMBI_WEB_PAKET.team === 'team_annual');
  // Kassen-Einstellung
  const wd = R.getApp('winterdex').paddleKasse;
  const od = R.getApp('objektdex').paddleKasse;
  const kw = KASSE.kasseKonfig(wd, { env: {}, search: '' });
  const ko = KASSE.kasseKonfig(od, { env: {}, search: '' });
  // Start 11.12.2026: Paket im Browser an (Angebot web_paket_live in RevenueCat); Kombi noch aus (live kombi leer) — erst nach
// der Sandbox-Probe der Bestellnummer und mit PADDLE_API_KEY
check('WinterDex: Pro + Paket im selben Paddle-Eintrag, Kombi im Browser zum Start aus', kw?.offering === 'web_pro_live' && kw?.paket === 'web_paket_live' && kw?.kombi === undefined, kw);
  check('ObjektDex: KEIN ObjektDex Pro im Browser, nur Paket (Kombi zum Start aus), Schlüssel des Projekts winterdex', ko?.offering === '' && ko?.paket === 'web_paket_live' && ko?.kombi === undefined && ko?.rcKey === kw?.rcKey, ko);
check('Sandbox-Einträge behalten das Paket-Angebot', wd.sandbox.paket === 'web_paket' && od.sandbox.paket === 'web_paket');
check('Sandbox-Einträge behalten die Kombi-Angebote (für die Probe vor dem Einschalten)', wd.sandbox.kombi === 'web_kombi' && od.sandbox.kombi === 'web_kombi_od');
  check('Sandbox ohne Sandbox-Schlüssel bleibt aus (auch mit Paket)', KASSE.kasseKonfig(od, { env: {}, search: '?kasse=sandbox' }) === null);
  check('Eintrag ohne Pro, Paket und Kombi → aus', KASSE.kasseKonfig({ live: { rcKey: 'pdl_x', offering: '' } }, {}) === null);
  check('bisherige Einstellung (nur Pro) unverändert', JSON.stringify(KASSE.kasseKonfig({ live: { rcKey: 'pdl_x', offering: 'web_pro_live' } }, {})) === JSON.stringify({ modus: 'live', rcKey: 'pdl_x', offering: 'web_pro_live' }));
  // Abo-Seite
  const abo = liesWeb('src/components/AboPage.tsx');
  check('Abo-Seite: bisherige Pro-Kasse nur mit Pro-Angebot (ObjektDex zeigt dort weiter die Kacheln)', /\(kasse\?\.offering && proOffer && onGekauft \?/.test(abo) && /kasseAn: \(\(!!kasse\?\.offering && !!proOffer\)/.test(abo));
  check('Kauf-Bestätigung je Kasse über die passende Berechtigung (Paket ganzjahr, Kombi kombi bzw. kombi_objektdex — nie pro)',
    /berechtigung="ganzjahr"/.test(liesWeb('src/components/GanzjahrKasse.tsx')) && /berechtigung=\{appId === 'objektdex' \? 'kombi_objektdex' : 'kombi'\}/.test(liesWeb('src/components/GanzjahrKasse.tsx')));
  check('Abo-Seite: Paket/Kombi nur mit darfKaufen + Betrieb ohne Pro klar + nicht direkt nach einem Kauf', /!kaufFertig && kasse && \(kasse\.paket \|\| kasse\.kombi\) && onGekauft && dexId && email && kasseBetriebKlar &&\s*darfKaufen\(/.test(abo));
  const gk = liesWeb('src/components/GanzjahrKasse.tsx');
  check('Karte: Kombi zeigt nur das vom Server erlaubte Paket (nurPakete), Danke-Text nennt das Produkt', /nurPakete=\{\[KOMBI_WEB_PAKET\[a\.kombi\]\]\}/.test(gk) && /produkt=/.test(gk));
  check('Danke-Ansicht: Produktname statt fest „<App> Pro“', /info\.produkt \?\? /.test(liesWeb('src/components/PaddleKasse.tsx')));
}

console.log('\n[5] Probekauf vor dem Start (nur Dev-Server, vite.config.ts ganzjahrProbe)');
{
  const vc = liesWeb('vite.config.ts');
  const gj = liesWeb('src/lib/ganzjahr.ts');
  const block = vc.slice(vc.indexOf('function ganzjahrProbe'), vc.indexOf('// https://vite.dev/config/'));
  check('Plugin wirkt nur im Dev-Server (apply: serve), nie im Bau', /apply: 'serve'/.test(block) && !/apply: 'build'/.test(block));
  check('Plugin nur mit VITE_GANZJAHR_PROBE=1 (aus .env.local) eingeschaltet', /ganzjahrProbe\(loadEnv\(mode, process\.cwd\(\), 'VITE_'\)\.VITE_GANZJAHR_PROBE === '1'\)/.test(vc));
  const paare = [...vc.matchAll(/\['(export const [A-Z_]+ = false;)', '(export const [A-Z_]+ = true;)'\]/g)].map((m) => [m[1], m[2]]);
  check('Probe schaltet genau GANZJAHR_PAKET_LIVE + OBJEKTDEX_OEFFENTLICH', paare.length === 2 && paare.every(([a, e]) => a.replace('false', 'true') === e) && paare.some(([a]) => /GANZJAHR_PAKET_LIVE/.test(a)) && paare.some(([a]) => /OBJEKTDEX_OEFFENTLICH/.test(a)));
  // Bricht der Text auseinander (Schalter umbenannt/umgelegt), meldet das Plugin einen Fehler statt still nichts zu tun
  // Nach dem Start (Schalter im Quelltext auf true) braucht es die Probe nicht mehr — dann nur noch: nie beides zugleich
  const gestartet = /export const GANZJAHR_PAKET_LIVE = true;/.test(gj) && /export const OBJEKTDEX_OEFFENTLICH = true;/.test(gj);
  check(gestartet ? 'Schalter schon an (nach dem Start): Probe nicht mehr nötig, .env.local ohne VITE_GANZJAHR_PROBE' : 'Ersetzungen passen genau auf src/lib/ganzjahr.ts (je einmal, Quelltext steht auf false)',
    gestartet || paare.every(([a]) => gj.split(a).length === 2));
  check('Ohne Treffer bricht das Plugin ab (this.error)', /if \(!neu\.includes\(alt\)\) this\.error\(/.test(block));
  check('.env.local ist von git ausgenommen (*.local)', /^\*\.local$/m.test(liesWeb('.gitignore')));
}

console.log(`\n${bad ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad ? 1 : 0);
