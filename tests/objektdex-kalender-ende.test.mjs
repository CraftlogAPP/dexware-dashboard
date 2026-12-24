// ObjektDex Übersicht „Neuer Abfuhrkalender fehlt“ (src/objektdex/kalenderEnde.ts, 24.12.2026)
//   [1] Dieselbe Grenze wie in der App: ab 30 Tage vor der letzten Abfuhr, bleibt danach stehen
//   [2] Es zählen nur laufende Tonnen mit festen Terminen an laufenden Objekten
//   [3] Objekte mit demselben Plan stehen zusammen, verschiedene Pläne nie
//   [4] Reihenfolge und was in einer Zeile steht
//   [5] Kalender-Link (App ab 1.1.12): kein Hinweis, solange der Link die Termine liefert; ohne die Tabelle bleibt alles wie vorher
//   [6] Die Seite: nur für die Verwaltung, alle Objekte des Plans angekreuzt, nach dem Speichern neu gelesen, Texte in allen Sprachen
//   node tests/objektdex-kalender-ende.test.mjs
//   Mit OBJEKTDEX_LINK_REPO=<Ordner der App mit Kalender-Link> zusätzlich: die gemeinsamen Funktionen sind gleich.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, fakeClient, lade, quelle, WURZEL } from './q-helfer.mjs';

globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const E = await lade('src/objektdex/kalenderEnde.ts');
const T = await lade('src/objektdex/turnus.ts');
const K = await lade('src/objektdex/abfuhrkalender.ts');
const { supabaseData } = await lade('src/objektdex/data.ts');
const gleich = (name, ist, soll) => check(name, JSON.stringify(ist) === JSON.stringify(soll), `ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`);

const HEUTE = '2026-12-24';
const plus = (n) => T.addDays(HEUTE, n);
/** n Abfuhren im Abstand von 14 Tagen, die letzte am Tag `letzte`; rausgestellt wird am Tag davor */
const reihe = (letzte, n = 8) => Array.from({ length: n }, (_, i) => T.addDays(letzte, -14 * (n - 1 - i)));
let nr = 0;
const tonne = (property_id, name, abfuhr, o = {}) => ({ id: `s${++nr}`, property_id, name, template_key: 'bins', cadence: 'dates', active: true, weekdays: [], start_on: '2026-01-01', end_on: null, due_dates: abfuhr.map((d) => T.addDays(d, -1)), due_until: abfuhr, ...o });
const objekt = (id, name = id, active = true) => ({ id, name, active });
const zeigt = (s, p) => E.kalenderEnden(s, p, HEUTE);
const objekte = (l) => l.map((e) => e.objekte.map((p) => p.id));

console.log('[1] Grenze');
{
  const p = [objekt('a')];
  gleich('31 Tage vorher: noch nichts', zeigt([tonne('a', 'Restmüll', reihe(plus(31)))], p), []);
  gleich('30 Tage vorher', zeigt([tonne('a', 'Restmüll', reihe(plus(30)))], p), [{ vorbei: [], bald: { tag: plus(30), namen: ['Restmüll'] }, objekte: [{ id: 'a', name: 'a' }] }]);
  gleich('am Tag der letzten Abfuhr', zeigt([tonne('a', 'Restmüll', reihe(HEUTE))], p)[0].bald, { tag: HEUTE, namen: ['Restmüll'] });
  gleich('am Tag danach: vorbei', zeigt([tonne('a', 'Restmüll', reihe(plus(-1)))], p)[0], { vorbei: ['Restmüll'], bald: null, objekte: [{ id: 'a', name: 'a' }] });
  gleich('lange vorbei: bleibt stehen', zeigt([tonne('a', 'Restmüll', reihe(plus(-200)))], p).length, 1);
  check('Grenze kommt aus der gemeinsamen Datei', K.WARNUNG_TAGE === 30 && !/\b30\b(?! Tagen)/.test(quelle('src/objektdex/kalenderEnde.ts').replace(/^\/\/.*$/gm, '')));
}

console.log('[2] Was zählt');
{
  const p = [objekt('a'), objekt('ruht', 'ruht', false)];
  const nah = reihe(plus(7));
  gleich('beendete Leistung', zeigt([tonne('a', 'Restmüll', nah, { active: false })], p), []);
  gleich('ruhendes Objekt', zeigt([tonne('ruht', 'Restmüll', nah)], p), []);
  gleich('gelöschtes Objekt', zeigt([tonne('weg', 'Restmüll', nah)], p), []);
  gleich('Wochentag statt fester Termine', zeigt([tonne('a', 'Restmüll', [], { cadence: 'weekly', weekdays: [1], due_dates: null, due_until: null })], p), []);
  gleich('leerer Plan', zeigt([tonne('a', 'Restmüll', [])], p), []);
  gleich('feste Termine ohne Tonne (Treppenhaus)', zeigt([tonne('a', 'Treppenhausreinigung', nah, { template_key: 'stairs' })], p), []);
  gleich('Tonne nur am Namen erkannt', zeigt([tonne('a', 'Biotonne', nah, { template_key: null })], p).length, 1);
  gleich('Datenbank ohne die neuen Spalten', zeigt([tonne('a', 'Restmüll', [], { cadence: 'on_demand', due_dates: undefined, due_until: undefined })], p), []);
  gleich('ohne eigenen Abfuhrtag zählt der Rausstelltag', zeigt([tonne('a', 'Restmüll', nah, { due_dates: nah, due_until: null })], p)[0].bald?.tag, plus(7));
}

console.log('[3] Derselbe Plan');
{
  const p = ['a', 'b', 'c'].map((x) => objekt(x));
  const x = reihe(plus(7));
  gleich('gleiche Tage: eine Zeile', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x), tonne('c', ' restmüll ', x)], p)), [['a', 'b', 'c']]);
  gleich('anderer Rausstelltag, gleiche Abfuhr: eine Zeile', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x, { due_dates: x })], p)), [['a', 'b']]);
  gleich('später übernommen, vorn fehlen Tage: eine Zeile', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x.slice(3))], p)), [['a', 'b']]);
  gleich('nur die letzte Abfuhr gleich: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', [...x.slice(0, -1).map((d) => T.addDays(d, 2)), x.at(-1)])], p)).length, 2);
  gleich('mittendrin fehlt ein Tag: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x.filter((_, i) => i !== 4))], p)).length, 2);
  gleich('zu wenige Tage für ein Urteil: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x.slice(-2)), tonne('b', 'Restmüll', x.slice(-2))], p)).length, 2);
  gleich('andere Tonne an denselben Tagen: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Papier', x)], p)).length, 2);
  gleich('eine Tonne mehr: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x), tonne('b', 'Papier', reihe(plus(9)))], p)).length, 2);
  gleich('eine Tonne mehr, die noch lange läuft: zwei Zeilen', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('b', 'Restmüll', x), tonne('b', 'Papier', reihe(plus(200)))], p)).length, 2);
  gleich('beide mit einer, die noch lange läuft: eine Zeile', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('a', 'Papier', reihe(plus(200))), tonne('b', 'Restmüll', x), tonne('b', 'Papier', reihe(plus(214)))], p)), [['a', 'b']]);
  gleich('zwei Tonnen, andere Reihenfolge: eine Zeile', objekte(zeigt([tonne('a', 'Restmüll', x), tonne('a', 'Papier', reihe(plus(9))), tonne('b', 'Papier', reihe(plus(9))), tonne('b', 'Restmüll', x)], p)), [['a', 'b']]);
}

console.log('[4] Reihenfolge');
{
  const p = [objekt('a', 'Zeder'), objekt('b', 'Ahorn'), objekt('c', 'Buche'), objekt('d', 'Eiche')];
  const l = zeigt([tonne('a', 'Restmüll', reihe(plus(7))), tonne('b', 'Restmüll', reihe(plus(7))), tonne('c', 'Bio', reihe(plus(-3))), tonne('c', 'Papier', reihe(plus(20))), tonne('d', 'Papier', reihe(plus(7)))], p);
  gleich('Vorbei zuerst, dann der Plan mit mehr Objekten', objekte(l), [['c'], ['b', 'a'], ['d']]);
  gleich('vorbei und bald in einer Zeile', [l[0].vorbei, l[0].bald], [['Bio'], { tag: plus(20), namen: ['Papier'] }]);
  gleich('nur die Tonnen des nächsten Endes', zeigt([tonne('a', 'Restmüll', reihe(plus(7))), tonne('a', 'Papier', reihe(plus(7))), tonne('a', 'Bio', reihe(plus(20)))], p)[0].bald, { tag: plus(7), namen: ['Restmüll', 'Papier'] });
}

console.log('[5] Kalender-Link');
{
  const JETZT = Date.parse('2026-12-24T09:00:00Z');
  const vorTagen = (n) => new Date(JETZT - n * 86_400_000).toISOString();
  const p = [objekt('a'), objekt('b')];
  const s = [tonne('a', 'Restmüll', reihe(plus(7))), tonne('b', 'Restmüll', reihe(plus(7)))];
  const gruppe = (services, o = {}) => ({ name: 'Restmüll', art: 'rest', services, tage: [], ...o });
  const link = (gruppen, o = {}) => ({ id: 'l', url: 'https://entsorger.example/kalender/weg-7.ics', gruppen, geprueftAm: vorTagen(1), gelesenAm: vorTagen(1), ...o });
  const zeigtMit = (links, dienste = s, heute = HEUTE, jetzt = JETZT) => objekte(E.kalenderEnden(dienste, p, heute, E.vomLinkVersorgt(links, dienste, heute, jetzt)));
  const beide = [s[0].id, s[1].id];
  gleich('ohne Link: Hinweis', zeigtMit([]), [['a', 'b']]);
  gleich('Link für beide: kein Hinweis', zeigtMit([link([gruppe(beide)])]), []);
  gleich('Link nur für eines: Hinweis für das andere', zeigtMit([link([gruppe([s[0].id])])]), [['b']]);
  gleich('Tonne steht nicht mehr im Kalender', zeigtMit([link([gruppe(beide, { fehlt: true })])]), [['a', 'b']]);
  gleich('28 Tage nicht gelesen: noch gut', zeigtMit([link([gruppe(beide)], { gelesenAm: vorTagen(28) })]), []);
  gleich('29 Tage nicht gelesen: Hinweis', zeigtMit([link([gruppe(beide)], { gelesenAm: vorTagen(29) })]), [['a', 'b']]);
  gleich('unlesbare Zeit: Hinweis', zeigtMit([link([gruppe(beide)], { gelesenAm: '' })]), [['a', 'b']]);
  const mitJahr = (j) => [link([gruppe(beide)], { url: `https://entsorger.example/${j}/kalender.ics` })];
  gleich('Link mit 2026 liefert nichts für 2027', zeigtMit(mitJahr(2026)), [['a', 'b']]);
  gleich('Link mit 2027', zeigtMit(mitJahr(2027)), []);
  // Link läuft, aber der Entsorger hat das neue Jahr noch nicht online: Es fehlen wirklich Termine
  const letzte = (n) => [tonne('a', 'Restmüll', reihe(plus(n))), tonne('b', 'Restmüll', reihe(plus(n)))];
  gleich('letzte Abfuhr heute: noch kein Hinweis, ab morgen schon', [0, -1].map((n) => { const l = letzte(n); return zeigtMit([link([gruppe(l.map((x) => x.id))])], l); }), [[], [['a', 'b']]]);
  const imJaenner = Date.parse('2027-01-05T09:00:00Z');
  const spaeter = [tonne('a', 'Restmüll', reihe('2027-01-12')), tonne('b', 'Restmüll', reihe('2027-01-12'))];
  const jahrLink = (j) => ({ ...link([gruppe(spaeter.map((x) => x.id))], { url: `https://entsorger.example/${j}/kalender.ics` }), gelesenAm: new Date(imJaenner).toISOString() });
  gleich('… auch nach Neujahr: der alte Link hilft nicht mehr, der neue schon', [2026, 2027].map((j) => zeigtMit([jahrLink(j)], spaeter, '2027-01-05', imJaenner).length), [1, 0]);
  gleich('im Sommer zählt das laufende Jahr', E.vomLinkVersorgt(mitJahr(2026).map((l) => ({ ...l, gelesenAm: '2026-06-01T09:00:00Z' })), s, '2026-06-02', Date.parse('2026-06-02T09:00:00Z')).size, 2);
  // Nach einer Pause läuft die Leistung als Kopie weiter, der Link kennt nur die alte
  const kopie = [{ ...s[0], active: false, replaced_by: 'neu' }, { ...s[0], id: 'neu' }, s[1]];
  gleich('Kopie nach einer Pause gehört auch zum Link', zeigtMit([link([gruppe(beide)])], kopie), []);
  gleich('gelöschte Leistung stört nicht', zeigtMit([link([gruppe(['weg', ...beide])])]), []);
  gleich('versorgte Tonne neben einer zweiten, die zu Ende geht', E.kalenderEnden([s[0], tonne('a', 'Papier', reihe(plus(9)))], [p[0]], HEUTE, new Set([s[0].id])).map((e) => e.bald.namen), [['Papier']]);

  // Lesen aus der Datenbank
  const zeile = { id: 'l1', url: 'https://entsorger.example/x.ics', groups: [{ name: 'Restmüll', services: ['s1'], neu_in_app: 1 }, { name: 'kaputt' }], checked_at: vorTagen(1), read_at: vorTagen(2) };
  gleich('Zeile gelesen, Unbekanntes bleibt', await supabaseData(fakeClient({ waste_link: [zeile] }), 'o').kalenderLinks(), [{ id: 'l1', url: zeile.url, gruppen: [zeile.groups[0], { name: 'kaputt', services: [] }], geprueftAm: vorTagen(1), gelesenAm: vorTagen(2) }]);
  const mitFehler = (error) => {
    const q = { select: () => q, order: () => q, limit: () => Promise.resolve({ data: null, error }) };
    return supabaseData({ from: () => q }, 'o').kalenderLinks();
  };
  gleich('Tabelle fehlt oder ist gesperrt: keine Links', [await mitFehler({ code: 'PGRST205', message: 'x' }), await mitFehler({ code: '42P01', message: 'x' }), await mitFehler({ code: '42501', message: 'x' }), await mitFehler({ message: "Could not find the table 'public.waste_link' in the schema cache" })], [[], [], [], []]);
  gleich('Netz weg oder Absturz: nicht bekannt', [await mitFehler({ message: 'TypeError: Failed to fetch' }), await supabaseData({}, 'o').kalenderLinks()], [null, null]);

  if (process.env.OBJEKTDEX_LINK_REPO) {
    const app = readFileSync(path.join(process.env.OBJEKTDEX_LINK_REPO, 'mobile/src/lib/kalenderLink.ts'), 'utf8').replace(/\r\n/g, '\n').replace(/^export /gm, '');
    // je Funktion einzeln: Die App hat zwischen den gemeinsamen auch eigene
    const teile = quelle('src/objektdex/kalenderLink.ts').split('// ---------- wie in der App ----------\n')[1].replace(/^export /gm, '').replace(/^\/\/ -{10} .*\n/gm, '').split(/(?<! \*\/)\n+(?=\/\*\*|const |interface |function |async function )/).map((x) => x.trim()).filter(Boolean);
    check('gemeinsame Funktionen gefunden', teile.length >= 12 && teile.every((x) => /^(\/\*\*|const|interface|function|async)/.test(x)), teile.map((x) => x.slice(0, 40)));
    gleich('gemeinsame Funktionen wie in der App', teile.filter((x) => !app.includes(x)).map((x) => x.slice(0, 80)), []);
  }
}

console.log('[6] Seite und Texte');
{
  const seite = quelle('src/objektdex/pages/Overview.tsx');
  const einlesen = quelle('src/objektdex/pages/AbfuhrEinlesen.tsx');
  check('nur für Inhaber und Verwalter', seite.includes('let enden = isOwnerOrAdmin(role) ? kalenderEnden('));
  check('alle Objekte des Plans sind angekreuzt', seite.includes('weitereIds={einlesen.slice(1)}') && einlesen.includes('[propertyId, ...weitereIds.filter('));
  check('nach dem Speichern wird neu gelesen, nicht aus dem Zwischenspeicher', /onSaved=\{\(\) => \{\s*stamm\.current = null;[^\n]*\n\s*state\.reload\(\);/.test(seite));
  check('Links nur gefragt, wenn ein Kalender zu Ende geht; nicht ladbar = kein Hinweis', /if \(enden\.length\) \{\s*st\.links \?\?= await data\.kalenderLinks\(\);[^}]*enden = st\.links \? kalenderEnden\([^\n]* : \[\];/.test(seite));
  const de = quelle('src/i18n/de/od-pages.ts');
  const T3 = ['kalenderFehlt', 'letzteAbfuhr', 'keineAbfuhrMehr'].map((k) => `od.pages.Overview.${k}`);
  const platz = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join();
  const soll = T3.map((k) => platz(de.match(new RegExp(`'${k.replaceAll('.', '\\.')}': '([^']*)'`))?.[1] ?? 'fehlt {{x}}'));
  gleich('deutsche Texte', soll, ['', 'namen,tag', 'namen']);
  const sprachen = readdirSync(path.join(WURZEL, 'src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de').map((d) => d.name);
  gleich('in allen Sprachen, mit denselben Platzhaltern', sprachen.filter((s) => {
    const w = JSON.parse(readFileSync(path.join(WURZEL, 'src/i18n', s, 'od-pages.json'), 'utf8'));
    return T3.some((k, i) => !w[k] || platz(w[k]) !== soll[i]);
  }), []);
  check('13 Sprachen außer Deutsch', sprachen.length >= 13, sprachen.join());
}
ende();
