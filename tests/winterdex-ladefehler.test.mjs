// WinterDex-Berichte und Kundenseite (24.12.2026): „nicht geladen“ ist nicht dasselbe wie „gibt es nicht“.
// Vorher fehlten Fahrten, Wetterverlauf oder Straßen bei einer Störung wortlos im PDF, und auf der Kundenseite stand nach
// einem gescheiterten Wechsel des Zeitraums der alte Nachweis unter der neuen Auswahl.
//   [1] Schadenfall-Akte: Fahrten, Spuren, Wetter, Server-Teil
//   [2] Spalten-Frage scheitert: die Angabe wird mitgeladen, nicht weggelassen
//   [3] Nachweis, Fahrt, Fahrtenbuch, Excel
//   [4] Winterdienst-Plan
//   [5] Kundenseite: über dem Nachweis steht immer die Auswahl, zu der er gehört
//   [6] Wetterverlauf: „nicht geladen“ nur bei Betrieben, die schon einen hatten
// Die Abfragen laufen durch dieselben Dateien wie im Portal gegen einen nachgebauten Server.
//   Aufruf:  node tests/winterdex-ladefehler.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

/** Speicher des Browsers */
const speicher = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => speicher.get(k) ?? null, setItem: (k, v) => void speicher.set(k, String(v)), removeItem: (k) => void speicher.delete(k) } });

const D = await lade('src/winterdex/akteDaten.ts');
const B = await lade('src/dev/akteBeispiel.ts');
const RO = await lade('src/winterdex/routes.ts');
const R = await lade('src/winterdex/report.ts');
const RR = await lade('src/winterdex/routeReport.ts');
const XL = await lade('src/winterdex/exportLists.ts');

const text = (html) => String(html ?? '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
/** bricht das Dokument ab, fehlt der gesuchte Satz auch */
const baue = async (machen) => {
  try {
    return await machen();
  } catch (e) {
    return `ABBRUCH: ${e.message}`;
  }
};
const NETZ = { message: 'TypeError: Failed to fetch' };

const FAHRTEN_WEG = 'Fahrten konnten nicht geladen werden. Ob es im Zeitraum welche gab, steht nicht in dieser Akte.';
const SPUREN_WEG = 'Fahrten im Zeitraum, deren Spur nicht geladen werden konnte: ';
const WETTER_WEG = 'Der Wetterverlauf konnte nicht geladen werden und fehlt hier.';
const STRASSEN_WEG = 'Straßenverlauf oder Straßenliste ließen sich nicht vollständig laden.';
const EINZELN_WEG = 'Die Fahrten im Einzelnen ließen sich gerade nicht zusammenstellen';
const PLAN_WEG = 'Einige Angaben ließen sich nicht laden.';

/** Abfrage, die ohne Verbindung endet: supabase-js wirft dann nicht, sondern liefert den Fehler in der Antwort. */
function gescheitert(error = NETZ) {
  const b = new Proxy(function () {}, { get: (_, k) => (k === 'then' ? (res) => res({ data: null, error }) : () => b) });
  return b;
}

const ORG = { ...B.BEISPIEL_ORG };
const OBJEKT = B.BEISPIEL_OBJEKT;
const Z = B.BEISPIEL_ZEITPUNKT;
const iso = (ms) => new Date(ms).toISOString();
const STUNDE = 3_600_000;
/** Spur direkt am Objekt vorbei (47.07, 15.44) */
const SPUR = [[[47.071, 15.44, 0], [47.07, 15.44, 60], [47.069, 15.44, 120]]];
const fahrt = (id, route_id, name) => ({
  id, route_id, route_name: name, started_at: iso(Z - 3 * STUNDE), ended_at: iso(Z - 2 * STUNDE), gaps: null, missed: null, gps_mocked: false, action: 'gritted',
  grit_material: 'Splitt', grit_amount: null, weather: null, notes: null, performer_name: 'M. Berger', canceled: false, cancel_reason: null, canceled_at: null,
  created_at: iso(Z - 2 * STUNDE), received_at: iso(Z - 2 * STUNDE), track_length_m: 220, coverage_pct: null, missed_m: null, entry_hash: `${id}abcdef123456`, track: SPUR,
});
const TABELLEN = () => ({
  org: [{ id: 'o1', streumittel_aus: [], glaette_morgen_zeit: 165, weck_empfindlichkeit: 'auto' }],
  property: [structuredClone(OBJEKT)],
  operation: B.BEISPIEL_EINSAETZE.map((o) => structuredClone(o)),
  route: [{ id: 'r1', org_id: 'o1', name: 'Tour Nord', notes: null, length_m: 4200, source: 'objects', property_ids: ['p1'], active: true, created_at: '2026-10-05T08:00:00Z' }],
  route_run: [fahrt('f1', 'r1', 'Tour Nord'), fahrt('f2', null, null)],
  kein_einsatz: [],
  wetter_beleg: [],
});
const GERAETE = { v: 1, pro: true, aktiv: 1, gesamt: 1, mitglieder: [{ name: 'A. Muster', rolle: 'owner', status: 'aktiv', nachts: true }] };

/** Server mit Störung: stoert(tabelle, spalten) liefert einen Fehler oder nichts; rpc überschreibt einzelne Funktionen. */
function server({ stoert = () => null, rpc = {}, tabellen = TABELLEN() } = {}) {
  const fc = fakeClient(tabellen, {
    rpc: {
      org_pro_active: () => ({ data: true, error: null }),
      schadenfall_akte: () => ({ data: { v: 1, zeitpunkt: iso(Z), pro: true, mitteilungen: [], wetter: null }, error: null }),
      wetter_beleg_stand: () => ({ data: [], error: null }),
      team_namen: () => ({ data: { m: [{ u: 'u1', name: 'A. Muster', rolle: 'owner' }] }, error: null }),
      list_members: () => ({ data: [], error: null }),
      wetter_guide_geraete: () => ({ data: GERAETE, error: null }),
      ...rpc,
    },
  });
  const gefragt = [];
  return {
    ...fc,
    gefragt,
    auth: { ...fc.auth, getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }) },
    from: (t) => ({
      select: (spalten, opt) => {
        gefragt.push([t, String(spalten)]);
        const f = stoert(t, String(spalten));
        if (f) return gescheitert(f);
        const b = fc.from(t).select(spalten, opt);
        b.not = (spalte) => b.neq(spalte, null);
        return b;
      },
    }),
  };
}
const ohne = (tabelle, spalte = '') => (t, s) => (t === tabelle && s.includes(spalte) ? NETZ : null);
const akte = async (sb, objekt = OBJEKT) => text(await D.erstelleAkteHtml(sb, ORG, objekt, Z));
const fahrten = (sb, objekt = OBJEKT) => D.ladeAkteFahrten(sb, objekt, Z - 24 * STUNDE, Z + 24 * STUNDE);
/** steht der Satz im Kasten „Was die Daten zeigen“ UND noch einmal weiter unten? */
const zweimal = (t, satz) => t.split(satz).length - 1 === 2;

console.log('\n[1] Schadenfall-Akte');
{
  const gut = await akte(server());
  check('alles geladen: beide Fahrten, kein Hinweis auf eine Lücke', /Fahrten mit Bezug zum Objekt/.test(gut) && gut.includes('Tour Nord') && ![FAHRTEN_WEG, SPUREN_WEG, WETTER_WEG, 'Spur nicht geladen'].some((s) => gut.includes(s)), gut.slice(0, 400));
  const g = await fahrten(server());
  check('alles geladen: zwei Fahrten, keine offen', g?.liste?.length === 2 && g.ohneSpur === 0, g);

  check('Fahrten scheitern → die Akte sagt es im Kasten und im Abschnitt', zweimal(await akte(server({ stoert: ohne('route_run', 'started_at') })), FAHRTEN_WEG));
  check('Strecken scheitern → ebenso', zweimal(await akte(server({ stoert: ohne('route', 'property_ids') })), FAHRTEN_WEG));

  let mal = 0;
  const einmal = await fahrten(server({ stoert: (t, s) => (t === 'route_run' && s.includes('track, gaps') && ++mal === 1 ? NETZ : null) }));
  check('Spuren scheitern einmal → zweiter Versuch, nichts fehlt', einmal?.liste?.length === 2 && einmal.ohneSpur === 0 && einmal.liste.every((f) => f.naehe), einmal);

  const keineSpur = server({ stoert: ohne('route_run', 'track, gaps') });
  const k = await fahrten(keineSpur);
  check('Spuren scheitern ganz → Fahrt der Strecke bleibt, die freie Fahrt wird gezählt', k?.liste?.length === 1 && k.liste[0].id === 'f1' && k.liste[0].spurFehlt === true && k.ohneSpur === 1, k);
  const ks = await akte(server({ stoert: ohne('route_run', 'track, gaps') }));
  check('… und die Akte nennt beides', zweimal(ks, `${SPUREN_WEG}1.`) && ks.includes('Spur nicht geladen'));
  const ohneOrt = await fahrten(server({ stoert: ohne('route_run', 'track, gaps') }), { ...OBJEKT, lat: null, lng: null });
  check('Objekt ohne Standort: die Spur hätte nichts geändert → keine Lücke', ohneOrt?.liste?.length === 1 && ohneOrt.ohneSpur === 0, ohneOrt);

  const nieEingerichtet = server({ stoert: (t) => (t === 'route' || t === 'route_run' ? { code: '42P01', message: 'relation "route" does not exist' } : null) });
  const n = await akte(nieEingerichtet);
  check('Strecken nicht eingerichtet → keine Fahrten, kein Hinweis', !n.includes(FAHRTEN_WEG) && !/Fahrten mit Bezug zum Objekt/.test(n));

  const kern = (await lade('src/winterdex/schadenfallAkte.ts')).akteKern;
  const punkte = (art) => kern({ ...B.akteBeispiel('voll'), server: { art } }).punkte.join(' ');
  check('Server-Teil scheitert → steht auch im Kasten, nicht nur weiter unten', /Wetterverlauf der Zelle, amtliche Warnungen/.test(punkte('fehler')), punkte('fehler'));
}

console.log('\n[2] Spalten-Frage scheitert');
{
  // die Frage „gibt es die Spalte?“ lädt genau eine Spalte, die Liste danach viele
  const frage = (t, s) => ((t === 'operation' || t === 'route_run' || t === 'route') && /^(nachgetragen|zustand|ausfuehrung|abschnitte)$/.test(s) ? NETZ : null);
  const fehlt = (t, s) => (frage(t, s) ? { code: '42703', message: 'column does not exist' } : null);
  const liste = (sb, tabelle) => sb.gefragt.filter(([t, s]) => t === tabelle && s.includes(',')).at(-1)?.[1] ?? '';
  // Reihenfolge wichtig: „unklar“ wird nicht gemerkt, „fehlt“ schon. Deshalb frisch geladene Dateien je Fall.
  const neu = async (rel, n) => import(`${new URL(`../${rel}`, import.meta.url).href}?fall=${n}`);
  const [api1, ro1, api2, ro2] = [await neu('src/winterdex/api.ts', 1), await neu('src/winterdex/routes.ts', 1), await neu('src/winterdex/api.ts', 2), await neu('src/winterdex/routes.ts', 2)];

  const a = server({ stoert: frage });
  await api1.fetchOperations(a, {});
  check('Einsätze: „nachgetragen“, Ausführung und Zustand werden mitgeladen', ['nachgetragen', 'ausfuehrung', 'zustand'].every((s) => liste(a, 'operation').includes(s)), liste(a, 'operation'));
  await ro1.fetchRuns(a, {});
  check('Fahrten: ebenso', ['nachgetragen', 'zustand'].every((s) => liste(a, 'route_run').includes(s)), liste(a, 'route_run'));
  await ro1.fetchRoutes(a);
  check('Strecken: Straßenliste wird mitgeladen', liste(a, 'route').includes('abschnitte'), liste(a, 'route'));
  // Der Tour-Editor lädt eine einzelne Tour. Ohne ihre Straßen würde er beim Speichern die Straßenliste überschreiben.
  a.gefragt.length = 0;
  await ro1.fetchRoute(a, 'r1');
  check('Tour bearbeiten: Straßenliste wird mitgeladen', liste(a, 'route').includes('abschnitte'), liste(a, 'route'));

  const b = server({ stoert: fehlt });
  await api2.fetchOperations(b, {});
  await ro2.fetchRuns(b, {});
  await ro2.fetchRoutes(b);
  check('Spalte fehlt wirklich → bleibt weg wie bisher', !/nachgetragen|ausfuehrung|zustand/.test(liste(b, 'operation')) && !/nachgetragen|zustand/.test(liste(b, 'route_run')) && !liste(b, 'route').includes('abschnitte'));
}

console.log('\n[3] Nachweis, Fahrt, Fahrtenbuch, Excel');
{
  const ops = B.BEISPIEL_EINSAETZE;
  const zeitraum = 'Dezember 2026';
  check('Nachweis: Wetterverlauf nicht geladen → steht da', text(await baue(() => R.buildReportHtml(ORG, OBJEKT, ops, zeitraum, 'fehler'))).includes(WETTER_WEG));
  check('Nachweis ohne Störung → kein Hinweis', [null, new Map()].every((w) => !text(R.buildReportHtml(ORG, OBJEKT, ops, zeitraum, w)).includes(WETTER_WEG)));

  const run = { ...fahrt('f1', 'r1', 'Tour Nord'), org_id: 'o1', planned_path: null, photo_urls: [] };
  check('Fahrt: ebenso', text(await baue(() => RR.buildRunHtml(ORG, run, 'Europe/Vienna', { wetter: 'fehler' }))).includes(WETTER_WEG) && !text(RR.buildRunHtml(ORG, run, 'Europe/Vienna', { wetter: null })).includes(WETTER_WEG));

  const strecke = { ...TABELLEN().route[0], path: null };
  const lader = (strassen, spur = { track: SPUR, gaps: null, missed: null }) => ({ spuren: async (l) => new Map(l.map((id) => [id, spur])), strassen });
  const buch = async (strassen, opts = {}, spur) => text(await RR.buildRouteLogHtmlMitDetails(ORG, strecke, [run], zeitraum, lader(strassen, spur), { timeZone: 'Europe/Vienna', ...opts }));
  const da = async () => new Map();
  check('Fahrtenbuch: Straßenverlauf nicht geladen → steht da', (await buch(async () => null)).includes(STRASSEN_WEG));
  check('Fahrtenbuch: Straßenliste der Tour nicht geladen → steht da', (await buch(da, { strassenFehlen: true })).includes(STRASSEN_WEG));
  check('… und daneben steht nicht „Straßenverlauf … vollständig“', !(await buch(async () => null)).includes('Straßenverlauf und Fahrtenliste sind vollständig'));
  // ohne Internet gibt es auch keine Kartenbilder: beides steht da
  const AUCH_BILDER = 'Auch die Kartenbilder ließen sich gerade nicht laden.';
  const AUCH_EINZELN = 'Auch die Fahrten im Einzelnen ließen sich gerade nicht zusammenstellen.';
  check('… dazu fehlen die Kartenbilder → beides steht da', (await buch(async () => null)).includes(AUCH_BILDER) && (await buch(da, { strassenFehlen: true })).includes(AUCH_BILDER));
  const nurBilder = await buch(da);
  check('nur die Kartenbilder fehlen → ihr eigener Satz wie bisher', nurBilder.includes('Straßenverlauf und Fahrtenliste sind vollständig') && !nurBilder.includes(AUCH_BILDER));
  // die Einzelheiten scheitern erst nach dem Laden
  const kaputt = { get track() { throw new Error('Beispiel'); }, gaps: null, missed: null };
  const beides = await buch(async () => null, {}, kaputt);
  check('… auch wenn danach die Einzelheiten scheitern: beides steht da, ohne „ist vollständig“', beides.includes(STRASSEN_WEG) && beides.includes(AUCH_EINZELN) && !beides.includes('Fahrtenliste oben ist vollständig'));
  const einzeln = await buch(da, {}, kaputt);
  check('nur die Einzelheiten scheitern → ihr eigener Satz wie bisher', einzeln.includes(EINZELN_WEG) && !einzeln.includes(STRASSEN_WEG) && !einzeln.includes(AUCH_EINZELN));
  check('Fahrtenbuch: Wetterverlauf nicht geladen → steht da', (await baue(() => buch(da, { wetter: 'fehler' }))).includes(WETTER_WEG));
  const gut = await buch(da);
  check('Fahrtenbuch ohne Störung → kein Hinweis', !gut.includes(STRASSEN_WEG) && !gut.includes(WETTER_WEG));

  let geworfen = false;
  await RO.fetchRunAbschnitte(server({ stoert: (t, s) => (t === 'route_run' && s.startsWith('id, abschnitte') ? NETZ : null) }), ['f1']).catch(() => { geworfen = true; });
  check('Straßenlisten: eine gescheiterte Abfrage ist keine leere Liste', geworfen);
  const seite = quelle('src/winterdex/pages/RouteDetail.tsx');
  check('Fahrtenbuch-Knopf gibt die Lücke weiter', /const listen = [^;]*fetchRunAbschnitte\([^;]*\.catch\(\(\) => null\)[^;]*;/.test(seite) && seite.includes('strassenFehlen: !listen'));

  const zellen = (blaetter) => JSON.stringify(blaetter);
  const spanne = { from: '2026-12-02', to: '2026-12-04' };
  const einsatzListe = (wetter) => zellen(XL.operationSheets({ org: ORG, properties: [OBJEKT], ops, period: spanne, propertyId: null, wetter }));
  const fahrtListe = (wetter) => zellen(XL.runSheets({ org: ORG, runs: [run], period: spanne, filterLabel: 'Alle Fahrten', wetter }));
  check('Excel Einsätze und Fahrten: Info-Blatt nennt den fehlenden Wetterverlauf', (await baue(() => einsatzListe('fehler'))).includes(WETTER_WEG) && (await baue(() => fahrtListe('fehler'))).includes(WETTER_WEG));
  check('Excel ohne Störung → kein Hinweis', !einsatzListe(null).includes(WETTER_WEG) && !fahrtListe(new Map()).includes(WETTER_WEG));
  check('CSV ohne Wetterverlauf: Die Datei wird gespeichert, danach steht der Hinweis neben dem Knopf', /saveCsv\(name, operationCsv\(input\)\);\n[^\n]*\n\s+if \(input\.wetter === 'fehler'\) throw new ExportNotice\(/.test(quelle('src/winterdex/pages/Operations.tsx').replace(/\r\n/g, '\n')));
  check('alle Bericht-Knöpfe geben „nicht geladen“ weiter', ['Report', 'RouteDetail', 'Routes', 'Operations', 'RunDetail'].every((s) => { const q = quelle(`src/winterdex/pages/${s}.tsx`); return q.includes('wetterFuerBericht(await ladeWetterMitFrist(') && !q.includes('wetterMap('); }));
}

console.log('\n[4] Winterdienst-Plan');
{
  const plan = async (o) => text(await D.erstellePlanHtml(server(o), ORG));
  const gut = await plan();
  check('alles geladen → kein Hinweis', gut.includes('Tour Nord') && !gut.includes(PLAN_WEG), gut.slice(0, 300));
  const faelle = {
    Strecken: { stoert: ohne('route', 'property_ids') },
    Streumittel: { stoert: ohne('org', 'streumittel_aus') },
    'Uhrzeit der Frühwarnung': { stoert: ohne('org', 'glaette_morgen_zeit') },
    Weckstufe: { stoert: ohne('org', 'weck_empfindlichkeit') },
    Team: { rpc: { team_namen: () => ({ data: null, error: NETZ }) } },
    Handys: { rpc: { wetter_guide_geraete: () => ({ data: null, error: NETZ }) } },
  };
  for (const [name, o] of Object.entries(faelle)) check(`${name} scheitert → der Plan sagt, dass „nicht hinterlegt“ falsch sein kann`, (await plan(o)).includes(PLAN_WEG));
  check('Strecken nicht eingerichtet → kein Hinweis', !(await plan({ stoert: (t) => (t === 'route' ? { code: '42P01', message: 'relation "route" does not exist' } : null) })).includes(PLAN_WEG));
}

console.log('\n[5] Kundenseite');
{
  const N = await lade('src/kunden/nachweisStand.ts').catch(() => null);
  const saison = { id: 'saison', von: '2026-10-01', bis: null };
  const monat = { id: 'monat', von: '2026-12-01', bis: null };
  const vormonat = { id: 'vormonat', von: '2026-11-01', bis: '2026-11-30' };
  const ok = (name) => ({ status: 'ok', daten: { name } });
  const fehler = { status: 'fehler' };
  const lauf = (...schritte) => schritte.reduce((s, [anfrage, a]) => N.nachAbruf(s, anfrage, a), N.standAnfang(saison));

  const gewechselt = N && lauf([saison, ok('Saison')], [monat, ok('Monat')]);
  check('Wechsel klappt → neuer Nachweis unter neuer Auswahl', gewechselt?.antwort.daten.name === 'Monat' && gewechselt.gezeigt.id === 'monat' && gewechselt.offen === null, gewechselt);
  const alt = N && lauf([saison, ok('Saison')], [monat, fehler]);
  check('Wechsel scheitert → alter Nachweis unter SEINER Auswahl, Hinweis mit der neuen', alt?.antwort.daten.name === 'Saison' && alt.gezeigt.id === 'saison' && alt.offen?.id === 'monat', alt);
  const zweimalFehler = N && lauf([saison, ok('Saison')], [monat, fehler], [vormonat, fehler]);
  check('zweimal gescheitert → „Erneut versuchen“ gilt der letzten Auswahl', zweimalFehler?.gezeigt.id === 'saison' && zweimalFehler.offen?.id === 'vormonat', zweimalFehler);
  const nochmal = N && lauf([saison, ok('Saison')], [monat, fehler], [monat, ok('Monat')]);
  check('zweiter Versuch klappt → Hinweis weg', nochmal?.gezeigt.id === 'monat' && nochmal.offen === null, nochmal);
  const erster = N && lauf([saison, fehler]);
  check('schon der erste Abruf scheitert → Fehlerseite wie bisher', erster?.antwort.status === 'fehler' && erster.offen === null, erster);
  const gesperrt = N && lauf([saison, ok('Saison')], [monat, { status: 'ungueltig' }]);
  check('Link inzwischen abgelaufen → kein alter Nachweis mehr', gesperrt?.antwort.status === 'ungueltig' && gesperrt.offen === null, gesperrt);

  const seite = quelle('src/kunden/NachweisSeite.tsx');
  check('Seite: Auswahl folgt dem gezeigten Nachweis', seite.includes('setWahlId(neu.gezeigt.id);') && seite.includes('const neu = nachAbruf(standRef.current, anfrage, a);'));
  check('Seite: Hinweis mit Knopf, nicht im Druck', /<div className="kl-hinweis kl-nicht-druck" role="alert">[\s\S]{0,260}onClick=\{nochmal\}/.test(seite));
  check('Seite: gedruckt wird der gezeigte Zeitraum, und nur nach frischem Abruf', /const a = await laden\(standRef\.current\.gezeigt\);\s*if \(a\.status !== 'ok'\) return;/.test(seite) && seite.includes("if (a.status !== 'fehler') geladenAm.current = Date.now();"));
}

console.log('\n[6] Wetterverlauf: „nicht geladen“ nur, wenn es bei diesem Betrieb je einen gab');
{
  const WB = await lade('src/winterdex/wetterBeleg.ts');
  const antwort = (stand) => ({ data: [{ id: 'e1', stand, beleg_id: stand === 'da' ? 5 : null }], error: null });
  const stoerung = { data: null, error: NETZ };
  const sb = (a, stoert) => server({ rpc: { wetter_beleg_stand: () => a }, stoert });
  const lade1 = (a, org, stoert) => WB.ladeWetterMitFrist(sb(a, stoert), 'operation', ['e1'], org);
  const nachweis = async (l) => text(R.buildReportHtml(ORG, OBJEKT, B.BEISPIEL_EINSAETZE, 'Dezember 2026', WB.wetterFuerBericht(await l)));
  const satz = async (l) => (await nachweis(l)).includes(WETTER_WEG);
  const leer = () => speicher.clear();

  leer();
  check('Abfrage scheitert, nie ein Verlauf da → kein Satz', !(await satz(lade1(stoerung, 'o1'))));
  check('… auch nicht in der Akte', !(await akte(sb(stoerung))).includes(WETTER_WEG));
  check('… auch nicht, wenn der Server zu lange braucht', !(await satz(WB.ladeWetterMitFrist({ rpc: () => new Promise(() => {}) }, 'operation', ['e1'], 'o1', 20))));

  for (const stand of ['aus', 'nur_pro', 'ohne_standort']) {
    leer();
    await lade1(antwort(stand), 'o1');
    check(`Abfrage klappt mit „${stand}“, danach eine Störung → kein Satz`, speicher.size === 0 && !(await satz(lade1(stoerung, 'o1'))));
  }
  leer();
  await lade1({ data: [], error: null }, 'o1');
  check('Abfrage klappt und ist leer → kein Satz, auch nicht bei der nächsten Störung', speicher.size === 0 && !(await satz(lade1({ data: [], error: null }, 'o1'))) && !(await satz(lade1(stoerung, 'o1'))));

  for (const stand of ['da', 'wird_ermittelt', 'quelle_fehlt', 'nicht_verfuegbar']) {
    leer();
    await lade1(antwort(stand), 'o1');
    check(`Verlauf „${stand}“ gesehen, danach eine Störung → der Satz steht im Nachweis`, await satz(lade1(stoerung, 'o1')));
  }
  check('… und in der Akte', (await akte(sb(stoerung))).includes(WETTER_WEG));
  check('… und wenn der Server zu lange braucht', await satz(WB.ladeWetterMitFrist({ rpc: () => new Promise(() => {}) }, 'operation', ['e1'], 'o1', 20)));
  check('anderer Betrieb im selben Browser → kein Satz', !(await satz(lade1(stoerung, 'o2'))));
  check('Betrieb nicht bekannt → kein Satz', !(await satz(lade1(stoerung, undefined))));

  leer();
  check('Der Server meldet einen Verlauf, nur sein Inhalt lädt nicht → der Satz steht gleich da', await satz(lade1(antwort('da'), 'o1', ohne('wetter_beleg'))));

  const auf = globalThis.localStorage;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new Error('gesperrt'); } });
  check('Speicher des Browsers gesperrt → der Nachweis entsteht trotzdem, ohne Satz', !(await satz(lade1(antwort('da'), 'o1'))) && !(await satz(lade1(stoerung, 'o1'))));
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: auf });

  const seiten = ['pages/Report', 'pages/RouteDetail', 'pages/Routes', 'pages/Operations', 'pages/RunDetail', 'pages/OperationDetail'].map((s) => quelle(`src/winterdex/${s}.tsx`));
  const rufe = seiten.flatMap((q) => q.match(/(?:ladeWetterMitFrist|useWetterNachladen)\(.*/g) ?? []);
  check('Jede Seite sagt, um welchen Betrieb es geht (8 Aufrufe)', rufe.length === 8 && rufe.every((z) => /\.org\.id[,)]/.test(z)), rufe);
  check('Einsatz und Fahrt am Bildschirm: gleiche Regel, nachgefragt wird weiter', /fehler: l\.hatte/.test(quelle('src/winterdex/wetterNachladen.ts')));
}

ende();
