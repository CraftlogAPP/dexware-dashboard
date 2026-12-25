// Fotos in gedruckten Berichten (25.12.2026): Kein Foto fehlt, ohne dass es im Dokument steht.
//   [1] Links: Liegt ein Foto nicht im Speicher, bekommt es denselben Platzhalter wie bei einer Störung
//   [2] Druck: wartet auf die Fotos; was nicht lädt, kommt heraus, und darunter steht „4 Fotos …, davon 3 in diesem Dokument“
//   [3] Mietzeuge: Satz an der Stelle des Fotos, Zeit und Prüfsumme bleiben stehen (wie im PDF der App)
//   [4] AngebotDex: Mehr Fotos als die Höchstzahl je Akte werden genannt, „Nur intern“ zählt nicht mit
//   [5] Jede Fotostelle in den Berichten wird vom Druck erkannt
//   [6] WinterDex: Fehlte schon beim Erstellen ein Foto und lädt ein zweites nicht, steht ein Satz mit der ganzen Zahl da, nicht zwei verschiedene
//   [7] Mietzeuge am Bildschirm: Ein Foto ohne Link steht nicht ewig als „wird geladen“ da
//   Aufruf:  node tests/foto-fehlt-pdf.test.mjs
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

// ---------------------------------------------------------------- kleiner Nachbau von Dokument und Uhr
const einfach = (el, s) => {
  const m = /^([a-z]*)(?:\.([\w-]+))?(?:\[data-([\w-]+)\])?$/.exec(s);
  if (!m) throw new Error(`Auswahl nicht nachgebaut: ${s}`);
  return (!m[1] || el.tag === m[1]) && (!m[2] || el.className.split(' ').includes(m[2])) && (!m[3] || m[3].replace(/-(\w)/g, (_, z) => z.toUpperCase()) in el.dataset);
};
const passt = (el, auswahl) =>
  auswahl.split(',').some((teil) => {
    const s = teil.trim().split(/\s+/);
    if (!einfach(el, s.pop())) return false;
    for (let p = el.parent; s.length && p; p = p.parent) if (einfach(p, s[s.length - 1])) s.pop();
    return !s.length;
  });
class El {
  constructor(tag, text = '') {
    Object.assign(this, { tag, text, kinder: [], parent: null, className: '', dataset: {}, style: {}, src: '' });
  }
  get textContent() { return this.text + this.kinder.map((k) => k.textContent).join(''); }
  set textContent(t) { this.text = t; this.kinder = []; }
  get complete() { return laden(this.src).nach <= jetzt; }
  get naturalWidth() { return this.complete && laden(this.src).gut ? 800 : 0; }
  alle() { return this.kinder.flatMap((k) => [k, ...k.alle()]); }
  querySelectorAll(a) { return this.alle().filter((x) => x.tag !== '#' && passt(x, a)); }
  querySelector(a) { return this.querySelectorAll(a)[0] ?? null; }
  matches(a) { return passt(this, a); }
  closest(a) { return passt(this, a) ? this : this.parent?.closest(a) ?? null; }
  append(k) { k.remove(); k.parent = this; this.kinder.push(k); }
  prepend(k) { k.parent = this; this.kinder.unshift(k); }
  remove() { this.parent?.kinder.splice(this.parent.kinder.indexOf(this), 1); this.parent = null; }
  replaceWith(k) { k.parent = this.parent; this.parent.kinder.splice(this.parent.kinder.indexOf(this), 1, k); }
}
const baum = (html) => {
  const wurzel = new El('body');
  let hier = wurzel;
  for (const [teil, zu, tag, attr] of html.replace(/<(style|title)[\s\S]*?<\/\1>/g, '').matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*)>|[^<]+/gi)) {
    if (!tag) hier.append(new El('#', teil));
    else if (zu) { while (hier.tag !== tag && hier.parent) hier = hier.parent; hier = hier.parent ?? hier; }
    else {
      const el = new El(tag);
      for (const [, k, v] of attr.matchAll(/([\w-]+)="([^"]*)"/g)) {
        if (k === 'class') el.className = v;
        else if (k.startsWith('data-')) el.dataset[k.slice(5).replace(/-(\w)/g, (_, z) => z.toUpperCase())] = v;
        else if (k === 'src') el.src = v.replace(/&amp;/g, '&');
      }
      hier.append(el);
      if (!/^(img|br|meta|hr|path)$/.test(tag) && !attr.endsWith('/')) hier = el;
    }
  }
  return wurzel;
};
/** Wie sich ein Foto lädt, steht im Namen: „…kaputt…“ scheitert, „…ms900…“ braucht 900 ms, „…haengt…“ kommt nie. */
const laden = (src) => ({ gut: !/kaputt/.test(src), nach: /haengt/.test(src) ? Infinity : Number(/ms(\d+)/.exec(src)?.[1] ?? 0) });
let jetzt = 0;
let wecker = [];
const link = (name) => `https://abc.supabase.co/storage/v1/object/sign/photos/${name}.jpg?token=x`;

const F = await lade('src/lib/photos.ts');
const P = await lade('src/lib/print.ts');

/** Druckt wie im Browser, mit eigener Uhr. Zurück: das Dokument im Augenblick des Druckens und die Zeit bis dahin. */
async function drucke(html) {
  const echt = { setTimeout: globalThis.setTimeout, now: Date.now, window: globalThis.window };
  jetzt = 0;
  wecker = [];
  let gedruckt = null;
  let zwischendurch = '';
  const doc = {
    readyState: 'interactive', body: null,
    open() {}, close() {}, write(t) { this.body = baum(t); },
    createElement: (t) => new El(t),
    querySelectorAll: (a) => doc.body.querySelectorAll(a),
  };
  const win = {
    document: doc, closed: false,
    addEventListener(name, f) {
      const zeiten = doc.body.querySelectorAll('img').map((b) => laden(b.src).nach);
      const am = Math.max(0, ...zeiten);
      if (name === 'load' && am < Infinity) wecker.push({ am, f });
    },
    setTimeout: (f, ms = 0) => { wecker.push({ am: jetzt + ms, f }); return wecker.length; },
    print() { gedruckt ??= { nach: jetzt, doc: doc.body, text: doc.body.textContent, bilder: doc.body.querySelectorAll('img').length }; },
  };
  doc.defaultView = win;
  El.prototype.ownerDocument = doc;
  El.prototype.toJSON = () => '(Dokument)';
  globalThis.window = { open: () => win };
  // Das Dashboard liegt hinter dem Druckfenster: Der Browser lässt seine Uhr nur jede Sekunde laufen, nach fünf Minuten nur jede Minute
  globalThis.setTimeout = (f, ms = 0) => { const takt = jetzt >= 300000 ? 60000 : 1000; wecker.push({ am: Math.ceil((jetzt + ms) / takt) * takt, f }); return wecker.length; };
  Date.now = () => jetzt;
  try {
    P.openReportWindow(html);
    await new Promise((r) => setImmediate(r));
    for (let n = 0; wecker.length && !gedruckt && n < 5000; n++) {
      wecker.sort((a, b) => a.am - b.am);
      const w = wecker.shift();
      jetzt = Math.max(jetzt, w.am);
      w.f();
      await new Promise((r) => setImmediate(r));
      if (!gedruckt && jetzt >= 1500) zwischendurch = zwischendurch || doc.body.textContent;
    }
  } finally {
    Object.assign(globalThis, { setTimeout: echt.setTimeout, window: echt.window });
    Date.now = echt.now;
  }
  return { ...gedruckt, zwischendurch };
}
const img = (n) => `<img src="${link(n)}" alt="">`;
const seite = (inhalt) => `<html><head><style>.x{}</style></head><body>${inhalt}</body></html>`;

console.log('[1] Links');
{
  const sb = { storage: { from: () => ({ createSignedUrls: async (p) => ({ data: p.map((path) => (path.startsWith('weg') ? { path: null, signedUrl: '', error: 'Object not found' } : { path, signedUrl: link(path) })), error: null }) }) } };
  const r = await F.signPhotos(sb, { photo_urls: ['storage:a', 'storage:weg', 'storage:b', ''], photo_url: 'storage:weg' });
  check('fehlt im Speicher: Platzhalter an seiner Stelle, die anderen bleiben', r.photo_urls.length === 3 && r.photo_urls[0] === link('a') && r.photo_urls[1] === F.fotoFehltBild() && r.photo_urls[2] === link('b'), r.photo_urls);
  check('auch bei einem einzelnen Foto', r.photo_url === F.fotoFehltBild());
  check('ObjektDex: Platzhalter statt Lücke', /signed\.get\(u\.slice\(STORAGE\.length\)\) \?\? fotoFehltBild\(\)/.test(quelle('src/objektdex/data.ts')));
}

console.log('[2] Druck');
{
  const alles = await drucke(seite(`<div class="photos">${img('a')}${img('b')}</div>`));
  check('alle Fotos da: unverändert, gleich gedruckt', alles.bilder === 2 && alles.text === '' && alles.nach <= 300, alles);
  const eins = await drucke(seite(`<div class="photos">${img('a')}${img('kaputt')}${img('c')}${img('d')}</div>`));
  check('eines lädt nicht: Satz mit beiden Zahlen, kein leeres Bild', eins.bilder === 3 && eins.text === '4 Fotos gehören zu diesem Eintrag, davon 3 in diesem Dokument.', eins);
  const platz = await drucke(seite(`<div class="photo-block">${img('a')}<figure><img src="${F.fotoFehltBild()}"/><figcaption>Typenschild</figcaption></figure></div>`));
  check('Platzhalter vom Laden zählt als fehlend, seine Beschriftung geht mit', platz.bilder === 1 && platz.text === '2 Fotos gehören zu diesem Eintrag, davon 1 in diesem Dokument.', platz.text);
  check('keines da', (await drucke(seite(`<div class="pg">${img('kaputt1')}${img('kaputt2')}</div>`))).text === '2 Fotos gehören zu diesem Eintrag, sie sind aber nicht in diesem Dokument.');
  check('nur eines, und das fehlt', (await drucke(seite(`<table><tr><td>Mangel<div><img class="dimg" src="${link('kaputt')}"></div></td></tr></table>`))).text === 'Mangel1 Foto gehört zu diesem Eintrag, es ist aber nicht in diesem Dokument.');
  const zwei = await drucke(seite(`<div class="photos">${img('kaputt')}${img('b')}</div><div class="photos">${img('c')}</div>`));
  check('jede Gruppe zählt für sich', zwei.text === '2 Fotos gehören zu diesem Eintrag, davon 1 in diesem Dokument.', zwei.text);
  const fahrt = await drucke(seite(`<div class="photos" data-bezug="fahrt">${img('a')}${img('kaputt')}</div><div class="photos" data-bezug="fahrt">${img('kaputt')}</div>`));
  check('Fahrt: „zu dieser Fahrt“', fahrt.text === '2 Fotos gehören zu dieser Fahrt, davon 1 in diesem Dokument.1 Foto gehört zu dieser Fahrt, es ist aber nicht in diesem Dokument.' && /class="photos" data-bezug="fahrt"/.test(quelle('src/winterdex/routeReport.ts')), fahrt.text);
  const logo = await drucke(seite(`<img class="logo" src="${link('kaputt-logo')}"><figure class="karte">${img('kaputt-karte')}</figure><div class="sig">${img('kaputt-u')}</div>`));
  check('Logo, Karte und Unterschrift sind keine Fotos', logo.bilder === 3 && logo.text === '');
  const langsam = await drucke(seite(`<div class="photos">${img('ms9000')}${img('ms50000')}${img('ms100000')}</div>`));
  check('langsames Netz: wartet, solange Fotos dazukommen (früher Druck nach 1,5 Sekunden)', langsam.bilder === 3 && langsam.text === '' && langsam.nach >= 100000, langsam);
  check('solange steht da, dass Fotos geladen werden, und wie viele schon da sind; im Druck nicht mehr', /Fotos werden geladen … 0\/3/.test(langsam.zwischendurch) && !/geladen/.test(langsam.text), langsam.zwischendurch);
  const viele = await drucke(seite(`<div class="photos">${[50, 100, 150, 200, 250, 300, 350, 400, 430].map((s) => img(`ms${s}000`)).join('')}</div>`));
  check('sieben Minuten laden: Druck gleich nach dem letzten Foto, auch wenn das Dashboard dahinter gebremst wird', viele.bilder === 9 && viele.nach >= 430000 && viele.nach < 431000, viele.nach);
  const haengt = await drucke(seite(`<div class="photos">${img('a')}${img('haengt')}</div>`));
  check('nichts kommt mehr: nach einer Minute Druck mit Hinweis', haengt.nach > 60000 && haengt.nach < 65000 && haengt.text === '2 Fotos gehören zu diesem Eintrag, davon 1 in diesem Dokument.', haengt);
}

console.log('[3] Mietzeuge');
{
  const mz = await lade('src/mietzeuge/pdf.ts');
  const f = (p, mehr = {}) => ({ path: p, mime: 'image/jpeg', taken_at: '2026-12-24T10:00:00Z', sha256: 'ab'.repeat(32), ...mehr });
  const urls = { a: link('a'), k: link('kaputt'), m: link('kaputt-m') };
  const da = mz.photosHtml([f('a')], urls);
  check('Foto da: kein Satz', (await drucke(seite(da))).bilder === 1 && !/fehlt/.test((await drucke(seite(da))).text));
  const ohne = await drucke(seite(mz.photosHtml([f('a'), f('x', { from_library: true })], urls)));
  check('kein Link: Satz an seiner Stelle, Herkunft und Prüfsumme bleiben', ohne.bilder === 1 && /Dieses Foto fehlt im PDF\. Es war beim Erstellen nicht verfügbar\.aus der Galerie/.test(ohne.text) && ohne.text.split('#abababababababab').length === 3, ohne.text);
  const marks = { v: 1, aspect: 1, strokes: [[0.1, 0.1, 0.5, 0.5]] };
  const bruch = await drucke(seite(mz.photosHtml([f('k'), f('m', { marks })], urls)));
  check('lädt beim Drucken nicht: derselbe Satz, ohne zweite Zählung darunter', bruch.bilder === 0 && bruch.text.split('Dieses Foto fehlt im PDF.').length === 3 && !/in diesem Dokument/.test(bruch.text), bruch.text);
  check('keine Markierung über einem fehlenden Foto', /<svg/.test(mz.photosHtml([f('m', { marks })], urls)) && !bruch.doc.querySelector('svg'));
  check('Unterlagen (PDF) sind keine Fotos', mz.photosHtml([f('x', { mime: 'application/pdf' })], urls) === '');
}

console.log('[4] AngebotDex');
{
  const bericht = quelle('src/installateurdex/report.ts');
  const daten = quelle('src/installateurdex/data.ts');
  const ts = (await import('typescript')).default;
  const nur = (text, von) => { const a = text.indexOf(von); return text.slice(a, text.indexOf('\n}\n', a) + 3); };
  const js = (t) => ts.transpile(t, { target: ts.ScriptTarget.ES2022 });
  const cap = new Function('REPORT_PHOTO_LIMIT', `${js(nur(daten, 'function capPhotos'))}; return capPhotos;`)(3);
  const job = (id, n, tags) => ({ id, item_id: 'i', type: 'service', started_at: `2026-12-0${id}T08:00:00Z`, photo_urls: Array.from({ length: n }, (_, k) => link(`${id}-${k}`)), photo_tags: tags ?? null });
  const rows = cap([job(1, 2, ['', 'Nur intern']), job(2, 2), job(3, 2)]);
  check('Höchstzahl: die jüngsten bleiben, der Rest wird gezählt, „Nur intern“ nicht', rows.map((r) => r.photo_urls.length).join() === '0,1,2' && rows.map((r) => r.photo_rest).join() === '1,1,0', rows.map((r) => r.photo_rest));
  const anhang = new Function('fmtDateTime', 'esc', 'jobInfo', 'imgSrc', `${js(nur(bericht, 'function photoAppendix'))}; return photoAppendix;`)(String, String, () => ({ label: 'Wartung' }), (u) => u);
  const voll = await drucke(seite(anhang(rows, [], [])));
  check('Gesamtzahl steht über dem Anhang', voll.bilder === 3 && voll.text.startsWith('Anhang: Fotos5 Fotos gehören zu dieser Akte, davon 3 in diesem Dokument.'), voll.text);
  rows[2].photo_urls[0] = link('kaputt');
  const minus = await drucke(seite(anhang(rows, [], [])));
  check('lädt davon eines nicht, stimmt die Zahl trotzdem und steht nur einmal da', minus.text.split('in diesem Dokument').length === 2 && /5 Fotos .*davon 2 /.test(minus.text), minus.text);
  const nichts = await drucke(seite(anhang(rows.map((r) => ({ ...r, photo_urls: r.photo_urls.map(() => link('kaputt')) })), [], [])));
  check('gar keines da', /^Anhang: Fotos5 Fotos gehören zu dieser Akte, sie sind aber nicht in diesem Dokument\./.test(nichts.text), nichts.text);
  const einzeln = await drucke(seite(anhang([{ ...job(1, 0), photo_rest: 1 }], [], [])));
  check('nur ein Foto, und das fehlt: Einzahl', /^Anhang: Fotos1 Foto gehört zu dieser Akte, es ist aber nicht in diesem Dokument\./.test(einzeln.text), einzeln.text);
  check('ohne Kürzung kein Hinweis', !/Dokument/.test((await drucke(seite(anhang([job(1, 2)], [], [])))).text));
}

console.log('[5] Jede Fotostelle');
{
  const dateien = readdirSync(path.join(WURZEL, 'src'), { recursive: true }).map((d) => String(d).replaceAll('\\', '/')).filter((d) => d.endsWith('.ts') && !d.startsWith('dev/'));
  // Keine Fotos: Logo, Unterschrift, Karte (Text neben dem Bild bzw. eigene Bilddaten)
  const KEIN_FOTO = /class="(logo|sig|sig-img)"|alt="(Logo|Unterschrift[^"]*|Karte der Fahrt|Ausschnitt [^"]*)"|\$\{b\.src\}/;
  const stellen = dateien.flatMap((d) => quelle(`src/${d}`).split('\n').filter((z) => /<img [^>]*src=/.test(z)).map((z) => ({ d, z, davor: quelle(`src/${d}`).split(z)[0].slice(-700) })));
  const fotos = stellen.filter(({ z }) => !KEIN_FOTO.test(z));
  check('Fotostellen gefunden', fotos.length >= 23, fotos.length);
  // Die Klassen, die der Druck wirklich kennt (print.ts FOTOS); Mietzeuge baut Rahmen und Liste an zwei Stellen
  const klassen = /const FOTOS = '([^']+)'/.exec(quelle('src/lib/print.ts'))[1].split(',').map((s) => /\.([\w-]+)/.exec(s)[1]);
  const kennt = new RegExp(`class="(${klassen.join('|')})"(?![\\s\\S]*</table>)`);
  const offen = fotos.filter(({ z, davor }) => !kennt.test(davor + z) && !(/data-fehlt=/.test(z) && klassen.includes('photos')));
  check('jede liegt in einer Gruppe, die der Druck kennt', offen.length === 0, offen.map(({ d, z }) => `${d}: ${z.trim().slice(0, 90)}`));
}

console.log('[6] WinterDex: ein Satz statt zwei');
{
  const RR = await lade('src/winterdex/routeReport.ts');
  const REP = await lade('src/winterdex/report.ts');
  const D = await lade('src/winterdex/einsatz/demoFahrt.ts');
  const org = { id: 'o', name: 'Bauhof', land: 'AT', address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z' };
  const zahlen = (t) => [...t.matchAll(/(\d+) Fotos? (?:zu dieser Fahrt gespeichert|gehör(?:t|en) zu diese[rm] (?:Fahrt|Eintrag))[^.]*?davon (\d+)/g)].map((m) => `${m[1]}/${m[2]}`).join();
  const fahrt = (photo_urls, photo_total) => drucke(RR.buildRunHtml(org, { ...D.demoRun('demo-frei'), photo_urls, photo_total }, 'Europe/Vienna', {}));
  const nurEiner = await fahrt([link('a'), link('b')], 3);
  check('Fahrt: eines fehlte schon beim Erstellen, die anderen laden: der Satz bleibt wie bisher', zahlen(nurEiner.text) === '3/2', zahlen(nurEiner.text));
  const beide = await fahrt([link('a'), link('kaputt')], 3);
  check('Fahrt: ein zweites lädt nicht: ein Satz mit der ganzen Zahl', zahlen(beide.text) === '3/1', zahlen(beide.text));
  const platz = await fahrt([link('a'), F.fotoFehltBild()], 2);
  check('Fahrt: Platzhalter vom Laden: nur eine Zahl im Dokument', new Set(zahlen(platz.text).split(',')).size === 1 && zahlen(platz.text).startsWith('2/1'), zahlen(platz.text));
  const ganz = await fahrt([link('a'), link('b')], 2);
  check('Fahrt: alle da: kein Satz', zahlen(ganz.text) === '' && ganz.text.length > 200, zahlen(ganz.text));

  const op = (id, photo_urls, photo_total) => ({ id, org_id: 'o', property_id: 'p1', started_at: '2026-11-26T04:50:00Z', ended_at: '2026-11-26T05:20:00Z', lat: 47.07, lng: 15.44, gps_accuracy_m: 10, gps_at: '2026-11-26T04:50:00Z', gps_dist_m: 5, action: 'cleared', grit_material: null, grit_amount: null, weather: null, notes: null, performed_by: null, performer_name: 'A', ausfuehrung: 'hand', zustand: null, canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-11-26T05:21:00Z', received_at: '2026-11-26T05:21:00Z', entry_hash: 'a'.repeat(64), photo_urls, photo_total, nachgetragen: false });
  const prop = { id: 'p1', org_id: 'o', name: 'Rathaus', address: 'Hauptplatz 1', lat: 47.07, lng: 15.44, customer_name: null, customer_contact: null, areas: null, duty_times: {}, notes: null, active: true, created_at: '2026-11-01T00:00:00Z' };
  const buch = await drucke(REP.buildReportHtml(org, prop, [op('e1', [link('a'), link('kaputt')], 3), op('e2', [link('c')], 2)], 'November 2026'));
  const inZelle = buch.doc.querySelectorAll('[data-foto-satz]').map((x) => x.dataset.fotoSatz).join();
  check('Kontrollbuch: beim betroffenen Einsatz steht nur noch die neue Zahl, beim anderen bleibt sein Satz', zahlen(buch.text) === '3/1' && inZelle === 'e2', { zahlen: zahlen(buch.text), inZelle });
}

console.log('[7] Mietzeuge am Bildschirm');
{
  const t = quelle('src/mietzeuge/parts.tsx');
  check('ohne Link kommt der Platzhalter, bei einem Fehler für alle', /\.catch\(\(\): Record<string, string> => \(\{\}\)\)[\s\S]{0,200}u\[p\] \?\? fotoFehltBild\(\)/.test(t));
  check('keine rote Markierung über einem fehlenden Foto', /\{marks && istFoto\(u\) && \(/.test(t));
  check('eine Unterlage ohne Link wird nicht zum Verweis auf den Platzhalter', /\) : istFoto\(u\) \? \(\s*<a href=\{u\}[^>]*mz-file/.test(t));
}
ende();
