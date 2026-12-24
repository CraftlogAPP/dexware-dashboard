// Klick-Test „Trotzdem speichern“ in „Vor Ort“ (24.12.2026), nur Beispieldaten (?demo), nie echte Server:
//   npx vite --port 5291 --strictPort
//   node tests/browser/edge-lauf.mjs "http://localhost:5291/app/leiterdex/vor-ort/pruefen/<Einheit>?demo&netz=teil" tests/browser/mangel-trotzdem-vorort-klick.js
// <Einheit> = uuid(101) aus src/pruefen/demo.tsx, in GerüstDex, RegalDex und SpielDex der Ort uuid(1).
// Ablauf: zwei Punkte rot, nichts beschrieben → Rückfrage nennt beide → Sperr-Frage weggetippt = nichts gespeichert → speichern,
// während die Mängel am Netz scheitern → Netz kommt zurück → jeder Mangel genau einmal am Server, Liste nicht grün.
const aus = [];
let schlecht = 0;
const pruefe = (name, cond, mehr = '') => {
  if (!cond) schlecht++;
  aus.push(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond ? '' : `  → ${JSON.stringify(mehr).slice(0, 700)}`}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const warte = async (f, was) => {
  for (let i = 0; i < 150; i++) {
    const w = f();
    if (w) return w;
    await sleep(100);
  }
  throw new Error(`nicht erschienen: ${was} — Seite: ${document.body.innerText.slice(0, 700)}`);
};
const knoepfe = (wo = document) => [...wo.querySelectorAll('button')].filter((b) => !b.disabled);
const fenster = () => document.querySelector('[role="dialog"]');
const klick = async (re, wo) => (await warte(() => knoepfe(wo ? (wo() ?? document.createElement('i')) : document).find((b) => re.test(b.textContent.trim())), String(re))).click();
const log = () => document.querySelector('[data-testid="demo-log"]').textContent.split('\n').filter(Boolean);
const zeilen = (art) => log().filter((l) => l.startsWith(`${art} {`)).map((l) => JSON.parse(l.slice(art.length + 1)));
window.confirm = () => true;
const MIT_FRAGE = /leiterdex|feuerdex|gurtdex|geruestdex|hebedex/.test(location.pathname);

await warte(() => document.querySelectorAll('.pv-seg-btn.defect').length > 2, 'Checkliste');
const rot = [...document.querySelectorAll('.pv-check')].slice(0, 2);
const namen = rot.map((r) => r.querySelector('.pv-check-text').textContent);
for (const r of rot) r.querySelector('.pv-seg-btn.defect').click();
await sleep(300);
// das Antippen öffnet den Mangel-Dialog für den ersten Punkt → ohne Beschreibung schließen
for (let i = 0; i < 3 && fenster(); i++) { knoepfe(fenster()).find((b) => b.textContent.trim() === 'Abbrechen')?.click(); await sleep(300); }
pruefe('Hinweis „2 Punkte stehen auf …“', /2 Punkte stehen auf/.test(document.querySelector('[data-testid="pv-offen"]')?.textContent ?? ''), document.body.innerText.slice(0, 400));
await klick(/^\S+ speichern$/);
await warte(() => document.querySelector('[data-testid="pv-offene-punkte"]'), 'Rückfrage');
const frage = fenster().innerText;
pruefe('Rückfrage nennt beide Punkte und dass sie eingetragen werden', namen.every((n) => frage.includes(n)) && /Speicherst du trotzdem, trägt die App jeden davon als offenen (Mangel|Schaden) ein/.test(frage), frage);
await klick(/^Trotzdem speichern$/, fenster);
await sleep(300);
if (MIT_FRAGE) {
  const f = fenster()?.innerText ?? '';
  pruefe('Frage nach der Sperre', /Noch nicht/.test(f), f);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(400);
  if (fenster()) knoepfe(fenster()).find((b) => /Schließen|✕|×/.test(b.getAttribute('aria-label') ?? b.textContent))?.click();
  await sleep(400);
  pruefe('weggetippt: nichts gespeichert', !fenster() && log().length === 0, [fenster()?.innerText, log()]);
  await klick(/^\S+ speichern$/);
  await klick(/^Trotzdem speichern$/, fenster);
  await sleep(300);
  await klick(/^(?!Noch nicht|Trotzdem).*(gesperrt|sperr|Benutzung|Ja)/i, fenster);
}
for (let i = 0; i < 4; i++) {
  await sleep(500);
  if (fenster()) { const b = knoepfe(fenster()).find((x) => /^Trotzdem speichern$/.test(x.textContent.trim())); b?.click(); }
}
await warte(() => document.querySelector('.ez-done'), 'Bestätigung');
await sleep(600);
const insp = zeilen('Prüfung');
pruefe('Prüfung am Server, Bestätigung sagt: 2 warten noch', insp.length === 1 && zeilen('Mangel').length === 0 && /2 (Mängel|Schäden) warten/.test(document.querySelector('.ez-done').innerText), document.querySelector('.ez-done').innerText);
const netz = document.querySelector('[data-testid="demo-netz"]');
Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(netz, 'an');
netz.dispatchEvent(new Event('change', { bubbles: true }));
await sleep(200);
window.dispatchEvent(new Event('online'));
await warte(() => zeilen('Mangel').length >= 2, 'Mängel nachgesendet');
await sleep(1500);
window.dispatchEvent(new Event('online'));
await sleep(1500);
const m = zeilen('Mangel');
pruefe('jeder Punkt genau ein offener Mangel mit dem Satz der App, auch nach weiterem Senden', m.length === 2 && namen.every((n) => m.some((x) => x.title === n)) && m.every((x) => /^Von der App eingetragen: Der Punkt stand auf/.test(x.description) && x.inspection_id === insp[0].id) && zeilen('Prüfung').length === 1, m);
const sperrSpalte = Object.keys(m[0]).find((k) => k.endsWith('_blocked'));
pruefe(MIT_FRAGE ? 'Sperre wie geantwortet' : 'keine Sperre ohne Frage', m.every((x) => x[sperrSpalte] === MIT_FRAGE), m.map((x) => [sperrSpalte, x[sperrSpalte]]));
await warte(() => [...document.querySelectorAll('.ez-done a')].find((a) => a.textContent.trim() === 'Fertig'), 'Fertig').then((a) => a.click());
await sleep(2000);
window.__fertig = `${aus.join('\n')}\n\nAnzeige danach:\n${document.querySelector('.app-scope').innerText.slice(0, 700)}\n\n${aus.length - schlecht} ok, ${schlecht} ${schlecht ? 'fehlgeschlagen' : 'Fehler'}`;
