// DEUTSCH UNVERÄNDERT im TourDex-Bereich (Mehrsprachigkeit Dashboard, 24.12.2026): Der Umbau auf $t('schlüssel')
// (tools/i18n/umbau-td.mjs) darf für deutsche Nutzer NICHTS geändert haben.
//   [1] Beweis des Umbaus, an zwei festen Commits (tools/i18n/umbau-td.json): „basis“ (davor) und „umbau“ (genau das
//       Ergebnis des Werkzeugs). In jeder umgebauten Datei des Commits „umbau“ jeden Aufruf $t/$tj/$tDe('k', …) und
//       $gebiet('…') durch den deutschen Text aus den Wörterbüchern DIESES Commits ersetzen → Syntaxbaum (Knotenarten, Namen,
//       Zeichenketten-WERTE, JSX-Text wie React ihn zeigt) GLEICH dem Stand „basis“. Fehlt „umbau“ (während des Umbaus),
//       gilt der Stand auf der Platte.
//   [2] Heute: jeder Schlüssel, den der TourDex-Bereich benutzt, steht in src/i18n/de/; jeder Text der Teile td* wird
//       benutzt. (Spätere Änderungen an den Dateien sind normale Entwicklung — sie ändern den Beweis [1] nicht.)
//   [3] Sprache: /app/tourdex folgt denselben Regeln wie /app/winterdex — im DACH-Raum und mit deutschem Browser Deutsch.
//   node tests/i18n-td-deutsch-unveraendert.test.mjs     (braucht git mit beiden Commits; flacher Klon = FEHLER,
//   überspringen nur mit DEUTSCH_OHNE_BASIS=1 — wie tests/i18n-deutsch-unveraendert.test.mjs)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { abweichung, deutschLaden, rueckbauen, semantik } from '../tools/i18n/lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
const manifest = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau-td.json'), 'utf8'));
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const git = (...a) => execFileSync('git', ['-C', W, ...a], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
for (const c of [manifest.basis, manifest.umbau].filter(Boolean)) {
  try {
    git('cat-file', '-e', `${c}^{commit}`);
  } catch {
    if (process.env.DEUTSCH_OHNE_BASIS === '1') {
      console.log(`übersprungen (DEUTSCH_OHNE_BASIS=1): Commit ${c} nicht im Repo — Deutsch NICHT geprüft`);
      process.exit(0);
    }
    console.log(`FEHLER  Commit ${c} nicht im Repo (flacher Klon?) — Deutsch NICHT geprüft.`);
    console.log('        Abhilfe: git fetch --unshallow · bewusst überspringen nur mit DEUTSCH_OHNE_BASIS=1');
    process.exit(1);
  }
}
const lies = (f) => readFileSync(path.join(W, f), 'utf8');
const TEILE = Object.keys(manifest.teile ?? {});

console.log(`\n[1] Rückbau des Umbaus ${manifest.umbau ? manifest.umbau.slice(0, 7) : '(Stand auf der Platte)'} = Ausgangsstand ${manifest.basis.slice(0, 7)}`);
{
  const nach = (rel) => (manifest.umbau ? git('show', `${manifest.umbau}:${rel}`) : lies(rel));
  // deutsche Wörterbücher des Umbau-Commits (alle Teile: Dateien des Bereichs benutzen auch schon vorhandene Schlüssel nicht)
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'td-de-'));
  let DE;
  try {
    const dateien = TEILE.map((t) => {
      const f = path.join(tmp, `${t}.ts`);
      writeFileSync(f, nach(`src/i18n/de/${t}.ts`));
      return f;
    });
    DE = deutschLaden(dateien);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  check(`Teile ${TEILE.join(', ')}: ${Object.keys(DE).length} Texte, wie im Verzeichnis (${Object.values(manifest.teile).reduce((a, n) => a + n, 0)})`, Object.keys(DE).length === Object.values(manifest.teile).reduce((a, n) => a + n, 0));
  let gleich = 0;
  const falsch = [];
  const benutzt = new Set();
  for (const rel of manifest.dateien) {
    const jetzt = nach(rel);
    for (const m of jetzt.matchAll(/\$t(?:j|De)?\('([^']+)'/g)) benutzt.add(m[1]);
    const r = rueckbauen(jetzt, rel, DE);
    if (r.fehlt.length) {
      falsch.push(`${rel}: Schlüssel fehlen ${r.fehlt.slice(0, 3).join(', ')}`);
      continue;
    }
    const a = semantik(git('show', `${manifest.basis}:${rel}`), rel);
    const d = abweichung(a, semantik(r.text, rel)) ?? abweichung(a, semantik(rueckbauen(jetzt, rel, DE, { jsxNatuerlich: true, jsxZeichen: manifest.jsxZeichen ?? {} }).text, rel));
    if (d) falsch.push(`${rel} @${d.i}\n      vorher:  ${d.vorher}\n      nachher: ${d.nachher}`);
    else gleich++;
  }
  check(`${gleich} von ${manifest.dateien.length} Dateien nach Rückbau gleich dem Ausgangsstand`, falsch.length === 0, '\n    ' + falsch.slice(0, 5).join('\n    '));
  const unbenutzt = Object.keys(DE).filter((k) => !benutzt.has(k));
  check(`jeder Text des Umbaus wird benutzt (${benutzt.size})`, unbenutzt.length === 0, unbenutzt.slice(0, 8));
  if (manifest.umbau) {
    // der Umbau-Commit ändert unter src/ nur die umgebauten Dateien und die neuen deutschen Teile
    const geaendert = git('diff', '--name-only', manifest.basis, manifest.umbau, '--', 'src').split('\n').filter(Boolean);
    const erlaubt = new Set([...manifest.dateien, ...TEILE.map((t) => `src/i18n/de/${t}.ts`)]);
    const fremd = geaendert.filter((f) => !erlaubt.has(f));
    check('der Umbau ändert unter src/ nur die umgebauten Dateien und die deutschen Teile td*', fremd.length === 0, fremd);
  }
}

console.log('\n[2] Heute: Schlüssel und Wörterbuch passen zusammen');
{
  const deOrdner = path.join(W, 'src/i18n/de');
  const alle = deutschLaden(readdirSync(deOrdner).filter((f) => f.endsWith('.ts')).map((f) => path.join(deOrdner, f)));
  const td = deutschLaden(readdirSync(deOrdner).filter((f) => /^td.*\.ts$/.test(f)).map((f) => path.join(deOrdner, f)));
  const dateien = [...git('ls-files', 'src/tourdex').split('\n').filter((f) => /\.(ts|tsx)$/.test(f)), ...(manifest.rahmen ?? [])];
  const benutzt = new Set();
  const fehlt = [];
  for (const rel of dateien) {
    let text;
    try {
      text = lies(rel);
    } catch {
      continue;
    }
    for (const m of text.matchAll(/\$t(?:j|De)?\('([^']+)'/g)) {
      benutzt.add(m[1]);
      if (alle[m[1]] === undefined) fehlt.push(`${rel}: ${m[1]}`);
    }
    // Schlüssel-Tabellen von Hand (z. B. Vorlagen): 'od.…' als Zeichenkette
    for (const m of text.matchAll(/'(td\.[A-Za-z0-9_.#-]+)'/g)) benutzt.add(m[1]);
  }
  check(`jeder benutzte Schlüssel steht in src/i18n/de/ (${benutzt.size} in ${dateien.length} Dateien)`, fehlt.length === 0, fehlt.slice(0, 8));
  const unbenutzt = Object.keys(td).filter((k) => !benutzt.has(k));
  check(`jeder Text der Teile td* wird benutzt (${Object.keys(td).length})`, unbenutzt.length === 0, unbenutzt.slice(0, 8));
  const K = await import(pathToFileURL(path.join(W, 'src/i18n/index.ts')).href);
  for (const f of readdirSync(deOrdner).filter((x) => /^td.*\.ts$/.test(x))) await import(pathToFileURL(path.join(deOrdner, f)).href);
  const reg = K.deutscheTexte();
  check('die Teile td* melden zur Laufzeit genau diese Texte an', Object.keys(td).every((k) => reg[k] === td[k]));
}

console.log('\n[3] Sprache: TourDex wie WinterDex — Deutsch bleibt, wo es war');
{
  const { spracheErmitteln } = await import(pathToFileURL(path.join(W, 'src/i18n/wahl.ts')).href);
  const u = (x) => spracheErmitteln({ pfad: '/app/tourdex', suche: '', gespeichert: null, browser: ['en-US', 'en'], zone: 'America/New_York', ...x });
  check('DACH-Zeitzone → Deutsch, auch bei englischem Browser', ['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Vaduz', 'Europe/Busingen'].every((zone) => u({ zone }) === 'de'));
  check('deutscher Browser → Deutsch (überall); ohne Browser-Angabe → Deutsch', u({ browser: ['de-AT', 'en'], zone: 'Europe/Madrid' }) === 'de' && u({ browser: [], zone: '' }) === 'de');
  check('englischer Browser in New York → Englisch; finnischer in Helsinki → Finnisch; Unterseiten ebenso', u({}) === 'en' && u({ browser: ['fi-FI'], zone: 'Europe/Helsinki' }) === 'fi' && u({ pfad: '/app/tourdex/objekte', browser: ['pl'], zone: 'Europe/Warsaw' }) === 'pl');
  check('Wahl/?l= gehen vor (auch Deutsch)', u({ gespeichert: 'de' }) === 'de' && u({ suche: '?l=sv' }) === 'sv' && u({ gespeichert: 'konto:pl' }) === 'pl');
  const { mehrsprachigerBereich } = await import(pathToFileURL(path.join(W, 'src/i18n/wahl.ts')).href);
  check('Sprachwahl im Kopf: dieselben Bereiche', ['/app/winterdex', '/app/objektdex/x', '/app/tourdex/bericht'].every(mehrsprachigerBereich) && !['/', '/app/feuerdex', '/app/tourdexx', '/vorschau'].some(mehrsprachigerBereich));
  check('andere Bereiche bleiben Deutsch', ['/', '/app/feuerdex/x', '/app/tourdexx', '/nachweis'].every((pfad) => u({ pfad, suche: '?l=en', gespeichert: 'en' }) === 'de'));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
