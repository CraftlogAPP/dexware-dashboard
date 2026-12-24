// „100 %“ nur, wenn wirklich alles erfüllt ist; ohne Fälliges kein voller Balken.
//   Aufruf:  node tests/hundert-prozent.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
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
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok   ' : 'FEHLER '} ${name}${cond ? '' : ` ${extra}`}`);
};

const { ganzeProzent } = await web('src/lib/format.ts');
check('alles erfüllt = 100, nichts = 0', ganzeProzent(1) === 100 && ganzeProzent(0) === 0);
check('fast alles bleibt 99', ganzeProzent(299 / 300) === 99 && ganzeProzent(0.9951) === 99 && ganzeProzent(0.99999) === 99);
check('ein bisschen ist mindestens 1', ganzeProzent(1 / 300) === 1);
check('dazwischen gerundet wie bisher', Array.from({ length: 98 }, (_, i) => (i + 1.4) / 100).every((a) => ganzeProzent(a) === Math.round(a * 100)));

const { fleetHealth } = await web('src/kfzdex/due.ts');
const heute = new Date(2026, 11, 24);
const tag = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const vor = (tage) => tag(new Date(2026, 11, 24 - tage));
const fahrzeug = (id, tage) => ({ id: String(id), last_uvv: vor(tage) });
const eins = fleetHealth([...Array.from({ length: 300 }, (_, i) => fahrzeug(i, 10)), fahrzeug('alt', 800)], [], heute);
check('KfzDex: 1 von 301 überfällig ist nicht „100 %“', eins.overdue === 1 && eins.score < 1 && ganzeProzent(eins.score) === 99, JSON.stringify(eins));
const gut = fleetHealth(Array.from({ length: 301 }, (_, i) => fahrzeug(i, 10)), [], heute);
check('KfzDex: alles in Ordnung ist „100 %“', ganzeProzent(gut.score) === 100, JSON.stringify(gut));

const { fmtPct } = await web('src/winterdex/routes.ts');
check('WinterDex: Schnitt 99,96 ist nicht „100 %“', fmtPct(99.96) === '99,9 %' && fmtPct(100) === '100 %' && fmtPct(84.26) === '84,3 %' && fmtPct(null) === '—', fmtPct(99.96));

check('Seiten nehmen diese Regel', lies('src/kfzdex/pages/Overview.tsx').includes('ganzeProzent(health.score)') && lies('src/installateurdex/auswertung/Garantie.tsx').includes('ganzeProzent(share)') && lies('src/winterdex/pages/Routes.tsx').includes('fmtPct(avgCov)'));
const od = lies('src/objektdex/pages/Overview.tsx');
check('ObjektDex „heute erledigt“: ohne Fälliges kein Balken', od.includes('quoteProzent(done, withDue.length)') && od.includes('{pct !== null && (') && !/: 100;/.test(od));

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
