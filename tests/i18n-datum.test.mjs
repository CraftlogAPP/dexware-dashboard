// Datum in anderen Sprachen wie im Land üblich (22.12.2026): Kopf der WinterDex-Übersicht, Kunden-Link „gültig bis“,
// PDF-Hinweis „Straßenverlauf noch offen“. Deutsch bleibt zeichengleich.
//   node tests/i18n-datum.test.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = path.join(here, '..', 'src');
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
const lade = (p) => import(pathToFileURL(path.join(S, p)).href);
const I = await lade('i18n/index.ts');
const M = await lade('winterdex/morgenDaten.ts');
const K = await lade('winterdex/kundenLink.ts');
const ST = await lade('winterdex/strassen.ts');

let ok = 0;
let fail = 0;
const t = (name, ist, soll) => {
  const a = String(ist).replace(/[\u00a0\u202f]/g, ' ');
  if (a === soll) ok++;
  else {
    fail++;
    console.log(`FEHLER  ${name}\n   ist:  ${a}\n   soll: ${soll}`);
  }
};
const MS = Date.parse('2026-12-22T18:32:00Z');
const tabelle = (s) => Object.assign({}, ...['wd', 'wd-pages'].map((d) => JSON.parse(readFileSync(path.join(S, 'i18n', s, `${d}.json`), 'utf8'))));

t('Deutsch: Kopf unverändert', M.datumText(MS, 'Europe/Vienna'), 'Dienstag, 22. Dez.');
t('Deutsch: gültig bis unverändert', K.datumText('2027-04-30'), '30.04.2027');
t('Deutsch: PDF-Hinweis nennt TT.MM.JJJJ', /22\.12\.2026 19:32/.test(ST.strassenPdfNochOffen(MS, 'Europe/Vienna')), 'true');

const SOLL = [
  ['en', 'US', 'America/New_York', 'Tuesday, Dec 22', '04/30/2027'],
  ['en', 'GB', 'Europe/London', 'Tuesday 22 Dec', '30/04/2027'],
  ['fr', 'FR', 'Europe/Paris', 'Mardi 22 déc.', '30/04/2027'],
  ['nl', 'NL', 'Europe/Amsterdam', 'Dinsdag 22 dec', '30-04-2027'],
  ['sv', 'SE', 'Europe/Stockholm', 'Tisdag 22 dec.', '2027-04-30'],
];
for (const [s, land, tz, kopf, bis] of SOLL) {
  I.spracheFuerTest(s, tabelle(s));
  const [k, b, p] = I.mitRegion(land, () => [M.datumText(MS, tz), K.datumText('2027-04-30'), ST.strassenPdfNochOffen(MS, tz)]);
  t(`${s}-${land}: Kopf`, k, kopf);
  t(`${s}-${land}: Tag und Monat brechen nicht um`, /\u00a0/.test(k), 'true');
  t(`${s}-${land}: gültig bis`, b, bis);
  t(`${s}-${land}: PDF-Hinweis im selben Muster`, p.includes(bis.replace('04', '12').replace('30', '22').replace('2027', '2026')), 'true');
}
// Alle Sprachen: nie das deutsche Muster „22. Dec“, vorn groß
for (const s of ['en', 'fr', 'it', 'nl', 'pl', 'ro', 'bg', 'sv']) {
  I.spracheFuerTest(s, tabelle(s));
  const d = M.datumText(MS, 'Europe/Vienna');
  t(`${s}: kein deutscher Punkt nach dem Tag`, /22\.\s/.test(d.replace(/\u00a0/g, ' ')), 'false');
  t(`${s}: beginnt groß`, d.charAt(0) === d.charAt(0).toLocaleUpperCase(s), 'true');
}
I.spracheFuerTest('de', null);
console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
