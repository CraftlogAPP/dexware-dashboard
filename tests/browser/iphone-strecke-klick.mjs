// Klick-Test „Strecke im Browser am iPhone“ (12/2026) in Edge headless — NUR Demo-Modus (?demo) und erfundene
// Beispiel-Fahrten, nie echte Server/Kundendaten. Handy 390 px mit iPhone-Kennung, Ortung per DevTools.
// Prüft: Hinweis „Bildschirm bleibt während der Strecke an – bitte nicht sperren.“ (Wachhalte-Sperre als Attrappe),
// Seite verdeckt (Sperre) → Rückkehr-Hinweis „Aufzeichnung war … unterbrochen“ + Grund, Seite eingefroren OHNE Meldung
// (Debugger-Pause = Safari hält die Seite an) → ebenso erkannt, Sperre abgelehnt → Anleitung, Antippen holt sie zurück,
// Abschluss mit Gründen, gespeicherte Zeile (gaps mit 'hidden'), Fahrt-Detail + PDF der Beispiel-Fahrt „Handy gesperrt“
// (Lücke entlang der Vorlage gepunktet, ergänzt, nicht gemessen). Bilder landen im Ausgabe-Ordner.
//
//   npx vite --port 5287 --strictPort
//   node tests/browser/iphone-strecke-klick.mjs http://localhost:5287 <ausgabe-ordner>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [base = 'http://localhost:5287', aus = path.join(tmpdir(), 'iphone-strecke-klick')] = process.argv.slice(2);
mkdirSync(aus, { recursive: true });
const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(path.join(tmpdir(), 'edge-ip-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + String(extra).slice(0, 400)}`);
};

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
  const ev = async (expression, userGesture = false) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture });
    if (r.result?.exceptionDetails) throw new Error(`Seitenfehler: ${JSON.stringify(r.result.exceptionDetails).slice(0, 400)}`);
    return r.result?.result?.value;
  };
  return { ws, send, ev, handler };
}
const ziele = async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.type === 'page');

let main;
const seitenFehler = [];
async function oeffne(url, breite = 390, hoehe = 844) {
  await main.send('Emulation.setDeviceMetricsOverride', { width: breite, height: hoehe, deviceScaleFactor: 2, mobile: breite < 600 });
  seitenFehler.length = 0;
  await main.send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    if ((await main.ev('document.readyState')) === 'complete') break;
  }
}
async function warteAuf(js, ms = 15000) {
  for (let t = 0; t < ms; t += 150) {
    if (await main.ev(js)) return true;
    await sleep(150);
  }
  return false;
}
async function bild(datei, ganz = false) {
  await sleep(400);
  const shot = await main.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: ganz });
  writeFileSync(path.join(aus, datei), Buffer.from(shot.result.data, 'base64'));
}
const text = (sel) => main.ev(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);
const knopf = (t) => main.ev(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes(${JSON.stringify(t)})); if (!b) return false; b.click(); return true; })()`, true);
// Ort setzen (Musterstadt, Demo-Strecke „Gehweg Hauptstraße“)
const ort = (la, ln, acc = 5) => main.send('Emulation.setGeolocationOverride', { latitude: la, longitude: ln, accuracy: acc });
const vis = async (v) => main.ev(`window.__vis = ${JSON.stringify(v)}; document.dispatchEvent(new Event('visibilitychange')); true`);

// Seite vor dem Laden: Wachhalte-Sperre als Attrappe (headless hat keinen Bildschirm) + steuerbare Sichtbarkeit
const VORAB = `
  window.__wl = { modus: 'ok', anfragen: 0, letzte: null };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => {
    window.__wl.anfragen++;
    if (window.__wl.modus !== 'ok') throw new DOMException('abgelehnt', 'NotAllowedError');
    const l = new Set();
    const s = { released: false, release: async () => { if (s.released) return; s.released = true; l.forEach((f) => f()); }, addEventListener: (t, f) => l.add(f) };
    window.__wl.letzte = s;
    return s;
  } } });
  window.__vis = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__vis === 'hidden' });
`;

try {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    await sleep(200);
    try {
      target = (await ziele())[0];
    } catch {
      /* noch nicht bereit */
    }
  }
  if (!target) throw new Error('Edge nicht erreichbar');
  main = await verbinde(target.webSocketDebuggerUrl);
  await main.send('Page.enable');
  await main.send('Runtime.enable');
  main.handler.add((d) => {
    if (d.method === 'Runtime.exceptionThrown') seitenFehler.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') seitenFehler.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  });
  const fehler = () => seitenFehler.filter((f) => !/tile\.openstreetmap|ERR_|net::|Failed to load resource/i.test(f));
  await main.send('Emulation.setUserAgentOverride', { userAgent: IPHONE, platform: 'iPhone' });
  await main.send('Page.addScriptToEvaluateOnNewDocument', { source: VORAB });
  await main.send('Browser.grantPermissions', { origin: new URL(base).origin, permissions: ['geolocation'] });

  // ------------------------------------------------------------------ A: Start, Hinweis „Bildschirm bleibt an“
  console.log('\nA: Strecke fahren im Browser (iPhone 390 px)');
  await ort(47.0712, 15.4412);
  await oeffne(`${base}/app/winterdex/aussendienst/strecken/00000000-0000-4000-8000-0000000000c1/fahren?demo`);
  check('Start-Seite da, „GPS gut“', await warteAuf(`document.body.innerText.includes('GPS gut')`, 20000), await main.ev('document.body.innerText.slice(0, 300)'));
  await bild('1-bereit.png');
  check('Start gedrückt', await knopf('Start'));
  check('Hinweis „Bildschirm bleibt während der Strecke an – bitte nicht sperren.“', await warteAuf(`document.querySelector('.sr-wach')?.textContent.trim() === 'Bildschirm bleibt während der Strecke an – bitte nicht sperren.'`, 5000), await text('.sr-wach'));
  check('Wachhalte-Sperre angefordert', (await main.ev('window.__wl.anfragen')) >= 1);
  const weg = [[47.0713, 15.4414], [47.0714, 15.4416], [47.0715, 15.4418], [47.0716, 15.442], [47.0717, 15.4422]];
  for (const [la, ln] of weg) {
    await ort(la, ln);
    await sleep(1100);
  }
  await bild('2-aufzeichnung.png');

  // ------------------------------------------------------------------ B: Handy gesperrt (Seite verdeckt) → Rückkehr
  console.log('\nB: Handy gesperrt — Seite verdeckt, 12 s später zurück');
  await vis('hidden');
  await main.ev('window.__wl.letzte?.release(); true'); // der Browser gibt die Sperre beim Verdecken frei
  await sleep(12500);
  await ort(47.0722, 15.4427); // inzwischen weitergegangen
  await vis('visible');
  check('Rückkehr-Hinweis erscheint', await warteAuf(`!!document.querySelector('.sr-pause')`, 5000));
  const ph = await text('.sr-pause');
  check('„Aufzeichnung war 12 Sek. unterbrochen“ + „Bildschirm aus oder andere App“ + „nicht aufgezeichnet“', /Aufzeichnung war 1[23] Sek\. unterbrochen/.test(ph ?? '') && ph.includes('Bildschirm aus oder andere App') && ph.includes('nicht aufgezeichnet'), ph);
  check('Tipp zur Vorlage („Rot markierte Abschnitte …“)', (ph ?? '').includes('Rot markierte Abschnitte zählen noch nicht'));
  const gl = await text('.sr-gaps');
  check('Zeile „1 Unterbrechung … Bildschirm aus oder andere App“', /^1 Unterbrechung der Aufzeichnung \(\d\d:\d\d(–\d\d:\d\d)? Bildschirm aus oder andere App\)/.test(gl ?? ''), gl);
  check('Wachhalte-Sperre neu angefordert', (await main.ev('window.__wl.anfragen')) >= 2 && (await main.ev(`!!document.querySelector('.sr-wach')`)));
  await bild('3-zurueck-nach-sperre.png');
  check('„Verstanden“ schließt den Hinweis', (await knopf('Verstanden')) && (await warteAuf(`!document.querySelector('.sr-pause')`, 3000)));

  // ------------------------------------------------------------------ C: Seite eingefroren ohne Meldung (Herzschlag)
  console.log('\nC: Seite 13 s angehalten, ohne dass der Browser „verdeckt“ meldet');
  await ort(47.0723, 15.4428);
  await sleep(1500);
  await main.send('Debugger.enable');
  await main.send('Debugger.pause');
  await sleep(13000);
  await main.send('Debugger.resume');
  await main.send('Debugger.disable');
  await ort(47.0726, 15.4431);
  check('auch ohne Meldung erkannt: Hinweis + 2. Unterbrechung', await warteAuf(`!!document.querySelector('.sr-pause') && /^2 Unterbrechungen/.test(document.querySelector('.sr-gaps')?.textContent ?? '')`, 6000), await text('.sr-gaps'));
  check('Hinweis nennt ~13 Sek.', /Aufzeichnung war 1[2-5] Sek\. unterbrochen/.test((await text('.sr-pause')) ?? ''), await text('.sr-pause'));
  check('kurze Lücke: Uhrzeit nicht doppelt („11:17 Uhr“, nicht „11:17–11:17“)', !/(\d\d:\d\d)–\1/.test((await text('.sr-pause')) ?? '') && !/(\d\d:\d\d)–\1/.test((await text('.sr-gaps')) ?? ''));
  await knopf('Verstanden');

  // ------------------------------------------------------------------ D: Sperre abgelehnt → Anleitung, Antippen holt sie
  console.log('\nD: Wachhalte-Sperre abgelehnt (z. B. Stromsparmodus) → Anleitung, Antippen');
  await main.ev(`window.__wl.modus = 'nein'; window.__wl.letzte?.release(); true`);
  check('Anleitung „Bildschirm bleibt nicht von selbst an“ (iPhone-Weg) statt grünem Hinweis', await warteAuf(`document.body.innerText.includes('Bildschirm bleibt nicht von selbst an') && document.body.innerText.includes('Automatische Sperre') && !document.querySelector('.sr-wach')`, 5000));
  await bild('4-sperre-abgelehnt.png');
  await main.ev(`window.__wl.modus = 'ok'; true`);
  const vorher = await main.ev('window.__wl.anfragen');
  const r = await main.ev(`(() => { const h = document.querySelector('.sr-rec-head h1').getBoundingClientRect(); return { x: h.x + 20, y: h.y + h.height / 2 }; })()`);
  await main.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await main.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  check('Antippen irgendwo: neue Anfrage, grüner Hinweis wieder da', await warteAuf(`!!document.querySelector('.sr-wach')`, 4000) && (await main.ev('window.__wl.anfragen')) > vorher);

  // ------------------------------------------------------------------ E: Beenden, Abschluss, gespeicherte Zeile
  console.log('\nE: Fahrt beenden und speichern');
  await ort(47.0733, 15.4452);
  await sleep(1200);
  await knopf('Fahrt beenden');
  await warteAuf(`[...document.querySelectorAll('button')].some((b) => b.textContent.includes('Ja, beenden'))`, 4000);
  await knopf('Ja, beenden');
  check('Abschluss-Seite', await warteAuf(`document.body.innerText.includes('Fahrt abschließen')`, 5000));
  const abschluss = await main.ev(`[...document.querySelectorAll('.ez-warn')].map((e) => e.textContent).join(' | ')`);
  check('Abschluss nennt beide Unterbrechungen mit Grund', /2 Unterbrechungen der Aufzeichnung \(\d\d:\d\d(–\d\d:\d\d)? Bildschirm aus oder andere App, \d\d:\d\d(–\d\d:\d\d)? Bildschirm aus oder andere App\)/.test(abschluss), abschluss);
  await bild('5-abschluss.png', true);
  await main.ev(`(() => { const i = [...document.querySelectorAll('input')].find((x) => /Name|Wer/i.test(x.getAttribute('aria-label') ?? x.placeholder ?? x.name ?? '')) ; if (i && !i.value) { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(i, 'Test'); i.dispatchEvent(new Event('input', { bubbles: true })); } return true; })()`);
  await knopf('Fahrt speichern');
  const gespeichert = await warteAuf(`/Fahrt gesichert|Auf dem Gerät gesichert/.test(document.body.innerText) || /Fahrt \\{/.test(document.body.innerText)`, 8000);
  check('Fahrt gespeichert (Demo)', gespeichert, await main.ev('document.body.innerText.slice(0, 400)'));
  const log = await main.ev(`(document.body.innerText.match(/Fahrt \\{[^\\n]*/) ?? [''])[0]`);
  check('gespeicherte Zeile: gaps mit Grund "hidden" (2×)', (log.match(/"hidden"/g) ?? []).length === 2, log.slice(0, 300));
  check('keine Seitenfehler', fehler().length === 0, fehler().join(' | '));

  // ------------------------------------------------------------------ F: Fahrt-Detail + PDF der Beispiel-Fahrt
  console.log('\nF: Beispiel „Gehsteig, Handy gesperrt“ — Karte, Legende, PDF');
  for (const [breite, hoehe, name] of [[1280, 900, 'desktop'], [390, 844, 'handy']]) {
    await oeffne(`${base}/app/winterdex/fahrten-demo/demo-gesperrt?demo`, breite, hoehe);
    check(`${name}: Karte da`, await warteAuf(`!!document.querySelector('.fk-map.leaflet-container')`, 15000));
    await warteAuf(`document.querySelectorAll('.fk-map .leaflet-tile-loaded').length > 3`, 15000);
    const gepunktet = await main.ev(`[...document.querySelectorAll('.fk-map path[stroke="#D97706"]')].map((p) => (p.getAttribute('d') ?? '').split(/[LM]/).length - 1)`);
    check(`${name}: Lücke gelb gepunktet entlang der Vorlage (mehr als 2 Punkte = um die Ecke)`, gepunktet.length === 1 && gepunktet[0] >= 3, JSON.stringify(gepunktet));
    const leg = await text('.route-legend');
    check(`${name}: Legende „entlang der Vorlage: wahrscheinlicher Weg, ergänzt, nicht gemessen“`, (leg ?? '').includes('(entlang der Vorlage: wahrscheinlicher Weg, ergänzt, nicht gemessen)'), leg);
    const zeile = await main.ev(`[...document.querySelectorAll('.gps-warn')].map((e) => e.textContent).join(' | ')`);
    check(`${name}: Zeile „nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund)“`, /Unterbrechungen der Aufzeichnung: 07:\d\d–07:\d\d Uhr nicht aufgezeichnet \(Handy gesperrt oder WinterDex nicht im Vordergrund\)/.test(zeile), zeile);
    check(`${name}: kein seitliches Scrollen`, await main.ev('document.documentElement.scrollWidth <= window.innerWidth + 1'));
    await bild(`6-detail-${name}.png`, true);
  }
  // PDF: Bericht-Fenster abfangen
  await main.ev(`(() => { window.__html = ''; window.open = () => ({ document: { open() {}, write(h) { window.__html += h; }, close() {}, readyState: 'complete' }, print() {}, addEventListener() {}, close() {}, closed: false }); return true; })()`);
  await knopf('Nachweis als PDF');
  const fertig = await warteAuf(`/Strecken-Nachweis Winterdienst[\\s\\S]*Erstellt am/.test(window.__html)`, 25000);
  const html = fertig ? await main.ev('window.__html') : '';
  check('PDF entsteht', fertig);
  check('PDF: Kartenbild (OSM)', html.includes('data:image/jpeg') || html.includes('data:image/png'));
  check('PDF: Legende mit ergänztem Weg', html.includes('Unterbrechung, nicht aufgezeichnet (entlang der Vorlage: wahrscheinlicher Weg, ergänzt, nicht gemessen)'));
  check('PDF: Zeile + Zeitleiste mit Grund', html.includes('nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund)') && html.includes('Nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund), nicht gewertet'));
  check('PDF: Abdeckung bleibt die gemessene (80 %)', /80(,0)? ?%/.test(html));
  if (html) {
    const d = html.slice(html.lastIndexOf('<!doctype html>'));
    writeFileSync(path.join(aus, '7-bericht.html'), d);
    const t = await main.send('Target.createTarget', { url: 'about:blank' });
    const pop = await verbinde((await ziele()).find((x) => x.id === t.result.targetId).webSocketDebuggerUrl);
    await pop.send('Page.enable');
    const fr = await pop.send('Page.getFrameTree');
    await pop.send('Page.setDocumentContent', { frameId: fr.result.frameTree.frame.id, html: d });
    await sleep(900);
    const pdf = await pop.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
    writeFileSync(path.join(aus, '7-bericht.pdf'), Buffer.from(pdf.result.data, 'base64'));
    await pop.send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 1, mobile: false });
    const shot = await pop.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    writeFileSync(path.join(aus, '7-bericht-ansicht.png'), Buffer.from(shot.result.data, 'base64'));
    await pop.send('Page.close').catch(() => {});
    pop.ws.close();
  }
  check('keine Seitenfehler (Detail/PDF)', fehler().filter((f) => !/Kartenbild|Kartenausschnitt/.test(f)).length === 0, fehler().join(' | '));
} catch (e) {
  fail++;
  console.log('FEHLER  Abbruch:', e?.stack ?? e);
} finally {
  edge.kill();
}
console.log(`\n${fail ? 'FEHLER' : 'alle grün'}: ${ok} ok, ${fail} Fehler — Bilder: ${aus}`);
process.exit(fail ? 1 : 0);
