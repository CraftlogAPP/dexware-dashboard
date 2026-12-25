// WinterDex Straßen-Tour fahren im Browser (Außendienst, 14.12.2026) — gleiche Rechnung wie die App: die Dateien unter
// src/winterdex/aussendienst/tour/ sind Kopien von mobile/src/lib (strassenTour.ts, geo.ts, tourGratis.ts) und
// mobile/src/i18n/kopien/tourVorlagen.ts; ihre Texte setzt aussendienst/tourTexte.ts aus dem Wörterbuch des Dashboards.
// Erfundene Fahrt in Musterstadt, keine Kundendaten.
//   [1] Kopien = App-Stand (Fingerabdruck, immer); byte-gleich mit der App, wenn WINTERDEX_MOBILE=…/mobile (oder
//       WINTERDEX_LIB=…/mobile/src/lib) gesetzt ist — im Release Pflicht (Drehbuch V6); gesetzt, aber ohne die Dateien = FEHLER
//   [2] Tour rechnen wie beim Fahren: Live-Stand Stück für Stück = auf einmal; Streu-Schalter „Nur durchfahren“ und
//       „Ja, ich streue“; Abschluss mit „nicht geräumt“; Straßenliste für den Nachweis
//   [3] Senden: Straßenliste geht mit; Datenbank ohne Spalte → Kurzfassung in der Notiz, ohne Liste nochmal
//   [4] Quelltext: Schalter-Texte wie die App, Sicherung mit Tour-Stand, Speichern mit Straßenliste; Linie einer Tour
//       neu aufnehmen nur in der App (sonst nähme der Server ihr die Straßen); Liste nennt Straßen-Touren
//   [Texte] Text-Tabellen der Kopien (tourTexte.ts): Deutsch Zeichen für Zeichen wie die Kopie im Ausgangsstand; jede Sprache
//       aus dem Wörterbuch des Dashboards; gespeicherte Werte deutsch; Sprachwechsel hin und zurück
//
//   Aufruf:  node tests/browser-touren.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
};

const TOUR = 'src/winterdex/aussendienst/tour';
const DATEIEN = ['strassenTour.ts', 'geo.ts', 'tourGratis.ts'];
// Fingerabdruck (sha256 über LF) = App 270c88c, strassenTour.ts = App 1.1.12 (6612fd57): mobile/src/lib/<datei>, tourVorlagen aus mobile/src/i18n/kopien
const KOPIEN = {
  'strassenTour.ts': ['lib', '631d9524c0568b8913722848dca81e2c047ec64c8be17671e67ac2d5656a79e2'],
  'geo.ts': ['lib', '70f6bfbadbf119fc5eccfab7f0fc1627f91ebf5dae4483de0a344414189feb65'],
  'tourGratis.ts': ['lib', '6da84b34f657dc6b0a7d2b6e65f8c8b93420e72c31823c321702aa85b25210d4'],
  'tourVorlagen.ts': ['i18n/kopien', '7729072a359c8634e04e3526cd24a7b49353caefcf4df1bad9b878ff295e4628'],
};

// ---------------------------------------------------------------------------------------------- [1] gleich der App
console.log('\n[1] Kopien gleich der App');
{
  const { createHash } = await import('node:crypto');
  const sha = (t) => createHash('sha256').update(t).digest('hex');
  for (const [f, [, soll]] of Object.entries(KOPIEN)) check(`${f} = App-Stand (Fingerabdruck)`, sha(lies(`${TOUR}/${f}`)) === soll, sha(lies(`${TOUR}/${f}`)));
  // App-Ordner nur ausdrücklich (kein Raten im Nachbarordner: dort liegt oft ein anderer App-Stand)
  const src = process.env.WINTERDEX_MOBILE ? path.join(process.env.WINTERDEX_MOBILE, 'src') : process.env.WINTERDEX_LIB ? path.join(process.env.WINTERDEX_LIB, '..') : null;
  if (!src) console.log('  HINWEIS: byte-gleich mit der App NICHT geprüft — WINTERDEX_MOBILE=…/mobile setzen (im Release Pflicht, Drehbuch V6)');
  else
    for (const [f, [ordner]] of Object.entries(KOPIEN)) {
      const p = path.join(src, ordner, f);
      check(`${f} byte-gleich mit der App (mobile/src/${ordner}/${f})`, existsSync(p) && readFileSync(p, 'utf8').replace(/\r\n/g, '\n') === lies(`${TOUR}/${f}`), existsSync(p) ? 'abweichend' : `fehlt: ${p}`);
    }
  // Die Kopien hängen an nichts aus dem Dashboard (sonst wären sie keine Kopien mehr)
  const t = lies(`${TOUR}/strassenTour.ts`);
  const imp = [...t.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
  check('strassenTour.ts importiert nur ./geo', imp.length === 1 && imp[0] === './geo', imp);
  check('geo.ts, tourGratis.ts, tourVorlagen.ts importieren nichts', ['geo.ts', 'tourGratis.ts', 'tourVorlagen.ts'].every((f) => !/^import /m.test(lies(`${TOUR}/${f}`))));
}

// ---------------------------------------------------------------------------------------------- [2] Tour rechnen
console.log('\n[2] Tour rechnen wie beim Fahren');
const T = await web(`${TOUR}/strassenTour.ts`);
// Musterstadt: eine Straße nach Osten (lat 48,0), alle ~37 m ein Punkt der Vorlage; drei Straßen, dazwischen Anfahrt
const LAT = 48.0;
const path0 = Array.from({ length: 21 }, (_, i) => [LAT, 14 + i * 0.0005]);
const abschnitte = [
  { name: 'Musterweg', von: 0, bis: 6 },
  { name: 'Probegasse', von: 8, bis: 14 },
  { name: 'Beispielstraße', von: 15, bis: 20 },
];
// Fahrt: alle ~5 m ein Punkt (1 s), von West nach Ost bis zur Mitte der dritten Straße, dann 250 m nach Norden (abseits)
const spur = [];
let t = 0;
for (let lng = 14; lng <= 14 + 17.5 * 0.0005 + 1e-9; lng += 0.0000671) spur.push([LAT, +lng.toFixed(7), t++, 5]);
const abzweigS = t;
const lng1 = spur[spur.length - 1][1];
for (let k = 1; k <= 56; k++) spur.push([+(LAT + k * 0.0000449).toFixed(7), lng1, t++, 5]);
const endeS = t - 1;
const track = [spur];
const sekBei = (lng) => spur.find((p) => p[1] >= lng)[2];
const R = T.tourRechner(path0, abschnitte);
check('Rechner: 3 Straßen', R.strassen.length === 3);

// Live: Stück für Stück (wie alle 4 s im Browser) = auf einmal
{
  const halb = [spur.slice(0, 120)];
  let L = T.tourLiveWeiter(R, T.tourLiveNeu(R), halb);
  const zwischen = T.tourBild(R, L);
  check('Live nach 120 Punkten: Musterweg gefahren, „Jetzt“ gesetzt oder Anfahrt', zwischen.strassen[0].gefahren === true, zwischen.strassen.map((s) => s.pct));
  L = T.tourLiveWeiter(R, L, track);
  const b1 = T.tourBild(R, L);
  const b2 = T.tourBild(R, T.tourLiveWeiter(R, T.tourLiveNeu(R), track));
  check('Live Stück für Stück = auf einmal', b1.schluessel === b2.schluessel, [b1.schluessel, b2.schluessel]);
  check('Live: 2 von 3 gefahren, Beispielstraße angefangen', b1.gefahren === 2 && b1.strassen[2].begonnen && !b1.strassen[2].gefahren, b1.strassen);
  check('Live: als Nächstes Beispielstraße', b1.naechste === 2, b1.naechste);
  check('fortschrittText', T.fortschrittText(b1.gefahren, b1.gesamt, 50) === '2 von 3 Straßen · 50 %', T.fortschrittText(b1.gefahren, b1.gesamt, 50));
  // Spur ersetzt (Fortsetzen nach Neuladen): rechnet neu statt doppelt zu zählen
  const neu = T.tourLiveWeiter(R, L, [spur.slice(0, 120).map((p) => p.slice())]);
  check('ersetzte Spur → neu gerechnet', T.tourBild(R, neu).schluessel === zwischen.schluessel);
}

// Streu-Schalter: „Nur durchfahren“ über der Probegasse, „Ja, ich streue“ ab dem Abzweig nach Norden
let ohne = T.ohneStarten([], sekBei(14 + 7.6 * 0.0005));
ohne = T.ohneBeenden(ohne, sekBei(14 + 14.4 * 0.0005));
let an = T.ohneStarten([], abzweigS - 2);
check('ohneStarten zweimal = einmal', T.ohneStarten(an, abzweigS + 5).length === 1);
an = T.ohneBeenden(an, endeS); // „Tour beenden“ schließt den laufenden Zeitraum
check('ohneBeenden schließt', an[0].bis === endeS && !T.ohneLaeuft(an));
const durch = T.durchfahreneStrassen(R, track, ohne);
check('Nur durchfahren → Probegasse', durch.length === 1 && durch[0] === 1, durch);
const zusatz = T.zusatzAusStreuZeit(R, track, an, []);
check('Ja, ich streue → 1 zusätzliche Straße (abseits der Tour)', zusatz.length === 1 && zusatz[0].bis > zusatz[0].von, zusatz);
check('zusätzliche Straße mit Ort für den Namen', Array.isArray(zusatz[0]?.ort));
const marken = T.leseMarken(zusatz);

// Abschluss: Probegasse „nicht geräumt“ vorbelegt
const e = T.tourAuswerten(R, track, '2026-12-14T05:00:00.000Z', marken, new Set(durch));
check(
  'Status: gefahren / nicht geräumt / teilweise',
  e.strassen.map((s) => s.status).join(',') === 'gefahren,ausgelassen,teilweise',
  e.strassen.map((s) => [s.status, s.pct]),
);
check('nicht geräumt zählt 0 %', e.strassen[1].pct === 0 || e.strassen[1].ausgelassen === true, e.strassen[1]);
check('zusätzliche Straße im Ergebnis', e.zusatz.length === 1 && e.zusatzMarke[0] === marken[0].von, e.zusatz);
check('gefahren = 1 (nicht geräumt zählt nicht)', e.gefahren === 1, e.gefahren);
const nw = T.abschnitteFuerNachweis(e);
check('Nachweis: 3 Straßen mit Bereich, 1 zusätzlich', nw.filter((x) => x.art === 'strasse' && x.von != null).length === 3 && nw.filter((x) => x.art === 'zusatz').length === 1, nw.map((x) => x.art));
check('Nachweis: ausgelassen-Kennzeichen nur bei der Probegasse', nw.filter((x) => x.ausgelassen).map((x) => x.name).join() === 'Probegasse');
check('Nachweis liest sich zurück (leseNachweisAbschnitte)', (T.leseNachweisAbschnitte(JSON.parse(JSON.stringify(nw))) ?? []).length === nw.length);
// Zusatz wieder entfernen → Fahrt dort ist Anfahrt
const ohneZusatz = T.tourAuswerten(R, track, '2026-12-14T05:00:00.000Z', T.zusatzEntfernen(marken, marken[0].von), new Set(durch));
check('zusätzliche Straße entfernt → keine Zusatz-Zeile', ohneZusatz.zusatz.length === 0);
check('STATUS_TEXT wie in der App', T.STATUS_TEXT.ausgelassen === 'nicht geräumt (Angabe Fahrer)' && T.STATUS_TEXT.offen === 'nicht gefahren');

// ---------------------------------------------------------------------------------------------- [3] Senden
console.log('\n[3] Senden mit Straßenliste');
{
  const { supabaseBackend } = await web('src/winterdex/einsatz/backend.ts');
  const lauf = async (fehler) => {
    const calls = [];
    const sb = {
      from: () => ({
        insert: (r) => {
          calls.push(JSON.parse(JSON.stringify(r)));
          return Promise.resolve({ error: calls.length === 1 ? fehler : null });
        },
      }),
    };
    const row = { id: 'r1', org_id: 'o1', route_id: 'x', notes: 'Splitt nachgelegt', abschnitte: nw };
    await supabaseBackend(sb, undefined).insertRun(row, []);
    return calls;
  };
  const gut = await lauf(null);
  check('Spalte da: eine Zeile mit Straßenliste', gut.length === 1 && gut[0].abschnitte?.length === nw.length);
  const alt = await lauf({ code: 'PGRST204', message: "Could not find the 'abschnitte' column of 'route_run' in the schema cache" });
  check('Spalte fehlt: zweiter Versuch ohne Liste', alt.length === 2 && !('abschnitte' in alt[1]));
  check('Spalte fehlt: Kurzfassung in der Notiz', /^Splitt nachgelegt Straßen-Tour: 1 von 3 Straßen gefahren; /.test(alt[1].notes ?? ''), alt[1].notes);
  const sonst = await lauf({ code: '42501', message: 'permission denied' }).catch((e) => e);
  check('anderer Fehler: kein zweiter Versuch, Fehler geht weiter', sonst?.code === '42501');
  const frei = await (async () => {
    const calls = [];
    const sb = { from: () => ({ insert: (r) => (calls.push(r), Promise.resolve({ error: null })) }) };
    await supabaseBackend(sb, undefined).insertRun({ id: 'r2', notes: null }, []);
    return calls;
  })();
  check('Fahrt ohne Tour: keine Spalte abschnitte', frei.length === 1 && !('abschnitte' in frei[0]));
}

// ---------------------------------------------------------------------------------------------- [4] Quelltext
console.log('\n[4] Quelltext');
{
  const f = lies('src/winterdex/aussendienst/StreckeFahren.tsx');
  for (const s of ['Streust oder räumst du gerade?', "'Automatisch'", "'Ja, ich streue'", "'Nur durchfahren'"]) check(`Schalter: ${s}`, f.includes(s));
  check(
    'Schalter-Sätze wie die App',
    f.includes('durchfahren: Straßen der Straßen-Tour zählen als „nicht geräumt“ (z. B. kein Schnee, kein Eis).') &&
      f.includes('zählt – auch abseits der Straßen-Tour (als zusätzliche Straße).') &&
      f.includes('Die App hakt die Straßen deiner Straßen-Tour selbst ab, alles andere ist Anfahrt.'),
  );
  check('Schalter nur bei einer Tour, in der festen Leiste', /const streuSchalter = rechner \?/.test(f) && /<div className="sr-dock">\s*\{status\}\s*\{streuSchalter\}/.test(f));
  check('Rechner nur für Fahrten auf einer Vorlage mit Straßen', /sess\?\.mode === 'run' && plan && sess\.abschnitte\?\.length/.test(f));
  check('Beenden schließt laufende Streu-Zeiträume', /if \(rechner\) \{\s*const t = sekSeitStart\(stopAt\);\s*setAn\(\(x\) => ohneBeenden\(x, t\)\);\s*setOhne\(\(x\) => ohneBeenden\(x, t\)\);/.test(f));
  check('Speichern mit Straßenliste', f.includes('abschnitte: abschnitteFuerNachweis(tourErgebnis)'));
  check('„nicht geräumt“ nur für befahrene Straßen', f.includes("s.status !== 'offen' && ("));
  check('Sicherung mit Tour-Stand', f.includes('tour: { streuModus, ohne, an, marken, ausgelassen, vorbelegt }'));
  check('Fortsetzen liest den Tour-Stand zurück', f.includes('leseStreuModus(t?.streuModus)') && f.includes('leseMarken(t?.marken)'));
  check('Tour-Frage beim Beenden', f.includes("'Straßen-Tour beenden?'") && f.includes('Noch nicht gefahren: '));
  check('Linie einer Straßen-Tour neu aufnehmen: nur in der App (sonst verlöre sie ihre Straßen)', /if \(planMode && replace && route\?\.abschnitte\?\.length\)/.test(f) && lies('src/winterdex/aussendienst/StreckeDetail.tsx').includes('Linie einer Straßen-Tour neu aufnehmen: in der App'));
  // Rundgang 15.12.2026: Liste wie die App („7 Straßen“ · „aus 4 Objekten“ · „eigene Strecke“), Auswahl „Straßen-Tour · …“
  check('Liste: Straßen-Tour mit Straßenzahl (wie die App)', lies('src/winterdex/aussendienst/Strecken.tsx').includes('strassenWort(r.abschnitte!.length)') && lies('src/winterdex/aussendienst/Strecken.tsx').includes('satz: `Straßen-Tour · ${tourArt(r)}'));
  const ad = lies('src/winterdex/aussendienst/Aussendienst.tsx'); const li = lies('src/winterdex/aussendienst/Strecken.tsx');
  check('Wörter wie die App: Reiter „Fahrten“, „Neue Straßen-Tour“, „Pausierte Straßen-Touren“', /<RouteIcon className="i" aria-hidden \/>\s*Fahrten/.test(ad) && li.includes('Neue Straßen-Tour anlegen') && li.includes('Tour starten') && li.includes('Was passt für dich?') && li.includes('Pausierte Straßen-Touren (') && !/>\s*Strecken\s*</.test(ad + li));
  const rs = lies('src/winterdex/aussendienst/runStore.ts');
  check('runStore: abschnitte + tour in der Sicherung', /abschnitte\?: TourAbschnitt\[\] \| null;/.test(rs) && /tour\?: TourSicherung;/.test(rs));
}

// ---------------------------------------------------------------------------------------------- [Texte]
console.log('\n[Texte] Text-Tabellen der Kopien aus dem Wörterbuch des Dashboards (aussendienst/tourTexte.ts)');
{
  const { mkdtempSync, readdirSync, rmSync, writeFileSync } = await import('node:fs');
  const os = await import('node:os');
  const { execFileSync } = await import('node:child_process');
  const W = path.join(here, '..');
  const I18N = path.join(W, 'src/i18n');
  const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
  const EN = json('en');
  const WB = Object.fromEntries(SPRACHEN.map((s) => [s, s === 'en' ? EN : { ...EN, ...json(s) }]));
  const K = await web('src/i18n/index.ts');
  const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : WB[s]);
  auf('de');
  const ST = await web(`${TOUR}/strassenTour.ts`);
  const GEO = await web(`${TOUR}/geo.ts`);
  const GR = await web(`${TOUR}/tourGratis.ts`);
  const TT = await web('src/winterdex/aussendienst/tourTexte.ts');

  // die Kopie im Ausgangsstand (vor dem Sprach-Umbau, damals Zeichen für Zeichen = App) als Vergleich für Deutsch
  const basis = JSON.parse(lies('tools/i18n/umbau.json')).basis;
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'tour-alt-'));
  for (const f of DATEIEN) writeFileSync(path.join(tmp, f), execFileSync('git', ['-C', W, 'show', `${basis}:${TOUR}/${f}`], { encoding: 'utf8' }));
  const A = { st: await import(pathToFileURL(path.join(tmp, 'strassenTour.ts')).href), geo: await import(pathToFileURL(path.join(tmp, 'geo.ts')).href), gr: await import(pathToFileURL(path.join(tmp, 'tourGratis.ts')).href) };
  const N = { st: ST, geo: GEO, gr: GR };

  const eintraege = [
    { art: 'strasse', name: 'Schulgasse', status: 'offen' },
    { art: 'strasse', name: 'Hauptstraße', status: 'gefahren', beginn: '2026-12-13T05:07:00Z', ende: '2026-12-13T05:19:00Z' },
    { art: 'strasse', name: 'Kirchweg', status: 'teilweise', pct: 55, beginn: '2026-12-13T05:20:00Z', ende: '2026-12-13T05:25:00Z' },
    { art: 'strasse', name: 'Bachweg', status: 'ausgelassen' },
    { art: 'zusatz', name: 'Feldweg', beginn: '2026-12-13T05:30:00Z', ende: '2026-12-13T05:33:00Z', m: 320 },
    { art: 'anfahrt', beginn: '2026-12-13T05:00:00Z', ende: '2026-12-13T05:07:00Z', m: 1234 },
  ];
  const lauf = (x) => ({ id: 'l', routeId: 'r', ich: false, name: 'Mia', art: 'tour', gestartet: '2026-12-13T05:00:00Z', herzschlag: '2026-12-13T05:40:00Z', fertig: 3, gesamt: 7, status: 'laeuft', beendet: null, ...x });
  const LAEUFE = [lauf({}), lauf({ ich: true }), lauf({ name: null }), lauf({ art: 'frei', gesamt: 0 }), lauf({ status: 'unterbrochen' }), lauf({ status: 'fertig', beendet: '2026-12-13T06:10:00Z' }), lauf({ status: 'abgebrochen' }), lauf({ status: 'beendet_offen' }), lauf({ status: 'fertig', gesamt: 0 })];
  const alles = ({ st, geo, gr }) => JSON.stringify({
    beispiel: st.TOUR_NAME_BEISPIEL,
    ersatz: st.TOUR_NAME_ERSATZ,
    doppelt: st.tourNameDoppeltText('  Ring  '),
    vorschlag: [st.tourNameVorschlag(['Straße 3', 'Hauptstraße', 'Zusätzliche Straße 2', 'Ring']), st.tourNameVorschlag(['Straße 1', 'Straße 2'])],
    offen: [st.offeneZusatzSatz([{ von: 3600, bis: null, name: 'Feldweg' }], () => '06:00'), st.offeneZusatzSatz([{ von: 3600, bis: null }], () => '06:00')],
    abweichung: [st.abweichungSatz({ fehlend: ['A'], zusatz: [] }), st.abweichungSatz({ fehlend: ['A', 'B', 'C', 'D'], zusatz: ['X'] }), st.abweichungSatz({ fehlend: [], zusatz: ['X', 'Y'] })],
    neu: [st.neueTourName('Ring (neu 01.12.)', new Date(2026, 11, 13)), st.neueTourName('', new Date(2026, 0, 5)), st.neueTourName('Ring', new Date(2026, 11, 13))],
    status: { ...st.STATUS_TEXT },
    wort: [st.strassenWort(1), st.strassenWort(7)],
    fortschritt: [st.fortschrittText(3, 7, 42.5), st.fortschrittText(7, 7, 100)],
    kurz: st.tourKurz(3, '2,4 km'),
    notiz: st.tourNotizKurz(eintraege),
    uhr: st.uhr('2026-12-13T05:07:00Z'),
    laeufe: LAEUFE.map((l) => st.laufText(l)),
    doppel: [st.doppelstartText(LAEUFE[0]), st.doppelstartText(LAEUFE[2]), st.doppelstartText(LAEUFE[3])],
    heute: [st.heuteText({ performerName: ' Mia ', startedAt: '2026-12-13T05:00:00Z', endedAt: '2026-12-13T06:10:00Z', abschnitte: eintraege }), st.heuteText({ startedAt: '2026-12-13T05:00:00Z', endedAt: '2026-12-13T06:10:00Z', abschnitte: eintraege.slice(1, 2) })],
    zeilen: st.nachweisZeilen(eintraege),
    zeilenKm: st.nachweisZeilen([{ art: 'anfahrt', beginn: '2026-12-13T05:00:00Z', ende: '2026-12-13T05:07:00Z', m: 12345 }]),
    aufnahme: st.tourAusAufzeichnung(
      [[[48, 14, 0, 5], [48, 14.001, 10, 5], [48, 14.002, 20, 5], [48, 14.003, 30, 5], [48, 14.004, 40, 5]]],
      [{ von: 0, bis: 20 }, { von: 20, bis: null, name: 'Ring' }],
    ).abschnitte,
    lesen: [st.leseAbschnitte([{ von: 0, bis: 2 }, { von: 2, bis: 4, name: 'Ring' }], 10), st.leseNachweisAbschnitte([{ art: 'strasse', nr: 1, status: 'gefahren' }, { art: 'zusatz', beginn: '2026-12-13T05:30:00Z', ende: '2026-12-13T05:33:00Z', m: 9 }])],
    geo: [geo.fmtDistance(850), geo.fmtDistance(2449), geo.fmtDistance(12345), geo.fmtDistance(null), geo.fmtDuration(45000), geo.fmtDuration(720000), geo.fmtDuration(3900000)],
    gratis: gr.tourStrassenGrenzeText(3),
  });

  const aDe = alles(A);
  const nDe = alles(N);
  check('Deutsch: alle Texte der Kopie Zeichen für Zeichen wie die Kopie im Ausgangsstand', aDe === nDe, (() => { const a = JSON.parse(aDe), n = JSON.parse(nDe); return Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(n[k])).map((k) => `${k}: ${JSON.stringify(n[k]).slice(0, 160)} ≠ ${JSON.stringify(a[k]).slice(0, 160)}`); })());
  check('… nicht leer (Stichprobe)', /Straßen-Tour: 1 von 4 Straßen gefahren; Schulgasse \(nicht gefahren\)/.test(nDe) && nDe.includes('zusätzlich, vom Fahrer markiert · 320 m') && nDe.includes('Gratis: bis zu 3 Straßen je Tour.'), nDe.slice(0, 300));

  // jede Sprache: Texte aus dem Wörterbuch; gespeicherte Werte deutsch; Sprachwechsel zurück = wieder genau Deutsch
  const DEUTSCH_WORT = /Straße|gefahren|zusätzlich|Fertig|Läuft|Unterbrochen|Abgebrochen|Anfahrt|Jemand aus dem Team|\bUhr\b|Sek\.|Std\./;
  const falsch = [];
  const gespeichert = [];
  for (const s of SPRACHEN) {
    auf(s);
    const w = WB[s];
    const n = JSON.parse(alles(N));
    const k = (key) => w[`wd.aussendienst.tour.${key}`];
    if (n.status.offen !== k('strassenTour.nichtGefahren2') || n.status.gefahren !== k('strassenTour.gefahren') || n.status.ausgelassen !== k('strassenTour.nichtGeraeumtAngabeFahrer')) falsch.push(`${s}: Status ${JSON.stringify(n.status)}`);
    if (n.beispiel !== 'z. B. Oberes Gemeindeviertel') falsch.push(`${s}: TOUR_NAME_BEISPIEL ist Konstante beim Laden (wie die App) – ${n.beispiel}`);
    const anzeige = [n.doppelt, ...n.offen, ...n.abweichung, ...n.wort, ...n.fortschritt, n.kurz, ...n.laeufe, ...n.doppel, ...n.heute, ...n.zeilen.map((z) => `${z.titel === 'Feldweg' || z.titel === 'Hauptstraße' || z.titel === 'Kirchweg' || z.titel === 'Schulgasse' || z.titel === 'Bachweg' ? '' : z.titel} ${z.text}`), ...n.geo.slice(4), n.gratis];
    const rest = anzeige.filter((x) => DEUTSCH_WORT.test(String(x).replace(/Mia|Feldweg|Hauptstraße|Kirchweg|Schulgasse|Bachweg|\bRing\b/g, '')));
    if (rest.length) falsch.push(`${s}: deutsche Reste ${JSON.stringify(rest.slice(0, 3))}`);
    if (n.gratis !== k('tourGratis.gratisBisZuStrassen').replace('{{max}}', '3')) falsch.push(`${s}: Gratis-Grenze ${n.gratis}`);
    if (JSON.stringify(n.aufnahme?.map((a) => a.name)) !== JSON.stringify([k('strassenTour.strasse2').replace('{{nr}}', '1'), 'Ring'])) falsch.push(`${s}: Aufnahme ${JSON.stringify(n.aufnahme)}`);
    if (!n.fortschritt[0].includes(w['wd.aussendienst.tour.strassenTour.prozent'].replace('{{pct}}', (42.5).toLocaleString(K.gebiet('de-DE'))))) falsch.push(`${s}: Prozent ${n.fortschritt[0]}`);
    // gespeichert (Grundsatz A3/A6/A8): Ersatznamen, „(neu …)“, Tour-Notiz in deutsch(…)
    const notiz = K.deutsch(() => ST.tourNotizKurz(eintraege));
    if (n.ersatz !== 'Neue Straßen-Tour') gespeichert.push(`${s}: Ersatzname ${n.ersatz}`);
    if (notiz !== JSON.parse(aDe).notiz) gespeichert.push(`${s}: Notiz ${notiz}`);
    if (JSON.stringify(n.neu) !== JSON.stringify(JSON.parse(aDe).neu)) gespeichert.push(`${s}: neu ${JSON.stringify(n.neu)}`);
    if (JSON.stringify(n.lesen) !== JSON.stringify(JSON.parse(aDe).lesen)) gespeichert.push(`${s}: Ersatznamen beim Lesen ${JSON.stringify(n.lesen).slice(0, 120)}`);
  }
  auf('de');
  check(`${SPRACHEN.length} Sprachen: Status, Läufe, Abweichung, Nachweis-Zeilen, Gratis-Grenze, Prozent aus dem Wörterbuch, keine deutschen Reste`, falsch.length === 0, falsch);
  check('… gespeicherte Werte bleiben deutsch (Tour-Notiz in deutsch(…), Ersatzname, „(neu …)“, Ersatznamen beim Lesen)', gespeichert.length === 0, gespeichert);
  check('… zurück auf Deutsch: wieder Zeichen für Zeichen wie die alte Kopie', alles(N) === aDe);
  auf('fr');
  const fr = JSON.parse(alles(N));
  check('Platzhalter-Namen aller Sprachen erkannt (fr: „Rue 3“, hu: „2. utca“ fließen nicht in den Namensvorschlag)', ST.tourNameVorschlag(['Rue 3', 'Hauptstraße', '2. utca']) === 'Hauptstraße' && fr.vorschlag[0] === 'Hauptstraße – Ring', fr.vorschlag);
  check('Zusatz „(neu …)“ aller Sprachen erkannt, neuer Zusatz deutsch (gespeichert)', ST.neueTourName('Ring (créée le 01/12)', new Date(2026, 11, 13)) === 'Ring (neu 13.12.)' && ST.neueTourName('Ring (new 01/12)', new Date(2026, 11, 13)) === 'Ring (neu 13.12.)', [ST.neueTourName('Ring (créée le 01/12)', new Date(2026, 11, 13))]);
  check('TourTexte: Muster wie die App (Platzhalter je Sprache mit und ohne Zahl)', TT.platzhalterMuster('{{n}}. utca').test('3. utca') && TT.platzhalterMuster('{{n}}. utca').test('utca') && TT.platzhalterMuster('Rue {{n}}').test('rue 12') && !TT.platzhalterMuster('Rue {{n}}').test('Rue de la Paix'));
  const woerter = (sp) => (auf(sp), [1, 2, 5, 7, 22].map((n) => ST.strassenWort(n)).join(' · '));
  const W3 = { en: woerter('en'), pl: woerter('pl'), hu: woerter('hu'), fi: woerter('fi') };
  check('Straßen-Zahl mit den Mehrzahl-Formen der Sprache (en klein, pl 2/22 „ulice“ 5/7 „ulic“, hu/fi wie die App)',
    W3.en === '1 street · 2 streets · 5 streets · 7 streets · 22 streets' && W3.pl === '1 ulica · 2 ulice · 5 ulic · 7 ulic · 22 ulice' && W3.hu === '1 utca · 2 utca · 5 utca · 7 utca · 22 utca' && W3.fi === '1 katu · 2 katua · 5 katua · 7 katua · 22 katua', W3);
  auf('de');
  check('Quelltext: Fahr-Ansicht und Tour-Editor laden tourTexte.ts; backend.ts speichert die Notiz in deutsch(…)', lies('src/winterdex/aussendienst/StreckeFahren.tsx').includes("import './tourTexte';") && lies('src/winterdex/pages/TourEditor.tsx').includes("import '../aussendienst/tourTexte';") && lies('src/winterdex/einsatz/backend.ts').includes('deutsch(() => tourNotizKurz('));
  rmSync(tmp, { recursive: true, force: true });
}

console.log(`\n${ok} ok, ${fail} Fehler`);
if (fail) process.exit(1);
