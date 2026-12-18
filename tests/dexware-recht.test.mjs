// Prüft die Links auf die Rechtstexte von dexware.app in der Sprache der Seite (src/lib/dexwareRecht.ts, Update 2, U8):
//   [1] Regel: Deutsch/ohne Sprache → genau die bisherigen Adressen; 13 Sprachen → /<sprache>/; no/nn → nb; sonst /en/
//   [2] Einbau: Kasse, Abo-Seite, WebBuy, Fußzeile (LegalLinks), „Verträge hier kündigen“/„Vertrag widerrufen“ (einzelKasse)
//       nehmen die Regel; auf Deutsch dieselben Adressen wie vorher, in einer anderen Sprache die Sprachfassung
//   [3] Abgrenzung: WinterDex-Rechtstexte (lib/rechtsUrl.ts) und Apps mit eigener Website bleiben, wie sie sind
//   Aufruf:  node tests/dexware-recht.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const D = await import(pathToFileURL(path.join(root, 'src/lib/dexwareRecht.ts')).href);
const I = await import(pathToFileURL(path.join(root, 'src/i18n/index.ts')).href);
const E = await import(pathToFileURL(path.join(root, 'src/lib/einzelKasse.ts')).href);
const R = await import(pathToFileURL(path.join(root, 'src/apps/registry.ts')).href);

let ok = 0;
let bad = 0;
function check(name, cond, detail) {
  if (cond) ok += 1;
  else bad += 1;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
const teil = (t) => console.log(`\n[${t}]`);
const lies = (f) => readFileSync(path.join(root, f), 'utf8');
const J = JSON.stringify;

teil('1 Regel');
{
  const SEITEN = ['agb', 'datenschutz', 'impressum', 'erstattung', 'kuendigen', 'widerrufen', 'konto-loeschen'];
  const de = SEITEN.every((s) => [null, undefined, '', 'de', 'DE', 'de-AT', 'de_CH'].every((l) => D.dexwareRechtUrl(s, '', l) === `https://dexware.app/${s}.html`));
  check('Deutsch oder ohne Sprache: genau die bisherigen Adressen dexware.app/<seite>.html (alle 7 Seiten)', de);
  const SPR = ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'];
  check('13 Sprachen mit eigener Fassung → dexware.app/<sprache>/<seite>.html', SPR.every((l) => D.dexwareRechtUrl('agb', '', l) === `https://dexware.app/${l}/agb.html`),
    SPR.map((l) => D.dexwareRechtUrl('agb', '', l)));
  check('no/nn/nb-NO → nb; en-US/fr-CA → Grundsprache', ['no', 'nn', 'nb-NO'].every((l) => D.dexwareRechtSprache(l) === 'nb') && D.dexwareRechtSprache('en-US') === 'en' && D.dexwareRechtSprache('fr-CA') === 'fr');
  check('andere Sprache (es, pt, tr) → /en/', ['es', 'pt', 'tr'].every((l) => D.dexwareRechtSprache(l) === 'en'));
  check('Suche wird angehängt (?app=winterdex)', D.dexwareRechtUrl('kuendigen', '?app=winterdex', 'fr') === 'https://dexware.app/fr/kuendigen.html?app=winterdex' &&
    D.dexwareRechtUrl('widerrufen', '?app=winterdex', 'de') === 'https://dexware.app/widerrufen.html?app=winterdex');
  check('ohne Sprach-Angabe gilt die Sprache der Seite (Node: Deutsch)', D.dexwareRechtUrl('agb') === 'https://dexware.app/agb.html' &&
    J(D.dexwareRecht()) === J({ agb: 'https://dexware.app/agb.html', datenschutz: 'https://dexware.app/datenschutz.html', erstattung: 'https://dexware.app/erstattung.html' }));
  I.spracheFuerTest('cs', {});
  check('Seite auf Tschechisch → dexwareRecht() zeigt auf /cs/', J(D.dexwareRecht()) === J({ agb: 'https://dexware.app/cs/agb.html', datenschutz: 'https://dexware.app/cs/datenschutz.html', erstattung: 'https://dexware.app/cs/erstattung.html' }), D.dexwareRecht());
  I.spracheFuerTest('de', null);
}

teil('2 Einbau');
{
  const kasse = lies('src/components/PaddleKasse.tsx');
  check('Kasse: Links unter der Kasse aus dexwareRecht() (Apps mit eigener Marke geben recht= weiter mit)', /\n\s+recht = dexwareRecht\(\),\r?\n/.test(kasse) && !/RECHT_DEXWARE/.test(kasse));
  const abo = lies('src/components/AboPage.tsx');
  check('Abo-Seite: Widerruf & Erstattung und AGB (je 2×) über dexwareRechtUrl, keine feste dexware.app-Rechtsadresse mehr',
    (abo.match(/href=\{dexwareRechtUrl\('erstattung'\)\}/g) ?? []).length === 2 && (abo.match(/href=\{dexwareRechtUrl\('agb'\)\}/g) ?? []).length === 2 &&
      !/https:\/\/dexware\.app\/(agb|erstattung|datenschutz|impressum)\.html/.test(abo));
  const web = lies('src/components/WebBuy.tsx');
  check('WebBuy: dasselbe', /href=\{dexwareRechtUrl\('erstattung'\)\}/.test(web) && /href=\{dexwareRechtUrl\('agb'\)\}/.test(web) && !/https:\/\/dexware\.app\/(agb|erstattung)\.html/.test(web));
  const fuss = lies('src/components/LegalLinks.tsx');
  check('Fußzeile: ohne base/seiten → dexwareRechtUrl (Impressum, Datenschutz, AGB); mit base (eigene Marke) wie bisher',
    ['impressum', 'datenschutz', 'agb'].every((s) => fuss.includes(`seiten?.${s} ?? (base ? \`\${base}/${s}.html\` : dexwareRechtUrl('${s}'))`)) && !/base = 'https:\/\/dexware\.app'/.test(fuss));
  // Verträge kündigen / Vertrag widerrufen (zentrale Seiten)
  const live = Object.entries(E.EINZEL_KASSEN ?? {}).find(([id, k]) => k.live && !E.KUENDIGUNG_SEITE.includes(id));
  if (live) {
    const [id, k] = live;
    const app = R.getApp(id);
    check(`Kündigen/Widerrufen (${id}) auf Deutsch wie bisher: dexware.app/kuendigen.html?app=${k.kuerzel}`,
      E.kuendigenUrl(app) === `https://dexware.app/kuendigen.html?app=${k.kuerzel}` && E.widerrufenUrl(app) === `https://dexware.app/widerrufen.html?app=${k.kuerzel}`, [E.kuendigenUrl(app), E.widerrufenUrl(app)]);
    I.spracheFuerTest('ro', {});
    check(`… Seite auf Rumänisch: dexware.app/ro/kuendigen.html?app=${k.kuerzel}`,
      E.kuendigenUrl(app) === `https://dexware.app/ro/kuendigen.html?app=${k.kuerzel}` && E.widerrufenUrl(app) === `https://dexware.app/ro/widerrufen.html?app=${k.kuerzel}`, [E.kuendigenUrl(app), E.widerrufenUrl(app)]);
    I.spracheFuerTest('de', null);
  } else check('Kündigen/Widerrufen: eine live verkaufte App zum Prüfen gefunden', false, 'keine App mit live-Kasse in EINZEL_KASSEN');
  const ek = lies('src/lib/einzelKasse.ts');
  check('einzelKasse: zentrale Seiten über dexwareRechtUrl mit ?app=<kürzel>', /dexwareRechtUrl\('kuendigen', `\?app=\$\{kuerzel\}`\)/.test(ek) && /dexwareRechtUrl\('widerrufen', `\?app=\$\{kuerzel\}`\)/.test(ek));
}

teil('3 Abgrenzung');
{
  const ek = lies('src/lib/einzelKasse.ts');
  check('Apps mit eigener Kündigungsseite (Wechselzeit, DokuDex, TourDex, CraftDex) bleiben auf ihrer Website', /KUENDIGUNG_SEITE\.includes\(app\.id\) \? `\$\{app\.landingUrl\}\/kuendigen\.html`/.test(ek));
  const ru = lies('src/lib/rechtsUrl.ts');
  check('WinterDex-Rechtstexte (lib/rechtsUrl.ts, Kopie in App und Edge) unberührt: keine dexware.app-Regel darin', !/dexwareRecht/.test(ru) && /RECHT_WEB = 'https:\/\/winterdex\.dexware\.app'/.test(ru));
  check('dexwareRecht nutzt rechtDeutsch aus rechtsUrl (dieselbe Deutsch-Erkennung wie WinterDex)', /import \{ rechtDeutsch \} from '\.\/rechtsUrl';/.test(lies('src/lib/dexwareRecht.ts')));
}

console.log(`\n${bad === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${bad} Fehler`);
process.exit(bad === 0 ? 0 : 1);
