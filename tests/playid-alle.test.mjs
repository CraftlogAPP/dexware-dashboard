// Prüft, dass jede öffentliche Play-App im Dashboard ihren Paketnamen (playId) hat — sonst fehlt in den „Ersten Schritten“
// der Knopf bzw. QR-Code „App aufs Handy“ (gefunden 02.12.2026: CraftDex, DokuDex, TourDex, Laufzettel ohne Knopf).
// Die Paketnamen stammen aus den app.json der Apps (umbenannte Apps behalten ihren alten Namen) und müssen zur Landing passen.
//
//   Aufruf:  node tests/playid-alle.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { appOrdner } from './app-stand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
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
const R = await import(pathToFileURL(path.join(root, 'src/apps/registry.ts')).href);

let fehler = 0;
function check(name, ok, info) {
  console.log(`${ok ? '✔' : '✘'} ${name}${ok || info === undefined ? '' : ' → ' + JSON.stringify(info)}`);
  if (!ok) fehler++;
}

// Öffentlich bei Google Play (Stand 02.12.2026; AngebotDex seit Bau-Runde D 28.11.). ObjektDex ist noch nicht öffentlich →
// bewusst ohne playId, beim Start eintragen (Go-Live-Liste). BaumDex läuft über das eigene Portal (status external).
const SOLL = {
  craftdex: 'com.craftlog.app',
  dokudex: 'com.archio.app',
  tourdex: 'com.routelog.app',
  schutzdex: 'com.safedex.app',
  pruefdex: 'de.pruefdex.app',
  winterdex: 'com.winterdex.app',
  kfzdex: 'com.kfzdex.app',
  spieldex: 'com.spieldex.app',
  regaldex: 'com.regaldex.app',
  feuerdex: 'com.feuerdex.app',
  geruestdex: 'com.geruestdex.app',
  toredex: 'com.toredex.app',
  gurtdex: 'com.gurtdex.app',
  hebedex: 'com.hebedex.app',
  leiterdex: 'com.leiterdex.app',
  pinndex: 'com.laufzettel.app',
  wechselzeit: 'com.wechselzeit.app',
  mietzeuge: 'com.mietzeuge.app',
  installateurdex: 'com.installateurdex.app',
};
for (const [id, pk] of Object.entries(SOLL)) {
  check(`${id}: playId = ${pk}`, R.getApp(id)?.playId === pk, R.getApp(id)?.playId ?? null);
}

// Jede sichtbare Dashboard-App (nicht unlisted, nicht extern) steht in SOLL — oder ist ausdrücklich als „noch nicht bei Play“ bekannt
const NOCH_NICHT_BEI_PLAY = new Set(['objektdex']);
const ohne = R.APPS.filter((a) => a.status !== 'external' && a.unlisted !== true && !a.playId && !NOCH_NICHT_BEI_PLAY.has(a.id)).map((a) => a.id);
check('keine sichtbare App ohne playId (außer noch nicht bei Play)', ohne.length === 0, ohne);

// Gleich wie die Landing (landing-system/apps/<datei>.js), wenn der Baukasten auf diesem Rechner liegt
const landing = `${appOrdner('dexware-suite')}/landing-system/apps`;
const DATEI = { pinndex: 'laufzettel' };
if (existsSync(landing)) {
  const abweichend = [];
  for (const [id, pk] of Object.entries(SOLL)) {
    const f = path.join(landing, `${DATEI[id] ?? id}.js`);
    if (!existsSync(f)) continue;
    const m = /playId:\s*'([^']+)'/.exec(readFileSync(f, 'utf8'));
    if (m && m[1] !== pk) abweichend.push({ id, landing: m[1], dashboard: pk });
  }
  check('playId wie auf der Landing', abweichend.length === 0, abweichend);
}

console.log(fehler ? `\n${fehler} Fehler` : '\nalles grün');
process.exit(fehler ? 1 : 0);
