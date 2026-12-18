// WinterDex Strecke im Browser am iPhone (12/2026): Safari zeichnet bei gesperrtem Handy nichts auf. Geprüft wird,
// dass die Lücke ehrlich im Nachweis steht und nie als gemessene Linie erscheint. Nur erfundene Fahrten (Musterstadt).
//   [1] gaps mit Grund: cleanGaps behält 'hidden'/'gps', verwirft Unbekanntes; ältere Leser sehen [von, bis]
//   [2] fahrtDaten/Zeitleiste/Antippen: „Nicht aufgezeichnet (Handy gesperrt …)“ — ohne Grund Text wie bisher
//   [3] Zeile „Unterbrechungen der Aufzeichnung“ im PDF/Fahrt-Detail, ohne Grund unverändert
//   [4] lueckenWeg: wahrscheinlicher Weg entlang der Vorlage — nur wenn er passt, nie länger als nötig
//   [5] Recorder: addPause/addGpsHole (Grund, 10 s, keine Doppelung)
//   [6] Quelltext: Herzschlag, Hinweise am Bildschirm, Wachhalte-Sperre per Antippen, Karte/PDF zeichnen den Weg
//
//   Aufruf:  node tests/iphone-strecke.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { kundenOrte } from './kunden-orte.mjs';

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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + String(extra).slice(0, 400)}`);
};

const R = await web('src/winterdex/routes.ts');
const Z = await web('src/winterdex/fahrtZeit.ts');
const LW = await web('src/winterdex/lueckenWeg.ts');
const RR = await web('src/winterdex/routeReport.ts');
const D = await web('src/winterdex/einsatz/demoFahrt.ts');
const REC = await web('src/winterdex/aussendienst/recorder.ts');
const W = 'Europe/Vienna';
const orgAT = { id: 'o', name: 'Bauhof Musterstadt', land: 'AT', address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z' };
const M = 111195;
const hav = (a, b) => {
  const r = Math.PI / 180;
  const x = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(x)));
};

// Fahrt: 3 Punkte nach Norden, 5 Min. Handy gesperrt, 2 Punkte weiter nördlich (06:00 UTC = 07:00 Wien)
const START = '2026-12-11T06:00:00.000Z';
const TRACK = [
  [[47.0, 15.4, 0, 5], [47.001, 15.4, 60, 5], [47.002, 15.4, 120, 5]],
  [[47.006, 15.4, 420, 5], [47.007, 15.4, 480, 5]],
];
const ENDE = '2026-12-11T06:08:30.000Z';
const GAP_HIDDEN = [['2026-12-11T06:02:00.000Z', '2026-12-11T06:07:00.000Z', 'hidden']];
const GAP_ALT = [['2026-12-11T06:02:00.000Z', '2026-12-11T06:07:00.000Z']];

console.log('\n[1] gaps mit Grund (abwärtsverträglich)');
{
  const g = R.cleanGaps([
    ['2026-12-11T06:02:00Z', '2026-12-11T06:07:00Z', 'hidden'],
    ['2026-12-11T06:10:00Z', '2026-12-11T06:11:00Z', 'gps'],
    ['2026-12-11T06:12:00Z', '2026-12-11T06:13:00Z', 'quatsch'],
    ['2026-12-11T06:14:00Z', '2026-12-11T06:15:00Z'],
    ['kein Datum', '2026-12-11T06:15:00Z', 'hidden'],
    null,
  ]);
  check('Grund hidden/gps bleibt', g[0][2] === 'hidden' && g[1][2] === 'gps', JSON.stringify(g));
  check('unbekannter Grund fällt weg (dann allgemeiner Text)', g[2].length === 2, JSON.stringify(g[2]));
  check('ohne Grund wie bisher [von, bis]', g[3].length === 2);
  check('kaputte Zeiten/Einträge weiterhin verworfen', g.length === 4);
  // ältere Leser (App, frühere Dashboard-Stände) lesen nur x[0]/x[1] — dasselbe Muster wie dort
  const altLeser = (x) => (Array.isArray(x) ? x.filter((y) => Array.isArray(y) && typeof y[0] === 'string' && typeof y[1] === 'string') : []);
  check('alter Leser sieht die Lücke mit Grund weiterhin', altLeser(GAP_HIDDEN).length === 1 && altLeser(GAP_HIDDEN).map(([a, b]) => `${a}|${b}`)[0] === `${GAP_HIDDEN[0][0]}|${GAP_HIDDEN[0][1]}`);
}

console.log('\n[2] Zeitleiste, Antippen, Spannen mit Grund');
{
  const F = Z.fahrtDaten(TRACK, START, ENDE, GAP_HIDDEN);
  check('1 Unterbrechung mit Grund hidden', F.unterbrechungen.length === 1 && F.unterbrechungen[0].grund === 'hidden', JSON.stringify(F.unterbrechungen));
  const zl = Z.zeitleiste(F, { schrittMin: 5 });
  const l = zl.find((z) => z.art === 'luecke');
  check('Zeitleiste: „Nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund)“', l?.text === 'Nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund) – nicht als gefahren gewertet', l?.text);
  const iz = Z.infoZuZeit(F, Date.parse('2026-12-11T06:04:00Z'), W);
  check('Antippen in der Lücke: Titel wie bisher, Zusatz mit Grund (Uhrzeit Wien)', iz?.titel.endsWith('· Unterbrechung') && /^07:02–07:07 Uhr: nicht aufgezeichnet \(Handy gesperrt/.test(iz?.zusatz ?? ''), JSON.stringify(iz));
  const sp = Z.unterbrechungsSpannen(F);
  check('Spannen tragen den Grund mit', sp.length === 1 && sp[0][2] === 'hidden' && sp[0][0] === '2026-12-11T06:02:00.000Z', JSON.stringify(sp));

  const Fa = Z.fahrtDaten(TRACK, START, ENDE, GAP_ALT);
  const la = Z.zeitleiste(Fa, { schrittMin: 5 }).find((z) => z.art === 'luecke');
  check('ohne Grund: Text unverändert (App-Fahrten, ältere Fahrten)', la?.text === 'Unterbrechung (Pause oder kein GPS) – nicht als gefahren gewertet' && Fa.unterbrechungen[0].grund === undefined, la?.text);
  const ia = Z.infoZuZeit(Fa, Date.parse('2026-12-11T06:04:00Z'), W);
  check('ohne Grund: Antippen unverändert', /Pause oder kein GPS — nicht als gefahren gewertet$/.test(ia?.zusatz ?? ''), ia?.zusatz);
  check('ohne Grund: Spannen nur [von, bis]', Z.unterbrechungsSpannen(Fa)[0].length === 2);

  // zwei vermerkte Lücken mit verschiedenem Grund zwischen denselben Stücken → allgemeiner Text (nichts behaupten)
  const Fm = Z.fahrtDaten(TRACK, START, ENDE, [
    ['2026-12-11T06:02:00.000Z', '2026-12-11T06:04:00.000Z', 'gps'],
    ['2026-12-11T06:04:00.000Z', '2026-12-11T06:07:00.000Z', 'hidden'],
  ]);
  check('gemischte Gründe in einer Unterbrechung → kein Grund', Fm.unterbrechungen.length === 1 && Fm.unterbrechungen[0].grund === undefined, JSON.stringify(Fm.unterbrechungen));
  check('Grundtexte', Z.grundText('hidden') === 'Handy gesperrt oder WinterDex nicht im Vordergrund' && Z.grundText('gps') === 'kein GPS-Empfang' && Z.grundText(undefined) === 'Pause oder kein GPS');
}

console.log('\n[3] Zeile „Unterbrechungen der Aufzeichnung“ (PDF + Fahrt-Detail)');
{
  const basis = D.demoRun('demo-bauhof');
  const run = { ...basis, started_at: START, ended_at: ENDE, track: TRACK, gaps: GAP_HIDDEN, planned_path: null, missed: null, coverage_pct: null };
  const html = RR.buildRunHtml(orgAT, run, W, {});
  check('PDF: Zeitraum + „nicht aufgezeichnet (Handy gesperrt …)“', /Unterbrechungen der Aufzeichnung: 07:02–07:07 Uhr nicht aufgezeichnet \(Handy gesperrt oder WinterDex nicht im Vordergrund\)/.test(html), (html.match(/Unterbrechungen der Aufzeichnung[^<]*/) ?? [''])[0]);
  check('PDF: Zeitleiste mit Grund', html.includes('Nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund), nicht gewertet'));
  const htmlAlt = RR.buildRunHtml(orgAT, { ...run, gaps: GAP_ALT }, W, {});
  check('PDF-Zeitleiste ohne Grund wie bisher', htmlAlt.includes('Unterbrechung (Pause/kein GPS), nicht gewertet') && !htmlAlt.includes('Nicht aufgezeichnet'));
  check('PDF: Erklärung „ergänzt und nicht gemessen … weder zur Länge noch zur Abdeckung“', html.includes('ergänzt und nicht gemessen') && html.includes('weder zur Länge noch zur Abdeckung'));
  const alt = RR.buildRunHtml(orgAT, { ...run, gaps: GAP_ALT }, W, {});
  check('PDF ohne Grund: Zeile genau wie bisher', /Unterbrechungen der Aufzeichnung \(Pause oder kein GPS\): 07:02–07:07 Uhr</.test(alt), (alt.match(/Unterbrechungen der Aufzeichnung[^<]*/) ?? [''])[0]);
  const z = RR.unterbrechungenZeile(
    [
      ['2026-12-11T06:02:00Z', '2026-12-11T06:07:00Z', 'hidden'],
      ['2026-12-11T06:10:00Z', '2026-12-11T06:11:00Z'],
    ],
    (a, b) => `${a.slice(11, 16)}–${b.slice(11, 16)}`,
  );
  check('gemischt: je Zeitraum mit eigenem Grund', z === 'Unterbrechungen der Aufzeichnung: 06:02–06:07 nicht aufgezeichnet (Handy gesperrt oder WinterDex nicht im Vordergrund), 06:10–06:11 (Pause oder kein GPS)', z);
  const rd = lies('src/winterdex/pages/RunDetail.tsx');
  check('Fahrt-Detail nutzt dieselbe Zeile', /unterbrechungenZeile\(/.test(rd) && /unterbrechungenFuer\(run, F\)/.test(rd));
}

console.log('\n[4] Wahrscheinlicher Weg entlang der Vorlage (ergänzt, nicht gemessen)');
{
  // gerade Vorlage nach Norden, 1,1 km, Knoten alle ~111 m
  const gerade = Array.from({ length: 11 }, (_, i) => [47.0 + i * 0.001, 15.4]);
  const ab = [47.002, 15.4001]; // ~8 m neben der Vorlage
  const an = [47.006, 15.4001];
  const w = LW.lueckenWeg(gerade, ab, an, 5 * 60000);
  check('passt: Weg vorhanden, ~445 m', !!w && Math.abs(w.m - 445) <= 3, JSON.stringify(w && { m: w.m, n: w.punkte.length }));
  check('beginnt an der letzten Position davor, endet an der ersten danach', !!w && w.punkte[0] === ab && w.punkte[w.punkte.length - 1] === an);
  check('folgt den Knoten der Vorlage dazwischen', !!w && [47.003, 47.004, 47.005].every((la) => w.punkte.some((p) => Math.abs(p[0] - la) < 1e-9 && p[1] === 15.4)));
  check('zu schnell für die Dauer (5 s für 445 m) → nichts ergänzt', LW.lueckenWeg(gerade, ab, an, 5000) === null);
  check('Position 100 m neben der Vorlage → nichts ergänzt', LW.lueckenWeg(gerade, [47.002, 15.4 + 100 / (M * Math.cos((47 * Math.PI) / 180))], an, 5 * 60000) === null);
  check('kaum bewegt (gleiche Stelle) → nichts ergänzt', LW.lueckenWeg(gerade, ab, [47.00205, 15.4001], 5 * 60000) === null);
  check('ohne Vorlage → nichts', LW.lueckenWeg([], ab, an, 60000) === null && LW.lueckenWeg([[47, 15.4]], ab, an, 60000) === null);
  check('kaputte Eingaben → nichts, kein Absturz', LW.lueckenWeg(gerade, [NaN, 15.4], an, 60000) === null && LW.lueckenWeg([[47, 15.4], [null, 1]], ab, an, 60000) === null);

  // L-Form: 500 m nach Norden, dann 500 m nach Osten — die Ecke gehört zum Weg
  const ost = 500 / (M * Math.cos((47.0045 * Math.PI) / 180));
  const L = [[47.0, 15.4], [47.0045, 15.4], [47.0045, 15.4 + ost]];
  const wl = LW.lueckenWeg(L, [47.002, 15.4], [47.0045, 15.4 + ost * 0.45], 4 * 60000);
  check('L-Form: über die Ecke (nicht quer)', !!wl && wl.punkte.some((p) => Math.abs(p[0] - 47.0045) < 1e-9 && Math.abs(p[1] - 15.4) < 1e-9) && Math.abs(wl.m - (278 + 225)) < 10, JSON.stringify(wl && wl.m));

  // Rundkurs (Quadrat ~100 m × 100 m): Lücke über Start/Ende hinweg → der kurze Weg über die Ecke am Start
  const dlng = 100 / (M * Math.cos((47 * Math.PI) / 180));
  const quadrat = [[47.0, 15.4], [47.0009, 15.4], [47.0009, 15.4 + dlng], [47.0, 15.4 + dlng], [47.0, 15.4]];
  const wr = LW.lueckenWeg(quadrat, [47.0, 15.4 + dlng * 0.4], [47.0004, 15.4], 2 * 60000);
  check('Rundkurs: kurzer Weg über Ende/Anfang (~84 m, nicht ~316 m)', !!wr && Math.abs(wr.m - 84) <= 4 && wr.punkte.some((p) => p[0] === 47.0 && p[1] === 15.4), JSON.stringify(wr && wr.m));

  // Gehsteig hin (Süd) und zurück (Nord, 12 m daneben): ab auf der Südseite bei 100 m, an auf der Nordseite bei 200 m.
  // Tatsächlich gegangen ~312 m — ergänzt wird bewusst nur der kürzeste passende Weg (~100 m), nie mehr als nötig.
  const e = (m) => 15.4 + m / (M * Math.cos((47 * Math.PI) / 180));
  const nord = 47.0 + 12 / M;
  const beide = [[47.0, e(0)], [47.0, e(300)], [nord, e(300)], [nord, e(0)]];
  const wb = LW.lueckenWeg(beide, [47.0, e(100)], [nord, e(200)], 5 * 60000);
  check('hin und zurück: kürzester passender Weg (~100 m), nicht mehr unterstellt', !!wb && Math.abs(wb.m - 100) <= 3, JSON.stringify(wb && wb.m));

  // ergaenzteWege: je Unterbrechung der Fahrt, gleiche Reihenfolge
  const F = Z.fahrtDaten(TRACK, START, ENDE, GAP_HIDDEN);
  const ws = LW.ergaenzteWege(F, gerade);
  check('ergaenzteWege: eine je Unterbrechung', ws.length === F.unterbrechungen.length && ws[0] && Math.abs(ws[0].m - 445) <= 3, JSON.stringify(ws.map((x) => x && x.m)));
  check('ergaenzteWege ohne Vorlage: lauter null', LW.ergaenzteWege(F, null).every((x) => x === null) && LW.ergaenzteWege(F, []).length === 1);
  // Beispiel-Fahrt „Gehsteig, Handy gesperrt“: Lücke mit Grund, Weg um die Ecke entlang der Vorlage (~300 m)
  const g = D.demoRun('demo-gesperrt');
  const Fg = Z.fahrtDaten(g.track, g.started_at, g.ended_at, g.gaps);
  const wg = LW.ergaenzteWege(Fg, g.planned_path);
  check('Beispiel „Handy gesperrt“: 1 Unterbrechung mit Grund, ergänzt ~300 m um die Ecke', Fg.unterbrechungen.length === 1 && Fg.unterbrechungen[0].grund === 'hidden' && !!wg[0] && Math.abs(wg[0].m - 300) <= 15, JSON.stringify({ u: Fg.unterbrechungen.length, m: wg[0]?.m }));
  // NUR Anzeige: Länge der Fahrt (d) und Stücke unverändert — ergänzt wird nichts davon
  const Fo = Z.fahrtDaten(TRACK, START, ENDE, GAP_HIDDEN);
  check('Rechnung der Fahrt unverändert (Länge zählt die Lücke nicht)', Math.abs(Fo.d[Fo.n - 1] - (hav([47, 15.4], [47.002, 15.4]) + hav([47.006, 15.4], [47.007, 15.4]))) < 0.5 && Fo.stuecke.length === 2);
}

console.log('\n[5] Recorder: Pause und GPS-Loch mit Grund');
{
  const g = [];
  const t0 = Date.parse('2026-12-11T06:00:00Z');
  check('Pause unter 10 s: nicht vermerkt', REC.addPause(g, t0, t0 + 9000) === null && g.length === 0);
  const p = REC.addPause(g, t0, t0 + 4 * 60000);
  check('Pause 4 Min.: vermerkt mit Grund hidden + Hinweis', !!p && g.length === 1 && g[0][2] === 'hidden' && p.von === g[0][0] && p.bis === g[0][1], JSON.stringify(g));
  check('dieselbe Zeit nicht doppelt (Herzschlag + Rückkehr-Meldung)', REC.addPause(g, t0 + 60000, t0 + 5 * 60000) === null && g.length === 1);
  check('GPS-Loch in einer Pause: nicht doppelt', REC.addGpsHole(g, t0 - 30000, t0 + 4 * 60000 + 5000) === false && g.length === 1);
  check('GPS-Loch danach (> 45 s): vermerkt mit Grund gps', REC.addGpsHole(g, t0 + 6 * 60000, t0 + 7 * 60000) === true && g[1][2] === 'gps');
  check('GPS-Loch ≤ 45 s: nicht vermerkt', REC.addGpsHole(g, t0 + 8 * 60000, t0 + 8 * 60000 + 45000) === false && g.length === 2);
}

console.log('\n[6] Quelltext: Aufzeichnung, Hinweise, Karte, PDF');
{
  const rec = lies('src/winterdex/aussendienst/recorder.ts');
  check('Herzschlag in recordFix, im Sekundentakt und beim Beenden', (rec.match(/herzschlagRef\.current\(\);/g) ?? []).length >= 3);
  check('Herzschlag nur bei sichtbarer, laufender, nicht pausierter Aufzeichnung', /jetzt - vorher >= STILL_MS && recordingRef\.current && !pausedAtRef\.current && document\.visibilityState === 'visible'/.test(rec));
  check('Rückkehr (visibilitychange) und Fortsetzen nach Neuladen vermerken mit Grund', /pauseVermerken\(from, Date\.now\(\)\)/.test(rec) && /addPause\(gaps, Date\.parse\(savedAt\), Date\.now\(\)\)/.test(rec));
  check('nach einer Pause neues Teilstück (Lücke nie als Linie verbunden)', /const p = addPause\(d0\.gaps, from, to\);[\s\S]{0,80}if \(d0\.track\[d0\.track\.length - 1\]\?\.length\) d0\.track\.push\(\[\]\);/.test(rec));
  check('Wachhalte-Sperre: bei Ablehnung neuer Versuch beim nächsten Antippen', /addEventListener\('pointerdown', nochmal, true\)/.test(rec) && /'wakeLock' in navigator/.test(rec));
  const sf = lies('src/winterdex/aussendienst/StreckeFahren.tsx');
  check('Hinweis beim Start: „Bildschirm bleibt während der Fahrt an – bitte nicht sperren.“', sf.includes('Bildschirm bleibt während der Fahrt an – bitte nicht sperren.') && /rec\.awake === true && \(\s*<p className="sr-wach">/.test(sf));
  check('Rückkehr-Hinweis „Aufzeichnung war … unterbrechen“ mit „Verstanden“', /Aufzeichnung war \{fmtDur\(Date\.parse\(p\.bis\) - Date\.parse\(p\.von\)\)\} unterbrochen/.test(sf) && /onClick=\{rec\.pauseGesehen\}/.test(sf) && sf.includes('nicht aufgezeichnet'));
  const fk = lies('src/winterdex/FahrtKarte.tsx');
  check('Karte: Lücke entlang des ergänzten Wegs, sonst gerade wie bisher', /const weg = wege\?\.\[k\] \?\? null;/.test(fk) && /if \(weg\) L\.polyline\(weg\.punkte/.test(fk) && /else if \(u\.ab && u\.an\) L\.polyline\(\[u\.ab, u\.an\]/.test(fk) && fk.includes('wahrscheinlicher Weg, ergänzt, nicht gemessen'));
  const kb = lies('src/winterdex/kartenBild.ts');
  check('PDF-Kartenbild: ergänzter Weg nur im Einzel-Nachweis (Vorlage der Fahrt)', /wege: ergaenzteWege\(F, inhalt\.plan\)/.test(kb) && (kb.match(/ergaenzteWege\(/g) ?? []).length === 1);
  const fa = lies('src/winterdex/FahrtAnsicht.tsx');
  check('Legende der Karte erklärt den ergänzten Weg', fa.includes('(entlang der Vorlage: wahrscheinlicher Weg, ergänzt, nicht gemessen)'));
  check('Kundendaten nicht im Test (keine echten Kunden-Orte)', kundenOrte(lies('tests/iphone-strecke.test.mjs')).length === 0 && kundenOrte(lies('src/winterdex/lueckenWeg.ts')).length === 0);
}

console.log(`\n${fail ? 'FEHLER' : 'alle grün'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
