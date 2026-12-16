// Weitere Sprachen des Büro-Dashboards aus den Wörterbüchern der WinterDex-App (Mehrsprachigkeit, 16.12.2026).
// Übernommen wird nur, was die App wortgleich schon hat (gleicher deutscher Text, Platzhalter-Namen egal) — so heißen die
// Dinge im Büro wie am Handy. Alles andere zeigt das Dashboard in diesen Sprachen auf Englisch (src/i18n/en/*.json).
//   node tools/i18n/sprachen.mjs --app <Pfad zu WinterDex mobile/src/i18n>      → schreibt src/i18n/<sprache>/<teil>.json
//   node tools/i18n/sprachen.mjs --app <…> --pruefen                             → schreibt nichts, meldet nur Abdeckung und
//                                                                                   englische Texte, die von der App abweichen
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appIndex, appWoerterLaden, ausApp } from './app-woerter.mjs';
import { deutschLaden } from './lib.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(HIER, '..', '..');
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : null;
};
const appOrdner = arg('--app');
if (!appOrdner) {
  console.error('Aufruf: node tools/i18n/sprachen.mjs --app <WinterDex mobile/src/i18n> [--pruefen]');
  process.exit(2);
}
const nurPruefen = process.argv.includes('--pruefen');
const app = await appWoerterLaden(appOrdner);
const idx = appIndex(app.de);
const DE_ORDNER = path.join(W, 'src/i18n/de');
const teile = readdirSync(DE_ORDNER).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, '')).sort();
const sprachen = Object.keys(app).filter((s) => s !== 'de' && s !== 'en');

const zeilen = [];
let gesamt = 0;
const abdeckung = Object.fromEntries(sprachen.map((s) => [s, 0]));
for (const teil of teile) {
  const DE = deutschLaden([path.join(DE_ORDNER, `${teil}.ts`)]);
  gesamt += Object.keys(DE).length;
  for (const s of sprachen) {
    const out = {};
    for (const [k, v] of Object.entries(DE)) {
      const t = ausApp(v, idx, app[s]);
      if (t !== null) out[k] = t;
    }
    abdeckung[s] += Object.keys(out).length;
    if (!nurPruefen) {
      mkdirSync(path.join(W, 'src/i18n', s), { recursive: true });
      writeFileSync(path.join(W, 'src/i18n', s, `${teil}.json`), JSON.stringify(out, null, 1) + '\n');
    }
  }
  // Englisch: von Hand gepflegt — nur melden, wo die App denselben deutschen Text anders übersetzt
  const EN = await import(path.join(W, 'src/i18n/en', `${teil}.json`).replace(/\\/g, '/').replace(/^/, 'file:///'), { with: { type: 'json' } }).then((m) => m.default).catch(() => ({}));
  for (const [k, v] of Object.entries(DE)) {
    const t = ausApp(v, idx, app.en);
    if (t !== null && EN[k] !== undefined && EN[k] !== t) zeilen.push(`  en weicht von der App ab: ${k}\n     App: ${JSON.stringify(t)}\n     hier: ${JSON.stringify(EN[k])}`);
  }
}
console.log(`${gesamt} deutsche Texte; aus der App übernommen je Sprache:`);
for (const s of sprachen) console.log(`  ${s}: ${abdeckung[s]} (${((100 * abdeckung[s]) / gesamt).toFixed(1)} %) — Rest englisch`);
if (zeilen.length) console.log(zeilen.join('\n'));
