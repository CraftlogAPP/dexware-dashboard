// Dashboard-Listen der Prüf-Apps (src/pruefen/ortsStand.ts, DashListen.tsx): Stand je Ort aus derselben Rechnung wie die
// Übersicht (mit den Beispieldaten aller 8 Apps), Reihenfolge, Suche, Mängel nach Schwere, Ergebnis-Abzeichen — und dass
// jede App die gemeinsamen Bausteine benutzt.
//   Aufruf:  node tests/pruef-listen.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const S = await lade('src/pruefen/ortsStand.ts');
const PX = await lade('src/lib/pruefExport.ts');
const C = await lade('src/dev/beispiel/client.ts');
const orgApi = await lade('src/lib/orgApi.ts');

console.log('Zählen je Ort');
const st = S.ortsStaende([
  { siteId: 'a', state: 'ok' },
  { siteId: 'a', state: 'soon' },
  { siteId: 'a', state: 'overdue' },
  { siteId: 'a', state: 'never' },
  { siteId: 'b', state: 'ok' },
  { siteId: 'c', state: 'soon' },
  { siteId: 'c', state: 'blocked' },
]);
check('überfällig vor nie geprüft vor bald', st('a').stufe === 'overdue' && st('a').nie === 1 && st('a').bald === 1 && st('a').ok === 1, st('a'));
check('alles in Ordnung', st('b').stufe === 'ok');
check('gesperrt geht vor', st('c').stufe === 'blocked' && st('c').gesperrt === 1);
check('unbekannter Ort: nichts zu prüfen', st('x').stufe === null && st('x').ok === 0);
S.ortsStaende([{ siteId: 'x', state: 'ok' }]);
check('Leerwert bleibt leer (nicht verändert)', st('x').ok === 0);

console.log('Reihenfolge');
const ort = (id, name, active = true) => ({ id, name, active, address: null, operator_name: null });
const liste = [ort('z', 'Zentrale', false), ort('l', 'Leer'), ort('b', 'Büro'), ort('c', 'Keller'), ort('a', 'Werk 10'), ort('a2', 'Werk 2')];
const st2 = S.ortsStaende([{ siteId: 'a', state: 'overdue' }, { siteId: 'a2', state: 'overdue' }, { siteId: 'b', state: 'ok' }, { siteId: 'c', state: 'blocked' }]);
const reihe = [...liste].sort(S.ortsReihenfolge(st2)).map((o) => o.name).join(' | ');
check('gesperrt, überfällig (Werk 2 vor Werk 10), in Ordnung, ohne Bestand, stillgelegt', reihe === 'Keller | Werk 2 | Werk 10 | Büro | Leer | Zentrale', reihe);

console.log('Suche');
check('Groß/klein, Umlautpunkte und Reihenfolge egal', S.sucheTrifft('sud lager', 'Lager Süd', 'Hafenstraße 3'));
check('ß = ss', S.sucheTrifft('hafenstrasse', 'Lager Süd', 'Hafenstraße 3'));
check('leere Suche trifft alles, leere Angaben stören nicht', S.sucheTrifft('  ', null, undefined, 'x') && S.sucheTrifft('', null));
check('alle Wörter müssen vorkommen', !S.sucheTrifft('lager nord', 'Lager Süd'));

console.log('Mängel');
const m = (id, severity, status, tag) => ({ id, severity, status, created_at: `2026-12-${tag}T08:00:00Z` });
const stufen = [{ id: 'green' }, { id: 'amber' }, { id: 'red' }];
const sortiert = [m('1', 'green', 'open', '20'), m('2', 'red', 'resolved', '21'), m('3', 'red', 'open', '01'), m('4', 'amber', 'open', '02'), m('5', 'amber', 'open', '10'), m('6', 'green', 'resolved', '22')]
  .sort(S.maengelReihenfolge(stufen))
  .map((x) => x.id)
  .join('');
check('offen vor behoben, Rot zuerst, darin das Neueste; Behobenes nach Datum', sortiert === '354162', sortiert);

console.log('Gesperrte Einheiten');
const cols = { cols: { blocked: 'item_blocked', unitFk: 'item_id' }, severities: stufen, labels: {} };
const sperre = S.gesperrteEinheiten(cols, [{ item_id: 'a', item_blocked: true }, { item_id: 'b', item_blocked: false }, { item_id: null, item_blocked: true }]);
check('nur mit Sperr-Vermerk und Einheit', sperre.size === 1 && sperre.has('a'), [...sperre]);

console.log('Offener Mangel je Einheit (zweites Abzeichen neben „in Betrieb“)');
const mangel = S.mangelJeEinheit(cols, [
  { item_id: 'a', severity: 'green' },
  { item_id: 'b', severity: 'green' },
  { item_id: 'b', severity: 'amber' },
  { item_id: 'c', severity: 'red' },
  { item_id: 'c', severity: 'green' },
  { item_id: null, severity: 'red' },
], ['d', 'a']);
const kurz = [...mangel].map(([id, m]) => `${id}:${m.stufe}${m.alt ? '!' : ''}`).join(' ');
check('nur Grün → „Grün“, sonst „offen“, Reihenfolge egal, ohne Einheit nichts; nie erfasst geht vor', kurz === 'a:offen! b:offen c:offen d:offen!', kurz);
for (const [app, offen, leicht] of [['leiterdex', 'Mangel offen', 'Mangel offen (Grün)'], ['regaldex', 'Schaden offen', 'Schaden offen (Grün)'], ['spieldex', 'Mangel offen', 'Mangel offen (Gering)']]) {
  const cfg = (await lade(`src/${app}/vorOrt.ts`))[`${app.toUpperCase()}_VOR_ORT`];
  check(`Wortlaut wie in App und Prüfbericht: ${offen}, ${leicht}`, S.mangelSchild(cfg, 'offen') === offen && S.mangelSchild(cfg, 'gruen') === leicht, S.mangelSchild(cfg, 'gruen'));
}

console.log('Filter');
check('„fällig“ zählt überfällig und nie geprüft', S.ortPasst('faellig', st('a'), 0) && !S.ortPasst('faellig', st('b'), 9));
check('„offene Mängel“ aus der Zahl', S.ortPasst('maengel', st('b'), 1) && !S.ortPasst('maengel', st('b'), 0));

const APPS = {
  leiterdex: { units: 'fetchLadders', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  feuerdex: { units: 'fetchExtinguishers', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  gurtdex: { units: 'fetchItems', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  hebedex: { units: 'fetchItems', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  toredex: { units: 'fetchGates', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  geruestdex: { units: 'fetchScaffolds', offen: 'fetchDamages', seiten: ['Sites', 'SiteDetail', 'Defects'] },
  regaldex: { units: 'fetchRacks', orte: 'fetchWarehouses', offen: 'fetchDamages', seiten: ['Warehouses', 'WarehouseDetail', 'Damages'] },
  spieldex: { units: 'fetchEquipment', orte: 'fetchPlaygrounds', seiten: ['Playgrounds', 'PlaygroundDetail', 'Defects'] },
};
const stumm = console.info;
for (const [app, a] of Object.entries(APPS)) {
  console.log(app);
  const { daten } = await lade(`src/dev/beispiel/${app}.ts`);
  const api = await lade(`src/${app}/api.ts`);
  const spec = (await lade(`src/${app}/exportLists.ts`))[`${app.toUpperCase()}_EXPORT`];
  const labels = await lade(`src/${app}/labels.ts`);
  console.info = () => {};
  const sb = C.beispielClient(daten);
  const [ctx, sites, units, meta, open, insp] = await Promise.all([
    orgApi.fetchOrgContext(sb),
    api[a.orte ?? 'fetchSites'](sb),
    api[a.units](sb),
    api.fetchInspectionMeta(sb),
    api[a.offen ?? 'fetchDefects'](sb, { status: 'open' }),
    api.fetchInspections(sb, { limit: 200 }),
  ]);
  console.info = stumm;
  const due = PX.dueOverview(spec, { org: ctx.org, sites, units, inspections: meta, openDefects: open });
  const stand = S.ortsStaende(due.rows);
  const summe = (f) => sites.reduce((n, s) => n + f(stand(s.id)), 0);
  check(
    'Summe der Orte = Kacheln der Übersicht (fällig, bald, gesperrt, gesamt)',
    summe((s) => s.ueberfaellig + s.nie) === due.due && summe((s) => s.bald) === due.soon && summe((s) => s.gesperrt) === due.blocked && due.rows.length === due.total,
    [due.due, due.soon, due.blocked, due.total],
  );
  check('Fälligkeitsliste = alle Zeilen außer „in Ordnung“', due.list.length === due.rows.filter((r) => r.state !== 'ok').length);
  // Standort-Seite rechnet nur mit ihrem Ort — muss denselben Stand ergeben
  const gleich = sites.every((s) => {
    const eigene = PX.dueOverview(spec, {
      org: ctx.org,
      sites: [s],
      units: units.filter((u) => (u.site_id ?? u.warehouse_id ?? u.playground_id) === s.id),
      inspections: meta,
      openDefects: open.filter((d) => (d.site_id ?? d.warehouse_id ?? d.playground_id) === s.id),
    });
    return JSON.stringify(S.ortsStaende(eigene.rows)(s.id)) === JSON.stringify(stand(s.id));
  });
  check('Standort-Seite zeigt denselben Stand wie die Liste', gleich);
  const texte = insp.map((i) => S.ergebnisTeile(labels.checklistSummary(i.checklist, 'DE')));
  const mitMangel = insp.map((i) => Object.values(i.checklist ?? {}).includes('defect'));
  check('Ergebnis-Abzeichen passt zur Checkliste', texte.length > 0 && texte.every((t, i) => t.mangel === mitMangel[i] && (t.punkte !== '') === t.mangel), texte.length);

  const [orte, detail, maengel] = a.seiten.map((s) => quelle(`src/${app}/pages/${s}.tsx`));
  const ueb = quelle(`src/${app}/pages/Overview.tsx`);
  check('Orts-Liste, Übersicht und Standort-Seite nutzen die gemeinsamen Bausteine', orte.includes('<OrtsTabelle') && ueb.includes('<PruefKacheln') && ueb.includes('<DringendeMaengel') && detail.includes('<PruefstandKarte'));
  check('gesperrte Einheiten stehen auf der Standort-Seite nicht grün da', detail.includes('<EinheitStatus') && (app === 'hebedex' ? detail.includes('gesperrt={blocked}') : detail.includes('gesperrt={gesperrt.has(')));
  {
    const cfg = (await lade(`src/${app}/vorOrt.ts`))[`${app.toUpperCase()}_VOR_ORT`];
    const stufen = S.mangelJeEinheit(cfg, open);
    const fk = cfg.cols.unitFk;
    check('offener Mangel: jede betroffene Einheit hat eine Stufe', open.every((d) => !d[fk] || stufen.has(d[fk])) && open.some((d) => d[fk]), [...stufen]);
    check('Standort-Seite zeigt „Mangel offen“ in der Zeile', /<EinheitStatus[^>]*\bmangel=\{stand\.mangel\.einheit\.get\(\w+\.id\)\}/.test(detail));
  }
  check('„Bearbeiten“ nur für Inhaber und Verwalter', orte.includes('bearbeiten={verwaltet ? setEditing : undefined}'));
  check('Mängel: Schweres zuerst, am Handy ist der Mangel die Überschrift', maengel.includes('.sort(maengelReihenfolge(') && /<th className="titel">(Mangel|Schaden)<\/th>/.test(maengel));
  check('Ergebnis in allen drei Prüfungslisten als Abzeichen', [ueb, detail, quelle(`src/${app}/pages/Inspections.tsx`)].every((q) => q.includes('<Ergebnis text=')));
}

console.log('pruefdex');
const pd = await lade('src/pruefdex/exportLists.ts');
const gestern = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
const gefiltert = pd.filterByDue([{ id: 1, next_due_date: gestern, retired: false }, { id: 2, next_due_date: gestern, retired: true }, { id: 3, next_due_date: gestern, retired: false }], 'overdue', new Map([[3, { result: 'failed' }]]));
check('Filter „überfällig“ ohne ausgesonderte Geräte (wie die Kachel)', gefiltert.length === 1 && gefiltert[0].id === 1);
// Prüflisten-PDF: Kopfzeile nennt nur, was es gibt; „keine überfällig“ nie neben einem nicht bestandenen Gerät
const { buildReportHtml: pruefliste } = await lade('src/pruefdex/report.ts');
const inTagen = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const geraet = (name, frist, lastResult) => ({ device: { id: name, name, next_due_date: inTagen(frist), interval_months: 12, protection_class: 'I' }, lastInspectedAt: inTagen(-30), lastResult });
const kopf = (...rows) => pruefliste({ name: 'Muster GmbH' }, null, rows).match(/Geräte: [^<]*/)[0];
const gut = geraet('Lampe', 200, 'passed');
const alt = geraet('Trommel', -10, 'passed');
const durch = geraet('Schleifer', -21, 'failed'); // vor drei Wochen durchgefallen, Frist genauso alt
check('Prüfliste: alles gut → „keine überfällig“', kopf(gut) === 'Geräte: 1 · keine überfällig', kopf(gut));
check('Prüfliste: durchgefallen mit alter Frist → nur „1 NICHT BESTANDEN“', kopf(gut, durch) === 'Geräte: 2 · 1 NICHT BESTANDEN', kopf(gut, durch));
check('Prüfliste: dazu ein überfälliges', kopf(gut, durch, alt) === 'Geräte: 3 · 1 NICHT BESTANDEN · 1 ÜBERFÄLLIG', kopf(gut, durch, alt));
const nie = { device: { ...gut.device, name: 'Neu', next_due_date: null }, lastInspectedAt: null, lastResult: null };
check('Prüfliste: nie geprüfte werden genannt, dann auch kein „keine überfällig“', kopf(nie, nie) === 'Geräte: 2 · 2 ungeprüft' && kopf(gut, durch, alt, nie) === 'Geräte: 4 · 1 NICHT BESTANDEN · 1 ÜBERFÄLLIG · 1 ungeprüft', [kopf(nie, nie), kopf(gut, durch, alt, nie)]);
check('Geräteliste (Excel) ohne „rechtssicher“', !/rechtssicher/i.test(quelle('src/pruefdex/exportLists.ts')));
check('Prüfliste: nur überfällig', kopf(gut, alt) === 'Geräte: 2 · 1 ÜBERFÄLLIG', kopf(gut, alt));
const geraete = quelle('src/pruefdex/pages/Devices.tsx');
check('Geräte: Suche gilt für Tabelle und Excel', geraete.includes('filterByDue(allDevices, due, letzte).filter((d) => gesucht(d, custNames))') && geraete.includes('devices.filter((d) => gesucht(d, new Map('));
ende();
