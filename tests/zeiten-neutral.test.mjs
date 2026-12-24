// Keine erfundene Pflicht außerhalb DE/AT/CH (17.12.2026, wie die WinterDex-App): Die Zeiten eines Objekts heißen nur bei
// Betrieben in DE/AT/CH (und ohne Land, wie bisher) „Pflichtzeiten“; sonst neutrale Zeiten (src/winterdex/zeitenNeutral.ts,
// Ersatz im Übersetzungskern src/i18n/index.ts, gesetzt in WinterdexArea.tsx).
//   [1] Regel: DE/AT/CH/ohne Land = Pflicht-Wortlaut; LI und alle anderen = neutral
//   [2] Wörterbücher: jeder ersetzte Schlüssel und sein neutraler Text in Deutsch + 13 Sprachen, ohne Platzhalter, neutral ≠
//       Original, neutral ohne Pflicht-Wort der Sprache
//   [3] Vollständig: jeder deutsche Text mit „Pflichtzeit“ wird ersetzt; jeder Schlüssel, den ≥ 3 Sprachen mit einem
//       Pflicht-Wort übersetzen, ist ersetzt oder steht unten mit Grund (DACH-Rechtstexte, nur DACH sichtbar)
//   [4] Laufzeit: DE/AT/CH/ohne Land Zeichen für Zeichen wie das Wörterbuch (auch Deutsch); FI/US/LI/FR/GB neutral in jeder
//       Sprache, auch in mitRegion/inSprache; tDe (gespeicherte Werte) unberührt; Wechsel zurück = wie vorher
//   [5] Eingebaut: WinterdexArea.tsx setzt den Ersatz (Handänderung in tools/i18n/hand.json), zeitenNeutral.ts in umbau.json „neu“
//   [6] Speicher: jeder neutrale Text steht in tools/i18n/uebersetzt/<sprache>.json (sonst fiele er bei einem neuen Lauf von
//       tools/i18n/sprachen.mjs auf Englisch zurück); „Räumzeiten“ im Winterdienst-Plan = neutrales Wort wie die App
//   [7] Rundweg: Vorlage und Export eines Betriebs außerhalb DE/AT/CH (neutrale Zeiten-Köpfe, 14 Sprachen) → Import erkennt
//       Mo–Fr, Sa, So/Feiertag (tools/i18n/spalten.mjs); Vorlage folgt einem Wechsel des Ersatzes (textErsatzSetzen)
//   node tests/zeiten-neutral.test.mjs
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
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
/** Quelltext mit LF (frischer Checkout mit core.autocrlf=true hat CRLF — die Prüfungen unten arbeiten mit \n) */
const quelle = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const SPRACHEN = ['en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'];
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, json(s)]));
/** Pflicht-Wörter je Sprache (wie der Prüfauftrag Gesamtprüfung Runde 2, 4.8) */
const PFLICHT = {
  de: /pflicht|vorgeschrieben/i, en: /requir|mandator|obligat|compulsor|\bmust\b|\bduty\b/i, fr: /obligat/i, it: /obblig/i,
  nl: /verplicht/i, pl: /obowiąz/i, cs: /povinn/i, hu: /kötelez/i, ro: /obligat/i, bg: /задължит|задължен/i, fi: /velvo|pakoll/i,
  sv: /obligator|skyldig|krävs|plikt/i, nb: /obligator|plikt|påkrev/i, da: /obligator|pligt|påkræv/i,
};
/** Schlüssel mit Pflicht-Wort in vielen Sprachen, die bleiben dürfen — mit Grund */
const BLEIBT = {
  'wd.Onboarding.deutschlandVerkehrssicherungspfl': 'Rechtsgrundlage Deutschland (§ 823 BGB) — nur bei Land DE',
  'wd.types.rechtlicherRahmenAllgemeinerHinw': 'Rechtsgrundlage Deutschland (LEGAL_BASIS.DE) — außerhalb DE/AT/CH gilt rechtsBasis (neutral, App-Recherche)',
  'wd.types.rechtlicherRahmenAllgemeinerHinw3': 'Rechtsgrundlage Schweiz (LEGAL_BASIS.CH)',
  'wd.wetterBeleg.wetterangabenSindAnalyseUnd': 'Wetter-Beleg Österreich (§ 93 StVO) — nur Betriebe in AT',
  'wd.wetterBeleg.wetterangabenSindAnalyseBzw': 'neutral: „Zeiten und Fristen ergeben sich aus den örtlichen Vorschriften“ — keine eigene Pflicht',
  'wd.wetterDemo.wetterangabenSindAnalyseUnd': 'Beispiel des Wetter-Belegs (Österreich)',
  'wd.wetterDemo.wetterangabenSindAnalyseBzw': 'Beispiel des Wetter-Belegs, neutral („örtliche Vorschriften“)',
  'wd.wetterGuide.derWetterGuideIst': 'Haftungshinweis der Karte „Glätte-Frühwarnung“ (Räum- und Streupflicht) — nur DE/AT/CH (TeamPage, wetterFaehig glaetteWeckung)',
  'wd.wetterGuide.objektZBEnde': 'Zweck-Angabe der Karte „Glätte-Frühwarnung“ (Nachweis der Räum- und Streupflicht) — nur DE/AT/CH',
  'rahmen.lib.webOnboarding.dieTrbs21211': 'Prüf-Apps (Dexware-Rahmen), deutsche Rechtsgrundlagen, nur DE',
  'rahmen.lib.webOnboarding.dieDinEn131': 'Prüf-Apps (Dexware-Rahmen), deutsche Rechtsgrundlagen, nur DE',
  'od.importObjekte.pflicht': 'ObjektDex-Import: Pflichtfeld der Excel-Vorlage (Adresse) — Formular-Pflicht, keine Rechtspflicht',
  'od.importObjekte.pflichtIstDieAdresse': 'ObjektDex-Import: Pflichtfeld der Excel-Vorlage (Adresse) — Formular-Pflicht, keine Rechtspflicht',
  'kd.importFleet.pflicht': 'KfzDex-Import: Pflichtfeld der Excel-Vorlage (Kennzeichen, Name) — Formular-Pflicht, keine Rechtspflicht',
};

const K = await web('src/i18n/index.ts');
await web('src/i18n/de/wd.ts');
await web('src/i18n/de/wd-pages.ts');
await web('src/i18n/de/wd-aussendienst.ts');
const Z = await web('src/winterdex/zeitenNeutral.ts');
const DE = K.deutscheTexte();
const ERSETZT = Object.keys(Z.ZEITEN_NEUTRAL);
const neutralVon = (k) => k.replace(/^wd\./, 'wd.zeitenNeutral.');

// ---------------------------------------------------------------------------------------------------------------- [1]
console.log('\n[1] Regel');
{
  check('DE/AT/CH/ohne gültiges Land: Pflicht-Wortlaut (wie faehigLand: Kleinschreibung zählt, ungültig = wie bisher)', [null, undefined, '', 'DE', 'AT', 'CH', 'at', 'D', 'DEU'].every((l) => Z.pflichtZeitenLand(l) === true));
  check('LI, FI, SE, NO, DK, PL, CZ, HU, RO, BG, IT, FR, BE, GB, IE, NL, LU, US, CA: neutral',
    ['LI', 'FI', 'SE', 'NO', 'DK', 'PL', 'CZ', 'HU', 'RO', 'BG', 'IT', 'FR', 'BE', 'GB', 'IE', 'NL', 'LU', 'US', 'CA'].every((l) => Z.pflichtZeitenLand(l) === false));
}

// ---------------------------------------------------------------------------------------------------------------- [2]
console.log('\n[2] Wörterbücher');
{
  check(`${ERSETZT.length} ersetzte Schlüssel (18 erwartet)`, ERSETZT.length === 18, ERSETZT.length);
  const fehlt = [];
  const platz = [];
  const gleich = [];
  const pflicht = [];
  for (const k of ERSETZT) {
    const n = neutralVon(k);
    if (DE[k] === undefined || DE[n] === undefined) fehlt.push(`de ${k}`);
    else {
      if (/\{\{/.test(DE[k] + DE[n])) platz.push(`de ${k}`);
      if (DE[k] === DE[n]) gleich.push(`de ${k}`);
      if (PFLICHT.de.test(DE[n])) pflicht.push(`de ${DE[n]}`);
    }
    for (const s of SPRACHEN) {
      const o = WB[s][k];
      const v = WB[s][n];
      if (o === undefined || v === undefined) { fehlt.push(`${s} ${k}`); continue; }
      if (/\{\{/.test(o + v)) platz.push(`${s} ${k}`);
      if (o === v) gleich.push(`${s} ${k}`);
      if (PFLICHT[s].test(v)) pflicht.push(`${s} ${v}`);
    }
  }
  check('Original + neutral in Deutsch und 13 Sprachen vorhanden', fehlt.length === 0, fehlt);
  check('keine Platzhalter (der Ersatz setzt keine Werte ein)', platz.length === 0, platz);
  check('neutral ≠ Original in jeder Sprache', gleich.length === 0, gleich);
  check('neutral ohne Pflicht-Wort der Sprache', pflicht.length === 0, pflicht);
  // die Zuordnung in zeitenNeutral.ts zeigt auf den neutralen Schlüssel desselben Namens
  const src = quelle('src/winterdex/zeitenNeutral.ts');
  const falsch = ERSETZT.filter((k) => !src.includes(`'${k}': () => $t('${neutralVon(k)}')`));
  check('zeitenNeutral.ts: jeder Schlüssel → wd.zeitenNeutral.<derselbe Rest>', falsch.length === 0, falsch);
}

// ---------------------------------------------------------------------------------------------------------------- [3]
console.log('\n[3] Vollständig');
{
  const deutsch = Object.keys(DE).filter((k) => /pflichtzeit/i.test(DE[k]) && !k.startsWith('wd.zeitenNeutral.'));
  const offen = deutsch.filter((k) => !ERSETZT.includes(k));
  check(`jeder deutsche Text mit „Pflichtzeit“ wird ersetzt (${deutsch.length})`, offen.length === 0, offen);
  const treffer = {};
  for (const s of SPRACHEN) for (const [k, v] of Object.entries(WB[s])) if (!k.startsWith('wd.zeitenNeutral.') && PFLICHT[s].test(String(v))) (treffer[k] ??= []).push(s);
  const viele = Object.keys(treffer).filter((k) => treffer[k].length >= 3);
  const ohneGrund = viele.filter((k) => !ERSETZT.includes(k) && !BLEIBT[k]);
  check(`jeder Schlüssel mit Pflicht-Wort in ≥ 3 Sprachen ist ersetzt oder begründet (${viele.length})`, ohneGrund.length === 0,
    ohneGrund.map((k) => `${k} [${treffer[k].join(' ')}] ${DE[k] ?? ''}`.slice(0, 160)));
  const veraltet = Object.keys(BLEIBT).filter((k) => !viele.includes(k));
  check('jede Begründung wird noch gebraucht', veraltet.length === 0, veraltet);
}

// ---------------------------------------------------------------------------------------------------------------- [4]
console.log('\n[4] Laufzeit');
{
  const BE = await web('src/i18n/bericht.ts');
  const alle = [['de', null], ...SPRACHEN.map((s) => [s, WB[s]])];
  const soll = (s, k) => (s === 'de' ? DE[k] : WB[s][k]);
  const fehlerPflicht = [];
  const fehlerNeutral = [];
  for (const [s, w] of alle) {
    K.spracheFuerTest(s, w);
    for (const land of [null, '', 'DE', 'AT', 'CH']) {
      Z.zeitenFuerBetrieb(land);
      for (const k of ERSETZT) if (K.t(k) !== soll(s, k)) fehlerPflicht.push(`${s}/${land}: ${k} = ${K.t(k)}`);
    }
    for (const land of ['FI', 'US', 'LI', 'FR', 'GB']) {
      Z.zeitenFuerBetrieb(land);
      for (const k of ERSETZT) {
        const v = K.t(k);
        if (v !== soll(s, neutralVon(k)) || PFLICHT[s].test(v)) fehlerNeutral.push(`${s}/${land}: ${k} = ${v}`);
      }
    }
  }
  check('DE/AT/CH/ohne Land: Zeichen für Zeichen wie das Wörterbuch (Deutsch + 13 Sprachen)', fehlerPflicht.length === 0, fehlerPflicht.slice(0, 5));
  check('FI/US/LI/FR/GB: neutral in jeder Sprache (auch Deutsch)', fehlerNeutral.length === 0, fehlerNeutral.slice(0, 5));

  K.spracheFuerTest('de', null);
  Z.zeitenFuerBetrieb('FI');
  check('Deutsch, Betrieb in FI: „Räumzeiten Mo–Fr“', K.t('wd.dialogs.pflichtzeitenMoFr') === 'Räumzeiten Mo–Fr', K.t('wd.dialogs.pflichtzeitenMoFr'));
  check('tDe (gespeicherte Werte) bleibt „Pflichtzeiten Mo–Fr“', K.tDe('wd.dialogs.pflichtzeitenMoFr') === 'Pflichtzeiten Mo–Fr');
  Z.zeitenFuerBetrieb('AT');
  check('Deutsch, Betrieb in AT: „Pflichtzeiten Mo–Fr“ wie bisher', K.t('wd.dialogs.pflichtzeitenMoFr') === 'Pflichtzeiten Mo–Fr');

  K.spracheFuerTest('en', WB.en);
  Z.zeitenFuerBetrieb('US');
  check('Englisch, US-Betrieb, im Nachweis (mitRegion US / imBericht): neutral',
    K.mitRegion('US', () => K.t('wd.exportLists.pflichtzeitenSa')) === 'Service hours Sat' &&
      BE.imBericht({ land: 'US' }, () => K.t('wd.pages.Properties.pflichtzeiten')) === 'Service hours',
    [K.mitRegion('US', () => K.t('wd.exportLists.pflichtzeitenSa')), BE.imBericht({ land: 'US' }, () => K.t('wd.pages.Properties.pflichtzeiten'))]);
  Z.zeitenFuerBetrieb('GB');
  check('Englisch, Betrieb in GB: „Service hours Mon–Fri“', K.t('wd.dialogs.pflichtzeitenMoFr') === 'Service hours Mon–Fri', K.t('wd.dialogs.pflichtzeitenMoFr'));
  Z.zeitenFuerBetrieb('CH');
  check('Englisch, Betrieb in CH: „Required hours Mon–Fri“ wie bisher', K.t('wd.dialogs.pflichtzeitenMoFr') === 'Required hours Mon–Fri', K.t('wd.dialogs.pflichtzeitenMoFr'));
  check('andere Schlüssel unberührt (Betrieb in FI)', (Z.zeitenFuerBetrieb('FI'), K.t('wd.winterdienstPlan.raeumzeiten') === WB.en['wd.winterdienstPlan.raeumzeiten']));
  Z.zeitenFuerBetrieb(null);
  K.spracheFuerTest('de', null);
  check('zurück auf „ohne Land“: kein Ersatz', K.t('wd.pages.Properties.pflichtzeiten') === 'Pflichtzeiten');
}

// ---------------------------------------------------------------------------------------------------------------- [5]
console.log('\n[5] Eingebaut');
{
  const area = quelle('src/winterdex/WinterdexArea.tsx');
  check('WinterdexArea.tsx: Import + zeitenFuerBetrieb(org?.land ?? null) beim Laden des Betriebs',
    area.includes("import { zeitenFuerBetrieb } from './zeitenNeutral';") && /function BerichtsspracheLaden\(\)[\s\S]*?zeitenFuerBetrieb\(org\?\.land \?\? null\);\n {2}return null;\n\}/.test(area));
  const hand = JSON.parse(readFileSync(path.join(W, 'tools/i18n/hand.json'), 'utf8')).aenderungen;
  check('Handänderung in tools/i18n/hand.json mit diesem Test', hand.some((a) => a.datei === 'src/winterdex/WinterdexArea.tsx' && a.test === 'tests/zeiten-neutral.test.mjs' && a.ersetzen.some(([, n]) => n.includes('zeitenFuerBetrieb(org?.land ?? null)'))));
  const umbau = JSON.parse(readFileSync(path.join(W, 'tools/i18n/umbau.json'), 'utf8'));
  check('zeitenNeutral.ts in umbau.json „neu“ (Grund + Prüfung)', umbau.neu.some((n) => n.datei === 'src/winterdex/zeitenNeutral.ts' && n.grund && n.pruefung === 'tests/zeiten-neutral.test.mjs'));
  const kern = quelle('src/i18n/index.ts');
  check('Übersetzungskern: Ersatz zuerst, Standard ohne Ersatz', /export function t\(key[^\n]*\n {2}const e = ersatz\?\.\[key\];\n {2}if \(e\) return e\(\);/.test(kern) && /let ersatz: [^\n]* = null;/.test(kern));
}

// ---------------------------------------------------------------------------------------------------------------- [6]
console.log('\n[6] Speicher');
{
  const speicher = (s) => JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'));
  // gleiches Wort wie die App (objekte.form.zeitenNeutral, WinterDex b9d72a6) — Deutsch bleibt „Räumzeiten“
  const WORT = {
    de: 'Räumzeiten', en: 'Service hours', fr: 'Heures de service', it: 'Orari di servizio', nl: 'Servicetijden', pl: 'Godziny odśnieżania',
    cs: 'Časy údržby', hu: 'Szolgáltatási idő', ro: 'Program de deszăpezire', bg: 'Часове на обслужване', fi: 'Hoitoajat', sv: 'Servicetider',
    nb: 'Brøytetider', da: 'Rydningstider',
  };
  // den Text „Räumzeiten“ selbst liefert die App (gleicher deutscher Text) — alle anderen brauchen den Speicher
  const neutral = Object.keys(DE).filter((k) => k.startsWith('wd.zeitenNeutral.'));
  const ausApp = neutral.filter((k) => DE[k] === WORT.de);
  const fehlt = [];
  for (const s of SPRACHEN.filter((x) => x !== 'en')) {
    const sp = speicher(s);
    for (const k of neutral) {
      const gut = ausApp.includes(k) ? WB[s][k] === WORT[s] : sp[k]?.de === DE[k] && sp[k]?.t === WB[s][k];
      if (!gut) fehlt.push(`${s} ${k}`);
    }
  }
  check(`${neutral.length} neutrale Texte × 12 Sprachen: ${neutral.length - ausApp.length} im Übersetzungs-Speicher (Deutsch + Text wie im Wörterbuch), ${ausApp.length} „Räumzeiten“ = Wort der App`,
    neutral.length === 18 && ausApp.length === 3 && fehlt.length === 0, fehlt.slice(0, 12));
  const anders = ['de', ...SPRACHEN].filter((s) => (s === 'de' ? DE : WB[s])['wd.winterdienstPlan.raeumzeiten'] !== WORT[s]);
  check('„Räumzeiten“ (Winterdienst-Plan) in Deutsch + 13 Sprachen = neutrales Wort wie die App', anders.length === 0,
    anders.map((s) => `${s}: ${(s === 'de' ? DE : WB[s])['wd.winterdienstPlan.raeumzeiten']}`));
}

// ---------------------------------------------------------------------------------------------------------------- [7]
console.log('\n[7] Rundweg: Vorlage/Export eines Betriebs außerhalb DE/AT/CH → Import erkennt die Zeiten-Spalten');
{
  const IO = await web('src/winterdex/importObjects.ts');
  const EX = await web('src/winterdex/exportLists.ts');
  const ZEIT = ['dutyMoFr', 'dutySa', 'dutySo'];
  /** Spaltennummern der drei Zeiten laut Import (-1 = nicht erkannt) */
  const erkannt = (kopf) => {
    const m = IO.guessMapping(kopf);
    return ZEIT.map((f) => m[f] ?? -1);
  };
  const vorlageKopf = () => IO.templateCsv().replace(/^\uFEFF/, '').split(/\r?\n/)[0].split(';').map((s) => s.replace(/^"|"$/g, ''));
  const exportKopf = () => EX.propertySheets({}, [])[0].columns.map((c) => c.header);
  // erwartete Spalten: die Köpfe, die gerade (mit Ersatz) für die drei Zeiten stehen
  const soll = (kopf, keys) => keys.map((k) => kopf.indexOf(K.t(k)));
  const VORLAGE = ['wd.importObjects.pflichtzeitenMoFr', 'wd.importObjects.pflichtzeitenSa', 'wd.importObjects.pflichtzeitenSoFeiertag'];
  const EXPORT = ['wd.exportLists.pflichtzeitenMoFr', 'wd.exportLists.pflichtzeitenSa', 'wd.exportLists.pflichtzeitenSoFeiertag'];
  const falsch = [];
  const neutralGesehen = [];
  for (const [s, w] of [['de', null], ...SPRACHEN.map((x) => [x, WB[x]])]) {
    for (const land of ['FI', 'GB', 'US', 'LI', 'AT']) {
      K.spracheFuerTest(s, w);
      Z.zeitenFuerBetrieb(land);
      for (const [art, kopf, keys] of [['Vorlage', vorlageKopf(), VORLAGE], ['Export', exportKopf(), EXPORT]]) {
        const ziel = soll(kopf, keys);
        if (ziel.includes(-1)) falsch.push(`${s}/${land} ${art}: Kopf fehlt (${keys.map((k) => K.t(k)).join(' | ')})`);
        // Import in derselben Sprache und in deutscher Oberfläche (DACH-Betrieb, ohne Ersatz) — die Tabelle gilt für jede Sprache
        const hier = erkannt(kopf);
        K.spracheFuerTest('de', null);
        Z.zeitenFuerBetrieb('AT');
        const deutsch = erkannt(kopf);
        K.spracheFuerTest(s, w);
        Z.zeitenFuerBetrieb(land);
        if (JSON.stringify(hier) !== JSON.stringify(ziel) || JSON.stringify(deutsch) !== JSON.stringify(ziel))
          falsch.push(`${s}/${land} ${art}: ${ziel.map((i) => kopf[i]).join(' | ')} → erkannt ${JSON.stringify(hier)} / deutsch ${JSON.stringify(deutsch)}, soll ${JSON.stringify(ziel)}`);
        if (land !== 'AT' && art === 'Export') neutralGesehen.push(kopf[ziel[0]]);
      }
    }
  }
  check('Deutsch + 13 Sprachen, Betrieb in FI/GB/US/LI (neutral) und AT (Pflicht): Vorlage und Export → Import findet Mo–Fr, Sa, So/Feiertag',
    falsch.length === 0, falsch.slice(0, 6));
  check('dabei wirklich neutrale Köpfe (kein Pflicht-Wort der Sprache)', neutralGesehen.length === 14 * 4 && neutralGesehen.every((h, i) => !PFLICHT[[ 'de', ...SPRACHEN][Math.floor(i / 4)]].test(h)), neutralGesehen.filter((h, i) => PFLICHT[['de', ...SPRACHEN][Math.floor(i / 4)]].test(h)).slice(0, 5));
  // die Fälle aus dem Prüfbericht (Gesamtprüfung Runde 2, W2)
  K.spracheFuerTest('fi', WB.fi);
  Z.zeitenFuerBetrieb('FI');
  const fiExport = exportKopf();
  check('FI: Export „Hoitoajat ma–pe“ … → Import erkennt alle drei', fiExport.includes('Hoitoajat ma–pe') && !erkannt(fiExport).includes(-1), fiExport);
  K.spracheFuerTest('en', WB.en);
  Z.zeitenFuerBetrieb('GB');
  const gbVorlage = vorlageKopf();
  check('GB: Vorlage „Service hours Mon–Fri“ … → Import erkennt alle drei', gbVorlage.includes('Service hours Mon–Fri') && !erkannt(gbVorlage).includes(-1), gbVorlage);
  // K1: Text-Konstanten der Module folgen dem Ersatz (Vorlage geladen, bevor der Betrieb da war; Wechsel in derselben Sitzung)
  K.spracheFuerTest('de', null);
  Z.zeitenFuerBetrieb(null);
  const vorher = IO.TEMPLATE_HEADER[9];
  Z.zeitenFuerBetrieb('FI');
  const fi = IO.TEMPLATE_HEADER[9];
  Z.zeitenFuerBetrieb('AT');
  const at = IO.TEMPLATE_HEADER[9];
  check('Vorlage (TEMPLATE_HEADER) folgt dem Ersatz: ohne Land „Pflichtzeiten Mo–Fr“ → FI „Räumzeiten Mo–Fr“ → AT wieder „Pflichtzeiten Mo–Fr“',
    vorher === 'Pflichtzeiten Mo–Fr' && fi === 'Räumzeiten Mo–Fr' && at === 'Pflichtzeiten Mo–Fr', [vorher, fi, at]);
  const kern = quelle('src/i18n/index.ts');
  check('Übersetzungskern: textErsatzSetzen bildet die Modul-Texte nur bei einem Wechsel neu',
    /export function textErsatzSetzen\([^\n]*\n {2}if \(e === ersatz\) return;\n {2}ersatz = e;\n {2}modulTexteNeu\(\);\n\}/.test(kern));
  Z.zeitenFuerBetrieb(null);
}

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
