// Weihnachtsgeschenk 2026 im Browser (26.12.2026): Regeln, Zeitraum, Verbindung und Texte. Alles mit nachgestellten Antworten — die Funktion
// „gutschein“ legt beim Fragen einen Code an, darum NIE gegen den echten Server. Der Klick durch die echten Bereiche steht in
// tests/browser/weihnachten-klick.mjs.
//   node tests/weihnachten-browser.test.mjs      (ObjektDex neben dem Dashboard oder OBJEKTDEX_REPO: Abgleich der Sätze mit der App)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const speicher = new Map();
const speicherObjekt = new Proxy(
  { getItem: (k) => speicher.get(k) ?? null, setItem: (k, v) => void speicher.set(k, String(v)), removeItem: (k) => void speicher.delete(k) },
  { ownKeys: () => [...speicher.keys()], getOwnPropertyDescriptor: (_z, k) => (speicher.has(k) ? { enumerable: true, configurable: true, value: speicher.get(k) } : undefined) },
);
Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: speicherObjekt });
globalThis.fetch = async (u) => {
  throw new Error(`Netz ist in diesem Test verboten: ${u}`);
};

const W = await lade('src/lib/weihnachtenWeg.ts');
const R = await lade('src/lib/weihnachten.ts');
const A = await lade('src/lib/weihnachtenApi.ts');
const G = await lade('src/lib/gutschein.ts');
const { getApp } = await lade('src/apps/registry.ts');
const um = (t) => Date.parse(t);

console.log('\n[1] Wo und wie lange');
check('gleiches Ende wie lib/gutschein.ts', W.GESCHENK_ENDE === G.WEIHNACHTEN_ENDE);
check('15 Bereiche, alle mit eigenem Dashboard', W.GESCHENK_BEREICHE.length === 15 && W.GESCHENK_BEREICHE.every((a) => getApp(a)?.status === 'dashboard'), W.GESCHENK_BEREICHE.filter((a) => getApp(a)?.status !== 'dashboard'));
for (const a of ['installateurdex', 'dokudex', 'hausdex', 'baumdex', 'pinndex', 'wechselzeit', 'mietzeuge'])
  check(`${a}: keine Seite, kein Hinweis`, W.geschenkWeg(a, `/app/${a}`, 'de', um('2026-12-27T10:00Z')) === null && W.geschenkWeg(a, `/app/${a}/weihnachten`, 'de', um('2026-12-27T10:00Z')) === 'zurueck');
const weg = (p, t, l = 'de', a = 'spieldex') => W.geschenkWeg(a, p, l, um(t));
check('Übersicht am 27.12.: Hinweis', weg('/app/spieldex', '2026-12-27T10:00Z') === 'hinweis' && weg('/app/spieldex/', '2026-12-27T10:00Z') === 'hinweis');
check('andere Unterseiten: nichts', weg('/app/spieldex/team', '2026-12-27T10:00Z') === null);
check('vor dem Start kein Hinweis', weg('/app/spieldex', '2026-12-22T22:59:59Z') === null);
check('04.01. 23:59 Wien noch Hinweis, 05.01. 0:00 nicht mehr', weg('/app/spieldex', '2027-01-04T22:59:59Z') === 'hinweis' && weg('/app/spieldex', '2027-01-04T23:00:00Z') === null);
check('Seite bis 11.01. (laufende Wochen), ab 12.01. zur Übersicht', weg('/app/spieldex/weihnachten', '2027-01-11T22:59:59Z') === 'seite' && weg('/app/spieldex/weihnachten', '2027-01-11T23:00:00Z') === 'zurueck');
check('andere Sprache: nur WinterDex und ObjektDex', ['winterdex', 'objektdex'].every((a) => weg(`/app/${a}`, '2026-12-27T10:00Z', 'fr', a) === 'hinweis') && ['craftdex', 'tourdex', 'kfzdex'].every((a) => weg(`/app/${a}`, '2026-12-27T10:00Z', 'fr', a) === null && weg(`/app/${a}/weihnachten`, '2026-12-27T10:00Z', 'fr', a) === 'zurueck'));

console.log('\n[2] Antworten des Servers');
const ALLE = ['winterdex', 'objektdex', 'spieldex', 'baumdex', 'pruefdex', 'leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'geruestdex', 'regaldex', 'hebedex', 'schutzdex', 'kfzdex', 'hausdex', 'installateurdex', 'dokudex', 'tourdex', 'craftdex'];
const antwort = (mehr = {}) => ({ aktiv: true, start: '2026-12-22T23:00:00.000Z', ende: '2027-01-04T22:59:59.000Z', tage: 7, apps: ALLE, code: 'WD-7K3M-9P2X', einloesungen: [], ...mehr });
const stand = (mehr) => R.standAuswerten(200, antwort(mehr)).wert;
const eingeloest = (app) => ({ app, eingeloest_am: '2026-12-27T10:00:00.000Z', pro_bis: '2027-01-03T10:00:00.000Z' });
check('guter Stand', R.standAuswerten(200, antwort()).ok && stand().code === 'WD-7K3M-9P2X');
check('kaputter Code wird nicht gezeigt', stand({ code: 'WD-0000-0000' }).code === null);
check('kaputte Antwort → server', R.standAuswerten(200, { aktiv: 'ja' }).fehler === 'server' && R.standAuswerten(200, null).fehler === 'server');
check('kein Netz / 401 / 429 / 500', R.fehlerAus(null, null) === 'offline' && R.fehlerAus(401, null) === 'anmeldung_ungueltig' && R.fehlerAus(429, {}) === 'zu_viele_versuche' && R.fehlerAus(500, { fehler: 'x' }) === 'server');
check('Einlösen: ok und Fehler', R.einloesenAuswerten(200, { ok: true, app: 'spieldex', pro_bis: '2027-01-03T10:00:00Z', weihnachten: true }).ok && R.einloesenAuswerten(409, { fehler: 'schon_eingeloest' }).fehler === 'schon_eingeloest' && R.einloesenAuswerten(200, { ok: true }).fehler === 'server');

console.log('\n[3] Auswahl und Hinweis');
const liste = R.sichtbareApps(stand(), 'spieldex', true);
check('eigene App zuerst, dann die übrigen Bereiche und BaumDex', liste[0] === 'spieldex' && liste.length === 16 && new Set(liste).size === 16 && liste.includes('baumdex'));
check('nicht dabei: HausDex, AngebotDex, DokuDex', !['hausdex', 'installateurdex', 'dokudex'].some((a) => liste.includes(a)));
check('jede andere App hat einen Kurz-Nutzen', liste.every((a) => R.NUTZEN[a]) && Object.keys(R.NUTZEN).every((a) => ALLE.includes(a)));
check('ohne andere Apps: nur die eigene', JSON.stringify(R.sichtbareApps(stand(), 'winterdex', false)) === '["winterdex"]');
check('nur was der Server annimmt', JSON.stringify(R.sichtbareApps(stand({ apps: ['winterdex'] }), 'spieldex', true)) === '["winterdex"]');
check('Hinweis: nichts eingelöst', R.hinweisZeigen(stand(), 'spieldex', true, false));
check('kein Hinweis: etwas eingelöst (auch in einer anderen App)', !R.hinweisZeigen(stand({ einloesungen: [eingeloest('winterdex')] }), 'spieldex', true, false));
check('kein Hinweis: nicht aktiv, kein Code, kein Stand', !R.hinweisZeigen(stand({ aktiv: false }), 'spieldex', true, false) && !R.hinweisZeigen(stand({ code: null }), 'spieldex', true, false) && !R.hinweisZeigen(null, 'spieldex', true, false));
check('nur eigene App und schon Pro: kein Hinweis', !R.hinweisZeigen(stand(), 'winterdex', false, true) && R.hinweisZeigen(stand(), 'winterdex', false, false));
check('Pro, aber andere Apps möglich: Hinweis', R.hinweisZeigen(stand(), 'winterdex', true, true));

console.log('\n[4] Daten in Wien');
check('Tag in Wien, englisch ausgeschrieben', R.wDatum('2027-01-04T22:59:59Z', 'de') === '04.01.2027' && R.wDatum('2027-01-04T22:59:59Z', 'en') === '4 Jan 2027' && R.wDatum(null, 'de') === '');
check('Woche ab heute, über den Jahreswechsel', R.wDatum(R.wocheBis(um('2026-12-27T10:00Z'), 7), 'de') === '03.01.2027');
check('kurz nach Mitternacht in Wien zählt der neue Tag', R.wDatum(R.wocheBis(um('2026-12-26T23:30Z'), 7), 'de') === '03.01.2027');

console.log('\n[5] Verbindung (nachgestellt)');
{
  const app = getApp('spieldex');
  const session = { user: { id: 'konto-1', email: 'probe@example.com' }, access_token: 'alt' };
  const sb = { auth: { getSession: async () => ({ data: { session: { access_token: 'frischer-token' } } }) } };
  const log = [];
  let naechste = { status: 200, body: antwort() };
  const netz = async (url, init) => {
    log.push({ url: String(url), init, body: JSON.parse(init.body) });
    if (naechste === null) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(naechste.body), { status: naechste.status });
  };
  const api = A.geschenkApi(app, session, sb, netz);
  const r = await api.stand(false);
  const h = new Headers(log[0].init.headers);
  check('Aufruf: Adresse, Methode, Inhalt', log[0].url.endsWith('/functions/v1/gutschein') && log[0].init.method === 'POST' && JSON.stringify(log[0].body) === '{"aktion":"weihnachten"}', log[0].url);
  check('Anmeldung der App, frischer Token, App-Kürzel', h.get('authorization') === 'Bearer frischer-token' && h.get('x-dexware-app') === 'spieldex' && !!h.get('apikey'));
  check('Stand kommt an', r.ok && r.wert.apps.length === 19);
  await api.stand(false);
  check('Hinweis fragt innerhalb von zehn Minuten nicht noch einmal', log.length === 1);
  await api.stand(true);
  check('die Seite fragt immer', log.length === 2);
  naechste = { status: 200, body: { ok: true, app: 'winterdex', pro_bis: '2027-01-03T10:00:00Z', weihnachten: true } };
  const e = await api.einloesen('WD-7K3M-9P2X', 'winterdex');
  check('Einlösen mit Code und Ziel-App', e.ok && JSON.stringify(log.at(-1).body) === '{"aktion":"einloesen","code":"WD-7K3M-9P2X","fuer":"winterdex"}');
  check('danach ist der gemerkte Stand weg', speicher.size === 0);
  naechste = null;
  check('kein Netz → offline', (await api.stand(true)).fehler === 'offline');
  const n = log.length;
  const ohne = A.geschenkApi(app, session, { auth: { getSession: async () => ({ data: { session: null } }) } }, netz);
  check('abgemeldet: kein Aufruf', (await ohne.stand(true)).fehler === 'anmeldung_ungueltig' && log.length === n);
}

console.log('\n[6] Texte');
const SPRACHEN = readdirSync(path.join(WURZEL, 'src/i18n')).filter((l) => existsSync(path.join(WURZEL, 'src/i18n', l, 'wg.json')));
const de = Object.fromEntries([...quelle('src/i18n/de/wg.ts').matchAll(/^ {2}'(wg\.Weihnachten\.\w+)': '(.*)',$/gm)].map((m) => [m[1], m[2]]));
const seite = quelle('src/components/Weihnachten.tsx');
check('13 Übersetzungen', SPRACHEN.length === 13, SPRACHEN);
check('jeder Text wird benutzt', Object.keys(de).length === 36 && Object.keys(de).every((k) => seite.includes(`'${k}'`)), Object.keys(de).filter((k) => !seite.includes(`'${k}'`)));
const platz = (t) => (t.match(/\{\{\w+\}\}/g) ?? []).sort().join();
for (const l of SPRACHEN) {
  const j = JSON.parse(quelle(`src/i18n/${l}/wg.json`));
  const schief = Object.keys(de).filter((k) => !j[k]?.trim() || platz(j[k]) !== platz(de[k]));
  check(`${l}: vollständig, gleiche Platzhalter, kein fester App-Name`, !schief.length && Object.keys(j).length === Object.keys(de).length && !Object.values(j).some((t) => /ObjektDex/.test(t)), schief);
}
// Sätze wie in der App (Quelle der Übersetzungen)
const OD = process.env.OBJEKTDEX_REPO ?? path.join(WURZEL, '../ObjektDex');
if (existsSync(path.join(OD, '.git'))) {
  const zeige = (l) => execFileSync('git', ['-C', OD, 'show', `origin/main:mobile/src/i18n/${l}/weihnachten.ts`], { encoding: 'utf8', maxBuffer: 1 << 24 });
  const anders = [];
  for (const [l, t] of [['de', de], ...SPRACHEN.map((l) => [l, JSON.parse(quelle(`src/i18n/${l}/wg.json`))])]) {
    const appText = zeige(l).replaceAll('Az ObjektDex', 'A(z) {{name}}').replaceAll('ObjektDex', '{{name}}');
    for (const [k, v] of Object.entries(t)) if (!k.endsWith('.nurInhaber') && !appText.includes(v)) anders.push(`${l} ${k}`);
  }
  check('alle übernommenen Sätze stehen so in der ObjektDex-App', !anders.length, anders);
} else console.log('  --    Abgleich mit der ObjektDex-App übersprungen (Ordner fehlt)');
check('keine Gedanken an Kosten: „Kein Abo, nichts zu kündigen“', de['wg.Weihnachten.ohneAbo']?.startsWith('Kein Abo, nichts zu kündigen'));

console.log('\n[7] Einbau');
const rahmen = quelle('src/components/AppArea.tsx');
check('Seite und Hinweis an einer Stelle, nur für Angemeldete', rahmen.indexOf('<WeihnachtenSeite />') > rahmen.indexOf(') : session ? (') && rahmen.indexOf('<WeihnachtenHinweis />') > rahmen.indexOf(') : session ? ('));
check('lädt erst bei Bedarf', !/^import .*\.\/Weihnachten'/m.test(rahmen) && /lazy\(\(\) => import\('\.\/Weihnachten'\)/.test(rahmen));
check('Mitarbeiter: Rolle wird VOR dem Abholen geprüft (Seite und Hinweis)', [...seite.matchAll(/rolle === 'andere'/g)].length === 2 && seite.indexOf("betrieb.rolle === 'andere'") < seite.indexOf('api.stand(true)') && seite.indexOf("b.rolle === 'andere'") < seite.indexOf('api.stand(false)'));
// „wg-“ gehört dem Wetter-Guide: .wg-liste li nahm den Karten am 26.12. den Abstand
const eigeneKlassen = [...new Set([...quelle('src/components/weihnachten.css').matchAll(/\.(gk-[a-z-]+)/g)].map((m) => m[1]))];
const fremdesCss = readdirSync(path.join(WURZEL, 'src'), { recursive: true }).filter((f) => f.endsWith('.css') && !f.endsWith('weihnachten.css')).map((f) => quelle(path.join('src', f))).join('\n');
check('eigene Klassennamen, sonst nirgends vergeben', eigeneKlassen.length > 15 && !eigeneKlassen.some((k) => fremdesCss.includes(`.${k}`)), eigeneKlassen.filter((k) => fremdesCss.includes(`.${k}`)));
ende();
