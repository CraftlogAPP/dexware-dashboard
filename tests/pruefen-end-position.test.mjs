// Prüfung im Browser: „Ende“ nur aus einer frischen Position (höchstens 2 Minuten alt), und der Satz unter den
// Berichten verspricht nicht mehr, als gespeichert ist.
//   Aufruf:  node tests/pruefen-end-position.test.mjs
import { readFileSync } from 'node:fs';
import { check, ende, lade } from './q-helfer.mjs';

const { frischeEndPosition: f, END_POSITION_MAX_MS } = await lade('src/pruefen/endPosition.ts');
const G = await lade('src/lib/gpsProof.ts');
const jetzt = Date.parse('2026-12-24T08:00:00Z');
const vor = (s) => ({ lat: 47.8, lng: 16.5, accuracy: 8, at: new Date(jetzt - s * 1000).toISOString() });

check('Grenze sind 2 Minuten', END_POSITION_MAX_MS === 120000);
for (const s of [0, 30, 120]) check(`${s} s alt: wird „Ende“`, f(vor(s), jetzt)?.lat === 47.8);
check('121 s alt: kein „Ende“', f(vor(121), jetzt) === null);
check('Uhr der Ortung geht etwas vor: wird „Ende“', f(vor(-5), jetzt) !== null);
check('keine Position: kein „Ende“', f(null, jetzt) === null && f(undefined, jetzt) === null);
check('unlesbare Zeit: kein „Ende“', f({ at: '' }, jetzt) === null);

for (const datei of ['src/pruefen/pages/Pruefen.tsx', 'src/pruefdex/vorOrt/Pruefen.tsx']) {
  const t = readFileSync(new URL(`../${datei}`, import.meta.url), 'utf8');
  check(`${datei}: speichert nur die frische Position`, t.includes('end: frischeEndPosition(lastFixRef.current),') && !/end: lastFixRef/.test(t));
}

const ohneEnde = { lat: 47.8, lng: 16.5, gps_accuracy_m: 8, end_lat: null, end_lng: null, entry_hash: 'a'.repeat(64) };
const zelle = G.gpsProofHtml(ohneEnde);
check('Bericht ohne „Ende“: eine Zeile „GPS“', zelle.includes('<b>GPS</b>') && !zelle.includes('Ende') && !zelle.includes('Beginn'), zelle);
check('Satz am Berichtsende', G.gpsProofNote([ohneEnde]).includes('Jede Prüfung trägt GPS-Stempel (Beginn und Speichern, soweit eine Position vorlag) mit Uhrzeit der Ortung und Genauigkeit.'));
ende();
