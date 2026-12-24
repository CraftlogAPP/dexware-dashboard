// PrüfDex-Büro-Dialoge wie die App: Geräte-ID leer = automatisch „PD-…“ (DeviceFormScreen saveNow) und im Betrieb
// eindeutig (findDeviceByQR, Groß/klein egal); Prüfdialog mit Qualifikation, im Protokoll „Name (Qualifikation)“
// (lib/qualification.ts), Vorschlag aus den gemerkten Angaben des Nutzers.
//   Aufruf:  node tests/pruefdex-dialoge.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';
import { appOrdner, deTexte } from './app-stand.mjs';

const P = await lade('src/pruefdex/pruefer.ts');
const API = await lade('src/pruefdex/api.ts');

const id = '3f2a9c1e-0000-4000-8000-00000abc12de';
check('leer → „PD-“ + letzte 5 Zeichen groß', P.geraeteId('  ', id) === 'PD-C12DE');
check('eingetragen → getrimmt übernommen', P.geraeteId(' E-0815 ', id) === 'E-0815');
check('Qualifikation angehängt', P.inspectorWithQualification('Max Muster', 'Elektrofachkraft') === 'Max Muster (Elektrofachkraft)');
check('nicht doppelt angehängt', P.inspectorWithQualification('Max Muster (EFK)', 'EFK') === 'Max Muster (EFK)');
check('ohne Name keine Qualifikation allein', P.inspectorWithQualification('', 'EFK') === '');
const z = P.splitInspector('Max Muster (Elektrofachkraft)');
check('zerlegen fürs Bearbeiten', z.name === 'Max Muster' && z.qualification === 'Elektrofachkraft');
check('ohne Klammer: nur Name', JSON.stringify(P.splitInspector('Max')) === '{"name":"Max","qualification":""}');
check('% und _ maskiert (nur exakte ID)', P.exaktMuster('PD_0%1') === 'PD\\_0\\%1');

const tab = { device: [{ id: 'd1', name: 'Bohrmaschine', qr_code: 'E-0815' }, { id: 'd2', name: 'Kabeltrommel', qr_code: 'PDX01' }] };
const sb = fakeClient(tab);
check('findDeviceByQR: Groß/klein egal', (await API.findDeviceByQR(sb, 'e-0815'))?.id === 'd1');
check('findDeviceByQR: „PD_01“ trifft nicht „PDX01“', (await API.findDeviceByQR(sb, 'PD_01')) === null);
check('Meldung wie die App', /Geräte-ID schon vergeben: „E-0815“ gehört bereits zu „Bohrmaschine“\. Bitte eine andere ID wählen oder das Feld leer lassen\./.test(P.idVergebenText('E-0815', 'Bohrmaschine')));

await API.saveDevice(sb, 'org1', { customer_id: null, qr_code: 'PD-AAAAA', name: 'Neu', device_type: null, manufacturer: null, serial_number: null, protection_class: null, location_note: null, interval_months: 6, next_due_date: null }, undefined, 'fest-id-aaaaa');
check('neues Gerät bekommt die feste id des Dialogs', tab.device.some((d) => d.id === 'fest-id-aaaaa' && d.qr_code === 'PD-AAAAA'));

const APP = `${appOrdner('PruefDex')}/mobile/src`;
if (existsSync(APP)) {
  const form = readFileSync(`${APP}/screens/DeviceFormScreen.tsx`, 'utf8');
  check('App: leere ID → PD- + letzte 5', form.includes('d.qrCode.trim() || `PD-${d.id.slice(-5).toUpperCase()}`'));
  check('App: Meldung „schon vergeben“', form.includes("t('geraete.gehoertBereitsBitteAndere'") && /Bitte eine andere ID wählen oder das Feld leer lassen\.$/.test(deTexte(APP)['geraete.gehoertBereitsBitteAndere'] ?? ''));
  const q = readFileSync(`${APP}/lib/qualification.ts`, 'utf8');
  check('App: splitInspector wortgleich', q.includes(String.raw`const m = /^(.*\S)\s*\(([^()]+)\)$/.exec(s);`));
}
const dlg = quelle('src/pruefdex/dialogs.tsx');
check('Geräte-Dialog: ID prüfen vor dem Speichern', /const qr = geraeteId\(v\.qr_code, geraetId\);\s*const clash = await findDeviceByQR\(client, qr\);\s*if \(clash && clash\.id !== geraetId\)/.test(dlg));
check('Geräte-Dialog: Feld „Geräte-ID / QR-Code“, leer = automatisch', dlg.includes("label: 'Geräte-ID / QR-Code', placeholder: 'leer = automatisch'"));
check('Prüfdialog: Feld Qualifikation', dlg.includes("key: 'qualification', label: 'Qualifikation (optional, erscheint im Protokoll)'"));
check('Prüfdialog: speichert „Name (Qualifikation)“', dlg.includes('inspector_name: orNull(inspectorWithQualification(s(v.inspector_name), s(v.qualification))),'));
check('Prüfdialog: merkt Name + Qualifikation je Nutzer', dlg.includes("setPrefs('pruefdex', userId, { name: s(v.inspector_name).trim(), qualification: s(v.qualification).trim() })"));
ende();
