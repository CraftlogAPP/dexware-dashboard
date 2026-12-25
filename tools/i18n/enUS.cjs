// Amerikanisches Englisch aus dem britischen Grundtext (17.12.2026).
//
// Die App-Sprache „en“ ist britisch (colour, centre, cancelled, litres, pavements, gritting …). Für Handys bzw. Betriebe in
// den USA legt src/i18n/enUS.ts eine kleine Überlagerung darüber — NUR die Texte, die sich durch diese Wortliste ändern,
// plus die Reihenfolge Monat/Tag in den wenigen Datums-Vorlagen (DATUM_US). Erzeugt wird enUS.ts mit
//   node scripts/en-us-erzeugen.js
// und scripts/test-en-varianten.js prüft, dass die Datei genau dem entspricht (en-US weicht nur in der Wortliste ab).
//
// Regeln der Wortliste: ganze Wörter, Groß-/Kleinschreibung des ersten Buchstabens bleibt; längere Wendungen zuerst.
// Das Streuen als Tätigkeit heißt in den USA „salting“ (Wortliste).
//
// Streumittel und Streu-Maßnahme (K5, team-lead 17.12.2026): „Grit“ ist britisch. In den USA heißt Splitt „Sand“, das
// Streumittel allgemein „material“, und die Maßnahme „Gestreut“ neutral „Treated“ (wie fr „Traité“, H2/2) — sonst stünde
// bei Splitt „Salted · Sand“. Diese Texte stehen als volle Werte in WERTE_US (vor der Wortliste).

/** [britisch, amerikanisch] — Reihenfolge zählt (Wendungen vor Einzelwörtern). */
const WOERTER = [
  ['multi-storey car park', 'parking garage'],
  ['car parks', 'parking lots'],
  ['car park', 'parking lot'],
  ['cycle paths', 'bike paths'],
  ['pavements', 'sidewalks'],
  ['pavement', 'sidewalk'],
  ['snowplough', 'snowplow'],
  ['colours', 'colors'],
  ['colour', 'color'],
  ['centre', 'center'],
  ['cancelled', 'canceled'],
  ['cancelling', 'canceling'],
  ['kilometres', 'kilometers'],
  ['litres', 'liters'],
  ['litre', 'liter'],
  ['metres', 'meters'],
  ['metre', 'meter'],
  ['grey', 'gray'],
  ['optimisation', 'optimization'],
  ['optimise', 'optimize'],
  ['organisations', 'organizations'],
  ['organisation', 'organization'],
  ['analysed', 'analyzed'],
  ['recognises', 'recognizes'],
  ['recognised', 'recognized'],
  ['recognise', 'recognize'],
  ['behaviour', 'behavior'],
  ['programme', 'program'],
  ['licence', 'license'],
  ['postcode', 'ZIP code'],
  ['gritting', 'salting'],
  ['gritted', 'salted'],
  ['grits', 'salts'],
  // „grit“ als Tätigkeit (nicht als Streumittel-Name)
  ['clear snow and grit', 'clear snow and salt'],
  ['Clear · Grit · Prove it', 'Clear · Salt · Prove it'],
  ['clear snow, grit.', 'clear snow, salt.'],
  ['Grit / de-icer', 'Salt / de-icer'],
  ['sleet', 'rain and snow mix'], // „sleet“ sind in den USA Eiskörner, nicht Schneeregen
  ['24 November', 'November 24'], // Datum im Fließtext (Hinweis zum AVV)
];

const gross = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const muster = (s) => new RegExp(`(?<![\\p{L}\\p{N}-])${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
const REGELN = WOERTER.flatMap(([gb, us]) => {
  const r = [[muster(gb), us]];
  if (gross(gb) !== gb) r.push([muster(gross(gb)), gross(us)]);
  return r;
});

/** Britischer Text → amerikanischer Text (nur Wortliste). */
function nachUS(text) {
  let s = text;
  for (const [re, us] of REGELN) s = s.replace(re, us);
  return s;
}

/** Streumittel und Streu-Maßnahme in den USA (K5): volle Werte, Schlüssel wie im Wörterbuch (Platzhalter wie britisch). */
const WERTE_US = {
  // Splitt = Sand; Streumittel allgemein = material
  'typen.streumittel.Splitt': 'Sand',
  'einfuehrung.einsatz.splitt': 'Sand',
  'einsatz.formular.streumittel': 'Material',
  'einsatz.formular.mengeA11y': 'Material amount in {{einheit}}',
  'einstellungen.streu.titel': 'Materials',
  'einstellungen.streu.text': 'Which materials are offered when logging',
  'pdf.bericht.spalteStreumittel': 'Material',
  'einsatz.streumittel.keineRechte': 'Only owners and managers can change the materials.',
  'einsatz.streumittel.alleAus': 'At least one material must stay on.',
  'einsatz.streumittel.unbekannt': 'This material isn’t known online yet. Please update the app.',
  'einsatz.streumittel.fehlt': 'Hiding materials comes with the next update – until then, all of them can be selected.',
  'einsatz.anordnen.notizPlatzhalter': 'e.g. entrances first, salt instead of sand',
  'objekte.form.notizenPlatzhalter': 'Special notes, keys, salt storage …',
  'heuteNacht.streu.vorgaben': 'Follow local rules on salt, sand and de-icers.',
  'heuteNacht.streu.vorschlag': 'Suggestion: keep abrasives such as sand or crushed stone ready. {{vorgaben}}',
  'heuteNacht.streu.hinterlegt': 'On file for you: {{mittel}} – use it to treat again where needed. {{vorgaben}}',
  'heuteNacht.streu.nurSalzSole': 'You only have salt and brine on file – for this cold, keep abrasives such as sand or crushed stone ready. {{vorgaben}}',
  'heuteNacht.streu.nurEins': 'You only have {{mittel}} on file – for this cold, keep abrasives such as sand or crushed stone ready. {{vorgaben}}',
  // Maßnahme „Gestreut“ neutral: Treated (passt zu Salz, Sand, Sole …)
  'typen.massnahme.gritted': 'Treated',
  'typen.massnahme.clearedGritted': 'Cleared + treated',
  'rueckblick.massnahme.gritted': 'Treated',
  'rueckblick.massnahme.clearedGritted': 'Cleared + treated',
  'rueckblick.bild.gestreut': 'Treated',
  'rueckblick.bild.gestreutMeist': 'Treated · mostly {{mittel}}',
  'rueckblick.satz.menge': '{{menge}} spread',
  'rueckblick.satz.mengeMittel': '{{menge}} spread, mostly {{mittel}}',
  'objekte.kontrolle.gestreut': 'treated',
  'objekte.kontrolle.geraeumtGestreut': 'cleared and treated',
  'objekte.kontrolle.nGestreut': '{{anzahl}} treated',
  'einfuehrung.einsatz.geraeumtGestreut': 'Cleared + treated',
  'einfuehrung.nachweis.gestreut': 'Treated',
};

/** Datums-Vorlagen: in den USA Monat vor Tag (britisch steht der Tag vorn). Volle Werte, Schlüssel wie im Wörterbuch. */
const DATUM_US = {
  'datum.zeitraum.saison': 'Season {{jahr}}/{{folgejahr}} (from October 1, {{jahr}})',
  'heuteNacht.morgen.datum': '{{wt}}, {{monat}} {{t}}',
  'meldungen.zeit.kurzAelter': '{{wt}} {{monat}}/{{tag}}, {{uhr}}',
  'meldungen.zeit.langAelter': '{{wt}} {{monat}}/{{tag}}/{{jahr}}, {{uhr}}',
  'rueckblick.bild.unterzeileStand': '{{jahr}} · as of {{monat}} {{tag}}',
  'rueckblick.satz.kopfStand_one': '{{titel}} {{jahr}} with WinterDex (as of {{monat}} {{tag}}): {{zahl}} job logged',
  'rueckblick.satz.kopfStand_other': '{{titel}} {{jahr}} with WinterDex (as of {{monat}} {{tag}}): {{zahl}} jobs logged',
};

/** Erwartete Überlagerung aus dem britischen Wörterbuch: alle Schlüssel, deren Text sich ändert. */
function ueberlagerung(en) {
  const o = {};
  for (const k of Object.keys(en).sort()) {
    const us = DATUM_US[k] ?? WERTE_US[k] ?? nachUS(en[k]);
    if (us !== en[k]) o[k] = us;
  }
  return o;
}

/** Britisches Englisch aus dem Wörterbuch laden (Quelltext transpilieren, ohne tsc-Lauf). */
function englischLaden(root) {
  const fs = require('fs');
  const path = require('path');
  const ts = require(require.resolve('typescript', { paths: [root] }));
  const dir = path.join(root, 'src', 'i18n', 'en');
  const en = {};
  for (const f of fs.readdirSync(dir)) {
    if (!/\.ts$/.test(f) || f === 'index.ts') continue;
    const js = ts.transpileModule(fs.readFileSync(path.join(dir, f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
    const m = { exports: {} };
    new Function('module', 'exports', 'require', js)(m, m.exports, () => ({}));
    Object.assign(en, m.exports.default ?? {});
  }
  return en;
}

module.exports = { WOERTER, DATUM_US, WERTE_US, nachUS, ueberlagerung, englischLaden };
