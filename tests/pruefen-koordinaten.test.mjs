// Neue Adresse → alte Koordinaten verwerfen (Qualitätsrunde 01.12.2026), wie die Apps (SiteFormScreen) und ObjektDex
// (q-business 6dc28c4): Vorher behielt ein im Dashboard umgezogener Ort seine alten Koordinaten — der GPS-Abstand im
// Prüfnachweis zeigte dann den alten Ort. Ohne Koordinaten zeigt der Nachweis keinen Abstand statt eines falschen.
//   Aufruf:  node tests/pruefen-koordinaten.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const G = await lade('src/lib/nurGeaendert.ts');
check('Adresse im Diff → lat/lng = null', JSON.stringify(G.koordinatenBeiNeuerAdresse({ address: 'Neu 1' })) === '{"address":"Neu 1","lat":null,"lng":null}');
check('ohne Adressänderung bleiben Koordinaten unberührt', JSON.stringify(G.koordinatenBeiNeuerAdresse({ name: 'X' })) === '{"name":"X"}');
const L = await lade('src/leiterdex/api.ts');
const ort = { id: 's1', org_id: 'o1', name: 'Werkstatt', address: 'Industriestraße 4', lat: 47.1, lng: 15.4, operator_name: null, operator_contact: null, notes: null, active: true, created_at: 'x' };
const eingabe = (adresse) => ({ name: 'Werkstatt', address: adresse, operator_name: null, operator_contact: null, notes: null, active: true });
const sb = fakeClient({ site: [structuredClone(ort)] });
await L.saveSite(sb, 'o1', eingabe('Industriestraße 4'), ort);
check('gleiche Adresse: Koordinaten bleiben', sb.tabellen.site[0].lat === 47.1 && sb.calls.length === 0);
await L.saveSite(sb, 'o1', eingabe('Hafenweg 3, 12345 Musterstadt'), ort);
check('neue Adresse: Koordinaten verworfen', sb.tabellen.site[0].lat === null && sb.tabellen.site[0].lng === null && sb.tabellen.site[0].address.startsWith('Hafenweg'), sb.tabellen.site[0]);
for (const a of ['leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'hebedex', 'geruestdex', 'regaldex', 'spieldex']) {
  check(`${a}: Ort speichern verwirft Koordinaten bei neuer Adresse + Hinweis am Feld`, /koordinatenBeiNeuerAdresse\(geaenderteSpalten\(existing, (siteRow|warehouseRow|playgroundRow)\(/.test(quelle(`src/${a}/api.ts`)) && quelle(`src/${a}/dialogs.tsx`).includes('Koordinaten (für den Abstand im Nachweis)'));
}
ende();
