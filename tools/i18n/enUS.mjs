// Amerikanisches Englisch im Dashboard (17.12.2026), wie die WinterDex-App: „en“ ist britisch (colour, centre, cancelled,
// litres, pavements, Tag vor Monat). Für die USA — im Nachweis das Land des Betriebs, sonst ein Browser „en-US“ — liegt eine
// kleine Überlagerung darüber: NUR die Texte, die sich durch die Wortliste ändern, plus Monat vor Tag in den
// Datums-Vorlagen. Die Überlagerung kommt mit dem englischen Wörterbuch-Skript (vite.config.ts → __dexwareEnUS), gelesen in
// src/i18n/index.ts.
//
// Wortliste = die der App: enUS.cjs ist eine Kopie von mobile/scripts/lib/enUS.js (Fingerabdruck und Abgleich in
// tests/i18n-en-varianten.test.mjs); dazu wenige Wörter, die nur im Dashboard vorkommen (WOERTER_DASHBOARD).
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

/** Überlagerung aus dem britischen Wörterbuch: alle Schlüssel, deren Text sich ändert (sortiert) */
export function ueberlagerung(en) {
  const o = {};
  for (const k of Object.keys(en).sort()) {
    let us = nachUS(en[k]);
    const d = DATUM_US[k];
    if (d) {
      if (us.split(d[0]).length !== 2) throw new Error(`en-US: Datums-Vorlage ${k} passt nicht mehr: ${en[k]}`);
      us = us.replace(d[0], d[1]);
    }
    if (us !== en[k]) o[k] = us;
  }
  for (const k of Object.keys(DATUM_US)) if (!(k in en)) throw new Error(`en-US: Datums-Vorlage ${k} fehlt im Wörterbuch`);
  return o;
}
