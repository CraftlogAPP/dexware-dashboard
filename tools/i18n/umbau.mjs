// Mehrsprachigkeit Dashboard (16.12.2026): deutsche Texte des WinterDex-Bereichs (und des Rahmens, den er zeigt) in
// t('schlüssel') umbauen. Arbeitet IMMER vom Ausgangsstand (umbau.json „basis“, aus git) aus — wiederholbar, ergibt bei
// gleicher Eingabe dasselbe. Der deutsche Wortlaut landet unverändert in src/i18n/de/<teil>.ts.
//   node tools/i18n/umbau.mjs --liste      Dateien + Zahl der Texte je Datei (ändert nichts)
//   node tools/i18n/umbau.mjs              umbauen (überschreibt die Dateien aus der Liste, schreibt src/i18n/de/*.ts)
// Ausnahmen (bleiben Deutsch, z. B. technische Werte): tools/i18n/ausnahmen.json { "text": [...], "speichern": [...] }
//   „speichern“ = wird gespeichert → tDe() (immer Deutsch).
// Beweis „Deutsch unverändert“: tests/i18n-deutsch-unveraendert.test.mjs.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { WURZEL, deutschLaden, importeEinfuegen, mehrzahlMarkieren, namensraum, teilVon, ts, umbauen } from './lib.mjs';
import { handAnwenden, handDateien, handLaden } from './hand.mjs';

const HIER = path.join(WURZEL, 'tools', 'i18n');
const MANIFEST = path.join(HIER, 'umbau.json');
const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
const BASIS = manifest.basis;
const liste = process.argv.includes('--liste');

/** Nicht umbauen: wortgleiche App-Kopien (werden mit der App-Fassung übernommen), Beispiel-Daten */
const AUS = new Set(manifest.ausgenommen.map((x) => x.datei));

const git = (...a) => execFileSync('git', ['-C', WURZEL, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
// Ausgangsstand + Handänderungen (tools/i18n/hand.json) — davon geht alles aus
const HAND = handLaden(WURZEL);
const basisText = (rel) => handAnwenden(rel, git('show', `${BASIS}:${rel}`), HAND);

// --- Dateien: alles unter src/winterdex + was davon (transitiv) aus src/components, src/auth, src/lib geladen wird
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
const start = alleBasis.filter((f) => f.startsWith('src/winterdex/'));
const erreicht = new Set(start);
const offen = [...start];
while (offen.length) {
  const f = offen.pop();
  for (const g of importe(f)) {
    if (erreicht.has(g)) continue;
    if (!/^src\/(components|auth|lib|winterdex)\//.test(g)) continue;
    erreicht.add(g);
    offen.push(g);
  }
}
// Rahmen, der den Bereich umgibt (App.tsx lädt WinterdexArea → AppArea → LoginScreen …)
for (const f of manifest.rahmenZusatz ?? []) if (vorhanden.has(f)) erreicht.add(f);
const dateien = [...erreicht].filter((f) => !AUS.has(f)).sort();

// --- Programm mit dem Ausgangsstand (für den Typ-Prüfer: Platzhalter in JSX nur bei string/number)
const cfg = ts.getParsedCommandLineOfConfigFile(path.join(WURZEL, 'tsconfig.app.json'), {}, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} });
const basisCache = new Map();
const abs = (rel) => path.join(WURZEL, rel).replace(/\\/g, '/');
const relVon = (p) => path.relative(WURZEL, p).replace(/\\/g, '/');
const host = ts.createCompilerHost(cfg.options, true);
const lesenOrig = host.readFile.bind(host);
host.readFile = (p) => {
  const rel = relVon(p);
  if (vorhanden.has(rel)) {
    if (!basisCache.has(rel)) basisCache.set(rel, basisText(rel));
    return basisCache.get(rel);
  }
  return lesenOrig(p);
};
const getSf = host.getSourceFile.bind(host);
host.getSourceFile = (p, lang, onErr, neu) => {
  const rel = relVon(p);
  if (vorhanden.has(rel)) return ts.createSourceFile(p, host.readFile(p), lang, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return getSf(p, lang, onErr, neu);
};
const programm = ts.createProgram(dateien.map(abs), cfg.options, host);
const checker = programm.getTypeChecker();

// Ausnahmen: tools/i18n/ausnahmen/*.json — { "text": [...], "speichern": [...], "dateien": { "<datei>": { "technisch": [...], "speichern": [...], "uebersetzen": [...] } } }
const AUSN_ORDNER = path.join(HIER, 'ausnahmen');
const ausnDateien = existsSync(AUSN_ORDNER) ? readdirSync(AUSN_ORDNER).filter((f) => f.endsWith('.json')).sort() : [];
const global = { text: new Set(), speichern: new Set() };
const jeDatei = new Map();
for (const f of ausnDateien) {
  const a = JSON.parse(readFileSync(path.join(AUSN_ORDNER, f), 'utf8'));
  for (const x of a.text ?? []) global.text.add(x);
  for (const x of a.speichern ?? []) global.speichern.add(x);
  for (const [d, v] of Object.entries(a.dateien ?? {})) {
    if (!jeDatei.has(d)) jeDatei.set(d, { technisch: new Set(), speichern: new Set(), uebersetzen: new Map() });
    // uebersetzen: "Text" (überall in der Datei) oder { "text": "…", "in": ["NAME"] } (nur in dieser Deklaration)
    for (const x of v.uebersetzen ?? []) jeDatei.get(d).uebersetzen.set(typeof x === 'string' ? x : x.text, typeof x === 'string' ? null : new Set(x.in));
    for (const x of v.technisch ?? []) jeDatei.get(d).technisch.add(x);
    for (const x of v.speichern ?? []) jeDatei.get(d).speichern.add(x);
  }
}
for (const d of jeDatei.keys()) if (!vorhanden.has(d)) throw new Error(`Ausnahme für unbekannte Datei: ${d}`);

// Zusätze (Sprachwahl, Sprach-Wächter): tools/i18n/zusaetze.json — [{ datei, vor: "<Zeile, genau einmal>", zeile, import }]
// Der Rückbau nimmt sie wieder heraus (I18N_ZUSATZ in lib.mjs) — so bleibt der Beweis „Deutsch unverändert“ vollständig.
const ZUSAETZE = existsSync(path.join(HIER, 'zusaetze.json')) ? JSON.parse(readFileSync(path.join(HIER, 'zusaetze.json'), 'utf8')) : [];
const ausgaben = new Map(); // datei → Text (nur ohne --liste)

const teile = new Map(); // teil → [{key, de, datei}]
const zahlen = [];
const jsxZeichen = {};
const alleFaelle = [];
const mehrzahl = []; // {key, zaehler, datei} — Mehrzahl-Zweige (lib.mjs mehrzahlMarkieren)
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
    // Mehrzahl-Zweige der Zähl-Ternäre bekommen den Zählwert '#' (lib.mjs mehrzahlMarkieren)
    const m = mehrzahlMarkieren(importeEinfuegen(r.text, rel, r.benutzt), rel);
    for (const s of m.schluessel) mehrzahl.push({ ...s, datei: rel });
    ausgaben.set(rel, m.text);
  }
}
const vonHand = [];
if (!liste) {
  for (const z of ZUSAETZE) {
    if (!ausgaben.has(z.datei)) {
      ausgaben.set(z.datei, basisText(z.datei));
      vonHand.push(z.datei);
    }
    let txt = ausgaben.get(z.datei);
    const nl = txt.includes('\r\n') ? '\r\n' : '\n';
    const teileZ = txt.split(z.vor);
    if (teileZ.length !== 2) throw new Error(`Zusatz ${z.datei}: Anker ${teileZ.length - 1}× gefunden (muss genau 1× sein): ${z.vor}`);
    txt = teileZ[0] + z.zeile + nl + z.vor + teileZ[1];
    // Import nach dem letzten Import
    const sfZ = ts.createSourceFile(z.datei, txt, ts.ScriptTarget.Latest, true, /x$/.test(z.datei) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const letzte = sfZ.statements.filter((s) => ts.isImportDeclaration(s)).pop();
    const pos = letzte ? letzte.getEnd() : 0;
    txt = txt.slice(0, pos) + nl + z.import + txt.slice(pos);
    ausgaben.set(z.datei, txt);
  }
  // Handänderungen in Dateien ohne Text: geänderter Ausgangsstand
  for (const d of handDateien(HAND)) {
    if (ausgaben.has(d)) continue;
    ausgaben.set(d, basisText(d));
    vonHand.push(d);
  }
  for (const [rel, txt] of ausgaben) writeFileSync(path.join(WURZEL, rel), txt);
}

if (liste) {
  for (const [f, n, k] of zahlen) if (n) console.log(String(n).padStart(4), String(k).padStart(4), f, namensraum(f));
  console.log(`\n${dateien.length} Dateien, ${zahlen.reduce((a, [, n]) => a + n, 0)} Texte (${zahlen.reduce((a, [, , k]) => a + k, 0)} Stellen)`);
  const art = {};
  for (const f of alleFaelle) art[f.art] = (art[f.art] ?? 0) + 1;
  console.log('Formen:', JSON.stringify(art));
  writeFileSync(path.join(HIER, '.liste.json'), JSON.stringify(alleFaelle, null, 1));
  process.exit(0);
}

// --- Neue Dateien mit Grund + Test (umbau.json „neu“), die Texte über $t('…') benutzen — z. B. aussendienst/tourTexte.ts setzt
// die Text-Tabellen der Tour-Kopien (App-Kopien bleiben ungebaut, „ausgenommen“). Ihre Schlüssel entstehen hier nicht aus dem
// Ausgangsstand: sie bleiben mit dem Wortlaut des bisherigen deutschen Wörterbuchs im Teil der Datei; Zählwerte '#' → „mehrzahl“.
{
  const ordnerDe = path.join(WURZEL, 'src', 'i18n', 'de');
  const bisher = deutschLaden(readdirSync(ordnerDe).filter((f) => f.endsWith('.ts')).map((f) => path.join(ordnerDe, f)));
  const erzeugt = new Set([...teile.values()].flat().map((e) => e.key));
  for (const k of manifest.neu ?? []) {
    if (!k.grund || !k.pruefung || !existsSync(abs(k.datei))) continue;
    const text = readFileSync(abs(k.datei), 'utf8');
    const sf = ts.createSourceFile(k.datei, text, ts.ScriptTarget.Latest, true, /x$/.test(k.datei) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const lauf = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['$t', '$tj', '$tDe'].includes(n.expression.text) && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
        const key = n.arguments[0].text;
        if (!erzeugt.has(key)) {
          if (bisher[key] === undefined) throw new Error(`${k.datei}: Schlüssel ${key} steht in keinem deutschen Wörterbuch`);
          const teil = teilVon(k.datei);
          if (!teile.has(teil)) teile.set(teil, []);
          teile.get(teil).push({ key, de: bisher[key], datei: k.datei });
          erzeugt.add(key);
        }
        const p = n.arguments[1];
        if (p && ts.isObjectLiteralExpression(p) && p.properties.some((x) => x.name?.getText(sf) === "'#'")) mehrzahl.push({ key, datei: k.datei });
      }
      ts.forEachChild(n, lauf);
    };
    lauf(sf);
  }
}

// --- deutsche Teile schreiben
mkdirSync(path.join(WURZEL, 'src', 'i18n', 'de'), { recursive: true });
const esc = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\t/g, '\\t').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}'`;
for (const [teil, eintraege] of teile) {
  let txt = `// ERZEUGT von tools/i18n/umbau.mjs aus dem Stand ${BASIS.slice(0, 7)} — NICHT VON HAND ÄNDERN.\n`;
  txt += `// Deutsch = der bisherige Wortlaut, Zeichen für Zeichen (Beweis: tests/i18n-deutsch-unveraendert.test.mjs).\n`;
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
manifest.vonHand = vonHand;
// Schlüssel im Mehrzahl-Zweig eines Zähl-Ternärs: Polnisch/Tschechisch/Rumänisch brauchen dazu „<schlüssel>#few“ (pl auch #many),
// Französisch für 0 „#one“ (tests/i18n-mehrzahl.test.mjs)
manifest.mehrzahl = [...new Set(mehrzahl.map((m) => m.key))].sort();
writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
console.log(`umgebaut: ${manifest.dateien.length} Dateien, ${[...teile.values()].reduce((a, e) => a + e.length, 0)} Texte in ${teile.size} Teilen`);
