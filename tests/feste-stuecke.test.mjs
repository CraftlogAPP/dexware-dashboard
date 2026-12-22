// Zahl + Einheit, Wort + Uhrzeit, Wochentag + Datum bleiben in gedruckten Nachweisen zusammen (src/lib/festeStuecke.ts).
//   node tests/feste-stuecke.test.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { festeStuecke } from '../src/lib/festeStuecke.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
let ok = 0;
let fail = 0;
const check = (name, gut, extra = '') => {
  if (gut) ok++;
  else fail++;
  console.log(`${gut ? '  ok  ' : 'FEHLER'}  ${name}${gut || !extra ? '' : '  → ' + String(extra).slice(0, 300)}`);
};
const zeig = (s) => s.replace(/\u00a0/g, '~');
const gleich = (von, soll) => check(soll, zeig(festeStuecke(von)) === soll, zeig(festeStuecke(von)));

console.log('\n[1] Beispiele je Sprache (~ = geschützt)');
gleich('<td>05:50 Uhr – 06:20 Uhr</td>', '<td>05:50~Uhr – 06:20~Uhr</td>');
gleich('<td>13,8 km</td>', '<td>13,8~km</td>');
gleich('<td>Splitt (10 kg)</td>', '<td>Splitt (10~kg)</td>');
gleich('<td>Do 03.12., 00:00 – Do 03.12., 11:00 Uhr</td>', '<td>Do~03.12., 00:00 – Do~03.12., 11:00~Uhr</td>');
gleich('<td>10:05 AM – 10:30 AM</td>', '<td>10:05~AM – 10:30~AM</td>');
gleich('<td>02.12.2026 klo 16.31</td>', '<td>02.12.2026 klo~16.31</td>');
gleich('<td>02.12.2026 kl. 16:31</td>', '<td>02.12.2026 kl.~16:31</td>');
gleich('<td>stato alle 08:05. Nessuna</td>', '<td>stato alle~08:05. Nessuna</td>');
gleich('<td>03. 12. 2026, 09:36</td>', '<td>03.~12.~2026, 09:36</td>');
gleich('<td>2026. 12. 02., 16:31</td>', '<td>2026.~12.~02., 16:31</td>');
gleich('<td>16.12.2026 г., 09:00 ч.</td>', '<td>16.12.2026~г., 09:00~ч.</td>');
gleich('<td>1 óra 48 perc</td>', '<td>1~óra 48~perc</td>');

console.log('\n[2] Was unberührt bleibt');
for (const s of ['<title>Nachweis 3 km 05:50 Uhr</title>', '<style>.a { margin: 0 5 m; }</style>', '<svg><text>5 km</text></svg>', '<img alt="5 km" src="x">', '<p>12 Monate, 3 Minuten, 7 Meter</p>', '<p>Punkt 3 und 4 gelten</p>']) check(s, festeStuecke(s) === s, zeig(festeStuecke(s)));

console.log('\n[3] Echte Nachweise: nur Leerzeichen getauscht, zweimal = einmal, nichts Trennbares übrig');
const REST = /\d (?:Uhr|km|kg|m|cm|AM|PM|ч|г|min)(?![\p{L}\d])|(?<![\p{L}\d])(?:klo|kl\.|ore) \d{1,2}[:.]\d{2}(?!\.?\d)/u;
for (const [ui, land] of [['de', 'AT'], ['en', 'US'], ['fi', 'FI'], ['da', 'DK'], ['cs', 'CZ'], ['hu', 'HU'], ['bg', 'BG'], ['it', 'IT']]) {
  const docs = Object.entries(JSON.parse(execFileSync(process.execPath, [path.join(here, 'i18n-bericht-bau.mjs'), ui, land], { encoding: 'utf8', maxBuffer: 1e8, cwd: path.join(here, '..') }))).filter(([, h]) => typeof h === 'string' && /<!doctype html/i.test(h));
  const schief = docs.filter(([, h]) => {
    const n = festeStuecke(h);
    const text = n.replace(/<(style|script|svg|title)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '|');
    return n === h || n.length !== h.length || n.replace(/\u00a0/g, ' ') !== h.replace(/\u00a0/g, ' ') || festeStuecke(n) !== n || REST.test(text);
  });
  check(`${ui}: ${docs.length} Nachweise`, docs.length >= 8 && !schief.length, schief.map(([n]) => n).join(', '));
}

console.log('\n[4] Eingebunden');
check('Druckfenster schreibt nur die bearbeitete Fassung', /win\.document\.write\(festeStuecke\(html\)\)/.test(readFileSync(path.join(here, '../src/lib/print.ts'), 'utf8')));

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
