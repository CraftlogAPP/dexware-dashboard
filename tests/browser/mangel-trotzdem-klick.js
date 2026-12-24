// Klick-Test „Mangel angekreuzt, nicht beschrieben“ (24.12.2026) mit den Beispieldaten des Dev-Servers, nie echte Daten.
//   npx vite --port 5291 --strictPort
//   node tests/browser/edge-lauf.mjs "http://localhost:5291/app/leiterdex/pruefungen?beispiel" tests/browser/mangel-trotzdem-klick.js
//   ebenso toredex, feuerdex, gurtdex, hebedex; Orts-Modus (betroffene Einheit wählbar): geruestdex/pruefungen, regaldex/inspektionen,
//   spieldex/kontrollen
// Ablauf im Büro: Prüfung mit roten Punkten → „Zurück“ speichert nichts → Mängel scheitern einmal am Server → zweiter
// Versuch → genau eine Prüfung und je Punkt genau ein offener Mangel mit Bezug zur Prüfung.
const aus = [];
let schlecht = 0;
const pruefe = (name, cond, mehr = '') => {
  if (!cond) schlecht++;
  aus.push(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond ? '' : `  → ${JSON.stringify(mehr).slice(0, 400)}`}`);
};
const warte = async (f, was) => {
  for (let i = 0; i < 100; i++) {
    const w = f();
    if (w) return w;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`nicht erschienen: ${was} — Seite: ${document.body.innerText.slice(0, 600)}`);
};
const setze = (el, wert) => {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, wert);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};
const knopf = (text, wo = document) => [...wo.querySelectorAll('button')].find((b) => b.textContent.trim() === text);
const klick = async (text, wo) => (await warte(() => { const k = knopf(text, wo?.()); return k && !k.disabled && k; }, `Knopf ${text}`)).click();
const app = location.pathname.split('/')[2];
const UNIT = { leiterdex: 'ladder_id', toredex: 'gate_id', feuerdex: 'extinguisher_id', gurtdex: 'item_id', hebedex: 'item_id', geruestdex: 'scaffold_id', regaldex: 'rack_id', spieldex: 'equipment_id' }[app];
const jeOrt = ['geruestdex', 'regaldex', 'spieldex'].includes(app);
const inspTab = 'inspection';
const defTab = ['geruestdex', 'regaldex'].includes(app) ? 'damage' : 'defect';
const PRUEFUNG = { regaldex: 'Inspektion', spieldex: 'Kontrolle' }[app] ?? 'Prüfung';
const MANGEL = app === 'regaldex' ? 'Schaden' : 'Mangel';
const T = () => window.__beispiel.tabellen;
window.confirm = () => true;

await warte(() => window.__beispiel?.tabellen && [...document.querySelectorAll('button')].some((b) => b.textContent.includes(`${PRUEFUNG} erfassen`)), 'Seite');
await new Promise((r) => setTimeout(r, 1200));
const vorher = [T()[inspTab].length, T()[defTab].length];
[...document.querySelectorAll('button')].find((b) => b.textContent.includes(`${PRUEFUNG} erfassen`)).click();
const formular = () => document.querySelector('[role="dialog"], .modal, dialog');
await warte(() => formular()?.querySelector('select'), 'Formular');
const erste = formular().querySelector('select');
setze(erste, [...erste.options].find((o) => o.value).value);
await new Promise((r) => setTimeout(r, 200));
// HebeDex hat im Büro ein Feld „Mangel bei“ für einen Punkt, die anderen Apps eines je Punkt
const n = app === 'hebedex' ? 1 : 2;
const rot = app === 'hebedex' ? [formular().querySelectorAll('select')[2]] : [...formular().querySelectorAll('select')].filter((s) => [...s.options].some((o) => o.value === 'defect')).slice(0, 2);
for (const s of rot) setze(s, app === 'hebedex' ? s.options[1].value : 'defect');
const gewaehlt = rot.map((s) => s.value).join();
pruefe('Formular offen, Punkte auf rot gestellt', rot.length === n && !!gewaehlt, formular().innerText);
await klick(`${PRUEFUNG} speichern`);
const kasten = await warte(() => document.querySelector('[data-testid="buero-maengel"]'), 'Mangel-Fenster');
pruefe('Fenster nennt die Zahl, je Punkt ein Kasten', kasten.innerText.includes(n === 1 ? `1 Punkt steht auf „${MANGEL}“` : `2 Punkte stehen auf „${MANGEL}“`) && kasten.querySelectorAll('fieldset').length === n, kasten.innerText);
window.__bild = kasten.innerText;
await klick('Zurück', () => document.querySelector('[data-testid="buero-maengel"]'));
await warte(() => !document.querySelector('[data-testid="buero-maengel"]'), 'Fenster zu');
await new Promise((r) => setTimeout(r, 300));
pruefe('„Zurück“: nichts gespeichert, Formular mit den Eingaben noch offen', T()[inspTab].length === vorher[0] && T()[defTab].length === vorher[1] && document.body.innerText.includes('Noch nicht gespeichert.') && rot.every((s) => s.isConnected) && rot.map((s) => s.value).join() === gewaehlt, document.body.innerText.slice(0, 300));

// Mängel scheitern beim ersten Mal
const liste = T()[defTab];
const push = liste.push;
let gesperrt = true;
liste.push = function (...a) { if (gesperrt) { gesperrt = false; throw new Error('Netz weg (Test)'); } return push.apply(this, a); };
await klick(`${PRUEFUNG} speichern`);
await warte(() => document.querySelector('[data-testid="buero-maengel"]'), 'Mangel-Fenster 2');
const felder = document.querySelector('[data-testid="buero-maengel"]');
setze(felder.querySelector('textarea'), 'Riss am Fuß');
if (jeOrt) { const e = felder.querySelector('select'); setze(e, [...e.options].find((o) => o.value).value); }
await new Promise((r) => setTimeout(r, 200));
await klick(`${PRUEFUNG} speichern`, () => document.querySelector('[data-testid="buero-maengel"]'));
await warte(() => !document.querySelector('[data-testid="buero-maengel"]'), 'Fenster zu 2');
await new Promise((r) => setTimeout(r, 800));
const teil = !gesperrt && formular() !== null;
pruefe('Mängel scheitern: Formular bleibt offen und sagt, was fehlt', teil && /ist gespeichert, (die Mängel|die Schäden|der Mangel) noch nicht/.test(document.body.innerText) && T()[inspTab].length === vorher[0] + 1 && T()[defTab].length === vorher[1], [gesperrt, T()[inspTab].length - vorher[0], T()[defTab].length - vorher[1], formular()?.innerText.slice(-300)]);
if (teil) await klick(`${PRUEFUNG} speichern`);
await warte(() => !formular(), 'Formular zu');
const neu = T()[defTab].slice(vorher[1]);
const p = T()[inspTab][vorher[0]] ?? {};
pruefe('zweiter Versuch: genau eine Prüfung, je Punkt genau ein offener Mangel', T()[inspTab].length === vorher[0] + 1 && neu.length === n && neu.every((m) => m.status !== 'resolved'), [T()[inspTab].length - vorher[0], neu.length]);
pruefe('Mängel gehören zur Prüfung, Beschreibung und Einheit stimmen', neu.every((m) => m.inspection_id === p.id) && neu.filter((m) => m.description === 'Riss am Fuß').length === 1 && (jeOrt ? neu.filter((m) => m[UNIT]).length === 1 : neu.every((m) => m[UNIT] && m[UNIT] === p[UNIT])), neu);
window.__fertig = `${aus.join('\n')}\n\n${window.__bild}\n\n${aus.length - schlecht} ok, ${schlecht} ${schlecht ? 'fehlgeschlagen' : 'Fehler'}`;
