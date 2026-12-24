// „Vor Ort per GPS bestätigt“ gibt es nur bei höchstens ±100 m Genauigkeit, und die Warnung „vom Objekt entfernt“ wächst
// höchstens bis ±100 m mit (also spätestens ab 200 m). Vorher galt bei ungefährem Standort (±2000 m) alles bis 4 km als vor Ort,
// und die Warnung fehlte gerade dann. Dieselben Fälle prüft der Server (NACHTRAG-GPS-GENAUIGKEIT-2026-12-24, WinterDex).
//   Aufruf:  node tests/gps-genauigkeit.test.mjs
import { check, ende, lade } from './q-helfer.mjs';

globalThis.window ??= { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const B = await lade('src/winterdex/aufEinenBlick.ts');
const A = await lade('src/winterdex/auftraggeberBericht.ts');
const R = await lade('src/winterdex/report.ts');
const G = await lade('src/lib/gpsProof.ts');

// [Name, Abstand Beginn, Genauigkeit, Fake, Abstand Ende, Genauigkeit Ende, erwartet, Warnung Beginn, Warnung Ende]
const FAELLE = [
  ['genau am Objekt', 12, 8, false, null, null, 'vor_ort', false, false],
  ['95 m entfernt, ±8 m', 95, 8, false, null, null, 'vor_ort', false, false],
  ['150 m entfernt, ±8 m', 150, 8, false, null, null, 'gps', true, false],
  ['150 m entfernt, ±80 m', 150, 80, false, null, null, 'vor_ort', false, false],
  ['200 m entfernt, genau ±100 m', 200, 100, false, null, null, 'vor_ort', false, false],
  ['201 m entfernt, genau ±100 m', 201, 100, false, null, null, 'gps', true, false],
  ['am Objekt, ±101 m', 5, 101, false, null, null, 'gps', false, false],
  ['200 m entfernt, ±2000 m', 200, 2000, false, null, null, 'gps', false, false],
  ['3,9 km entfernt, ungefährer Standort ±2000 m', 3900, 2000, false, null, null, 'gps', true, false],
  ['am Objekt, ohne gespeicherte Genauigkeit', 20, null, false, null, null, 'vor_ort', false, false],
  ['150 m entfernt, ohne gespeicherte Genauigkeit', 150, null, false, null, null, 'gps', true, false],
  ['Abstand noch nicht gerechnet', null, 8, false, null, null, 'gps', false, false],
  ['Beginn ungefähr, Ende genau am Objekt', 1800, 2000, false, 15, 9, 'vor_ort', true, false],
  ['Beginn genau weit weg, Ende ungefähr', 900, 10, false, 900, 1500, 'gps', true, true],
  ['vorgetäuschter Standort', 10, 5, true, null, null, 'gps', false, false],
];
const zeile = ([, von, gen, fake, bis, genBis]) => ({
  id: 'x', started_at: '2026-12-20T04:10:00Z', ended_at: '2026-12-20T04:30:00Z', action: 'gritted', grit_material: null, grit_amount: null,
  canceled: false, weather: null, notes: null, photo_urls: [], photos: [], performer_name: 'Max', received_at: '2026-12-20T04:31:00Z',
  lat: 47.8, lng: 16.5, gps_accuracy_m: gen, gps_at: '2026-12-20T04:10:00Z', gps_mocked: fake, distance_m: von,
  end_lat: bis == null ? null : 47.8, end_lng: bis == null ? null : 16.5, end_accuracy_m: genBis, end_gps_at: null, end_mocked: false, end_distance_m: bis,
});
const warnungen = (html, ort) => [...html.matchAll(new RegExp(`Achtung: (\\d+) m ${ort} entfernt`, 'g'))].map((m) => Number(m[1]));

for (const f of FAELLE) {
  const [name, von, , , bis, , soll, warnVon, warnBis] = f;
  const o = zeile(f);
  const blick = B.vorOrtBestaetigt([
    { lat: o.lat, abstandM: o.distance_m, genauM: o.gps_accuracy_m, fake: o.gps_mocked },
    { lat: o.end_lat, abstandM: o.end_distance_m, genauM: o.end_accuracy_m, fake: o.end_mocked },
  ]);
  check(`${name} → ${soll === 'vor_ort' ? 'bestätigt' : 'nur erfasst'} (Bericht und Auftraggeber-Vorschau)`, blick === (soll === 'vor_ort') && A.gpsZustand(o) === soll, [blick, A.gpsZustand(o)]);
  const erwartet = [...(warnVon ? [von] : []), ...(warnBis ? [bis] : [])];
  const pdf = warnungen(R.einsatzTabelle([o], true, 'Europe/Vienna'), 'vom Objekt');
  const pruef = warnungen(G.gpsProofHtml(o, 'Objekt'), 'vom Objekt');
  check(`${name}: ${erwartet.length ? `Warnung bei ${erwartet.join(' und ')} m` : 'keine Abstandswarnung'}`, String(pdf) === String(erwartet) && String(pruef) === String(erwartet), [pdf, pruef]);
}
check('ohne GPS → ohne', A.gpsZustand({ ...zeile(FAELLE[0]), lat: null, lng: null }) === 'ohne');
ende();
