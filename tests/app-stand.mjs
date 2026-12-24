// Ordner mit dem veröffentlichten Stand einer App (Hauptzweig auf GitHub), nicht der Arbeitsordner auf dem Desktop:
// Der hinkt oft viele Commits nach. Tests waren dadurch rot, obwohl alles stimmte, oder grün gegen alten Quelltext (24.12.2026).
//   const APP = appOrdner('TourDex');            // Ordner im Temp-Verzeichnis, je Commit nur einmal ausgepackt
//   const APP = appOrdner('TourDex', 'TOURDEX_APP'); // mit dieser Umgebungsvariable gilt der dort genannte Ordner
// Gibt es das Repo hier nicht (anderer Rechner), kommt der übliche Pfad zurück; die Tests überspringen den Vergleich dann.
// Es wird nichts aus dem Netz geholt: Es gilt der Stand vom letzten „git fetch“ im App-Repo.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const DESKTOP = 'C:/Users/2easy/Desktop';
const BILDER = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'mp4', 'mp3', 'wav', 'ttf', 'otf', 'pdf', 'jar', 'so', 'aab', 'apk'];

export function appOrdner(name, variable) {
  if (variable && process.env[variable]) return process.env[variable].replace(/\\/g, '/');
  const repo = `${DESKTOP}/${name}`;
  const git = (...a) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    // Hauptzweig: der auf GitHub eingestellte, sonst der jüngere von main und master (GurtDex hat ein altes main neben master)
    const kandidaten = ['origin/HEAD', 'origin/main', 'origin/master'].flatMap((r) => {
      try {
        return [{ r, sha: git('rev-parse', '--verify', `${r}^{commit}`), zeit: Number(git('log', '-1', '--format=%ct', r)) }];
      } catch {
        return [];
      }
    });
    if (!kandidaten.length) return repo;
    const { sha } = kandidaten[0].r === 'origin/HEAD' ? kandidaten[0] : kandidaten.sort((a, b) => b.zeit - a.zeit)[0];
    const basis = path.join(tmpdir(), 'dexware-app-stand');
    const ziel = path.join(basis, `${name}-${sha.slice(0, 12)}`);
    if (!existsSync(ziel)) {
      mkdirSync(basis, { recursive: true });
      const neu = mkdtempSync(path.join(basis, 'neu-'));
      try {
        execFileSync('git', ['-C', repo, 'archive', '--format=tar', '-o', path.join(neu, 'app.tar'), sha, '--', '.', ...BILDER.map((e) => `:(exclude,icase)*.${e}`)], { stdio: 'ignore' });
        mkdirSync(path.join(neu, 'app'));
        execFileSync('tar', ['-xf', 'app.tar', '-C', 'app'], { cwd: neu, stdio: 'ignore' });
        if (!existsSync(ziel)) renameSync(path.join(neu, 'app'), ziel); // erst fertig ausgepackt sichtbar, auch bei zwei Läufen zugleich
      } finally {
        rmSync(neu, { recursive: true, force: true });
      }
    }
    return ziel.replace(/\\/g, '/');
  } catch {
    return repo;
  }
}

/** Deutsche Texte einer mehrsprachigen App (…/src/i18n/de/*.ts, Zeilen „'schluessel': 'Text',“) als Schlüssel → Text. */
export function deTexte(src) {
  const ordner = path.join(src, 'i18n/de');
  const texte = {};
  if (!existsSync(ordner)) return texte;
  for (const f of readdirSync(ordner)) {
    if (!/\.(ts|js)$/.test(f)) continue;
    const t = readFileSync(path.join(ordner, f), 'utf8');
    for (const m of t.matchAll(/^\s*'([\w.-]+)':\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/gm)) texte[m[1]] = Function(`return ${m[2]}`)();
  }
  return texte;
}
