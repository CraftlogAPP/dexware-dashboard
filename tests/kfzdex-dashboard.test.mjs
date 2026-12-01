// KfzDex im Dashboard (Qualitätsrunde 01.12.2026) — Speicher-Nachbau, kein Server:
//   Teil 1  Bearbeiten schickt nur Geändertes: ein altes Formular setzt last_uvv / last_check nicht zurück
//   Teil 2  Löschen: nur der Inhaber; verweigert der Server still (RLS, 0 Zeilen), kommt eine klare Meldung
//   Teil 3  UVV im Büro: nichts vorbelegt, Ergebnis aus der Checkliste wie App/„Vor Ort“, kein Datum in der Zukunft
//   Aufruf:  node tests/kfzdex-dashboard.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const G = await lade('src/lib/nurGeaendert.ts');
const API = await lade('src/kfzdex/api.ts');

console.log('Teil 1 — nur Geändertes');
check('leer = null = undefined', G.gleich('', null) && G.gleich(undefined, null));
check('Zahl und Text gleich', G.gleich(6, '6'));
check('geänderter Wert erkannt', !G.gleich('2025-12-01', '2026-11-30'));
const geladen = { id: 'v1', plate: 'W-12345X', name: 'Sprinter', type: 'transporter', first_registration: null, last_uvv: '2025-12-01' };
const formular = { plate: 'W-12345X', name: 'Sprinter Bau', type: 'transporter', first_registration: null, last_uvv: '2025-12-01' };
const diff = G.nurGeaendert(geladen, formular);
check('nur „name“ geändert', JSON.stringify(diff) === JSON.stringify({ name: 'Sprinter Bau' }), diff);
const sb = fakeClient({ vehicle: [{ ...geladen, last_uvv: '2026-11-30' }] }); // inzwischen neue UVV in der App
await API.updateVehicle(sb, 'v1', diff);
check('last_uvv aus der App bleibt (2026-11-30)', sb.tabellen.vehicle[0].last_uvv === '2026-11-30', sb.tabellen.vehicle[0]);
check('Name ist geändert', sb.tabellen.vehicle[0].name === 'Sprinter Bau');
const vorher = sb.calls.length;
await API.updateVehicle(sb, 'v1', {});
check('nichts geändert → kein Schreibaufruf', sb.calls.length === vorher);
const sbD = fakeClient({ driver: [{ id: 'd1', name: 'A. Huber', license_classes: 'B', check_interval_months: 6, last_check: '2026-11-28', active: true }] });
await API.updateDriver(sbD, 'd1', G.nurGeaendert({ name: 'A. Huber', license_classes: 'B', check_interval_months: 6, last_check: '2026-05-01', active: true }, { name: 'A. Huber', license_classes: 'B, BE', check_interval_months: 6, last_check: '2026-05-01', active: true }));
check('Fahrer: last_check aus der App bleibt', sbD.tabellen.driver[0].last_check === '2026-11-28' && sbD.tabellen.driver[0].license_classes === 'B, BE', sbD.tabellen.driver[0]);
const dlg = quelle('src/kfzdex/dialogs.tsx');
check('Fahrzeug-Formular nutzt nurGeaendert', /updateVehicle\(client, vehicle\.id, nurGeaendert\(/.test(dlg));
check('Fahrer-Formular nutzt nurGeaendert', /updateDriver\(client, driver\.id, nurGeaendert\(/.test(dlg));

console.log('Teil 2 — Löschen nur Inhaber');
// RLS-Nachbau wie Migration 0005: Mitglied darf nicht löschen → PostgREST löscht still 0 Zeilen
const mitglied = fakeClient({ vehicle: [{ id: 'v1' }], driver: [{ id: 'd1' }] }, { darfSchreiben: (_t, _z, art) => art !== 'delete' });
let f1 = null;
try { await API.deleteVehicle(mitglied, 'v1'); } catch (e) { f1 = e; }
check('Mitglied: Fahrzeug bleibt, klare Meldung', mitglied.tabellen.vehicle.length === 1 && /nur der Inhaber/.test(f1?.message ?? ''), f1?.message);
let f2 = null;
try { await API.deleteDriver(mitglied, 'd1'); } catch (e) { f2 = e; }
check('Mitglied: Fahrer bleibt, klare Meldung', mitglied.tabellen.driver.length === 1 && /nur der Inhaber/.test(f2?.message ?? ''), f2?.message);
const inhaber = fakeClient({ vehicle: [{ id: 'v1' }], driver: [{ id: 'd1' }] });
await API.deleteVehicle(inhaber, 'v1');
await API.deleteDriver(inhaber, 'd1');
check('Inhaber: beides gelöscht, keine Meldung', inhaber.tabellen.vehicle.length === 0 && inhaber.tabellen.driver.length === 0);
for (const seite of ['VehicleDetail', 'DriverDetail']) {
  const q = quelle(`src/kfzdex/pages/${seite}.tsx`);
  check(`${seite}: Löschen-Knopf nur für Inhaber`, /const isOwner = useOrg\(\)\.data\?\.role === 'owner';/.test(q) && /\{isOwner && \(\s*<button/.test(q));
}

console.log('Teil 3 — UVV im Büro');
const dlg3 = quelle('src/kfzdex/dialogs.tsx');
const uvv = dlg3.slice(dlg3.indexOf('export function UvvDialog'), dlg3.indexOf('export function DriverDialog'));
check('kein vorbelegtes Ergebnis-Feld mehr', !/key: 'result'/.test(uvv) && !/result: 'bestanden'/.test(uvv));
check('Checkliste startet leer (nichts abgehakt)', /\[`chk_\$\{item\.id\}`, false\]/.test(uvv) && !/\[`chk_\$\{item\.id\}`, true\]/.test(uvv));
check('Ergebnis aus der Checkliste über buildUvvRow (= App/„Vor Ort“)', /buildUvvRow\(\{/.test(uvv) && /result: row\.result/.test(uvv));
check('Prüfdatum nicht in der Zukunft', /date > todayIso\(\)/.test(uvv));
check('Rückfrage vor dem Versiegeln', /window\.confirm\(/.test(uvv) && /versiegelt/.test(uvv));
const R = await lade('src/kfzdex/vorOrt/rows.ts');
const ids = ['a', 'b'];
check('Regel: alles abgehakt = bestanden', R.uvvResult(ids, { a: true, b: true }, '') === 'bestanden');
check('Regel: Haken fehlt + Text = Mängel', R.uvvResult(ids, { a: true, b: false }, 'Bremse') === 'maengel');
check('Regel: Haken fehlt ohne Text = nicht bestanden', R.uvvResult(ids, { a: true }, '') === 'nicht_bestanden');

ende();
