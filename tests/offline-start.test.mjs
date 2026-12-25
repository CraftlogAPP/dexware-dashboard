// Offline-Start des Außendienstes: Der Service Worker (pwa/sw.js) muss die gespeicherte Startseite im Funkloch wirklich
// ausliefern können, auch wenn der Server „/index.html“ auf „/“ umleitet. Der Browser verweigert beim Öffnen einer Seite
// jede gespeicherte Antwort, die über eine Umleitung kam (response.redirected). Nachgebaut sind hier Server, Speicher und
// genau diese Regel; der Service Worker selbst ist der echte Quelltext.
//   node tests/offline-start.test.mjs          node tests/offline-start.test.mjs --alt   (Gegenprobe mit „/index.html“, muss rot sein)
import vm from 'node:vm';
import { check, ende, quelle } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
const URSPRUNG = 'https://dashboard.test';
const START = ALT ? '/index.html' : '/';

const vorlage = (fassung, start) =>
  quelle('pwa/sw.js')
    .replace("'__DEX_VERSION__'", JSON.stringify(fassung))
    .replace('self.__DEX_PRECACHE__', JSON.stringify([start, `/assets/app-${fassung}.js`]))
    .replace(/const SHELL_HTML = '[^']*'/, `const SHELL_HTML = '${start}'`);

const antwort = (status, text, redirected = false) => ({ status, ok: status >= 200 && status < 300, text, redirected, clone() { return this; } });

/** Server: leitet „/index.html“ um (umleitung = true) oder liefert die Seite direkt aus. */
function server(fassung, umleitung) {
  return (pfad) => {
    if (pfad === '/index.html') return antwort(200, `Hülle ${fassung}`, umleitung);
    if (pfad === '/' || pfad.startsWith('/app/winterdex')) return antwort(200, `Hülle ${fassung}`);
    if (pfad === `/assets/app-${fassung}.js`) return antwort(200, `Programm ${fassung}`);
    return antwort(404, 'fehlt');
  };
}

/** Ein Handy: Speicher (überlebt eine neue Fassung), Netz an/aus und der gerade aktive Service Worker. */
function handy() {
  const speicher = new Map();
  const pfad = (r) => new URL(typeof r === 'string' ? r : r.url, URSPRUNG).pathname;
  const h = { netz: null, aktiv: null };
  const holen = async (r) => {
    if (!h.netz) throw new TypeError('Failed to fetch');
    return h.netz(pfad(r));
  };
  const oeffne = (name) => {
    if (!speicher.has(name)) speicher.set(name, new Map());
    const m = speicher.get(name);
    return {
      addAll: async (liste) => {
        const teile = await Promise.all(liste.map(async (r) => [pfad(r), await holen(r)]));
        if (teile.some(([, a]) => !a.ok)) throw new TypeError('addAll');
        for (const [p, a] of teile) m.set(p, a);
      },
      put: async (r, a) => void m.set(pfad(r), a),
    };
  };
  const caches = {
    open: async (n) => oeffne(n),
    keys: async () => [...speicher.keys()],
    delete: async (n) => speicher.delete(n),
    match: async (r, o = {}) => {
      for (const [n, m] of speicher) if ((!o.cacheName || o.cacheName === n) && m.has(pfad(r))) return m.get(pfad(r));
      return undefined;
    },
  };
  class Request {
    constructor(url, o = {}) { this.url = new URL(url, URSPRUNG).href; Object.assign(this, { method: 'GET', mode: 'cors' }, o); }
  }
  h.speicher = speicher;
  h.lade = async (code) => {
    const hoerer = {};
    const self = { location: { origin: URSPRUNG }, addEventListener: (t, f) => { hoerer[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } };
    vm.runInNewContext(code, { self, caches, fetch: holen, Request, URL, Promise, setTimeout, clearTimeout });
    let warten;
    try {
      hoerer.install({ waitUntil: (p) => { warten = p; } });
      await warten;
    } catch {
      return false; // Einrichten misslungen: die bisherige Fassung bleibt aktiv
    }
    hoerer.activate({ waitUntil: (p) => { warten = p; } });
    await warten;
    h.aktiv = hoerer;
    return true;
  };
  h.hole = async (adresse, mode) => {
    let p = null;
    h.aktiv.fetch({ request: new Request(adresse, { mode }), respondWith: (x) => { p = x; } });
    let a;
    try { a = p ? await p : await holen(adresse); } catch { return 'Fehlerseite'; }
    if (mode === 'navigate' && a?.redirected && p) return 'Fehlerseite'; // Regel des Browsers
    return a?.text ?? 'Fehlerseite';
  };
  return h;
}
const SEITE = '/app/winterdex/aussendienst';

console.log('[1] Quelltext: Liste und Startseite passen zusammen');
check('pwa/sw.js liefert „/“ aus', /const SHELL_HTML = '\/';/.test(quelle('pwa/sw.js')));
check('vite.config.ts legt „/“ in die Liste, nicht „/index.html“', /const precache = \['\/', /.test(quelle('vite.config.ts')));

for (const umleitung of [false, true]) {
  console.log(`\n[2] ${umleitung ? 'Server mit Umleitung /index.html → /' : 'Server ohne Umleitung'}`);
  const h = handy();
  h.netz = server('neu', umleitung);
  check('Einrichten gelingt', await h.lade(vorlage('neu', START)));
  check('mit Netz: Seite vom Server', (await h.hole(SEITE, 'navigate')) === 'Hülle neu');
  h.netz = null;
  check('Funkloch: die gespeicherte Hülle öffnet', (await h.hole(SEITE, 'navigate')) === 'Hülle neu');
  check('Funkloch: das Programm dazu ist da', (await h.hole('/assets/app-neu.js', 'cors')) === 'Programm neu');
}

console.log('\n[3] Handy mit der Fassung von früher (gespeichert ohne Umleitung), kommt erst nach dem Serverwechsel wieder');
{
  const h = handy();
  h.netz = server('alt', false);
  await h.lade(vorlage('alt', '/index.html'));
  h.netz = null;
  check('noch ohne Netz: alte Hülle öffnet', (await h.hole(SEITE, 'navigate')) === 'Hülle alt');
  h.netz = server('neu', true);
  check('zum ersten Mal wieder Netz: Seite vom neuen Server', (await h.hole(SEITE, 'navigate')) === 'Hülle neu');
  check('neue Fassung richtet sich ein', await h.lade(vorlage('neu', START)));
  check('alter Speicher ist weg, neuer da', [...h.speicher.keys()].join() === 'dex-shell-neu', [...h.speicher.keys()]);
  h.netz = null;
  check('danach im Funkloch: neue Hülle öffnet', (await h.hole(SEITE, 'navigate')) === 'Hülle neu');
}

console.log('\n[4] Einrichten bricht ab (Netz weg): die bisherige Fassung bleibt und öffnet');
{
  const h = handy();
  h.netz = server('alt', false);
  await h.lade(vorlage('alt', '/index.html'));
  h.netz = null;
  check('neue Fassung lässt sich ohne Netz nicht einrichten', !(await h.lade(vorlage('neu', START))));
  check('alte Hülle öffnet weiter', (await h.hole(SEITE, 'navigate')) === 'Hülle alt');
}
ende();
