// Streumengen in den USA: lb, gal, lb/1000 ft² (Update 2, lb/gal — Alex 17.12.2026: kompletter Umfang).
// Gespeichert bleibt metrisch (grit_amount „4,536 kg“); nur amerikanisches Englisch (usMasse()) rechnet die Anzeige um und die
// Eingabe beim Speichern zurück (src/lib/masse.ts Streumengen, src/winterdex/streuUS.ts).
//   [1] Rundlauf: jede US-Eingabe mit bis zu 2 Nachkommastellen kommt unverändert zurück (0,01 … 10.000, je Einheit),
//       auch über die Speicherform; Grenzwerte (0, 0,01, sehr groß), Faktoren exakt
//   [2] Deutsch und alle anderen Sprachen (auch britisches Englisch): Eingabe, Speicherform, Anzeige, Summen wie bisher
//   [3] USA – Anzeige: Einsatz-Zeilen/Nachweis (gritLabel), Kunden-Seite eines US-Betriebs, Excel (Einzelliste, Blatt
//       „Material“, Info-Blatt), Monatsrückblick; nicht Lesbares bleibt, wie es eingegeben wurde
//   [4] USA – Eingabe: Formular (Einheiten-Knöpfe, Dezimalpunkt, höchstens 2 Stellen, metrisch gespeichert), Freitext
//       „Einsatz nachtragen“ („20 lb“ → „9,072 kg“), metrischer Freitext bleibt
//   [5] Überlagerung, Platzhalter, App-Kopie des Monatsrückblicks
// Mindest- oder Pflichtmengen gibt es in WinterDex nicht (weder in Vorgaben noch im Schema) — nichts weiter umzurechnen.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const J = JSON.stringify;
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const EN = json('en');
const V = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);
const US = V.ueberlagerung(EN);

const K = await web('src/i18n/index.ts');
const WB = { en: EN, fr: { ...EN, ...json('fr') } };
globalThis.__dexwareWb = WB;
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : WB[s]);
const usa = (an) => {
  if (an) {
    auf('en');
    globalThis.__dexwareEnUS = US;
    K.browserRegionFuerTest('US');
  } else {
    K.browserRegionFuerTest(null);
    delete globalThis.__dexwareEnUS;
    auf('de');
  }
};
const M = await web('src/lib/masse.ts');
const SU = await web('src/winterdex/streuUS.ts');
const SM = await web('src/winterdex/streumenge.ts');
const AM = await web('src/winterdex/einsatz/amount.ts');
const LB = await web('src/winterdex/labels.ts');
const XL = await web('src/winterdex/exportLists.ts');
const MR = await web('src/winterdex/monatsRueckblick.ts');
const RD = await web('src/winterdex/rueckblickDaten.ts');
const KS = await web('src/kunden/kundenSprache.ts');

const op = (id, extra = {}) => ({
  id, org_id: 'o', property_id: 'p1', started_at: '2026-12-15T11:12:00Z', ended_at: '2026-12-15T11:38:00Z', lat: 41.88, lng: -87.63, gps_accuracy_m: 8, gps_at: '2026-12-15T11:12:00Z',
  distance_m: 10, action: 'gritted', grit_material: 'Salz', grit_amount: null, weather: null, notes: null, performed_by: null, performer_name: 'Driver 1',
  canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-12-15T11:40:00Z', entry_hash: 'a'.repeat(64), photo_urls: [], ...extra,
});
const OPS = [
  op('e1', { grit_amount: '4,536 kg' }),
  op('e2', { grit_amount: '9,072 kg', started_at: '2026-12-16T11:12:00Z', ended_at: '2026-12-16T11:30:00Z' }),
  op('e3', { grit_material: 'Sole', grit_amount: '18,927 l', started_at: '2026-12-17T11:12:00Z', ended_at: '2026-12-17T11:30:00Z' }),
  op('e4', { grit_amount: '20 g/m²', started_at: '2026-12-18T11:12:00Z', ended_at: '2026-12-18T11:30:00Z' }),
  op('e5', { grit_amount: 'eine Schaufel', started_at: '2026-12-19T11:12:00Z', ended_at: '2026-12-19T11:30:00Z' }),
];
const listen = () => XL.operationSheets({ org: { id: 'o', name: 'Snow Co', land: 'US' }, properties: [{ id: 'p1', name: 'Main St 1', address: 'Main St 1, Chicago', customer_name: null }], ops: OPS, period: { from: '2026-12-01', to: '2026-12-31' }, propertyId: null, wetter: null });
const rb = (kg, l) => MR.streumengeText({ streumenge: { kg, l } });
const form = (gritAmount, gritUnit) => AM.formToRecord({ action: 'gritted', gritMaterial: 'Salz', gritAmount, gritUnit, unitTouched: true, performerName: '', notes: '' }).grit_amount;

console.log('\n[1] Rundlauf und Grenzwerte');
{
  usa(true); // Zahlformat der Anzeige: en-US
  check('Faktoren exakt: 1 lb = 0,45359237 kg, 1 gal = 3,785411784 l, 1 lb/1000 ft² = 453,59237 g / 92,90304 m²',
    M.STREU_FAKTOR_US.kg === 0.45359237 && M.STREU_FAKTOR_US.l === 3.785411784 && M.STREU_FAKTOR_US['g/m²'] === 453.59237 / 92.90304 && Math.abs(M.STREU_FAKTOR_US['g/m²'] - 4.88242763638) < 1e-9);
  for (const e of ['kg', 'l', 'g/m²']) {
    const falsch = [];
    for (let c = 0; c <= 1_000_000; c++) {
      const x = c / 100;
      const zurueck = M.usStreuWert(M.metrischStreuWert(x, e), e);
      if (zurueck !== x) { falsch.push([x, M.metrischStreuWert(x, e), zurueck]); if (falsch.length > 5) break; }
    }
    check(`${M.STREU_EINHEIT_US[e]}: alle 1.000.001 Werte 0,00 … 10.000,00 kommen unverändert zurück (metrisch auf 3 Stellen)`, falsch.length === 0, falsch);
  }
  const falsch = [];
  for (const e of ['kg', 'l', 'g/m²']) {
    for (let c = 0; c <= 100_000; c += 7) {
      const x = c / 100;
      const gespeichert = SU.streuMengeSpeichern(String(x), e, true);
      const g = SM.leseStreumenge(gespeichert);
      if (!g || g.einheit !== e || M.usStreuWert(g.menge, e) !== x) { falsch.push([e, x, gespeichert]); if (falsch.length > 5) break; }
    }
  }
  check('über die Speicherform (Text → leseStreumenge → zurück): 0 … 1000 je Einheit gleich', falsch.length === 0, falsch);
  check('10 lb → „4,536 kg“ → 10 lb; 1 gal → „3,785 l“; 3 lb/1000 ft² → „14,647 g/m²“',
    SU.streuMengeSpeichern('10', 'kg', true) === '4,536 kg' && SU.streuMengeText('4,536 kg', true) === '10 lb'
      && SU.streuMengeSpeichern('1', 'l', true) === '3,785 l' && SU.streuMengeSpeichern('3', 'g/m²', true) === '14,647 g/m²',
    [SU.streuMengeSpeichern('10', 'kg', true), SU.streuMengeText('4,536 kg', true), SU.streuMengeSpeichern('1', 'l', true), SU.streuMengeSpeichern('3', 'g/m²', true)]);
  check('Grenzwerte: 0 lb → „0 kg“, 0.01 lb → „0,005 kg“ → 0.01 lb, 99999.99 lb → zurück gleich, Speicherform ohne Exponent',
    SU.streuMengeSpeichern('0', 'kg', true) === '0 kg' && SU.streuMengeSpeichern('0.01', 'kg', true) === '0,005 kg' && SU.streuMengeText('0,005 kg', true) === '0.01 lb'
      && M.usStreuWert(M.metrischStreuWert(99999.99, 'kg'), 'kg') === 99999.99 && SU.streuMengeSpeichern('0.01', 'g/m²', true) === '0,049 g/m²',
    [SU.streuMengeSpeichern('0.01', 'kg', true), SU.streuMengeText('0,005 kg', true), SU.streuMengeSpeichern('0.01', 'g/m²', true)]);
  check('metrisch eingegebene Mengen: 1500 kg = 3,306.93 lb, 0,5 t = 1,102.31 lb, 250 ml = 0.07 gal',
    SU.streuMengeText('1500 kg', true) === '3,306.93 lb' && SU.streuMengeText('0,5 t', true) === '1,102.31 lb' && SU.streuMengeText('250 ml', true) === '0.07 gal',
    [SU.streuMengeText('1500 kg', true), SU.streuMengeText('0,5 t', true), SU.streuMengeText('250 ml', true)]);
  usa(false);
}

console.log('\n[2] Deutsch und andere Sprachen: wie bisher');
{
  usa(false);
  K.browserRegionFuerTest('US'); // auch mit Browser „en-US“: Deutsch bleibt Deutsch
  check('Deutsch (auch Browser „en-US“): usMasse() aus', !M.usMasse());
  check('Einheiten-Knöpfe „kg“, „g/m²“, „Liter“', J([AM.UNIT_LABEL.kg, AM.UNIT_LABEL['g/m²'], AM.UNIT_LABEL.l]) === J(['kg', 'g/m²', 'Liter']), [AM.UNIT_LABEL.kg, AM.UNIT_LABEL['g/m²'], AM.UNIT_LABEL.l]);
  check('Tippen wie bisher: „1.500“ → „1500“, „12.5“ bleibt offen, beim Verlassen „12,5“, „12,“ → „12“',
    AM.cleanAmount('1.500') === '1500' && AM.cleanAmount('12.5') === '12.5' && AM.finishAmount('12.5') === '12,5' && AM.finishAmount('12,') === '12' && AM.cleanAmount('12,5,3') === '12,53');
  check('Speicherform wie bisher: „12,5 kg“, „30 l“, „20 g/m²“', form('12,5', 'kg') === '12,5 kg' && form('30', 'l') === '30 l' && form('20', 'g/m²') === '20 g/m²');
  check('Anzeige unverändert: „Salz (4,536 kg)“, „Splitt (ca. 10 kg)“, Freitext bleibt', LB.gritLabel('Salz', '4,536 kg') === 'Salz (4,536 kg)' && LB.gritLabel('Splitt', 'ca. 10 kg') === 'Splitt (ca. 10 kg)' && SU.streuMengeText('4,536 kg') === '4,536 kg');
  check('Freitext „20 lb“ bleibt auf Deutsch, wie er ist', SU.streuFreitextSpeichern('20 lb') === '20 lb' && SU.streuFreitextSpeichern(null) === null);
  const s = SM.streuSummen(OPS);
  const kg = s.find((x) => x.art === 'kg');
  const qm = s.find((x) => x.art === 'g/m²');
  check('Summen und Hinweise wie bisher („13,61 kg in 2 Einsätzen“, „Angabe je m² – nicht summiert (20 g/m²)“)',
    SM.streuKurz(kg) === '13,61 kg in 2 Einsätzen' && SM.streuHinweis(qm) === 'Angabe je m² – nicht summiert (20 g/m²)', [SM.streuKurz(kg), SM.streuHinweis(qm)]);
  check('Monatsrückblick: „13,6 kg“, „1,5 t + 18,9 l“', rb(13.608, 0) === '13,6 kg' && rb(1500, 18.927) === '1,5 t + 18,9 l', [rb(13.608, 0), rb(1500, 18.927)]);
  K.browserRegionFuerTest(null);
  for (const s2 of ['fr', 'en']) {
    auf(s2);
    RD.rueckblickTexteSetzen();
    check(`${s2 === 'en' ? 'britisches Englisch' : 'Französisch'}: metrisch wie bisher (Knopf „${AM.UNIT_LABEL.l}“, Anzeige „4,536 kg“, Rückblick „${rb(13.608, 0)}“)`,
      !M.usMasse() && AM.UNIT_LABEL.kg === 'kg' && SU.streuMengeText('4,536 kg') === '4,536 kg' && form('12,5', 'kg') === '12,5 kg' && /kg$/.test(rb(13.608, 0)));
  }
  const gb = KS.kundenFormat('en', 'GB', 'Europe/London');
  usa(false);
  const de = KS.kundenFormat('de', 'AT', 'Europe/Vienna');
  check('Kunden-Seite GB und Deutsch: Menge wie gespeichert', gb.streumittel('Salz', '4,536 kg') === 'Salt (4,536 kg)' && de.streumittel('Salz', '4,536 kg') === 'Salz (4,536 kg)', [gb.streumittel('Salz', '4,536 kg'), de.streumittel('Salz', '4,536 kg')]);
  RD.rueckblickTexteSetzen();
}

console.log('\n[3] USA – Anzeige');
{
  usa(true);
  RD.rueckblickTexteSetzen();
  check('usMasse() mit Browser „en-US“', M.usMasse());
  check('Einsatz-Zeile/Nachweis: „Salt (10 lb)“, „Brine (5 gal)“, „Sand (~22.05 lb)“, „Salt (4.1 lb/1000 ft²)“',
    LB.gritLabel('Salz', '4,536 kg') === 'Salt (10 lb)' && LB.gritLabel('Sole', '18,927 l') === 'Brine (5 gal)' && LB.gritLabel('Splitt', 'ca. 10 kg') === 'Sand (~22.05 lb)' && LB.gritLabel('Salz', '20 g/m²') === 'Salt (4.1 lb/1000 ft²)',
    [LB.gritLabel('Salz', '4,536 kg'), LB.gritLabel('Sole', '18,927 l'), LB.gritLabel('Splitt', 'ca. 10 kg'), LB.gritLabel('Salz', '20 g/m²')]);
  check('nicht Lesbares bleibt, wie es eingegeben wurde („eine Schaufel“, „2 Eimer“, „20 lb“ von früher)',
    SU.streuMengeText('eine Schaufel') === 'eine Schaufel' && SU.streuMengeText('2 Eimer') === '2 Eimer' && SU.streuMengeText('20 lb') === '20 lb' && SU.streuMengeText(null) === null);
  check('Tausender im Gebiet: „1500 kg“ → „3,306.93 lb“', SU.streuMengeText('1500 kg') === '3,306.93 lb', SU.streuMengeText('1500 kg'));
  const us = KS.kundenFormat('en', 'US', 'America/Chicago');
  check('Kunden-Seite eines US-Betriebs: „Salt (10 lb)“, „Brine (5 gal)“', us.streumittel('Salz', '4,536 kg') === 'Salt (10 lb)' && us.streumittel('Sole', '18,927 l') === 'Brine (5 gal)', [us.streumittel('Salz', '4,536 kg'), us.streumittel('Sole', '18,927 l')]);
  const s = SM.streuSummen(OPS);
  const kg = s.find((x) => x.art === 'kg');
  const qm = s.find((x) => x.art === 'g/m²');
  check('Summe aus 10 lb + 20 lb = „30 lb in 2 jobs“; Spanne „Amount per 1000 ft² – not added up (4.1 lb/1000 ft²)“',
    SM.streuKurz(kg) === '30 lb in 2 jobs' && SM.streuHinweis(qm) === 'Amount per 1000 ft² – not added up (4.1 lb/1000 ft²)', [SM.streuKurz(kg), SM.streuHinweis(qm)]);
  const sheets = listen();
  const alleZellen = sheets.flatMap((sh) => sh.rows.flat()).filter((z) => typeof z === 'string');
  const einzel = sheets.find((sh) => sh.rows.some((r) => r.includes('Salt') || r.includes('Brine')) && sh.columns.some((c) => c.header === K.t('wd.exportLists.streumenge')));
  const iMenge = einzel?.columns.findIndex((c) => c.header === K.t('wd.exportLists.streumenge'));
  check('Excel-Einzelliste: Spalte Menge „10 lb“, „20 lb“, „5 gal“, „4.1 lb/1000 ft²“, „eine Schaufel“',
    einzel && J(einzel.rows.map((r) => r[iMenge])) === J(['10 lb', '20 lb', '5 gal', '4.1 lb/1000 ft²', 'eine Schaufel']), einzel?.rows.map((r) => r[iMenge]));
  const streu = sheets.find((sh) => sh.columns.some((c) => c.header === K.t('wd.exportLists.einheit')));
  const iE = streu?.columns.findIndex((c) => c.header === K.t('wd.exportLists.einheit'));
  const iM = streu?.columns.findIndex((c) => c.header === K.t('wd.exportLists.menge'));
  const zeilen = streu?.rows.map((r) => [r[iM], r[iE]]);
  check('Blatt „Material“: Summen 30 lb und 5 gal, Einheit „lb/1000 ft²“ für die Spanne', J(zeilen) === J([[30, 'lb'], [null, 'lb/1000 ft²'], [null, null], [5, 'gal']]) || (zeilen?.some((z) => z[0] === 30 && z[1] === 'lb') && zeilen?.some((z) => z[0] === 5 && z[1] === 'gal') && zeilen?.some((z) => z[1] === 'lb/1000 ft²')), zeilen);
  check('Info-Blatt: „Salt: 30 lb in 2 jobs“, „Brine: 5 gal in 1 job“; nirgends „kg“ oder „g/m²“ als Einheit',
    alleZellen.includes('Salt: 30 lb in 2 jobs') && alleZellen.includes('Brine: 5 gal in 1 job') && !alleZellen.some((z) => /\d (kg|l|g\/m²)\b/.test(z) || z === 'kg' || z === 'g/m²'),
    alleZellen.filter((z) => /lb|gal|kg|g\/m²|Liter/.test(z)));
  check('Monatsrückblick: „30 lb“, „3,307 lb + 5 gal“ (wie metrisch: ab 100 ohne Nachkommastelle)', rb(13.608, 0) === '30 lb' && rb(1500, 18.927) === '3,307 lb + 5 gal', [rb(13.608, 0), rb(1500, 18.927)]);
  usa(false);
  RD.rueckblickTexteSetzen();
}

console.log('\n[4] USA – Eingabe');
{
  usa(true);
  check('Einheiten-Knöpfe „lb“, „lb/1000 ft²“, „gal“; Bezeichnung „Material amount in lb“',
    J([AM.UNIT_LABEL.kg, AM.UNIT_LABEL['g/m²'], AM.UNIT_LABEL.l]) === J(['lb', 'lb/1000 ft²', 'gal']) && K.t('wd.pages.EinsatzErfassen.streumengeIn', { w: AM.UNIT_LABEL.kg }) === 'Material amount in lb',
    [AM.UNIT_LABEL.kg, K.t('wd.pages.EinsatzErfassen.streumengeIn', { w: AM.UNIT_LABEL.kg })]);
  check('Tippen: Dezimalpunkt, höchstens 2 Stellen, Komma = Tausender („12.345“ → „12.34“, „1,500“ → „1500“, „1.2.3“ → „1.23“)',
    AM.cleanAmount('12.345') === '12.34' && AM.cleanAmount('1,500') === '1500' && AM.cleanAmount('1.2.3') === '1.23' && AM.cleanAmount('12.5') === '12.5' && AM.finishAmount('12.') === '12' && AM.finishAmount('12.5') === '12.5',
    [AM.cleanAmount('12.345'), AM.cleanAmount('1,500'), AM.cleanAmount('1.2.3')]);
  check('Speichern: „10“ lb → „4,536 kg“, „12.5“ gal → „47,318 l“, „3“ lb/1000 ft² → „14,647 g/m²“; leer → null',
    form('10', 'kg') === '4,536 kg' && form('12.5', 'l') === '47,318 l' && form('3', 'g/m²') === '14,647 g/m²' && form('', 'kg') === null,
    [form('10', 'kg'), form('12.5', 'l'), form('3', 'g/m²')]);
  check('… und zurück in der Anzeige wieder „10 lb“, „12.5 gal“, „3 lb/1000 ft²“', SU.streuMengeText(form('10', 'kg')) === '10 lb' && SU.streuMengeText(form('12.5', 'l')) === '12.5 gal' && SU.streuMengeText(form('3', 'g/m²')) === '3 lb/1000 ft²');
  const F = SU.streuFreitextSpeichern;
  const faelle = [
    ['20 lb', '9,072 kg'], ['20lbs', '9,072 kg'], ['1,500 lbs', '680,389 kg'], ['ca. 5 gal', 'ca. 18,927 l'], ['approx. 5 gallons', 'ca. 18,927 l'], ['~5 gal', 'ca. 18,927 l'],
    ['3 lb/1,000 sq ft', '14,647 g/m²'], ['3 lb/1000 ft²', '14,647 g/m²'], ['12.5 pounds', '5,67 kg'],
    ['10 kg', '10 kg'], ['a bucket', 'a bucket'], ['2-3 lb', '2-3 lb'], ['', ''],
  ];
  const falsch = faelle.filter(([a, b]) => F(a) !== b).map(([a, b]) => `${a} → ${F(a)} (soll ${b})`);
  check('Freitext „Einsatz nachtragen“: US-Einheiten metrisch gespeichert, metrisch/unklar bleibt', falsch.length === 0, falsch);
  check('… gespeichert und wieder angezeigt: „20 lb“ → „20 lb“, „ca. 5 gal“ → „~5 gal“', SU.streuMengeText(F('20 lb')) === '20 lb' && SU.streuMengeText(F('ca. 5 gal')) === '~5 gal', [SU.streuMengeText(F('20 lb')), SU.streuMengeText(F('ca. 5 gal'))]);
  usa(false);
}

console.log('\n[5] Überlagerung, Platzhalter, App-Kopie');
{
  check('en-US: „Amount per 1000 ft² – not added up ({{w}} lb/1000 ft²)“', US['wd.streumenge.angabeJeMNicht'] === 'Amount per 1000 ft² – not added up ({{w}} lb/1000 ft²)', US['wd.streumenge.angabeJeMNicht']);
  check('en-US Info-Blatt nennt lb und gal, kein kg/Liter/g/m²', /\(lb, gal\)/.test(US['wd.exportLists.blattStreumittelMengenJe']) && !/kg|liter|g\/m²/i.test(US['wd.exportLists.blattStreumittelMengenJe']), US['wd.exportLists.blattStreumittelMengenJe']);
  check('Platzhalter übersetzt (bisher in allen Sprachen „z. B. …“): en „e.g. 20 kg“, en-US „e.g. 40 lb“, fr „p. ex. 120“',
    EN['wd.pages.Operations.zBStreumenge'] === 'e.g. 20 kg' && US['wd.pages.Operations.zBStreumenge'] === 'e.g. 40 lb' && json('fr')['wd.aussendienst.Felder.zBMenge'] === 'p. ex. 120');
  const felder = lies('src/winterdex/aussendienst/Felder.tsx');
  const ops = lies('src/winterdex/pages/Operations.tsx');
  check('Formulare: Platzhalter aus dem Wörterbuch, Nachtrag rechnet Freitext um', felder.includes("placeholder={$t('wd.aussendienst.Felder.zBMenge')}") && ops.includes("placeholder: $t('wd.pages.Operations.zBStreumenge')") && ops.includes('grit_amount: streuFreitextSpeichern(orNull(v.grit_amount))'));
  const app = process.env.WINTERDEX_MOBILE;
  if (app) {
    const a = readFileSync(path.join(app, 'src/lib/monatsRueckblick.ts'), 'utf8').replace(/\r\n/g, '\n');
    // Release-App 1.1.0 (vc74) noch ohne Haken (sha c1db74b3…, bis zum nächsten App-Bau erwartet; tests/i18n-hand [Rueckblick])
    const sha = (s) => createHash('sha256').update(s).digest('hex');
    if (sha(a) === 'c1db74b3fb5b936d16f6c0deaee4f788f598c2653c5fa53aa4a7b4e4e48a7ca3') check('Monatsrückblick: App = Release 1.1.0 ohne Haken (erwartet bis zum nächsten App-Bau); Kopie mit Haken', lies('src/winterdex/monatsRueckblick.ts').includes('menge: (kg: number, l: number) => string | null;'));
    else check('Monatsrückblick zeichengleich mit der App (Mengen-Haken „menge“ in beiden)', a === lies('src/winterdex/monatsRueckblick.ts') && a.includes('menge: (kg: number, l: number) => string | null;'));
  } else console.log('  (App-Kopie nicht geprüft: WINTERDEX_MOBILE fehlt)');
}

delete globalThis.__dexwareWb;
console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
