// Adresse eines Orts im Dashboard geändert: Der Kartenpunkt bleibt, außer jemand wählt „neu bestimmen“ (24.12.2026, wie die Apps,
// mobile/src/lib/standortAdresse.ts). Vorher ging der Punkt bei jeder Änderung ohne Frage verloren, auch ein vor Ort festgelegter.
//   Aufruf:  node tests/pruefen-koordinaten.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const K = await lade('src/pruefen/kartenpunkt.ts');
const alt = { address: 'Industriestraße 4, 12345 Musterstadt', lat: 47.1, lng: 15.4 };
check('andere Adresse: Frage erscheint', K.fragtNachKartenpunkt(alt, 'Hafenweg 3, 12345 Musterstadt'));
check('gleiche Adresse: keine Frage', !K.fragtNachKartenpunkt(alt, alt.address));
check('nur Leerzeichen und Groß/Klein: keine Frage', !K.fragtNachKartenpunkt(alt, ' industrieSTRASSE 4,12345  Musterstadt '.replace('STRASSE', 'straße')));
check('leeres Feld: keine Frage', !K.fragtNachKartenpunkt(alt, '  '));
check('ohne Kartenpunkt: keine Frage', !K.fragtNachKartenpunkt({ ...alt, lat: null, lng: null }, 'Neu 1') && !K.fragtNachKartenpunkt(null, 'Neu 1'));
check('Punkt am Nullmeridian zählt als Punkt', K.fragtNachKartenpunkt({ ...alt, lat: 51.4, lng: 0 }, 'Neu 1'));
const js = (x) => JSON.stringify(x);
check('mit Häkchen und neuer Adresse → lat/lng = null', js(K.mitKartenpunkt({ address: 'Neu 1' }, alt, { address: 'Neu 1', kartenpunkt_neu: true })) === '{"address":"Neu 1","lat":null,"lng":null}');
check('ohne Häkchen bleibt der Punkt', js(K.mitKartenpunkt({ address: 'Neu 1' }, alt, { address: 'Neu 1' })) === '{"address":"Neu 1"}');
check('Häkchen stehen gelassen, Adresse zurückgestellt: Punkt bleibt', js(K.mitKartenpunkt({ name: 'X' }, alt, { address: alt.address, kartenpunkt_neu: true })) === '{"name":"X"}');

const [adresse, frage] = K.adressFelder({ ...alt });
check('Formular: erst Adresse, darunter die Frage, ohne Vorauswahl', adresse.key === 'address' && adresse.required === true && frage.key === 'kartenpunkt_neu' && frage.kind === 'checkbox');
check('Frage erst nach einer Änderung sichtbar', frage.showIf({ address: alt.address }) === false && frage.showIf({ address: 'Neu 1' }) === true);
check('neuer Ort und Ort ohne Punkt: keine Frage, dafür der Hinweis zur App', [K.adressFelder('new'), K.adressFelder({ ...alt, lat: null, lng: null })].every((f) => f.length === 1 && f[0].hint.includes('setzt die App')));

const APPS = [
  ['feuerdex', 'saveSite', 'site'], ['geruestdex', 'saveSite', 'site'], ['gurtdex', 'saveSite', 'site'], ['hebedex', 'saveSite', 'site'],
  ['leiterdex', 'saveSite', 'site'], ['toredex', 'saveSite', 'site'], ['regaldex', 'saveWarehouse', 'warehouse'], ['spieldex', 'savePlayground', 'playground'],
];
for (const [a, speichern, tabelle] of APPS) {
  const A = await lade(`src/${a}/api.ts`);
  const ort = { id: 's1', org_id: 'o1', name: 'Nord', address: alt.address, lat: 47.1, lng: 15.4, operator_name: null, operator_contact: null, notes: null, active: true, created_at: 'x' };
  const eingabe = (address, mehr = {}) => ({ name: 'Nord', address, operator_name: null, operator_contact: null, notes: null, active: true, ...mehr });
  const lauf = async (e) => {
    const sb = fakeClient({ [tabelle]: [structuredClone(ort)] });
    await A[speichern](sb, 'o1', e, ort);
    return { z: sb.tabellen[tabelle][0], n: sb.calls.length };
  };
  const gleich = await lauf(eingabe(alt.address, { kartenpunkt_neu: true }));
  check(`${a}: nichts geändert → nichts geschrieben`, gleich.n === 0 && gleich.z.lat === 47.1);
  const bleibt = await lauf(eingabe('Hafenweg 3', { kartenpunkt_neu: false }));
  check(`${a}: neue Adresse ohne Häkchen → gespeichert, Punkt bleibt`, bleibt.z.address === 'Hafenweg 3' && bleibt.z.lat === 47.1 && bleibt.z.lng === 15.4, bleibt.z);
  const neu = await lauf(eingabe('Hafenweg 3', { kartenpunkt_neu: true }));
  check(`${a}: neue Adresse mit Häkchen → Punkt geleert, kein fremdes Feld in der Zeile`, neu.z.address === 'Hafenweg 3' && neu.z.lat === null && neu.z.lng === null && !('kartenpunkt_neu' in neu.z), neu.z);
  const d = quelle(`src/${a}/dialogs.tsx`);
  check(`${a}: Formular nutzt den gemeinsamen Baustein und gibt die Wahl weiter`, d.includes(`...adressFelder(${tabelle}),`) && d.includes('kartenpunkt_neu: v.kartenpunkt_neu === true,'));
}
ende();
