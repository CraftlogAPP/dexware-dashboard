// TourDex im Dashboard: geschlossene Form des Fahrtenbuchs (GoBD) wie in der App —
//   • eine bestätigte Fahrt lässt sich im Formular nicht mehr „entbestätigen“ (kein Häkchen, api hält sie fest)
//   • löschen geht nur bei unbestätigten Fahrten; hat die App inzwischen bestätigt, verweigert der Löschweg und nennt Storno
//   • das PDF verspricht das Änderungsprotokoll nur, wenn es die Änderungen auch druckt (siehe Teil 3)
//   Aufruf:  node tests/tourdex-fahrtenbuch.test.mjs   (Speicher-Nachbau, kein Server)
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const R = await lade('src/tourdex/tripRules.ts');
const API = await lade('src/tourdex/api.ts');

console.log('Teil 1 — Regeln');
check('bestätigt bleibt bestätigt (Formular schickt nein)', R.naechsteBestaetigung(true, false) === true);
check('unbestätigt → bestätigt erlaubt', R.naechsteBestaetigung(false, true) === true);
check('unbestätigt bleibt unbestätigt', R.naechsteBestaetigung(undefined, false) === false);
check('Löschen: unbestätigt ja', R.darfLoeschen({ confirmed: false }) && R.darfLoeschen({}));
check('Löschen: bestätigt nein', !R.darfLoeschen({ confirmed: true }));
check('Löschen: unbekannte Fahrt nein', !R.darfLoeschen(null));

console.log('Teil 2 — Wege im Speicher-Nachbau');
const fahrt = (id, confirmed) => ({
  user_id: 'u1',
  collection: 'trips',
  item_id: id,
  deleted: false,
  data: { id, confirmed, startTime: '2026-11-30T07:00:00.000Z', endTime: '2026-11-30T07:20:00.000Z', vehicleId: 'v1', distanceKm: 7.3, category: 'business', start: { latitude: 47.1, longitude: 15.4, address: 'A' }, end: { latitude: 47.2, longitude: 15.5, address: 'B' } },
});
const sb = fakeClient({ sync_items: [fahrt('t1', true), fahrt('t2', false)] });
const eingabe = { vehicleId: 'v1', startTime: '2026-11-30T07:00:00.000Z', endTime: '2026-11-30T07:25:00.000Z', startAddress: 'A', endAddress: 'B', distanceKm: 7.5, category: 'business', purpose: 'Kunde', confirmed: false };
await API.updateTripFull(sb, 't1', eingabe);
const t1 = sb.tabellen.sync_items.find((z) => z.item_id === 't1');
check('Bearbeiten mit confirmed:false lässt bestätigte Fahrt bestätigt', t1.data.confirmed === true, t1.data);
check('Bearbeiten schreibt Änderungsprotokoll (edits)', Array.isArray(t1.data.edits) && t1.data.edits.length === 1, t1.data.edits);
let fehler = null;
try {
  await API.deleteTrip(sb, 'u1', 't1');
} catch (e) {
  fehler = e;
}
check('Löschen einer bestätigten Fahrt wird verweigert', fehler && /stornieren/.test(fehler.message), fehler?.message);
check('… und die Fahrt ist noch da', sb.tabellen.sync_items.find((z) => z.item_id === 't1').deleted === false);
await API.deleteTrip(sb, 'u1', 't2');
const t2 = sb.tabellen.sync_items.find((z) => z.item_id === 't2');
check('Löschen einer unbestätigten Fahrt setzt Grabstein (deleted, data leer)', t2.deleted === true && Object.keys(t2.data).length === 0, t2);
// App bestätigt zwischen Laden der Liste und Klick: Liste glaubt „unbestätigt“, Server weiß es besser
const sb2 = fakeClient({ sync_items: [fahrt('t3', true)] });
fehler = null;
try {
  await API.deleteTrip(sb2, 'u1', 't3');
} catch (e) {
  fehler = e;
}
check('Inzwischen in der App bestätigt → kein Löschen', !!fehler && sb2.tabellen.sync_items[0].deleted === false);

console.log('Teil 2b — Formular');
const dlg = quelle('src/tourdex/dialogs.tsx');
check('Häkchen „Bestätigt“ nur bei unbestätigter Fahrt', /if \(existing && !existing\.confirmed\) \{\s*fields\.push\(\{\s*key: 'confirmed'/.test(dlg));
check('Speichern hält eine Bestätigung fest', dlg.includes('confirmed: existing.confirmed || v.confirmed === true'));

ende();
