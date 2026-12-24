// Gerätelisten in 14 Sprachen einlesen (PrüfDex und die acht Prüf-Apps): Überschriften, Auswahl-Werte, „ja/nein“, Namen in
// anderer Schrift und der Hinweis auf Spalten, die nicht übernommen werden. Verglichen wird das fertige Gerät.
//   node tests/import-sprachen.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const TI = await lade('src/lib/tableImport.ts');
const IU = await lade('src/pruefen/importUnits.ts');
const ID = await lade('src/pruefdex/importDevices.ts');
const IS = await lade('src/pruefen/importSprachen.ts');
const WO = await lade('src/pruefen/importWorte.ts');
const { vergleichsForm } = await lade('src/winterdex/importObjects.ts');
const APPS = ['gurtdex', 'leiterdex', 'regaldex', 'geruestdex', 'toredex', 'hebedex', 'feuerdex', 'spieldex'];
const SPEC = Object.fromEntries(await Promise.all(APPS.map(async (a) => [a, Object.values(await lade(`src/${a}/importUnits.ts`)).find((v) => v?.cfg && v?.fields)])));
const FELDER = { ...Object.fromEntries(APPS.map((a) => [a, IU.unitFields(SPEC[a])])), pruefdex: ID.DEVICE_FIELDS };
const KOPF = Object.fromEntries(Object.entries(FELDER).map(([a, f]) => [a, IS.kopfLeser(a, f)]));
const feld = (a, h) => Object.keys(TI.guessFieldMapping(FELDER[a], [h]))[0];

const lies = (app, rows, sites = []) => {
  const t = { rows, lines: rows.map((_, i) => i + 1) };
  // wie components/ImportWizard.tsx: Überschriften nur für die Erkennung übersetzt, die Tabelle bleibt
  const l = TI.detectFieldLayout(FELDER[app], { ...t, rows: rows.map((r) => r.map(KOPF[app])) });
  const a = { table: t, hasHeader: l.hasHeader, mapping: l.mapping, target: '', sites, customers: [], units: [], devices: [] };
  const plan = app === 'pruefdex' ? ID.planDevices(a) : IU.planUnits(SPEC[app], a);
  return { plan, mapping: l.mapping, offen: TI.offeneSpalten(t, l.hasHeader, l.mapping).map((i) => rows[0][i]) };
};
const spalten = (s) => s.split(' | ');

// ------------------------------------------------------------------------------------------------ Export der PrüfDex-App
const EXPORT = {
  de: 'Gerät | Geräte-ID (QR) | Hersteller | Typ | Seriennummer | Schutzklasse | Kunde | Standort | Intervall (Monate) | Letzte Prüfung | Ergebnis | Nächste Prüfung | Status',
  en: 'Appliance | Appliance ID (QR) | Manufacturer | Type | Serial number | Protection class | Customer | Location | Interval (months) | Last inspection | Result | Next inspection | Status',
  fr: 'Appareil | ID d’appareil (QR) | Fabricant | Type | Numéro de série | Classe de protection | Client | Emplacement | Intervalle (mois) | Dernier contrôle | Résultat | Prochain contrôle | Statut',
  it: 'Apparecchio | ID apparecchio (QR) | Produttore | Tipo | Numero di serie | Classe di protezione | Cliente | Ubicazione | Intervallo (mesi) | Ultima verifica | Esito | Prossima verifica | Stato',
  nl: 'Apparaat | Apparaat-ID (QR) | Fabrikant | Type | Serienummer | Beschermingsklasse | Klant | Plaats | Interval (maanden) | Laatste keuring | Resultaat | Volgende keuring | Status',
  da: 'Apparat | Apparat-ID (QR) | Producent | Type | Serienummer | Beskyttelsesklasse | Kunde | Placering | Interval (måneder) | Seneste eftersyn | Resultat | Næste eftersyn | Status',
  sv: 'Apparat | Apparat-ID (QR) | Tillverkare | Typ | Serienummer | Skyddsklass | Kund | Plats | Intervall (månader) | Senaste kontroll | Resultat | Nästa kontroll | Status',
  nb: 'Enhet | Enhets-ID (QR) | Produsent | Type | Serienummer | Beskyttelsesklasse | Kunde | Plassering | Intervall (måneder) | Siste kontroll | Resultat | Neste kontroll | Status',
  fi: 'Laite | Laitetunnus (QR) | Valmistaja | Tyyppi | Sarjanumero | Suojausluokka | Asiakas | Sijainti | Väli (kuukautta) | Viimeisin tarkastus | Tulos | Seuraava tarkastus | Tila',
  pl: 'Urządzenie | ID urządzenia (QR) | Producent | Typ | Numer seryjny | Klasa ochronności | Klient | Miejsce | Odstęp (miesiące) | Ostatnia kontrola | Wynik | Następna kontrola | Status',
  cs: 'Spotřebič | ID spotřebiče (QR) | Výrobce | Typ | Výrobní číslo | Třída ochrany | Zákazník | Umístění | Interval (měsíce) | Poslední kontrola | Výsledek | Příští kontrola | Stav',
  hu: 'Készülék | Készülékazonosító (QR) | Gyártó | Típus | Gyári szám | Érintésvédelmi osztály | Ügyfél | Hely | Időköz (hónap) | Utolsó ellenőrzés | Eredmény | Következő ellenőrzés | Állapot',
  ro: 'Aparat | ID aparat (QR) | Producător | Tip | Număr de serie | Clasa de protecție | Client | Loc | Interval (luni) | Ultima verificare | Rezultat | Următoarea verificare | Stare',
  bg: 'Уред | ID на уреда (QR) | Производител | Тип | Сериен номер | Клас на защита | Клиент | Местоположение | Интервал (месеци) | Последна проверка | Резултат | Следваща проверка | Състояние',
};
const GERAET = ['Bohrmaschine', 'PD-7', 'Makita', 'X1', 'S-9', 'SK II', 'Huber', 'Halle 2', '12', '01.02.2026', 'ok', '01.02.2027', 'ok'];
{
  const soll = JSON.stringify(lies('pruefdex', [spalten(EXPORT.de), GERAET]).plan.rows[0].payload);
  const anders = Object.entries(EXPORT).filter(([, k]) => JSON.stringify(lies('pruefdex', [spalten(k), GERAET]).plan.rows[0].payload) !== soll);
  check('PrüfDex: Export der App in 14 Sprachen ergibt dasselbe Gerät wie auf Deutsch', !anders.length && /"Bohrmaschine"/.test(soll) && /"S-9"/.test(soll), anders.map(([s]) => s).join());
}

// ------------------------------------------------------------------------------------------------ eigene Listen der Betriebe
const LISTEN = [
  ['gurtdex', 'en', 'Item | Site | Type of equipment | Manufacturer | Model | Serial number | Date of manufacture | User | Remarks | Retired', 'H-1 | Depot | Full-body harness (EN 361) | Petzl | Newton | 23A | 2023-04 | Ann | spare | no', { name: 'H-1', category: 'Auffanggurt (EN 361)', manufacturer: 'Petzl', model: 'Newton', serial_no: '23A', manufacture_date: '2023-04', wearer_name: 'Ann' }],
  ['leiterdex', 'fr', 'Désignation | Site | Type d’échelle | Matériau | Fabricant | Année d’achat | Longueur (m) | Nombre d’échelons | Remarques', 'E-1 | Dépôt | Échelle double | Bois | Zarges | 2021 | 2,0 | 6 | porte', { name: 'E-1', material: 'Holz', manufacturer: 'Zarges', purchase_year: '2021', length_m: '2,0', rung_count: '6' }],
  ['regaldex', 'it', 'Magazzino | Indirizzo | Fila di scaffalature | Categoria | Produttore | Anno di costruzione | Note', 'Centrale | Via Roma 1 | A01 | Portapallet | Mecalux | 2019 | ok', { name: 'A01', category: 'Portapallet', manufacturer: 'Mecalux', install_year: '2019' }],
  ['geruestdex', 'nl', 'Bouwplaats | Adres | Opdrachtgever | Steiger | Steigersysteem | Opmerkingen', 'Kade 3 | Kade 3, Gent | Bouw BV | Noord | Layher | let op', { name: 'Noord', manufacturer: 'Layher' }],
  ['toredex', 'da', 'Betegnelse | Objekt | Porttype | Producent | Byggeår | Serienummer | Bemærkninger', 'P-1 | Lager | Ledhejseport | Hörmann | 2015 | H-9 | rampe', { name: 'P-1', manufacturer: 'Hörmann', build_year: '2015', serial_no: 'H-9' }],
  ['hebedex', 'pl', 'Oznaczenie | Lokalizacja | Rodzaj | Producent | Numer seryjny | Rok produkcji | Uwagi', 'Z-1 | Hala 2 | Zawiesie łańcuchowe | RUD | 21-1 | 2021 | brak', { name: 'Z-1', kind: 'chain', manufacturer: 'RUD', serial_no: '21-1', build_year: '2021' }],
  ['feuerdex', 'cs', 'Název | Umístění | Hasivo | Druh | Výrobce | Rok výroby | Poznámky', 'H-1 | Chodba | CO₂ | Přístroj pod stálým tlakem | Gloria | 2020 | vchod', { name: 'H-1', category: 'CO₂ (Kohlendioxid)', build_type: 'Dauerdrucklöscher', manufacturer: 'Gloria', purchase_year: '2020' }],
  ['spieldex', 'bg', 'Детска площадка | Адрес | Съоръжение | Категория | Производител | Забележки', 'Парк Север | ул. Дунав 1 | Люлка | Люлки | Kompan | нова', { name: 'Люлка', category: 'Люлки', manufacturer: 'Kompan' }],
  ['pruefdex', 'sv', 'Benämning | Kund | Tillverkare | Serienummer | Skyddsklass', 'Borr | Nord AB | Makita | S-1 | Klass II', { name: 'Borr', manufacturer: 'Makita', serial_number: 'S-1' }],
  ['leiterdex', 'nb', 'Betegnelse | Sted | Stigetype | Produsent | Merknader', 'S-1 | Lager | Trappestige | Wibe | dør', { name: 'S-1', manufacturer: 'Wibe' }],
  ['toredex', 'fi', 'Nimi | Kohde | Ovityyppi | Valmistaja | Sarjanumero | Huomautukset', 'O-1 | Varasto | Nosto-ovi | Hörmann | 77 | uusi', { name: 'O-1', manufacturer: 'Hörmann', serial_no: '77' }],
  ['feuerdex', 'hu', 'Megnevezés | Helyszín | Oltóanyag | Fajta | Gyártó | Gyártási év | Megjegyzések', 'P-1 | Iroda | Hab | Állandó nyomású | Gloria | 2020 | bejárat', { name: 'P-1', manufacturer: 'Gloria', purchase_year: '2020' }],
  ['regaldex', 'ro', 'Depozit | Adresă | Rând de rafturi | Categorie | Producător | Observații', 'Central | Str. Lungă 1 | A01 | Paleți | Mecalux | nou', { name: 'A01', category: 'Paleți', manufacturer: 'Mecalux' }],
];
for (const [app, s, kopf, zeile, soll] of LISTEN) {
  const { plan, offen } = lies(app, [spalten(kopf), spalten(zeile)]);
  const p = plan.rows[0].payload;
  const ist = p?.input ?? p ?? {};
  const falsch = Object.entries(soll).filter(([k, v]) => (ist[k] ?? p?.[k]) !== v).map(([k, v]) => `${k}: ${v} ≠ ${ist[k]}`);
  check(`${app} ${s}: eigene Liste ganz gelesen`, !falsch.length && !offen.length && plan.rows[0].status === 'ok', [...falsch, ...offen.map((x) => 'offen ' + x), plan.rows[0].reason].join(' · '));
}

// ------------------------------------------------------------------------------------------------ Tabelle in sich
{
  const daneben = [];
  for (const [app, o] of Object.entries(WO.KOEPFE_JE_APP)) for (const [key, w] of Object.entries(o)) for (const x of w) if (!key.endsWith('?') && feld(app, KOPF[app](x)) !== key) daneben.push(`${app} ${x} → ${feld(app, KOPF[app](x))}, nicht ${key}`);
  check('jedes Wort der Tabelle führt zu seinem Feld', !daneben.length, daneben.slice(0, 5).join(' · '));
  const deutsch = Object.entries(FELDER).flatMap(([a, f]) => f.flatMap((x) => [x.label, ...x.exact].filter((h) => feld(a, h) && KOPF[a](h) !== h).map((h) => a + ' ' + h)));
  check('deutsche Überschriften bleiben, wie sie sind', !deutsch.length, deutsch.slice(0, 5).join(' · '));
  const w = IS.wertLeser('gurtdex', { weg: 'retired', status: 'site_status' });
  const zellen = ['ja', 'nein', 'x', '-', '', '0', '14.03.2025'];
  check('deutsche Antworten bleiben, wie sie sind', zellen.every((z) => w('retired', z) === z) && w('name', 'Full-body harness (EN 361)') === 'Full-body harness (EN 361)' && w('notes', 'yes') === 'yes');
  check('„Charge“ bleibt deutsch (Losnummer), „Charge (kg)“ ist die Füllmenge', !feld('feuerdex', KOPF.feuerdex('Charge')) && feld('feuerdex', KOPF.feuerdex('Charge (kg)')) === 'filling_kg');
  check('„Nr.“ allein bleibt ohne Feld (laufende Nummer)', !feld('gurtdex', KOPF.gurtdex('Nr.')) && lies('gurtdex', [['Nr.', 'Bezeichnung'], ['1', 'H-1']]).plan.rows[0].title === 'H-1');
  check('Schreibweisen: N° série, Numero serie, Serial No. → Seriennummer', ['N° série', 'Numéro de série', 'Numero serie', 'Serial No.', 'Nr serii', 'Nr. seryjny'].filter((h) => feld('gurtdex', KOPF.gurtdex(h)) !== 'serial_no').join() === 'Nr serii');
  check('FeuerDex: „Type“ ist neben dem Löschmittel die Bauart, allein das Löschmittel', 'build_type' in lies('feuerdex', [['Name', 'Extinguishing agent', 'Type'], ['F1', 'Foam', 'x']]).mapping && 'category' in lies('feuerdex', [['Name', 'Type'], ['F1', 'Foam']]).mapping);
}

// ------------------------------------------------------------------------------------------------ ausgesondert
{
  const status = (z) => lies('gurtdex', [['Name', 'Site', 'Retired'], ['H-1', 'Depot', z]]).plan.rows[0];
  const unklar = (z) => status(z).hints.some((h) => /unklar/.test(h));
  check('ausgesondert: yes, tak, oui, да, Datum → nicht übernommen', ['yes', 'tak', 'oui', 'да', '14.03.2025', 'ja'].every((z) => status(z).status !== 'ok'), ['yes', 'tak', 'oui', 'да', '14.03.2025', 'ja'].filter((z) => status(z).status === 'ok').join());
  check('in Benutzung: no, nie, non, не, leer → übernommen, ohne Hinweis', ['no', 'nie', 'non', 'не', '', 'nein'].every((z) => status(z).status === 'ok' && !unklar(z)), ['no', 'nie', 'non', 'не', '', 'nein'].filter((z) => status(z).status !== 'ok' || unklar(z)).join());
  check('unklare Angabe → übernommen, aber mit Hinweis', status('vielleicht').status === 'ok' && unklar('vielleicht'));
}

// ------------------------------------------------------------------------------------------------ Zahlen und Einheiten
{
  const wert = (app, kopf, z, key) => {
    const r = lies(app, [[app === 'regaldex' ? 'Regalzeile' : 'Name', app === 'pruefdex' ? 'Kunde' : 'Standort', kopf], ['X-1', 'Ort', z]]).plan.rows[0];
    return { w: (r.payload.input ?? r.payload)[key], h: r.hints.filter((h) => /nicht erkannt|nicht in Metern/.test(h)).length };
  };
  const pruefe = (name, app, key, faelle) => {
    const f = faelle.filter(([k, z, soll]) => { const { w, h } = wert(app, k, z, key); return soll === null ? !h : w !== soll || h; });
    check(name, !f.length, f.map(([k, z, soll]) => `${k} „${z}“: ${JSON.stringify(wert(app, k, z, key))}, soll ${soll}`).join(' · '));
  };
  pruefe('HebeDex Tragfähigkeit: Tausender und Einheiten', 'hebedex', 'wll_kg', [
    ['Tragfähigkeit', '2.000 kg', 2000], ['Tragfähigkeit', '2,000 kg', 2000], ['Tragfähigkeit', '2 000 kg', 2000], ['Tragfähigkeit', '2’000 kg', 2000], ['WLL (kg)', '1,500', 1500], ['WLL (kg)', '12,500', 12500], ['WLL (kg)', '50', 50],
    ['Tragfähigkeit', '2 t', 2000], ['Tragfähigkeit', '2,5t', 2500], ['Tragfähigkeit', '2.500 t', 2500], ['Tragfähigkeit', '750 kg', 750], ['Tragfähigkeit', '2000', 2000], ['Tragfähigkeit', '2', 2000], ['Tragfähigkeit', '0,5', 500], ['Tragfähigkeit', '0,500', 500],
    ['WLL (t)', '1,12', 1120], ['Capacité (kg)', '1000', 1000], ['Товароносимост', '750 кг', 750], ['Zurrkraft LC (daN)', '2500', 2500], ['Tragfähigkeit', '2500 daN', 2500], ['WLL (lbs)', '4400', null], ['WLL', '2000 lbs', null],
  ]);
  pruefe('PrüfDex Prüfintervall: Jahre und Monate in anderen Sprachen, Unbekanntes mit Hinweis', 'pruefdex', 'interval_months', [
    ...['6', '6 Monate', '12 M', '1 Jahr', '2 Jahre', '1,5 Jahre', 'jährlich', 'halbjährlich', '24 Monate (Büro)', 'alle 12 Monate', '1 J.', '6.'].map((z, i) => ['Prüfintervall', z, [6, 6, 12, 12, 24, 18, 12, 6, 24, 12, 12, 6][i]]),
    ...['1 year', '1 an', '1 anno', '1 jaar', '1 år', '1 vuosi', '1 rok', '1 év', '1 година'].map((z) => ['Prüfintervall', z, 12]),
    ...['2 years', '2 ans', '2 anni', '2 jaar', '2 år', '2 vuotta', '2 lata', '2 roky', '2 év', '2 ani', '2 години', 'every 2 years', 'tous les 2 ans'].map((z) => ['Prüfintervall', z, 24]),
    ...['6 months', '6 mois', '6 mesi', '6 maanden', '6 måneder', '6 månader', '6 kuukautta', '6 miesięcy', '6 měsíců', '6 hónap', '6 luni', '6 месеца'].map((z) => ['Prüfintervall', z, 6]),
    ['Interval (years)', '2', 24], ['Intervall (Jahre)', '1', 12], ['Időköz (év)', '2', 24], ['Interval (months)', '6', 6], ['Interval (weeks)', '26', null],
    // Brüche und Abkürzungen; bei zwei Angaben in einer Zelle lieber der Hinweis
    ...['½ Jahr', '1/2 Jahr', '1/2 year'].map((z) => ['Prüfintervall', z, 6]), ['Prüfintervall', '¼ Jahr', 3], ['Prüfintervall', '1/4 Jahr', 3], ['Prüfintervall', '1½ Jahre', 18], ['Prüfintervall', '1 1/2 Jahre', 18],
    ...['12 mån', '12 mdr', '12 Mte', '12 Mt.', '12 mnd', '12 mnt', '12-monatlich', '12 Monate (DGUV V3)', '12 Monate DGUV V3'].map((z) => ['Prüfintervall', z, 12]),
    ...['1-2 Jahre', '2-jährlich', '1/Jahr', '1 Jahr 6 Monate', '6-12 Monate', '2x jährlich', '2 x jährlich', '½', '1/2', '1 an 6 mois', '1 rok 6 měsíců', '1 year and 6 months', '12 Monate (2 Jahre)', '1x wöchentlich', '1x xyz'].map((z) => ['Prüfintervall', z, null]),
    ...['1x jährlich', '1 x jährlich', '1× jährlich', '1x pro Jahr', '1x im Jahr', '1x/Jahr', '1x par an', 'einmal im Jahr', 'jedes Jahr', '12 měs.', '12 Monate (1 Jahr)', '12 mois (1 an)'].map((z) => ['Prüfintervall', z, 12]), ['Prüfintervall', '1x monatlich', 1],
    ['Prüfintervall', '3 xyz', null], ['Prüfintervall', '4 Wochen', null], ['Prüfintervall', '26 weeks', null], ['Prüfintervall', 'annual', null],
  ]);
  pruefe('LeiterDex Länge: Meter, cm, mm; Fuß mit Hinweis', 'leiterdex', 'length_m', [['Länge (m)', '2,5', '2,5'], ['Länge', '2.5 m', '2.5'], ['Länge (cm)', '250', '2,5'], ['Length', '2500 mm', '2,5'], ['Länge', '3x9', '3x9'], ['Length (ft)', '10', null], ['Length', '10 ft', null], ['Length (in)', '100', null]]);
  pruefe('RegalDex Fachlast', 'regaldex', 'bay_load_kg', [['Fachlast (kg)', '2,000', '2000'], ['Fachlast', '2.000 kg', '2000'], ['Fachlast', '2 t', '2000'], ['Fachlast', '1,5 t', '1500'], ['Fachlast', '750 кг', '750'], ['Fachlast (kg)', '350,5', '350,5']]);
  // KfzDex-Fahrerliste: Die reine Zahl zählt in der Einheit der Überschrift, höchstens 60 Monate
  const KF = await lade('src/kfzdex/importFleet.ts');
  const turnus = (kopf, z) => {
    const r = KF.planDrivers({ table: { rows: [['Name', kopf], ['Anna Berger', z]], lines: [1, 2] }, hasHeader: true, mapping: { [KF.D.name]: 0, [KF.D.interval]: 1 }, drivers: [] }).rows[0];
    return `${r.payload?.check_interval_months}${r.hints.some((h) => /nicht erkannt/.test(h)) ? ' Hinweis' : ''}`;
  };
  const kf = [['Turnus (Jahre)', '2', '24'], ['Turnus (Jahre)', '1', '12'], ['Turnus (Monate)', '6', '6'], ['Prüfintervall', '3', '3'], ['Prüfintervall', '2 Jahre', '24'], ['Turnus (Jahre)', '6', '6 Hinweis'], ['Turnus (Wochen)', '26', '6 Hinweis']].filter(([k, z, soll]) => turnus(k, z) !== soll);
  check('KfzDex Fahrer: Kontroll-Intervall mit der Einheit aus der Überschrift', !kf.length, kf.map(([k, z, soll]) => `${k} „${z}“: ${turnus(k, z)}, soll ${soll}`).join(' · '));
  const { fillingLabel } = await lade('src/feuerdex/labels.ts');
  check('FeuerDex: „LE“ nur hinter Zahlen', fillingLabel('6', '10') === '6 kg/l · 10 LE' && fillingLabel(null, '21A 113B') === '21A 113B', fillingLabel(null, '21A 113B'));
}

// ------------------------------------------------------------------------------------------------ Datum und Status bei „ausgesondert“
{
  const { tagVorbei } = await lade('src/lib/importValues.ts');
  const am = new Date(2026, 11, 24, 9);
  check('Datum bis heute zählt, späteres nicht', [['24.12.2026', true], ['25.12.2026', false], ['01.06.2031', false], ['2025-03-14', true], ['14/03/2025', true], ['12/24/2026', true], ['14-3-2025', true], ['2031', null], ['', null]].every(([z, soll]) => tagVorbei(z, am) === soll));
  const gurt = (z) => lies('gurtdex', [['Name', 'Site', 'Retired'], ['H-1', 'Depot', z]]).plan.rows[0];
  check('späteres Datum → übernommen mit Hinweis (GurtDex, PrüfDex)', gurt('01.06.2099').status === 'ok' && gurt('01.06.2099').hints.some((h) => /unklar/.test(h)) && (() => { const r = lies('pruefdex', [['Gerät', 'Kunde', 'Ausgesondert'], ['B', 'H', '01.06.2099']]).plan.rows[0]; return r.status === 'ok' && r.hints.some((h) => /unklar/.test(h)); })());
  const status = (kopf, z) => lies('pruefdex', [['Gerät', 'Kunde', kopf], ['B', 'H', z]]).plan.rows[0];
  const bleibt = [['Status', 'da'], ['Status', 'afgekeurd'], ['Tila', 'hylätty'], ['Tila', 'Hylätty'], ['Stato', 'sì'], ['Stan', 'tak'], ['Status', 'überfällig'], ['Status', 'OK']];
  check('Spalte „Status“: „da“, „tak“ und durchgefallen sind nicht ausgesondert, ohne Hinweis', bleibt.every(([k, z]) => status(k, z).status === 'ok' && !status(k, z).hints.some((h) => /Ausgesondert/.test(h))), bleibt.filter(([k, z]) => status(k, z).status !== 'ok' || status(k, z).hints.length).join(' · '));
  const weg = [['Status', 'ausgesondert'], ['Status', 'retired'], ['Tila', 'poistettu käytöstä'], ['Stan', 'wycofany'], ['Ausgesondert', 'da'], ['Ausgesondert', 'hylätty'], ['Ausgesondert', 'ja']];
  check('… „retired“, „wycofany“ und die Spalte „Ausgesondert“ schon', weg.every(([k, z]) => status(k, z).status === 'skip'), weg.filter(([k, z]) => status(k, z).status !== 'skip').join(' · '));
}

// ------------------------------------------------------------------------------------------------ Namen in anderer Schrift
{
  const { plan } = lies('leiterdex', [['Наименование', 'Обект'], ['Стълба А', 'Склад Изток'], ['Стълба Б', 'Склад Запад'], ['Стълба А', 'Склад Изток']]);
  check('bulgarische Namen bleiben verschieden, echte Doppelte werden erkannt', plan.rows[0].status === 'ok' && plan.rows[1].status === 'ok' && plan.rows[2].status !== 'ok' && plan.rows[0].payload.newSite !== plan.rows[1].payload.newSite, plan.rows.map((r) => r.status).join());
  const alt = (s) => s.trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/strasse/g, 'str').replace(/[^a-z0-9]+/g, ' ').trim();
  const proben = ['Hauptstraße 5, 8010 Graz', 'Hauptstr. 5', 'Müller & Söhne GmbH', 'L-001', 'ÖBB Lager (Süd)', 'Tor 3/4'];
  check('Vergleich deutscher Namen wie bisher', proben.every((p) => TI.cmpKey(p) === alt(p)), proben.filter((p) => TI.cmpKey(p) !== alt(p)).map((p) => TI.cmpKey(p)).join());
  check('Vergleich wie beim Objekt-Import', [...proben, 'Склад Б', 'Čáslavská 3', 'Łódź 1'].every((p) => TI.cmpKey(p) === vergleichsForm(p)));
}

// ------------------------------------------------------------------------------------------------ „Diese Spalten werden nicht übernommen“
{
  const { offen } = lies('gurtdex', [['Name', 'Lieblingsfarbe', 'Leer', 'Preis'], ['H-1', 'blau', '', '80'], ['H-2', '', ' ', '']]);
  check('Hinweis nennt jede Spalte mit Inhalt, leere nicht', offen.join() === 'Lieblingsfarbe,Preis', offen.join());
  check('ohne Überschriften zählt schon die erste Zeile', TI.offeneSpalten({ rows: [['a', 'b']] }, false, { name: 0 }).join() === '1' && TI.offeneSpalten({ rows: [['a', 'b'], ['1', '']] }, true, { name: 0 }).length === 0);
  check('Spalten neben der Zuordnung zählen als übernommen', TI.offeneSpalten({ rows: [['a', 'b'], ['1', '2']] }, true, { name: 0 }, [1]).length === 0);
  const I18N = path.join(WURZEL, 'src/i18n');
  const sprachen = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name);
  const fehlt = [];
  for (const [p, datei] of [['rahmen.components.ImportWizard', 'od-rahmen'], ['wd.pages.PropertyImport', 'wd-pages']]) for (const s of sprachen) {
    const wb = JSON.parse(readFileSync(path.join(I18N, s, datei + '.json'), 'utf8'));
    for (const k of ['spalteNichtUebernommen', 'spaltenNichtUebernommen']) if (!wb[`${p}.${k}`]?.includes('{{spalten}}')) fehlt.push(s + ' ' + k);
    // der Hinweis nennt den Abschnitt so, wie er auf der Seite heißt
    const titel = (wb[`${p}.spaltenZuordnen`] ?? '').replace(/\{\{.*?\}\}/g, '').trim();
    if (titel && !wb[`${p}.spaltenNichtUebernommen`]?.includes(titel)) fehlt.push(s + ' Abschnitt „' + titel + '“');
  }
  check('Hinweis in allen Sprachen, mit dem Namen des Abschnitts', sprachen.length === 13 && !fehlt.length, fehlt.join(' · '));
  for (const f of ['src/components/ImportWizard.tsx', 'src/winterdex/pages/PropertyImport.tsx', 'src/installateurdex/pages/Import.tsx']) check('Hinweis eingebaut: ' + f, /offeneSpalten\(/.test(quelle(f)) && /offen\.length > 0 &&/.test(quelle(f)));
}
ende();
