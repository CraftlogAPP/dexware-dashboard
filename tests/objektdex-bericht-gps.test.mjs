// ObjektDex-Leistungsnachweis und Einsatzliste: „vor Ort“ nur, wenn der Stempel wirklich am Objekt liegt (gleiche Regel wie App
// und Server). Bis 24.12.2026 stand „vor Ort“ bei jedem Stempel, auch 5 km entfernt, und bei unbekannter Genauigkeit „±0 m“.
// Aufruf:  node tests/objektdex-bericht-gps.test.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { check, ende, lade, quelle } from './q-helfer.mjs';

// parts.tsx enthält React-Bausteine, die node nicht lädt. Der Bericht braucht daraus nur zwei Uhrzeit-Funktionen, um die es hier nicht geht.
const PARTS = 'data:text/javascript,export const fmtTimeB=()=>"07:30";export const fmtDateTimeB=()=>"01.12.2026"';
registerHooks({ resolve: (spec, ctx, next) => (spec === './parts' ? { url: PARTS, shortCircuit: true } : next(spec, ctx)) });

const { istVorOrt, istWeitWeg, standortText, standortWarnungen } = await lade('src/objektdex/gpsOrt.ts');
const { einsatzTabelle } = await lade('src/objektdex/report.ts');
const J = JSON.stringify;
const st = (gps_accuracy_m, distance_m, mehr = {}) => ({ lat: 48.2, lng: 16.3, gps_mocked: false, gps_accuracy_m, distance_m, ...mehr });

// [Genauigkeit, Abstand, Text, Warnungen]
for (const [acc, dist, text, warn] of [
  [6, 13, 'vor Ort (±6 m, 13 m vom Objekt)', []],
  [6, 100, 'vor Ort (±6 m, 100 m vom Objekt)', []],
  [6, 101, 'GPS-Stempel vorhanden (±6 m, 101 m vom Objekt)', ['weit vom Objekt']],
  [12, 5200, 'GPS-Stempel vorhanden (±12 m, 5200 m vom Objekt)', ['weit vom Objekt']],
  [80, 160, 'vor Ort (±80 m, 160 m vom Objekt)', ['Ortung ungenau']],
  [80, 161, 'GPS-Stempel vorhanden (±80 m, 161 m vom Objekt)', ['Ortung ungenau', 'weit vom Objekt']],
  [150, 40, 'GPS-Stempel vorhanden (±150 m, 40 m vom Objekt)', ['Ortung ungenau']],
  [2000, 900, 'GPS-Stempel vorhanden (±2000 m, 900 m vom Objekt)', ['Ortung ungenau', 'weit vom Objekt']],
  [null, 20, 'vor Ort (20 m vom Objekt)', []],
  [null, 5200, 'GPS-Stempel vorhanden (5200 m vom Objekt)', ['weit vom Objekt']],
  [6, null, 'GPS-Stempel vorhanden (±6 m)', []],
  [null, null, 'GPS-Stempel vorhanden', []],
]) {
  const o = st(acc, dist);
  check(`±${acc} m, Abstand ${dist} m → ${text}`, standortText(o) === text && J(standortWarnungen(o)) === J(warn), [standortText(o), standortWarnungen(o)]);
}
check('Fake-GPS am Objekt → nicht „vor Ort“', standortText(st(6, 13, { gps_mocked: true })) === 'GPS-Stempel vorhanden (±6 m, 13 m vom Objekt)');
check('ohne Stempel weder bestätigt noch „weit weg“', !istVorOrt(st(6, 13, { lat: null })) && !istWeitWeg(st(6, 5200, { lat: null })));

const op = (id, mehr) => ({ id, started_at: '2026-12-01T06:30:00Z', ended_at: null, services: [{ name: 'Rasen' }], performer_name: 'Max', notes: null, entry_hash: 'abc', canceled: false, cancel_reason: null, ...mehr });
const zelle = (o) => einsatzTabelle([op('a', o)]).match(/<td class="small">([^]*?)<\/td><td class="mono/)[1].replace(/\u00a0/g, ' ');
check('Nachweis: am Objekt wie bisher', zelle(st(6, 13)) === 'vor Ort (±6 m, 13 m vom Objekt)', zelle(st(6, 13)));
check('Nachweis: 5200 m entfernt mit Warnung, ohne „vor Ort“', zelle(st(12, 5200)) === 'GPS-Stempel vorhanden (±12 m, 5200 m vom Objekt)<br><b style="color:#B45309">weit vom Objekt</b>', zelle(st(12, 5200)));
check('Nachweis: Fake-GPS weiter in Rot', zelle(st(6, 13, { gps_mocked: true })).endsWith('<br><b style="color:#B91C1C">Fake-GPS gemeldet</b>'));
check('Nachweis: ohne Stempel wie bisher', zelle(st(null, null, { lat: null })) === '<span style="color:#B45309">kein GPS-Stempel</span>');
check('nirgends mehr „±0 m“ für unbekannt', ['src/objektdex/report.ts', 'src/objektdex/gpsOrt.ts', 'src/objektdex/pages/Operations.tsx'].every((f) => !/Math\.round\(o\.gps_accuracy_m \?\? 0\)/.test(quelle(f))));

const NEU = ['vorOrt', 'gpsStempelVorhanden', 'genauigkeitM', 'mVomObjekt', 'ortungUngenau', 'weitVomObjekt'].map((k) => `od.report.${k}`);
for (const l of ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da']) {
  const w = JSON.parse(readFileSync(new URL(`../src/i18n/${l}/od.json`, import.meta.url), 'utf8'));
  check(`${l}: alle sechs Texte da, Platzhalter vollständig`, NEU.every((k) => w[k]?.trim()) && w[NEU[2]].includes('{{round}}') && w[NEU[3]].includes('{{round}}'));
}
ende();
