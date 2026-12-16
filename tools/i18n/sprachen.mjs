// Weitere Sprachen des Büro-Dashboards aus den Wörterbüchern der WinterDex-App (Mehrsprachigkeit, 16.12.2026).
// Übernommen wird nur, was die App wortgleich schon hat (gleicher deutscher Text, Platzhalter-Namen egal) — so heißen die
// Dinge im Büro wie am Handy. Alles andere zeigt das Dashboard in diesen Sprachen auf Englisch (src/i18n/en/*.json).
//   node tools/i18n/sprachen.mjs --app <Pfad zu WinterDex mobile/src/i18n>      → schreibt src/i18n/<sprache>/<teil>.json
//   node tools/i18n/sprachen.mjs --app <…> --pruefen                             → schreibt nichts, meldet nur Abdeckung und
//                                                                                   englische Texte, die von der App abweichen
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appIndex, appWoerterLaden, ausApp, ausAppMitFormen } from './app-woerter.mjs';
import { noetigeFormen } from './mehrzahl.mjs';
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
// Mehrzahl-Zweige (umbau.json „mehrzahl“): Grundtext = „other“ der App + die Formen, die die Sprache braucht (mehrzahl.mjs)
const MEHRZAHL = new Set(JSON.parse(readFileSync(path.join(HIER, 'umbau.json'), 'utf8')).mehrzahl ?? []);
const FORMEN = Object.fromEntries(sprachen.map((s) => [s, noetigeFormen(s)]));
/** Form für eine Zahl ohne Zähl-Ternär (z. B. immer „{{n}} Objekte“): die von 5 (Polnisch „many“, Rumänisch „few“) */
const platzhalter = (t) => [...t.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
const FUENF = Object.fromEntries(sprachen.map((s) => [s, new Intl.PluralRules(s).select(5)]));

const zeilen = [];
let gesamt = 0;
const abdeckung = Object.fromEntries(sprachen.map((s) => [s, 0]));
for (const teil of teile) {
  const DE = deutschLaden([path.join(DE_ORDNER, `${teil}.ts`)]);
  gesamt += Object.keys(DE).length;
  for (const s of sprachen) {
    const out = {};
    for (const [k, v] of Object.entries(DE)) {
      const r = ausAppMitFormen(v, idx, app[s]);
      if (r === null) continue;
      const formen = Object.keys(r.formen);
      if (!formen.length) {
        out[k] = r.text;
        continue;
      }
      // Treffer auf „<stamm>_other“ der App
      if (MEHRZAHL.has(k)) {
        out[k] = r.text;
        // nur Formen mit denselben Platzhaltern (App-„one“ ohne Zahl ist für 1 gedacht — im Mehrzahl-Zweig z. B. Französisch 0)
        for (const c of FORMEN[s]) if (r.formen[c] !== undefined && platzhalter(r.formen[c]) === platzhalter(r.text)) out[`${k}#${c}`] = r.formen[c];
      } else out[k] = FUENF[s] !== 'other' && r.formen[FUENF[s]] !== undefined ? r.formen[FUENF[s]] : r.text;
    }
    abdeckung[s] += Object.keys(out).filter((k) => !k.includes('#')).length;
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
