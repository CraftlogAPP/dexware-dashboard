// Kleinunternehmer-Hinweis InstallateurDex (10.12.2026): DE seit 2025 als Steuerbefreiung nach § 19 Abs. 1 UStG
// (§ 34a Satz 1 Nr. 5 UStDV verlangt den Hinweis auf die Befreiung) — gleicher Wortlaut wie ObjektDex rechnung/kern.ts.
//   [1] Rechnung (geld/invoice.ts legalNotes): DE neuer Satz, AT unverändert, alter Satz nirgends mehr
//   [2] Wartungsvertrag (vertrag/vertragLogik.ts kleinunternehmerHinweis): gleicher Wortlaut wie die Rechnung
//   Aufruf:  node tests/paragraph19-hinweis.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + extra}`);
};

const NEU_DE = 'Steuerfreie Leistung – Steuerbefreiung für Kleinunternehmer nach § 19 Abs. 1 UStG.';
const AT = 'Umsatzsteuerbefreit – Kleinunternehmer gemäß § 6 Abs. 1 Z 27 UStG.';
const ALT_DE = 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.';

const I = await web('src/installateurdex/geld/invoice.ts');
const V = await web('src/installateurdex/vertrag/vertragLogik.ts');

const entwurf = (extra = {}) => ({ kind: 'invoice', vatMode: 'kleinunternehmer', recipient: { private: false }, ...extra });

console.log('[1] Rechnung');
const de = I.legalNotes(entwurf(), { land: 'DE' });
check('DE: neuer Befreiungs-Satz', de.includes(NEU_DE), JSON.stringify(de));
check('DE: alter Satz nicht mehr', !de.includes(ALT_DE));
const at = I.legalNotes(entwurf(), { land: 'AT' });
check('AT: unverändert § 6 Abs. 1 Z 27', at.includes(AT), JSON.stringify(at));
const normal = I.legalNotes(entwurf({ vatMode: 'normal' }), { land: 'DE' });
check('DE ohne Kleinunternehmer: kein Befreiungs-Satz', !normal.includes(NEU_DE));
const angebot = I.legalNotes(entwurf({ kind: 'quote' }), { land: 'DE' });
check('Angebot: keine Pflicht-Hinweise', angebot.length === 0);

console.log('[2] Wartungsvertrag');
check('DE: gleicher Wortlaut wie Rechnung', V.kleinunternehmerHinweis('DE') === NEU_DE, V.kleinunternehmerHinweis('DE'));
check('AT: gleicher Wortlaut wie Rechnung', V.kleinunternehmerHinweis('AT') === AT);

console.log('[3] alter Satz in keiner Quelle');
for (const f of ['src/installateurdex/geld/invoice.ts', 'src/installateurdex/vertrag/vertragLogik.ts']) check(`${f} ohne „${ALT_DE}“`, !lies(f).includes(ALT_DE));

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
