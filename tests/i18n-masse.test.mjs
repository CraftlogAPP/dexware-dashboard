// Maße der USA im WinterDex-Dashboard (Update 2, U7 — wie die App mobile/src/i18n/format.ts und die Kunden-Seite):
// src/lib/masse.ts rechnet den Wert um, die en-US-Überlagerung (tools/i18n/enUS.mjs MASSE_US) trägt die Einheit im Text.
//   [1] Deutsch: Werte und Formate unverändert — auch mit Browser „en-US“ und im Nachweis eines US-Betriebs
//   [2] andere Sprachen und britisches Englisch (auch Nachweis GB/CA/AT): metrisch wie bisher
//   [3] amerikanisches Englisch (Browser „en-US“, Nachweis eines US-Betriebs): °F, in, mph, ft, mi
//   [4] Überlagerung MASSE_US: jedes Stück genau einmal, keine metrische Einheit übrig, Zahlen richtig umgerechnet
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
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const EN = json('en');
const V = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);
const US = V.ueberlagerung(EN);

const K = await web('src/i18n/index.ts');
const WB = { en: EN, fr: { ...EN, ...json('fr') }, pl: { ...EN, ...json('pl') } };
globalThis.__dexwareWb = WB;
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : WB[s]);
const M = await web('src/lib/masse.ts');
const F = await web('src/lib/format.ts');
const LB = await web('src/winterdex/labels.ts');
const FZ = await web('src/winterdex/fahrtZeit.ts');
const RT = await web('src/winterdex/routes.ts');
const ST = await web('src/winterdex/strassen.ts');
const GEO = await web('src/winterdex/aussendienst/tour/geo.ts');
const STT = await web('src/winterdex/aussendienst/tour/strassenTour.ts');
await web('src/winterdex/aussendienst/tourTexte.ts');
const MR = await web('src/winterdex/monatsRueckblick.ts');
await web('src/winterdex/rueckblickDaten.ts');
const REP = await web('src/winterdex/report.ts');
const PLAN = await web('src/winterdex/winterdienstPlan.ts');
const BSP = await web('src/dev/akteBeispiel.ts');
/** Längen der Strecken im Winterdienst-Plan (Beispiel: 4200 m und 850 m) für einen Betrieb im Land `land` */
const planLaengen = (land) => [...PLAN.buildPlanHtml({ ...BSP.planBeispiel(), org: { ...BSP.planBeispiel().org, land, berichtssprache: land === 'AT' ? 'de' : 'en' } }).matchAll(/<td>([\d.,]+ (?:km|mi|ft|m))<\/td>/g)].map((m) => m[1]);

const WETTER = { temp_c: -2.5, snowfall_cm: 1.5, wind_kmh: 25 };
const REGEN = { temp_c: 1, precip_mm: 1 };
const op = (extra = {}) => ({
  id: 'e1', org_id: 'o', property_id: 'p1', started_at: '2026-12-15T11:12:00Z', ended_at: '2026-12-15T11:38:00Z', lat: 41.88, lng: -87.63, gps_accuracy_m: 62, gps_at: '2026-12-15T11:12:00Z',
  distance_m: 150, action: 'cleared', grit_material: null, grit_amount: null, weather: WETTER, notes: null, performed_by: null, performer_name: 'Driver 1',
  canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-12-15T11:40:00Z', entry_hash: 'a'.repeat(64), photo_urls: [], ...extra,
});
/** alle Formate auf einmal (eingestellte Sprache/Region) */
const alles = () => ({
  wetter: LB.weatherLabel(WETTER),
  regen: LB.weatherLabel(REGEN),
  km: FZ.fmtKm(3218.688),
  strecke: [RT.fmtDistance(50), RT.fmtDistance(850), RT.fmtDistance(2414), RT.fmtDistance(20000)],
  strasse: [ST.fmtStrecke(123), ST.fmtStrecke(1234)],
  tour: [GEO.fmtDistance(850), STT.STRASSEN_TOUR_TEXTE.meter(320), STT.STRASSEN_TOUR_TEXTE.meter(1500)],
  rueckblick: MR.kmText(86.4),
  gps: F.gpsLabel(48.1, 16.2, 12.4),
  bericht: REP.einsatzTabelle([op()], true, 'America/Chicago'),
  werte: [M.laengeWert(12), M.tempWert(-2.5), M.schneeWert(1.5), M.windWert(25), M.streckeWert(3), M.laengeWert(null), M.tempWert(undefined)],
});

console.log('\n[1] Deutsch: Werte und Formate wie bisher (auch Browser „en-US“ und Nachweis eines US-Betriebs)');
{
  auf('de');
  K.browserRegionFuerTest(null);
  globalThis.__dexwareEnUS = US;
  const a = alles();
  check('…Wert-Funktionen geben den Wert unverändert zurück (auch null/undefined)', JSON.stringify(a.werte) === JSON.stringify([12, -2.5, 1.5, 25, 3, null, undefined]), a.werte);
  check('Wetterzeile wie bisher („-2,5 °C · Schneefall 1,5 cm · Wind 25 km/h“, „1 °C · Niederschlag 1 mm“)',
    a.wetter === `${F.fmtNum(-2.5)} °C · Schneefall 1,5 cm · Wind 25 km/h` && a.regen === '1 °C · Niederschlag 1 mm', [a.wetter, a.regen]);
  check('Strecken wie bisher (3,2 km · 50 m · 850 m · 2,4 km · 20 km · 120 m · 1,2 km)',
    a.km === '3,2 km' && JSON.stringify(a.strecke) === JSON.stringify(['50 m', '850 m', '2,4 km', '20 km']) && JSON.stringify(a.strasse) === JSON.stringify(['120 m', '1,2 km']), [a.km, a.strecke, a.strasse]);
  check('Tour-Kopien und Monatsrückblick wie bisher (850 m · 320 m · 1,5 km · 86,4 km)', JSON.stringify(a.tour) === JSON.stringify(['850 m', '320 m', '1,5 km']) && a.rueckblick === '86,4 km', [a.tour, a.rueckblick]);
  check('GPS-Zeile wie bisher („48.10000, 16.20000 (±12 m)“)', a.gps === '48.10000, 16.20000 (±12 m)', a.gps);
  check('Nachweis: ±62 m, 150 m vom Objekt, Ortung ungenau (±62 m), °C', /±62 m/.test(a.bericht) && /150 m vom Objekt/.test(a.bericht) && /Ortung ungenau \(±62 m\)/.test(a.bericht) && !/ ft\b|°F/.test(a.bericht));
  K.browserRegionFuerTest('US');
  const b = K.mitRegion('US', alles);
  check('Deutsch mit Browser „en-US“ und im Nachweis eines US-Betriebs: alles gleich', JSON.stringify(b) === JSON.stringify(a) && JSON.stringify(alles()) === JSON.stringify(a));
  check('Winterdienst-Plan eines Betriebs in AT: Strecken „4,2 km“, „0,9 km“ wie bisher', JSON.stringify(planLaengen('AT')) === JSON.stringify(['4,2 km', '0,9 km']), planLaengen('AT'));
  check('usMasse() auf Deutsch nie', !M.usMasse() && !K.mitRegion('US', () => M.usMasse()));
  K.browserRegionFuerTest(null);
}

console.log('\n[2] Andere Sprachen und britisches Englisch: metrisch wie bisher');
{
  for (const s of ['fr', 'pl']) {
    auf(s);
    K.browserRegionFuerTest('US');
    const a = K.mitRegion('US', alles);
    check(`${s}: auch im Nachweis eines US-Betriebs metrisch (°C, cm, km/h, km, m)`, /°C/.test(a.wetter) && /cm/.test(a.wetter) && /km\/h/.test(a.wetter) && / km$/.test(a.km) && !/°F|mph| mi\b| ft\b/.test(JSON.stringify(a)) && !M.usMasse(), [a.wetter, a.km]);
  }
  auf('en');
  K.browserRegionFuerTest(null);
  const gb = alles();
  check('Englisch ohne Region (britisch): °C, cm, km/h, km, m', gb.wetter === '-2.5 °C · Snowfall 1.5 cm · Wind 25 km/h' && gb.regen === '1 °C · Precipitation 1 mm' && gb.km === '3.2 km'
    && JSON.stringify(gb.strecke) === JSON.stringify(['50 m', '850 m', '2.4 km', '20 km']) && gb.gps === '48.10000, 16.20000 (±12 m)' && gb.rueckblick === '86.4 km', [gb.wetter, gb.regen, gb.km, gb.strecke, gb.rueckblick]);
  check('Nachweis GB, CA, AT: metrisch (Wetter, Strecken, GPS wie britisch; Datum nach Land)', ['GB', 'CA', 'AT'].every((l) => { const r = K.mitRegion(l, alles); return r.wetter === gb.wetter && r.km === gb.km && JSON.stringify(r.strecke) === JSON.stringify(gb.strecke) && r.gps === gb.gps && !/°F| mi\b| ft\b|mph/.test(JSON.stringify(r)) && !K.mitRegion(l, () => M.usMasse()); }));
  K.browserRegionFuerTest('US');
  check('Browser „en-US“, aber Nachweis eines Betriebs in AT/GB: metrisch (das Land des Betriebs zählt)', ['AT', 'GB'].every((l) => !/°F| mi\b| ft\b/.test(JSON.stringify(K.mitRegion(l, alles)))));
  delete globalThis.__dexwareEnUS;
  check('ohne Überlagerung (Wörterbuch-Skript ohne __dexwareEnUS): auch mit Browser „en-US“ metrisch', !M.usMasse() && /°C/.test(LB.weatherLabel(WETTER)));
  globalThis.__dexwareEnUS = US;
  K.browserRegionFuerTest(null);
}

console.log('\n[3] Amerikanisches Englisch: °F, in, mph, ft, mi (Text und Wert gemeinsam)');
{
  auf('en');
  globalThis.__dexwareEnUS = US;
  K.browserRegionFuerTest('US');
  const a = alles();
  check('usMasse() mit Browser „en-US“', M.usMasse());
  check('Werte umgerechnet (12 m = 39 ft, −2,5 °C = 27,5 °F, 1,5 cm = 0,6 in, 25 km/h = 16 mph, 3 km = 1,86 mi)',
    a.werte[0] === 39 && a.werte[1] === 27.5 && a.werte[2] === 0.6 && a.werte[3] === 16 && Math.abs(a.werte[4] - 1.864) < 0.001 && a.werte[5] === null && a.werte[6] === undefined, a.werte);
  check('Wetterzeile „27.5 °F · Snowfall 0.6 in · Wind 16 mph“', a.wetter === '27.5 °F · Snowfall 0.6 in · Wind 16 mph', a.wetter);
  check('Niederschlag mit zwei Stellen „33.8 °F · Precipitation 0.04 in“ (1 mm wäre mit einer Stelle „0 in“)', a.regen === '33.8 °F · Precipitation 0.04 in', a.regen);
  check('Zeitleiste der Fahrt immer mit einer Stelle („2.0 mi“)', a.km === '2.0 mi', a.km);
  check('Strecken: unter 0,1 mi Fuß auf 10 gerundet, sonst Meilen („160 ft“, „0.5 mi“, „1.5 mi“, „12 mi“; Straße „400 ft“, „0.8 mi“)',
    JSON.stringify(a.strecke) === JSON.stringify(['160 ft', '0.5 mi', '1.5 mi', '12 mi']) && JSON.stringify(a.strasse) === JSON.stringify(['400 ft', '0.8 mi']), [a.strecke, a.strasse]);
  check('Tour-Kopien wie die App („0.5 mi“, „1,050 ft“, „0.9 mi“) und Monatsrückblick „53.7 mi“', JSON.stringify(a.tour) === JSON.stringify(['0.5 mi', '1,050 ft', '0.9 mi']) && a.rueckblick === '53.7 mi', [a.tour, a.rueckblick]);
  check('GPS-Zeile „48.10000, 16.20000 (±39 ft)“', a.gps === '48.10000, 16.20000 (±39 ft)', a.gps);
  check('Nachweis: ±203 ft, 492 ft from the property, Location inaccurate (±203 ft), °F; kein „m“ als Einheit',
    /±203 ft/.test(a.bericht) && /492 ft from the property/.test(a.bericht) && /Location inaccurate \(±203 ft\)/.test(a.bericht) && /27\.5 °F/.test(a.bericht) && !/\d m\b|±\d+ m|°C/.test(a.bericht.replace(/<[^>]+>/g, ' ')), a.bericht.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 900));
  const g = (k, v) => K.t(k, v);
  check('Texte mit umgerechnetem Wert: „GPS good (±39 ft)“, „✓ Position captured (±39 ft)“, „Street 2 is shorter than 66 ft …“',
    g('wd.aussendienst.StreckeFahren.gpsGutM', { acc: M.laengeWert(12) }) === 'GPS good (±39 ft)' && g('wd.pages.EinsatzErfassen.positionErfasstM', { gpsAcc: M.laengeWert(12) }) === '✓ Position captured (±39 ft)'
      && g('wd.tourEditor.tourBau.strasseIstKuerzerAls', { w: 2, STRASSE_MIN_M: M.laengeWert(20) }).startsWith('Street 2 is shorter than 66 ft'),
    [g('wd.aussendienst.StreckeFahren.gpsGutM', { acc: 39 }), g('wd.tourEditor.tourBau.strasseIstKuerzerAls', { w: 2, STRASSE_MIN_M: 66 })]);
  check('Maßstab: „20 ft“, „500 ft“, „1 mi“, „10 mi“ (erste runde Länge ab der Mindestlänge)',
    JSON.stringify([5, 100, 1000, 50000].map((m) => M.usMassstabAb(m).text)) === JSON.stringify(['20 ft', '500 ft', '1 mi', '10 mi']) && Math.abs(M.usMassstabAb(1000).meter - 1609.344) < 1e-9);
  K.browserRegionFuerTest(null);
  check('Winterdienst-Plan eines US-Betriebs: „2.6 mi“, „0.5 mi“; eines Betriebs in GB: „4.2 km“, „0.9 km“', JSON.stringify(planLaengen('US')) === JSON.stringify(['2.6 mi', '0.5 mi']) && JSON.stringify(planLaengen('GB')) === JSON.stringify(['4.2 km', '0.9 km']), [planLaengen('US'), planLaengen('GB')]);
  check('Nachweis eines US-Betriebs bei britischem Browser: imperial; danach wieder metrisch', K.mitRegion('US', () => LB.weatherLabel(WETTER)) === '27.5 °F · Snowfall 0.6 in · Wind 16 mph' && LB.weatherLabel(WETTER) === '-2.5 °C · Snowfall 1.5 cm · Wind 25 km/h');
  auf('de');
}

console.log('\n[4] Überlagerung MASSE_US');
{
  const keys = Object.keys(V.MASSE_US);
  const fehlt = keys.filter((k) => !(k in US));
  check(`jeder Maß-Text ist in der Überlagerung (${keys.length})`, fehlt.length === 0, fehlt);
  const metrisch = keys.filter((k) => /(\d|\}\})\s?(km\/h|km|m|cm|mm|kg|l)\b|°C|g\/m²|\bper m²|\bliters?\b/.test(US[k]));
  check('kein metrischer Rest in diesen Texten', metrisch.length === 0, metrisch.map((k) => `${k}: ${US[k]}`));
  const ohne = keys.filter((k) => !/\b(ft|in|mph|lb|gal)\b|°F/.test(US[k]));
  check('jeder hat eine US-Einheit (ft, in, mph, °F, lb, gal)', ohne.length === 0, ohne);
  const um = [[35, 115], [100, 328], [25, 82], [30, 98], [50, 164], [10, 33], [400, 1312], [5, 16]];
  check('feste Zahlen richtig umgerechnet (35 m = 115 ft, 100 m = 328 ft, 25 m = 82 ft, 30 m = 98 ft, 50 m = 164 ft, 10 m = 33 ft, 400 m = 1312 ft, 5 m = 16 ft)', um.every(([m, ft]) => Math.round(m * 3.28084) === ft));
  check('ein geänderter britischer Text bricht das Erzeugen ab (nie still metrisch)', (() => { try { V.ueberlagerung({ ...EN, 'wd.labels.windKmH': 'Wind {{fmtNum}} km per hour' }); return false; } catch (e) { return /Maß-Stück/.test(e.message); } })());
  check('Wetter-Beleg und Beispiele (nur DE/AT/CH) bleiben metrisch: nicht in MASSE_US', !keys.some((k) => /wetterBeleg|wetterDemo/i.test(k)));
  // Wetter im Ausland (18.12.2026): Heute Nacht und Standort-Wetter gibt es in den USA — jeder Text mit fester Einheit dort umgerechnet
  const offen = Object.keys(EN).filter((k) => /^wd\.(heuteNachtDaten|HeuteNacht|standortWetterDaten|morgenDaten|MorgenKopf)\./.test(k) && /(\d|\}\})\s?(km\/h|km|m|cm|mm)\b|°C/.test(US[k] ?? EN[k]));
  check('Vorhersage (Heute Nacht, Morgen, Standort-Wetter): kein fester metrischer Text in en-US', offen.length === 0, offen.map((k) => `${k}: ${US[k] ?? EN[k]}`));
}

delete globalThis.__dexwareEnUS;
delete globalThis.__dexwareWb;
console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
