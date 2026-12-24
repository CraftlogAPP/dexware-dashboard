// Objektlisten hin und zurück (WinterDex und ObjektDex, alle Sprachen): Vorlage und Export in Sprache A, gelesen mit der
// Oberfläche in Sprache B, ergibt Feld für Feld dieselben Objekte wie auf Deutsch. Verglichen wird das fertige Objekt, nicht
// nur die Zuordnung: Eine Spalte, die der Import nicht erkennt, fällt sonst still weg (24.12.2026: Koordinaten und
// „Ansprechpartner vor Ort“ in ObjektDex; Nachnamen der Fahrer in KfzDex).
//   node tests/objektlisten-rundweg.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, WURZEL } from './q-helfer.mjs';

const K = await lade('src/i18n/index.ts');
await lade('src/i18n/de/od.ts');
await lade('src/i18n/de/wd.ts');
const IO = await lade('src/winterdex/importObjects.ts');
const EX = await lade('src/winterdex/exportLists.ts');
const OD = await lade('src/objektdex/importObjekte.ts');
const TI = await lade('src/lib/tableImport.ts');

const I18N = path.join(WURZEL, 'src/i18n');
const SPRACHEN = ['de', ...readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name)];
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))))]));
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : { ...WB.en, ...WB[s] });

// ------------------------------------------------------------------------------------------------ Listen schreiben
const tabelle = (kopf, zeile) => ({ rows: [kopf, zeile.map((z) => String(z ?? ''))], lines: [1, 2] });
const ZEITEN = ['05:01-21:01', '05:02-21:02', '05:03-21:03'];
const OBJEKT = {
  id: '1', name: 'NAME', address: 'Weg 1, 8020 Graz', customer_name: 'KUNDE', customer_contact: 'KONTAKT', areas: 'FLAECHEN', notes: 'NOTIZ',
  duty_times: { mo_fr: ZEITEN[0], sa: ZEITEN[1], so: ZEITEN[2] }, active: true, lat: 47.070712, lng: 15.439512, created_at: '2026-01-01T08:00:00Z',
};
const wdVorlage = () => tabelle([...IO.TEMPLATE_HEADER], ['NAME', 'Weg', '1', '8020', 'Graz', 'KUNDE', 'KONTAKT', 'FLAECHEN', 'NOTIZ', ...ZEITEN]);
const wdExport = () => {
  const blatt = EX.propertySheets({ id: 'o', name: 'B', land: 'AT' }, [OBJEKT])[0];
  return tabelle(blatt.columns.map((c) => c.header), blatt.rows[0]);
};
const odVorlage = () => tabelle([...OD.VORLAGE_SPALTEN], ['NAME', 'Weg', '1', '8020', 'Graz', 'KUNDE', 'KONTAKT', 'VORORT', 'FLAECHEN', 'NOTIZ']);

// ------------------------------------------------------------------------------------------------ Listen lesen
const liesWinterdex = (t) => {
  const l = IO.detectLayout(t, 'AT');
  return IO.buildPlan({ table: l.table, hasHeader: l.hasHeader, mapping: l.mapping, land: 'AT', existing: [] }).rows.map((r) => r.input);
};
// wie components/ImportWizard.tsx: Überschriften über adapter.kopf auf Deutsch, die Tabelle bleibt, wie sie ist
const liesObjektdex = (t) => {
  const l = TI.detectFieldLayout(OD.OD_FIELDS, { ...t, rows: t.rows.map((r) => r.map(OD.kopfDeutsch)) });
  // das Wort „Flächen: “ in der Notiz steht in der Sprache der Oberfläche
  return OD.planObjekte({ table: t, hasHeader: l.hasHeader, mapping: l.mapping, existing: [] }).rows.map((r) => r.payload && { ...r.payload, notes: r.payload.notes?.replace(/[^\n:]+: ?FLAECHEN/, '…: FLAECHEN') });
};

const WEGE = [
  ['WinterDex liest seine Vorlage', 'wdVorlage', liesWinterdex],
  ['WinterDex liest seine Objektliste', 'wdExport', liesWinterdex],
  ['ObjektDex liest seine Vorlage', 'odVorlage', liesObjektdex],
  ['ObjektDex liest die Objektliste aus WinterDex', 'wdExport', liesObjektdex],
];
const dateien = {};
for (const s of SPRACHEN) {
  auf(s);
  dateien[s] = { wdVorlage: wdVorlage(), wdExport: wdExport(), odVorlage: odVorlage() };
}
auf('de');
const soll = WEGE.map(([, datei, lies]) => lies(dateien.de[datei])[0]);

console.log('\n[1] Deutsch: jede Spalte kommt an');
for (const i of [0, 1]) {
  const o = soll[i];
  check(`${WEGE[i][0]}: Name, Adresse, Auftraggeber, Kontakt, Flächen, Notiz, drei Zeiten`, o.name === 'NAME' && o.address === 'Weg 1, 8020 Graz' && o.customer_name === 'KUNDE' && o.customer_contact === 'KONTAKT' && o.areas === 'FLAECHEN' && o.notes === 'NOTIZ' && [o.duty_times.mo_fr, o.duty_times.sa, o.duty_times.so].join() === ZEITEN.join(), o);
}
check(`${WEGE[2][0]}: auch Ansprechpartner vor Ort, Flächen in der Notiz`, soll[2].name === 'NAME' && soll[2].address === 'Weg 1, 8020 Graz' && soll[2].customer_name === 'KUNDE' && soll[2].customer_contact === 'KONTAKT' && soll[2].contact_person === 'VORORT' && /NOTIZ/.test(soll[2].notes) && /FLAECHEN/.test(soll[2].notes), soll[2]);
check(`${WEGE[3][0]}: auch die Koordinaten`, soll[3].lat === 47.070712 && soll[3].lng === 15.439512 && soll[3].customer_contact === 'KONTAKT' && /FLAECHEN/.test(soll[3].notes), soll[3]);

console.log('\n[2] Jede Sprache, gelesen mit jeder Oberfläche: dasselbe Objekt');
WEGE.forEach(([titel, datei, lies], i) => {
  const ab = [];
  for (const oberflaeche of SPRACHEN) {
    auf(oberflaeche);
    for (const von of SPRACHEN) {
      const ist = lies(dateien[von][datei])[0];
      const felder = Object.keys(soll[i]).filter((k) => JSON.stringify(ist?.[k]) !== JSON.stringify(soll[i][k]));
      if (felder.length) ab.push(`Liste ${von}, Oberfläche ${oberflaeche}: ${felder.join(', ')}`);
    }
  }
  auf('de');
  check(`${titel}: ${SPRACHEN.length} × ${SPRACHEN.length} Sprachen`, SPRACHEN.length === 14 && ab.length === 0, ab.slice(0, 12));
});

console.log('\n[3] Zwei Spalten heißen nie gleich');
{
  const { kopfForm } = await lade('src/i18n/spalten.ts');
  const doppelt = SPRACHEN.flatMap((s) => Object.entries(dateien[s]).flatMap(([d, t]) => t.rows[0].filter((h, i) => t.rows[0].findIndex((x) => kopfForm(x) === kopfForm(h)) !== i).map((h) => `${s} ${d}: ${h}`)));
  check('in keiner Sprache, in keiner der drei Listen', doppelt.length === 0, doppelt);
}
ende();
