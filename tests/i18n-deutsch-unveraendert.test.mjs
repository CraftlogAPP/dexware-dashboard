// DEUTSCH UNVERÄNDERT (Mehrsprachigkeit Dashboard, 16.12.2026): Mit dem Umbau auf t('schlüssel') darf sich für deutsche
// Nutzer NICHTS ändern — auch nicht in den anderen Apps, die Rahmen-Teile (Anmeldung, Team, Abo …) mitbenutzen.
//   [1] Rückbau (streng und „natürlich“ wie für tests/i18n-quelle.mjs): in jeder umgebauten Datei jeden Aufruf $t/$tDe('k', …) und $gebiet('…') durch den deutschen Text aus
//       src/i18n/de/*.ts ersetzen → der Syntaxbaum (Knotenarten, Namen, Zeichenketten-WERTE, JSX-Text wie React ihn zeigt)
//       ist GLEICH dem Ausgangsstand (tools/i18n/umbau.json „basis“, aus git). Damit sind auch alle Ausdrücke, die Reihenfolge
//       und jede Logik unverändert.
//       Seit 22.12.2026 gilt der Beweis dem Umbau selbst: Ausgangsstand „basis“ → Commit „umbau“ (letzter Stand, der mit den
//       Handänderungen genau gleich war). Was danach gewollt geändert wurde (Datum je Sprache, Weihnachts-Code, PrüfDex-
//       Funktionsprüfung …), haben eigene Tests. Den HEUTIGEN Stand prüft [1b]: kein Schlüssel ohne deutschen Text, kein
//       deutscher Text ohne Benutzung, keine Übersetzung in Bereichen, die Deutsch bleiben.
//   [2] Kern: $t() gibt auf Deutsch genau den Text zurück; Platzhalter wie im Template-Literal (String(wert), auch null,
//       undefined, 0, Objekte); $gebiet('de-DE') = 'de-DE'; $tDe() immer Deutsch, auch wenn eine andere Sprache aktiv ist.
//   [3] Wörterbuch: jeder benutzte Schlüssel steht in src/i18n/de/*.ts; die Teile melden zur Laufzeit genau diese Texte an.
//   [0] Handänderungen (tools/i18n/hand.json): jede mit Grund und Test, jeder Ausschnitt genau einmal im Ausgangsstand —
//       Umbau und Rückbau-Vergleich gehen vom so geänderten Stand aus (eigene Tests zeigen: auf Deutsch gleich).
//   [4] Sprache: außerhalb von /app/winterdex immer Deutsch; im DACH-Raum (Zeitzone) Deutsch auch bei englischem Browser.
//   node tests/i18n-deutsch-unveraendert.test.mjs        (braucht git mit dem Ausgangs-Commit — fehlt er (flacher Klon), ist das
//   ein FEHLER mit Ausgang 1; „übersprungen“ mit Ausgang 0 nur bei ausdrücklicher Erlaubnis DEUTSCH_OHNE_BASIS=1 — gleicher Name wie in der App)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { abweichung, deutschLaden, rueckbauen, semantik } from '../tools/i18n/lib.mjs';
import { handAnwenden, handDateien, handLaden } from '../tools/i18n/hand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
const manifest = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau.json'), 'utf8'));
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const git = (...a) => execFileSync('git', ['-C', W, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
try {
  git('cat-file', '-e', `${manifest.basis}^{commit}`);
  git('cat-file', '-e', `${manifest.umbau}^{commit}`);
} catch {
  // ohne Ausgangs-Commit ist NICHTS geprüft — nie still grün (flacher Klon); überspringen nur, wenn ausdrücklich erlaubt
  if (process.env.DEUTSCH_OHNE_BASIS === '1') {
    console.log(`übersprungen (DEUTSCH_OHNE_BASIS=1): Ausgangs-Commit ${manifest.basis} nicht im Repo — Deutsch NICHT geprüft`);
    process.exit(0);
  }
  console.log(`FEHLER  Ausgangs-Commit ${manifest.basis} nicht im Repo (flacher Klon?) — Deutsch NICHT geprüft.`);
  console.log('        Abhilfe: git fetch --unshallow · bewusst überspringen nur mit DEUTSCH_OHNE_BASIS=1');
  process.exit(1);
}
const lies = (f) => readFileSync(path.join(W, f), 'utf8');
const deOrdner = path.join(W, 'src/i18n/de');
const deDateien = readdirSync(deOrdner).filter((f) => f.endsWith('.ts')).map((f) => path.join(deOrdner, f));
const DE = deutschLaden(deDateien);

const HAND = handLaden(W);
const basisVon = (rel) => handAnwenden(rel, git('show', `${manifest.basis}:${rel}`), HAND);
console.log(`\n[0] Handänderungen am Ausgangsstand: ${HAND.length} in ${handDateien(HAND).length} Dateien`);
{
  check('jede mit Grund und Test', HAND.every((a) => a.grund && a.test && a.ersetzen.length), HAND.filter((a) => !a.grund || !a.test).map((a) => a.datei));
  let ok1 = true;
  for (const d of handDateien(HAND)) {
    try {
      basisVon(d);
    } catch (e) {
      ok1 = false;
      console.log('   ', e.message.split('\n')[0]);
    }
  }
  check('jeder Ausschnitt genau einmal (bzw. genau n-mal) im Ausgangsstand', ok1);
  const fehlen = handDateien(HAND).filter((d) => !manifest.dateien.includes(d) && !(manifest.vonHand ?? []).includes(d));
  check('jede geänderte Datei wird geprüft (umgebaut oder vonHand)', fehlen.length === 0, fehlen);
}

const PRUEF = [...manifest.dateien, ...(manifest.vonHand ?? [])];
// Dateien und deutsche Wörterbücher, wie sie im Umbau-Commit standen
const imUmbau = (rel) => git('show', `${manifest.umbau}:${rel}`);
const gabEsImUmbau = (rel) => !!git('ls-tree', '--name-only', manifest.umbau, '--', rel).trim();
const DE_UMBAU = (() => {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'de-umbau-'));
  try {
    return deutschLaden(
      git('ls-tree', '--name-only', manifest.umbau, '--', 'src/i18n/de/').split('\n').filter((f) => f.endsWith('.ts')).map((rel) => {
        const f = path.join(tmp, path.basename(rel));
        writeFileSync(f, imUmbau(rel));
        return f;
      }),
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
})();
console.log(`\n[1] Rückbau des Umbaus ${manifest.umbau.slice(0, 7)} = Ausgangsstand ${manifest.basis.slice(0, 7)} (${manifest.dateien.length} umgebaute Dateien + ${(manifest.vonHand ?? []).length} mit Zusatz, ${Object.keys(DE_UMBAU).length} Texte)`);
{
  const benutzt = new Set();
  let gleich = 0;
  const falsch = [];
  for (const rel of PRUEF) {
    const jetzt = imUmbau(rel);
    const r = rueckbauen(jetzt, rel, DE_UMBAU);
    for (const m of jetzt.matchAll(/\$t(?:j|De)?\('([^']+)'/g)) benutzt.add(m[1]);
    if (r.fehlt.length) {
      falsch.push(`${rel}: Schlüssel fehlen ${r.fehlt.slice(0, 3).join(', ')}`);
      continue;
    }
    const a = semantik(basisVon(rel), rel);
    // beide Rückbau-Arten: streng (Beweis) und „natürlich“ (das sehen die Quelltext-Tests über tests/i18n-quelle.mjs)
    const d = abweichung(a, semantik(r.text, rel)) ?? abweichung(a, semantik(rueckbauen(jetzt, rel, DE_UMBAU, { jsxNatuerlich: true, jsxZeichen: manifest.jsxZeichen ?? {} }).text, rel));
    if (d) falsch.push(`${rel} @${d.i}\n      vorher:  ${d.vorher}\n      nachher: ${d.nachher}`);
    else gleich++;
  }
  check(`${gleich} von ${PRUEF.length} Dateien nach Rückbau gleich dem Ausgangsstand`, falsch.length === 0, '\n    ' + falsch.slice(0, 5).join('\n    '));
  // Texte, die nur eine neue Datei benutzt (umbau.json „neu“ mit Grund + Test — z. B. aussendienst/tourTexte.ts, setzt die
  // Text-Tabellen der Tour-Kopien), zählen auch als benutzt
  for (const k of manifest.neu ?? []) if (k.grund && k.pruefung && gabEsImUmbau(k.datei)) for (const m of imUmbau(k.datei).matchAll(/\$t(?:j|De)?\('([^']+)'/g)) benutzt.add(m[1]);
  const unbenutzt = Object.keys(DE_UMBAU).filter((k) => !benutzt.has(k));
  check(`jeder deutsche Text des Umbaus wird benutzt (${benutzt.size})`, unbenutzt.length === 0, unbenutzt.slice(0, 8));
  // nicht umgebaute Dateien sind unverändert (außer dem Kern selbst und den Wörterbüchern)
  const geaendert = git('diff', '--name-only', manifest.basis, manifest.umbau, '--', 'src').split('\n').filter(Boolean);
  // Kopien der App-Quelle (z. B. Auftraggeber-Mail) prüft ihr eigener Test (Fingerabdruck = App-Stand)
  // neue Dateien (umbau.json „neu“: Grund + Test) gab es im Ausgangsstand nicht — sie erreicht nur eine geprüfte Handänderung
  const neu = (manifest.neu ?? []).filter((k) => k.grund && k.pruefung && existsSync(path.join(W, k.pruefung.split(' ')[0])) && !git('ls-tree', '--name-only', manifest.basis, '--', k.datei).trim());
  const erlaubt = new Set([...PRUEF, ...(manifest.kopien ?? []).map((k) => k.datei), ...neu.map((k) => k.datei)]);
  // Übersetzungen der Kunden-Seiten (src/kunden/texte/<code>.ts: nur die 12 weiteren Sprachen, Deutsch + Englisch stehen in
  // kundenTexte.ts und bleiben hier geprüft; Wortlaut prüfen tests/kunden-sprache(n).test.mjs) zählen wie src/i18n/
  const uebersetzung = (f) => f.startsWith('src/i18n/') || /^src\/kunden\/texte\/[a-z]{2}\.ts$/.test(f);
  const fremd = geaendert.filter((f) => !erlaubt.has(f) && !uebersetzung(f) && gabEsImUmbau(f));
  check('sonst keine Datei unter src/ geändert (außer src/i18n/ und src/kunden/texte/, den Zusätzen aus tools/i18n/zusaetze.json, den App-Kopien und neuen Dateien mit Grund + Test)', fremd.length === 0, fremd);
}

console.log('\n[1b] Heute: Schlüssel und Wörterbuch passen zusammen, andere Bereiche bleiben Deutsch');
{
  // ObjektDex-Bereich (21.12.2026): eigener Umbau mit eigenem Beweis (tests/i18n-od-deutsch-unveraendert.test.mjs)
  const od = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-od.json'), 'utf8'));
  // TourDex-Bereich (24.12.2026): ebenso (tests/i18n-td-deutsch-unveraendert.test.mjs)
  const td = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-td.json'), 'utf8'));
  // CraftDex-Bereich (24.12.2026): ebenso (tests/i18n-cd.test.mjs)
  const cd = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-cd.json'), 'utf8'));
  // DokuDex-Bereich (24.12.2026): ebenso (tests/i18n-dk.test.mjs)
  const dk = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-dk.json'), 'utf8'));
  // KfzDex-Bereich (24.12.2026): ebenso (tests/i18n-kd.test.mjs)
  const kd = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-kd.json'), 'utf8'));
  const quellen = readdirSync(path.join(W, 'src'), { recursive: true })
    .map((f) => 'src/' + String(f).replace(/\\/g, '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.startsWith('src/i18n/'));
  const benutzt = new Set();
  const fehlt = [];
  const mitTexten = [];
  for (const rel of quellen) {
    const text = lies(rel);
    const k = [...text.matchAll(/\$t(?:j|De)?\('([^']+)'/g)].map((m) => m[1]);
    if (k.length) mitTexten.push(rel);
    for (const s of k) {
      benutzt.add(s);
      if (DE[s] === undefined) fehlt.push(`${rel}: ${s}`);
    }
  }
  check(`jeder benutzte Schlüssel hat einen deutschen Text (${benutzt.size} in ${mitTexten.length} Dateien)`, benutzt.size > 3000 && fehlt.length === 0, fehlt.slice(0, 8));
  // Teile od*, td*, cd, dk und kd*: Benutzung prüft der eigene Test (auch Schlüssel-Tabellen)
  const odTeile = deutschLaden(deDateien.filter((f) => /^(od|td|cd|dk|kd)/.test(path.basename(f))));
  const unbenutzt = Object.keys(DE).filter((k) => !benutzt.has(k) && !(k in odTeile));
  check('jeder deutsche Text wird benutzt', unbenutzt.length === 0, unbenutzt.slice(0, 8));
  const bekannt = new Set([...PRUEF, ...(manifest.kopien ?? []).map((k) => k.datei), ...(manifest.neu ?? []).map((k) => k.datei), ...od.dateien, ...(od.rahmen ?? []), ...td.dateien, ...(td.rahmen ?? []), ...cd.dateien, ...dk.dateien, ...kd.dateien]);
  const fremd = mitTexten.filter((f) => !bekannt.has(f) && !/^src\/(winterdex|objektdex|tourdex|craftdex|dokudex|kfzdex)\//.test(f));
  check('Übersetzungen nur in WinterDex, ObjektDex, TourDex, CraftDex, DokuDex, KfzDex und den angemeldeten Rahmen-Dateien (andere Apps bleiben Deutsch)', fremd.length === 0, fremd);
}

console.log('\n[2] Kern: Deutsch genau wie bisher');
{
  const K = await import(pathToFileURL(path.join(W, 'src/i18n/index.ts')).href);
  for (const f of deDateien) await import(pathToFileURL(f).href);
  const reg = K.deutscheTexte();
  check('angemeldete Texte = Wörterbuch-Dateien (Anzahl und Wortlaut)', Object.keys(reg).length === Object.keys(DE).length && Object.keys(DE).every((k) => reg[k] === DE[k]));
  check('Sprache in Node: Deutsch', K.sprache() === 'de');
  K.registrieren({ 'test.a': 'Noch {{n}} Tage – {{x}}/{{y}}/{{z}}/{{o}}', 'test.b': 'ohne' });
  const o = { toString: () => 'OBJ' };
  const vorlage = (n, x, y, z) => `Noch ${n} Tage – ${x}/${y}/${z}/${o}`;
  const faelle = [[3, null, undefined, 0], ['5', '', false, -0], [1.5, NaN, true, 'a{{b}}']];
  check('Platzhalter wie im Template-Literal (null, undefined, 0, -0, NaN, false, Objekt, „{{“ im Wert)', faelle.every(([n, x, y, z]) => K.$t('test.a', { n, x, y, z, o }) === vorlage(n, x, y, z)), faelle.map(([n, x, y, z]) => K.$t('test.a', { n, x, y, z, o })));
  check('ohne Werte: Text unverändert; unbekannter Platzhalter bleibt stehen', K.$t('test.b') === 'ohne' && K.$t('test.a', { n: 1 }) === 'Noch 1 Tage – {{x}}/{{y}}/{{z}}/{{o}}');
  check('$gebiet: auf Deutsch genau das übergebene Gebiet', K.$gebiet('de-DE') === 'de-DE' && K.$gebiet('de-AT') === 'de-AT');
  K.spracheFuerTest('en', { 'test.b': 'without' });
  check('andere Sprache: $t übersetzt, $tDe bleibt Deutsch, fehlender Schlüssel → Deutsch', K.$t('test.b') === 'without' && K.$tDe('test.b') === 'ohne' && K.$t('test.a', { n: 2, x: 1, y: 2, z: 3, o }) === vorlage(2, 1, 2, 3));
  K.spracheFuerTest('de', null);
  check('zurück auf Deutsch', K.$t('test.b') === 'ohne');
}

console.log('\n[4] Sprache: Deutsch bleibt, wo es war');
{
  const { spracheErmitteln } = await import(pathToFileURL(path.join(W, 'src/i18n/wahl.ts')).href);
  const u = (x) => spracheErmitteln({ pfad: '/app/winterdex', suche: '', gespeichert: null, browser: ['en-US', 'en'], zone: 'America/New_York', ...x });
  check('außerhalb von WinterDex und ObjektDex immer Deutsch (Start, andere Apps, Kunden-Seiten), auch mit ?l=en und gespeicherter Wahl',
    ['/', '/app/objektdexx', '/app/feuerdex/x', '/nachweis', '/abmelden', '/app/winterdexx'].every((pfad) => u({ pfad, suche: '?l=en', gespeichert: 'en' }) === 'de'));
  check('DACH-Zeitzone → Deutsch, auch bei englischem/französischem Browser', ['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Vaduz', 'Europe/Busingen'].every((zone) => u({ zone }) === 'de' && u({ zone, browser: ['fr-CH'] }) === 'de'));
  check('deutscher Browser → Deutsch (überall)', u({ browser: ['de-AT', 'en'], zone: 'Europe/Madrid' }) === 'de' && u({ browser: ['de'] }) === 'de');
  check('ohne Browser-Angabe → Deutsch', u({ browser: [], zone: '' }) === 'de');
  check('englischer Browser in New York → Englisch; finnischer in Helsinki → Finnisch; Spanisch → Englisch', u({}) === 'en' && u({ browser: ['fi-FI'], zone: 'Europe/Helsinki' }) === 'fi' && u({ browser: ['es-ES'], zone: 'Europe/Madrid' }) === 'en');
  check('Wahl/?l= gehen vor (auch Deutsch), konto:… wie Wahl, no/nn → nb', u({ gespeichert: 'de' }) === 'de' && u({ suche: '?l=sv' }) === 'sv' && u({ gespeichert: 'konto:pl' }) === 'pl' && u({ suche: '?x=1&l=no' }) === 'nb');
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
