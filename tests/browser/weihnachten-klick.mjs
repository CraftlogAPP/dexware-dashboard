// Klick-Test Weihnachtsgeschenk im Browser (26.12.2026) in Edge headless — durch die ECHTEN Bereiche, aber mit nachgestelltem Netz:
// Jede Anfrage, die nicht an den Dev-Server geht, wird hier beantwortet oder abgewiesen (CDP „Fetch“). Es geht NIE etwas an einen echten
// Server (die Funktion „gutschein“ legt beim Fragen einen Code an). Erfundene Anmeldung, erfundener Betrieb.
//   A  alle 15 Bereiche am Handy (390 px): Hinweis → Seite → Einlösen → Rückfrage → Pro bis …, Pro gilt im Bereich, Hinweis weg
//   B  Mitarbeiter: kein Hinweis, Seite mit einem Satz, KEINE Anfrage an „gutschein“
//   C  ohne Anmeldung: Link mit ?konto=neu zeigt „Konto anlegen“, die Geschenk-Seite ist als Ziel gemerkt
//   D  alle Sprachen bei 360 px (WinterDex): nur die eigene App, nichts ragt aus dem Bild; CraftDex auf Französisch → Übersicht
//   E  Störung, offline, schon eingelöst, Ende laut Server, Ende laut Uhr
//   npx vite --port 5273 --strictPort
//   node tests/browser/weihnachten-klick.mjs http://localhost:5273 <ausgabe-ordner>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [base = 'http://localhost:5273', aus = path.join(tmpdir(), 'weihnachten-klick')] = process.argv.slice(2);
mkdirSync(aus, { recursive: true });
const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(path.join(tmpdir(), 'edge-wg-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--disable-web-security', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500)}`);
};

// ------------------------------------------------------------------------------------------------ nachgestellte Server
const TAG = 864e5;
const APPS = ['winterdex', 'objektdex', 'spieldex', 'pruefdex', 'leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'geruestdex', 'regaldex', 'hebedex', 'schutzdex', 'kfzdex', 'tourdex', 'craftdex'];
const ALLE = [...APPS, 'baumdex', 'hausdex', 'installateurdex', 'dokudex'];
const UID = '11111111-1111-4111-8111-111111111111';
const EMAIL = 'probe@example.com';
let S;
const neu = (mehr = {}) => (S = { rolle: 'owner', land: 'AT', einloesungen: [], pro: new Set(), art: 'gut', gutschein: [], fremd: [], neinNoch: 0, ...mehr });
const konto = () => ({ id: UID, aud: 'authenticated', role: 'authenticated', email: EMAIL, email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sitzung = () => {
  const exp = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
  return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, exp, email: EMAIL, role: 'authenticated' })}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 30 * 24 * 3600, expires_at: exp, user: konto() };
};
const orgZeile = () => ({ id: '22222222-2222-4222-8222-222222222222', name: 'Muster GmbH', land: S.land, owner_user_id: S.rolle === 'owner' ? UID : '33333333-3333-4333-8333-333333333333', created_at: '2026-01-01T00:00:00Z', plan: 'free' });
function gutschein(body, app) {
  // „status“ ist das Jahresabo-Dankeschön von WinterDex (gab es schon vorher, legt nichts an)
  if (body.aktion === 'status') return [200, { berechtigt: false, grund: 'kein_abo', gutschein: null }];
  S.gutschein.push({ ...body, app });
  if (S.art === 'gestoert') return [500, { fehler: 'server' }];
  if (S.art === 'offline') return null;
  const ende = '2027-01-04T22:59:59.000Z';
  if (body.aktion === 'weihnachten') {
    const vorbei = S.art === 'vorbei';
    return [200, { aktiv: !vorbei, ...(vorbei ? { grund: 'vorbei' } : {}), start: '2026-12-22T23:00:00.000Z', ende, tage: 7, apps: ALLE, code: vorbei ? null : 'WD-7K3M-9P2X', einloesungen: S.einloesungen }];
  }
  if (body.aktion !== 'einloesen' || body.code !== 'WD-7K3M-9P2X') return [404, { fehler: 'code_unbekannt' }];
  const e = { app: body.fuer, eingeloest_am: new Date().toISOString(), pro_bis: new Date(Date.now() + 7 * TAG).toISOString() };
  if (S.art === 'doppelt') {
    if (!S.einloesungen.length) S.einloesungen.push(e);
    return [409, { fehler: 'schon_eingeloest', app: body.fuer, pro_bis: e.pro_bis }];
  }
  S.einloesungen.push(e);
  S.pro.add(body.fuer);
  return [200, { ok: true, app: body.fuer, pro_bis: e.pro_bis, weihnachten: true }];
}
/** [Status, Antwort] oder null = kein Netz. hier = Bereich, der gerade offen ist */
function antworte(url, method, kopf, body, hier) {
  const u = new URL(url);
  const p = u.pathname;
  const eins = /vnd\.pgrst\.object/.test(kopf.accept ?? kopf.Accept ?? '');
  const zeilen = (z) => [200, eins ? (z[0] ?? null) : z];
  if (p.endsWith('/functions/v1/gutschein')) return gutschein(JSON.parse(body || '{}'), hier);
  if (p.endsWith('/functions/v1/suite-status')) return [200, { active: S.pro.has(u.searchParams.get('app')), suite: false, bestand: false }];
  if (/revenuecat/.test(u.host)) return [200, { subscriber: { entitlements: {}, subscriptions: {}, non_subscriptions: {} } }];
  if (p.endsWith('/auth/v1/user')) return [200, konto()];
  if (p.includes('/auth/v1/')) return [200, {}];
  if (/\/rpc\/(org_pro_active|schutz_pro_active)$/.test(p)) {
    // wie der echte Zwischenspeicher: „kein Pro“ gilt noch kurz weiter
    if (S.pro.has(hier) && S.neinNoch > 0) {
      S.neinNoch--;
      return [200, false];
    }
    return [200, S.pro.has(hier)];
  }
  if (/\/rest\/v1\/membership$/.test(p)) return zeilen(S.rolle ? [{ id: 'm1', org_id: orgZeile().id, user_id: UID, role: S.rolle }] : []);
  if (/\/rest\/v1\/org$/.test(p)) return zeilen(S.rolle ? [orgZeile()] : []);
  if (/\/rest\/v1\/rpc\//.test(p)) return [200, null];
  if (/\/rest\/v1\//.test(p)) return eins ? [406, { code: 'PGRST116', message: 'no rows' }] : [200, []];
  S.fremd.push(`${method} ${u.host}${p}`);
  return [404, {}];
}

// ------------------------------------------------------------------------------------------------ Browser
async function verbinde(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => {
    ws.onopen = r;
    ws.onerror = j;
  });
  let id = 0;
  const waiting = new Map();
  const handler = new Set();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && waiting.has(d.id)) {
      waiting.get(d.id)(d);
      waiting.delete(d.id);
    } else if (d.method) for (const h of handler) h(d);
  };
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      waiting.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (r.result?.exceptionDetails) throw new Error(`Seitenfehler: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`);
    return r.result?.result?.value;
  };
  return { ws, send, ev, handler };
}
let main;
let vorabId = null;
let hier = '';
const seitenFehler = [];
async function oeffne(app, pfad, { breite = 390, hoehe = 844, sprache = 'de', angemeldet = true, uhr = null, behalten = false, vorab = '' } = {}) {
  hier = app;
  if (vorabId) await main.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: vorabId });
  const leer = behalten ? '' : 'if (!sessionStorage.getItem("__test")) { localStorage.clear(); sessionStorage.clear(); sessionStorage.setItem("__test", "1"); }';
  const an = angemeldet ? `localStorage.setItem('dexware-dash-${app}', ${JSON.stringify(JSON.stringify(sitzung()))});` : '';
  const zeit = uhr ? `{ const v = ${Date.parse(uhr)} - Date.now(); const D = Date; const jetzt = () => D.now() + v; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(jetzt()); } static now() { return jetzt(); } }; }` : '';
  if (!behalten) await main.ev('try { sessionStorage.clear() } catch {}');
  const r = await main.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.origin === ${JSON.stringify(new URL(base).origin)}) { ${leer} localStorage.setItem('dexware.sprache.winterdex', ${JSON.stringify(sprache)}); ${vorab} ${an} } ${zeit}` });
  vorabId = r.result.identifier;
  await main.send('Emulation.setDeviceMetricsOverride', { width: breite, height: hoehe, deviceScaleFactor: 1, mobile: breite < 600 });
  seitenFehler.length = 0;
  await main.send('Page.navigate', { url: `${base}${pfad}` });
  await sleep(300);
  for (let i = 0; i < 100 && (await main.ev('document.readyState')) !== 'complete'; i++) await sleep(100);
}
async function warteAuf(js, ms = 20000) {
  for (let t = 0; t < ms; t += 120) {
    if (await main.ev(js).catch(() => false)) return true;
    await sleep(120);
  }
  return false;
}
const text = (sel = 'main, .page') => main.ev(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`);
const da = (sel) => `!!document.querySelector(${JSON.stringify(sel)})`;
const klick = (js) => main.ev(`(() => { const e = ${js}; if (!e) return false; e.click(); return true; })()`);
const pfadJetzt = () => main.ev('location.pathname');
const quer = () => main.ev('document.documentElement.scrollWidth - window.innerWidth');
/** Teile der Geschenk-Seite, die seitlich aus dem Bild ragen oder deren Text abgeschnitten ist */
const ragt = () =>
  main.ev(`[...document.querySelectorAll('.gk-page *, .gk-hinweis, .gk-hinweis *, .modal-card *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5 || (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline' && e.clientWidth > 0)); }).map((e) => e.className + ':' + (e.textContent ?? '').slice(0, 30)).slice(0, 5)`);
async function bild(datei, ganz = false) {
  await sleep(700);
  const hoehe = ganz ? await main.ev('document.documentElement.scrollHeight') : null;
  const breite = await main.ev('innerWidth');
  const shot = await main.send('Page.captureScreenshot', { format: 'png', ...(ganz ? { captureBeyondViewport: true, clip: { x: 0, y: 0, width: breite, height: hoehe, scale: 1 } } : {}) });
  writeFileSync(path.join(aus, datei), Buffer.from(shot.result.data, 'base64'));
}
const eigenerKnopf = `document.querySelector('.gk-app .btn')`;
const ja = `[...document.querySelectorAll('.gk-frage-knoepfe .btn')].at(-1)`;
const HINWEIS = '.gk-hinweis a';

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    target = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page')).catch(() => null);
  }
  if (!target) throw new Error('Edge nicht erreichbar');
  main = await verbinde(target.webSocketDebuggerUrl);
  await main.send('Page.enable');
  await main.send('Runtime.enable');
  neu();
  const eigen = new URL(base).origin;
  main.handler.add((d) => {
    if (d.method === 'Runtime.exceptionThrown') seitenFehler.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text);
    if (d.method !== 'Fetch.requestPaused') return;
    const { requestId, request } = d.params;
    if (request.url.startsWith(eigen) || /^(data|blob|about):/.test(request.url)) return void main.send('Fetch.continueRequest', { requestId });
    const kopf = [
      { name: 'access-control-allow-origin', value: '*' },
      { name: 'access-control-allow-headers', value: '*' },
      { name: 'content-type', value: 'application/json' },
    ];
    if (request.method === 'OPTIONS') return void main.send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: kopf });
    const a = antworte(request.url, request.method, request.headers, request.postData, hier);
    if (!a) return void main.send('Fetch.failRequest', { requestId, errorReason: 'InternetDisconnected' });
    void main.send('Fetch.fulfillRequest', { requestId, responseCode: a[0], responseHeaders: kopf, body: Buffer.from(JSON.stringify(a[1])).toString('base64') });
  });
  await main.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  await oeffne('spieldex', '/', { angemeldet: false });

  // ---------------------------------------------------------------------------------------------- A
  for (const app of APPS) {
    console.log(`\nA: ${app}`);
    neu();
    await oeffne(app, `/app/${app}`);
    check('Hinweis über der Übersicht', await warteAuf(da(HINWEIS), 30000), (await text('body')).slice(0, 300));
    check('nichts ragt aus dem Bild', (await quer()) <= 0 && !(await ragt()).length, await ragt());
    if (['winterdex', 'craftdex', 'schutzdex'].includes(app)) await bild(`a-${app}-hinweis.png`);
    await klick(`document.querySelector('${HINWEIS}')`);
    check('führt zur Geschenk-Seite mit Liste', (await warteAuf(da('.gk-liste'))) && (await pfadJetzt()) === `/app/${app}/weihnachten`);
    const namen = await main.ev(`[...document.querySelectorAll('.gk-app-text b')].map((e) => e.textContent)`);
    check('eigene App zuerst, 16 Apps', namen.length === 16 && new Set(namen).size === 16, namen);
    check('Seite ragt nicht aus dem Bild', (await quer()) <= 0 && !(await ragt()).length, await ragt());
    check('Abstand zum Kartenrand (keine fremde Regel greift)', (await main.ev(`Math.min(...[...document.querySelectorAll('.gk-app')].map((e) => { const k = e.getBoundingClientRect(); return Math.min(e.firstElementChild.getBoundingClientRect().left - k.left, k.right - e.lastElementChild.getBoundingClientRect().right); }))`)) >= 12);
    check('Knöpfe mindestens 44 px hoch', (await main.ev(`Math.min(...[...document.querySelectorAll('.gk-page .btn')].map((e) => e.getBoundingClientRect().height))`)) >= 44, await main.ev(`[...document.querySelectorAll('.gk-page .btn')].map((e) => e.textContent + ' ' + e.getBoundingClientRect().height).slice(0, 4)`));
    if (['winterdex', 'craftdex', 'schutzdex'].includes(app)) await bild(`a-${app}-seite.png`, true);
    S.neinNoch = app === 'winterdex' ? 2 : 0;
    await klick(eigenerKnopf);
    check('Rückfrage nennt den Tag', (await warteAuf(da('.gk-frage-knoepfe'))) && /ab jetzt bis \d\d\.\d\d\.\d{4}/.test(await text('.modal-backdrop')), await text('.modal-backdrop'));
    check('noch nichts eingelöst', !S.gutschein.some((g) => g.aktion === 'einloesen'));
    if (app === 'winterdex') await bild('a-winterdex-rueckfrage.png');
    await klick(ja);
    check('eingelöst für die eigene App', (await warteAuf(da('.gk-erfolg'))) && S.gutschein.filter((g) => g.aktion === 'einloesen').length === 1 && S.gutschein.find((g) => g.aktion === 'einloesen').fuer === app, S.gutschein);
    check('Pro gilt im Bereich (kein „wird bestätigt“, kein „kann noch dauern“)', await warteAuf(`!document.querySelector('.gk-erfolg .muted')`, 25000), await text('.gk-erfolg'));
    check('Zeile zeigt „Pro bis …“', /^Pro bis \d\d\.\d\d\.\d{4}$/.test(await main.ev(`document.querySelector('.gk-app .badge')?.textContent ?? ''`)));
    if (['winterdex', 'craftdex'].includes(app)) await bild(`a-${app}-erfolg.png`, true);
    await klick(`document.querySelector('.gk-erfolg a')`);
    await warteAuf(`location.pathname === '/app/${app}'`);
    await sleep(1200);
    check('zurück in der Übersicht, kein Hinweis mehr', (await pfadJetzt()).startsWith(`/app/${app}`) && !(await main.ev(da('.gk-hinweis'))));
    check('keine Fehler auf der Seite, kein fremder Aufruf', !seitenFehler.length && !S.fremd.length, [...seitenFehler, ...S.fremd]);
  }

  // ---------------------------------------------------------------------------------------------- A2: andere App, Kopieren, Schließen
  console.log('\nA2: andere App einlösen, Hinweis schließen');
  neu();
  await oeffne('leiterdex', '/app/leiterdex');
  await warteAuf(da(HINWEIS));
  await klick(`document.querySelector('.gk-hinweis .confirm-x')`);
  check('Schließen räumt den Hinweis weg', await warteAuf(`!document.querySelector('.gk-hinweis')`));
  await oeffne('leiterdex', '/app/leiterdex', { behalten: true });
  await sleep(2500);
  check('heute kommt er nicht wieder', !(await main.ev(da('.gk-hinweis'))));
  await oeffne('leiterdex', '/app/leiterdex/weihnachten', { breite: 360, hoehe: 740 });
  await warteAuf(da('.gk-liste'));
  check('360 px: nichts ragt aus dem Bild', (await quer()) <= 0 && !(await ragt()).length, await ragt());
  await bild('a2-leiterdex-360.png', true);
  await klick(`document.querySelectorAll('.gk-app .btn')[1]`);
  await warteAuf(da('.gk-frage-knoepfe'));
  check('Rückfrage nennt die E-Mail', (await text('.modal-backdrop')).includes(EMAIL), await text('.modal-backdrop'));
  await klick(ja);
  await warteAuf(da('.gk-erfolg'));
  check('Erfolg nennt App, Mail und führt in den Bereich', (await text('.gk-erfolg')).includes('WinterDex Pro ist bis') && (await main.ev(`document.querySelector('.gk-erfolg a').getAttribute('href')`)) === '/app/winterdex', await text('.gk-erfolg'));
  await bild('a2-leiterdex-andere.png');
  check('Anleitung: wo ein neues Konto nur in der App geht', (await text('.gk-schritte')).includes('(bei ObjektDex, TourDex und CraftDex geht das nur in der App auf dem Android-Handy)'), await text('.gk-schritte'));
  await klick(`[...document.querySelectorAll('.gk-app')].find((e) => /ObjektDex/.test(e.textContent)).querySelector('.btn')`);
  await warteAuf(da('.gk-frage-knoepfe'));
  check('Rückfrage ObjektDex: Konto zuerst in der App', (await text('.modal-backdrop')).includes('Noch kein Konto in ObjektDex?'), await text('.modal-backdrop'));
  await bild('a2-leiterdex-konto-zuerst.png');
  await klick(`document.querySelector('.gk-frage-knoepfe .btn')`);
  check('Abbrechen löst nichts ein', (await warteAuf(`!document.querySelector('.gk-frage-knoepfe')`)) && S.gutschein.filter((g) => g.aktion === 'einloesen').length === 1);
  check('BaumDex führt zum Code-Feld im BaumDex-Portal', (await main.ev(`document.querySelector('a.btn[target=_blank]')?.href`)) === 'https://baumdex.dexware.app/subscribe#gutschein');
  await oeffne('leiterdex', '/app/leiterdex/weihnachten', { breite: 1280, hoehe: 900 });
  await warteAuf(da('.gk-liste'));
  await bild('a2-leiterdex-pc.png', true);

  // ---------------------------------------------------------------------------------------------- B
  console.log('\nB: Mitarbeiter und Konto ohne Betrieb');
  for (const app of ['spieldex', 'winterdex', 'kfzdex']) {
    neu({ rolle: app === 'winterdex' ? 'manager' : 'worker' });
    await oeffne(app, `/app/${app}`);
    await sleep(3500);
    check(`${app}: kein Hinweis`, !(await main.ev(da('.gk-hinweis'))));
    await oeffne(app, `/app/${app}/weihnachten`);
    check(`${app}: ein Satz statt der Liste`, (await warteAuf(da('.gk-page .info-box'))) && (await text('.gk-page')).includes('Inhaberin oder der Inhaber') && !(await main.ev(da('.gk-liste'))));
    check(`${app}: keine Anfrage an „gutschein“`, !S.gutschein.length, S.gutschein);
  }
  neu({ rolle: null });
  await oeffne('spieldex', '/app/spieldex/weihnachten');
  await warteAuf(da('.gk-liste'));
  await klick(eigenerKnopf);
  await warteAuf(da('.gk-frage-knoepfe'));
  await klick(ja);
  check('noch kein Betrieb: Einlösen geht, ohne Warten auf den Betrieb', (await warteAuf(da('.gk-erfolg'))) && !(await main.ev(da('.gk-erfolg .muted'))));

  // ---------------------------------------------------------------------------------------------- C
  console.log('\nC: ohne Anmeldung');
  for (const app of ['spieldex', 'winterdex', 'schutzdex']) {
    neu();
    await oeffne(app, `/app/${app}/weihnachten?konto=neu`, { angemeldet: false });
    check(`${app}: „Konto anlegen“ ist offen`, (await warteAuf(da('input[type=password]'))) && /Konto (anlegen|erstellen)|Registrieren/i.test(await text('body')), (await text('body')).slice(0, 300));
    check(`${app}: Adresse bleibt die Geschenk-Seite`, (await pfadJetzt()) === `/app/${app}/weihnachten`);
    check(`${app}: keine Anfrage an „gutschein“`, !S.gutschein.length);
    if (app === 'spieldex') await bild('c-spieldex-konto.png');
  }

  // Rückkehr von Google bzw. vom Bestätigungslink: Man landet auf der Startseite des Bereichs, der Merker führt weiter zur Geschenk-Seite
  neu();
  await oeffne('spieldex', '/app/spieldex', { vorab: "localStorage.setItem('dexware-dash-return', JSON.stringify({ appId: 'spieldex', path: '/app/spieldex/weihnachten', at: Date.now(), ttl: 864e5 }));" });
  check('nach Google oder Bestätigungslink: gleich auf der Geschenk-Seite', (await warteAuf(da('.gk-liste'))) && (await pfadJetzt()) === '/app/spieldex/weihnachten');

  // ---------------------------------------------------------------------------------------------- D
  console.log('\nD: Sprachen bei 360 px');
  for (const l of ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg']) {
    neu();
    await oeffne('winterdex', '/app/winterdex', { sprache: l, breite: 360, hoehe: 740 });
    const h = await warteAuf(da(HINWEIS), 30000);
    const r1 = [await quer(), ...(await ragt())];
    await klick(`document.querySelector('${HINWEIS}')`);
    await warteAuf(da('.gk-liste'));
    const n = await main.ev(`document.querySelectorAll('.gk-app').length`);
    const t = await text('.gk-page');
    const r2 = [await quer(), ...(await ragt())];
    await klick(eigenerKnopf);
    await warteAuf(da('.gk-frage-knoepfe'));
    const r3 = [await quer(), ...(await ragt())];
    if (['fr', 'fi', 'bg'].includes(l)) await bild(`d-${l}-rueckfrage.png`);
    await klick(ja);
    await warteAuf(da('.gk-erfolg'));
    const r4 = [await quer(), ...(await ragt())];
    if (['de', 'fr', 'fi', 'bg'].includes(l)) await bild(`d-${l}.png`, true);
    check(`${l}: Hinweis, ${l === 'de' ? '16 Apps' : 'nur WinterDex'}, kein roher Schlüssel, nichts ragt hinaus`, h && n === (l === 'de' ? 16 : 1) && !/wg\.|\{\{/.test(t) && [r1, r2, r3, r4].every((r) => r[0] <= 0 && r.length === 1), { h, n, r1, r2, r3, r4 });
    if (l !== 'de') check(`${l}: keine deutschen Sätze`, !/Dein |Woche|Kopieren|einlösen/.test(t), t.slice(0, 300));
  }
  neu();
  await oeffne('craftdex', '/app/craftdex/weihnachten', { sprache: 'fr' });
  check('CraftDex auf Französisch: weiter zur Übersicht, keine Anfrage', (await warteAuf(`location.pathname === '/app/craftdex'`)) && !S.gutschein.length);
  neu({ land: 'IT' });
  await oeffne('winterdex', '/app/winterdex/weihnachten');
  await warteAuf(da('.gk-liste'));
  check('Betrieb außerhalb von DE/AT/CH/LI: nur die eigene App', (await main.ev(`document.querySelectorAll('.gk-app').length`)) === 1);

  // ---------------------------------------------------------------------------------------------- E
  console.log('\nE: Störungen und Ende');
  neu({ art: 'gestoert' });
  await oeffne('spieldex', '/app/spieldex');
  await sleep(3500);
  check('Störung: kein Hinweis, Übersicht steht', !(await main.ev(da('.gk-hinweis'))) && !(await main.ev(da('.err-boundary'))));
  await oeffne('spieldex', '/app/spieldex/weihnachten');
  check('Störung: Meldung mit „Nochmal“', (await warteAuf(da('.gk-page .error-box'))) && !(await main.ev(da('.gk-liste'))));
  S.art = 'gut';
  await klick(`document.querySelector('.gk-page button.btn')`);
  check('„Nochmal“ lädt die Liste', await warteAuf(da('.gk-liste')));
  S.art = 'offline';
  await klick(eigenerKnopf);
  await warteAuf(da('.gk-frage-knoepfe'));
  await klick(ja);
  check('offline beim Einlösen: Meldung, nichts eingelöst', (await warteAuf(da('.gk-page .error-box'))) && !(await main.ev(da('.gk-erfolg'))) && !S.einloesungen.length);
  await bild('e-offline.png');
  neu({ art: 'doppelt' });
  await oeffne('spieldex', '/app/spieldex/weihnachten');
  await warteAuf(da('.gk-liste'));
  await klick(eigenerKnopf);
  await warteAuf(da('.gk-frage-knoepfe'));
  await klick(ja);
  check('am Handy schon eingelöst: Satz und „Pro bis …“', (await warteAuf(da('.gk-page .error-box'))) && (await warteAuf(da('.gk-app .badge.green'))));
  neu({ art: 'vorbei', einloesungen: [{ app: 'spieldex', eingeloest_am: '2027-01-04T10:00:00Z', pro_bis: '2027-01-11T10:00:00Z' }] });
  await oeffne('spieldex', '/app/spieldex/weihnachten', { uhr: '2027-01-06T10:00:00+01:00' });
  check('06.01.: „vorbei“ mit laufender Woche', (await warteAuf(da('.gk-page .card'))) && /Pro bis 11\.01\.2027/.test(await text('.gk-page')), await text('.gk-page'));
  check('kein Angebot mehr, wenn es vorbei ist', !/1 Woche Pro gratis/.test(await text('.gk-page')));
  await bild('e-vorbei.png');
  neu();
  await oeffne('spieldex', '/app/spieldex', { uhr: '2027-01-05T00:00:30+01:00' });
  await sleep(3000);
  check('05.01. 0:00: kein Hinweis, keine Anfrage', !(await main.ev(da('.gk-hinweis'))) && !S.gutschein.length);
  await oeffne('spieldex', '/app/spieldex/weihnachten', { uhr: '2027-01-12T00:00:30+01:00' });
  check('12.01.: Seite führt zur Übersicht, keine Anfrage', (await warteAuf(`location.pathname === '/app/spieldex'`)) && !S.gutschein.length);
} catch (e) {
  check('Lauf ohne Abbruch', false, e.stack ?? String(e));
} finally {
  main?.ws.close();
  edge.kill();
}
console.log(`\n${ok} ok, ${fail} Fehler — Bilder: ${aus}`);
process.exit(fail ? 1 : 0);
