// Handy (C1 #2): Die Status-Spalte breiter Tabellen bleibt am Handy am rechten Rand stehen. Markiert wird nur der
// Tabellenkopf (th.st, eine Spalte je Tabelle); die CSS-Regel überträgt das per :has() auf alle Zellen der Spalte.
//   Aufruf:  node tests/handy-status-spalte.test.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { check, ende, quelle, WURZEL } from './q-helfer.mjs';

const css = quelle('src/index.css');
const start = css.indexOf('@media (max-width: 640px) {\n  .table-wrap table:has(');
const regel = start < 0 ? '' : css.slice(start, css.indexOf('\n}\n', start) + 2);
check('CSS-Regel am Handy vorhanden', regel.length > 0 && /position: sticky;\s*right: 0;/.test(regel));
for (let n = 2; n <= 10; n++) {
  check(`Spalte ${n} abgedeckt`, regel.includes(`th.st:nth-child(${n})) tr > :nth-child(${n})`));
}
check('deckende Hintergrundfarbe (Zellen gleiten darunter durch)', /background: var\(--surface2\);/.test(regel));
check('höchstens 52 % der Breite, Text bricht um (Name links bleibt lesbar)', /max-width: 52vw;\s*white-space: normal;/.test(regel));

const TABU = /[\\/](installateurdex|pinndex|objektdex|hausdex|mietzeuge|wechsel[^\\/]*|dev)[\\/]/;
function dateien(d) {
  return readdirSync(d).flatMap((n) => {
    const p = path.join(d, n);
    return statSync(p).isDirectory() ? dateien(p) : p.endsWith('.tsx') ? [p] : [];
  });
}
let markiert = 0;
let doppelt = [];
let ohne = [];
for (const f of dateien(path.join(WURZEL, 'src'))) {
  if (TABU.test(f)) continue;
  const q = readFileSync(f, 'utf8');
  for (const kopf of q.match(/<thead>[\s\S]*?<\/thead>/g) ?? []) {
    const st = (kopf.match(/className="st"/g) ?? []).length;
    markiert += st;
    if (st > 1) doppelt.push(path.relative(WURZEL, f));
    const erste = kopf.match(/<th[^>]*>([^<{]*)</)?.[1];
    if (st === 0 && /<th>(Status|Ergebnis|Stand|Fällig)<\/th>/.test(kopf) && !/^(Status|Ergebnis|Stand|Fällig)$/.test(erste ?? '')) ohne.push(path.relative(WURZEL, f));
  }
}
check('über 90 Tabellen markiert', markiert >= 90, markiert);
check('höchstens eine markierte Spalte je Tabelle', doppelt.length === 0, doppelt.join(', '));
check('keine Tabelle mit Status-Spalte vergessen', ohne.length === 0, ohne.join(', '));
check('Fällig-Tabelle der 8 Prüf-Apps markiert', quelle('src/pruefen/FaelligTabelle.tsx').includes('<th className="st">{due.mainTitle}</th>'));
check('PrüfDex „Fällige Prüfungen“ markiert', quelle('src/pruefdex/pages/Overview.tsx').includes('<th className="st">Status</th>'));
ende();
