// „Mangel“ angekreuzt, aber nie erfasst (24.12.2026, src/pruefen/ohneEintrag.ts): Das Teil galt nach „Trotzdem speichern“ überall
// als „Geprüft“. Hier: dieselbe Regel und dieselben Sätze wie in den acht Apps, kein Grün in Listen, Excel, Bericht und „Vor Ort“,
// und kein doppelter Mangel beim zweiten Versuch.
//   [1] Regel = Datei der Apps        [2] Sätze = Sätze der Apps      [3] Laden vom Server
//   [4] Übersicht, Excel, Bericht     [5] „Vor Ort“ mit Wartendem     [6] feste Kennung     [7] GerüstDex „neu seit der Prüfung“
//   Aufruf:  node tests/pruefen-ohne-eintrag.test.mjs
// [1] und [2] lesen die Apps aus den Repos neben dem Dashboard (nur lesen, git show); fehlt eines, steht dort „übersprungen“.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const R = await lade('src/pruefen/mangelPunkte.ts');
const O = await lade('src/pruefen/ohneEintrag.ts');
const D = await lade('src/pruefen/data.ts');
const DUE = await lade('src/pruefen/due.ts');
const ROWS = await lade('src/pruefen/rows.ts');
const PX = await lade('src/lib/pruefExport.ts');

const DESKTOP = 'C:/Users/2easy/Desktop';
// stand = geprüfter App-Stand mit „Trotzdem speichern“; eine neue Regel in den Apps heißt: Datei hier und dort gemeinsam ändern
const APPS = {
  leiterdex: { repo: 'LeiterDex', stand: '1cc5505' },
  toredex: { repo: 'ToreDex', stand: 'b8e3390' },
  feuerdex: { repo: 'FeuerDex', stand: '5705d86' },
  gurtdex: { repo: 'GurtDex', stand: 'bb0e5e9' },
  hebedex: { repo: 'HebeDex', stand: '312d588' },
  geruestdex: { repo: 'GeruestDex', stand: 'cb73bae' },
  regaldex: { repo: 'RegalDex', stand: '3213931' },
  spieldex: { repo: 'SpielDex', stand: '4f5ddfd' },
};
for (const [a, x] of Object.entries(APPS)) {
  x.cfg = (await lade(`src/${a}/vorOrt.ts`))[`${a.toUpperCase()}_VOR_ORT`];
  x.api = await lade(`src/${a}/api.ts`);
  x.spec = (await lade(`src/${a}/exportLists.ts`))[`${a.toUpperCase()}_EXPORT`];
  x.siteFk = x.cfg.cols.siteFk ?? 'site_id';
  x.ortsModus = x.cfg.mode === 'site';
  x.teilFk = x.ortsModus ? x.siteFk : x.cfg.cols.unitFk;
  x.schwach = x.cfg.kinds.find((k) => k.id !== x.cfg.dueKind).id;
}
const ausApp = (x, datei) => {
  try {
    return execFileSync('git', ['-C', `${DESKTOP}/${x.repo}`, 'show', `${x.stand}:mobile/${datei}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 24 }).replace(/\r\n/g, '\n');
  } catch {
    return null;
  }
};
const md5 = (t) => createHash('md5').update(t).digest('hex');

console.log('[1] Regel');
const SUMME = 'e6320c4b689b7bc3093f612c5bdc71ca';
check('mangelPunkte.ts unverändert (Prüfsumme wie in den Apps)', md5(quelle('src/pruefen/mangelPunkte.ts')) === SUMME, md5(quelle('src/pruefen/mangelPunkte.ts')));
for (const [a, x] of Object.entries(APPS)) {
  const t = ausApp(x, 'src/lib/mangelPunkte.ts');
  if (t === null) console.log(`  --    ${a}: ${x.stand} nicht da, übersprungen`);
  else check(`${a} ${x.stand}: Zeichen für Zeichen dieselbe Datei`, md5(t) === SUMME);
}
const P = [{ id: 'a', label: 'Holme' }, { id: 'b', label: 'Sprossen' }, { id: 'c', label: 'Füße' }];
const offen = (checklist, erfasst) => R.punkteOhneMangel(P, checklist, erfasst).map((p) => p.id).join('');
check('zwei Punkte rot, nichts erfasst → beide', offen({ a: 'defect', b: 'defect', c: 'ok' }, []) === 'ab');
check('einer beschrieben (Name des Punkts) → nur der andere', offen({ a: 'defect', b: 'defect' }, [{ title: 'Holme ' }]) === 'b');
check('Titel geändert, aus dem Punkt entstanden → zählt', offen({ a: 'defect', b: 'defect' }, [{ title: 'Riss links', punkt: 'a' }]) === 'b');
check('frei eingetippt: reicht einer für den einen Punkt, für zwei nicht', offen({ a: 'defect' }, [{ title: 'Riss' }]) === '' && offen({ a: 'defect', b: 'defect' }, [{ title: 'Riss' }]) === 'ab');

console.log('[2] Sätze');
const wert = (t, k) => {
  const m = t.match(new RegExp(`'${k.replace(/\./g, '\\.')}':\\s*'((?:[^'\\\\]|\\\\.)*)'`));
  return m && m[1].replace(/\\'/g, "'");
};
for (const [a, x] of Object.entries(APPS)) {
  const de = ausApp(x, 'src/i18n/de/pruefung.ts');
  if (de === null) {
    console.log(`  --    ${a}: übersprungen`);
    continue;
  }
  const paare = [
    [O.rueckfrageText(x.cfg, 1), wert(de, 'pruefung.trotzdemRueckfrage_one')?.replace('{{count}}', '1')],
    [O.rueckfrageText(x.cfg, 3), wert(de, 'pruefung.trotzdemRueckfrage_other')?.replace('{{count}}', '3')],
    [O.altePruefungText(x.cfg), wert(de, 'pruefung.mangelOhneEintrag')],
    [O.beschreibungAutomatisch(x.cfg), wert(de, 'pruefung.mangelAutomatisch')],
  ];
  check(`${a}: Rückfrage, Hinweis und eingetragene Beschreibung wortgleich`, paare.every(([w, app]) => w === app), paare.find(([w, app]) => w !== app));
}

console.log('[3] Laden');
const tag = (n, h = 8) => new Date(Date.now() - n * 86_400_000 + h * 1000).toISOString();
/** Tabellen einer App: je Eintrag { id, teil, art, vor, liste, storno } und die Mängel dazu */
function server(x, pruefungen, maengel = []) {
  return fakeClient({
    [x.cfg.tables.inspection]: pruefungen.map((p) => ({
      id: p.id, org_id: 'o', [x.siteFk]: x.ortsModus ? p.teil : 's1', [x.teilFk]: p.teil, type: p.art ?? x.cfg.dueKind, started_at: tag(p.vor),
      canceled: p.storno === true, checklist: p.liste ?? { a: 'ok' }, notes: null, inspector_name: null, performed_by: 'u', created_at: tag(p.vor), photo_urls: [],
    })),
    [x.cfg.tables.defect]: maengel.map((m, i) => ({ id: `m${i}`, inspection_id: m.zu, status: m.behoben ? 'resolved' : 'open', severity: 'red', [x.siteFk]: 's1', created_at: tag(1) })),
  });
}
const ROT = { a: 'ok', b: 'defect' };
const markiert = async (x, ...rest) => (await x.api.fetchInspectionMeta(server(x, ...rest))).filter((m) => m.ohneEintrag).map((m) => m.id).join(' ');
for (const [a, x] of Object.entries(APPS)) {
  const faelle = [
    ['rot, nie erfasst', 'p1', [{ id: 'p1', teil: 't1', vor: 3, liste: ROT }]],
    ['rot, erfasst und offen', '', [{ id: 'p1', teil: 't1', vor: 3, liste: ROT }], [{ zu: 'p1' }]],
    ['rot, erfasst und längst behoben', '', [{ id: 'p1', teil: 't1', vor: 3, liste: ROT }], [{ zu: 'p1', behoben: true }]],
    ['storniert', '', [{ id: 'p1', teil: 't1', vor: 3, liste: ROT, storno: true }]],
    ['neuere gründliche Prüfung hebt es auf', '', [{ id: 'p1', teil: 't1', vor: 9, liste: ROT }, { id: 'p2', teil: 't1', vor: 2 }]],
    ['neuere leichtere Prüfung hebt es nicht auf', 'p1', [{ id: 'p1', teil: 't1', vor: 9, liste: ROT }, { id: 'p2', teil: 't1', vor: 2, art: x.schwach }]],
    ['Prüfung eines anderen Teils ändert nichts', 'p1', [{ id: 'p1', teil: 't1', vor: 9, liste: ROT }, { id: 'p2', teil: 't2', vor: 2 }]],
  ];
  const falsch = [];
  for (const [name, soll, ...rest] of faelle) {
    const ist = await markiert(x, ...rest);
    if (ist !== soll) falsch.push(`${name}: ${ist || '–'} statt ${soll || '–'}`);
  }
  check(`${a}: ${faelle.length} Fälle beim Laden`, falsch.length === 0, falsch);
  const sb = server(x, [{ id: 'p1', teil: 't1', vor: 3, liste: ROT }]);
  const from = sb.from;
  sb.from = (t) => (t === x.cfg.tables.defect ? { select: () => ({ in: () => ({ limit: async () => ({ data: null, error: { code: '57014', message: 'timeout' } }) }) }) } : from(t));
  let fehler = null;
  try { await x.api.fetchInspectionMeta(sb); } catch (e) { fehler = e; }
  check(`${a}: scheitert die Mangel-Abfrage, kommt ein Fehler statt Grün`, fehler !== null);
}
{
  const x = APPS.leiterdex;
  const viele = Array.from({ length: 250 }, (_, i) => ({ id: `p${i}`, teil: `t${i}`, vor: 3, liste: ROT }));
  const ist = await markiert(x, viele, viele.filter((_, i) => i !== 7 && i !== 249).map((p) => ({ zu: p.id })));
  check('250 rote Prüfungen in mehreren Abfragen: nur die zwei ohne Eintrag', ist.split(' ').sort().join(' ') === 'p249 p7', ist);
}

console.log('[4] Übersicht, Excel, Bericht');
const org = { id: 'o', name: 'Muster', land: 'DE' };
for (const [a, x] of Object.entries(APPS)) {
  const site = { id: 's1', name: 'Werk', active: true, address: 'Weg 1', operator_name: null, created_at: tag(400) };
  const teil = x.ortsModus ? 's1' : 't1';
  const unit = { id: 't1', name: 'Teil 1', [x.siteFk]: 's1', retired: false, category: 'x', material: 'x', kind: 'chain', created_at: tag(400) };
  const lauf = async (maengel) => {
    const sb = server(x, [{ id: 'p1', teil, vor: 2, liste: ROT }], maengel);
    const zeitraum = [new Date(Date.now() - 30 * 86_400_000), new Date(Date.now() + 86_400_000)];
    const [meta, bericht, offen] = [await x.api.fetchInspectionMeta(sb), await x.api.fetchInspectionsForReport(sb, 's1', ...zeitraum), await x.api.fetchWeiterOffen(sb, 's1', ...zeitraum)];
    return { due: PX.dueOverview(x.spec, { org, sites: [site], units: [unit], inspections: meta, openDefects: [] }), meta, bericht, offen };
  };
  const alt = await lauf([]);
  const gut = await lauf([{ zu: 'p1', behoben: true }]);
  check(`${a}: Übersicht nennt es unter „Neu zu prüfen“, Einheit bzw. Ort nicht grün`,
    alt.due.neuZuPruefen.length === 1 && alt.due.mangel.ort.get('s1')?.alt === true && (x.ortsModus || alt.due.mangel.einheit.get('t1')?.alt === true), alt.due.neuZuPruefen);
  check(`${a}: mit behobenem Mangel bleibt es grün`, gut.due.neuZuPruefen.length === 0 && gut.due.mangel.ort.size === 0 && gut.due.mangel.einheit.size === 0);
  const buch = (l) => JSON.stringify(PX.buildPruefbuch(x.spec, { org, sites: [site], units: [unit], inspections: l.meta, openDefects: [] }));
  check(`${a}: Prüfbuch (Excel) schreibt „nicht erfasst“, sonst nicht`, buch(alt).includes('nicht erfasst') && !buch(gut).includes('nicht erfasst'));

  const { buildReportHtml } = await lade(`src/${a}/report.ts`);
  const mangel = { id: 'm9', title: 'Alter Mangel', description: null, severity: x.cfg.severities[0].id, status: 'resolved', created_at: tag(20), resolved_at: tag(19), resolver_name: null, resolution_note: null, reporter_name: null, photo_urls: [], resolution_photo_urls: [], [x.cfg.cols.unitFk]: 't1' };
  const html = (l) => buildReportHtml(org, site, l.bericht, [mangel], [unit], 'Dezember 2026', true, l.offen);
  const satz = O.altePruefungText(x.cfg);
  check(`${a}: Bericht nennt den Satz und behauptet nicht „alle behoben“`, html(alt).includes(satz) && !html(alt).includes('alle behoben'));
  check(`${a}: Bericht sonst wie bisher`, !html(gut).includes(satz) && html(gut).includes('alle behoben'));
  check(`${a}: einzelne Prüfung zeigt „nicht erfasst“ statt „keine“`, quelle(`src/${a}/pages/InspectionDetail.tsx`).includes('<GemeldeteAnzahl zahl={') && !quelle(`src/${a}/pages/InspectionDetail.tsx`).includes("'keine'"));
}

console.log('[5] „Vor Ort“');
for (const [a, x] of Object.entries(APPS)) {
  const { cfg } = x;
  const teil = x.ortsModus ? 's1' : 't1';
  const m = (id, vor, mehr = {}) => ({ id, unitId: teil, type: cfg.dueKind, startedAt: tag(vor), canceled: false, ...mehr });
  const wartend = (id, liste, maengel) => ({
    inspection: { id, [x.siteFk]: 's1', [x.teilFk]: teil, type: cfg.dueKind, started_at: tag(0), checklist: liste },
    defects: maengel.map((d) => ({ row: { id: d, [x.siteFk]: 's1', [cfg.cols.unitFk]: x.ortsModus ? null : 't1', severity: cfg.defaultSeverity, [cfg.cols.blocked]: false } })),
  });
  const stand = (meta, pending = [], openDefects = []) => D.vorOrtStand(cfg, { meta, openDefects }, pending);
  const altStand = stand([m('p1', 3, { ohneEintrag: true })]);
  const neu = stand([m('p1', 3, { ohneEintrag: true })], [wartend('p2', { a: 'ok' }, [])]);
  const rotWartend = stand([m('p1', 3)], [wartend('p2', ROT, ['m1'])]);
  const doppelt = stand([m('p2', 0, { ohneEintrag: true })], [wartend('p2', ROT, ['m1'])], [{ id: 'm1', siteId: 's1', unitId: x.ortsModus ? null : 't1', severity: cfg.defaultSeverity, blocked: false }]);
  check(`${a}: nie erfasst → „Mangel offen“; wartende neue Prüfung hebt es auf`, altStand.mangel.get(teil)?.alt === true && neu.mangel.size === 0);
  check(`${a}: Mangel der wartenden Prüfung zählt sofort, auch ohne Netz, und nie doppelt`, rotWartend.mangel.get(teil)?.alt === false && rotWartend.offen.length === 1 && doppelt.offen.length === 1 && doppelt.mangel.get(teil)?.alt === false, doppelt.offen);
  check(`${a}: gemerkter Stand von früher (ohne Kennung) → kein Grün`, stand([m(undefined, 3)]).gruenErlaubt === false && altStand.gruenErlaubt === true);
}

console.log('[6] Kennung');
const I = '3f2a9c10-1b2c-4d3e-8f40-a1b2c3d4e5f6';
const ids = Object.values(APPS).flatMap((x) => (x.cfg.checklist ?? []).map((c) => ROWS.mangelIdFuer(I, c.id)));
check('gültige UUID (Version 4), gleiche Eingabe → gleiche Kennung', ids.every((i) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(i)) && ROWS.mangelIdFuer(I, 'feet') === ROWS.mangelIdFuer(I, 'feet'));
check('je Punkt und je Prüfung verschieden, nie die Kennung der Prüfung',
  Object.values(APPS).every((x) => new Set((x.cfg.checklist ?? []).map((c) => ROWS.mangelIdFuer(I, c.id))).size === (x.cfg.checklist ?? []).length) && !ids.includes(I) && ROWS.mangelIdFuer(I, 'feet') !== ROWS.mangelIdFuer(I.replace('3f2a', '4f2a'), 'feet'));

console.log('[7] GerüstDex: neu seit der letzten Fachprüfung');
const g = (id, wann, mehr = {}) => ({ id, siteId: 's1', retired: false, createdAt: wann, ...mehr });
const letzte = new Map([['s1', '2026-12-10T09:00:00']]);
const neuIds = (liste, l = letzte) => [...DUE.neuSeitPruefung(liste, l).einheiten].join(' ');
check('am Tag danach neu, am selben Tag und davor nicht', neuIds([g('a', '2026-12-11T00:10:00'), g('b', '2026-12-10T23:50:00'), g('c', '2026-12-01T08:00:00')]) === 'a');
check('abgebaute und Baustellen ohne Fachprüfung zählen nicht', neuIds([g('a', '2026-12-12T08:00:00', { retired: true })]) === '' && neuIds([g('a', '2026-12-12T08:00:00')], new Map()) === '');
check('nur GerüstDex nutzt die Regel', Object.entries(APPS).filter(([, x]) => x.cfg.neuSeit).map(([a]) => a).join() === 'geruestdex');
ende();
