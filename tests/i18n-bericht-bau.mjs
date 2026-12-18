// Hilfsprogramm zu tests/i18n-bericht.test.mjs (kein eigener Test): baut alle Kunden-Nachweise eines Betriebs in einem
// Node-Prozess, der sich wie ein Browser-Seitenaufruf in Sprache UI verhält (Wörterbuch vor dem App-Code, alle
// Wörterbücher nachgeladen wie per spracheLaden) — gibt die Ergebnisse als JSON aus.
//   node tests/i18n-bericht-bau.mjs <ui-sprache> <land> [berichtssprache|-] [zeitzone|-] [lat,lng]
// Ort: Objekt und Fahrt in Graz (DE/AT/CH, wie bisher); in anderen Ländern in deren Hauptstadt bzw. am Ort lat,lng
// (Rechtstext nach Land/Region des Orts, tests/i18n-ausland.test.mjs).
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [UI, LAND, WAHL] = process.argv.slice(2);
process.env.TZ = 'UTC';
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

// feste Uhr: „Erstellt am …“ in beiden Läufen gleich
const FEST = Date.parse('2026-12-16T08:00:00Z');
const EchtDate = Date;
globalThis.Date = class extends EchtDate {
  constructor(...a) {
    super(...(a.length ? a : [FEST]));
  }
  static now() {
    return FEST;
  }
};

// Wörterbücher wie die Dateien aus vite.config.ts (übrige Sprachen = Englisch + eigene Texte)
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const lies = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const sprachen = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name);
const EN = lies('en');
globalThis.__dexwareWb = Object.fromEntries(sprachen.map((s) => [s, s === 'en' ? EN : { ...EN, ...lies(s) }]));
if (UI !== 'de') {
  globalThis.__dexwareSprache = UI;
  globalThis.__dexwareWoerter = globalThis.__dexwareWb[UI];
}

const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const K = await web('src/i18n/index.ts');
const REP = await web('src/winterdex/report.ts');
const RR = await web('src/winterdex/routeReport.ts');
const P = await web('src/winterdex/winterdienstPlan.ts');
const A = await web('src/winterdex/schadenfallAkte.ts');
const D = await web('src/winterdex/einsatz/demoFahrt.ts');
const S = await web('src/winterdex/strassen.ts');
const B = await web('src/dev/akteBeispiel.ts');
const KL = await web('src/winterdex/kundenLink.ts');
const XL = await web('src/winterdex/exportLists.ts');
const { withWatermark } = await web('src/winterdex/pro.ts');
const { imBericht, berichtsSpracheVon } = await web('src/i18n/bericht.ts');

const RB = await web('src/winterdex/rechtBetrieb.ts');
const TZ = 'Europe/Vienna';
// ZONE (5. Argument): org.zeitzone wie vom Server (select *); „-“ = keine
const ZONE = process.argv[5];
const org = { id: 'o', name: 'Bauhof Musterstadt', land: LAND, address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z', ...(WAHL && WAHL !== '-' ? { berichtssprache: WAHL } : {}), ...(ZONE && ZONE !== '-' ? { zeitzone: ZONE } : {}) };
// Ort des Objekts/der Fahrt (Graz; andere Länder: Hauptstadt bzw. 6. Argument)
const ORTE = { US: [41.88, -87.63], CA: [43.65, -79.38], SE: [59.33, 18.07], PL: [52.23, 21.01], FI: [60.17, 24.94], IT: [41.9, 12.5], GB: [51.5, -0.12] };
const ORT = process.argv[6] ? process.argv[6].split(',').map(Number) : (ORTE[LAND] ?? [47.07, 15.44]);
const prop = { id: 'p1', org_id: 'o', name: 'Rathaus', address: 'Hauptplatz 1', lat: ORT[0], lng: ORT[1], customer_name: 'Hausverwaltung', customer_contact: null, areas: null, duty_times: {}, notes: null, active: true, created_at: '2026-11-01T00:00:00Z' };
const op = (id, extra = {}) => ({
  id, org_id: 'o', property_id: 'p1', started_at: '2026-11-26T04:50:00Z', ended_at: '2026-11-26T05:20:00Z', lat: 47.07, lng: 15.44, gps_accuracy_m: 80, gps_at: '2026-11-26T04:50:00Z', gps_dist_m: 140,
  action: 'cleared_gritted', grit_material: 'Splitt', grit_amount: '10 kg', weather: { temp_c: -2.2 }, notes: 'Notiz', performed_by: null, performer_name: 'Fahrer 1', ausfuehrung: 'hand', zustand: 'glaette',
  canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-11-26T05:21:00Z', received_at: '2026-11-26T05:21:00Z', entry_hash: 'a'.repeat(64), photo_urls: [], nachgetragen: false, ...extra,
});
const ops = [op('e1'), op('e2', { started_at: '2026-11-26T06:30:00Z', canceled: true, cancel_reason: 'doppelt', canceled_at: '2026-11-26T07:00:00Z', lat: null, lng: null }), op('e3', { nachgetragen: true, gps_at: '2026-11-26T04:50:00Z' })];
// wie WinterdexArea: Betrieb anmelden, Rechtstexte (außerhalb DE/AT/CH) geladen, bevor jemand einen Nachweis erstellt
RB.rechtBetrieb(org);
await RB.rechtLaden();
const lagen = [{ zeit: '2026-11-27T05:00:00Z', zeile: 'Kein Einsatz nötig', wer: 'Leitung' }];
const route = { id: 'r1', org_id: 'o', name: 'Runde Nord', notes: null, length_m: 1000, source: 'drawn', property_ids: [], active: true, created_at: '2026-11-01T00:00:00Z', path: [] };
// Demo-Fahrt (Graz) an den Ort verschieben
const verschoben = (r) => {
  if (!r || (ORT[0] === 47.07 && ORT[1] === 15.44)) return r;
  const [a, b] = Array.isArray(r.track) && r.track[0]?.[0] ? r.track[0][0] : [47.07, 15.44];
  return { ...r, track: (r.track ?? []).map((seg) => seg.map((p) => [p[0] - a + ORT[0], p[1] - b + ORT[1], ...p.slice(2)])) };
};
const run = verschoben(D.demoRun('demo-bauhof'));
// Akte-Beispiel: Objekt ebenfalls an den Ort (Rechtstext nach Land des Objekts)
const akteAm = (z) => {
  const e = B.akteBeispiel(z);
  return ORT[0] === 47.07 && ORT[1] === 15.44 ? e : { ...e, objekt: { ...e.objekt, lat: ORT[0], lng: ORT[1] } };
};
const runs = [{ ...run, entry_hash: 'c'.repeat(64), zustand: 'eisregen' }, { ...run, id: 'x2', canceled: true, cancel_reason: 'Test' }];

const vorher = { proof: REP.PROOF_NOTE, nicht: P.NICHT };
const aus = {
  sprache: berichtsSpracheVon(org),
  nachweis: REP.buildReportHtml(org, prop, ops, 'November 2026', undefined, lagen),
  fahrt: RR.buildRunHtml(org, run, TZ, { strassen: S.strassenStandAus(D.demoStrassen('demo-bauhof')) }),
  fahrtFrei: RR.buildRunHtml(org, verschoben(D.demoRun('demo-frei')), TZ, {}),
  // ohne vorgegebene Zone: der Bericht nimmt die des Betriebs
  fahrtZone: RR.buildRunHtml(org, run, undefined, { strassen: S.strassenStandAus(D.demoStrassen('demo-bauhof')) }),
  fahrtenbuchZone: RR.buildRouteLogHtml(org, route, runs, 'November 2026'),
  fahrtenbuch: RR.buildRouteLogHtml(org, route, runs, 'November 2026', { timeZone: TZ }),
  plan: P.buildPlanHtml({ ...B.planBeispiel(), org }),
  // Beispiel-Daten (graue Zeilen = Text) wie in akteDaten.ts innerhalb der Berichtssprache zusammenstellen
  akte: imBericht(org, () => A.buildAkteHtml({ ...akteAm('voll'), org })),
  akteLeer: imBericht(org, () => A.buildAkteHtml({ ...akteAm('leer'), org })),
  wasserzeichen: withWatermark('<html><body>x</body></html>', false, org),
  kundenMail: imBericht(org, () => KL.kundenLinkMailto('Rathaus', 'Bauhof Musterstadt', 'tok123', 'kunde@example.org')),
  // Excel-Listen (Arbeitslisten des Büros, Sprache der Oberfläche) und CSV
  excelEinsaetze: XL.operationSheets({ org, properties: [prop], ops, period: { from: '2026-11-01', to: '2026-11-30' }, propertyId: null, wetter: null }),
  csvEinsaetze: XL.operationCsv({ org, properties: [prop], ops, period: { from: '2026-11-01', to: '2026-11-30' }, propertyId: null, wetter: null }),
  excelFahrten: XL.runSheets({ org, runs, period: { from: '2026-11-01', to: '2026-11-30' }, filterLabel: 'Alle Fahrten', wetter: null }),
  excelObjekte: XL.propertySheets(org, [prop]),
  // Gegenprobe: was NICHT an Kunden geht, bleibt in der Sprache der Oberfläche
  oberflaeche: K.$t('wd.report.fotoAnhang'),
};
// Text-Konstanten der Module nach dem Bericht wieder in der Sprache der Oberfläche
aus.zurueck = String(REP.PROOF_NOTE === vorher.proof && P.NICHT === vorher.nicht && K.sprache() === (UI === 'de' ? 'de' : UI));
process.stdout.write(JSON.stringify(aus));
