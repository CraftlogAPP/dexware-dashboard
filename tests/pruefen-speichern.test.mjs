// Orts-Prüf-Apps im Dashboard (Qualitätsrunde 01.12.2026): Standort/Einheit bearbeiten schickt nur geänderte Spalten.
// Vorher schrieb ein Upsert die ganze Zeile aus dem Stand beim Öffnen des Formulars: Hatte die App die Einheit inzwischen
// ausgesondert (retired), nahm das Speichern im Dashboard sie wieder in Betrieb — ohne Gratis-Grenze. Gleiches für
// einen in der App pausierten Ort (active).
//   Aufruf:  node tests/pruefen-speichern.test.mjs     (Speicher-Nachbau, kein Server)
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const G = await lade('src/lib/nurGeaendert.ts');
check('geaenderteSpalten ignoriert id/org_id/created_at', JSON.stringify(G.geaenderteSpalten({ id: 1, name: 'a' }, { id: 2, org_id: 3, created_at: 4, name: 'a' })) === '{}');

console.log('LeiterDex — Leiter');
const L = await lade('src/leiterdex/api.ts');
const geladen = { id: 'l1', org_id: 'o1', site_id: 's1', name: 'L-06', category: 'stehleiter', material: 'holz', manufacturer: null, purchase_year: null, length_m: null, rung_count: null, notes: null, retired: false, created_at: 'x' };
const sb = fakeClient({ ladder: [{ ...geladen, retired: true }] }); // in der App inzwischen ausgesondert
const form = { site_id: 's1', name: 'L-06 Malerecke', category: 'stehleiter', material: 'holz', manufacturer: null, purchase_year: null, length_m: null, rung_count: null, notes: null, retired: false };
await L.saveLadder(sb, 'o1', form, geladen);
check('Häkchen nicht geändert → bleibt ausgesondert', sb.tabellen.ladder[0].retired === true, sb.tabellen.ladder[0]);
check('Name ist geändert', sb.tabellen.ladder[0].name === 'L-06 Malerecke');
check('Update nur mit „name“', JSON.stringify(Object.keys(sb.calls.at(-1).nutzlast)) === '["name"]', sb.calls.at(-1).nutzlast);
await L.saveLadder(sb, 'o1', { ...form, name: 'L-06 Malerecke', retired: true }, geladen);
check('Häkchen bewusst gesetzt → wird gesendet', sb.calls.at(-1).nutzlast.retired === true);
const n = sb.calls.length;
await L.saveLadder(sb, 'o1', { ...form, name: 'L-06' }, geladen);
check('nichts geändert → kein Schreibaufruf', sb.calls.length === n);

console.log('LeiterDex — Standort');
const ort = { id: 's1', org_id: 'o1', name: 'Werkstatt', address: 'Industriestraße 4', lat: 47.1, lng: 15.4, operator_name: null, operator_contact: null, notes: null, active: true, created_at: 'x' };
const sbS = fakeClient({ site: [{ ...ort, active: false }] }); // in der App pausiert
await L.saveSite(sbS, 'o1', { name: 'Werkstatt Nord', address: 'Industriestraße 4', operator_name: null, operator_contact: null, notes: null, active: true }, ort);
check('„aktiv“ nicht geändert → bleibt pausiert', sbS.tabellen.site[0].active === false, sbS.tabellen.site[0]);

console.log('HebeDex — Aussondern mit Zeitpunkt');
const H = await lade('src/hebedex/api.ts');
const teil = { id: 't1', org_id: 'o1', site_id: 's1', name: 'Kette 8 mm', kind: 'kette', wll_kg: 2000, length_m: null, nominal_mm: null, rope_kind: null, manufacturer: null, serial_no: null, build_year: null, color: null, notes: null, retired: true, retired_at: '2026-11-20T10:00:00.000Z', retire_reason: 'Verschleiß', is_demo: false, created_at: 'x' };
const sbH = fakeClient({ lifting_item: [structuredClone(teil)] });
await H.saveItem(sbH, 'o1', { site_id: 's1', name: 'Kette 8 mm rot', kind: 'kette', wll_kg: 2000, length_m: null, nominal_mm: null, rope_kind: null, manufacturer: null, serial_no: null, build_year: null, color: null, notes: null, retired: true, retire_reason: 'Verschleiß' }, teil);
check('Aussonder-Zeitpunkt bleibt unverändert', sbH.tabellen.lifting_item[0].retired_at === '2026-11-20T10:00:00.000Z' && !('retired_at' in sbH.calls.at(-1).nutzlast));

for (const a of ['leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'hebedex', 'geruestdex', 'regaldex', 'spieldex']) {
  const q = quelle(`src/${a}/api.ts`);
  check(`${a}: Ort und Einheit speichern nur Geändertes`, (q.match(/geaenderteSpalten\(existing, /g) ?? []).length === 2 && !/\.upsert\([a-zA-Z]+\(orgId, input, existing\)\)/.test(q));
}
ende();
