// Amerikanisches Englisch im Dashboard (17.12.2026), wie die WinterDex-App: „en“ ist britisch (colour, centre, cancelled,
// litres, pavements, Tag vor Monat). Für die USA — im Nachweis das Land des Betriebs, sonst ein Browser „en-US“ — liegt eine
// kleine Überlagerung darüber: NUR die Texte, die sich durch die Wortliste ändern, plus Monat vor Tag in den
// Datums-Vorlagen. Die Überlagerung kommt mit dem englischen Wörterbuch-Skript (vite.config.ts → __dexwareEnUS), gelesen in
// src/i18n/index.ts.
//
// Wortliste = die der App: enUS.cjs ist eine Kopie von mobile/scripts/lib/enUS.js (Fingerabdruck und Abgleich in
// tests/i18n-en-varianten.test.mjs); dazu wenige Wörter, die nur im Dashboard vorkommen (WOERTER_DASHBOARD).
//
// Streumittel und Streu-Maßnahme wie die App (K5, team-lead 17.12.2026, dort WERTE_US): „Grit“ ist britisch. In den USA heißt
// Splitt „Sand“, das Streumittel allgemein „material“, die Maßnahme „Gestreut“ neutral „Treated“ — sonst stünde bei Splitt
// „Salted · Sand“. Die Dashboard-Schlüssel stehen in STREU_US (Stücke, vor der Wortliste ersetzt), die der Kunden-Seiten in
// STREU_US_KUNDEN. Das Streuen als Tätigkeit bleibt wie in der App „salting“ (Wortliste).
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const APP = require('./enUS.cjs');

/** [britisch, amerikanisch] — nur im Dashboard (Reihenfolge wie in der App: Wendungen vor Einzelwörtern) */
export const WOERTER_DASHBOARD = [
  ['CANCELLED', 'CANCELED'],
  ['kilometre', 'kilometer'],
  ['totalled', 'totaled'],
  ['summarised', 'summarized'],
];

const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const muster = (s) => new RegExp(`(?<![\\p{L}\\p{N}-])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
const REGELN = WOERTER_DASHBOARD.flatMap(([gb, us]) => {
  const r = [[muster(gb), us]];
  if (gross(gb) !== gb) r.push([muster(gross(gb)), gross(us)]);
  return r;
});

/** Britischer Text → amerikanischer Text (Wortliste der App, dann die des Dashboards) */
export function nachUS(text) {
  let s = APP.nachUS(text);
  for (const [re, us] of REGELN) s = s.replace(re, us);
  return s;
}

/** Datums-Vorlagen: in den USA Monat vor Tag — [britisches Stück, amerikanisches Stück], genau einmal im Text */
export const DATUM_US = {
  'wd.auftraggeberBericht.bisherZuletztUhr': ['{{zwei}}/{{zwei2}}/{{j}}', '{{zwei2}}/{{zwei}}/{{j}}'],
  'wd.kundenLink.zuletztGeoeffnetUhrAbgerufen': ['{{zwei}}/{{zwei2}}/{{getFullYear}}', '{{zwei2}}/{{zwei}}/{{getFullYear}}'],
  'wd.kundenLink.uhrAbgerufen': ['{{zwei}}/{{zwei2}}/{{getFullYear}}', '{{zwei2}}/{{zwei}}/{{getFullYear}}'],
  'wd.mitteilungenDaten.uhr': ['{{zwei}}/{{zwei2}}/{{j}}', '{{zwei2}}/{{zwei}}/{{j}}'],
  'wd.schadenfallAkte.uhr': ['{{zwei}}/{{zwei2}}/{{j}}', '{{zwei2}}/{{zwei}}/{{j}}'],
  'wd.rueckblickDaten.stand': ['as of {{tag}} {{monat}}', 'as of {{monat}} {{tag}}'],
  'wd.rueckblickDaten.mitWinterdexStandEinsatz': ['as of {{tag}} {{monat}}', 'as of {{monat}} {{tag}}'],
  'wd.rueckblickDaten.mitWinterdexStandEinsaetze': ['as of {{tag}} {{monat}}', 'as of {{monat}} {{tag}}'],
};

/** Streumittel/Maßnahme in den USA (K5): je Schlüssel [britisches Stück, amerikanisches Stück], jedes genau einmal im britischen
 *  Text — ändert sich der britische Text, bricht das Erzeugen ab (nie still „Grit“/„Salted“). Danach greift die Wortliste. */
const MATERIAL = [['Grit', 'Material']];
export const STREU_US = {
  // Streumittel = Material
  'wd.aussendienst.Felder.streumittel': MATERIAL,
  'wd.aussendienst.Felder.streumengeIn': MATERIAL,
  'wd.pages.EinsatzErfassen.streumittel': MATERIAL,
  'wd.pages.EinsatzErfassen.streumengeIn': MATERIAL,
  'wd.pages.OperationDetail.streumittel': MATERIAL,
  'wd.pages.Operations.streumittel': MATERIAL,
  'wd.pages.Operations.streumenge': MATERIAL,
  'wd.pages.PropertyDetail.streumittel': MATERIAL,
  'wd.pages.RunDetail.streumittel': MATERIAL,
  'wd.exportLists.streumittel': MATERIAL,
  'wd.exportLists.streumenge': MATERIAL,
  'wd.exportLists.streumittelGesamt': [['Total grit', 'Total material']],
  'wd.exportLists.blattStreumittelMengenJe': [['“Grit” sheet', '“Material” sheet']],
  'wd.report.streumittel': MATERIAL,
  'wd.routeReport.massnahmeStreumittel': [['Grit:', 'Material:']],
  'wd.schadenfallAkte.streumittel': MATERIAL,
  'wd.winterdienstPlan.streumittelInDerApp': MATERIAL,
  'wd.streumenge.streumittelNichtAngegeben': [['grit not specified', 'material not specified']],
  'wd.pages.Properties.objekteRaeumzeitenReihenfolgeZus': [['team and grit as a PDF', 'team and materials as a PDF']],
  'wd.KundenLinkKarte.deinAuftraggeberZB': [['action, grit, weather', 'action, material, weather']],
  'wd.StreumittelKarte.streumittel': [['Grit', 'Materials']],
  'wd.StreumittelKarte.streumittelBeimErfassen': [['Grit types when logging', 'Materials when logging']],
  'wd.StreumittelKarte.antippenSchaltetEinStreumittel': [['a grit type', 'a material']],
  'wd.streumittel.streumittelAusblendenKommtMit': [['Hiding grit types', 'Hiding materials'], ['all grit types are', 'all materials are']],
  'wd.streumittel.nurInhaberOderVerwalter': [['the grit types', 'the materials']],
  'wd.streumittel.mindestensEinStreumittelAusser': [['one grit type', 'one material']],
  'wd.streumittel.unbekanntesStreumittelBitteDie': [['Unknown grit type', 'Unknown material']],
  // Name des Streumittels (streumittel.ts streumittelName, wie die App typen.streumittel.Splitt)
  'wd.streumittel.nameSplitt': [['Grit', 'Sand']],
  // Splitt = Sand, abstumpfende Mittel wie die App (heuteNacht.streu.*)
  'wd.EinsatzSteuerung.zBEingaengeZuerst': [['salt instead of grit', 'salt instead of sand']],
  'wd.heuteNachtDaten.oertlicheVorgabenZuStreumitteln': [['rules on grit and de-icers', 'rules on salt, sand and de-icers']],
  'wd.heuteNachtDaten.vorschlagAbstumpfendeMittelWie': [['abrasive grit such as chippings or sand', 'abrasives such as sand or crushed stone']],
  'wd.heuteNachtDaten.fuerDieseKaelteAbstumpfende': [['abrasive grit such as chippings or sand', 'abrasives such as sand or crushed stone']],
  'wd.heuteNachtDaten.beiDirHinterlegtDamit': [['use it to re-grit where needed', 'use it to treat again where needed']],
  // Maßnahme „Gestreut“ = Treated; Menge „gestreut“ = spread
  'wd.types.gestreut': [['Gritted', 'Treated']],
  'wd.types.geraeumtGestreut': [['Cleared + gritted', 'Cleared + treated']],
  'wd.exportLists.gestreut': [['Gritted', 'Treated']],
  'wd.exportLists.geraeumtGestreut': [['Cleared + gritted', 'Cleared + treated']],
  'wd.exportLists.stdGestreut': [['Gritted (h)', 'Treated (h)']],
  'wd.exportLists.stdGeraeumtGestreut': [['Cleared + gritted (h)', 'Cleared + treated (h)']],
  'wd.exportLists.davonMitStreuen': [['with gritting', 'treated']],
  'wd.objekteinsaetze.einsaetzeAmSelbenObjekt': [['“With gritting”', '“Treated”'], ['is “Gritted” or “Cleared + gritted”', 'is “Treated” or “Cleared + treated”']],
  'wd.rueckblickDaten.gestreut': [['Gritted', 'Treated']],
  'wd.rueckblickDaten.geraeumtGestreut': [['Cleared + gritted', 'Cleared + treated']],
  'wd.rueckblickDaten.gestreutMeist': [['gritted, mostly', 'spread, mostly']],
  'wd.rueckblickDaten.gestreut2': [['{{menge}} gritted', '{{menge}} spread']],
  'wd.rueckblickDaten.gestreutMeist2': [['Gritted · mostly', 'Treated · mostly']],
  'wd.heuteNachtDaten.gestreut': [['{{gestreut}} gritted', '{{gestreut}} treated']],
  'wd.wetterDemo.aufAllenUngestreutenFlaechen': [['ungritted', 'untreated']],
};

/** dasselbe für die Kunden-Seiten (src/kunden/kundenTexte.ts → EN_US; Schlüssel der Kunden-Texte) */
export const STREU_US_KUNDEN = {
  'massnahme.gritted': [['Gritted', 'Treated']],
  'massnahme.cleared_gritted': [['Cleared + gritted', 'Cleared + treated']],
  'streumittel.Splitt': [['Grit', 'Sand']],
};

/** Britischer Text eines Schlüssels → amerikanisch: erst die Streu-Stücke der Tabelle, dann die Wortliste */
export function textUS(k, text, tabelle = STREU_US) {
  let s = text;
  for (const [gb, us] of tabelle[k] ?? []) {
    if (s.split(gb).length !== 2) throw new Error(`en-US: Streu-Stück „${gb}“ passt nicht mehr zu ${k}: ${text}`);
    s = s.replace(gb, us);
  }
  return nachUS(s);
}

/** Überlagerung aus dem britischen Wörterbuch: alle Schlüssel, deren Text sich ändert (sortiert) */
export function ueberlagerung(en) {
  const o = {};
  for (const k of Object.keys(en).sort()) {
    let us = textUS(k, en[k]);
    const d = DATUM_US[k];
    if (d) {
      if (us.split(d[0]).length !== 2) throw new Error(`en-US: Datums-Vorlage ${k} passt nicht mehr: ${en[k]}`);
      us = us.replace(d[0], d[1]);
    }
    if (us !== en[k]) o[k] = us;
  }
  for (const k of Object.keys(DATUM_US)) if (!(k in en)) throw new Error(`en-US: Datums-Vorlage ${k} fehlt im Wörterbuch`);
  for (const k of Object.keys(STREU_US)) if (!(k in en)) throw new Error(`en-US: Streu-Text ${k} fehlt im Wörterbuch`);
  return o;
}
