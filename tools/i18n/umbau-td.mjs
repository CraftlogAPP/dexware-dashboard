// Mehrsprachigkeit Dashboard, TourDex-Bereich (24.12.2026): deutsche Texte unter src/tourdex (und der Rahmen-Dateien,
// die nur dieser Bereich lädt) in $t('schlüssel') umbauen — derselbe Umbau wie für WinterDex (tools/i18n/umbau.mjs, lib.mjs),
// aber EINMALIG: Ausgangsstand ist tools/i18n/umbau-td.json „basis“; das Ergebnis steht im Commit „umbau“ derselben Datei.
// Danach werden die TourDex-Dateien und src/i18n/de/td*.ts von Hand weitergepflegt (neue Texte: Schlüssel im deutschen
// Teil ergänzen, Übersetzungen in src/i18n/<sprache>/td*.json) — NICHT noch einmal umbauen, das verwürfe spätere Änderungen.
//   node tools/i18n/umbau-td.mjs --liste     Dateien + Zahl der Texte je Datei (ändert nichts; schreibt .liste-td.json)
//   node tools/i18n/umbau-td.mjs --neu       umbauen (überschreibt die Dateien mit dem umgebauten Ausgangsstand)
// Ausnahmen (bleiben Deutsch/technisch bzw. werden gespeichert): tools/i18n/ausnahmen-td/*.json — Form wie ausnahmen/.
// Nur deutsche Oberfläche (Rechnungen, Hinweise auf andere Dexware-Apps — wie die App lib/dach.ts): umbau-td.json „ausgenommen“.
// Beweis „Deutsch unverändert“: tests/i18n-td-deutsch-unveraendert.test.mjs (Rückbau des Commits „umbau“ = „basis“).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { WURZEL, importeEinfuegen, mehrzahlMarkieren, namensraum, teilVon, ts, umbauen } from './lib.mjs';

const HIER = path.join(WURZEL, 'tools', 'i18n');
const MANIFEST = path.join(HIER, 'umbau-td.json');
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const WD = JSON.parse(readFileSync(path.join(HIER, 'umbau.json'), 'utf8'));
const OD = JSON.parse(readFileSync(path.join(HIER, 'umbau-od.json'), 'utf8'));
const BASIS = manifest.basis;
const liste = process.argv.includes('--liste');
if (!liste && !process.argv.includes('--neu')) {
  console.error('Aufruf: node tools/i18n/umbau-td.mjs --liste | --neu   (--neu überschreibt die TourDex-Dateien mit dem umgebauten Ausgangsstand)');
  process.exit(2);
}

/** Nicht umbauen: nur deutsche Oberfläche (mit Grund) */
const AUS = new Set(manifest.ausgenommen.map((x) => x.datei));
/** Schon vom WinterDex- oder ObjektDex-Umbau erfasst (dort umgebaut, ausgenommen oder App-Kopie) — bleibt dort */
const SCHON = new Set([...WD.dateien, ...WD.ausgenommen.map((x) => x.datei), ...(WD.kopien ?? []).map((x) => x.datei), ...(WD.neu ?? []).map((x) => x.datei), ...(OD.rahmen ?? []), ...OD.ausgenommen.map((x) => x.datei)]);

const git = (...a) => execFileSync('git', ['-C', WURZEL, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const basisText = (rel) => git('show', `${BASIS}:${rel}`);

// --- Dateien: alles unter src/tourdex + was davon (transitiv) aus src/components, src/auth, src/lib geladen wird und
// noch nicht im WinterDex-Umbau steckt
const alleBasis = git('ls-tree', '-r', '--name-only', BASIS, '--', 'src').split('\n').filter((f) => /\.(ts|tsx)$/.test(f) && !/\.d\.ts$/.test(f));
const vorhanden = new Set(alleBasis);
const aufloesen = (von, spec) => {
  if (!spec.startsWith('.')) return null;
  const b = path.posix.normalize(path.posix.join(path.posix.dirname(von), spec)).replace(/\.(ts|tsx)$/, '');
  for (const e of ['.ts', '.tsx', '/index.ts', '/index.tsx']) if (vorhanden.has(b + e)) return b + e;
  return null;
};
const importe = (rel) => {
  const sf = ts.createSourceFile(rel, basisText(rel), ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const lauf = (n) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) out.push(n.moduleSpecifier.text);
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) out.push(n.arguments[0].text);
    ts.forEachChild(n, lauf);
  };
  lauf(sf);
  return out.map((s) => aufloesen(rel, s)).filter(Boolean);
};
const start = alleBasis.filter((f) => f.startsWith('src/tourdex/'));
const erreicht = new Set(start);
const offen = [...start];
while (offen.length) {
  const f = offen.pop();
  for (const g of importe(f)) {
    if (erreicht.has(g)) continue;
    if (!/^src\/(components|auth|lib|tourdex)\//.test(g)) continue;
    if (!g.startsWith('src/tourdex/') && SCHON.has(g)) continue;
    erreicht.add(g);
    offen.push(g);
  }
}
const dateien = [...erreicht].filter((f) => !AUS.has(f)).sort();
// Rahmen-Dateien dieses Umbaus (eigener Teil td-rahmen, lib.mjs teilVon liest die Liste) — vor dem Umbau festschreiben
const rahmen = dateien.filter((f) => !f.startsWith('src/tourdex/'));
if (JSON.stringify(manifest.rahmen ?? []) !== JSON.stringify(rahmen)) {
  manifest.rahmen = rahmen;
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`umbau-td.json „rahmen“ neu geschrieben (${rahmen.length}) — bitte noch einmal starten`);
  process.exit(liste ? 0 : 3);
}

// --- Programm mit dem Ausgangsstand (für den Typ-Prüfer: Platzhalter in JSX nur bei string/number)
const cfg = ts.getParsedCommandLineOfConfigFile(path.join(WURZEL, 'tsconfig.app.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const basisCache = new Map();
const abs = (rel) => path.join(WURZEL, rel).replace(/\\/g, '/');
const relVon = (p) => path.relative(WURZEL, p).replace(/\\/g, '/');
const host = ts.createCompilerHost(cfg.options, true);
const lesenOrig = host.readFile.bind(host);
const umzubauen = new Set(dateien);
host.readFile = (p) => {
  const rel = relVon(p);
  // nur die Dateien dieses Umbaus aus dem Ausgangsstand; alles andere (schon umgebauter WinterDex-Teil, Kern) wie auf der Platte
  if (umzubauen.has(rel)) {
    if (!basisCache.has(rel)) basisCache.set(rel, basisText(rel));
    return basisCache.get(rel);
  }
  return lesenOrig(p);
};
const getSf = host.getSourceFile.bind(host);
host.getSourceFile = (p, lang, onErr, neu) => {
  const rel = relVon(p);
  if (umzubauen.has(rel)) return ts.createSourceFile(p, host.readFile(p), lang, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return getSf(p, lang, onErr, neu);
};
const programm = ts.createProgram(dateien.map(abs), cfg.options, host);
const checker = programm.getTypeChecker();

// Ausnahmen: tools/i18n/ausnahmen-td/*.json — { "text": [...], "speichern": [...], "dateien": { "<datei>": { "technisch": [...], "speichern": [...], "uebersetzen": [...] } } }
const AUSN_ORDNER = path.join(HIER, 'ausnahmen-td');
const ausnDateien = existsSync(AUSN_ORDNER) ? readdirSync(AUSN_ORDNER).filter((f) => f.endsWith('.json')).sort() : [];
const global = { text: new Set(), speichern: new Set() };
const jeDatei = new Map();
for (const f of ausnDateien) {
  const a = JSON.parse(readFileSync(path.join(AUSN_ORDNER, f), 'utf8'));
  for (const x of a.text ?? []) global.text.add(x);
  for (const x of a.speichern ?? []) global.speichern.add(x);
  for (const [d, v] of Object.entries(a.dateien ?? {})) {
    if (!jeDatei.has(d)) jeDatei.set(d, { technisch: new Set(), speichern: new Set(), uebersetzen: new Map() });
    for (const x of v.uebersetzen ?? []) jeDatei.get(d).uebersetzen.set(typeof x === 'string' ? x : x.text, typeof x === 'string' ? null : new Set(x.in));
    for (const x of v.technisch ?? []) jeDatei.get(d).technisch.add(x);
    for (const x of v.speichern ?? []) jeDatei.get(d).speichern.add(x);
  }
}
for (const d of jeDatei.keys()) if (!vorhanden.has(d)) throw new Error(`Ausnahme für unbekannte Datei: ${d}`);

const ausgaben = new Map();
const teile = new Map(); // teil → [{key, de, datei}]
const zahlen = [];
const jsxZeichen = {};
const alleFaelle = [];
const mehrzahl = [];
for (const rel of dateien) {
  const sf = programm.getSourceFile(abs(rel));
  if (!sf) throw new Error(`nicht im Programm: ${rel}`);
  if (/(?<![\w$.])\$(t|tj|tDe|gebiet)(?![\w$])/.test(sf.text)) throw new Error(`${rel}: Name $t/$tDe/$gebiet schon vergeben — Umbau würde ihn verdecken`);
  const eigen = jeDatei.get(rel);
  const ausnahmen = new Set([...global.text, ...(eigen?.technisch ?? [])]);
  const speichern = new Set([...global.speichern, ...(eigen?.speichern ?? [])]);
  const r = umbauen(sf, { rel, checker, ausnahmen, speichern, erzwingen: eigen?.uebersetzen });
  zahlen.push([rel, r.neu.length, r.faelle.length, r.benutzt.size]);
  for (const f of r.faelle) alleFaelle.push({ datei: rel, ...f });
  if (!r.neu.length && !r.benutzt.size) continue;
  const teil = teilVon(rel);
  if (!teile.has(teil)) teile.set(teil, []);
  for (const e of r.neu) teile.get(teil).push({ ...e, datei: rel });
  Object.assign(jsxZeichen, r.jsxZeichen);
  if (!liste) {
    const m = mehrzahlMarkieren(importeEinfuegen(r.text, rel, r.benutzt), rel);
    for (const s of m.schluessel) mehrzahl.push({ ...s, datei: rel });
    ausgaben.set(rel, m.text);
  }
}

if (liste) {
  for (const [f, n, k] of zahlen) if (n) console.log(String(n).padStart(4), String(k).padStart(4), f, namensraum(f), teilVon(f));
  console.log(`\n${dateien.length} Dateien, ${zahlen.reduce((a, [, n]) => a + n, 0)} Texte (${zahlen.reduce((a, [, , k]) => a + k, 0)} Stellen)`);
  const art = {};
  for (const f of alleFaelle) art[f.art] = (art[f.art] ?? 0) + 1;
  console.log('Formen:', JSON.stringify(art));
  writeFileSync(path.join(HIER, '.liste-td.json'), JSON.stringify(alleFaelle, null, 1));
  process.exit(0);
}

for (const [rel, txt] of ausgaben) writeFileSync(path.join(WURZEL, rel), txt);

// --- deutsche Teile schreiben
mkdirSync(path.join(WURZEL, 'src', 'i18n', 'de'), { recursive: true });
const esc = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}'`;
for (const [teil, eintraege] of teile) {
  let txt = `// Deutsche Texte des TourDex-Bereichs (Teil ${teil}). Entstanden beim Umbau aus dem Stand ${BASIS.slice(0, 7)} (tools/i18n/umbau-td.mjs):\n`;
  txt += `// Deutsch = der bisherige Wortlaut, Zeichen für Zeichen (Beweis: tests/i18n-td-deutsch-unveraendert.test.mjs). Seither von\n`;
  txt += `// Hand gepflegt: neuer Text = neuer Schlüssel hier + Übersetzung in src/i18n/<sprache>/${teil}.json (tests/i18n-td.test.mjs).\n`;
  txt += `import { registrieren } from '../index.ts';\n\nregistrieren({\n`;
  let datei = '';
  for (const e of eintraege) {
    if (e.datei !== datei) {
      txt += `  // ${e.datei}\n`;
      datei = e.datei;
    }
    txt += `  ${esc(e.key)}: ${esc(e.de)},\n`;
  }
  txt += '});\n';
  writeFileSync(path.join(WURZEL, 'src', 'i18n', 'de', `${teil}.ts`), txt);
}
manifest.dateien = zahlen.filter(([, n, , b]) => n || b).map(([f]) => f);
manifest.teile = Object.fromEntries([...teile].map(([t, e]) => [t, e.length]));
manifest.jsxZeichen = Object.fromEntries(Object.entries(jsxZeichen).sort(([a], [b]) => (a < b ? -1 : 1)));
manifest.mehrzahl = [...new Set(mehrzahl.map((m) => m.key))].sort();
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log(`umgebaut: ${manifest.dateien.length} Dateien, ${[...teile.values()].reduce((a, e) => a + e.length, 0)} Texte in ${teile.size} Teilen`);
