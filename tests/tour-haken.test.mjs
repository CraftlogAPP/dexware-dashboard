// Straßen-Tour (25.12.2026): „Heute ✓“ steht nur da, wenn alle Straßen gefahren sind. Vorher zeigte der Außendienst im Browser nach
// jeder Fahrt den Haken, auch bei 3 von 7 Straßen, und im Büro stand „gefahren ✓“, wenn sich die Straßenliste nicht laden ließ.
//   [1] Regel wie in der App: alle, ein Teil, unbekannt
//   [2] Abfragen gegen einen nachgebauten Server: geladen, gestört, danach wieder da, hängende Leitung
//   [3] Alle Ansichten fragen diese Regel
//   [4] Sätze in allen Sprachen
//   Aufruf:  node tests/tour-haken.test.mjs
import { mock } from 'node:test';
import { readdirSync } from 'node:fs';
import { check, ende, fakeClient, lade, quelle, WURZEL } from './q-helfer.mjs';

const S = await lade('src/winterdex/strassenTour.ts');
const R = await lade('src/winterdex/routes.ts');
const B = await lade('src/winterdex/einsatz/backend.ts');
const APP = await lade('src/winterdex/aussendienst/tour/strassenTour.ts');

const strasse = (nr, status) => ({ art: 'strasse', nr, name: `Straße ${nr}`, status, pct: status === 'gefahren' ? 100 : 0, befahrungen: 1 });
const liste = (g, n) => Array.from({ length: n }, (_, i) => strasse(i + 1, i < g ? 'gefahren' : 'offen'));
const TOUR = { abschnitte: [{ name: 'Hauptstraße', von: 0, bis: 3 }, { name: 'Schulgasse', von: 5, bis: 7 }] };
const STRECKE = { abschnitte: null };

console.log('\n[1] Regel');
{
  const faelle = [
    ['7 von 7 Straßen → alle', TOUR, { abschnitte: liste(7, 7) }, 'alle', 7, 7],
    ['3 von 7 Straßen → ein Teil', TOUR, { abschnitte: liste(3, 7) }, 'teil', 3, 7],
    ['0 von 2 Straßen → ein Teil', TOUR, { abschnitte: liste(0, 2) }, 'teil', 0, 2],
    ['Liste nicht geladen → unbekannt', TOUR, { strassenFehlen: true }, 'unbekannt', 0, 0],
    ['Liste da, Merker noch gesetzt → die Liste zählt', TOUR, { abschnitte: liste(1, 2), strassenFehlen: true }, 'teil', 1, 2],
    ['alte Fahrt sicher ohne Liste → gefahren', TOUR, { abschnitte: null }, 'alle', 0, 0],
    ['Strecke ohne Straßen → gefahren, auch wenn nichts geladen ist', STRECKE, { strassenFehlen: true }, 'alle', 0, 0],
    ['nur Anfahrt in der Liste → wie ohne Liste', TOUR, { abschnitte: [{ art: 'anfahrt', beginn: '', ende: '', m: 5 }], strassenFehlen: true }, 'unbekannt', 0, 0],
  ];
  for (const [name, tour, fahrt, art, g, n] of faelle) {
    const s = S.heuteStand(tour, fahrt);
    check(name, s.art === art && s.g === g && s.n === n, s);
    // Die Kopie der App-Datei bekommt dieselbe Regel mit WinterDex 1.1.12
    if (APP.heuteStand) check(`… wie die App`, JSON.stringify(APP.heuteStand(tour, fahrt)) === JSON.stringify(s), APP.heuteStand(tour, fahrt));
  }
}

console.log('\n[2] Abfragen');
{
  const jetzt = new Date().toISOString();
  const fahrt = (id, route_id, abschnitte, mehr = {}) => ({ id, route_id, route_name: route_id, started_at: jetzt, ended_at: jetzt, canceled: false, abschnitte, ...mehr });
  const NETZ = { message: 'TypeError: Failed to fetch' };
  const proxy = (dann) => { const b = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? dann : () => b) }); return b; };
  let stoerung = null; // null | 'fehler' | 'haengt' | 'spaet'
  let nachreichen = null; // beantwortet die Frage bei 'spaet'
  let fragen = 0;
  const nackt = ({ abschnitte: _a, ...rest }) => rest;
  const server = (route_run) => {
    const mit = fakeClient({ route_run });
    // Die Fahrten kommen wie vom echten Server ohne Straßenliste, die gibt es nur auf eigene Frage
    const ohne = fakeClient({ route_run: route_run.map(nackt) });
    return {
      ...ohne,
      from(t) {
        const b = mit.from(t);
        const select = b.select;
        b.not = () => b;
        b.select = (spalten, o) => {
          if (spalten !== 'id, abschnitte') return ohne.from(t).select(spalten, o);
          fragen += 1;
          if (stoerung === 'fehler') return proxy((res) => res({ data: null, error: NETZ }));
          if (stoerung === 'haengt') return proxy(() => {});
          if (stoerung === 'spaet') return proxy((res) => (nachreichen = () => res({ data: route_run.map(({ id, abschnitte }) => ({ id, abschnitte })), error: null })));
          return select(spalten, o);
        };
        return b;
      },
    };
  };
  const backend = (zeilen) => B.supabaseBackend(server(zeilen), undefined);
  const stand = async (be, id, tour = TOUR) => S.heuteStand(tour, (await be.listTodayRuns()).find((r) => r.id === id));

  const zeilen = [fahrt('a1', 'r1', liste(3, 7)), fahrt('a2', 'r2', liste(2, 2)), fahrt('a3', 'r3', null), fahrt('a4', 'r1', liste(7, 7), { canceled: true }), fahrt('a5', null, null)];
  const be = backend(zeilen);
  check('3 von 7 gefahren → „Heute 3/7“, kein Haken', (await stand(be, 'a1')).art === 'teil');
  check('alle gefahren → Haken', (await stand(be, 'a2')).art === 'alle');
  check('alte Fahrt ohne Liste → wie bisher gefahren', (await stand(be, 'a3')).art === 'alle');
  const vorher = fragen;
  await be.listTodayRuns();
  check('schon geladene Listen werden nicht noch einmal geholt', fragen === vorher, { vorher, fragen });
  stoerung = 'fehler';
  check('… und bleiben bei einer Störung stehen', (await stand(be, 'a1')).art === 'teil' && (await stand(be, 'a1')).g === 3);

  const roh = [fahrt('b1', 'r1', liste(7, 7)), fahrt('b2', null, null), fahrt('b3', 'r1', null, { canceled: true })].map(nackt);
  const m = await R.mitHeutigenStrassen(server(roh), roh, () => true);
  check('Straßenliste nicht geladen → Fahrt trägt den Merker', m[0].strassenFehlen === true && !('abschnitte' in m[0]));
  check('… und bekommt keinen Haken', S.heuteStand(TOUR, m[0]).art === 'unbekannt');
  check('… freie Fahrt und Storno bleiben unberührt', !m[1].strassenFehlen && !m[2].strassenFehlen);
  check('… Fahrten von gestern werden nicht gefragt', !(await R.mitHeutigenStrassen(server(roh), roh, () => false))[0].strassenFehlen);
  stoerung = null;
  const wieder = await R.mitHeutigenStrassen(server([fahrt('b1', 'r1', liste(7, 7))]), roh, () => true);
  check('Netz wieder da → die Liste kommt, dann erst der Haken', !wieder[0].strassenFehlen && S.heuteStand(TOUR, wieder[0]).art === 'alle');
  check('Tour-Seite: die Fahrt von heute kommt mit ihrer Liste', S.heuteStand(TOUR, (await be.listRouteRuns('r1', 20)).find((r) => r.id === 'a1')).g === 3);

  // Regel der App: Nur die letzte Fahrt des Tages zählt. Zusammenzählen wäre nach Neuschnee falsch.
  const heute = (fahrten) => S.tourenHeute([{ id: 'r1', ...TOUR }], fahrten, () => true);
  const spaeter = new Date(Date.now() + 1000).toISOString();
  const zwei = backend([fahrt('d2', 'r1', [...liste(0, 3), ...Array.from({ length: 4 }, (_, i) => strasse(i + 4, 'gefahren'))], { started_at: spaeter }), fahrt('d1', 'r1', liste(3, 7))]);
  const l = heute(await zwei.listTodayRuns()).get('r1');
  check('3 von 7, dann die übrigen 4 → „Heute 4/7“, kein Haken', l.art === 'teil' && S.heuteTeilText(l) === 'Heute 4/7' && l.at === spaeter, l);
  const frueh = { route_id: 'r1', started_at: new Date(Date.now() - 3600e3).toISOString() };
  const voll = { ...frueh, abschnitte: liste(7, 7) };
  const halb = { route_id: 'r1', started_at: jetzt, abschnitte: liste(3, 7) };
  check('erst alle, dann noch einmal 3 von 7 → „Heute 3/7“, egal in welcher Reihenfolge sie geladen sind', [[voll, halb], [halb, voll]].every((f) => S.heuteTeilText(heute(f).get('r1')) === 'Heute 3/7'));
  check('letzte Fahrt storniert → die davor zählt', heute([{ ...halb, canceled: true }, voll]).get('r1').art === 'alle');
  check('nur storniert, freie Fahrt oder nicht von heute → heute nicht gefahren', !heute([{ ...halb, canceled: true }, { ...halb, route_id: null }]).size && !S.tourenHeute([{ id: 'r1', ...TOUR }], [halb], () => false).size);
  const gestern = new Date();
  gestern.setHours(0, 0, 0, 0);
  const nachts = fahrt('e1', 'r1', liste(7, 7), { started_at: new Date(gestern.getTime() - 20 * 60e3).toISOString() });
  check('Fahrt über Mitternacht zählt für den Tag, an dem sie begann', !(await backend([nachts]).listTodayRuns()).length);

  stoerung = 'haengt';
  mock.timers.enable({ apis: ['setTimeout'] });
  const c = [nackt(fahrt('c1', 'r1', null))];
  let fertig = null;
  const lauf = R.mitHeutigenStrassen(server(c), c, () => true).then((x) => (fertig = x));
  for (let i = 0; i < 20; i++) await Promise.resolve();
  check('Leitung hängt: die Liste wartet noch', fertig === null);
  mock.timers.tick(6000);
  await lauf;
  check('… nach 6 Sekunden steht sie ohne Haken da', fertig[0].strassenFehlen === true);
  stoerung = 'spaet';
  const langsam = server([fahrt('c1', 'r1', liste(7, 7))]);
  const zweiter = R.mitHeutigenStrassen(langsam, c, () => true);
  for (let i = 0; i < 20; i++) await Promise.resolve();
  mock.timers.tick(6000);
  const ohneListe = (await zweiter)[0];
  nachreichen();
  for (let i = 0; i < 20; i++) await Promise.resolve();
  const bisher = fragen;
  const dritter = (await R.mitHeutigenStrassen(langsam, c, () => true))[0];
  check('Antwort erst nach der Frist: zuerst ohne Haken, beim nächsten Nachladen mit Liste und ohne neue Frage', ohneListe.strassenFehlen === true && S.heuteStand(TOUR, dritter).art === 'alle' && fragen === bisher, dritter);
  mock.timers.reset();
}

console.log('\n[3] Ansichten');
{
  const buero = quelle('src/winterdex/pages/Routes.tsx');
  const liste = quelle('src/winterdex/aussendienst/Strecken.tsx');
  const seite = quelle('src/winterdex/aussendienst/StreckeDetail.tsx');
  const karte = quelle('src/winterdex/aussendienst/Karte.tsx');
  for (const [name, q] of [['Büro, Liste „Fahrten“', buero], ['Außendienst, Liste', liste], ['Außendienst, Tour', seite], ['Außendienst, Karte', karte]])
    check(`${name}: fragt dieselbe Regel (tourenHeute), kennt „ein Teil“ und „unbekannt“, bietet „Erneut versuchen“ und merkt den Tageswechsel`, /tourenHeute\(/.test(q) && !/heuteStand\(/.test(q) && q.includes("=== 'teil'") && q.includes("=== 'unbekannt'") && /<StrassenHinweis onNeu=\{/.test(q) && /\buseHeute\(\)/.test(q));
  check('„Erneut versuchen“ lädt überall still nach: Bei schwachem Netz bleibt die Liste samt „Jetzt fahren“ stehen', [buero, liste, seite].every((q) => /<StrassenHinweis onNeu=\{(state|base)\.refresh\} \/>/.test(q)) && karte.includes('onNeu={state.refresh}'));
  const hinweis = quelle('src/winterdex/StrassenHinweis.tsx');
  check('Hinweis: Satz und Knopf „Erneut versuchen“', hinweis.includes('strassenNichtGeladenText()') && hinweis.includes("$t('rahmen.components.ui.erneutVersuchen')"));
  check('Büro: die Kachel „Heute gefahren“ nennt Touren mit fehlenden Straßen', buero.includes('teilHeute ? tourenFehlenText(teilHeute)'));
  check('Büro: grün steht erst nach „ein Teil“ und „unbekannt“', /stand\?\.art === 'teil' \?[\s\S]*stand\?\.art === 'unbekannt' \?[\s\S]*badge green[\s\S]*Routes\.gefahren'/.test(buero));
  check('Außendienst: „Alle gefahren“ verlangt alle Straßen jeder Tour', liste.includes("const alleFertig = act.every((r) => heute.get(r.id)?.art === 'alle');") && !/doneCount === act\.length/.test(liste));
  check('Außendienst: wartende Fahrt ohne Liste gilt nicht als fertig', /strassenFehlen: row\.abschnitte\?\.length \? undefined : \(true as const\)/.test(liste));
  check('Außendienst: „Heute gefahren um 07:05 Uhr“ sagt „Uhr“ nur einmal (der Satz bringt es mit)', (liste.match(/heute(SchonGefahrenUhr|GefahrenUmUhr)', \{ fmtTime: fmtUhrzeit\(s\.at\) \}/g) ?? []).length === 2);
  check('Karte: Fahrten nicht geladen → grau statt „noch nicht gefahren“', /listTodayRuns\(\)\.catch\(\(\) => null\)/.test(karte) && /const unklar = !data\.touren \|\|/.test(karte) && /\{!data\.touren\s*\? null/.test(karte));
  check('Karte: unklare Tour gehört zu „offen“, wie in der App', karte.includes("const leise = filter !== 'alle' && (filter === 'erledigt') !== done;"));
}

console.log('\n[4] Sätze');
{
  const K = ['heuteTeil', 'tourHeuteGefahren', 'strassenNichtGeladen', 't1TourFehlenStrassen', 'tourenFehlenStrassen'].map((k) => `wd.strassenTour.${k}`);
  const sprachen = readdirSync(`${WURZEL}/src/i18n`, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name);
  const da = sprachen.filter((l) => { const w = JSON.parse(quelle(`src/i18n/${l}/wd.json`)); return K.every((k) => w[k]) && /\{\{g\}\}.*\{\{n\}\}/.test(w[K[0]]) && w[K[3]].includes('{{anzahl}}') && w[K[4]].includes('{{anzahl}}'); });
  check('alle 13 Sprachen haben die fünf Sätze mit ihren Platzhaltern', sprachen.length === 13 && da.length === 13, sprachen.filter((l) => !da.includes(l)));
  check('Deutsch', S.heuteTeilText({ art: 'teil', g: 3, n: 7 }) === 'Heute 3/7' && S.tourenFehlenText(1) === 'Bei 1 Straßen-Tour fehlen heute noch Straßen.' && S.tourenFehlenText(2) === 'Bei 2 Straßen-Touren fehlen heute noch Straßen.');
}

ende();
