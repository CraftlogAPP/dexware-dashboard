// WinterDex: geänderte Adresse und der Standort des Objekts (24.12.2026, src/winterdex/standortWechsel.ts + api.ts).
// Fund: Im Dashboard blieb nach einer neuen Adresse der alte Standort ohne Hinweis stehen — Wetter, Glätte-Frühwarnung und der
// Abstand im Nachweis galten weiter für den alten Ort.
//   [1] adressWechsel: gleich / klein / anders (DE/AT/CH und andere Länder), im Zweifel „anders“ (dort sieht man das Häkchen)
//   [2] standortBeimSpeichern: setzen, leeren, behalten, Rückfrage mit Abstand, Meldung nur wenn nötig
//   [3] saveProperty: Standort setzen, leeren (null) und nicht anfassen (Spalten fehlen in der Anfrage)
//   [4] Oberfläche: Formular, Objektseite und Import benutzen die Regeln; Texte in 14 Sprachen
//
//   Aufruf:  node tests/winterdex-standort-wechsel.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) {
        try {
          return next(`${spec}.ts`, ctx);
        } catch {
          return next(`${spec}/index.ts`, ctx);
        }
      }
      throw e;
    }
  },
});
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout, clearTimeout };
const lade = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const W = await lade('src/winterdex/standortWechsel.ts');
const A = await lade('src/winterdex/api.ts');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};

// ------------------------------------------------------------------------------------------------------------------ [1]
console.log('[1] Wie sehr hat sich die Adresse geändert?');
const FAELLE = [
  // [Land, alt, neu, erwartet]
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1, 8200 Gleisdorf', 'gleich'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', '  hauptplatz 1 ,8200  Gleisdorf ', 'gleich'],
  ['AT', 'Hauptstr. 5, 8200 Gleisdorf', 'Hauptstraße 5, 8200 Gleisdorf', 'gleich'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Fam. Muster, Hauptplatz 1, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1, Stiege 2, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1, Stiege 1, 8200 Gleisdorf', 'Hauptplatz 1, Stiege 2, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1/3, 8200 Gleisdorf', 'Hauptplatz 1/5, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1, A-8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1', 'Hauptplatz 1, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1 Gleisdorf', 'Hauptplatz 1, 8200 Gleisdorf', 'klein'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1', 'klein'],
  ['AT', 'Schulweg 3', 'Schulweg 3, Hintereingang', 'klein'],
  ['AT', 'Rathausplatz, 8200 Gleisdorf', 'Gemeinde, Rathausplatz, 8200 Gleisdorf', 'klein'],
  // der Fund: anderer Ort
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1, 8010 Graz', 'anders'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 7, 8200 Gleisdorf', 'anders'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Hauptplatz 1a, 8200 Gleisdorf', 'anders'],
  ['AT', 'Hauptplatz 1, 8200 Gleisdorf', 'Bahnhofstraße 1, 8200 Gleisdorf', 'anders'],
  // eine PLZ, zwei Dörfer
  ['AT', 'Dorfstraße 5, 8200 Gleisdorf', 'Dorfstraße 5, 8200 Albersdorf', 'anders'],
  // gleicher Zusatz, andere Straße: darf nie still durchgehen
  ['AT', 'Hauptstraße 5, Stiege 2, 8200 Gleisdorf', 'Bahnhofstraße 9, Stiege 2, 8200 Gleisdorf', 'anders'],
  ['AT', 'Fam. Muster, Rathausplatz, 8200 Gleisdorf', 'Fam. Muster, Kirchplatz, 8200 Gleisdorf', 'anders'],
  ['AT', 'Schulweg 3 Graz', 'Schulweg 3, 4020 Linz', 'anders'],
  ['AT', 'Schulweg 3 Graz', 'Schulweg 3 Linz', 'anders'],
  ['AT', 'Schulweg 3', 'Schulweg 4', 'anders'],
  ['AT', '8200 Gleisdorf', 'Hauptplatz 1, 8200 Gleisdorf', 'anders'],
  ['AT', 'Hauptplatz, 8200 Gleisdorf', 'Hauptplatz 1, 8200 Gleisdorf', 'anders'],
  [null, 'Hauptstraße 12, 80331 München', 'Hauptstraße 12, 10115 Berlin', 'anders'],
  ['DE', 'Hauptstraße 12, 80331 München', 'Hauptstraße 12, D-80331 München', 'klein'],
  // andere Länder
  ['FR', '12, rue de Rivoli, 75001 Paris', '12 rue de Rivoli, 75001 Paris', 'gleich'],
  ['FR', '12, rue de Rivoli, 75001 Paris', 'SARL Martin, 12 r. de Rivoli, 75001 Paris', 'klein'],
  ['FR', '12, rue de Rivoli, 75001 Paris', '12, rue de Rivoli, 38000 Grenoble', 'anders'],
  ['PL', 'ul. Długa 5, 80-831 Gdańsk', 'Długa 5, 80-831 Gdańsk', 'klein'],
  ['PL', 'ul. Długa 5, 80-831 Gdańsk', 'ul. Długa 5, 00-238 Warszawa', 'anders'],
  ['NL', 'Kerkstraat 1, 1012 AB Amsterdam', 'Kerkstraat 1, 1012 AB Amsterdam, achteringang', 'klein'],
  ['GB', '10 High Street, London SW1A 2AA', 'Flat 3, 10 High Street, London SW1A 2AA', 'klein'],
  ['GB', '10 High Street, London SW1A 2AA', '10 High Street, London N1 9GU', 'anders'],
  // Land ohne Suche
  ['JP', 'Chuo 1', 'Chuo 1, Tokyo', 'anders'],
];
for (const [land, alt, neu, soll] of FAELLE) {
  const ist = W.adressWechsel(alt, neu, land);
  check(`${land ?? 'ohne Land'}: „${alt}“ → „${neu.trim()}“ = ${soll}`, ist === soll, ist);
  const zurueck = W.adressWechsel(neu, alt, land);
  if (zurueck !== soll) check(`   … und umgekehrt`, false, zurueck);
}
const mit = (address, lat = 47.1053, lng = 15.7101) => ({ address, lat, lng });
check('Häkchen nur bei anderer Adresse und vorhandenem Standort',
  W.neuBestimmenZeigen(mit('Hauptplatz 1, 8200 Gleisdorf'), 'Hauptplatz 1, 8010 Graz', 'AT') &&
  !W.neuBestimmenZeigen(mit('Hauptplatz 1, 8200 Gleisdorf'), 'Hauptplatz 1, 8200 Gleisdorf', 'AT') &&
  !W.neuBestimmenZeigen(mit('Hauptplatz 1, 8200 Gleisdorf'), '', 'AT') &&
  !W.neuBestimmenZeigen(mit('Hauptplatz 1, 8200 Gleisdorf', null, null), 'Hauptplatz 1, 8010 Graz', 'AT') &&
  !W.neuBestimmenZeigen(null, 'Hauptplatz 1, 8010 Graz', 'AT'));

// ------------------------------------------------------------------------------------------------------------------ [2]
console.log('[2] Standort beim Speichern');
const GRAZ = { lat: 47.0707, lng: 15.4395 };
const NAH = { lat: 47.1058, lng: 15.7101 }; // rund 56 m
const FERN = { lat: 47.1253, lng: 15.7101 }; // rund 2,2 km
async function lauf(alt, adresse, { punkt = null, why = 'notFound', haken = true, antwort = null } = {}) {
  const log = { suchen: 0, fragen: [] };
  const r = await W.standortBeimSpeichern({
    alt,
    adresse,
    land: 'AT',
    neuBestimmen: haken,
    suche: async () => (log.suchen++, punkt ? { point: punkt } : { point: null, why }),
    frage: async (m) => (log.fragen.push(Math.round(m)), antwort),
  });
  return { ...r, ...log };
}
const G = 'Hauptplatz 1, 8200 Gleisdorf';
let r = await lauf(mit(G), 'Hauptplatz 1, 8010 Graz', { punkt: GRAZ });
check('andere Adresse, gefunden: neuer Standort, keine Rückfrage', r.location === GRAZ && r.fehlt === null && r.fragen.length === 0, r);
r = await lauf(mit(G), 'Hauptplatz 1, 8010 Graz');
check('andere Adresse, nicht gefunden: Standort leeren und sagen', r.location === null && r.fehlt === 'notFound', r);
r = await lauf(mit(G), 'Hauptplatz 1 Graz', { why: 'noPlace' });
check('andere Adresse ohne PLZ: Standort leeren, Grund PLZ', r.location === null && r.fehlt === 'noPlace', r);
r = await lauf(mit(G), 'Hauptplatz 1, 8010 Graz', { haken: false, punkt: GRAZ });
check('andere Adresse, Häkchen weg: Standort bleibt, keine Suche', r.location === undefined && r.fehlt === null && r.suchen === 0, r);
r = await lauf(mit(G), G, { punkt: GRAZ });
check('Adresse gleich: nichts anfassen, keine Suche (Kundenadresse geht nicht unnötig hinaus)', r.location === undefined && r.suchen === 0, r);
r = await lauf(mit(G), `Fam. Muster, ${G}`, { punkt: NAH });
check('Zusatz, Haus 56 m daneben: von Hand gesetzter Standort bleibt, keine Rückfrage', r.location === undefined && r.fragen.length === 0, r);
r = await lauf(mit(G), `Fam. Muster, ${G}`, { punkt: FERN, antwort: true });
check('Zusatz, Haus 2,2 km weg: Rückfrage mit Abstand, „aus der Adresse“', r.location === FERN && r.fragen.length === 1 && r.fragen[0] > 2100 && r.fragen[0] < 2300, r);
r = await lauf(mit(G), `Fam. Muster, ${G}`, { punkt: FERN, antwort: false });
check('Zusatz, Haus 2,2 km weg: „behalten“', r.location === undefined && r.fragen.length === 1 && r.fehlt === null, r);
r = await lauf(mit(G), `Fam. Muster, ${G}`);
check('Zusatz, nicht gefunden: Standort bleibt', r.location === undefined && r.fehlt === null, r);
r = await lauf(null, G, { punkt: GRAZ });
check('neues Objekt, gefunden', r.location === GRAZ && r.fehlt === null, r);
r = await lauf(null, 'Hauptplatz 1', { why: 'noPlace' });
check('neues Objekt ohne PLZ: sagen, was fehlt', r.location === undefined && r.fehlt === 'noPlace', r);
r = await lauf(mit(G, null, null), G);
check('Objekt ohne Standort, nur Notiz geändert: nicht jedes Mal melden', r.location === undefined && r.fehlt === null && r.suchen === 1, r);
r = await lauf(mit(G, null, null), 'Hauptplatz 7, 8200 Gleisdorf');
check('Objekt ohne Standort, neue Adresse nicht gefunden: melden', r.fehlt === 'notFound', r);

// ------------------------------------------------------------------------------------------------------------------ [3]
console.log('[3] Was in der Datenbank ankommt');
const eingabe = { name: 'A', address: G, customer_name: null, customer_contact: null, areas: null, duty_times: {}, notes: null, active: true };
// Vorher eine andere Adresse: Ein neuer Standort gehört zur neuen Adresse
const objekt = { id: 'p1', org_id: 'o1', ...eingabe, address: 'Schulweg 3, 4020 Linz', lat: 47.1053, lng: 15.7101, created_at: '2026-12-01T00:00:00Z' };
async function gespeichert(...rest) {
  let zeile = null;
  // Anlegen = Upsert, Ändern = Update nur mit den geänderten Feldern (25.12.2026, tests/winterdex-nur-geaendertes.test.mjs)
  const update = (z) => {
    const q = { eq: () => q, is: () => q, select: async () => ((zeile = { ...zeile, ...z }), { data: [{ id: 'p1' }], error: null }) };
    return q;
  };
  await A.saveProperty({ from: () => ({ upsert: async (z) => ((zeile = z), { error: null }), update }) }, 'o1', eingabe, ...rest);
  return zeile;
}
let z = await gespeichert(objekt);
check('Standort nicht geändert: lat/lng fehlen in der Anfrage (alter Stand überschreibt nichts)', !('lat' in z) && !('lng' in z) && z.address === G, z);
z = await gespeichert(objekt, GRAZ);
check('neuer Standort wird gesetzt', z.lat === GRAZ.lat && z.lng === GRAZ.lng, z);
z = await gespeichert(objekt, null);
check('null leert den Standort', z.lat === null && z.lng === null, z);
z = await gespeichert(undefined, undefined, { id: 'neu1', created_at: '2026-12-24T00:00:00Z' });
check('neues Objekt ohne Standort: ausdrücklich leer', z.lat === null && z.lng === null && z.id === 'neu1', z);
check('Import (propertyRow) unverändert', A.propertyRow('o1', eingabe, undefined, null).lat === null && A.propertyRow('o1', eingabe, undefined, GRAZ).lat === GRAZ.lat && A.propertyRow('o1', eingabe, objekt).lat === 47.1053);

// ------------------------------------------------------------------------------------------------------------------ [4]
console.log('[4] Oberfläche und Texte');
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const dlg = lies('src/winterdex/dialogs.tsx');
const seite = lies('src/winterdex/pages/PropertyDetail.tsx');
const imp = lies('src/winterdex/pages/PropertyImport.tsx');
check('Formular: Häkchen vorgewählt, nur bei anderer Adresse', /standort_neu: true/.test(dlg) && /neuBestimmenZeigen\(alt, s\(cur\.address\), land\)/.test(dlg));
check('Formular: Schließen der Rückfrage behält den Standort (wie die App)', /onClose=\{\(\) => frage\.antwort\(false\)\}/.test(dlg));
check('Objektseite: Knopf aus der Adresse bzw. Adresse ergänzen', /locateAddress\(jetzt\.address, land\)/.test(seite) && /plzUndOrtErgaenzen/.test(seite));
check('außerhalb DE/AT/CH kein Glätte-Versprechen', /dachLand \? \$t\('wd\.dialogs\.ohneStandortFehlen'\)/.test(dlg) && /dachLand \? \$t\('wd\.pages\.PropertyDetail\.nochKeinStandortFehlen'\)/.test(seite) && /\{dachLand && ` \$\{\$t\('wd\.pages\.PropertyImport\.bisDahinFehlenDort'\)/.test(imp));
const de = lies('src/i18n/de/wd.ts') + lies('src/i18n/de/wd-pages.ts');
const neu = [...new Set([...`${dlg}${seite}${imp}`.matchAll(/\$t\('(wd\.(?:dialogs|pages\.PropertyDetail|pages\.PropertyImport)\.[A-Za-z0-9]+)'/g)].map((m) => m[1]))];
const sprachen = readdirSync(path.join(here, '..', 'src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de').map((d) => d.name);
check('13 Fremdsprachen', sprachen.length === 13, sprachen);
for (const sp of sprachen) {
  const w = { ...JSON.parse(lies(`src/i18n/${sp}/wd.json`)), ...JSON.parse(lies(`src/i18n/${sp}/wd-pages.json`)) };
  const fehlen = neu.filter((k) => de.includes(`'${k}'`) && !w[k]);
  check(`${sp}: alle Texte da, Platzhalter {{abstand}}`, fehlen.length === 0 && w['wd.dialogs.derStandortLiegtWeit'].includes('{{abstand}}'), fehlen);
}

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
