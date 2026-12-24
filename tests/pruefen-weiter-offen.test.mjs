// „Weiter offen aus früherer Zeit“ (24.12.2026, src/pruefen/weiterOffen.ts): Der Prüfbericht im Browser nahm nur Mängel aus dem
// Zeitraum. Ein älterer offener stand nirgends, und darüber konnte „alle behoben“ stehen. Hier je App: laden wie die Seite,
// Bericht bauen, nichts Falsches beruhigen.
//   Aufruf:  node tests/pruefen-weiter-offen.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const O = await lade('src/pruefen/ohneEintrag.ts');
const KOPF = 'Weiter offen aus früherer Zeit';
// je App das Wort für ein Teil, das es nicht mehr gibt (dasselbe wie wegText auf der Seite des Standorts)
const APPS = { leiterdex: 'ausgesondert', toredex: 'stillgelegt', feuerdex: 'ausgesondert', gurtdex: 'ausgesondert', hebedex: 'ausgesondert', geruestdex: 'abgebaut', regaldex: 'abgebaut', spieldex: 'abgebaut' };
const [VON, BIS] = [new Date(2026, 10, 1), new Date(2026, 10, 30)];
const org = { id: 'o', name: 'Muster', land: 'DE' };
const text = (html) => html.replace(/<style>[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

for (const [a, weg] of Object.entries(APPS)) {
  const cfg = (await lade(`src/${a}/vorOrt.ts`))[`${a.toUpperCase()}_VOR_ORT`];
  const api = await lade(`src/${a}/api.ts`);
  const { buildReportHtml } = await lade(`src/${a}/report.ts`);
  const ortFk = cfg.cols.siteFk ?? 'site_id';
  const ortsModus = cfg.mode === 'site';
  const maengelLaden = api.fetchDefectsForReport ?? api.fetchDamagesForReport;
  const site = { id: 's1', name: 'Werk', active: true, address: 'Weg 1', operator_name: null };
  const units = [['t1', false], ['t2', true]].map(([id, retired]) => ({ id, name: `Teil ${id}`, [ortFk]: 's1', retired, category: 'x', material: 'x', kind: 'chain', created_at: '2025-01-01T08:00:00Z' }));
  const mangel = (id, gemeldet, mehr = {}) => ({
    id, title: `Titel ${id}`, description: null, severity: cfg.severities[0].id, status: 'open', created_at: gemeldet, resolved_at: null, resolver_name: null,
    resolution_note: null, reporter_name: 'Kim', inspection_id: null, photo_urls: [], resolution_photo_urls: [], [ortFk]: 's1', [cfg.cols.unitFk]: 't1', ...mehr,
  });
  const pruefung = (id, wann, liste = { a: 'ok' }, teil = 't1', ort = 's1') => ({
    id, org_id: 'o', [ortFk]: ort, ...(ortsModus ? {} : { [cfg.cols.unitFk]: teil }), type: cfg.dueKind, started_at: wann, canceled: false, checklist: liste,
    notes: null, inspector_name: 'Kim', performed_by: 'u', created_at: wann, photo_urls: [],
  });
  const behoben = mangel('im', '2026-11-10T08:00:00Z', { status: 'resolved', resolved_at: '2026-11-12T08:00:00Z' });
  const server = (maengel, pruefungen = []) =>
    fakeClient({ [cfg.tables.defect]: maengel, [cfg.tables.inspection]: pruefungen, [cfg.tables.unit]: units, [cfg.tables.site]: [site] });
  const bericht = async (maengel, pruefungen = []) => {
    const sb = server(maengel, pruefungen);
    const offen = await api.fetchWeiterOffen?.(sb, 's1', VON, BIS);
    return text(buildReportHtml(org, site, await api.fetchInspectionsForReport(sb, 's1', VON, BIS), await maengelLaden(sb, 's1', VON, BIS), units, 'November 2026', true, offen));
  };
  const ab = (t) => (t.includes(KOPF) ? t.slice(t.indexOf(KOPF)) : '');

  const nichts = await bericht([behoben]);
  check(`${a}: nichts mehr offen → „(1, alle behoben)“ wie bisher, kein neuer Abschnitt`, nichts.includes('im Zeitraum (1, alle behoben)') && !nichts.includes(KOPF), nichts.slice(0, 300));

  const alt = await bericht([behoben, mangel('neuer', '2026-10-05T08:00:00Z'), mangel('aelter', '2026-08-03T08:00:00Z')]);
  check(`${a}: zwei ältere offene → Abschnitt mit beiden, ältester zuerst`, ab(alt).startsWith(`${KOPF} (2) Vor dem Zeitraum gemeldet und beim Erstellen dieses Berichts noch nicht behoben.`) && /Titel aelter[\s\S]*Titel neuer/.test(ab(alt)), alt.slice(0, 400));
  check(`${a}: … mit Tag der Meldung, Teil und „OFFEN“`, /03\.08\.2026/.test(ab(alt)) && ab(alt).includes('Teil t1') && ab(alt).includes('OFFEN'));
  check(`${a}: … und nicht „alle behoben“`, alt.includes('im Zeitraum (1)') && !alt.includes('alle behoben'));

  const nurAlt = await bericht([mangel('aelter', '2026-08-03T08:00:00Z')]);
  check(`${a}: nichts im Zeitraum, aber Älteres offen → der Abschnitt steht allein da`, ab(nurAlt).includes('Titel aelter') && !nurAlt.includes('im Zeitraum ('));

  const rand = await bericht([
    mangel('davor', new Date(VON.getTime() - 1000).toISOString()), mangel('ersterTag', VON.toISOString()),
    mangel('fremd', '2026-08-03T08:00:00Z', { [ortFk]: 's2' }), mangel('altBehoben', '2026-08-03T08:00:00Z', { status: 'resolved', resolved_at: '2026-08-05T08:00:00Z' }),
  ]);
  check(`${a}: Grenze: eine Sekunde davor im Abschnitt, der erste Tag in der Tabelle des Zeitraums`, ab(rand).includes('Titel davor') && !ab(rand).includes('Titel ersterTag') && rand.includes('im Zeitraum (1, davon 1 offen)'));
  check(`${a}: anderer Ort und längst Behobenes bleiben draußen`, !rand.includes('Titel fremd') && !rand.includes('Titel altBehoben'));

  const danach = await bericht([behoben, mangel('danach', '2026-12-05T08:00:00Z')]);
  check(`${a}: erst danach gemeldet und offen → kein Abschnitt, aber auch nicht „alle behoben“`, !danach.includes(KOPF) && !danach.includes('Titel danach') && danach.includes('im Zeitraum (1)'));

  const ohne = await bericht([behoben], [pruefung('p1', '2026-10-05T08:00:00Z', { a: 'ok', b: 'defect' })]);
  check(`${a}: ältere Prüfung mit „Mangel“ ohne Eintrag → steht im Abschnitt, nicht „alle behoben“`, ab(ohne).includes(O.altePruefungText(cfg)) && ab(ohne).includes('05.10.2026') && !ohne.includes('alle behoben'));
  const fremd = await bericht([behoben], [pruefung('p1', '2026-10-05T08:00:00Z', { b: 'defect' }, 't9', 's2')]);
  check(`${a}: … an einem anderen Ort ändert nichts`, fremd.includes('alle behoben') && !fremd.includes(KOPF));
  if (!ortsModus) {
    const altesTeil = await bericht([behoben], [pruefung('p1', '2026-10-05T08:00:00Z', { b: 'defect' }, 't2')]);
    check(`${a}: … an einem ausgemusterten Teil: keine Aufforderung zum Prüfen, aber auch nicht „alle behoben“`, !altesTeil.includes(KOPF) && !altesTeil.includes('alle behoben'));
  }
  const amTeil = { [cfg.cols.unitFk]: 't2' };
  const ausgemustert = await bericht([mangel('imZeitraum', '2026-11-05T08:00:00Z', amTeil), mangel('aelter', '2026-08-03T08:00:00Z', amTeil), mangel('amAnderen', '2026-08-04T08:00:00Z')]);
  check(`${a}: offener Mangel an einem Teil, das es nicht mehr gibt → bleibt stehen, daneben „${weg}“, in beiden Tabellen`,
    ab(ausgemustert).startsWith(`${KOPF} (2)`) && ausgemustert.split(`Teil t2 ${weg}`).length === 3 && ausgemustert.split(weg).length === 3, ausgemustert.slice(0, 600));
  check(`${a}: „${weg}“ heißt es auch auf der Seite des Standorts`, ['SiteDetail', 'WarehouseDetail', 'PlaygroundDetail'].some((s) => { try { return quelle(`src/${a}/pages/${s}.tsx`).includes(`wegText="${weg}"`); } catch { return false; } }));

  check(`${a}: ohne die Angabe behauptet der Bericht nichts`, !text(buildReportHtml(org, site, [], [behoben], units, 'November 2026')).includes('alle behoben'));
  for (const tabelle of [cfg.tables.defect, cfg.tables.inspection]) {
    const sb = server([behoben]);
    const { from } = sb;
    const kaputt = new Proxy({}, { get: (_, k) => (k === 'then' ? (res) => res({ data: null, error: { code: '57014', message: 'timeout' } }) : () => kaputt) });
    sb.from = (t) => (t === tabelle ? kaputt : from(t));
    const fehler = await Promise.resolve().then(() => api.fetchWeiterOffen(sb, 's1', VON, BIS)).then(() => null, (e) => e);
    check(`${a}: scheitert „${tabelle}“, gibt es einen Fehler statt eines beruhigenden Berichts`, fehler !== null && !(fehler instanceof TypeError), String(fehler));
  }
  const seite = quelle(`src/${a}/pages/Report.tsx`);
  check(`${a}: die Seite lädt es im selben Zug und gibt es weiter`, /pro, offen(?:, offeneMaengel)?\] = await Promise\.all\(\[[\s\S]{0,700}fetchWeiterOffen\(client, \w+Id, fromDate, toDate\),\n[\s\S]{0,300}?\]\);/.test(seite) && /\n {10}pro,\n {10}offen,\n(?: {10}offeneMaengel,\n)? {8}\);/.test(seite));
}

// Mehr als eine Seite (der Server liefert höchstens 1000 Zeilen je Abfrage)
{
  const { fetchWeiterOffen } = await lade('src/leiterdex/api.ts');
  const viele = Array.from({ length: 1200 }, (_, i) => ({ id: `m${i}`, site_id: 's1', status: 'open', created_at: '2026-08-03T08:00:00Z' }));
  const w = await fetchWeiterOffen?.(fakeClient({ defect: viele, inspection: [], ladder: [] }), 's1', VON, BIS);
  check('1200 ältere offene Mängel: alle da', w?.maengel.length === 1200, w?.maengel.length);
}

ende();
