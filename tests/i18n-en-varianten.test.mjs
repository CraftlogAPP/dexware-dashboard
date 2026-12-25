// Englisch im Dashboard (17.12.2026): britisch wie die WinterDex-App, für die USA eine kleine amerikanische Überlagerung.
//   [1] Wortliste = die der App (tools/i18n/enUS.cjs: Fingerabdruck; mit WINTERDEX_MOBILE byte-gleich mit
//       mobile/scripts/lib/enUS.js); die Dashboard-Wörter ergänzen nur
//   [2] Wörterbuch britisch: kein amerikanisches Wort der Liste, Datums-Vorlagen Tag vor Monat
//   [3] Überlagerung (tools/i18n/enUS.mjs): nur geänderte Texte, gleiche Platzhalter, Monat vor Tag
//   [4] Laufzeit (src/i18n/index.ts): britisch; amerikanisch im Nachweis eines US-Betriebs (mitRegion/imBericht) und bei
//       einem Browser „en-US“ — im Nachweis zählt das Land des Betriebs; Texte auf Modulebene folgen; andere Sprachen und
//       Deutsch unberührt
//   [5] vite.config.ts: die Überlagerung kommt nur mit dem englischen Wörterbuch-Skript
//   [6] Kunden-Seiten (Kunden-Link /nachweis, src/kunden): britisch; Betrieb in den USA amerikanisch (EN_US = Wortliste)
//   [7] Streumittel/Maßnahme in den USA wie die App (K5): Material, Sand, Treated — nie „Grit“/„Salted“; britisch unverändert
//   node tests/i18n-en-varianten.test.mjs        (WINTERDEX_MOBILE=…/mobile für den Abgleich mit der App)
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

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
const lf = (t) => t.replace(/\r\n/g, '\n');
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const EN = json('en');
const FR = { ...EN, ...json('fr') };
const require = createRequire(import.meta.url);
const APP = require('../tools/i18n/enUS.cjs');
const V = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);

// ---------------------------------------------------------------------------------------------------------------- [1]
console.log('\n[1] Wortliste = die der App');
{
  const KOPIE_SHA = '078ce45308b1c6f761974ae722d82d932af21c21689e51e1fe927f9ca44edab7'; // App 1.1.13 d5f080d („sleet“ und „24 November“ dazu), davor master 7e459ec (Zeile „einsatz.liste.suche“ dort seit 47da489 entfallen: „Property, route or action“ ist britisch wie amerikanisch)
  const kopie = lf(readFileSync(path.join(W, 'tools/i18n/enUS.cjs'), 'utf8'));
  const sha = createHash('sha256').update(kopie).digest('hex');
  check('tools/i18n/enUS.cjs = App-Stand d5f080d (Fingerabdruck)', sha === KOPIE_SHA, sha);
  const mobil = process.env.WINTERDEX_MOBILE;
  if (!mobil) console.log('  HINWEIS: byte-gleich mit der App NICHT geprüft — WINTERDEX_MOBILE=…/mobile setzen (im Release Pflicht, Drehbuch V6)');
  else {
    const p = path.join(mobil, 'scripts/lib/enUS.js');
    check('… byte-gleich mit der App (mobile/scripts/lib/enUS.js)', existsSync(p) && lf(readFileSync(p, 'utf8')) === kopie, existsSync(p) ? 'abweichend' : `fehlt: ${p}`);
  }
  // die App ergänzt nur den großen Anfangsbuchstaben — „CANCELLED“ (Nachweis-Stempel) braucht einen eigenen Eintrag
  const appGb = new Set(APP.WOERTER.flatMap(([gb]) => [gb, gb.charAt(0).toUpperCase() + gb.slice(1)]));
  check(`Dashboard-Wörter ergänzen nur (${V.WOERTER_DASHBOARD.length}: ${V.WOERTER_DASHBOARD.map(([gb]) => gb).join(', ')})`, V.WOERTER_DASHBOARD.every(([gb, us]) => !appGb.has(gb) && gb !== us));
  check('nachUS wie die App, plus Dashboard-Wörter', V.nachUS('Cancelled · litres · pavements · gritting · colour') === APP.nachUS('Cancelled · litres · pavements · gritting · colour') && V.nachUS('CANCELLED · 1 kilometre · totalled') === 'CANCELED · 1 kilometer · totaled');
}

// ---------------------------------------------------------------------------------------------------------------- [2]
console.log('\n[2] Englisch britisch (wie die App)');
{
  const usWoerter = [...APP.WOERTER, ...V.WOERTER_DASHBOARD]
    .map(([gb, us]) => us)
    .filter((us) => !/^(salt|salts)$/i.test(us)); // „salt“ als Streumittel-Name ist britisch wie amerikanisch
  const muster = (s) => new RegExp(`(?<![\\p{L}\\p{N}/.-])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}/])`, 'iu');
  const treffer = [];
  // „Meter readings“ (Zählerstände, Wort der ObjektDex-App) meint das Messgerät — britisch wie amerikanisch „meter“
  const ohneZaehler = (v) => v.replace(/\{\{\w+\}\}/g, '').replace(/\bmeter readings?\b/gi, ''); // Namen von Platzhaltern sind kein Text
  for (const [k, v] of Object.entries(EN)) for (const us of usWoerter) if (muster(us).test(ohneZaehler(v))) treffer.push(`${k}: „${us}“ in ${v.slice(0, 80)}`);
  check(`kein amerikanisches Wort der Liste im Wörterbuch (${Object.keys(EN).length} Texte)`, treffer.length === 0, treffer.slice(0, 8));
  const tagVorn = Object.entries(V.DATUM_US).filter(([k, [gb]]) => !EN[k]?.includes(gb));
  check(`Datums-Vorlagen Tag vor Monat (${Object.keys(V.DATUM_US).length})`, tagVorn.length === 0, tagVorn.map(([k]) => `${k}: ${EN[k]}`));
  check('Stichproben: Litres, Cancelled, pavements, grey, snowplough, licence, centre',
    EN['wd.exportLists.liter'] === 'Litres' && EN['wd.exportLists.storniert'] === 'Cancelled' && /pavements and footpaths/.test(EN['wd.types.rechtlicherRahmenAllgemeinerHinw2']) &&
    /grey ↔/.test(EN['wd.routeReport.gefahrenMind80Der']) && /snowplough/.test(EN['wd.types.geraetZBSchneefraese']) && /municipal licence/.test(EN['rahmen.lib.aboAnzeige.proGiltFuerDeinen']) &&
    EN['wd.pages.TourEditor.zBOrtskernFrueh'] === 'e.g. Town centre early');
  check('Adressen der Lizenz bleiben (creativecommons.org/licenses/…)', EN['wd.wetterDemo.wetterdatenGeosphereAustriaData'].includes('licence CC BY 4.0 (creativecommons.org/licenses/by/4.0)'));
}

// ---------------------------------------------------------------------------------------------------------------- [3]
console.log('\n[3] Überlagerung en-US');
const US = V.ueberlagerung(EN);
{
  const n = Object.keys(US).length;
  check(`nur Texte, die sich ändern (${n} von ${Object.keys(EN).length})`, n > 50 && n < 300 && Object.entries(US).every(([k, v]) => k in EN && v !== EN[k]));
  const ph = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
  const anders = Object.keys(US).filter((k) => ph(US[k]) !== ph(EN[k]));
  check('gleiche Platzhalter wie britisch', anders.length === 0, anders);
  check('Beispiele: Liters, Canceled/CANCELED, sidewalks, gray, snowplow, ZIP code, Treated (K5)',
    US['wd.exportLists.liter'] === 'Liters' && US['wd.exportLists.storniert'] === 'Canceled' && US['wd.report.storniert'] === 'CANCELED' &&
    /sidewalks and footpaths/.test(US['wd.types.rechtlicherRahmenAllgemeinerHinw2']) && /gray ↔/.test(US['wd.routeReport.gefahrenMind80Der']) &&
    /snowplow/.test(US['wd.types.geraetZBSchneefraese']) && /ZIP code/.test(US['wd.Onboarding.strasseNrPlzOrt']) && US['wd.exportLists.gestreut'] === 'Treated',
    ['wd.exportLists.liter', 'wd.report.storniert', 'wd.Onboarding.strasseNrPlzOrt', 'wd.exportLists.gestreut'].map((k) => US[k]));
  check('Monat vor Tag in den Datums-Vorlagen', US['wd.schadenfallAkte.uhr'] === '{{wochentag}} {{zwei2}}/{{zwei}}/{{j}}, {{uhrzeit}}' && US['wd.rueckblickDaten.stand'] === '{{jahr}} · as of {{monat}} {{tag}}', [US['wd.schadenfallAkte.uhr'], US['wd.rueckblickDaten.stand']]);
  let wirft = false;
  try {
    V.ueberlagerung({ ...EN, 'wd.schadenfallAkte.uhr': '{{wochentag}} {{j}}-{{zwei2}}-{{zwei}}' });
  } catch {
    wirft = true;
  }
  check('Datums-Vorlage geändert → Fehler beim Erzeugen (nie still britisch)', wirft);
}

// ---------------------------------------------------------------------------------------------------------------- [4]
console.log('\n[4] Laufzeit: britisch, amerikanisch für die USA');
{
  const K = await web('src/i18n/index.ts');
  const BE = await web('src/i18n/bericht.ts');
  const ST = await web('src/winterdex/aussendienst/tour/strassenTour.ts');
  await web('src/winterdex/aussendienst/tourTexte.ts');
  await web('src/i18n/de/wd.ts'); // deutsche Texte von wd.exportLists.* (für „Deutsch unberührt“)
  globalThis.__dexwareWb = { en: EN, fr: FR };
  globalThis.__dexwareEnUS = US;
  K.browserRegionFuerTest(null);
  K.spracheFuerTest('en', EN);
  const L = 'wd.exportLists.liter';
  check('Oberfläche englisch, Browser ohne Gebiet: britisch', K.t(L) === 'Litres' && K.t('wd.schadenfallAkte.uhr', { wochentag: 'Thu', zwei: '03', zwei2: '12', j: 2026, uhrzeit: '06:15' }) === 'Thu 03/12/2026, 06:15');
  check('Nachweis eines US-Betriebs (mitRegion US): amerikanisch, Monat vor Tag; danach wieder britisch',
    K.mitRegion('US', () => K.t(L)) === 'Liters' && K.mitRegion('US', () => K.t('wd.schadenfallAkte.uhr', { wochentag: 'Thu', zwei: '03', zwei2: '12', j: 2026, uhrzeit: '6:15 AM' })) === 'Thu 12/03/2026, 6:15 AM' && K.t(L) === 'Litres');
  check('Nachweis GB/IE/CA/AT: britisch', ['GB', 'IE', 'CA', 'AT'].every((l) => K.mitRegion(l, () => K.t(L)) === 'Litres'));
  check('imBericht (US-Betrieb, Berichtssprache Englisch): amerikanisch', BE.imBericht({ land: 'US' }, () => K.t('wd.exportLists.gestreut')) === 'Treated' && BE.imBericht({ land: 'GB' }, () => K.t('wd.exportLists.gestreut')) === 'Gritted');
  K.browserRegionFuerTest('US');
  check('Browser „en-US“: Oberfläche amerikanisch; im Nachweis zählt das Land des Betriebs (AT/GB britisch)', K.t(L) === 'Liters' && K.mitRegion('AT', () => K.t(L)) === 'Litres' && K.mitRegion('GB', () => K.t(L)) === 'Litres' && K.t(L) === 'Liters');
  K.browserRegionFuerTest(null);
  // Texte auf Modulebene (hier: Text-Tabellen der Tour-Kopie, aussendienst/tourTexte.ts) folgen dem Wechsel
  const lauf = { id: 'l', routeId: 'r', ich: false, name: 'Mia', art: 'tour', gestartet: '2026-12-13T05:00:00Z', herzschlag: '2026-12-13T05:40:00Z', fertig: 3, gesamt: 7, status: 'abgebrochen', beendet: null };
  const gb = ST.laufText(lauf);
  const us = K.mitRegion('US', () => ST.laufText(lauf));
  check('Texte auf Modulebene folgen (Tour: „Cancelled“ → im US-Nachweis „Canceled“, danach wieder „Cancelled“)', /^Cancelled – Mia/.test(gb) && /^Canceled – Mia/.test(us) && ST.laufText(lauf) === gb, [gb, us]);
  K.spracheFuerTest('fr', FR);
  check('andere Sprachen unberührt (Französisch im US-Nachweis bleibt französisch)', K.mitRegion('US', () => K.t(L)) === FR[L] && K.t(L) === FR[L]);
  K.spracheFuerTest('de', null);
  check('Deutsch unberührt', K.mitRegion('US', () => K.t(L)) === 'Liter' && K.t(L) === 'Liter');
  delete globalThis.__dexwareEnUS;
  K.spracheFuerTest('en', EN);
  check('ohne Überlagerung (Wörterbuch ohne __dexwareEnUS): britisch, auch für die USA', K.mitRegion('US', () => K.t(L)) === 'Litres');
  K.spracheFuerTest('de', null);
}

// ---------------------------------------------------------------------------------------------------------------- [5]
console.log('\n[5] vite.config.ts: Überlagerung im englischen Wörterbuch-Skript');
{
  const cfgMod = await import(pathToFileURL(path.join(W, 'vite.config.ts')).href);
  const cfg = typeof cfgMod.default === 'function' ? cfgMod.default({ mode: 'production', command: 'build' }) : cfgMod.default;
  const plugin = cfg.plugins.flat().find((p) => p && p.name === 'dex-sprache');
  plugin.configResolved({ command: 'build' });
  const dateien = new Map();
  plugin.buildStart.call({ emitFile: (f) => dateien.set(f.fileName, f.source) });
  const lauf = (code) => {
    const fenster = { __dexwareSpracheGewollt: code };
    vm.runInContext(dateien.get([...dateien.keys()].find((f) => f.startsWith(`assets/sprache-${code}-`))), vm.createContext({ window: fenster }));
    return fenster;
  };
  const en = lauf('en');
  const fr = lauf('fr');
  check('englisches Skript: Überlagerung = tools/i18n/enUS.mjs aus dem britischen Wörterbuch', JSON.stringify(en.__dexwareEnUS) === JSON.stringify(US) && en.__dexwareWoerter['wd.exportLists.liter'] === 'Litres');
  check('andere Sprachen ohne Überlagerung', fr.__dexwareEnUS === undefined && fr.__dexwareSprache === 'fr');
}

// ---------------------------------------------------------------------------------------------------------------- [6]
console.log('\n[6] Kunden-Seiten: britisch, Betrieb in den USA amerikanisch');
{
  const KT = await web('src/kunden/kundenTexte.ts');
  const KS = await web('src/kunden/kundenSprache.ts');
  const en = KT.KUNDEN_TEXTE.en;
  const soll = Object.fromEntries(Object.entries(en).map(([k, v]) => [k, V.textUS(k, v, V.STREU_US_KUNDEN)]).filter(([k, u]) => u !== en[k]));
  check(`EN_US = genau die Abweichungen nach der Wortliste (${Object.keys(soll).length}: ${Object.keys(soll).join(', ')})`, JSON.stringify(KT.EN_US) === JSON.stringify(soll),
    { zuviel: Object.keys(KT.EN_US).filter((k) => KT.EN_US[k] !== soll[k]), fehlt: Object.keys(soll).filter((k) => KT.EN_US[k] !== soll[k]) });
  const gb = KS.kundenFormat('en', 'GB', 'Europe/London');
  const us = KS.kundenFormat('en', 'US', 'America/New_York');
  const fi = KS.kundenFormat('en', 'FI', 'Europe/Helsinki');
  const de = KS.kundenFormat('de', 'AT', 'Europe/Vienna');
  check('britisch (GB, Finnland auf Englisch): Gritted, Cancelled', gb.massnahme('gritted') === 'Gritted' && fi.t('einsatz.storniert').startsWith('Cancelled') && gb.t('nachweis.zeitraum.storniertN', { n: 3 }) === 'plus 3 cancelled entries (marked)');
  check('Betrieb in den USA: Treated, Sand, Canceled (auch mit Zahl und neben der Zahl)', us.massnahme('gritted') === 'Treated' && us.massnahme('cleared_gritted') === 'Cleared + treated' && us.t('streumittel.Splitt') === 'Sand' && gb.t('streumittel.Splitt') === 'Grit' && us.t('einsatz.storniert').startsWith('Canceled') &&
    us.t('nachweis.zeitraum.storniertN', { n: 3 }) === 'plus 3 canceled entries (marked)' && us.tNebenZahl('nachweis.zeitraum.storniert1', 1, { n: 1 }) === 'plus 1 canceled entry (marked)',
    [us.massnahme('gritted'), us.t('nachweis.zeitraum.storniertN', { n: 3 })]);
  const ws = [[{ source: 'geosphere' }, { source: 'dwd' }], [{ source: 'open-meteo' }], [{ source: 'meteoschweiz' }]];
  check('Wetter-Quellen: britisch „organisations“, USA = Wortliste („organizations“)', ws.every((w) => us.quelle(w) === V.nachUS(gb.quelle(w))) && /organisations named/.test(gb.quelle(ws[0])) && /organizations named/.test(us.quelle(ws[0])) && V.nachUS(gb.quelle(ws[0])) !== gb.quelle(ws[0]),
    [gb.quelle(ws[0]), us.quelle(ws[0])]);
  const gbSeite = Object.keys(en).map((k) => gb.t(k)).join('\n');
  check('ganze britische Seite ohne amerikanische Schreibweise (nachUS ändert nur, was EN_US führt)', Object.keys(en).every((k) => V.textUS(k, gb.t(k), V.STREU_US_KUNDEN) === us.t(k)) && !/\b(canceled|salted|organizations)\b/i.test(gbSeite));
  check('Deutsch unberührt', de.massnahme('gritted') === 'Gestreut' && de.t('einsatz.storniert') === KT.KUNDEN_TEXTE.de['einsatz.storniert'], de.massnahme('gritted'));
}

// ---------------------------------------------------------------------------------------------------------------- [7]
console.log('\n[7] Streumittel und Maßnahme in den USA wie die App (K5)');
{
  const grit = /\b(un)?grit(s|ted)?\b|\bre-grit\b/i;
  const ohneFelder = (s) => s.replace(/\{\{\w+\}\}/g, '{{}}');
  const britisch = Object.keys(EN).filter((k) => grit.test(ohneFelder(EN[k])));
  const offen = britisch.filter((k) => grit.test(ohneFelder(US[k] ?? EN[k])));
  check(`jeder britische Text mit „grit/gritted“ hat in den USA ein anderes Wort (${britisch.length} Texte)`, britisch.length >= 45 && offen.length === 0, offen.map((k) => `${k}: ${US[k] ?? EN[k]}`));
  const ganzUS = Object.entries({ ...EN, ...US }).filter(([, v]) => /grit/i.test(ohneFelder(v))).map(([k, v]) => `${k}: ${v}`);
  check(`ganze Oberfläche en-US ohne „grit“ (${Object.keys(EN).length} Texte, Platzhalter-Namen ausgenommen)`, ganzUS.length === 0, ganzUS);
  const salted = Object.entries(US).filter(([, v]) => /\bsalted\b/i.test(v)).map(([k]) => k);
  check('nirgends „Salted“ (Maßnahme heißt „Treated“; die Tätigkeit bleibt „salting“ wie in der App)', salted.length === 0 && US['wd.aussendienst.StreckeFahren.jaIchStreue'] === "Yes, I'm salting", salted);
  const W_ = APP.WERTE_US;
  const gleich = [
    ['wd.types.gestreut', 'typen.massnahme.gritted'], ['wd.types.geraeumtGestreut', 'typen.massnahme.clearedGritted'],
    ['wd.exportLists.gestreut', 'typen.massnahme.gritted'], ['wd.exportLists.geraeumtGestreut', 'typen.massnahme.clearedGritted'],
    ['wd.rueckblickDaten.gestreut', 'rueckblick.massnahme.gritted'], ['wd.rueckblickDaten.geraeumtGestreut', 'rueckblick.massnahme.clearedGritted'],
    ['wd.rueckblickDaten.gestreutMeist2', 'rueckblick.bild.gestreutMeist'], ['wd.rueckblickDaten.gestreut2', 'rueckblick.satz.menge'],
    ['wd.rueckblickDaten.gestreutMeist', 'rueckblick.satz.mengeMittel'], ['wd.exportLists.streumittel', 'pdf.bericht.spalteStreumittel'],
    ['wd.heuteNachtDaten.oertlicheVorgabenZuStreumitteln', 'heuteNacht.streu.vorgaben'], ['wd.heuteNachtDaten.vorschlagAbstumpfendeMittelWie', 'heuteNacht.streu.vorschlag'],
    ['wd.heuteNachtDaten.beiDirHinterlegtDamit', 'heuteNacht.streu.hinterlegt'], ['wd.EinsatzSteuerung.zBEingaengeZuerst', 'einsatz.anordnen.notizPlatzhalter'],
  ];
  const ungleich = gleich.filter(([d, a]) => !W_[a] || ohneFelder(US[d] ?? '') !== ohneFelder(W_[a]));
  check(`gleiche Wörter wie die App (WERTE_US, ${gleich.length} Paare: Treated, Cleared + treated, spread, Material, sand)`, ungleich.length === 0, ungleich.map(([d, a]) => `${d}: ${US[d]} ≠ ${a}: ${W_[a]}`));
  const KT = await web('src/kunden/kundenTexte.ts');
  const KS = await web('src/kunden/kundenSprache.ts');
  const usSeite = KS.kundenFormat('en', 'US', 'America/New_York');
  const kundenGrit = Object.keys(KT.KUNDEN_TEXTE.en).map((k) => [k, usSeite.t(k)]).filter(([, v]) => /grit/i.test(ohneFelder(v)));
  const kundenMassnahme = ['gritted', 'cleared_gritted'].map((m) => usSeite.massnahme(m)).filter((v) => /grit/i.test(v));
  check(`Kunden-Seite eines US-Betriebs ohne „grit“ (${Object.keys(KT.KUNDEN_TEXTE.en).length} Texte + Maßnahmen)`, kundenGrit.length === 0 && kundenMassnahme.length === 0, [...kundenGrit, ...kundenMassnahme]);
  check('Kunden-Seite gleich der App: Maßnahme und Splitt', KT.EN_US['massnahme.gritted'] === W_['typen.massnahme.gritted'] && KT.EN_US['massnahme.cleared_gritted'] === W_['typen.massnahme.clearedGritted'] && KT.EN_US['streumittel.Splitt'] === W_['typen.streumittel.Splitt'], [KT.EN_US['massnahme.gritted'], KT.EN_US['streumittel.Splitt']]);
  check('britisch unverändert: Gritted, Cleared + gritted, Grit, Grit types', EN['wd.types.gestreut'] === 'Gritted' && EN['wd.exportLists.geraeumtGestreut'] === 'Cleared + gritted' && EN['wd.exportLists.streumittel'] === 'Grit' && EN['wd.StreumittelKarte.streumittelBeimErfassen'] === 'Grit types when logging');
  let wirft = '';
  try {
    V.ueberlagerung({ ...EN, 'wd.exportLists.streumittelGesamt': 'Grit in total' });
  } catch (e) {
    wirft = e.message;
  }
  check('britischer Text geändert → Fehler beim Erzeugen (nie still „Grit“ in den USA)', /Streu-Stück/.test(wirft), wirft);
  let fehlt = '';
  try {
    const { 'wd.types.gestreut': _weg, ...rest } = EN;
    V.ueberlagerung(rest);
  } catch (e) {
    fehlt = e.message;
  }
  check('Streu-Text fehlt im Wörterbuch → Fehler', /fehlt im Wörterbuch/.test(fehlt), fehlt);
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
if (fail) process.exit(1);
