// HebeDex je Land des Betriebs (src/hebedex/types.ts, berichtAngaben.ts, exportLists.ts, report.ts):
//   [1] Frist: DE, AT, CH und ohne Land wie bisher; andere Länder je nach Teil-Typ, Rissprüfung dort ohne Termin
//   [2] Termin aus dem Prüfplan (Großbritannien) geht vor — überall derselbe Tag
//   [3] Angaben für den Bericht zählen nie als Messung
//   [4] Bericht und Excel: Pflichtangaben nur in Großbritannien und Irland
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/hebedex-laender.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const Uhr = Date;
const JETZT = new Uhr(2027, 2, 15, 10, 30).getTime();
globalThis.Date = class extends Uhr {
  constructor(...a) {
    if (a.length) super(...a);
    else super(JETZT);
  }
  static now() {
    return JETZT;
  }
};

const T = await lade('src/hebedex/types.ts');
const V = await lade('src/hebedex/vorOrt.ts');
const X = await lade('src/hebedex/exportLists.ts');
const B = await lade('src/hebedex/berichtAngaben.ts');
const R = await lade('src/hebedex/report.ts');
const D = await lade('src/pruefen/due.ts');
const A = await lade('src/pruefen/abstand.ts');
const Z = await lade('src/pruefen/rows.ts');
const PX = await lade('src/lib/pruefExport.ts');
const { hebedexDue } = await lade('src/duechecks/hebedex.ts');
const cfg = V.HEBEDEX_VOR_ORT;
const tag = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : null);
const ARTEN = T.ITEM_KINDS.map((k) => k.id);
const ANSCHLAG = ['chain', 'webbing_sling', 'round_sling', 'wire_rope', 'shackle', 'hook', 'beam', 'clamp'];

console.log('[1] Frist');
const last = new Date(2026, 9, 31, 9, 15); // 31.10.2026
const OHNE = [undefined, null, '', 'DE', 'CH'];
check('DE, CH und ohne Land: alle Typen 12 Monate', OHNE.every((l) => ARTEN.every((k) => tag(T.nextExpertDate(last, l, k)) === '2027-10-31')));
check('AT: 15 Monate, längstens 31.12. des Folgejahres', ARTEN.every((k) => tag(T.nextExpertDate(last, 'AT', k)) === '2027-12-31' && tag(T.nextExpertDate(new Date(2026, 1, 28, 8), 'AT', k)) === '2027-05-28'));
const SOLL = {
  GB: [ANSCHLAG, '2027-04-30'], IE: [ANSCHLAG, '2027-04-30'], BE: [ANSCHLAG, '2027-01-31'], RO: [ANSCHLAG, '2026-11-30'],
  IT: [['chain', 'wire_rope'], '2027-01-31'], HU: [['wire_rope'], '2027-04-30'],
};
for (const [land, [arten, soll]] of Object.entries(SOLL))
  check(`${land}: ${arten.length} Typen mit eigener Frist, übrige 12 Monate`, ARTEN.every((k) => tag(T.nextExpertDate(last, land, k)) === (arten.includes(k) ? soll : '2027-10-31')));
check('übrige Länder: 12 Monate', ['FR', 'NL', 'DK', 'SE', 'NO', 'FI', 'PL', 'CZ', 'BG', 'LI', 'XX'].every((l) => ARTEN.every((k) => tag(T.nextExpertDate(last, l, k)) === '2027-10-31')));
check('unbekannter Typ zählt wie „Sonstiges“', tag(T.nextExpertDate(last, 'GB', 'neu')) === '2027-10-31');
const kette = { kind: 'chain', build_year: '2020', created_at: '2024-01-01T00:00:00Z' };
check('Rissprüfung: DE, AT, CH und ohne Land mit Termin', [undefined, null, 'DE', 'AT', 'CH'].every((l) => T.crackDue(kette, undefined, l)?.state === 'overdue') && T.crackDue(kette, undefined)?.state === 'overdue');
check('Rissprüfung: andere Länder ohne Termin', ['GB', 'IE', 'IT', 'LI', 'FR'].every((l) => T.crackDue(kette, undefined, l) === undefined && V.rissFrist(kette, () => undefined, { land: l }) === null));
const vor = (n) => new Date(2027, 2, 15 - n, 12).toISOString();
check('„bald fällig“: DE ab 30 Tagen', T.expertDue(vor(336), 'DE', 'chain').state === 'soon' && T.expertDue(vor(334), 'DE', 'chain').state === 'ok');
check('„bald fällig“ bei monatlicher Frist erst in der zweiten Hälfte', T.expertDue(vor(2), 'RO', 'chain').state === 'ok' && T.expertDue(vor(20), 'RO', 'chain').state === 'soon');

console.log('[2] Prüfplan');
const org = (land) => ({ id: 'o', name: 'Muster Ltd', address: null, land });
const site = { id: 's', name: 'Halle', address: 'Weg 1', active: true, operator_name: null, operator_contact: null, notes: null, lat: null, lng: null, org_id: 'o', created_at: '' };
const teil = (id, kind) => ({ id, org_id: 'o', site_id: 's', name: id, kind, wll_kg: 1000, length_m: null, nominal_mm: '10', rope_kind: null, manufacturer: null, serial_no: null, build_year: '2025', color: null, notes: null, retired: false, retired_at: null, retire_reason: null, is_demo: false, created_at: '2025-01-01T00:00:00Z' });
const pr = (id, item, n, m = {}, mehr = {}) => ({ id, org_id: 'o', site_id: 's', item_id: item, type: 'expert', started_at: vor(n), lat: null, lng: null, gps_accuracy_m: null, checklist: {}, measurements: m, notes: null, performed_by: 'u', inspector_name: 'P. Muster', canceled: false, cancel_reason: null, canceled_at: null, created_at: vor(n), photo_urls: [], ...mehr });
const teile = [teil('plan', 'chain'), teil('alt', 'chain'), teil('storno', 'chain'), teil('frei', 'hook')];
const pruefungen = [
  pr('p1', 'plan', 20, { 'bericht.naechste': '2027-03-20' }),
  pr('p2', 'alt', 90, { 'bericht.naechste': '2027-03-01' }), pr('p3', 'alt', 10),
  pr('p4', 'storno', 5, { 'bericht.naechste': '2027-03-16' }, { canceled: true }), pr('p5', 'storno', 30),
  pr('p6', 'frei', 200),
];
const stand = (land) => new Map(PX.dueOverview(X.HEBEDEX_EXPORT, { org: org(land), sites: [site], units: teile, inspections: pruefungen, openDefects: [] }).rows.map((r) => [r.id, tag(r.stand.main.dueAt)]));
const gb = stand('GB');
check('GB: Termin aus dem Plan der jüngsten gültigen Prüfung', gb.get('plan') === '2027-03-20', [...gb]);
check('GB: neuere Prüfung ohne Plan → 6 Monate', gb.get('alt') === tag(new Date(2027, 8, 5)), gb.get('alt'));
check('GB: stornierte Prüfung zählt nicht', gb.get('storno') === '2027-08-13', gb.get('storno'));
check('GB: ohne Plan 6 Monate', gb.get('frei') === '2027-02-27', gb.get('frei'));
check('DE: ein Plan ändert nichts', [...stand('DE')].every(([id, d]) => d === tag(T.nextExpertDate(new Date(pruefungen.filter((p) => p.item_id === id && !p.canceled).map((p) => p.started_at).sort().pop()), 'DE', 'chain'))));
// „Vor Ort“ rechnet über dueDate mit der Stammdaten-Zeile samt Plan
const meta = pruefungen.map((p) => ({ unitId: p.item_id, type: p.type, startedAt: p.started_at, canceled: p.canceled, plan: D.planTermin(p.measurements) }));
const plan = D.planByUnit(meta, 'expert');
const juengste = D.lastDueByUnit(meta, 'expert');
const regel = A.fristRegel(cfg, org('GB'));
check('„Vor Ort“ nennt denselben Tag wie die Übersicht', teile.every((t) => tag(D.dueInfo(juengste.get(t.id), 365, 30, regel, D.zeileMitPlan(t, plan.get(t.id))).dueAt) === gb.get(t.id)));
check('Standort-Seite nennt denselben Tag', teile.every((t) => tag(T.expertDue(juengste.get(t.id), 'GB', t.kind, plan.get(t.id)).dueAt) === gb.get(t.id)));
const gelesen = [];
const start = async (land) => (await hebedexDue(client({ org: [org(land)], site: [site], lifting_item: teile, inspection: pruefungen }, gelesen))).items.map((i) => i.id);
check('Startseite GB: nur der Haken nach 200 Tagen', (await start('GB')).join() === 'frei:Wiederkehrende Prüfung', await start('GB'));
gelesen.length = 0;
check('Startseite DE: nichts fällig', (await start('DE')).length === 0);
check('DE: Messwerte werden für die Fälligkeit nicht geladen', gelesen.length > 0 && !gelesen.some((c) => c.includes('measurements')), gelesen);
check('Plan nur außerhalb von DE, AT, CH', ![undefined, null, '', 'DE', 'AT', 'CH'].some((land) => A.mitPlan(cfg, { land })) && A.mitPlan(cfg, { land: 'GB' }) && !A.mitPlan({}, { land: 'GB' }));
check('kein gültiges Datum → kein Plan', ['', 'erste', '2027-02-30', '31.12.2027', 5, null].every((v) => D.planTermin({ 'bericht.naechste': v }) === undefined) && D.planTermin(null) === undefined);

console.log('[3] Messwerte');
const nurBericht = { 'bericht.anlass': 'monate6', 'bericht.sicher': 'ja' };
check('nur Angaben für den Bericht: keine Messung', Z.letzteMessung([{ measurements: nurBericht }]) === undefined && T.measureResult(teile[0], nurBericht) === undefined);
check('ältere Messung wird gefunden, ohne „bericht.…“', JSON.stringify(Z.letzteMessung([{ measurements: nurBericht }, { measurements: {} }, { measurements: { d1: '9,5', 'bericht.anlass': 'monate6' } }])) === '{"d1":"9,5"}');

console.log('[4] Bericht und Excel');
const voll = { 'bericht.anlass': 'monate6', 'bericht.vorige': '2026-08-12', 'bericht.sicher': 'ja', 'bericht.auftraggeber': 'Kunde Ltd\nStreet 1', 'bericht.anschrift': 'Yard 2', 'bericht.arbeit': 'angestellt', 'bericht.qualifikation': 'LEEA <TEAM>' };
const bericht = (land, m, mehr = {}, defects = []) => R.buildReportHtml(org(land), site, [pr('i', 'plan', 20, m, mehr)], defects, teile, 'Zeitraum');
const ohneBlock = (h) => !/Angaben zu den Prüfungen|nicht angegeben|Anlass der Prüfung/.test(h);
check('DE, AT, CH, FR, ohne Land: kein Kasten', ['DE', 'AT', 'CH', 'FR', null].every((l) => ohneBlock(bericht(l, voll))));
const g = bericht('GB', voll);
check('GB: alle Angaben, nichts fehlt, voller Rechtssatz', g.includes('Regelmäßige Prüfung, alle 6 Monate') && g.includes('12.08.2026') && g.includes('Das Teil kann sicher benutzt werden') && g.includes('Kunde Ltd<br>Street 1') && g.includes('Muster Ltd<br>Yard 2') && !g.includes('nicht angegeben') && g.includes('regulation 10 (reports and defects)'));
check('GB: nächste Prüfung nach 6 Monaten', g.includes('<b>Nächste Prüfung spätestens am</b></td><td>23.08.2027'));
check('Text der Nutzer wird maskiert', g.includes('LEEA &lt;TEAM&gt;') && !g.includes('<TEAM>'));
const leer = bericht('GB', {});
check('GB ohne Angaben: „nicht angegeben“ und kein voller Rechtssatz', (leer.match(/nicht angegeben/g) ?? []).length === 6 && leer.includes('nicht bestätigt') && !leer.includes('regulation 10 (reports'), leer.match(/nicht angegeben/g)?.length);
const ie = bericht('IE', { ...voll, 'bericht.anlass': 'regelmaessig', 'bericht.vorige': '' });
check('IE: vorige Prüfung unbekannt, nicht zugängliche Teile, ohne „sicher“', ie.includes('unbekannt') && ie.includes('Teile, die nicht zugänglich waren') && !ie.includes('Sicher zu benutzen') && ie.includes('Part E (information to be contained in the report)'));
const mangel = bericht('GB', { ...voll, 'bericht.gefahr': 'spaeter', 'bericht.bis': '2027-04-01', 'bericht.reparatur': 'Haken ersetzen' }, { checklist: { hooks: 'defect' } });
check('GB mit Mangel: Gefahr mit Datum und Reparatur', mangel.includes('spätestens am: 01.04.2027') && mangel.includes('Haken ersetzen') && mangel.includes('regulation 10 (reports'));
check('GB mit Mangel ohne Angabe dazu: Lücke', !bericht('GB', voll, { checklist: { hooks: 'defect' } }).includes('regulation 10 (reports'));
check('storniert, Sichtkontrolle und Zurrmittel: kein Kasten', ohneBlock(bericht('GB', voll, { canceled: true })) && ohneBlock(bericht('GB', voll, { type: 'visual' })) && B.angabenLand('GB', { type: 'expert' }, 'lashing_strap') === null);
const liste = (land) => X.inspectionSheets({ org: org(land), sites: [site], units: teile, inspections: [pr('i', 'plan', 20, voll)], period: { from: '2026-01-01', to: '2027-12-31' }, siteId: null, type: null })[0];
const spalten = (land) => liste(land).columns.map((c) => c.header);
check('Excel-Liste: Spalte nur in GB und IE', ['GB', 'IE'].every((l) => spalten(l).includes('Angaben für den Bericht')) && ['DE', 'AT', 'CH', 'FR', null].every((l) => !spalten(l).includes('Angaben für den Bericht')));
check('Excel-Liste: gleich viele Werte wie Spalten', ['DE', 'GB', 'IE', 'FR'].every((l) => liste(l).rows.every((r) => r.length === liste(l).columns.length)));
const buch = (land) => X.pruefbuchSheets({ org: org(land), sites: [site], units: teile, inspections: pruefungen, openDefects: [] });
const info = (land, was) => buch(land).find((b) => b.name === 'Info').rows.find((r) => r[0]?.v === was)?.[1];
check('Prüfbuch: Rissprüfung nur in DE, AT, CH', ['DE', 'AT', 'CH'].every((l) => buch(l)[0].columns.some((c) => c.header === 'Rissprüfung') && info(l, 'Rissprüfung')) && ['GB', 'FR', 'LI'].every((l) => !buch(l)[0].columns.some((c) => /Riss/.test(c.header)) && !info(l, 'Rissprüfung')));
check('Prüfbuch: gleich viele Werte wie Spalten', ['DE', 'GB', 'FR'].every((l) => buch(l)[0].rows.every((r) => r.length === buch(l)[0].columns.length)));
check('Prüfbuch GB nennt die Frist', /alle 6 Monate \(Anschlag- und Lastaufnahmemittel\), sonst alle 12 Monate ab der letzten gültigen Prüfung dieser Art, mit Prüfplan zum Termin aus dem Plan;/.test(info('GB', 'Frist')), info('GB', 'Frist'));
check('Prüfbuch: Vorausschau, in Rumänien mit kurzer Frist', /in den nächsten 30 Tagen \(bei der kürzeren Frist 15\)\./.test(info('RO', 'Frist')) && ['DE', 'AT', 'GB', 'FR'].every((l) => /in den nächsten 30 Tagen\./.test(info(l, 'Frist'))), info('RO', 'Frist'));
check('Prüfbuch IT nennt die Typen', /alle 3 Monate \(Rundstahlkette, Drahtseil\), sonst alle 12 Monate ab/.test(info('IT', 'Frist')), info('IT', 'Frist'));

console.log('Seiten');
check('Prüfung im Einzelnen zeigt die Angaben', quelle('src/hebedex/pages/InspectionDetail.tsx').includes('angabenZeilen(land, i, { mangel: hatMangel(i, defects), kind: item?.kind, betrieb: org?.org.name })'));
for (const f of ['Overview', 'Sites', 'SiteDetail']) check(`${f}: lädt den Prüfplan-Termin mit`, quelle(`src/hebedex/pages/${f}.tsx`).includes('fetchInspectionMeta(client, plan)'));
ende();

/** Kleiner Nachbau der Abfragen; merkt sich die geladenen Spalten der Prüfungen */
function client(tabellen, spaltenLog) {
  return {
    from(tabelle) {
      const filter = [];
      const ordnung = [];
      let von = 0;
      let bis = Infinity;
      const zeilen = () => {
        const z = (tabellen[tabelle] ?? []).filter((r) => filter.every((f) => f(r)));
        z.sort((a, b) => { for (const [c, auf] of ordnung) if (a[c] !== b[c]) return (a[c] < b[c] ? -1 : 1) * (auf ? 1 : -1); return 0; });
        return structuredClone(z.slice(von, bis + 1));
      };
      const b = {
        select: (c) => (tabelle === 'inspection' && spaltenLog.push(c), b),
        eq: (c, v) => (filter.push((z) => z[c] === v), b),
        in: (c, l) => (filter.push((z) => l.includes(z[c])), b),
        gte: (c, v) => (filter.push((z) => z[c] >= v), b),
        lt: (c, v) => (filter.push((z) => z[c] < v), b),
        order: (c, o = {}) => (ordnung.push([c, o.ascending !== false]), b),
        limit: (n) => ((bis = von + n - 1), b),
        range: (a, e) => ((von = a), (bis = e), b),
        maybeSingle: async () => ({ data: zeilen()[0] ?? null, error: null }),
        then: (ok, nein) => Promise.resolve().then(() => ({ data: zeilen(), error: null })).then(ok, nein),
      };
      return b;
    },
  };
}
