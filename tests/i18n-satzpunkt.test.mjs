// SATZPUNKT (22.12.2026, wie die WinterDex-App): Endet ein eingesetzter Wert selbst mit einem Punkt (Firma „Huber e.U.“,
// bulgarisches Datum „01.12.2026 г.“, ungarisch „2026. 12. 01.“), entfällt der Satzpunkt direkt dahinter — sonst stünde
// „e.U..“ im Text. Nur am Satzende (danach Leerraum, Textende oder ein schließendes Zeichen), nie in Dateinamen
// („{{name}}.pdf“). Gespeicherte Texte bleiben Zeichen für Zeichen wie bisher: tDe() und alles in $deutsch().
//   [Kern]   t() in der Oberfläche, Deutsch und andere Sprachen
//   [Gesp.]  tDe(), $deutsch() (auch verschachtelt, nach Fehlern, Text-Konstanten der Module nach dem Rückweg)
//   [Kunden] öffentliche Kunden-Seiten (src/kunden/kundenTexte.ts, eigenes Einsetzen)
//   node tests/i18n-satzpunkt.test.mjs
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

let ok = 0;
let fail = 0;
const check = (name, ist, soll) => {
  const gut = ist === soll;
  gut ? ok++ : fail++;
  console.log(`${gut ? '  ok  ' : 'FEHLER'}  ${name}${gut ? '' : `  → ${JSON.stringify(ist)} statt ${JSON.stringify(soll)}`}`);
};

const K = await web('src/i18n/index.ts');
K.registrieren({
  'satzpunkt.an': 'Bitte wenden Sie sich an {{betrieb}}.',
  'satzpunkt.datei': 'Gespeichert als {{name}}.pdf',
  'satzpunkt.zitat': 'Vermerk „{{text}}.“ übernommen',
  'satzpunkt.mitte': 'Erledigt von {{betrieb}}. Danke!',
  'satzpunkt.html': '<b>{{betrieb}}.</b>',
  'satzpunkt.zwei': '{{a}}.{{b}}.',
});
const HUBER = { betrieb: 'Huber e.U.' };

console.log('[Kern]');
K.spracheFuerTest('de', null);
check('Firma mit Punkt am Satzende: ein Punkt', K.t('satzpunkt.an', HUBER), 'Bitte wenden Sie sich an Huber e.U.');
check('Firma ohne Punkt: Satzpunkt bleibt', K.t('satzpunkt.an', { betrieb: 'Huber GmbH' }), 'Bitte wenden Sie sich an Huber GmbH.');
check('Satz mitten im Text (danach Leerraum)', K.t('satzpunkt.mitte', HUBER), 'Erledigt von Huber e.U. Danke!');
check('vor schließendem Anführungszeichen', K.t('satzpunkt.zitat', { text: 'siehe Abs. 3.' }), 'Vermerk „siehe Abs. 3.“ übernommen');
check('vor schließendem HTML-Tag', K.t('satzpunkt.html', HUBER), '<b>Huber e.U.</b>');
check('Dateiname bleibt („….pdf“)', K.t('satzpunkt.datei', { name: 'Huber e.U.' }), 'Gespeichert als Huber e.U..pdf');
check('Punkt zwischen zwei Werten bleibt', K.t('satzpunkt.zwei', { a: 'v1.', b: 'x.' }), 'v1..x.');
check('Wert ohne Angabe: Platzhalter + Punkt bleiben', K.t('satzpunkt.an', {}), 'Bitte wenden Sie sich an {{betrieb}}.');
check('null/undefined wie im Template-Literal', K.t('satzpunkt.an', { betrieb: undefined }), 'Bitte wenden Sie sich an undefined.');
check('Auslassungszeichen ist kein Punkt', K.t('satzpunkt.an', { betrieb: 'Huber …' }), 'Bitte wenden Sie sich an Huber ….');
K.spracheFuerTest('bg', { 'satzpunkt.an': 'Моля, обърнете се към {{betrieb}}.', 'satzpunkt.bis': 'Валиден до {{tag}}.' });
check('Bulgarisch: Datum „… г.“ am Satzende', K.t('satzpunkt.bis', { tag: '01.12.2026 г.' }), 'Валиден до 01.12.2026 г.');
check('Bulgarisch: Firma mit Punkt', K.t('satzpunkt.an', HUBER), 'Моля, обърнете се към Huber e.U.');

console.log('[Gesp.]');
check('tDe (gespeichert): wie bisher, auch in anderer Sprache', K.tDe('satzpunkt.an', HUBER), 'Bitte wenden Sie sich an Huber e.U..');
let modul = '';
K.modulText(() => {
  modul = K.t('satzpunkt.an', HUBER);
});
const gespeichert = K.$deutsch(() => K.t('satzpunkt.an', HUBER));
check('$deutsch (gespeichert): wie bisher', gespeichert, 'Bitte wenden Sie sich an Huber e.U..');
check('Text-Konstanten der Module nach $deutsch wieder für die Oberfläche', modul, 'Моля, обърнете се към Huber e.U.');
check('nach $deutsch wieder ohne doppelten Punkt', K.t('satzpunkt.an', HUBER), 'Моля, обърнете се към Huber e.U.');
check(
  'verschachtelt: inSprache in $deutsch bleibt gespeichert',
  K.$deutsch(() => K.inSprache('bg', () => K.t('satzpunkt.an', HUBER))),
  'Моля, обърнете се към Huber e.U..',
);
try {
  K.$deutsch(() => {
    throw new Error('Probe');
  });
} catch {
  /* gewollt */
}
check('nach Fehler in $deutsch wieder Oberfläche', K.t('satzpunkt.an', HUBER), 'Моля, обърнете се към Huber e.U.');
K.spracheFuerTest('de', null);
check('$deutsch auf Deutsch: wie bisher', K.$deutsch(() => K.t('satzpunkt.an', HUBER)), 'Bitte wenden Sie sich an Huber e.U..');
check('danach Deutsch wieder ohne doppelten Punkt', K.t('satzpunkt.an', HUBER), 'Bitte wenden Sie sich an Huber e.U.');
check('Bericht in anderer Sprache (inSprache) = Oberfläche', K.inSprache('de', () => K.t('satzpunkt.an', HUBER)), 'Bitte wenden Sie sich an Huber e.U.');

console.log('[Kunden]');
const KT = await web('src/kunden/kundenTexte.ts');
check('Nachweis-Seite: Kontakt an Firma mit Punkt', KT.kundenText('de', 'ruht.kontakt', HUBER), 'Bitte wenden Sie sich für Nachweise direkt an Huber e.U.');
check('Nachweis-Seite: Firma ohne Punkt', KT.kundenText('de', 'ruht.kontakt', { betrieb: 'Huber GmbH' }), 'Bitte wenden Sie sich für Nachweise direkt an Huber GmbH.');
const bgBis = KT.kundenText('bg', 'fuss.gueltigBis', { tag: '01.12.2026 г.' });
check('Nachweis-Seite bulgarisch: Datum „… г.“ ohne zweiten Punkt', /г\.\.$/.test(bgBis) || !bgBis.endsWith('г.'), false);
check('Nachweis-Seite ungarisch: „2026. 12. 01.“', KT.kundenText('hu', 'fuss.gueltigBis', { tag: '2026. 12. 01.' }).endsWith('01..'), false);
check('Platzhalter ohne Wert bleibt mit Punkt (Fettdruck der Seite)', KT.kundenText('de', 'ruht.kontakt'), 'Bitte wenden Sie sich für Nachweise direkt an {{betrieb}}.');

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
