// TourDex-Orte im Dashboard: Bei geänderter Adresse fragt das Formular nach dem Standort (24.12.2026, gleiche Regel wie die App,
// src/lib/ortStandort.ts). Vorher blieb der alte Standort still stehen, und die Kilometer passten nicht zur neuen Adresse.
//   Aufruf:  node tests/tourdex-orte.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const O = await lade('src/tourdex/ortStandort.ts');
const A = await lade('src/tourdex/api.ts');
const ort = { id: 'p1', label: 'Büro', type: 'work', address: 'Hauptstraße 1, 12345 Musterstadt', latitude: 50.1, longitude: 8.6, createdAt: 'x' };
const NEU = 'Hafenweg 3, 12345 Musterstadt';

check('andere Adresse: Frage erscheint', O.fragtNachStandort(ort, NEU));
check('gleiche Adresse, nur Leerzeichen oder Groß/Klein: keine Frage', !O.fragtNachStandort(ort, ort.address) && !O.fragtNachStandort(ort, ' hauptstraße  1,12345 MUSTERSTADT '));
check('Adresse geleert: keine Frage, der Standort bleibt (wie die App)', !O.fragtNachStandort(ort, '') && !O.fragtNachStandort(ort, undefined));
check('Ort ohne Standort (0/0) und neuer Ort: keine Frage', O.standortFrage({ ...ort, latitude: 0, longitude: 0 }).length === 0 && O.standortFrage('new').length === 0);
check('Ort bisher ohne Adresse, jetzt mit: Frage erscheint', O.fragtNachStandort({ ...ort, address: undefined }, NEU));

const [frage] = O.standortFrage(ort);
check('Pflichtfrage ohne Vorauswahl mit zwei Antworten', frage.required === true && frage.options.map((o) => o.value).join() === 'behalten,neu');
check('sichtbar erst nach einer Änderung der Adresse', frage.showIf({ address: ort.address }) === false && frage.showIf({ address: NEU }) === true);

const js = JSON.stringify;
check('behalten → Standort unangetastet', js(O.standortAenderung(ort, { address: NEU, standort: 'behalten' })) === '{}');
check('neu bestimmen → 0/0', js(O.standortAenderung(ort, { address: NEU, standort: 'neu' })) === '{"latitude":0,"longitude":0}');
check('neu gewählt, Adresse wieder zurückgestellt → Standort bleibt', js(O.standortAenderung(ort, { address: ort.address, standort: 'neu' })) === '{}');

const lauf = async (v) => {
  const sb = fakeClient({ sync_items: [{ user_id: 'u1', collection: 'places', item_id: 'p1', data: structuredClone(ort) }] });
  await A.updatePlace(sb, 'p1', { label: 'Büro', type: 'work', address: v.address, defaultCategory: undefined, ...O.standortAenderung(ort, v) });
  return sb.tabellen.sync_items[0].data;
};
const bleibt = await lauf({ address: NEU, standort: 'behalten' });
check('gespeichert mit „behalten“: neue Adresse, alter Standort, übrige Felder da', bleibt.address === NEU && bleibt.latitude === 50.1 && bleibt.longitude === 8.6 && bleibt.createdAt === 'x', bleibt);
const neu = await lauf({ address: NEU, standort: 'neu' });
check('gespeichert mit „neu bestimmen“: neue Adresse, kein Standort', neu.address === NEU && neu.latitude === 0 && neu.longitude === 0 && neu.createdAt === 'x', neu);

const seite = quelle('src/tourdex/pages/Places.tsx');
check('die Seite stellt die Frage und gibt die Wahl weiter', seite.includes('...standortFrage(editing),') && seite.includes('...standortAenderung(editing, v)'));
ende();
