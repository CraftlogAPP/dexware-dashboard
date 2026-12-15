// Klick-Test „Nachweis automatisch per Mail“ (WinterDex Auftraggeber-Bericht, 15.12.2026) in der Karte „Kunden-Link“ —
// Edge headless, NUR Beispieldaten der Vorschau (/vorschau?app=winterdex&seite=kunden-link, src/dev/KundenLinkVorschau.tsx),
// nie echte Server/Kundendaten. Browser absichtlich auf UTC: Uhrzeiten müssen trotzdem Wiener Zeit sein.
//   A: PC — Vorschlag aus „Kontakt“, falsche Adresse ohne Rückfrage abgewiesen, Rückfrage abbrechen ändert nichts,
//      einschalten, neue Adresse speichern, ausschalten
//   B: ohne Kunden-Link: Einschalten erzeugt den Link (Karte zeigt ihn); Widerrufen → „Pausiert“; neuer Link → „Aktiv“
//   C: Gratis: Hinweis mit Weg zu „Abo“ statt Schalter; Pro abgelaufen bei eingeschalteter Mail: Hinweis „keine Mails“
//   D: Rücklauf → erneut versuchen; nach 3×: kein Knopf; abbestellt: wieder einschalten verweigert (Satz vom Server)
//   E: Vorschau „So sieht die Mail aus“: echte Mail-HTML im abgeschotteten Rahmen, letzter Einsatztag in Wiener Zeit,
//      Fotos, Nachgetragen, ohne Storno; Escape schließt; ohne Einsätze: Beispiel
//   F: „Antworten gehen an“ ändern (falsche Adresse abgewiesen)
//   G: wird freigeschaltet / Ladefehler mit „Erneut versuchen“
//   H: Handy 360 px + helles Design: kein Querscrollen, alles im Bild
//
//   npx vite --port 5271 --strictPort
//   node tests/browser/auftraggeber-bericht-klick.mjs http://localhost:5271 <ausgabe-ordner>
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const [base = 'http://localhost:5271', aus = path.join(tmpdir(), 'auftraggeber-bericht-klick')] = process.argv.slice(2);
mkdirSync(aus, { recursive: true });
const EDGE = process.env.EDGE_PATH ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port = 9300 + Math.floor(Math.random() * 500);
const prof = mkdtempSync(path.join(tmpdir(), 'edge-ab-'));
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = (x) => JSON.stringify(x);

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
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
/** Rückfragen (window.confirm): Texte + Antwort, die der nächste Dialog bekommt */
const dialoge = [];
let dialogAntwort = true;
async function oeffne(url, breite = 1280, hoehe = 900) {
  await main.send('Emulation.setDeviceMetricsOverride', { width: breite, height: hoehe, deviceScaleFactor: 1, mobile: breite < 600 });
  await main.send('Emulation.setTouchEmulationEnabled', { enabled: breite < 600, maxTouchPoints: breite < 600 ? 5 : 0 });
  seitenFehler.length = 0;
  dialoge.length = 0;
  await main.send('Page.navigate', { url });
  for (let i = 0; i < 100; i++) {
    await sleep(150);
    if ((await main.ev('document.readyState')) === 'complete') break;
  }
  await main.ev('document.fonts.ready.then(() => true)');
}
async function warteAuf(js, ms = 8000) {
  for (let t = 0; t < ms; t += 120) {
    if (await main.ev(js)) return true;
    await sleep(120);
  }
  return false;
}
async function bild(datei) {
  await sleep(300);
  const shot = await main.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  writeFileSync(path.join(aus, datei), Buffer.from(shot.result.data, 'base64'));
  return path.join(aus, datei);
}
const V = (q = '') => `${base}/vorschau?app=winterdex&seite=kunden-link${q}`;
const kein = () => seitenFehler.filter((f) => !/Failed to load resource|net::|ERR_|favicon/i.test(f));

// ---- Helfer in der Seite
const T = `document.querySelector('.wd-bericht')`;
const text = () => main.ev(`(${T}?.textContent ?? '').replace(/\\s+/g, ' ')`);
const zustand = () => main.ev(`${T}?.getAttribute('data-bericht')`);
const plakette = () => main.ev(`${T}?.querySelector('[data-bericht-zustand] .badge')?.textContent ?? null`);
const meldung = () => main.ev(`(() => { const b = ${T}?.querySelector(':scope > .info-box, :scope > .error-box'); return b ? (b.className.includes('error') ? 'F: ' : 'I: ') + b.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
const mailFeld = `${T}.querySelector('input[type=email]')`;
const schalter = `${T}.querySelector('input[type=checkbox]')`;
const setze = (sel, wert) =>
  main.ev(`(() => { const el = ${sel}; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, ${J(wert)}); el.dispatchEvent(new Event('input', { bubbles: true })); return el.value; })()`);
const knopf = (t, wo = 'document') => `[...${wo}.querySelectorAll('button, a')].find((b) => b.textContent.replace(/\\s+/g, ' ').trim() === ${J(t)})`;
const klick = (js) => main.ev(`(() => { const e = ${js}; if (!e) return false; e.click(); return true; })()`, true);
const ruhig = () => warteAuf(`!${T}?.querySelector('button:disabled, input:disabled')`, 4000);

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
  await main.send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
  main.handler.add((d) => {
    if (d.method === 'Runtime.exceptionThrown') seitenFehler.push(d.params.exceptionDetails?.exception?.description ?? d.params.exceptionDetails?.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') seitenFehler.push(d.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    if (d.method === 'Page.javascriptDialogOpening') {
      dialoge.push({ typ: d.params.type, text: d.params.message, antwort: dialogAntwort });
      void main.send('Page.handleJavaScriptDialog', { accept: dialogAntwort });
    }
  });

  // ------------------------------------------------------------------ A
  console.log('\nA: PC 1280 px — einschalten, Adresse ändern, ausschalten');
  await oeffne(V('&zustand=aktiv&bericht=aus'));
  check('Teil „Nachweis automatisch per Mail“ unter dem Kunden-Link', await warteAuf(`${T}?.getAttribute('data-bericht') === 'aus'`), await zustand());
  check('Browser wirklich auf UTC', (await main.ev(`new Date('2026-12-14T17:02:00Z').getHours()`)) === 17);
  check('Reihenfolge: erst Kunden-Link, dann Mail', await main.ev(`(() => { const k = document.querySelector('[data-kunden-link]'); return k.contains(${T}) && !!k.querySelector('code') && (k.querySelector('code').compareDocumentPosition(${T}) & 4) > 0; })()`));
  const t0 = await text();
  check('Überschrift + Erklärung mit Auftraggeber-Name', /^Nachweis automatisch per Mail/.test(t0.trim()) && t0.includes('Hausverwaltung Beispiel GmbH bekommt nach jedem Tag mit Einsatz gegen 18 Uhr den Nachweis per Mail'), t0.slice(0, 200));
  check('Adresse aus „Kontakt“ vorgeschlagen + Hinweis', (await main.ev(`${mailFeld}.value`)) === 'verwaltung@hv-beispiel.example' && t0.includes('Aus „Kontakt“ des Objekts übernommen – bitte prüfen.'));
  check('Schalter aus, keine Plakette ohne gespeicherte Adresse', (await main.ev(`${schalter}.checked`)) === false && (await plakette()) === null);
  await setze(mailFeld, 'verwaltung@hv-beispiel');
  await klick(schalter);
  await sleep(300);
  check('falsche Adresse: Satz statt Rückfrage, Schalter bleibt aus', (await meldung()) === 'F: Bitte die Mailadresse deines Auftraggebers eingeben (z. B. name@firma.at).' && dialoge.length === 0 && (await main.ev(`${schalter}.checked`)) === false, { m: await meldung(), d: dialoge.length });
  await setze(mailFeld, ' Verwaltung@HV-Beispiel.example ');
  dialogAntwort = false;
  await klick(schalter);
  await sleep(400);
  check('Rückfrage wie in der App (Adresse klein, Objektname, frühere Einsätze nicht)',
    dialoge.length === 1 && dialoge[0].typ === 'confirm' && dialoge[0].text.startsWith('Nachweis automatisch schicken?\n\nAb heute bekommt verwaltung@hv-beispiel.example nach jedem Tag mit Einsatz gegen 18 Uhr den Nachweis für „WEG Lindenweg 4“.') && dialoge[0].text.includes('Frühere Einsätze werden nicht geschickt.'),
    dialoge);
  check('… abgebrochen: bleibt aus', (await zustand()) === 'aus' && (await main.ev(`${schalter}.checked`)) === false);
  dialogAntwort = true;
  await klick(schalter);
  check('… bestätigt: eingeschaltet, Plakette „Aktiv“, Satz mit 18 Uhr', (await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`)) && (await plakette()) === 'Aktiv' && (await text()).includes('Aktiv – nach jedem Tag mit Einsatz kommt gegen 18 Uhr eine Mail. An Tagen ohne Einsatz kommt keine.'), await text());
  check('… Meldung „eingeschaltet“, Schalter an, Adresse normalisiert', (await meldung()) === 'I: Nachweis per Mail eingeschaltet.' && (await main.ev(`${schalter}.checked`)) && (await main.ev(`${mailFeld}.value`)) === 'verwaltung@hv-beispiel.example', await meldung());
  check('kein „Neue Adresse speichern“ ohne Änderung', !(await main.ev(`!!${knopf('Neue Adresse speichern', T)}`)));
  console.log('  Bild:', await bild('A-pc-eingeschaltet.png'));
  await setze(mailFeld, 'objekte@hv-neu.example');
  check('Adresse geändert → Knopf „Neue Adresse speichern“', await warteAuf(`!!${knopf('Neue Adresse speichern', T)}`, 2000));
  await main.ev(`${mailFeld}.form.requestSubmit()`, true);
  await ruhig();
  check('Enter speichert die neue Adresse', (await meldung()) === 'I: Neue Adresse gespeichert.' && !(await main.ev(`!!${knopf('Neue Adresse speichern', T)}`)) && (await main.ev(`${mailFeld}.value`)) === 'objekte@hv-neu.example', await meldung());
  await klick(schalter);
  await ruhig();
  check('ausschalten ohne Rückfrage → „Aus“', (await zustand()) === 'aus' && (await plakette()) === 'Aus' && (await meldung()) === 'I: Nachweis per Mail ausgeschaltet.' && dialoge.length === 2, { z: await zustand(), p: await plakette(), d: dialoge.length });
  check('Hinweis Abbestellen unter dem Teil', (await text()).includes('Dein Auftraggeber kann sie mit einem Klick abbestellen – dann kannst du sie nicht wieder einschalten.'));

  // ------------------------------------------------------------------ B
  console.log('\nB: ohne Kunden-Link — Einschalten erzeugt ihn; Widerrufen pausiert');
  await oeffne(V('&zustand=neu&bericht=aus'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'aus'`);
  check('Karte: noch kein Link („Kunden-Link erstellen“)', await main.ev(`!!${knopf('Kunden-Link erstellen')} && !document.querySelector('[data-kunden-link] code')`));
  await klick(schalter);
  check('nach dem Einschalten zeigt die Karte den neuen Link', (await warteAuf(`!!document.querySelector('[data-kunden-link] code')`)) && /dashboard\.dexware\.app\/nachweis#Abq7Rt…/.test(await main.ev(`document.querySelector('[data-kunden-link] code').textContent`)) && (await plakette()) === 'Aktiv');
  await klick(knopf('Widerrufen'));
  check('Widerrufen → Karte ohne Link, Mail „Pausiert“ (nicht mehr „Aktiv“), Plakette „Gestoppt“',
    await warteAuf(`(${T}?.textContent ?? '').includes('Pausiert: Der Kunden-Link wurde widerrufen') && ${T}?.querySelector('[data-bericht-zustand] .badge')?.textContent === 'Gestoppt' && !!${knopf('Kunden-Link erstellen')}`),
    await text());
  await klick(knopf('Kunden-Link erstellen'));
  check('neuer Link → Mail wieder „Aktiv“', await warteAuf(`${T}?.querySelector('[data-bericht-zustand] .badge')?.textContent === 'Aktiv'`), await plakette());

  // ------------------------------------------------------------------ C
  console.log('\nC: Gratis / Pro abgelaufen');
  await oeffne(V('&zustand=gratis&bericht=aus'));
  await warteAuf(`!!${T}?.querySelector('[data-bericht-pro]')`);
  const pro = await main.ev(`(() => { const b = ${T}.querySelector('[data-bericht-pro]'); return { t: b.textContent.replace(/\\s+/g, ' ').trim(), href: b.querySelector('a')?.getAttribute('href') }; })()`);
  check('Gratis: „Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.“ + „Zu Pro“', pro.t === 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro. Zu Pro' && /abo$/.test(pro.href ?? ''), pro);
  check('Gratis: kein Schalter, kein Adressfeld, kein „Antworten gehen an“', await main.ev(`!${T}.querySelector('input') && !${T}.querySelector('[data-bericht-antwort]')`));
  check('Gratis: Vorschau trotzdem ansehbar', await main.ev(`!!${knopf('So sieht die Mail aus', T)}`));
  console.log('  Bild:', await bild('C-gratis.png'));
  await oeffne(V('&zustand=ruht&bericht=aktiv'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('Pro abgelaufen, Mail an: Schalter an + „Ohne WinterDex Pro gehen keine Mails raus …“', (await main.ev(`${schalter}.checked`)) && (await text()).includes('Ohne WinterDex Pro gehen keine Mails raus, bis Pro wieder aktiv ist.'));
  await klick(schalter);
  await ruhig();
  dialoge.length = 0;
  await klick(schalter);
  await sleep(300);
  check('… wieder einschalten ohne Pro: Pro-Hinweis mit Weg zu „Abo“, keine Rückfrage', (await meldung()) === 'I: Den Nachweis automatisch per Mail gibt es mit WinterDex Pro. Zu Pro' && dialoge.length === 0, await meldung());

  // ------------------------------------------------------------------ D
  console.log('\nD: Rücklauf / abbestellt');
  await oeffne(V('&bericht=ruecklauf'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('Rücklauf: „Gestoppt“ + Satz + Knopf', (await plakette()) === 'Gestoppt' && (await text()).includes('Die letzte Mail ist zurückgekommen – die Adresse ist wohl falsch oder das Postfach voll.') && (await main.ev(`!!${knopf('Adresse geprüft – erneut versuchen', T)}`)));
  await klick(knopf('Adresse geprüft – erneut versuchen', T));
  check('… erneut versuchen → „Aktiv“, Meldung', (await warteAuf(`${T}?.querySelector('[data-bericht-zustand] .badge')?.textContent === 'Aktiv'`)) && (await meldung()) === 'I: Adresse wieder freigegeben.', await meldung());
  await oeffne(V('&bericht=ruecklauf3'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('nach 3× Rücklauf: Satz „andere Adresse“, kein Erneut-Knopf', (await text()).includes('mehrmals zurückgekommen') && !(await main.ev(`!!${knopf('Adresse geprüft – erneut versuchen', T)}`)));
  await oeffne(V('&bericht=abgemeldet'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('abbestellt: Plakette „Abbestellt“ + Satz', (await plakette()) === 'Abbestellt' && (await text()).includes('Dein Auftraggeber hat die Nachweis-Mails abbestellt.'));
  await klick(schalter);
  await ruhig();
  await klick(schalter);
  check('… aus und wieder ein: Server verweigert, Satz in Rot',
    (await warteAuf(`(${T}?.querySelector(':scope > .error-box')?.textContent ?? '').includes('Diese Adresse hat die Nachweis-Mails abbestellt.')`)) && (await zustand()) === 'aus', { m: await meldung(), z: await zustand() });

  // ------------------------------------------------------------------ E
  console.log('\nE: Vorschau „So sieht die Mail aus“');
  await oeffne(V('&bericht=aktiv'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('Mail-Zeile in Wiener Zeit (17:02 UTC → 18:02) + gemeinsame Mail', (await text()).includes('Bisher 12 Mails · zuletzt 14.12.2026, 18:02 Uhr') && (await text()).includes('Gemeinsame Mail mit 1 weiteren Objekt an diese Adresse.'));
  await klick(knopf('So sieht die Mail aus', T));
  check('Fenster offen', await warteAuf(`!!document.querySelector('.modal-card .wd-bericht-vorschau')`));
  const v = await main.ev(`(() => { const k = document.querySelector('.modal-card'); const f = k.querySelector('iframe'); return { titel: k.querySelector('h3').textContent, t: k.textContent.replace(/\\s+/g, ' '), sandbox: f.getAttribute('sandbox'), ref: f.getAttribute('referrerpolicy'), doc: f.getAttribute('srcdoc') ?? '' }; })()`);
  check('Titel + Tag in Wiener Zeit', v.titel === 'So sieht die Mail aus' && v.t.includes('Mit den Einsätzen vom Montag, 14.12.2026 – so käme die Mail am Abend dieses Tages.'), v.t.slice(0, 300));
  check('Kopf: Von / An / Antwort an / Betreff', v.t.includes('Von: Muster Hausbetreuung GmbH über WinterDex <support@dexware.app>') && v.t.includes('An: verwaltung@hv-beispiel.example') && v.t.includes('Antwort an: buero@muster-hausbetreuung.example') && v.t.includes('Betreff: Muster Hausbetreuung GmbH: Winterdienst-Nachweis 14.12.2026 – WEG Lindenweg 4'), v.t.slice(0, 500));
  check('Rahmen abgeschottet (sandbox ohne Rechte, kein Referrer)', v.sandbox === '' && v.ref === 'no-referrer', v);
  check('Mail: 05:12–05:38 Uhr (Wiener Zeit), 2 Fotos, Nachgetragen, GPS-Zustände', /05:12–05:38 Uhr/.test(v.doc) && /2 Fotos/.test(v.doc) && /Nachgetragen/.test(v.doc) && /Vor Ort per GPS bestätigt/.test(v.doc) && /Ohne GPS-Stempel/.test(v.doc));
  check('Mail: Storno und Vortag nicht drin, 2 Einsätze', !/21:05/.test(v.doc) && !/13\.12\.2026/.test(v.doc) && /2 Einsätze/.test(v.doc));
  check('Mail: Platzhalter-Links, Abmelden, Datenschutz, keine Skripte', v.doc.includes('https://dashboard.dexware.app/nachweis#…') && v.doc.includes('https://dashboard.dexware.app/abmelden#…') && v.doc.includes('datenschutz.html#auftraggeber-bericht') && !/<script/i.test(v.doc));
  console.log('  Bild:', await bild('E-vorschau.png'));
  await main.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await main.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  check('Escape schließt', await warteAuf(`!document.querySelector('.modal-card')`, 2000));
  await oeffne(V('&bericht=aus&einsaetze=0'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'aus'`);
  await klick(knopf('So sieht die Mail aus', T));
  await warteAuf(`!!document.querySelector('.modal-card .wd-bericht-vorschau')`);
  const b = await main.ev(`(() => { const k = document.querySelector('.modal-card'); return { t: k.textContent.replace(/\\s+/g, ' '), doc: k.querySelector('iframe').getAttribute('srcdoc') }; })()`);
  check('ohne Einsätze: Beispiel-Hinweis + Beispiel-Einsatz 05:12 Uhr', b.t.includes('Beispiel – sobald es an diesem Objekt Einsätze gibt') && /05:12–05:38 Uhr/.test(b.doc) && b.t.includes('An: verwaltung@hv-beispiel.example'));
  await klick(knopf('Schließen', `document.querySelector('.modal-card')`));
  check('„Schließen“ schließt', await warteAuf(`!document.querySelector('.modal-card')`, 2000));

  // ------------------------------------------------------------------ F
  console.log('\nF: Antworten gehen an');
  await oeffne(V('&bericht=aktiv'));
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  check('Zeile mit Inhaber-Adresse', (await text()).includes('Antworten deines Auftraggebers gehen an: buero@muster-hausbetreuung.example'));
  await klick(knopf('Ändern', T));
  const feld = `${T}.querySelector('[data-bericht-antwort] input')`;
  check('Feld offen + Fokus', (await warteAuf(`!!${feld}`, 2000)) && (await main.ev(`document.activeElement === ${feld}`)));
  await setze(feld, 'chef@muster');
  await klick(knopf('Übernehmen', T));
  await sleep(250);
  check('falsche Adresse abgewiesen (Satz), Feld bleibt offen', (await meldung()) === 'F: Bitte eine gültige Mailadresse eingeben (z. B. buero@firma.at).' && (await main.ev(`!!${feld}`)), await meldung());
  await setze(feld, 'Chef@Muster.example');
  await klick(knopf('Übernehmen', T));
  check('übernommen: Zeile zeigt die neue Adresse, Feld zu', (await warteAuf(`!${feld}`, 3000)) && (await text()).includes('Antworten deines Auftraggebers gehen an: chef@muster.example') && (await meldung()) === 'I: Gespeichert.', await text());

  // ------------------------------------------------------------------ G
  console.log('\nG: wird freigeschaltet / Ladefehler');
  await oeffne(V('&bericht=freischaltung'));
  check('wird freigeschaltet: blauer Hinweis, kein Schalter', (await warteAuf(`${T}?.getAttribute('data-bericht') === 'freischaltung'`)) && (await text()).includes('Der Nachweis per Mail wird gerade freigeschaltet – bitte später erneut versuchen.') && (await main.ev(`!!${T}.querySelector('.info-box') && !${T}.querySelector('input')`)));
  await oeffne(V('&bericht=fehler'));
  check('Ladefehler: roter Hinweis + „Erneut versuchen“', (await warteAuf(`${T}?.getAttribute('data-bericht') === 'fehler'`)) && (await text()).includes('Die Einstellung konnte nicht geladen werden.') && (await main.ev(`!!${knopf('Erneut versuchen', T)}`)));

  // ------------------------------------------------------------------ H
  console.log('\nH: Handy 360 px + helles Design');
  for (const [q, name] of [['&bericht=aktiv', 'H-handy-aktiv.png'], ['&bericht=ruecklauf&hell=1', 'H-handy-hell-ruecklauf.png'], ['&zustand=gratis&bericht=aus', 'H-handy-gratis.png']]) {
    await oeffne(V(q), 360, 780);
    await warteAuf(`!!${T}?.getAttribute('data-bericht') && ${T}.getAttribute('data-bericht') !== 'laden'`);
    const quer = await main.ev(`document.documentElement.scrollWidth - window.innerWidth`);
    const raus = await main.ev(`[...${T}.querySelectorAll('button, input, .badge, label')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.left < 0 || r.right > window.innerWidth + 0.5); }).map((e) => e.textContent.trim() || e.tagName)`);
    check(`${q}: kein Querscrollen, nichts ragt hinaus`, quer <= 0 && raus.length === 0, { quer, raus });
    console.log('  Bild:', await bild(name));
  }
  await oeffne(V('&bericht=aktiv'), 360, 780);
  await warteAuf(`${T}?.getAttribute('data-bericht') === 'an'`);
  await klick(knopf('So sieht die Mail aus', T));
  await warteAuf(`!!document.querySelector('.modal-card iframe')`);
  const mf = await main.ev(`(() => { const r = document.querySelector('.modal-card iframe').getBoundingClientRect(); return { l: r.left, r: r.right, w: window.innerWidth }; })()`);
  check('Handy: Vorschau-Rahmen ganz im Bild', mf.l >= 0 && mf.r <= mf.w, mf);
  console.log('  Bild:', await bild('H-handy-vorschau.png'));
  check('keine Seitenfehler', kein().length === 0, kein().join(' | '));
} catch (e) {
  fail++;
  console.log('ABBRUCH', e);
} finally {
  edge.kill();
}
console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler — Bilder in ${aus}`);
process.exit(fail === 0 ? 0 : 1);
