// GPS-Nachweis: Der Bezugsort wird richtig gebeugt („12 m vom Standort“, aber „12 m von der Baustelle“).
// Alle Wörter, die die Apps übergeben, müssen hier stehen; ein neues Wort fällt auf, bis es eingetragen ist.
//   Aufruf:  node tests/gps-nachweis-ort.test.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { check, ende, lade } from './q-helfer.mjs';

const G = await lade('src/lib/gpsProof.ts');
const FORM = {
  Standort: ['vom Standort', 'zum hinterlegten Standort'],
  Lager: ['vom Lager', 'zum hinterlegten Lager'],
  Objekt: ['vom Objekt', 'zum hinterlegten Objekt'],
  Spielplatz: ['vom Spielplatz', 'zum hinterlegten Spielplatz'],
  Baustelle: ['von der Baustelle', 'zur hinterlegten Baustelle'],
};
const zeile = { lat: 47.8, lng: 16.5, gps_accuracy_m: 8, distance_m: 14, end_lat: 47.8, end_lng: 16.5, end_accuracy_m: 9, end_distance_m: 640, entry_hash: 'a'.repeat(64) };
const zahl = (text, teil) => text.split(teil).length - 1;

for (const [ort, [vom, zum]] of Object.entries(FORM)) {
  const zelle = G.gpsProofHtml(zeile, ort);
  check(`${ort}: Abstand bei Beginn und Ende`, zelle.includes(` · 14 m ${vom} · `) && zelle.includes(` · 640 m ${vom} · `), zelle);
  check(`${ort}: Hinweis bei großem Abstand`, zelle.includes(`Achtung: 640 m ${vom} entfernt</div>`), zelle);
  check(`${ort}: Zelle nennt den Ort genau dreimal`, zahl(zelle, ort) === 3 && zahl(zelle, vom) === 3, zelle);
  const text = G.gpsProofNote([zeile], ort);
  check(`${ort}: Erklärung am Berichtsende`, text.includes(`Abstand ${zum} und Server-Eingang`) && text.includes(`mehr als 100 m ${vom} entfernt oder`) && zahl(text, ort) === 2, text);
}
check('ohne Angabe gilt „Standort“', G.gpsProofHtml(zeile) === G.gpsProofHtml(zeile, 'Standort') && G.gpsProofNote([zeile]) === G.gpsProofNote([zeile], 'Standort'));

// Welche Wörter übergeben die Apps wirklich?
const src = new URL('../src/', import.meta.url);
const dateien = readdirSync(src, { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
const benutzt = new Set();
for (const f of dateien) {
  const t = readFileSync(new URL(f.replace(/\\/g, '/'), src), 'utf8');
  for (const m of t.matchAll(/gpsProof(?:Html|Note)\(\w+, '([^']+)'\)/g)) benutzt.add(m[1]);
}
check('alle fünf Wörter gefunden', benutzt.size === 5, [...benutzt].join(', '));
check('jedes benutzte Wort ist hier eingetragen', [...benutzt].every((w) => FORM[w]), [...benutzt].filter((w) => !FORM[w]).join(', '));
ende();
