// Weitere Sprachen des Büro-Dashboards aus den Wörterbüchern der WinterDex-App (Mehrsprachigkeit, 16.12.2026).
// Zuerst, was die App wortgleich schon hat (gleicher deutscher Text, Platzhalter-Namen egal) — so heißen die Dinge im Büro
// wie am Handy. Danach die eigenen Übersetzungen aus tools/i18n/uebersetzt/<sprache>.json ({ schlüssel: { de, t } }; gilt nur,
// solange „de“ dem heutigen deutschen Text gleicht — geänderte Texte fallen so von selbst heraus). Was dann noch fehlt, zeigt
// das Dashboard auf Englisch (src/i18n/en/*.json). Prüfung der eigenen Übersetzungen: tools/i18n/abnahme.mjs.
//   node tools/i18n/sprachen.mjs --app <Pfad zu WinterDex mobile/src/i18n>      → schreibt src/i18n/<sprache>/<teil>.json
//   node tools/i18n/sprachen.mjs --app <…> --pruefen                             → schreibt nichts, meldet nur Abdeckung und
//                                                                                   englische Texte, die von der App abweichen
// Bewusst andere englische Texte (anderer Zusammenhang, mit Grund): tools/i18n/en-bewusst-anders.json — gemeldet nur, wenn
// App- oder Dashboard-Text nicht mehr dem Eintrag gleicht.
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
const BEWUSST = JSON.parse(readFileSync(path.join(HIER, 'en-bewusst-anders.json'), 'utf8')).eintraege;
let bewusst = 0;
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
/** eigene Übersetzungen je Sprache (Volltext 16.12.): { schlüssel | schlüssel#form: { de, t } } */
const UEB = Object.fromEntries(
  sprachen.map((s) => {
    try {
      return [s, JSON.parse(readFileSync(path.join(HIER, 'uebersetzt', `${s}.json`), 'utf8'))];
    } catch {
      return [s, {}];
    }
  }),
);
// Speicher aufräumen: Der Umbau nummeriert Schlüssel neu, wenn in einer Datei Texte dazukommen („gefahren“ → „gefahren2“).
// Ein Eintrag, dessen Deutsch nicht mehr zum Schlüssel passt, zieht auf den Schlüssel derselben Datei mit genau diesem Text um
// (wenn es genau einen gibt und dort nichts steht); sonst fällt er weg — der Text geht dann neu durch die Übersetzung.
{
  const DE_ALLE = deutschLaden(teile.map((t) => path.join(DE_ORDNER, `${t}.ts`)));
  const datei = (k) => k.replace(/\.[^.]+$/, '');
  for (const s of sprachen) {
    const st = UEB[s];
    let um = 0;
    let weg = 0;
    for (const [k, e] of Object.entries(st)) {
      const [b, form] = k.split('#');
      if (DE_ALLE[b] === e.de) continue;
      const ziele = Object.keys(DE_ALLE).filter((x) => datei(x) === datei(b) && DE_ALLE[x] === e.de);
      const ziel = ziele.length === 1 ? (form ? `${ziele[0]}#${form}` : ziele[0]) : null;
      delete st[k];
      if (ziel && !st[ziel]) {
        st[ziel] = e;
        um++;
      } else weg++;
    }
    if ((um || weg) && !nurPruefen) {
      const sortiert = Object.fromEntries(Object.entries(st).sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0)));
      writeFileSync(path.join(HIER, 'uebersetzt', `${s}.json`), JSON.stringify(sortiert, null, 1) + '\n');
      console.log(`  ${s}: eigene Übersetzungen — ${um} auf neuen Schlüssel umgezogen, ${weg} entfallen (Text geändert)`);
    }
  }
}
/** eigene Übersetzung, wenn sie zum heutigen deutschen Text gehört */
const eigen = (s, k, de) => (UEB[s][k] && UEB[s][k].de === de ? UEB[s][k].t : undefined);
/** „vorrang“: eigene Übersetzung schlägt die App — dort, wo der App-Text hier nicht passt (Wort nach einer Zahl, Satzteil
 *  in einem zusammengesetzten Satz; Durchsicht 17.12.) */
const vorrang = (s, k, de) => (UEB[s][k]?.vorrang ? eigen(s, k, de) : undefined);

const zeilen = [];
let gesamt = 0;
const abdeckung = Object.fromEntries(sprachen.map((s) => [s, 0]));
for (const teil of teile) {
  const DE = deutschLaden([path.join(DE_ORDNER, `${teil}.ts`)]);
  gesamt += Object.keys(DE).length;
  for (const s of sprachen) {
    const out = {};
    for (const [k, v] of Object.entries(DE)) {
      // fehlende Mehrzahl-Formen aus dem eigenen Speicher; „vorrang“-Formen ersetzen auch App-Formen
      const formenDazu = () => {
        if (!MEHRZAHL.has(k) || out[k] === undefined) return;
        for (const c of FORMEN[s]) {
          const f = `${k}#${c}`;
          if (vorrang(s, f, v) !== undefined || (out[f] === undefined && eigen(s, f, v) !== undefined)) out[f] = eigen(s, f, v);
        }
      };
      if (vorrang(s, k, v) !== undefined) {
        out[k] = vorrang(s, k, v);
        formenDazu();
        continue;
      }
      const r = ausAppMitFormen(v, idx, app[s]);
      if (r === null) {
        const t = eigen(s, k, v);
        if (t === undefined) continue;
        out[k] = t;
        formenDazu();
        continue;
      }
      const formen = Object.keys(r.formen);
      if (!formen.length) {
        out[k] = r.text;
        formenDazu();
        continue;
      }
      // Treffer auf „<stamm>_other“ der App
      if (MEHRZAHL.has(k)) {
        out[k] = r.text;
        // nur Formen mit denselben Platzhaltern (App-„one“ ohne Zahl ist für 1 gedacht — im Mehrzahl-Zweig z. B. Französisch 0)
        for (const c of FORMEN[s]) {
          if (r.formen[c] !== undefined && platzhalter(r.formen[c]) === platzhalter(r.text)) out[`${k}#${c}`] = r.formen[c];
        }
        formenDazu(); // Form fehlt in der App
      } else out[k] = FUENF[s] !== 'other' && r.formen[FUENF[s]] !== undefined ? r.formen[FUENF[s]] : r.text;
    }
    abdeckung[s] += Object.keys(out).filter((k) => !k.includes('#')).length;
    if (!nurPruefen) {
      mkdirSync(path.join(W, 'src/i18n', s), { recursive: true });
      writeFileSync(path.join(W, 'src/i18n', s, `${teil}.json`), JSON.stringify(out, null, 1) + '\n');
    }
  }
  // Englisch: von Hand gepflegt — nur melden, wo die App denselben deutschen Text anders übersetzt (bewusst andere: Liste)
  const EN = await import(path.join(W, 'src/i18n/en', `${teil}.json`).replace(/\\/g, '/').replace(/^/, 'file:///'), { with: { type: 'json' } }).then((m) => m.default).catch(() => ({}));
  for (const [k, v] of Object.entries(DE)) {
    const t = ausApp(v, idx, app.en);
    const b = BEWUSST[k];
    if (t !== null && EN[k] !== undefined && EN[k] !== t && b && b.app === t && b.hier === EN[k]) {
      bewusst++;
      continue;
    }
    if (t !== null && EN[k] !== undefined && EN[k] !== t) zeilen.push(`  en weicht von der App ab: ${k}\n     App: ${JSON.stringify(t)}\n     hier: ${JSON.stringify(EN[k])}`);
  }
}
console.log(`${gesamt} deutsche Texte; aus der App übernommen je Sprache:`);
for (const s of sprachen) console.log(`  ${s}: ${abdeckung[s]} (${((100 * abdeckung[s]) / gesamt).toFixed(1)} %) aus App + eigener Übersetzung — Rest englisch`);
console.log(`  en: ${bewusst} von ${Object.keys(BEWUSST).length} Texten bewusst anders als die App (tools/i18n/en-bewusst-anders.json)`);
if (zeilen.length) console.log(zeilen.join('\n'));
