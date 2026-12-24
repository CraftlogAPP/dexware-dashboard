// WinterDex: Standort aus der Adresse für Betriebe außerhalb DE/AT/CH (Mehrsprachigkeit 17.12.2026, src/winterdex/geoFremd.ts).
// Ohne Browser und ohne Netz (fetch abgefangen, Nominatim-Antworten nachgebaut).
//   [1] fremdOrt: PLZ-Form je Land, Ort, Straße, Hausnummer, Suchtext (nur Straße Hausnummer, PLZ/Ort)
//   [2] fremdPunkt: nur hausgenau und eindeutig — Abkürzungen der Landessprachen, Schriften, PLZ-Vergleich, 150 m
//   [3] DE/AT/CH unverändert: gleiche URL wie bisher, hatOrt = addressPlace, Suche immer möglich
//   [4] locateAddress mit Land des Betriebs: nur dieses Land, accept-language, kein Name in der URL
//   [5] Tafeln: Sprachen = Länder-Tabelle, PLZ-Form für jedes Land, keine Abkürzungs-Ketten
//   [6] Oberfläche: Formular und Import geben das Land des Betriebs mit; außerhalb DE/AT/CH kein Glätte-Versprechen (14 Sprachen)
//   [7] Import: Spalte Bundesstaat/Provinz kommt außerhalb DE/AT/CH zum Ort in die Adresszeile (kein neues Feld); DE/AT/CH nie
//
//   Aufruf:  node tests/geo-fremd.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) {
        try {
          return next(`${spec}.ts`, ctx);
        } catch {
          return next(`${spec}/index.ts`, ctx);
        }
      }
      throw e;
    }
  },
});
const lade = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const F = await lade('src/winterdex/geoFremd.ts');
const G = await lade('src/winterdex/geo.ts');
const L = await lade('src/winterdex/appRecht/lib/laender.ts');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};

// ------------------------------------------------------------------------------------------------------------------ [1]
console.log('[1] fremdOrt: PLZ, Ort, Straße, Suchtext');
const ORTE = [
  // [Land, Adresse, zip, zipKey, place, staat, strasse, hausnummer, q]
  ['PL', 'ul. Marszałkowska 10/12, 00-950 Warszawa', '00-950', '00950', 'Warszawa', null, 'ul. Marszałkowska 10/12', '10', 'ul. Marszałkowska 10/12, 00-950 Warszawa'],
  ['PL', 'Firma Kowalski, ul. Długa 5, PL-80-831 Gdańsk', '80-831', '80831', 'Gdańsk', null, 'ul. Długa 5', '5', 'ul. Długa 5, 80-831 Gdańsk'],
  ['CZ', 'Václavské náměstí 846/1, 110 00 Praha 1', '110 00', '11000', 'Praha 1', null, 'Václavské náměstí 846/1', '846', 'Václavské náměstí 846/1, 110 00 Praha 1'],
  ['SE', 'Drottninggatan 12, 111 51 Stockholm', '111 51', '11151', 'Stockholm', null, 'Drottninggatan 12', '12', 'Drottninggatan 12, 111 51 Stockholm'],
  ['FR', '12, rue de Rivoli, 75001 Paris', '75001', '75001', 'Paris', null, '12 rue de Rivoli', '12', '12 rue de Rivoli, 75001 Paris'],
  ['FR', 'Rue de Rivoli 12\n75001 Paris\nFrance', '75001', '75001', 'Paris', null, 'Rue de Rivoli 12', '12', 'Rue de Rivoli 12, 75001 Paris'],
  ['IT', 'Via Roma, 1, 00184 Roma RM', '00184', '00184', 'Roma RM', null, 'Via Roma 1', '1', 'Via Roma 1, 00184 Roma RM'],
  ['IT', 'Romstraße 5, I-39100 Bozen', '39100', '39100', 'Bozen', null, 'Romstraße 5', '5', 'Romstraße 5, 39100 Bozen'],
  ['RO', 'Str. Lipscani 5, 030031 București', '030031', '030031', 'București', null, 'Str. Lipscani 5', '5', 'Str. Lipscani 5, 030031 București'],
  ['RO', 'Strada Lipscani nr. 5, București 030031', '030031', '030031', 'București', null, 'Strada Lipscani nr. 5', '5', 'Strada Lipscani nr. 5, București, 030031'],
  ['US', '1600 Pennsylvania Ave NW, Washington, DC 20500', '20500', '20500', 'Washington', 'DC', '1600 Pennsylvania Ave NW', '1600', '1600 Pennsylvania Ave NW, Washington, DC 20500'],
  ['US', '123 Main St, Springfield IL 62704-1234', '62704-1234', '62704', 'Springfield', 'IL', '123 Main St', '123', '123 Main St, Springfield, IL 62704-1234'],
  ['US', 'Smith Residence, 123 Main St Apt 4B, Springfield, IL, 62704, USA', '62704', '62704', 'Springfield', 'IL', '123 Main St', '123', '123 Main St, Springfield, IL 62704'],
  ['US', '10500 W Main St, Springfield, IL 62704', '62704', '62704', 'Springfield', 'IL', '10500 W Main St', '10500', '10500 W Main St, Springfield, IL 62704'],
  ['GB', 'Flat 2, 10 Downing Street, London SW1A 2AA', 'SW1A 2AA', 'SW1A2AA', 'London', null, '10 Downing Street', '10', '10 Downing Street, London, SW1A 2AA'],
  ['GB', '10 downing street, london, sw1a 2aa', 'sw1a 2aa', 'SW1A2AA', 'london', null, '10 downing street', '10', '10 downing street, london, sw1a 2aa'],
  ['GB', '12A High Street, Oxford OX1 4AA', 'OX1 4AA', 'OX14AA', 'Oxford', null, '12A High Street', '12a', '12A High Street, Oxford, OX1 4AA'],
  ['CA', '301 Front St W, Toronto, ON M5V 2T6', 'M5V 2T6', 'M5V2T6', 'Toronto', 'ON', '301 Front St W', '301', '301 Front St W, Toronto, ON M5V 2T6'],
  ['IE', '1 Main Street, Dublin 2, D02 X285', 'D02 X285', 'D02X285', 'Dublin 2', null, '1 Main Street', '1', '1 Main Street, Dublin 2, D02 X285'],
  ['NL', 'Damrak 1, 1012 LG Amsterdam', '1012 LG', '1012LG', 'Amsterdam', null, 'Damrak 1', '1', 'Damrak 1, 1012 LG Amsterdam'],
  ['BG', 'бул. Витоша 1, 1000 София', '1000', '1000', 'София', null, 'бул. Витоша 1', '1', 'бул. Витоша 1, 1000 София'],
  ['HU', 'Váci utca 1, 1052 Budapest', '1052', '1052', 'Budapest', null, 'Váci utca 1', '1', 'Váci utca 1, 1052 Budapest'],
  ['LV', 'Brīvības iela 1, LV-1050 Rīga', '1050', '1050', 'Rīga', null, 'Brīvības iela 1', '1', 'Brīvības iela 1, 1050 Rīga'],
  ['DK', 'Strøget 1, 1160 København K', '1160', '1160', 'København K', null, 'Strøget 1', '1', 'Strøget 1, 1160 København K'],
  ['LI', 'Städtle 1, 9490 Vaduz', '9490', '9490', 'Vaduz', null, 'Städtle 1', '1', 'Städtle 1, 9490 Vaduz'],
];
for (const [land, adr, zip, zipKey, place, staat, strasse, hausnummer, q] of ORTE) {
  const o = F.fremdOrt(adr, land);
  const soll = { land, zip, zipKey, place, staat, strasse, hausnummer, q };
  const gleich = o && Object.entries(soll).every(([k, v]) => o[k] === v);
  check(`${land} „${adr.replace(/\n/g, ' / ')}“`, !!gleich, o ?? 'null');
}
const OHNE = [
  ['IT', 'Via Roma 1, Roma'],
  ['US', '123 Main St, Springfield, IL'],
  ['GB', '10 Downing Street, London'],
  ['PL', 'ul. Długa 5, 80831 Gdańsk'],
  ['DK', 'Strøget 1234 B'],
  ['JP', '1-1 Chiyoda, 100-0001 Tokyo'],
  ['XX', 'Hauptstraße 1, 8200 Gleisdorf'],
  ['FR', ''],
];
for (const [land, adr] of OHNE) check(`${land} „${adr}“ → null (keine Suche)`, F.fremdOrt(adr, land) === null, F.fremdOrt(adr, land));
check('Suchtext ohne Namen davor („Firma Kowalski“, „Smith Residence“, „Flat 2“ fallen weg)',
  !F.fremdOrt('Firma Kowalski, ul. Długa 5, PL-80-831 Gdańsk', 'PL').q.includes('Kowalski')
  && !F.fremdOrt('Smith Residence, 123 Main St Apt 4B, Springfield, IL, 62704, USA', 'US').q.includes('Smith')
  && !F.fremdOrt('Flat 2, 10 Downing Street, London SW1A 2AA', 'GB').q.includes('Flat'));

// ------------------------------------------------------------------------------------------------------------------ [2]
console.log('\n[2] fremdPunkt: nur hausgenau und eindeutig');
const hit = (lat, lon, road, nr, postcode, city, extra = {}) => ({
  lat: String(lat),
  lon: String(lon),
  address: { road, house_number: nr, ...(postcode ? { postcode } : {}), ...(city ? { city } : {}), ...extra },
});
const punkt = (land, adr, liste) => {
  const o = F.fremdOrt(adr, land);
  return o ? F.fremdPunkt(liste, o) : 'kein Ort';
};
const PUNKTE = [
  // [Beschreibung, Land, Adresse, Treffer, Standort erwartet?]
  ['US „Main St“ = „Main Street“', 'US', '123 Main St, Springfield, IL 62704', [hit(39.8, -89.6, 'Main Street', '123', '62704')], true],
  ['US „10500 W Main St“ = „West Main Street“ 10500', 'US', '10500 W Main St, Springfield, IL 62704', [hit(39.8, -89.6, 'West Main Street', '10500', '62704')], true],
  ['US „Pennsylvania Ave NW“ = „Pennsylvania Avenue Northwest“', 'US', '1600 Pennsylvania Ave NW, Washington, DC 20500', [hit(38.9, -77.04, 'Pennsylvania Avenue Northwest', '1600', '20500')], true],
  ['US Treffer mit ZIP+4', 'US', '123 Main St, Springfield, IL 62704', [hit(39.8, -89.6, 'Main Street', '123', '62704-1234')], true],
  ['US „Main Avenue“ ist nicht „Main St“ → KEIN Standort', 'US', '123 Main St, Springfield, IL 62704', [hit(39.8, -89.6, 'Main Avenue', '123', '62704')], false],
  ['US andere ZIP → KEIN Standort', 'US', '123 Main St, Springfield, IL 62704', [hit(39.8, -89.6, 'Main Street', '123', '62702')], false],
  ['GB „Downing Street“ 10, SW1A 2AA', 'GB', '10 Downing Street, London SW1A 2AA', [hit(51.5034, -0.1276, 'Downing Street', '10', 'SW1A 2AA')], true],
  ['GB andere PLZ (SW1A 2AB) → KEIN Standort', 'GB', '10 Downing Street, London SW1A 2AA', [hit(51.5034, -0.1276, 'Downing Street', '10', 'SW1A 2AB')], false],
  ['CA en/fr „5 av. du Parc“ = „Avenue du Parc“', 'CA', '5 av. du Parc, Montréal, QC H2V 4E7', [hit(45.5, -73.6, 'Avenue du Parc', '5', 'H2V 4E7')], true],
  ['CA „5 Ave du Parc“ = „Avenue du Parc“ (keine Abkürzungs-Kette)', 'CA', '5 Ave du Parc, Montréal, QC H2V 4E7', [hit(45.5, -73.6, 'Avenue du Parc', '5', 'H2V 4E7')], true],
  ['PL „ul. Marszałkowska 10/12“ = „Marszałkowska“ 10', 'PL', 'ul. Marszałkowska 10/12, 00-950 Warszawa', [hit(52.23, 21.01, 'Marszałkowska', '10', '00-950')], true],
  ['PL „al. Jerozolimskie“ = „Aleje Jerozolimskie“', 'PL', 'al. Jerozolimskie 5, 00-950 Warszawa', [hit(52.23, 21.01, 'Aleje Jerozolimskie', '5', '00-950')], true],
  ['IT „P.zza del Duomo“ = „Piazza del Duomo“', 'IT', 'P.zza del Duomo 1, 20122 Milano', [hit(45.46, 9.19, 'Piazza del Duomo', '1', '20122')], true],
  ['IT „Via Roma, 1“ (Komma vor der Nummer)', 'IT', 'Via Roma, 1, 00184 Roma RM', [hit(41.9, 12.5, 'Via Roma', '1', '00184')], true],
  ['IT Südtirol „Romstraße“ in „Via Roma - Romstraße“', 'IT', 'Romstraße 5, 39100 Bozen', [hit(46.5, 11.35, 'Via Roma - Romstraße', '5', '39100')], true],
  ['FR „12, rue de Rivoli“ = „Rue de Rivoli“ 12', 'FR', '12, rue de Rivoli, 75001 Paris', [hit(48.86, 2.34, 'Rue de Rivoli', '12', '75001')], true],
  ['FR „12 bis“ im Treffer = Nr. 12', 'FR', '12 rue de Rivoli, 75001 Paris', [hit(48.86, 2.34, 'Rue de Rivoli', '12 bis', '75001')], true],
  ['CZ „Václavské nám.“ = „Václavské náměstí“, 846/1', 'CZ', 'Václavské nám. 846/1, 110 00 Praha 1', [hit(50.08, 14.43, 'Václavské náměstí', '846/1', '110 00')], true],
  ['HU „Váci u.“ = „Váci utca“', 'HU', 'Váci u. 1, 1052 Budapest', [hit(47.49, 19.05, 'Váci utca', '1', '1052')], true],
  ['RO „Strada Lipscani nr. 5“ (PLZ hinter dem Ort)', 'RO', 'Strada Lipscani nr. 5, București 030031', [hit(44.43, 26.1, 'Strada Lipscani', '5', '030031')], true],
  ['RO „Str. Lipscani“ = „Strada Lipscani“', 'RO', 'Str. Lipscani 5, 030031 București', [hit(44.43, 26.1, 'Strada Lipscani', '5', '030031')], true],
  ['BG kyrillisch „бул. Витоша“ = „булевард „Витоша““', 'BG', 'бул. Витоша 1, 1000 София', [hit(42.69, 23.32, 'булевард „Витоша“', '1', '1000')], true],
  ['BG „ул. Шипка“ = „улица Шипка“', 'BG', 'ул. Шипка 5, 1000 София', [hit(42.69, 23.33, 'улица Шипка', '5', '1000')], true],
  ['BG andere Straße („Шипка“ für „Витоша“) → KEIN Standort', 'BG', 'бул. Витоша 1, 1000 София', [hit(42.69, 23.33, 'улица Шипка', '1', '1000')], false],
  ['NL „Kalverstr.“ = „Kalverstraat“', 'NL', 'Kalverstr. 1, 1012 NX Amsterdam', [hit(52.37, 4.89, 'Kalverstraat', '1', '1012 NX')], true],
  ['LV Treffer-PLZ „LV-1050“ = „1050“', 'LV', 'Brīvības iela 1, LV-1050 Rīga', [hit(56.95, 24.11, 'Brīvības iela', '1', 'LV-1050')], true],
  ['DK „Strøget“ (ø) gleich', 'DK', 'Strøget 1, 1160 København K', [hit(55.68, 12.57, 'Strøget', '1', '1160')], true],
  ['zwei Treffer desselben Hauses (≤ 150 m) → Standort', 'FR', '12 rue de Rivoli, 75001 Paris', [hit(48.86, 2.34, 'Rue de Rivoli', '12', '75001'), hit(48.8604, 2.3404, 'Rue de Rivoli', '12', '75001')], true],
  ['gleiche Adresse zweimal, 4 km auseinander → KEIN Standort', 'FR', '12 rue de Rivoli, 75001 Paris', [hit(48.86, 2.34, 'Rue de Rivoli', '12', '75001'), hit(48.89, 2.37, 'Rue de Rivoli', '12', '75001')], false],
  ['andere Hausnummer → KEIN Standort', 'PL', 'ul. Długa 5, 80-831 Gdańsk', [hit(54.35, 18.65, 'Długa', '7', '80-831')], false],
  ['Treffer ohne Hausnummer (nur Straße) → KEIN Standort', 'PL', 'ul. Długa 5, 80-831 Gdańsk', [{ lat: '54.35', lon: '18.65', address: { road: 'Długa', postcode: '80-831' } }], false],
  ['Treffer ohne PLZ, Ort passt → Standort', 'SE', 'Drottninggatan 12, 111 51 Stockholm', [hit(59.33, 18.06, 'Drottninggatan', '12', null, 'Stockholm')], true],
  ['Treffer ohne PLZ, anderer Ort → KEIN Standort', 'SE', 'Drottninggatan 12, 111 51 Stockholm', [hit(57.7, 11.97, 'Drottninggatan', '12', null, 'Göteborg')], false],
  ['Adresse ohne Straße („00-950 Warszawa“) → KEIN Standort', 'PL', '00-950 Warszawa', [hit(52.23, 21.01, 'Marszałkowska', '10', '00-950')], false],
  ['Adresse ohne Hausnummer → KEIN Standort', 'PL', 'ul. Marszałkowska, 00-950 Warszawa', [hit(52.23, 21.01, 'Marszałkowska', '10', '00-950')], false],
  ['Koordinaten 0/0 im Treffer → KEIN Standort', 'PL', 'ul. Długa 5, 80-831 Gdańsk', [hit(0, 0, 'Długa', '5', '80-831')], false],
  ['kaputte Antwort (kein Feld) → KEIN Standort', 'PL', 'ul. Długa 5, 80-831 Gdańsk', { error: 'x' }, false],
];
for (const [name, land, adr, liste, soll] of PUNKTE) {
  const p = punkt(land, adr, liste);
  check(name, soll ? !!p && p !== 'kein Ort' && Number.isFinite(p.lat) : p === null, p);
}

// ------------------------------------------------------------------------------------------------------------------ [3]
console.log('\n[3] DE/AT/CH unverändert');
const urls = [];
globalThis.window = globalThis;
let antwort = [];
globalThis.fetch = async (url) => {
  urls.push(String(url));
  return { ok: true, json: async () => antwort };
};
const DACH_URL = [
  // [Land, Adresse, URL wie vor dem 17.12.2026]
  [undefined, 'Fam. Müller, Hauptstraße 5, 8010 Graz', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&accept-language=de&countrycodes=at,ch&q=Hauptstra%C3%9Fe%205%2C%208010%20Graz'],
  ['AT', 'Schulgasse 3, A-8200 Gleisdorf', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&accept-language=de&countrycodes=at&q=Schulgasse%203%2C%208200%20Gleisdorf'],
  ['DE', 'Hauptstraße 12a, 80331 München', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&accept-language=de&countrycodes=de&q=Hauptstra%C3%9Fe%2012a%2C%2080331%20M%C3%BCnchen'],
  ['CH', 'Bahnhofstrasse 1, CH-8001 Zürich', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&accept-language=de&countrycodes=ch&q=Bahnhofstrasse%201%2C%208001%20Z%C3%BCrich'],
  [null, 'Dorfstraße 5, 4020 Linz', 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&addressdetails=1&accept-language=de&countrycodes=at,ch&q=Dorfstra%C3%9Fe%205%2C%204020%20Linz'],
];
for (const [land, adr, soll] of DACH_URL) {
  const vor = urls.length;
  await G.locateAddress(adr, land);
  check(`${land ?? 'ohne Land'}: URL wie bisher („${adr}“)`, urls.length === vor + 1 && urls[vor] === soll, urls[vor]);
}
const MUSTER = ['Hauptplatz 1, 8200 Gleisdorf', 'Schulweg 3', 'ul. Długa 5, 80-831 Gdańsk', '123 Main St, Springfield, IL 62704', 'Hauptstraße 1, 8200', '12 rue de Rivoli, 75001 Paris', ''];
for (const land of [undefined, null, 'DE', 'AT', 'CH'])
  check(`hatOrt(…, ${land}) = addressPlace für ${MUSTER.length} Adressen`, MUSTER.every((a) => G.hatOrt(a, land) === !!G.addressPlace(a)));
check('Standort-Suche für DE/AT/CH und ohne Land', [undefined, null, '', 'DE', 'AT', 'CH'].every((l) => G.standortSucheMoeglich(l)));

// ------------------------------------------------------------------------------------------------------------------ [4]
console.log('\n[4] locateAddress mit dem Land des Betriebs');
const fremdLaender = L.LAENDER.map((l) => l.code).filter((c) => !L.istDach(c));
check(`Standort-Suche für alle ${fremdLaender.length} Länder außerhalb DE/AT/CH der Tabelle, nicht für unbekannte`,
  fremdLaender.every((c) => G.standortSucheMoeglich(c)) && !G.standortSucheMoeglich('JP') && !G.standortSucheMoeglich('XX'));
{
  const vor = urls.length;
  antwort = [hit(54.35, 18.65, 'Długa', '5', '80-831')];
  const r = await G.locateAddress('Firma Kowalski, ul. Długa 5, PL-80-831 Gdańsk', 'PL');
  const u = new URL(urls[vor] ?? 'https://x/');
  check('PL: genau eine Anfrage, Standort aus dem passenden Treffer', urls.length === vor + 1 && r.point?.lat === 54.35 && r.point?.lng === 18.65, r);
  check('PL: countrycodes=pl, q = „ul. Długa 5, 80-831 Gdańsk“', u.searchParams.get('countrycodes') === 'pl' && u.searchParams.get('q') === 'ul. Długa 5, 80-831 Gdańsk', urls[vor]);
  check('PL: accept-language = Oberfläche (Test: de), dann Landessprache', u.searchParams.get('accept-language') === 'de,pl', u.searchParams.get('accept-language'));
  check('PL: kein Firmenname in der URL', !/kowalski/i.test(urls[vor] ?? ''));
  check('PL: gleiche Felder wie DE/AT/CH (jsonv2, limit=10, addressdetails)', u.searchParams.get('format') === 'jsonv2' && u.searchParams.get('limit') === '10' && u.searchParams.get('addressdetails') === '1');
}
{
  const vor = urls.length;
  antwort = [];
  const r = await G.locateAddress('12 rue de Rivoli, 75001 Paris', 'FR');
  const u = new URL(urls[vor] ?? 'https://x/');
  check('FR: 5-stellige PLZ wird in Frankreich gesucht, nicht in Deutschland (vorher countrycodes=de)', u.searchParams.get('countrycodes') === 'fr', urls[vor]);
  check('FR: kein Treffer → notFound', r.point === null && r.why === 'notFound', r);
}
{
  const vor = urls.length;
  antwort = [hit(51.5034, -0.1276, 'Downing Street', '10', 'SW1A 2AA')];
  const r1 = await G.locateAddress('10 Downing Street, London SW1A 2AA', 'GB');
  const r2 = await G.locateAddress('10 Downing Street, London SW1A 2AA', 'GB');
  check('GB: Ergebnis gemerkt (zweiter Aufruf ohne Anfrage)', urls.length === vor + 1 && !!r1.point && r2.point?.lat === r1.point.lat, urls.slice(vor));
}
{
  const vor = urls.length;
  const r1 = await G.locateAddress('Via Roma 1, Roma', 'IT');
  const r2 = await G.locateAddress('1-1 Chiyoda, 100-0001 Tokyo', 'JP');
  check('ohne PLZ/Ort bzw. Land ohne PLZ-Form: keine Anfrage, noPlace', urls.length === vor && r1.why === 'noPlace' && r2.why === 'noPlace', [r1, r2]);
}
{
  const vor = urls.length;
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    return { ok: false, json: async () => [] };
  };
  const r = await G.locateAddress('ul. Długa 9, 80-831 Gdańsk', 'PL');
  check('Dienst gestört (HTTP-Fehler) → notFound, nicht gemerkt', r.why === 'notFound' && urls.length === vor + 1);
  await G.locateAddress('ul. Długa 9, 80-831 Gdańsk', 'PL');
  check('… beim nächsten Mal neu gefragt', urls.length === vor + 2);
}

// ------------------------------------------------------------------------------------------------------------------ [5]
console.log('\n[5] Tafeln');
const abweichend = fremdLaender.filter((c) => JSON.stringify(F.LAND_SPRACHEN[c]) !== JSON.stringify(L.landInfo(c).sprachen));
check('LAND_SPRACHEN = Sprachen der Länder-Tabelle (appRecht/lib/laender.ts)', abweichend.length === 0 && Object.keys(F.LAND_SPRACHEN).length === fremdLaender.length, abweichend);
check('PLZ-Form für jedes Land außerhalb DE/AT/CH, keine für DE/AT/CH', fremdLaender.every((c) => !!F.PLZ_FORM[c]) && !F.PLZ_FORM.DE && !F.PLZ_FORM.AT && !F.PLZ_FORM.CH);
const ketten = [];
for (const c of fremdLaender) {
  const sp = F.LAND_SPRACHEN[c];
  const nach = (w) => {
    for (const s of sp) if (F.ABKUERZUNGEN[s]?.[w] !== undefined) return F.ABKUERZUNGEN[s][w];
    return undefined;
  };
  for (const s of sp)
    for (const ziel of Object.values(F.ABKUERZUNGEN[s] ?? {})) {
      const weiter = ziel ? nach(ziel) : undefined;
      if (weiter !== undefined && weiter !== ziel) ketten.push(`${c}: ${s} → „${ziel}“ → „${weiter}“`);
    }
}
check('keine Abkürzungs-Ketten in einem Land (Kurzform wird in keiner Landessprache weiter umgesetzt)', ketten.length === 0, ketten);
check('Abkürzungs-Tafeln: Schlüssel klein und ohne Akzente (sonst greifen sie nie)',
  Object.values(F.ABKUERZUNGEN).every((t) => Object.keys(t).every((k) => k === k.toLowerCase() && k === k.normalize('NFD').replace(/[̀-ͯ]/g, '') && /^[\p{L}\p{N}]+$/u.test(k))));

// ------------------------------------------------------------------------------------------------------------------ [6]
console.log('\n[6] Oberfläche (Formular, Import) und Texte');
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const dlg = lies('src/winterdex/dialogs.tsx');
const imp = lies('src/winterdex/pages/PropertyImport.tsx');
check('Formular: Suche mit dem Land des Betriebs', /adresse: address,\s+land,/.test(dlg) && dlg.includes('suche: locateAddress') && dlg.includes('const land = org?.org.land ?? null;') &&
  (readFileSync(path.join(here, '..', 'src/winterdex/standortWechsel.ts'), 'utf8').match(/await suche\(adresse, land\)/g) ?? []).length === 2);
check('Formular: DE/AT/CH (und ohne Land) der bisherige Hinweis, sonst der ohne Glätte-Frühwarnung, ohne Suche keiner',
  /dachLand\s*\?\s*\$t\('wd\.dialogs\.mitPlzUndOrt'\)\s*:\s*standortSucheMoeglich\(land\)\s*\?\s*\$t\('wd\.dialogs\.mitPlzUndOrt2'\)\s*:\s*undefined/.test(dlg)
  && dlg.includes("const dachLand = !land || land === 'DE' || land === 'AT' || land === 'CH';"));
check('Import: Suche, Zählung und Ergebnis mit dem Land des Betriebs (kein addressPlace mehr)',
  imp.includes('locateAddress(findable[k].address, orgLand)') && (imp.match(/hatOrt\(r\.address, orgLand\)/g) ?? []).length === 3 && !imp.includes('addressPlace('));
check('Import: Haken in DE/AT/CH wie bisher, sonst ohne Glätte-Frühwarnung',
  /dachBetrieb\s*\?\s*\$t\('wd\.pages\.PropertyImport\.standortAusDerAdresse'\)\s*:\s*\$t\('wd\.pages\.PropertyImport\.standortAusDerAdresse2'\)/.test(imp) && imp.includes('{sucheGeht ? ('));
const VERBOTEN = { de: /Glätte|Frühwarn/, en: /ice|frost/i, fr: /verglas|préalerte/i, it: /ghiaccio|preallerta/i, cs: /náled|varování/i, da: /glatføre|forvarsel/i,
  fi: /liukka|varoitu/i, hu: /síkosság|riaszt/i, nb: /glatt|varsel/i, nl: /gladheid|waarschuw/i, pl: /śliskoś|ostrzeż/i, ro: /polei|avertiz/i, sv: /halk|förvarn/i, bg: /заледяв|предупрежд/i };
const NEU = [['wd-pages', 'wd.pages.PropertyImport.standortAusDerAdresse2'], ['wd', 'wd.dialogs.mitPlzUndOrt2']];
const ALT = [['wd-pages', 'wd.pages.PropertyImport.standortAusDerAdresse'], ['wd', 'wd.dialogs.mitPlzUndOrt']];
const wort = (sp, teil, key) => sp === 'de'
  ? new RegExp(`'${key.replace(/\./g, '\\.')}': '([^']*)'`).exec(lies(`src/i18n/de/${teil}.ts`))?.[1]
  : JSON.parse(lies(`src/i18n/${sp}/${teil}.json`))[key];
const schlecht = [];
for (const sp of Object.keys(VERBOTEN))
  for (const [teil, key] of NEU) {
    const t = wort(sp, teil, key);
    if (!t || VERBOTEN[sp].test(t)) schlecht.push(`${sp} ${key}: ${t}`);
  }
check('neue Texte in allen 14 Sprachen da, ohne Glätte-/Warn-Versprechen', schlecht.length === 0, schlecht);
check('Gegenprobe: die bisherigen Texte nennen die Frühwarnung (Prüfwörter greifen)',
  Object.keys(VERBOTEN).every((sp) => ALT.every(([teil, key]) => VERBOTEN[sp].test(wort(sp, teil, key) ?? ''))),
  Object.keys(VERBOTEN).filter((sp) => !ALT.every(([teil, key]) => VERBOTEN[sp].test(wort(sp, teil, key) ?? ''))));
check('deutsche Texte für DE/AT/CH unverändert',
  wort('de', 'wd-pages', 'wd.pages.PropertyImport.standortAusDerAdresse') === 'Standort aus der Adresse bestimmen (für Glätte-Frühwarnung und GPS-Abstand)'
  && wort('de', 'wd', 'wd.dialogs.mitPlzUndOrt') === 'Mit PLZ und Ort (z. B. „Hauptplatz 1, 8200 Gleisdorf“) wird beim Speichern daraus der Standort bestimmt (über OpenStreetMap) — für Glätte-Frühwarnung und GPS-Abstand.');

// ------------------------------------------------------------------------------------------------------------------ [7]
console.log('\n[7] Import: Spalte Bundesstaat/Provinz');
{
  const IO = await lade('src/winterdex/importObjects.ts');
  const TI = await lade('src/lib/tableImport.ts');
  const plane = async (csv, land) => {
    const table = await TI.readImportFile(new File([new TextEncoder().encode(csv)], 'liste.csv'), 0, IO.ansiKodierung(land));
    const layout = IO.detectLayout(table);
    const plan = IO.buildPlan({ table: layout.table, hasHeader: layout.hasHeader, mapping: layout.mapping, land, existing: [] });
    return { layout, adressen: plan.rows.filter((r) => r.input).map((r) => r.address) };
  };
  const FAELLE = [
    ['US', 'Name,Street Address,City,State,ZIP\nOffice,123 Main St,Springfield,IL,62701\nDepot,45 Elm Ave,Springfield,Illinois,62702\n',
      ['123 Main St, Springfield, IL 62701', '45 Elm Ave, Springfield, Illinois 62702']],
    ['CA', 'Name,Address,City,Province,Postal Code\nHQ,301 Front St W,Toronto,ON,M5V 2T6\n', ['301 Front St W, Toronto, ON M5V 2T6']],
    ['IT', 'Nome;Indirizzo;CAP;Città;Provincia\nSede;Via Roma 1;00184;Roma;RM\nMagazzino;Romstraße 5;39100;Bozen;Bolzano\n',
      ['Via Roma 1, 00184 Roma RM', 'Romstraße 5, 39100 Bozen, Bolzano']],
    ['PL', 'Nazwa;Ulica;Kod pocztowy;Miejscowość;Województwo\nBiuro;ul. Długa 5;80-831;Gdańsk;pomorskie\n', ['ul. Długa 5, 80-831 Gdańsk, pomorskie']],
    ['GB', 'Name,Address,Town,County,Postcode\nOffice,10 Downing Street,London,Greater London,SW1A 2AA\n', ['10 Downing Street, London SW1A 2AA']],
    ['US', 'Name,Street Address,City,ZIP\nOffice,123 Main St,Springfield,62701\n', ['123 Main St, Springfield 62701']],
    ['US', 'Name,Address,State,ZIP\nOffice,"123 Main St, Springfield, IL",IL,62701\n', ['123 Main St, Springfield, IL, 62701']],
  ];
  for (const [land, csv, soll] of FAELLE) {
    const { layout, adressen } = await plane(csv, land);
    check(`${land} „${csv.split('\n')[0]}“ → ${soll.join(' | ')}`, JSON.stringify(adressen) === JSON.stringify(soll), adressen);
    check(`… ${land}: Zuordnung ohne neues Feld (nur die bekannten Felder)`, Object.keys(layout.mapping).every((k) => IO.FIELDS.some((f) => f.key === k)), layout.mapping);
  }
  // Die Adressen aus dem Import findet die Standort-Suche (Ort, Bundesstaat, PLZ an der richtigen Stelle)
  const US1 = F.fremdOrt('123 Main St, Springfield, IL 62701', 'US');
  const US2 = F.fremdOrt('45 Elm Ave, Springfield, Illinois 62702', 'US');
  const IT1 = F.fremdOrt('Via Roma 1, 00184 Roma RM', 'IT');
  const PL1 = F.fremdOrt('ul. Długa 5, 80-831 Gdańsk, pomorskie', 'PL');
  check('… Standort-Suche liest die Import-Adressen (Ort, Staat, PLZ, Straße)',
    US1?.place === 'Springfield' && US1.staat === 'IL' && US1.strasse === '123 Main St'
    && US2?.place === 'Springfield' && US2.staat === 'Illinois' && US2.strasse === '45 Elm Ave' && US2.q === '45 Elm Ave, Springfield, Illinois 62702'
    && IT1?.zip === '00184' && IT1.strasse === 'Via Roma 1' && PL1?.place === 'Gdańsk' && PL1.strasse === 'ul. Długa 5', [US1, US2, IT1, PL1]);
  check('… ausgeschriebener Staat als eigener Teil („…, Illinois, 62702“) und Ort ohne Staat bleiben richtig',
    F.fremdOrt('45 Elm Ave, Springfield, Illinois, 62702', 'US')?.place === 'Springfield' && F.fremdOrt('123 Main St, Springfield 62701', 'US')?.place === 'Springfield'
    && F.fremdOrt('123 Main St, Springfield 62701', 'US')?.staat === null);
  // DE/AT/CH: eine Spalte „Bundesland“/„Provinz“/„State“ ändert nichts (Adresse wie ohne die Spalte)
  for (const land of ['AT', 'DE', 'CH']) {
    const mit = await plane('Name;Straße;PLZ;Ort;Bundesland;State\nBüro;Hauptplatz 1;8200;Gleisdorf;Steiermark;ST\n', land);
    const ohne = await plane('Name;Straße;PLZ;Ort\nBüro;Hauptplatz 1;8200;Gleisdorf\n', land);
    check(`${land}: Spalte „Bundesland“/„State“ ändert nichts`, JSON.stringify(mit.adressen) === JSON.stringify(ohne.adressen) && mit.adressen[0] === 'Hauptplatz 1, 8200 Gleisdorf', mit.adressen);
  }
  check('staatSpalte: DE/AT/CH und ohne Land nie; „Kraj“ nur CZ/SK, „Län“ nur SE; „Region“/„État“ nie; zugeordnete Spalte nie',
    ['DE', 'AT', 'CH', '', null].every((l) => IO.staatSpalte(['Name', 'State'], l, {}) === -1)
    && IO.staatSpalte(['Name', 'Kraj'], 'CZ', {}) === 1 && IO.staatSpalte(['Name', 'Kraj'], 'PL', {}) === -1
    && IO.staatSpalte(['Name', 'Län'], 'SE', {}) === 1 && IO.staatSpalte(['Name', 'Län'], 'FI', {}) === -1
    && IO.staatSpalte(['Name', 'Region'], 'US', {}) === -1 && IO.staatSpalte(['Name', 'État'], 'CA', {}) === -1
    && IO.staatSpalte(['Name', 'State'], 'US', { city: 1 }) === -1 && IO.staatSpalte(['Name', 'Województwo'], 'PL', {}) === 1
    && IO.staatSpalte(['Име', 'Област'], 'BG', {}) === 1);
  check('ortZeile ohne Staat = bisherige Form (alle Länder, PLZ vor/hinter dem Ort, PLZ schon im Ort)',
    IO.ortZeile('AT', '8200', 'Gleisdorf') === '8200 Gleisdorf' && IO.ortZeile('AT', '8200', '8200 Gleisdorf') === '8200 Gleisdorf'
    && IO.ortZeile('US', '62701', 'Springfield') === 'Springfield 62701' && IO.ortZeile('US', '62701', 'Springfield 62701') === 'Springfield 62701'
    && IO.ortZeile('GB', 'SW1A 2AA', 'London', 'Greater London') === 'London SW1A 2AA' && IO.ortZeile('PL', '', 'Gdańsk', '') === 'Gdańsk'
    && IO.ortZeile('US', '', 'Springfield', 'IL') === 'Springfield, IL' && IO.ortZeile('IE', 'D02 X285', 'Dublin 2', 'Co. Dublin') === 'Dublin 2 D02 X285');
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
