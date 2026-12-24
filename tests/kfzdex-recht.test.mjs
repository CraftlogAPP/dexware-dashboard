// KfzDex: Rechtsbezug wie in der App (24.12.2026). DGUV Vorschrift 70 und § 21 StVG gelten nur in Deutschland. KfzDex wird
// auch in Österreich und der Schweiz benutzt und hat keine Länderwahl: Die Vorschrift steht deshalb nie ohne „Deutschland“ da.
//   Aufruf:  node tests/kfzdex-recht.test.mjs   (KFZDEX_APP=<Arbeitskopie> vergleicht den Wortlaut mit der App)
import './i18n-quelle.mjs'; // umgebaute Dateien als deutscher Quelltext
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const R = await lade('src/kfzdex/recht.ts');
const EX = await lade('src/kfzdex/exportLists.ts');

const dateien = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
// Kommentare zählen nicht, nur was jemand liest; recht.ts ist die eine Stelle für den Wortlaut
const ohneKommentar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/([;,{])\s*\/\/.*$/gm, '$1');
const nennt = [...dateien(path.join(WURZEL, 'src/kfzdex')), path.join(WURZEL, 'src/duechecks/kfzdex.ts')]
  .filter((f) => !f.endsWith('recht.ts'))
  .filter((f) => /DGUV|StVG|KFG|AM-VO/.test(ohneKommentar(readFileSync(f, 'utf8'))))
  .map((f) => path.relative(WURZEL, f));
check('Vorschriften stehen nur in recht.ts', nennt.length === 0, nennt);
check('Kurzform nennt Deutschland', R.UVV_GRUNDLAGE === 'DGUV Vorschrift 70 (Deutschland)');
check('Checkliste: angelehnt, Umfang legt der Sachkundige fest, Geltungsbereich mit Österreich und Schweiz', R.CHECKLISTE_HINWEIS.startsWith('Checkliste angelehnt an DGUV Vorschrift 70 – den Prüfumfang legt der Sachkundige fest') && R.CHECKLISTE_HINWEIS.endsWith(R.LAENDER_HINWEIS) && /In Österreich und der Schweiz gelten eigene Vorschriften/.test(R.LAENDER_HINWEIS));

check('Fahrzeug-Seite, „Vor Ort“ und Excel-Liste nutzen den Wortlaut', quelle('src/kfzdex/pages/VehicleDetail.tsx').includes('Intervall: 12 Monate · {UVV_GRUNDLAGE}') && quelle('src/kfzdex/vorOrt/Erfassen.tsx').includes('{CHECKLISTE_HINWEIS}'));
check('Formular: 12 Monate sind die Rechnung von KfzDex, keine Aussage „UVV gilt“', !/UVV gilt/.test(ohneKommentar(quelle('src/kfzdex/dialogs.tsx'))) && quelle('src/kfzdex/dialogs.tsx').includes('KfzDex rechnet mit 12 Monaten'));

const blaetter = EX.fleetSheets({ org: { id: 'o1', name: 'Huber GmbH' }, vehicles: [{ id: 'v1', plate: 'W-12345X', name: 'Sprinter', type: 'transporter', first_registration: null, last_uvv: '2026-02-01', created_at: '2026-02-01T08:00:00Z' }], drivers: [], inspections: [], checks: [], now: new Date('2026-12-24T08:00:00Z') });
const text = JSON.stringify(blaetter);
check('Excel-Liste: „(Deutschland)“ bei der Frist und der Geltungsbereich als eigene Zeile', text.includes('BESTANDENEN Prüfung, DGUV Vorschrift 70 (Deutschland) —') && text.includes('Geltungsbereich') && text.includes(R.LAENDER_HINWEIS));

const APP = appOrdner('KfzDex', 'KFZDEX_APP');
if (existsSync(`${APP}/src/lib/quellen.ts`)) {
  const alles = dateien(path.join(APP, 'src')).map((f) => readFileSync(f, 'utf8')).join('\n');
  check('Wortlaut wie in der App', alles.includes(R.LAENDER_HINWEIS) && alles.includes('Checkliste angelehnt an DGUV Vorschrift 70 – den Prüfumfang legt der Sachkundige fest (DGUV Grundsatz 314-003).') && alles.includes(R.UVV_GRUNDLAGE));
} else console.log('  (KfzDex-Arbeitskopie mit lib/quellen.ts nicht gefunden — Vergleich übersprungen)');
ende();
