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

console.log('Teil 3 — PDF hält, was es verspricht (Änderungsprotokoll, Pausen)');
const REP = await lade('src/tourdex/report.ts');
const basis = { updated_at: '', vehicle_id: 'v1', start_address: 'Werkstraße 7', end_address: 'Birkenweg 3', distance_km: 7.3, category: 'business', purpose: 'Kunde Huber', confirmed: true, manual: false, canceled: false, cancel_reason: null, canceled_at: null, odometer_end_km: null };
const ohne = { ...basis, id: 'a', start_time: '2026-11-24T07:00:00.000Z', end_time: '2026-11-24T07:20:00.000Z' };
const mit = {
  ...basis,
  id: 'b',
  start_time: '2026-11-25T07:00:00.000Z',
  end_time: '2026-11-25T08:10:00.000Z',
  pauses: [{ from: '2026-11-25T07:30:00.000Z', to: '2026-11-25T07:45:00.000Z' }],
  edits: [
    { at: '2026-11-26T09:12:00.000Z', changes: [{ field: 'category', from: 'private', to: 'business' }, { field: 'purpose', from: undefined, to: 'Kunde Huber' }] },
    { at: '2026-11-26T09:20:00.000Z', changes: [{ field: 'mergedTrip', from: '2026-11-25T07:45:00.000Z|2026-11-25T08:10:00.000Z|4.2' }] },
  ],
};
const fz = { id: 'v1', name: 'Firmenwagen', type: 'car', initialOdometerKm: null };
const html = REP.buildFahrtenbuchHtml('chef@muster.example', fz, [ohne, mit], 'November 2026');
check('Versprechen „Änderungen werden protokolliert“ steht drin …', html.includes('Nachträgliche Änderungen werden mit Zeitstempel protokolliert'));
check('… und der Änderungsnachweis wird gedruckt', html.includes('Änderungsnachweis (nachträglich bearbeitete Fahrten *)'));
check('Änderung lesbar: Art Privat → Geschäftlich', /Art: Privat → Geschäftlich/.test(html), html.slice(html.indexOf('Änderungsnachweis'), html.indexOf('Änderungsnachweis') + 600));
check('Verbundene Fahrt mit Zeitraum und km', /Verbunden mit Folgefahrt: 25\.11\.2026, [0-9:]+ Uhr – [0-9:]+ Uhr, 4,2 km/.test(html));
// Seit 24.12.2026 wie die App: kein „zeitnah“ (von Hand Nachgetragenes ist es nicht), Schlusssatz, lesbare Werte
check('Kasten behauptet nicht mehr „zeitnah“', !/zeitnah/.test(html) && /Die Fahrten wurden\s+erfasst \(GPS-gestützt bzw\. manuell, je Eintrag gekennzeichnet\)/.test(html));
check('Schlusssatz der App: vor Abgabe beim Finanzamt prüfen', html.includes('Bitte Einträge vor Abgabe beim Finanzamt prüfen.'));
{
  const um = { ...basis, id: 'c', start_time: '2026-11-27T07:00:00.000Z', end_time: '2026-11-27T07:20:00.000Z', edits: [{ at: '2026-11-28T09:00:00.000Z', changes: [{ field: 'vehicleId', from: 'v2', to: 'v1' }, { field: 'distanceKm', from: '7.3', to: '1207.5' }, { field: 'odometerEndKm', from: undefined, to: '45210' }] }] };
  const h = REP.buildFahrtenbuchHtml('chef@muster.example', fz, [um], 'November 2026', [], [fz, { id: 'v2', name: 'Transporter Blau' }]);
  check('Änderungsnachweis: Fahrzeug mit Namen, nie die interne Kennung', h.includes('Fahrzeug: Transporter Blau → Firmenwagen') && !/Fahrzeug: v2|→ v1/.test(h));
  check('Änderungsnachweis: Strecke und Zählerstand als Zahl mit km', h.includes('Strecke: 7,3 km → 1.207,5 km') && h.includes('km-Stand Ende: — → 45.210 km'));
  const weg = REP.buildFahrtenbuchHtml('chef@muster.example', fz, [um], 'November 2026');
  check('… gelöschtes Fahrzeug: Klartext statt Kennung', weg.includes('Fahrzeug: (Fahrzeug nicht mehr vorhanden) → Firmenwagen'));
}
check('Pause unter der Uhrzeit', /Pause [0-9]{2}:[0-9]{2} Uhr – [0-9]{2}:[0-9]{2} Uhr/.test(html));
check('Sternchen an der bearbeiteten Fahrt', html.includes('25.11.2026 *'));
const html2 = REP.buildFahrtenbuchHtml('chef@muster.example', fz, [ohne], 'November 2026');
check('ohne Änderungen kein leerer Nachweis-Block', !html2.includes('Änderungsnachweis'));
const apiQ = quelle('src/tourdex/api.ts');
check('PDF-Abfrage lädt edits und pauses (nicht den GPS-Pfad)', /fetchTripsForReport[\s\S]{0,700}edits:data->edits, pauses:data->pauses/.test(apiQ) && !/fetchTripsForReport[\s\S]{0,700}data->path/.test(apiQ));

ende();
