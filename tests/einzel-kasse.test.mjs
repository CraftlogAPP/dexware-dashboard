// Prüft Pro der Einzel-Apps im Browser (src/lib/einzelKasse.ts, src/lib/einzelKasseStand.ts, components/EinzelKaufweg.tsx,
// AboPage.tsx, aboAnzeige.ts, PaddleKasse.tsx, Prüf-Paket-Doppelkauf) — ohne Netz: Suite-Server und RevenueCat nachgebaut.
//
// Worum es geht (Alex-Go 02.12.2026: „Paddle für alle Einzel-Apps“, Paywall dicht):
//   • je App und Stufe eine EIGENE Berechtigung <kürzel>_<stufe> im Projekt winterdex — nie pro/suite/team…/familie_pro
//   • Kasse NUR mit Schaltern (App, Stufe; Stufen mit App-DB-Nachtrag zusätzlich nachtragOk) bzw. Sandbox nur mit
//     ?kasse=sandbox + Sandbox-Schlüssel; im Repo ist alles AUS
//   • kein Doppelkauf: laufendes Abo (Play, Browser, Sammel-App, Suite/Prüf-Paket) → keine Kasse; unklar → keine Kasse;
//     Server ohne Web-Kauf (kein Feld app_web) → keine Kasse; Prüf-Paket nicht obendrauf auf ein Einzel-Abo aus dem Browser
//   • im Browser gekauft → Anzeige mit Stufe, „im Browser gekauft“, verwalten bei Paddle
//
//   Aufruf:  node tests/einzel-kasse.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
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
const E = await import(pathToFileURL(path.join(root, 'src/lib/einzelKasse.ts')).href);
const ES = await import(pathToFileURL(path.join(root, 'src/lib/einzelKasseStand.ts')).href);
const K = await import(pathToFileURL(path.join(root, 'src/lib/paddleKasse.ts')).href);
const R = await import(pathToFileURL(path.join(root, 'src/apps/registry.ts')).href);
const A = await import(pathToFileURL(path.join(root, 'src/lib/aboAnzeige.ts')).href);
const P = await import(pathToFileURL(path.join(root, 'src/lib/pruefpaket.ts')).href);
const PS = await import(pathToFileURL(path.join(root, 'src/lib/pruefpaketStand.ts')).href);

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
const kopie = (o) => JSON.parse(JSON.stringify(o));

// Erwartung = Server (dexware-suite supabase/functions/_shared/web-einzel.ts, STUFEN) — Abgleich unten [10]
const ERWARTET = {
  gurtdex: ['gurtdex', ['pro', 'team', 'teamxl']],
  toredex: ['toredex', ['pro', 'team', 'teamxl']],
  geruestdex: ['geruestdex', ['pro', 'team', 'teamxl']],
  feuerdex: ['feuerdex', ['pro', 'team', 'teamxl']],
  leiterdex: ['leiterdex', ['pro', 'team', 'teamxl']],
  regaldex: ['regaldex', ['pro', 'team', 'teamxl']],
  hebedex: ['hebedex', ['pro', 'team', 'teamxl']],
  pruefdex: ['pruefdex', ['pro', 'team', 'teamxl']],
  spieldex: ['spieldex', ['pro', 'team', 'teamxl']],
  kfzdex: ['kfzdex', ['pro', 'team', 'teamxl']],
  schutzdex: ['schutzdex', ['pro']],
  tourdex: ['tourdex', ['pro']],
  craftdex: ['craftdex', ['pro']],
  dokudex: ['dokudex', ['pro']],
  installateurdex: ['installateurdex', ['pro', 'team3', 'team5', 'team10']],
  pinndex: ['laufzettel', ['team5', 'team15', 'team40']],
  wechselzeit: ['wechselzeit', ['pro']],
};
/** Runde 1 (Alex-Go 02.12.2026, live seit 02.12. abends): Pro dieser 14 Apps live, ohne App-DB-Nachtrag */
const RUNDE1 = ['gurtdex', 'toredex', 'geruestdex', 'feuerdex', 'leiterdex', 'regaldex', 'hebedex', 'pruefdex', 'spieldex', 'kfzdex', 'schutzdex', 'tourdex', 'craftdex', 'dokudex'];
/** Runde 2 (Alex-Go 02.12.2026 22:00): alle Stufen dieser 13 Apps, erst mit App-DB-Nachtrag (nachtragOk) */
const RUNDE2 = ['gurtdex', 'toredex', 'geruestdex', 'feuerdex', 'leiterdex', 'regaldex', 'hebedex', 'pruefdex', 'spieldex', 'kfzdex', 'installateurdex', 'pinndex', 'wechselzeit'];
/** Form einer Schalter-Zeile: 'r1' (nur Pro, ohne Nachtrag), 'r2' (alle Stufen der App, mit Nachtrag) oder null (falsch) */
const form = (id, s) => {
  if (!s || !Array.isArray(s.live)) return null;
  if (RUNDE1.includes(id) && s.live.join() === 'pro' && s.nachtragOk === false) return 'r1';
  if (RUNDE2.includes(id) && s.live.join() === ERWARTET[id][1].join() && s.nachtragOk === true) return 'r2';
  return null;
};
/** Alle Kassen aus (Grundtabelle ohne Schalter) — Ausgangslage der Schalter-Prüfungen */
const AUS = E.mitSchaltern(E.EINZEL_KASSEN, {});

// ============================================================================ [1] Tabelle
teil('1 Tabelle: Kürzel, Stufen, Berechtigungen, Schalter im Repo');
check('genau die erwarteten Apps (ohne WinterDex, BaumDex, ObjektDex, Mietzeuge)',
  Object.keys(E.EINZEL_KASSEN).sort().join() === Object.keys(ERWARTET).sort().join(), Object.keys(E.EINZEL_KASSEN));
for (const [id, [kuerzel, stufen]] of Object.entries(ERWARTET)) {
  const k = E.EINZEL_KASSEN[id];
  check(`${id}: Kürzel ${kuerzel}, Stufen ${stufen.join('/')}`, k?.kuerzel === kuerzel && k.stufen.map((s) => s.stufe).join() === stufen.join(), k);
  check(`${id}: App steht in der registry`, !!R.getApp(id));
}
const alleBer = Object.values(E.EINZEL_KASSEN).flatMap((k) => k.stufen.map((s) => E.berechtigung(k, s.stufe)));
check('Berechtigungen nie pro/suite/team…/familie_pro/pruefpaket/baumdex_pro/winterdex_…',
  alleBer.every((b) => !['pro', 'suite', 'familie_pro', 'pruefpaket', 'baumdex_pro'].includes(b) && !/^team/.test(b) && !/^winterdex_/.test(b)), alleBer);
check('Berechtigungen eindeutig', new Set(alleBer).size === alleBer.length);
// Stand im Repo: Runde 1 überall live; Runde 2 je App entweder aus (auskommentiert) oder ganz an — beides grün, auch teilweise
check('Stand im Repo: alle 14 Apps der Runde 1 haben eine Zeile (Runde 1 ist live, nie versehentlich weg)', RUNDE1.every((id) => id in E.SCHALTER), Object.keys(E.SCHALTER));
check('Stand im Repo: jede Zeile hat genau die Form von Runde 1 ({ live: [\'pro\'], nachtragOk: false }) oder Runde 2 (alle Stufen, nachtragOk: true)',
  Object.entries(E.SCHALTER).every(([id, s]) => form(id, s) !== null), E.SCHALTER);
check('Stand im Repo: Kassen genau nach den Zeilen (Runde 1: nur Pro live; Runde 2: alle Stufen + nachtragOk; sonst ganz aus)',
  Object.entries(E.EINZEL_KASSEN).every(([id, k]) => {
    const f = form(id, E.SCHALTER[id]);
    if (f === 'r1') return k.live && !k.nachtragOk && k.stufen.every((s) => s.live === (s.stufe === 'pro'));
    if (f === 'r2') return k.live && k.nachtragOk && k.stufen.every((s) => s.live);
    return !(id in E.SCHALTER) && !k.live && !k.nachtragOk && k.stufen.every((s) => !s.live);
  }));
{
  // Die vorbereiteten Zeilen der Runde 2 (auskommentiert oder aktiv) im Quelltext: genau die 13 Apps, je richtige Form
  const q = lies('src/lib/einzelKasse.ts');
  const block = q.slice(q.indexOf('const RUNDE2'), q.indexOf('export const SCHALTER'));
  const zeilen = [...block.matchAll(/^\s*(?:\/\/\s*)?([a-z]+): (\{ live: \[[^\]]*\], nachtragOk: (?:true|false) \}),$/gm)].map((m) => [m[1], m[2]]);
  const geparst = zeilen.map(([id, s]) => [id, JSON.parse(s.replace(/'/g, '"').replace(/(live|nachtragOk):/g, '"$1":'))]);
  check('RUNDE2 im Quelltext: genau die 13 Apps, jede Zeile mit allen Stufen der App und nachtragOk: true (Einkommentieren genügt)',
    geparst.map(([id]) => id).join() === RUNDE2.join() && geparst.every(([id, s]) => form(id, s) === 'r2'), zeilen);
  const alleAn = E.mitSchaltern(AUS, { ...Object.fromEntries(RUNDE1.map((id) => [id, { live: ['pro'], nachtragOk: false }])), ...Object.fromEntries(geparst) });
  check('Alles eingeschaltet: Runde-2-Apps verkaufen jede Stufe, SchutzDex/TourDex/CraftDex/DokuDex weiter nur Pro',
    RUNDE2.every((id) => E.stufenZumVerkauf(alleAn[id], 'live').length === ERWARTET[id][1].length) &&
      ['schutzdex', 'tourdex', 'craftdex', 'dokudex'].every((id) => E.stufenZumVerkauf(alleAn[id], 'live').map((s) => s.stufe).join() === 'pro'));
}
check('AUS (ohne Schalter): alle Kassen aus', Object.values(AUS).every((k) => !k.live && !k.nachtragOk && k.stufen.every((s) => !s.live)));
{
  const m = E.mitSchaltern(AUS, { gurtdex: { live: ['pro', 'teamxl', 'gibtsnicht'], nachtragOk: true } });
  check('mitSchaltern: Stufen aus der Liste live, App live, nachtragOk; andere Apps unberührt; unbekannte Stufe ignoriert',
    m.gurtdex.live && m.gurtdex.nachtragOk && m.gurtdex.stufen.map((s) => s.live).join() === 'true,false,true' && !m.toredex.live &&
      m.gurtdex.stufen.length === 3 && !AUS.gurtdex.live, m.gurtdex);
  const leer = E.mitSchaltern(AUS, { gurtdex: { live: [], nachtragOk: true } });
  check('mitSchaltern: leere Liste → App aus', !leer.gurtdex.live);
  check('Runde 1 (gurtdex: pro) → Live-Kasse; Runde-2-Stufen ohne nachtragOk bleiben draußen',
    E.einzelKonfig('gurtdex', { env: {}, search: '' }, E.mitSchaltern(AUS, { gurtdex: { live: ['pro', 'team'], nachtragOk: false } }))?.modus === 'live' &&
      E.stufenZumVerkauf(E.mitSchaltern(AUS, { gurtdex: { live: ['pro', 'team'], nachtragOk: false } }).gurtdex, 'live').map((s) => s.stufe).join() === 'pro');
}
for (const id of Object.keys(ERWARTET)) {
  const kf = E.einzelKonfig(id, { env: {}, search: '' });
  const f = form(id, E.SCHALTER[id]);
  if (f) {
    const soll = f === 'r1' ? 'pro' : ERWARTET[id][1].join();
    check(`Stand im Repo (${f === 'r1' ? 'Runde 1' : 'Runde 2'}): ${id} → Live-Kasse, Angebot web_${E.EINZEL_KASSEN[id].kuerzel}_live, verkauft ${soll}`,
      kf?.modus === 'live' && kf.offering === `web_${E.EINZEL_KASSEN[id].kuerzel}_live` && /^pdl_/.test(kf.rcKey) &&
        E.stufenZumVerkauf(E.EINZEL_KASSEN[id], 'live').map((s) => s.stufe).join() === soll, kf);
  } else check(`Stand im Repo: ${id} → keine Kasse (Runde 2 noch auskommentiert)`, kf === null);
}
const nachtrag = (id, stufe) => E.EINZEL_KASSEN[id].stufen.find((s) => s.stufe === stufe).nachtrag;
check('Prüf-Apps, SpielDex, KfzDex: Pro ohne Nachtrag, Team/Team XL nur mit Nachtrag (Plätze über sync_seat_limit)',
  ['gurtdex', 'toredex', 'geruestdex', 'feuerdex', 'leiterdex', 'regaldex', 'hebedex', 'pruefdex', 'spieldex', 'kfzdex'].every(
    (id) => !nachtrag(id, 'pro') && nachtrag(id, 'team') && nachtrag(id, 'teamxl')));
check('SchutzDex, TourDex, CraftDex, DokuDex: Pro ohne Nachtrag (lesen app_pro/active)', ['schutzdex', 'tourdex', 'craftdex', 'dokudex'].every((id) => !nachtrag(id, 'pro')));
check('AngebotDex, Laufzettel, Wechselzeit: JEDE Stufe nur mit Nachtrag', ['installateurdex', 'pinndex', 'wechselzeit'].every((id) => E.EINZEL_KASSEN[id].stufen.every((s) => s.nachtrag)));
check('einzelKasseFuer: unbekannt/WinterDex/Prototyp → null', E.einzelKasseFuer('winterdex') === null && E.einzelKasseFuer('toString') === null && E.einzelKasseFuer('x') === null);

// ============================================================================ [2] Schalter
teil('2 Schalter: Kasse nur mit Schaltern bzw. ausdrücklicher Sandbox');
const an = (id, aend) => { const k = kopie(AUS); aend(k[id]); return k; };
const nurPro = an('gurtdex', (k) => { k.live = true; k.stufen[0].live = true; });
const live = E.einzelKonfig('gurtdex', { env: {}, search: '' }, nurPro);
check('App-Schalter + Pro live → Live-Kasse mit dem Schlüssel von „winterdex (Paddle Live)“, Angebot web_gurtdex_live',
  live?.modus === 'live' && live.rcKey === WD?.paddleKasse?.live?.rcKey && /^pdl_/.test(live.rcKey) && live.offering === 'web_gurtdex_live', live);
check('nur App-Schalter, keine Stufe live → keine Kasse', E.einzelKonfig('gurtdex', { env: {}, search: '' }, an('gurtdex', (k) => { k.live = true; })) === null);
check('Stufe live, App-Schalter aus → keine Kasse', E.einzelKonfig('gurtdex', { env: {}, search: '' }, an('gurtdex', (k) => { k.stufen[0].live = true; })) === null);
const nurTeam = an('gurtdex', (k) => { k.live = true; k.stufen[1].live = true; });
check('nur Team live OHNE Nachtrag → keine Kasse (Kauf käme am App-Server nicht an)', E.einzelKonfig('gurtdex', { env: {}, search: '' }, nurTeam) === null);
check('… stufenZumVerkauf(live) leer', E.stufenZumVerkauf(nurTeam.gurtdex, 'live').length === 0);
const teamOk = an('gurtdex', (k) => { k.live = true; k.stufen[1].live = true; k.nachtragOk = true; });
check('Team live MIT nachtragOk → Kasse, verkauft nur Team', E.einzelKonfig('gurtdex', { env: {}, search: '' }, teamOk)?.modus === 'live' &&
  E.stufenZumVerkauf(teamOk.gurtdex, 'live').map((s) => s.stufe).join() === 'team');
check('Pro + Team live, ohne Nachtrag → verkauft nur Pro', (() => {
  const k = an('gurtdex', (x) => { x.live = true; x.stufen[0].live = true; x.stufen[1].live = true; });
  return E.stufenZumVerkauf(k.gurtdex, 'live').map((s) => s.stufe).join() === 'pro';
})());
check('AngebotDex: Pro live ohne Nachtrag → keine Kasse (org.plan kommt erst mit dem Nachtrag)',
  E.einzelKonfig('installateurdex', { env: {}, search: '' }, an('installateurdex', (k) => { k.live = true; k.stufen[0].live = true; })) === null);
check('Sandbox ohne Sandbox-Schlüssel → keine Kasse (nie stillschweigend Live)', E.einzelKonfig('gurtdex', { env: {}, search: '?kasse=sandbox' }) === null);
const sb = E.einzelKonfig('gurtdex', { env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '?kasse=sandbox' });
check('Sandbox-Probe (Schalter aus): ?kasse=sandbox + Sandbox-Schlüssel → Angebot web_gurtdex', sb?.modus === 'sandbox' && sb.rcKey === SAND && sb.offering === 'web_gurtdex', sb);
check('Sandbox: alle Stufen zum Testen', E.stufenZumVerkauf(E.EINZEL_KASSEN.gurtdex, 'sandbox').length === 3);
check('Laufzettel-Sandbox: Angebot web_laufzettel (Kürzel, nicht registry-id pinndex)',
  E.einzelKonfig('pinndex', { env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '?kasse=sandbox' })?.offering === 'web_laufzettel');
check('Sandbox-Schlüssel allein (ohne ?kasse=sandbox) schaltet nichts ein', E.einzelKonfig('gurtdex', { env: { VITE_RC_PADDLE_SANDBOX_KEY: SAND }, search: '' }, AUS) === null);
check('GEHEIMER Paddle-Schlüssel als Bau-Variable → keine Kasse',
  E.einzelKonfig('gurtdex', { env: { VITE_RC_PADDLE_KEY: 'pdl_live_apikey_01abc' }, search: '' }, nurPro) === null);
const einst = E.einzelEinstellung({ kuerzel: 'kfzdex' });
check('Einstellung: dieselben pdl_-Schlüssel wie die WinterDex-Kasse (eine Stelle in der registry)',
  einst.live.rcKey === WD.paddleKasse.live.rcKey && einst.sandbox.rcKey === WD.paddleKasse.sandbox.rcKey && einst.live.offering === 'web_kfzdex_live' && einst.sandbox.offering === 'web_kfzdex');

// ============================================================================ [3] Pakete
teil('3 Pakete: Kennungen je Stufe, Gruppen aus EINEM Angebot');
check('Pro: $rc_annual/$rc_monthly', E.paketeDerStufe('pro').join() === '$rc_annual,$rc_monthly');
check('Team XL: teamxl_annual/teamxl_monthly · Team 15: team15_annual/team15_monthly',
  E.paketeDerStufe('teamxl').join() === 'teamxl_annual,teamxl_monthly' && E.paketeDerStufe('team15').join() === 'team15_annual,team15_monthly');
check('stufeDesPakets: Hin und zurück für alle Stufen', Object.values(E.EINZEL_KASSEN).every((k) => k.stufen.every((s) => E.paketeDerStufe(s.stufe).every((p) => E.stufeDesPakets(p) === s.stufe))));
check('stufeDesPakets: fremde Pakete → null ($rc_six_month, pro_annual, irgendwas)', ['$rc_six_month', 'pro_annual', 'irgendwas', 'TEAM_annual'].every((p) => E.stufeDesPakets(p) === null));
const preis = (m) => ({ amountMicros: m, currency: 'EUR' });
const pak = (id, m, unit) => ({ identifier: id, product: { identifier: `p_${id}`, price: preis(m), period: { number: 1, unit } } });
const angebot = { identifier: 'web_gurtdex_live', availablePackages: [pak('$rc_monthly', 9_990_000, 'month'), pak('team_annual', 119_990_000, 'year'), pak('$rc_annual', 79_990_000, 'year'), pak('teamxl_monthly', 19_990_000, 'month'), pak('team_monthly', 14_990_000, 'month')] };
const plaene = E.EINZEL_KASSEN.gurtdex.stufen.flatMap((s) => E.plaeneDerStufe(s.stufe));
const liste = K.paketeAusAngebot(angebot, plaene);
check('paketeAusAngebot mit den Stufen-Plänen: Preise aus dem Angebot, Jahr vor Monat je Stufe',
  liste.map((p) => `${p.pkg}=${p.preis.replace(/\s/g, ' ')}`).join() === '$rc_annual=79,99 €,$rc_monthly=9,99 €,team_annual=119,99 €,team_monthly=14,99 €,teamxl_monthly=19,99 €',
  liste.map((p) => `${p.pkg}=${p.preis}`));
const gruppen = E.stufenZumVerkauf(E.EINZEL_KASSEN.gurtdex, 'sandbox').map((s) => ({ stufe: s.stufe, pakete: E.paketeDerStufe(s.stufe) }));
check('Gruppen: jedes Paket gehört genau zu einer Stufe', liste.every((p) => gruppen.filter((g) => g.pakete.includes(p.pkg)).length === 1));
check('Tarif-Texte: Preise NIE aus dem Code (leer)', plaene.every((p) => p.price === ''));

// ============================================================================ [4] Entscheidung
teil('4 Kein Doppelkauf, keine Kasse bei unklarer Lage');
const basis = { serverBereit: true, webAktiv: false, webStufe: null, bis: null, aktivHier: false, playAbo: false, unklar: false };
const ent = (s) => E.einzelWebAngebot('GurtDex', s);
check('Lage noch nicht geladen → keine Kasse', ent(null).zeigen === false && ent(undefined).grund === 'laden');
check('frei, Server bereit → Kasse', ent(basis).zeigen === true);
check('unklar → keine Kasse, mit Text „später neu laden“', ent({ ...basis, unklar: true }).grund === 'unklar' && /später neu/.test(ent({ ...basis, unklar: true }).text));
check('schon im Browser gekauft → keine Kasse (ohne Text — die Abo-Seite zeigt den Tarif)', ent({ ...basis, webAktiv: true, aktivHier: true }).grund === 'web' && ent({ ...basis, webAktiv: true }).text === null);
const playEnt = ent({ ...basis, playAbo: true, aktivHier: true });
check('Google-Play-Abo läuft → keine Kasse, Text: kündigen bei Google Play, nicht doppelt zahlen', playEnt.grund === 'abo' && /Google Play/.test(playEnt.text) && /doppelt/.test(playEnt.text) && /GurtDex/.test(playEnt.text), playEnt);
check('Pro aus anderer Quelle (Suite/Prüf-Paket, Sammel-App, Gutschein) → keine Kasse', ent({ ...basis, aktivHier: true }).grund === 'aktiv');
check('Server kennt den Web-Kauf nicht (alte Fassung) → keine Kasse, ohne Text', ent({ ...basis, serverBereit: false }).grund === 'server' && ent({ ...basis, serverBereit: false }).text === null);
check('Reihenfolge: unklar schlägt alles (auch bei Web-Kauf)', ent({ ...basis, unklar: true, webAktiv: true }).grund === 'unklar');

// ============================================================================ [5] Lage laden
teil('5 Lage laden: Suite-Server mit &app=<kürzel> + RevenueCat der App');
function netz(antworten) {
  const log = [];
  const holen = async (url, init) => {
    log.push({ url, auth: init?.headers?.Authorization ?? null });
    for (const [muster, a] of antworten) {
      if (url.includes(muster)) {
        if (a instanceof Error) throw a;
        return { ok: a.status === undefined || a.status < 300, status: a.status ?? 200, json: async () => a.body };
      }
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  return { holen, log };
}
const GURT = R.getApp('gurtdex');
const ID = 'a'.repeat(64);
const rcLeer = { subscriber: { entitlements: {}, subscriptions: {}, management_url: null } };
{
  const n = netz([['suite-status', { body: { active: false, app_web: false, app_web_stufe: null } }], ['api.revenuecat.com', { body: rcLeer }]]);
  const s = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n.holen });
  check('frei: Server bereit, kein Abo, nicht unklar', s.serverBereit && !s.webAktiv && !s.playAbo && !s.aktivHier && !s.unklar, s);
  const ss = n.log.find((l) => l.url.includes('suite-status'));
  check('Suite-Server mit app_user_id + &app=gurtdex und anon-Schlüssel', /app_user_id=a{64}&app=gurtdex$/.test(ss?.url ?? '') && /^Bearer eyJ/.test(ss?.auth ?? ''), ss);
  const rc = n.log.find((l) => l.url.includes('revenuecat'));
  check('RevenueCat der App (eigener öffentlicher Schlüssel, Dexware-ID)', rc?.auth === `Bearer ${GURT.revenueCat}` && rc.url.endsWith(`/subscribers/${ID}`), rc);
}
{
  const n = netz([['suite-status', { body: { active: false } }], ['api.revenuecat.com', { body: rcLeer }]]);
  const s = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n.holen });
  check('alte Server-Fassung (ohne app_web) → serverBereit false → keine Kasse', !s.serverBereit && E.einzelWebAngebot('GurtDex', s).grund === 'server', s);
}
{
  const n = netz([['suite-status', { body: { active: true, app_web: true, app_web_stufe: 'team', expires_at: '2027-01-01T00:00:00Z' } }], ['api.revenuecat.com', { body: rcLeer }]]);
  const s = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n.holen });
  check('Web-Kauf laut Server: webAktiv, Stufe team, Ablauf', s.webAktiv && s.webStufe === 'team' && s.bis === '2027-01-01T00:00:00Z' && s.aktivHier, s);
}
{
  const jetzt = Date.parse('2026-12-02T12:00:00Z');
  const rcPlay = { subscriber: { entitlements: { team: { expires_date: '2026-12-20T00:00:00Z', product_identifier: 'gurt_team_monthly' } }, subscriptions: {}, management_url: null } };
  const n = netz([['suite-status', { body: { active: true, app_web: false } }], ['api.revenuecat.com', { body: rcPlay }]]);
  const s = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n.holen, jetzt });
  check('Play-Team läuft im Projekt der App → playAbo → Hinweis statt Kasse', s.playAbo && E.einzelWebAngebot('GurtDex', s).grund === 'abo', s);
  const rcAlt = { subscriber: { entitlements: { pro: { expires_date: '2026-11-01T00:00:00Z', product_identifier: 'x' } }, subscriptions: {}, management_url: null } };
  const n2 = netz([['suite-status', { body: { active: false, app_web: false } }], ['api.revenuecat.com', { body: rcAlt }]]);
  const s2 = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n2.holen, jetzt });
  check('abgelaufenes Play-Abo zählt nicht', !s2.playAbo && E.einzelWebAngebot('GurtDex', s2).zeigen === true, s2);
}
{
  const n = netz([['suite-status', { status: 503, body: {} }], ['api.revenuecat.com', { body: rcLeer }]]);
  const s = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n.holen });
  check('Suite-Server gestört → unklar', s.unklar && E.einzelWebAngebot('GurtDex', s).grund === 'unklar', s);
  const n2 = netz([['suite-status', { body: { active: false, app_web: false } }], ['api.revenuecat.com', new Error('offline')]]);
  const s2 = await ES.ladeEinzelStand(ID, GURT, E.EINZEL_KASSEN.gurtdex, { holen: n2.holen });
  check('RevenueCat der App nicht erreichbar → unklar', s2.unklar, s2);
  const n3 = netz([['suite-status', { body: { active: false, app_web: false } }]]);
  const s3 = await ES.ladeEinzelStand(ID, { name: 'Laufzettel' }, E.EINZEL_KASSEN.pinndex, { holen: n3.holen });
  check('App ohne RevenueCat-Schlüssel (Play-Abo nicht ausschließbar) → unklar, keine Kasse', s3.unklar && n3.log.every((l) => !l.url.includes('revenuecat')), s3);
  check('… Laufzettel fragt den Suite-Server mit &app=laufzettel', n3.log.some((l) => l.url.endsWith('&app=laufzettel')));
}
check('ladeEinzelServer: Fehler → null', (await ES.ladeEinzelServer(ID, { kuerzel: 'gurtdex' }, { holen: netz([['suite-status', { status: 500, body: {} }]]).holen })) === null);
check('ladeEinzelServer: app_web_stufe nur bei app_web true', (await ES.ladeEinzelServer(ID, { kuerzel: 'gurtdex' }, { holen: netz([['suite-status', { body: { app_web: false, app_web_stufe: 'team' } }]]).holen }))?.webStufe === null);

// Details aus dem Projekt winterdex
{
  const jetzt = Date.parse('2026-12-02T12:00:00Z');
  const wd = {
    subscriber: {
      entitlements: {
        pro: { expires_date: '2027-06-01T00:00:00Z', product_identifier: 'wd' }, // WinterDex Pro — gehört nicht zu GurtDex
        toredex_teamxl: { expires_date: '2027-06-01T00:00:00Z', product_identifier: 'tx' }, // andere App
        gurtdex_pro: { expires_date: '2027-01-02T00:00:00Z', product_identifier: 'gp' },
        gurtdex_team: { expires_date: '2027-02-03T00:00:00Z', product_identifier: 'gt' },
        gurtdex_teamxl: { expires_date: '2026-11-01T00:00:00Z', product_identifier: 'gx' }, // abgelaufen
      },
      subscriptions: { gt: { unsubscribe_detected_at: '2026-12-01T00:00:00Z', is_sandbox: false } },
      management_url: 'https://paddle.example/verwalten',
    },
  };
  const n = netz([['api.revenuecat.com', { body: wd }]]);
  const k = await ES.ladeEinzelWebKauf(ID, WD.revenueCat, E.EINZEL_KASSEN.gurtdex, { holen: n.holen, jetzt });
  check('Web-Kauf: höchste LAUFENDE Stufe (Team, nicht das abgelaufene Team XL), gekündigt, Verwalten-Link',
    k?.stufe === 'team' && k.bis === '2027-02-03T00:00:00Z' && k.gekuendigt && k.verwaltenUrl === 'https://paddle.example/verwalten', k);
  check('… gefragt im Projekt winterdex (Schlüssel der WinterDex-Abo-Anzeige)', n.log[0]?.auth === `Bearer ${WD.revenueCat}`);
  const n2 = netz([['api.revenuecat.com', { body: { subscriber: { entitlements: { pro: wd.subscriber.entitlements.pro, toredex_teamxl: wd.subscriber.entitlements.toredex_teamxl }, subscriptions: {}, management_url: null } } }]]);
  check('WinterDex Pro oder Kauf einer ANDEREN App → kein Web-Kauf für GurtDex', (await ES.ladeEinzelWebKauf(ID, WD.revenueCat, E.EINZEL_KASSEN.gurtdex, { holen: n2.holen, jetzt })) === null);
  check('ohne Schlüssel / Fehler → null (Anzeige nur vom Suite-Server)', (await ES.ladeEinzelWebKauf(ID, undefined, E.EINZEL_KASSEN.gurtdex)) === null &&
    (await ES.ladeEinzelWebKauf(ID, WD.revenueCat, E.EINZEL_KASSEN.gurtdex, { holen: netz([['api.revenuecat.com', new Error('x')]]).holen })) === null);
}

// ============================================================================ [6] Anzeige
teil('6 Abo-Seite: im Browser gekauft (aboAnzeige)');
const info0 = { pro: null, suite: null, suiteBackendActive: false, suiteBackendExpires: null, suiteBackendUnknown: false, appProBackend: null, appProBackendExpires: null, suiteNichtHier: false, suiteAppParam: null, managementUrl: null };
{
  const a = A.aboAnzeige(GURT, info0, { orgPro: false, bonusUntil: null, webPro: { name: 'GurtDex Team', bis: '2027-02-03T00:00:00Z' } });
  check('Web-Team: aktiv, Tarif „GurtDex Team“, Text „im Browser gekauft (Zahlungspartner Paddle)“ mit Datum, verwalten bei Paddle',
    a.proActive && a.planName === 'GurtDex Team' && /im Browser gekauft \(Zahlungspartner Paddle\)/.test(a.text) && /03\.02\.2027/.test(a.text) && a.verwalten === 'paddle', a);
  const kfz = R.getApp('kfzdex');
  const b = A.aboAnzeige(kfz, { ...info0, appProBackend: 'sammelapp', suiteAppParam: 'kfzdex' }, { orgPro: false, bonusUntil: null, webPro: { name: 'KfzDex Pro', bis: null } });
  check('Bestands-App (&app meldet app_pro): Web-Kauf geht vor „über die Dexware-App“', b.planName === 'KfzDex Pro' && /im Browser/.test(b.text) && !/Dexware-App/.test(b.text), b.text);
  const play = { active: true, expiresDate: '2027-01-01T00:00:00Z', willRenew: true, unsubscribed: false, periodType: 'normal', store: 'play_store', productId: 'gurt_pro', sandbox: false, originalPurchaseDate: null };
  const c = A.aboAnzeige(GURT, { ...info0, pro: play }, { orgPro: false, bonusUntil: null, webPro: { name: 'GurtDex Pro', bis: null } });
  check('Play-Abo + Web-Kauf (Altfall): Play-Details bleiben, verwalten Google Play', c.current === play && c.verwalten === 'play', c);
  const d = A.aboAnzeige(GURT, info0, { orgPro: false, bonusUntil: null, webPro: null, kasseAn: true });
  check('ohne Web-Kauf, Kasse an: Free-Text nennt „hier im Browser“, Verwalten neutral', !d.proActive && /hier im Browser/.test(d.text) && d.verwalten === 'neutral', d);
  const e = A.aboAnzeige(GURT, { ...info0, suiteBackendActive: true }, { orgPro: false, bonusUntil: null, webPro: { name: 'GurtDex Pro', bis: null } });
  check('Suite läuft dazu: Prüf-Paket bleibt die Anzeige', e.planName === 'Prüf-Paket (Dexware Suite)', e.planName);
}

// ============================================================================ [7] Kauf
teil('7 Kauf: jede Stufe bestätigt NUR ihre eigene Berechtigung');
const berFuer = (pkg) => E.berechtigung(E.EINZEL_KASSEN.gurtdex, E.stufeDesPakets(pkg) ?? 'pro');
check('Paket → Berechtigung: $rc_annual → gurtdex_pro, team_monthly → gurtdex_team, teamxl_annual → gurtdex_teamxl',
  berFuer('$rc_annual') === 'gurtdex_pro' && berFuer('team_monthly') === 'gurtdex_team' && berFuer('teamxl_annual') === 'gurtdex_teamxl');
check('Laufzettel: team40_monthly → laufzettel_team40', E.berechtigung(E.EINZEL_KASSEN.pinndex, E.stufeDesPakets('team40_monthly')) === 'laufzettel_team40');
{
  const nurWd = { entitlements: { active: { pro: {} } } };
  const inst = { purchase: async () => ({ customerInfo: nurWd }), getCustomerInfo: async () => nurWd };
  const r = await K.kaufen(inst, { rcPackage: {} }, 'a@b.at', { berechtigung: 'gurtdex_pro' });
  check('vorhandenes WinterDex Pro bestätigt einen GurtDex-Kauf NICHT', r.art === 'erfolg' && r.proBestaetigt === false, r);
  const mit = { entitlements: { active: { gurtdex_team: {} } } };
  const r2 = await K.kaufen({ purchase: async () => ({ customerInfo: mit }), getCustomerInfo: async () => mit }, { rcPackage: {} }, 'a@b.at', { berechtigung: 'gurtdex_team' });
  check('gurtdex_team bestätigt den Team-Kauf', r2.art === 'erfolg' && r2.proBestaetigt === true, r2);
}

// ============================================================================ [8] Prüf-Paket
teil('8 Prüf-Paket nicht obendrauf auf ein Einzel-Abo aus dem Browser');
{
  const jetzt = Date.parse('2026-12-02T12:00:00Z');
  const apps = [{ name: 'GurtDex', revenueCat: 'goog_g' }, { name: 'ToreDex', revenueCat: 'goog_t' }];
  const wdKauf = { subscriber: { entitlements: { toredex_pro: { expires_date: '2027-01-01T00:00:00Z', product_identifier: 'tp' } }, subscriptions: {}, management_url: null } };
  const holen = async (url, init) => {
    if (url.includes('suite-status')) return { ok: true, status: 200, json: async () => ({ active: false, suite: false, pruefpaket_web: false }) };
    const key = init?.headers?.Authorization;
    return { ok: true, status: 200, json: async () => (key === 'Bearer pdl_wd' || key === 'Bearer goog_wd' ? wdKauf : rcLeer) };
  };
  const web = { key: 'goog_wd', apps: [{ name: 'GurtDex', berechtigungen: ['gurtdex_pro', 'gurtdex_team', 'gurtdex_teamxl'] }, { name: 'ToreDex', berechtigungen: ['toredex_pro', 'toredex_team', 'toredex_teamxl'] }] };
  const s = await PS.ladePruefpaketStand(ID, apps, { holen, jetzt, web });
  check('ToreDex Pro im Browser → webIn ToreDex', (s.webIn ?? []).join() === 'ToreDex' && s.aboIn.length === 0 && !s.unklar, s);
  const e = P.pruefpaketWebAngebot(s);
  check('→ keine Prüf-Paket-Kasse, Text nennt Paddle und das Kündigen dort', e.zeigen === false && /Paddle/.test(e.text) && /ToreDex/.test(e.text) && /doppelt/.test(e.text), e);
  const s0 = await PS.ladePruefpaketStand(ID, apps, { holen, jetzt });
  check('ohne web-Option wie bisher (kein webIn, keine Abfrage im Projekt winterdex)', s0.webIn === undefined && P.pruefpaketWebAngebot(s0).zeigen === true, s0);
  const kaputt = async (url, init) => (init?.headers?.Authorization === 'Bearer goog_wd' ? { ok: false, status: 500, json: async () => ({}) } : holen(url, init));
  const s1 = await PS.ladePruefpaketStand(ID, apps, { holen: kaputt, jetzt, web });
  check('Projekt winterdex nicht erreichbar → unklar (keine Kasse)', s1.unklar && P.pruefpaketWebAngebot(s1).grund === 'unklar', s1);
}

// ============================================================================ [9] Einbau
teil('9 Einbau: Abo-Seite, Kaufweg, Kasse');
const abo = lies('src/components/AboPage.tsx');
const weg = lies('src/components/EinzelKaufweg.tsx');
const karte = lies('src/components/PaddleKasse.tsx');
const ppweg = lies('src/components/PruefpaketKaufweg.tsx');
check('Abo-Seite: Kasse der App nur mit einzelKonfig (Schalter/Sandbox)', /const einzelKonf = einzelKonfig\(app\.id, \{ env: import\.meta\.env, search \}\);/.test(abo));
check('Abo-Seite: Kauf-Karte erst nach dem Web-Kauf-Stand (einzelLaedt) und nur nach darfKaufen',
  /!kaufFertig &&\s*!einzelLaedt &&\s*darfKaufen\(\{/.test(abo) && abo.indexOf('darfKaufen({') < abo.indexOf('<EinzelKasse '));
check('Abo-Seite: unklares Pro des Betriebs → Hinweis statt Einzel-Kasse', /einzel && einzelKonf && onGekauft && !kasseBetriebKlar \?/.test(abo));
check('Abo-Seite: Web-Kauf wird immer gelesen (auch bei Kasse aus) und an aboAnzeige gegeben', /ladeEinzelServer\(dexId, einzel\)/.test(abo) && /^\s*webPro,$/m.test(abo));
check('Abo-Seite: Hinweis „im Browser gekauft“ + Paddle-Verwalten-Link aus dem Projekt winterdex',
  /<EinzelWebHinweis/.test(abo) && /einzelKauf\?\.verwaltenUrl \?\? 'https:\/\/paddle\.net'/.test(abo));
check('Abo-Seite: nach dem Kauf bestätigt der Web-Kauf der App (app_web) die Freischaltung', /if \(info\.webKuerzel && session\?\.user\.email\)[\s\S]{0,200}ladeEinzelServer[\s\S]{0,120}if \(s\?\.webAktiv\) return true;/.test(abo));
check('Kaufweg: Kasse nur bei einzelWebAngebot zeigen, verkauft nur stufenZumVerkauf', /if \(!e\.zeigen\) return e\.text \?/.test(weg) && /stufenZumVerkauf\(kasse, konf\.modus\)/.test(weg));
check('Kaufweg: Berechtigung je Paket (berechtigungFuer), webKuerzel für die Bestätigung', /berechtigungFuer=\{berFuer\}/.test(weg) && /webKuerzel: kasse\.kuerzel/.test(weg));
check('Kasse: Berechtigung je Paket fließt in Kauf UND Nachfrage', /const ber = berechtigungFuer\?\.\(p\.pkg\) \?\? berechtigung;/.test(karte) && /proInKundenInfo\(await i\.getCustomerInfo\(\), ber\)/.test(karte));
check('Prüf-Paket-Kaufweg prüft Einzel-Käufe der Prüf-Apps im Projekt winterdex', /ladePruefpaketStand\(dexId, SUITE_APPS, \{ web: einzelWebPruefung\(\) \}\)/.test(ppweg));
{
  // Runde 2: Kaufort für Apps ohne Abo-Seite (Laufzettel „Tarif“, Wechselzeit „Familie Pro“ — dort tests/wechselzeit-web.test.mjs)
  const seite = lies('src/components/EinzelKaufseite.tsx');
  const tarif = lies('src/pinndex/pages/Tarif.tsx');
  const pinn = lies('src/pinndex/PinndexArea.tsx');
  check('Kaufseite: läuft im Browser schon ein Tarif → nur Hinweis + Verwalten bei Paddle, nie eine zweite Kasse',
    /\{webAktiv \? \(/.test(seite) && seite.indexOf('<EinzelWebHinweis') < seite.indexOf('<EinzelKasse ') && /'https:\/\/paddle\.net'/.test(seite));
  check('Kaufseite: Kasse nur mit konf, Dexware-ID, geladenem Server-Stand und ohne Sperre (Rest entscheidet EinzelKasse: Play-Abo, unklar …)',
    /kauf \|\| !konf \|\| !dexId \|\| server\.loading \? null : sperre \?/.test(seite));
  check('Kaufseite: Bestätigung erst, wenn der Suite-Server den Web-Kauf kennt, dann zieht die App nach (nachKauf)',
    /if \(!s\?\.webAktiv\) return false;\s*return nachKauf \?/.test(seite));
  check('Laufzettel: Seite „tarif“, Menüpunkt nur für den Chef und nur mit einzelKonfig (Schalter bzw. Sandbox)',
    /<Route path="tarif" element=\{<Tarif \/>\} \/>/.test(pinn) && /const tarif = isOwner && !demo && !!einzelKonfig\(app\.id, \{ env: import\.meta\.env, search \}\);/.test(pinn) && /\{tarif && \(/.test(pinn));
  check('Laufzettel: Kasse nur für den Chef; Plätze von uns freigeschaltet (seat_override) → keine Kasse; Rechtstexte der Laufzettel-Website',
    /\{isOwner && !demo && kasse && \(/.test(tarif) && /org\.seat_override != null \?/.test(tarif) && /agb: `\$\{app\.landingUrl\}\/agb\.html`/.test(tarif));
  check('Laufzettel/Wechselzeit: öffentlicher RevenueCat-Schlüssel der App eingetragen (sonst wäre ein Play-Abo nicht prüfbar → nie Kasse)',
    /^goog_/.test(R.getApp('pinndex')?.revenueCat ?? '') && /^goog_/.test(R.getApp('wechselzeit')?.revenueCat ?? ''));
}
// dexwareRecht (Update 2, U8): Adressen der Rechtstexte in der Sprache der Seite — reine Funktionen, kein Netz
check('Kein Laufzeit-Import außer registry/paddleKasse/dexwareRecht in lib/einzelKasse.ts', (lies('src/lib/einzelKasse.ts').match(/^import (?!type)[^\n]*$/gm) ?? []).every((z) => /registry'|paddleKasse'|dexwareRecht'/.test(z)));

// ============================================================================ [10] Abgleich Server (optional)
teil('10 Abgleich mit dem Suite-Server (optional, Arbeitskopie dexware-suite)');
const suiteDatei = ['../dexware-suite-wt-paddle-einzel', '../dexware-suite'].map((d) => path.join(root, d, 'supabase/functions/_shared/web-einzel.ts')).find((f) => existsSync(f));
if (!suiteDatei) console.log('  (übersprungen: keine Suite-Arbeitskopie neben dem Dashboard)');
else {
  const W = await import(pathToFileURL(suiteDatei).href);
  const serverBer = Object.keys(W.WEB_EINZEL).filter((b) => !b.startsWith('hausdex_')).sort();
  check(`Berechtigungen = Server (${path.basename(path.dirname(path.dirname(path.dirname(path.dirname(suiteDatei)))))}, ohne HausDex — kein Dashboard-Bereich)`,
    serverBer.join() === [...alleBer].sort().join(), { server: serverBer, dashboard: alleBer });
  check('Kürzel = Server (WEB_ALIAS pinndex → laufzettel)', W.webStufenFuer('pinndex').every((s) => s.app === E.EINZEL_KASSEN.pinndex.kuerzel));
}

// ============================================================================ [11] „Verträge hier kündigen“ (§ 312k BGB)
teil('11 Verträge hier kündigen: Link nur mit Kündigungsseite und live verkaufter Kasse');
{
  check('Apps mit Kündigungsseite: Wechselzeit, DokuDex, TourDex, CraftDex', E.KUENDIGUNG_SEITE.join() === 'wechselzeit,dokudex,tourdex,craftdex', E.KUENDIGUNG_SEITE);
  for (const id of ['dokudex', 'tourdex', 'craftdex', 'wechselzeit']) {
    const app = R.getApp(id);
    const live = !!E.einzelKasseFuer(id)?.live;
    check(`${id}: Ziel ${app.landingUrl}/kuendigen.html, solange die Kasse live ist (live: ${live})`,
      E.kuendigenUrl(app) === (live ? `${app.landingUrl}/kuendigen.html` : undefined), E.kuendigenUrl(app));
  }
  check('DokuDex/TourDex/CraftDex: Kasse live (Runde 1) → Link erscheint', ['dokudex', 'tourdex', 'craftdex'].every((id) => !!E.kuendigenUrl(R.getApp(id))));
  // Seit 09.12.2026: übrige Apps mit Kauf im Browser → zentrale Seite dexware.app/kuendigen.html?app=<kürzel>
  check('GurtDex (Kasse live, keine eigene Seite) → zentrale Kündigung + zentraler Widerruf mit Kürzel',
    E.kuendigenUrl(R.getApp('gurtdex')) === 'https://dexware.app/kuendigen.html?app=gurtdex' && E.widerrufenUrl(R.getApp('gurtdex')) === 'https://dexware.app/widerrufen.html?app=gurtdex',
    [E.kuendigenUrl(R.getApp('gurtdex')), E.widerrufenUrl(R.getApp('gurtdex'))]);
  for (const id of ['installateurdex', 'pinndex']) {
    const k = E.einzelKasseFuer(id);
    check(`${id}: zentral (Kürzel ${k.kuerzel}), solange die Kasse live ist (live: ${k.live})`,
      E.kuendigenUrl(R.getApp(id)) === (k.live ? `https://dexware.app/kuendigen.html?app=${k.kuerzel}` : undefined) &&
      E.widerrufenUrl(R.getApp(id)) === (k.live ? `https://dexware.app/widerrufen.html?app=${k.kuerzel}` : undefined), E.kuendigenUrl(R.getApp(id)));
  }
  check('Eigene Kündigungsseite: Widerruf trotzdem zentral (DokuDex)', E.widerrufenUrl(R.getApp('dokudex')) === 'https://dexware.app/widerrufen.html?app=dokudex', E.widerrufenUrl(R.getApp('dokudex')));
  check('Ohne Kauf im Browser (ObjektDex) → keine Links', E.kuendigenUrl(R.getApp('objektdex')) === undefined && E.widerrufenUrl(R.getApp('objektdex')) === undefined);
  for (const [datei, name] of [['src/dokudex/DokudexArea.tsx', 'DokuDex'], ['src/tourdex/TourdexArea.tsx', 'TourDex'], ['src/craftdex/CraftdexArea.tsx', 'CraftDex']]) {
    const q = lies(datei);
    check(`${name}: Link unter jeder Seite des Bereichs (nach <Outlet />, Rechtstexte der App-Website)`,
      /const kuendigen = kuendigenUrl\(app\);/.test(q) && /<Outlet \/>\s*\{kuendigen && <LegalLinks base=\{app\.landingUrl\} kuendigen=\{kuendigen\} \/>\}\s*<\/main>/.test(q));
  }
  check('Anmeldeseite: LegalLinks mit kuendigenUrl(app) (ohne Anmeldung erreichbar)',
    /<LegalLinks base=\{app\.privatApp \? app\.landingUrl : undefined\} kuendigen=\{kuendigenUrl\(app\)\} seiten=\{fussRecht\(app\.landingUrl\)\} \/>/.test(lies('src/auth/LoginScreen.tsx')));
  check('Abo-Seite: „Verträge hier kündigen“ in der Karte zum Kauf im Browser',
    /\{kuendigen && \(\s*<>\s*<a href=\{kuendigen\} target="_blank" rel="noreferrer">\s*Verträge hier kündigen\s*<\/a>/.test(abo));
  // Pakete aus dem Browser (23.12.2026): eigene Schlüssel der zentralen Seite, nicht die einzelne App
  check('Pakete: Ziel dexware.app/kuendigen.html?app=ganzjahr | aussen | dexware',
    ['ganzjahr', 'aussen', 'dexware'].every((p) => E.paketKuendigenUrl(p) === `https://dexware.app/kuendigen.html?app=${p}`), E.paketKuendigenUrl('ganzjahr'));
  check('Abo-Seite: Prüf-Paket bzw. Ganzjahres-Paket aus dem Browser → Kündigung des Pakets, sonst der App',
    /const kuendigen =\s*webPaket && verwalten !== 'paddle'\s*\? paketKuendigenUrl\('dexware'\)\s*: info\.appProBackend === 'paket'\s*\? paketKuendigenUrl\('ganzjahr'\)\s*: kuendigenUrl\(app\);/.test(abo));
  {
    const ab = abo.indexOf("verwalten === 'paket' ? (");
    const play = abo.indexOf('Abos laufen über ', ab);
    const aussenKarte = abo.slice(ab, play);
    check('Abo-Seite: Karte zum Außenanlagen-Paket verlinkt dessen Kündigung', ab > 0 && play > ab && /href=\{paketKuendigenUrl\('aussen'\)\}/.test(aussenKarte));
    const playKarte = abo.slice(play, abo.indexOf('Jahresabo-Dankeschön aus WinterDex'));
    check('ObjektDex: Link nur für das Ganzjahres-Paket aus dem Browser, ObjektDex aus Google Play wird dort gekündigt',
      /\{app\.id === 'objektdex' && \([\s\S]*Ganzjahres-Paket \(WinterDex \+ ObjektDex\) im Browser gekauft\?[\s\S]*href=\{paketKuendigenUrl\('ganzjahr'\)\}[\s\S]*ObjektDex allein und alles andere aus Google Play kündigst du bei Google Play\./.test(playKarte));
  }
  check('Kaufseiten Außenanlagen- und Prüf-Paket: Kündigung in der Fußzeile, ohne Anmeldung erreichbar',
    lies('src/pages/AussenanlagenKaufen.tsx').includes("<LegalLinks kuendigen={paketKuendigenUrl('aussen')} />") && lies('src/pages/PruefpaketKaufen.tsx').includes("<LegalLinks kuendigen={paketKuendigenUrl('dexware')} />"));
}

console.log(`\n${bad === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad ? 1 : 0);
