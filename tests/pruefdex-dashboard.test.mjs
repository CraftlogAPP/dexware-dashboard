// PrüfDex im Dashboard (Qualitätsrunde 01.12.2026, sicherheitsrelevant) — Speicher-Nachbau, kein Server:
//   Teil 1  Büro-Prüfung: „nicht bestanden“ macht das Gerät sofort fällig wie die App (nextDueDate), Ergebnis folgt
//           den Eingaben (Sichtprüfung n. i. O. / Messwert über Grenzwert → nicht bestanden), kein Zukunftsdatum
//   Teil 2  Gerät bearbeiten schickt nur Geändertes — die Frist aus einer neueren App-Prüfung bleibt stehen
//   Aufruf:  node tests/pruefdex-dashboard.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const D = await lade('src/pruefdex/vorOrt/dguv.ts');
const API = await lade('src/pruefdex/api.ts');
const G = await lade('src/lib/nurGeaendert.ts');

console.log('Teil 1 — Frist und Ergebnis wie die App');
check('nicht bestanden → sofort fällig (Prüfdatum)', D.nextDueDate('failed', '2026-11-30', 6) === '2026-11-30');
check('bestanden → Prüfdatum + Intervall', D.nextDueDate('passed', '2026-11-30', 6) === '2027-05-30');
check('Sichtprüfung mit einem n. i. O. = auffällig', D.anyVisualFail({ gehaeuse: true, leitung: false }));
check('Isolationswiderstand 0,1 MΩ bei SK I = Grenzwert verletzt', D.anyMeasurementFail({ isolationswiderstand: '0,1' }, 'I'));
check('0,5 MΩ bei SK I (Heizelemente): nicht verletzt, Büro-Formular fragt vor „Bestanden“ nach',
  !D.anyMeasurementFail({ isolationswiderstand: '0,5' }, 'I') && D.anyMeasurementSelbst({ isolationswiderstand: '0,5' }, 'I') &&
    /else if \(result === 'passed' && anyMeasurementSelbst\(measurements, sk\)\) \{[\s\S]{0,200}?if \(!window\.confirm\(/.test(quelle('src/pruefdex/dialogs.tsx')));
const dlg = quelle('src/pruefdex/dialogs.tsx');
const insp = dlg.slice(dlg.indexOf('export function InspectionDialog'));
check('Büro-Dialog: nicht bestanden → next_due_date = Prüfdatum', /result === 'failed'\s*\? inspectedAt/.test(insp));
check('Büro-Dialog: auffällige Eingaben setzen „nicht bestanden“ (mit Rückfrage)', /anyVisualFail\(checks\) \|\| anyMeasurementFail\(/.test(insp) && /result = 'failed';/.test(insp));
check('Büro-Dialog: kein Prüfdatum in der Zukunft', /inspectedAt > todayISO\(\)/.test(insp));
check('Büro-Dialog: Frist bei bestanden über nextDueDate der App-Regeln', /nextDueDate\('passed', inspectedAt, device\.interval_months\)/.test(insp));

console.log('Teil 2 — Gerät bearbeiten');
const geladen = { id: 'g1', org_id: 'o1', name: 'Bohrmaschine', device_type: null, qr_code: 'A-17', manufacturer: null, serial_number: null, protection_class: 'I', customer_id: 'k1', location_note: null, interval_months: 6, next_due_date: '2026-06-01', created_at: 'x' };
const formular = { customer_id: 'k1', qr_code: 'A-17', name: 'Bohrmaschine Bosch', device_type: null, manufacturer: null, serial_number: null, protection_class: 'I', location_note: null, interval_months: 6, next_due_date: '2026-06-01' };
const sb = fakeClient({ device: [{ ...geladen, next_due_date: '2026-11-30' }] }); // inzwischen nicht bestanden in der App
await API.saveDevice(sb, 'o1', G.nurGeaendert(geladen, formular), geladen);
check('Frist aus der App bleibt (2026-11-30)', sb.tabellen.device[0].next_due_date === '2026-11-30', sb.tabellen.device[0]);
check('Name geändert', sb.tabellen.device[0].name === 'Bohrmaschine Bosch');
check('Update statt Upsert der ganzen Zeile', sb.calls.at(-1).aktion === 'update' && !('next_due_date' in sb.calls.at(-1).nutzlast));
const n = sb.calls.length;
await API.saveDevice(sb, 'o1', {}, geladen);
check('nichts geändert → kein Schreibaufruf', sb.calls.length === n);
const sb2 = fakeClient({ device: [] });
await API.saveDevice(sb2, 'o1', formular);
check('neues Gerät wird weiter vollständig angelegt', sb2.tabellen.device.length === 1 && sb2.tabellen.device[0].org_id === 'o1');
check('Geräte-Dialog nutzt nurGeaendert', /nurGeaendert\(device as unknown as Record<string, unknown>, input\)/.test(dlg));

ende();
