// WinterDex Dashboard, Karte „Heute Nacht“: Wetter-Detail (01.12.2026, Alex: „−6 bis −10 °C, die Karte zeigt nur möglich —
// genauer werden“). Glätte-Art (Art-Zeile), stellenweise/verbreitet, Verlauf in Zeiträumen, Streumittel-Hinweis, Grenze,
// Glätte-Art im Tooltip je Stunde. Daten: ECHTE Vorhersage von heute Abend (wetterDemo.ts HN_PROBE_FROST, mit dem Worker-Code
// GD1 gerechnet; derselbe Lauf ohne GD1 = HN_PROBE_FROST_VORHER). Ohne Browser und ohne Netz.
//   [1] Lesen: glaette + stunden[].grund; ältere Server-Fassung → null (Karte wie bisher); kaputte Daten nie ein Absturz
//   [2] Art-Zeile, Erklärung des Umfangs, Verlauf („bis …“, „von–bis“, „ab …“, „nächste Stunden“) in Wiener Zeit
//   [3] Streifen: 2-Std.-Spalten nehmen die schwerere Art; Tooltip nennt die Art (Titel/Umfang vom Server)
//   [4] Quelltext-Wächter: Art-Zeile immer, Verlauf nur aufgeklappt, schmal als Liste mit Umbruch, keine Animation
//   Aufruf:  node tests/wetter-detail.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Gerät absichtlich auf UTC: Uhrzeiten müssen trotzdem Wiener Zeit sein
process.env.TZ = 'UTC';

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
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500)}`);
};

const HN = await web('src/winterdex/heuteNachtDaten.ts');
const DEMO = await web('src/winterdex/wetterDemo.ts');
const TZ = 'Europe/Vienna';
const JETZT = Date.parse('2026-12-01T18:32:00Z'); // 19:32 Wien

console.log('\n[1] Lesen');
const d = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST);
const alt = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST_VORHER);
check('glaette gelesen: Art „Reif, Luft feucht“, stellenweise, Satz, 3 Phasen, Streumittel, Grenze, 12 Arten',
  d.glaette?.g === 'm' && d.glaette.titel === 'Reif, Luft feucht' && d.glaette.umfang === 'stellenweise' && /^Ab ca\. 23:00 – glatt vor allem/.test(d.glaette.satz ?? '') &&
    d.glaette.phasen.length === 3 && /taut Streusalz kaum noch/.test(d.glaette.streu ?? '') && /Lufttemperatur in 2 m Höhe/.test(d.glaette.grenze ?? '') && Object.keys(d.glaette.arten).length === 12,
  d.glaette);
check('stunden[].grund gelesen (f, k, …, m)', d.stunden[0].grund === 'f' && d.stunden[1].grund === 'k' && d.stunden[4].grund === 'm', d.stunden.slice(0, 5).map((s) => s.grund));
check('ältere Server-Fassung: glaette null, grund null → Karte wie bisher', alt.glaette === null && alt.stunden.every((s) => s.grund === null) && HN.artZeile(alt) === null && HN.verlauf(alt, JETZT, TZ).length === 0);
const kaputt = HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, glaette: { g: 'mm', titel: 5, phasen: [{ von: 'x', bis: '2026-12-01T20:00:00Z', titel: 'A' }, 'Unsinn'], arten: { m: 3, 1: { titel: 'x' } }, umfang_text: 7 } });
check('kaputte Daten: keine Art-Zeile, keine Phasen, keine Arten — nie ein Absturz', kaputt.glaette?.g === null && kaputt.glaette.phasen.length === 0 && Object.keys(kaputt.glaette.arten).length === 0 && HN.artZeile(kaputt) === null);
check('zu langer Server-Text wird nicht gezeigt (nie abgeschnitten geraten)', HN.glaetteLesen({ g: 'm', titel: 'x'.repeat(61), phasen: [] }).g === null);

console.log('\n[2] Art-Zeile, Umfang, Verlauf');
const az = HN.artZeile(d);
check('Art-Zeile: Titel, Umfang, Satz vom Server', az?.titel === 'Reif, Luft feucht' && az.umfang === 'stellenweise' && az.satz === d.glaette.satz, az);
check('Erklärung: „Stellenweise: an einzelnen Stellen wie Brücken, Schatten und Senken.“', HN.umfangErklaerung(d) === 'Stellenweise: an einzelnen Stellen wie Brücken, Schatten und Senken.' && HN.umfangErklaerung(d, 'verbreitet') === 'Verbreitet: auf allen ungestreuten Flächen.');
const vl = HN.verlauf(d, JETZT, TZ);
check('Verlauf 19:32: „bis 20:00“ Frost ohne Niederschlag · „20:00–23:00“ Reif bei klarer Nacht · „ab 23:00“ Reif, Luft feucht (Wiener Zeit)',
  vl.map((z) => `${z.zeit}|${z.titel}`).join(' / ') === 'bis 20:00|Frost ohne Niederschlag / 20:00–23:00|Reif bei klarer Nacht / ab 23:00|Reif, Luft feucht', vl.map((z) => `${z.zeit}|${z.titel}`));
check('Werte-Zeile vom Server unverändert („klar · windstill“)', vl.every((z) => /klar · windstill$/.test(z.werte)), vl.map((z) => z.werte));
const spaet = HN.verlauf(d, Date.parse('2026-12-01T23:10:00Z'), TZ);
check('00:10: nur noch die laufende Phase, „nächste Stunden“', spaet.length === 1 && spaet[0].zeit === 'nächste Stunden' && spaet[0].g === 'm', spaet);
const plus = HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, glaette: { ...DEMO.HN_PROBE_FROST.glaette, g: null, titel: null, umfang: null, satz: null, phasen: [{ von: '2026-12-01T18:00:00Z', bis: '2026-12-02T06:00:00Z', g: 'b', titel: 'Plusgrade', umfang: null, werte: 'ca. 4 °C' }] } });
check('keine Glätte-Art (Plusgrade): keine Art-Zeile, Verlauf ruhig', HN.artZeile(plus) === null && HN.verlauf(plus, JETZT, TZ)[0]?.ruhig === true);

console.log('\n[3] Streifen und Tooltip');
const sp12 = HN.streifen(d.stunden, 12);
const sp6 = HN.streifen(d.stunden, 6);
check('12 Spalten: grund je Stunde; 6 Spalten: die schwerere Art zweier Stunden (f + k → k)', sp12[0].grund === 'f' && sp6[0].grund === 'k' && sp6[1].grund === 'k' && sp6[2].grund === 'm', [sp12[0].grund, sp6[0].grund, sp6[1].grund, sp6[2].grund]);
const tipp = HN.stundenTipp(sp12[1], TZ, d.glaette.arten);
check('Tooltip 20–21 Uhr: „Glätte-Art“ = „Reif bei klarer Nacht · stellenweise“', tipp.art === 'Reif bei klarer Nacht · stellenweise' && tipp.stufe === 'Glätte möglich', tipp);
check('Tooltip ohne Server-Detail: keine Art (nie erfunden)', HN.stundenTipp(HN.streifen(alt.stunden, 12)[1], TZ, null).art === null);
check('Vorher/Nachher (gleicher Lauf): Regel „klare Nacht“ macht 20–23 Uhr gelb, vorher grau',
  sp12.slice(1, 4).every((s) => s.ampel === 1) && HN.streifen(alt.stunden, 12).slice(1, 4).every((s) => s.ampel === 0));

console.log('\n[4] Quelltext-Wächter');
const hn = lies('src/winterdex/HeuteNacht.tsx').replace(/^\s*\/\/.*$/gm, '');
const css = lies('src/index.css');
check('Art-Zeile im Text-Block (immer sichtbar), Verlauf nur aufgeklappt, Streumittel und Grenze im Verlauf',
  hn.indexOf('{az && (') > hn.indexOf('<div className="hn-text">') && /\{auf && vl\.length > 0 && \(/.test(hn) && hn.indexOf('d.glaette?.streu') > hn.indexOf('hn-verlauf') && hn.indexOf('d.glaette?.grenze') > hn.indexOf('hn-verlauf'));
check('Tooltip bekommt die Arten des Servers', /stundenTipp\(s, tz, arten\)/.test(hn) && /arten=\{glaette\?\.arten \?\? null\}/.test(hn));
check('schmal: Tabelle als Liste mit Umbruch (white-space normal, table/tbody block); breit: Verlauf über die ganze Breite',
  /\.hn-verlauf table,\n\s*\.hn-verlauf tbody \{ display: block; width: 100%; \}/.test(css) && /\.hn-verlauf td \{[^}]*white-space: normal;/.test(css) && /\.hn-mit-zeit > \.hn-verlauf \{ grid-column: 1 \/ -1; grid-row: 3; \}/.test(css));
check('Umfang-Marke hell und dunkel ohne eigene Farbe für das Wort (Wort steht immer dabei), keine Animation',
  /\.hn-umfang \{[^}]*color: var\(--text\);/.test(css) && !/hn-verlauf[^}]*animation/.test(css) && !/setInterval|requestAnimationFrame/.test(hn));

console.log(`\n${fail ? 'FEHLER' : 'alles grün'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
