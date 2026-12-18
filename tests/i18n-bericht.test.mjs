// BERICHTSSPRACHE im Büro-Dashboard (Mehrsprachigkeit, Prüfbericht Punkt 22, 16.12.2026): Was an Kunden und Auftraggeber
// geht — Nachweis-PDF, Fahrt-PDF, Fahrtenbuch, Winterdienst-Plan, Schadenfall-Akte, Wasserzeichen, Begleittext zum
// Kunden-Link — folgt dem BETRIEB (org.berichtssprache, sonst Land), nicht der Sprache der Oberfläche.
//   [1] Sprache des Betriebs: wie die App (mobile/src/i18n/bericht.ts + PDF-Sprachen aus lib/rechtLaender.ts)
//   [2] Österreichischer Betrieb: Nachweise mit deutscher, englischer und finnischer Oberfläche Zeichen für Zeichen gleich
//       (auch Text-Konstanten der Module, die beim Laden in der Oberflächen-Sprache entstehen)
//   [3] Berichtssprache Englisch/Finnisch: gleich in jeder Oberfläche, wirklich übersetzt; Oberfläche bleibt, wie sie ist
//   [4] Kern: ohne geladenes Wörterbuch bleibt die Oberflächen-Sprache (nie ein Gemisch); danach alles zurück
//   [5] Aufrufer: jede Stelle, die einen Nachweis/Begleittext erzeugt, baut ihn in der Berichtssprache
//   node tests/i18n-bericht.test.mjs        (mit WINTERDEX_MOBILE=<…/mobile>: Abgleich [1] mit der App)
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handLaden } from '../tools/i18n/hand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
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
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');

// ---------------------------------------------------------------------------------------------------------------- [1]
console.log('\n[1] Berichtssprache des Betriebs (wie die App)');
const BE = await web('src/i18n/bericht.ts');
check('DE/AT/CH/LI und ohne Land → Deutsch', ['DE', 'AT', 'CH', 'LI', '', null, undefined, 'at'].every((l) => BE.berichtsSpracheFuerLand(l) === 'de'));
check('FI → fi, SE → sv, NO → nb, BE → fr, US/GB → en, EE/JP → en, unbekannt (ZZ) → en', BE.berichtsSpracheFuerLand('FI') === 'fi' && BE.berichtsSpracheFuerLand('SE') === 'sv' && BE.berichtsSpracheFuerLand('NO') === 'nb' && BE.berichtsSpracheFuerLand('BE') === 'fr' && BE.berichtsSpracheFuerLand('US') === 'en' && BE.berichtsSpracheFuerLand('GB') === 'en' && BE.berichtsSpracheFuerLand('EE') === 'en' && BE.berichtsSpracheFuerLand('JP') === 'en' && BE.berichtsSpracheFuerLand('ZZ') === 'en');
check('gespeicherte Wahl geht vor (auch Deutsch in Finnland), no/nn → nb, Unsinn → nach Land, ohne Betrieb → Deutsch', BE.berichtsSpracheVon({ land: 'AT', berichtssprache: 'en' }) === 'en' && BE.berichtsSpracheVon({ land: 'FI', berichtssprache: 'de' }) === 'de' && BE.berichtsSpracheVon({ land: 'AT', berichtssprache: 'no' }) === 'nb' && BE.berichtsSpracheVon({ land: 'FI', berichtssprache: 'xx' }) === 'fi' && BE.berichtsSpracheVon({ land: 'AT', berichtssprache: null }) === 'de' && BE.berichtsSpracheVon(null) === 'de');
{
  const mobile = process.env.WINTERDEX_MOBILE ?? [path.join(W, '../../../WinterDex-wt-intl/mobile'), path.join(W, '../../../WinterDex/mobile')].find((p) => existsSync(path.join(p, 'src/lib/rechtLaender.ts')));
  if (!mobile || !existsSync(path.join(mobile, 'src/lib/rechtLaender.ts'))) console.log('  (übersprungen: WinterDex-App mit lib/rechtLaender.ts nicht gefunden — WINTERDEX_MOBILE setzen)');
  else {
    const q = readFileSync(path.join(mobile, 'src/lib/rechtLaender.ts'), 'utf8');
    const app = {};
    for (const m of q.matchAll(/\n {2}([A-Z]{2}): \{(?:(?!\n {2}[A-Z]{2}: \{)[\s\S])*?pdfSprachen: \[([^\]]*)\]/g)) app[m[1]] = [...m[2].matchAll(/'([a-z]{2})'/g)].map((x) => x[1]);
    const hier = readFileSync(path.join(W, 'src/i18n/bericht.ts'), 'utf8');
    const unsere = {};
    for (const m of hier.matchAll(/^ {2}([A-Z]{2}): \[([^\]]*)\],$/gm)) unsere[m[1]] = [...m[2].matchAll(/'([a-z]{2})'/g)].map((x) => x[1]);
    const abw = [...new Set([...Object.keys(app), ...Object.keys(unsere)])].filter((l) => JSON.stringify(app[l]) !== JSON.stringify(unsere[l]));
    check(`PDF-Sprachen je Land gleich mit der App (${Object.keys(app).length} Länder)`, Object.keys(app).length >= 20 && abw.length === 0, abw.map((l) => `${l}: App ${app[l]} / hier ${unsere[l]}`));
    const appBericht = readFileSync(path.join(mobile, 'src/i18n/bericht.ts'), 'utf8');
    check('… und dieselbe Regel (DE/AT/CH/LI/ohne Land → de, sonst erste PDF-Sprache, sonst en)', appBericht.includes(`if (!l || l === 'DE' || l === 'AT' || l === 'CH' || l === 'LI') return 'de';`) && hier.includes(`if (!l || l === 'DE' || l === 'AT' || l === 'CH' || l === 'LI') return 'de';`));
  }
}

// ---------------------------------------------------------------------------------------------------------------- [2]
// Jeder Lauf ein eigener Node-Prozess: Text-Konstanten der Module entstehen beim Laden in der Sprache der Oberfläche
const bau = (ui, land, wahl) => JSON.parse(execFileSync(process.execPath, [path.join(here, 'i18n-bericht-bau.mjs'), ui, land, ...(wahl ? [wahl] : [])], { encoding: 'utf8', maxBuffer: 1e8 }));
const KUNDE = ['nachweis', 'fahrt', 'fahrtFrei', 'fahrtenbuch', 'plan', 'akte', 'akteLeer', 'wasserzeichen', 'kundenMail'];
const unterschied = (a, b) => {
  const aus = [];
  for (const k of KUNDE) {
    if (a[k] === b[k]) continue;
    let i = 0;
    while (i < a[k].length && a[k][i] === b[k][i]) i++;
    aus.push(`${k} @${i}: ${JSON.stringify(a[k].slice(Math.max(0, i - 40), i + 60))} ≠ ${JSON.stringify(b[k].slice(Math.max(0, i - 40), i + 60))}`);
  }
  return aus;
};
console.log('\n[2] Österreichischer Betrieb: Nachweise Deutsch — egal in welcher Sprache das Büro arbeitet');
const atDe = bau('de', 'AT');
const atEn = bau('en', 'AT');
const atFi = bau('fi', 'AT');
check('Berichtssprache AT → de', atDe.sprache === 'de' && atEn.sprache === 'de');
check('englische Oberfläche: alle Nachweise + Begleittext Zeichen für Zeichen wie mit deutscher', unterschied(atDe, atEn).length === 0, unterschied(atDe, atEn));
check('finnische Oberfläche: ebenso', unterschied(atDe, atFi).length === 0, unterschied(atDe, atFi));
check('Oberfläche bleibt dabei in ihrer Sprache (Foto-Anhang / Photo appendix)', atDe.oberflaeche === 'Foto-Anhang' && atEn.oberflaeche === 'Photo appendix');
check('nach dem Bericht: Text-Konstanten und Sprache wieder wie die Oberfläche', [atDe, atEn, atFi].every((x) => x.zurueck === 'true'));
check('deutscher Nachweis ist wirklich deutsch (lang="de", „Winterdienst-Nachweis“, „Prüfcode“)', atEn.nachweis.includes('<html lang="de">') && atEn.nachweis.includes('Winterdienst-Nachweis') && atEn.nachweis.includes('Prüfcode') && atEn.kundenMail.includes(encodeURIComponent('Winterdienst')));

// ---------------------------------------------------------------------------------------------------------------- [3]
console.log('\n[3] Berichtssprache Englisch / Finnisch (Wahl am Betrieb)');
const enDe = bau('de', 'AT', 'en');
const enEn = bau('en', 'AT', 'en');
const enFi = bau('fi', 'AT', 'en');
check('Wahl en: in jeder Oberfläche gleich', unterschied(enDe, enEn).length === 0 && unterschied(enDe, enFi).length === 0, [...unterschied(enDe, enEn), ...unterschied(enDe, enFi)]);
check('… wirklich englisch (lang="en", „Winter service record“) und anders als der deutsche', enDe.nachweis.includes('<html lang="en">') && enDe.nachweis.includes('Winter service record') && enDe.nachweis !== atDe.nachweis && enDe.plan.includes('Winter service plan') && enDe.akte.includes('Incident file'));
check('… Oberfläche bleibt Deutsch', enDe.oberflaeche === 'Foto-Anhang');
{
  // keine deutschen Reste aus dem Code (Daten der Beispiele — Namen, Notizen, Rechtstext AT — herausgenommen)
  // (Straßennamen der Beispiel-Fahrt aus einsatz/demoFahrt.ts, z. B. „Weg ohne Namen“, sind Daten)
  const DATEN = /Bauhof Musterstadt|Hauptplatz 1|Rathaus|Hausverwaltung|Fahrer 1|Notiz\b|doppelt|Runde Nord|Musterstadt|Weg ohne Namen|[A-ZÄÖÜ][a-zäöüß]+(straße|weg|gasse|platz)\b/g;
  const text = (h) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(DATEN, ' ');
  const DEUTSCH = /\b(und|oder|nicht|der|die|das|mit|ohne|Einsatz|Einsätze|Objekt|Prüfcode|Fahrt|Straße|Uhr|Seite|gefahren|Zeitraum|Erstellt|Nachweis|Wetter)\b/;
  const reste = ['nachweis', 'fahrt', 'fahrtenbuch'].flatMap((k) => text(enDe[k]).split(/(?<=[.!?·])\s+|\n/).filter((z) => DEUTSCH.test(z)).map((z) => `${k}: ${z.trim().slice(0, 120)}`));
  check('englischer Nachweis/Fahrt/Fahrtenbuch ohne deutsche Wörter aus dem Code', reste.length === 0, reste.slice(0, 6));
}
const fiDe = bau('de', 'AT', 'fi');
const fiEn = bau('en', 'AT', 'fi');
const fiFi = bau('fi', 'AT', 'fi');
check('Wahl fi: in jeder Oberfläche gleich (finnisch, wo übersetzt, sonst englisch — nie deutsch gemischt)', unterschied(fiDe, fiEn).length === 0 && unterschied(fiDe, fiFi).length === 0, [...unterschied(fiDe, fiEn), ...unterschied(fiDe, fiFi)]);
check('… lang="fi"', fiDe.nachweis.includes('<html lang="fi">') && fiDe.sprache === 'fi');

// ---------------------------------------------------------------------------------------------------------------- [4]
console.log('\n[4] Kern');
{
  const K = await web('src/i18n/index.ts');
  await web('src/i18n/de/wd.ts');
  K.spracheFuerTest('de', null);
  delete globalThis.__dexwareWb;
  check('Wörterbuch nicht geladen → Sprache der Oberfläche (kein Gemisch)', K.inSprache('fi', () => K.sprache()) === 'de' && !K.spracheBereit('fi'));
  globalThis.__dexwareWb = { en: { 'wd.report.fotoAnhang': 'Photo appendix' } };
  check('geladen → Sprache des Berichts, danach zurück', K.inSprache('en', () => K.sprache() + '|' + K.$t('wd.report.fotoAnhang')) === 'en|Photo appendix' && K.sprache() === 'de' && K.spracheBereit('en'));
  let fehler = null;
  try {
    K.inSprache('en', () => {
      throw new Error('x');
    });
  } catch (e) {
    fehler = e;
  }
  check('auch nach einem Fehler im Bericht zurück', fehler?.message === 'x' && K.sprache() === 'de');
  check('$deutsch in englischer Oberfläche: Deutsch, danach englisch', (() => {
    K.spracheFuerTest('en', { 'wd.report.fotoAnhang': 'Photo appendix' });
    const r = K.$deutsch(() => K.$t('wd.report.fotoAnhang')) === 'Foto-Anhang' && K.$t('wd.report.fotoAnhang') === 'Photo appendix';
    K.spracheFuerTest('de', null);
    return r;
  })());
  delete globalThis.__dexwareWb;
}

// ---------------------------------------------------------------------------------------------------------------- [5]
console.log('\n[5] Aufrufer bauen in der Berichtssprache');
{
  const stellen = [
    ['src/winterdex/report.ts', /export function buildReportHtml\(\.\.\.a[^)]*\): string \{\n {2}return imBericht\(a\[0\]/],
    ['src/winterdex/routeReport.ts', /export function buildRunHtml\(\.\.\.a[^)]*\): string \{\n {2}return imBericht\(a\[0\]/],
    ['src/winterdex/routeReport.ts', /export function buildRouteLogHtml\(\.\.\.a[^)]*\): string \{\n {2}return imBericht\(a\[0\]/],
    ['src/winterdex/winterdienstPlan.ts', /export function buildPlanHtml\(\.\.\.a[^)]*\): string \{\n {2}return imBericht\(a\[0\]\.org/],
    ['src/winterdex/schadenfallAkte.ts', /export function buildAkteHtml\(\.\.\.a[^)]*\): string \{\n {2}return imBericht\(a\[0\]\.org/],
    ['src/winterdex/pages/Report.tsx', /return imBericht\(orgCtx\.org, \(\) => \{\n\s+const periodLabel[\s\S]{0,400}withWatermark\(buildReportHtml/],
    ['src/winterdex/pages/RouteDetail.tsx', /withWatermark\(await buildRouteLogHtmlMitDetails\([^;]*\), pro, org\.org\);/],
    ['src/winterdex/pages/RunDetail.tsx', /withWatermark\(await buildRunHtmlMitKarte\([^;]*\), istPro, org\);/],
    ['src/winterdex/pro.ts', /pro: boolean, betrieb\?: BerichtsBetrieb\): string \{\n  if \(pro\) return html;\n  if \(betrieb\) return imBericht\(betrieb, \(\) => withWatermark\(html, pro\)\);/],
    ['src/winterdex/akteDaten.ts', /return imBericht\(org, \(\) => \{[\s\S]{0,200}const lagen = lageZeilenAus/],
    ['src/winterdex/akteDaten.ts', /return imBericht\(org, \(\) =>\s+withWatermark\(\s+buildPlanHtml/],
    ['src/winterdex/KundenLinkKarte.tsx', /href=\{imBericht\(betriebOrg, \(\) => kundenLinkMailto\(/],
    ['src/winterdex/KundenLinkKarte.tsx', /betriebOrg=\{org\?\.org \?\? null\}/],
    ['src/winterdex/WinterdexArea.tsx', /<BerichtsspracheLaden \/>/],
  ];
  const fehlt = stellen.filter(([f, re]) => !re.test(lies(f))).map(([f, re]) => `${f}: ${re}`);
  check(`${stellen.length} Stellen (Nachweise, Wasserzeichen, Zeitraum, graue Zeilen, Begleittext, Vorladen)`, fehlt.length === 0, fehlt);
  // async-Teile (Kartenbilder, Fahrten im Einzelnen): Texte darin einzeln in der Berichtssprache
  const rr = lies('src/winterdex/routeReport.ts');
  check('Fahrtenbuch mit Details: Hinweise + Straßenverlauf in der Berichtssprache; Karten-Beschriftung Start/Ende', (rr.match(/hinweise\.push\(imBericht\(org, /g) ?? []).length === 4 && rr.includes('str: imBericht(org, () => strassenAnzeige(') && rr.includes('...imBericht(org, () => startEndeLabels(F, tz))'));
  const hand = handLaden(W).filter((a) => a.grund.startsWith('22 '));
  check('Handänderungen „22“ verweisen auf diesen Test', hand.length >= 10 && hand.every((a) => a.test === 'tests/i18n-bericht.test.mjs'), hand.length);
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
