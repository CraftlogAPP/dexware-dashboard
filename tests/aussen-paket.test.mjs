// Prüft das Außenanlagen-Paket im Browser (src/lib/aussenPaket.ts, components/AussenPaketKaufweg.tsx, AboPage.tsx,
// pages/AussenanlagenKaufen.tsx) — ohne Netz: der Suite-Server ist nachgebaut.
//   • Kasse NUR mit Schalter (bzw. Sandbox nur mit ?kasse=sandbox + Sandbox-Schlüssel)
//   • kein Doppelkauf: laufendes Abo von SpielDex oder BaumDex (Play, Browser, Suite-Bestand, Rechnung) oder Paket → keine Kasse
//   • unklare Lage → keine Kasse; Server ohne Paket (kein Feld `paket`) → keine Kasse
//   • gekauft werden die Berechtigungen `aussen`/`aussen_team` (nie pro/suite/baumdex_pro/spieldex_… im Projekt winterdex)
//   • Preise wie Hub/Landing (landing-system/aussenanlagen-paket-bald.js), Angebot web_aussen_live / web_aussen
//   Aufruf:  node tests/aussen-paket.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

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
const A = await import(pathToFileURL(path.join(root, 'src/lib/aussenPaket.ts')).href);
const lies = (f) => readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let bad = 0;
function check(name, cond, detail) {
  if (cond) ok += 1;
  else bad += 1;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const SAND = 'pdl_sdbx_TESTschluessel123';

console.log('\n[1] Schalter und Schlüssel');
check('Schalter AUSSEN_PAKET_WEB_LIVE steht auf true (Start 04.12.2026 nach Sandbox-Probe)', A.AUSSEN_PAKET_WEB_LIVE === true);
const std = A.aussenKonfig({ env: {}, search: '' });
check('Schalter an → Live-Kasse mit Angebot web_aussen_live (Schlüssel aus der registry, pdl_)', std?.modus === 'live' && std?.offering === 'web_aussen_live' && /^pdl_/.test(std?.rcKey ?? ''), std && { modus: std.modus, offering: std.offering });
check('Schalter aus → keine Kasse', A.aussenKonfig({ env: {}, search: '' }, false) === null);
check('Schalter aus, ?kasse=sandbox ohne Sandbox-Schlüssel → keine Kasse', A.aussenKonfig({ env: {}, search: '?kasse=sandbox' }, false) === null);
const sb = A.aussenKonfig({ env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '?kasse=sandbox' }, false);
check('Sandbox mit Schlüssel → Angebot web_aussen (nie Live)', sb?.modus === 'sandbox' && sb?.offering === 'web_aussen', sb);
const live = A.aussenKonfig({ env: { VITE_RC_PADDLE_KEY: 'pdl_live_TESTschluessel123' }, search: '' }, true);
check('Schalter an + Live-Schlüssel → Angebot web_aussen_live', live?.modus === 'live' && live?.offering === 'web_aussen_live', live);
check('geheimer Paddle-Schlüssel wird nie genommen', A.aussenKonfig({ env: { VITE_RC_PADDLE_KEY: 'pdl_live_apikey_GEHEIM123' }, search: '' }, true) === null);

console.log('\n[2] Berechtigungen und Tarife');
const VERBOTEN = /^(pro|suite|team.*|baumdex_pro|spieldex_.*|pruefpaket|familie_pro|ganzjahr.*|kombi.*)$/;
const bers = [A.AUSSEN_BERECHTIGUNG, A.AUSSEN_TEAM_BERECHTIGUNG, ...A.AUSSEN_PLAENE.map((p) => A.aussenBerechtigungFuer(p.pkg))];
check('nur aussen / aussen_team (nie pro, suite, team…, baumdex_pro, spieldex_…)', bers.every((b) => !VERBOTEN.test(b)) && new Set(bers).size === 2, bers);
check('Team-Pakete bestätigen aussen_team, Pro-Pakete aussen', A.aussenBerechtigungFuer('team_jahr') === 'aussen_team' && A.aussenBerechtigungFuer('team_monat') === 'aussen_team'
  && A.aussenBerechtigungFuer('$rc_annual') === 'aussen' && A.aussenBerechtigungFuer('$rc_monthly') === 'aussen');
const inGruppen = A.AUSSEN_GRUPPEN.flatMap((g) => g.pakete).sort().join();
check('jede Paket-Kennung steht genau in einer Gruppe und in den Plänen', inGruppen === A.AUSSEN_PLAENE.map((p) => p.pkg).sort().join(), inGruppen);
check('kein Preis fest im Plan (Preise nur aus RevenueCat)', A.AUSSEN_PLAENE.every((p) => p.price === ''));
// Suite-Ordner: SUITE_REPO oder neben dem Dashboard, auch aus einer Arbeitskopie heraus (…/_Arbeitskopien/dexware-dashboard/<Kopie>)
const suite = [process.env.SUITE_REPO, path.join(root, '../dexware-suite'), path.join(root, '../../../dexware-suite')].filter(Boolean).find((p) => existsSync(p)) ?? path.join(root, '../dexware-suite');
const bald = readFileSync(path.join(suite, 'landing-system/aussenanlagen-paket-bald.js'), 'utf8');
check('Preise wie auf Hub/Landing (aussenanlagen-paket-bald.js)', [A.AUSSEN_PREISE.pro.jahr, A.AUSSEN_PREISE.pro.monat, A.AUSSEN_PREISE.team.jahr, A.AUSSEN_PREISE.team.monat].every((p) => bald.includes(`'${p}'`)));
check('Summe einzeln 169,98 € (89,99 + 79,99)', A.AUSSEN_PREISE.pro.einzelJahr === '169,98 €');
check('Abo-Seite nur SpielDex (BaumDex hat sein Portal)', A.AUSSEN_ABO_APPS.join() === 'spieldex');

console.log('\n[3] Lage beim Suite-Server → Kauf erlaubt?');
const L = (o) => A.aussenAppLage({ active: false, app_pro: false, suite: false, expires_at: null, paket: null, kombi: false, kombi_stufe: null, ...o });
const frei = { spieldex: L({}), baumdex: L({}), unklar: false };
check('Konto ohne Abo → Kasse', A.aussenWebAngebot(frei).zeigen === true);
check('lädt noch → keine Kasse, kein Text', A.aussenWebAngebot(null).zeigen === false && A.aussenWebAngebot(null).text === null);
const u = A.aussenWebAngebot({ ...frei, unklar: true });
check('unklar → keine Kasse, Hinweis', u.zeigen === false && u.grund === 'unklar' && !!u.text);
check('eine Antwort fehlt → unklar', A.aussenWebAngebot({ spieldex: L({}), baumdex: null, unklar: false }).grund === 'unklar');
const alt = A.aussenAppLage({ active: false, app_pro: false, suite: false, expires_at: null });
check('alter Server (kein Feld paket) → bereit false → keine Kasse, kein Text', alt.bereit === false && A.aussenWebAngebot({ spieldex: alt, baumdex: L({}), unklar: false }).grund === 'server');
const sdAbo = A.aussenWebAngebot({ spieldex: L({ active: true, app_pro: true }), baumdex: L({}), unklar: false });
check('SpielDex-Abo läuft → keine Kasse, Hinweis nennt SpielDex', sdAbo.zeigen === false && sdAbo.grund === 'abo' && /SpielDex/.test(sdAbo.text) && !/BaumDex\./.test(sdAbo.text));
const beide = A.aussenWebAngebot({ spieldex: L({ active: true, app_pro: true }), baumdex: L({ active: true, app_pro: true }), unklar: false });
check('beide laufen → „SpielDex und BaumDex“', /SpielDex und BaumDex/.test(beide.text ?? ''), beide.text);
check('Suite-Bestand in BaumDex → keine Kasse', A.aussenWebAngebot({ spieldex: L({}), baumdex: L({ active: true, suite: true }), unklar: false }).grund === 'abo');
const pk = L({ active: true, app_pro: true, paket: 'team', expires_at: '2027-12-04T00:00:00Z' });
check('Paket läuft schon → keine Kasse (kein Text, Hinweis kommt extra)', pk.eigenesAbo === false && A.aussenWebAngebot({ spieldex: pk, baumdex: pk, unklar: false }).grund === 'paket');
check('nur Dankeschön (active ohne app_pro) → Kauf erlaubt', A.aussenWebAngebot({ spieldex: L({ active: true }), baumdex: L({}), unklar: false }).zeigen === true);
check('unbrauchbare Antwort → null', A.aussenAppLage(null) === null && A.aussenAppLage({ fehler: 1 }) === null);

console.log('\n[4] Abfrage beim Suite-Server (nachgebaut)');
const urls = [];
const holer = (antworten) => async (u, init) => {
  urls.push(u);
  const app = new URL(u).searchParams.get('app');
  const a = antworten[app];
  if (a === 'netz') throw new Error('kein Netz');
  if (typeof a === 'number') return new Response('{}', { status: a });
  if (init?.headers?.apikey !== 'anon-test') return new Response('{}', { status: 401 });
  return new Response(JSON.stringify(a), { status: 200 });
};
const SUITE = { url: 'https://suite.test/functions/v1', anon: 'anon-test' };
const s1 = await A.ladeAussenStand('abc', SUITE, holer({ spieldex: { active: false, app_pro: false, paket: null }, baumdex: { active: true, app_pro: true, paket: null } }));
check('fragt &app=spieldex und &app=baumdex mit anon-Schlüssel', urls.length === 2 && urls.every((x) => /suite-status\?app_user_id=abc&app=(spieldex|baumdex)$/.test(x)), urls);
check('BaumDex-Abo erkannt → keine Kasse', s1.unklar === false && A.aussenWebAngebot(s1).grund === 'abo');
check('Server 500 → unklar', (await A.ladeAussenStand('abc', SUITE, holer({ spieldex: 500, baumdex: { active: false, paket: null } }))).unklar === true);
check('kein Netz → unklar', (await A.ladeAussenStand('abc', SUITE, holer({ spieldex: { active: false, paket: null }, baumdex: 'netz' }))).unklar === true);

console.log('\n[5] Einbau (Quelltext)');
const abo = lies('src/components/AboPage.tsx');
check('Abo-Seite: Kasse nur im Kauf-Zweig der Einzel-Apps (darfKaufen: kein Teammitglied, kein laufendes Pro)',
  /einzel && einzelKonf && onGekauft \? \([\s\S]{0,400}<AussenPaketKasse konf=\{aussenKonf\}/.test(abo));
check('Abo-Seite: Lage nur für AUSSEN_ABO_APPS und mit Dexware-ID', /const aussenApp = AUSSEN_ABO_APPS\.includes\(app\.id\)/.test(abo) && /aussenApp && dexId \? ladeAussenStand/.test(abo));
const kw = lies('src/components/AussenPaketKaufweg.tsx');
check('Kasse bestätigt über berechtigungFuer (aussen/aussen_team), Entscheid aussenWebAngebot', kw.includes('berechtigungFuer={aussenBerechtigungFuer}') && kw.includes('aussenWebAngebot(stand)'));
check('ohne Konfiguration keine Kasse (if (!konf) return null)', /if \(!konf\) return null;/.test(kw));
check('Einstiegsseite + Route /aussenanlagen', existsSync(path.join(root, 'src/pages/AussenanlagenKaufen.tsx')) && lies('src/App.tsx').includes('path="/aussenanlagen"'));
check('/aussenanlagen auch als statische Seite (routen-seiten, Status 200 statt 404 auf GitHub Pages)', /aussenanlagen: \/path="\\\/aussenanlagen"\//.test(lies('scripts/routen-seiten.mjs')));
const ein = lies('src/pages/AussenanlagenKaufen.tsx');
check('Einstieg: Anmeldung nur bei Kasse (sonst Rechnung), Sandbox wird durchgereicht', /\{konf && sd && \(/.test(ein) && ein.includes("konf?.modus === 'sandbox' ? '?kasse=sandbox'"));
const verboten = /rechtssicher|gerichtsfest|garantiert/i;
check('keine verbotenen Wörter in Texten', ![abo, kw, ein, lies('src/lib/aussenPaket.ts')].some((t) => verboten.test(t)));

console.log('\n[Probe 04.12.] Abo-Seite nach dem Paketkauf: Herkunft und Verwalten');
const AA = await import(pathToFileURL(path.join(root, 'src/lib/aboAnzeige.ts')).href);
const info0 = { pro: null, suite: null, suiteBackendActive: false, suiteBackendExpires: null, suiteBackendUnknown: false, appProBackend: null, appProBackendExpires: null, suiteNichtHier: false, suiteAppParam: null, managementUrl: null };
const sdApp = { name: 'SpielDex', notInSuite: true, suiteNurBestand: true };
const mitPaket = AA.aboAnzeige(sdApp, { ...info0, appProBackend: 'sammelapp', appProBackendExpires: '2027-01-04T21:02:18+00:00' }, { orgPro: false, bonusUntil: null, aussenPaket: 'team' });
check('Paket Team: Name „SpielDex Team (Außenanlagen-Paket)“', mitPaket.planName === 'SpielDex Team (Außenanlagen-Paket)', mitPaket.planName);
check('Paket Team: Text „über das Außenanlagen-Paket“, nicht „Dexware-App“', /über das Außenanlagen-Paket/.test(mitPaket.text) && !/Dexware-App/.test(mitPaket.text) && /04\.01\.2027/.test(mitPaket.text), mitPaket.text);
check('Paket ohne eigenes Store-Abo: Verwalten = paket (Play und Paddle), nicht nur Google Play', mitPaket.verwalten === 'paket', mitPaket.verwalten);
const ohnePaket = AA.aboAnzeige(sdApp, { ...info0, appProBackend: 'sammelapp' }, { orgPro: false, bonusUntil: null, aussenPaket: null });
check('ohne Paket bleibt es bei „über die Dexware-App“ und play', /Dexware-App/.test(ohnePaket.text) && ohnePaket.verwalten === 'play', ohnePaket);
const playEigen = AA.aboAnzeige(sdApp, { ...info0, pro: { active: true, store: 'play_store', productId: 'spieldex_pro_monat' } }, { orgPro: false, bonusUntil: null, aussenPaket: 'pro' });
check('eigenes Play-Abo in der App geht vor (verwalten play)', playEigen.verwalten === 'play', playEigen.verwalten);
check('Abo-Seite reicht das Paket an aboAnzeige und hat den Block verwalten === paket', /aussenPaket: aussenApp \? \(aussenStand\?\.spieldex\?\.paket \?\? null\) : null/.test(abo) && abo.includes("verwalten === 'paket'"));

console.log(`\n${bad ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad ? 1 : 0);
