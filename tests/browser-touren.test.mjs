// WinterDex Straßen-Tour fahren im Browser (Außendienst, 14.12.2026) — gleiche Rechnung wie die App: die Dateien unter
// src/winterdex/aussendienst/tour/ sind Kopien von mobile/src/lib (strassenTour.ts, geo.ts, tourGratis.ts).
// Erfundene Fahrt in Musterstadt, keine Kundendaten.
//   [1] Kopien gleich der App (nur wenn ein WinterDex-Ordner da ist: WINTERDEX_LIB=…/mobile/src/lib, sonst übersprungen)
//   [2] Tour rechnen wie beim Fahren: Live-Stand Stück für Stück = auf einmal; Streu-Schalter „Nur durchfahren“ und
//       „Ja, ich streue“; Abschluss mit „nicht geräumt“; Straßenliste für den Nachweis
//   [3] Senden: Straßenliste geht mit; Datenbank ohne Spalte → Kurzfassung in der Notiz, ohne Liste nochmal
//   [4] Quelltext: Schalter-Texte wie die App, Sicherung mit Tour-Stand, Speichern mit Straßenliste; Linie einer Tour
//       neu aufnehmen nur in der App (sonst nähme der Server ihr die Straßen); Liste nennt Straßen-Touren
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

// ---------------------------------------------------------------------------------------------- [1] gleich der App
console.log('\n[1] Kopien gleich der App');
{
  const kandidaten = [process.env.WINTERDEX_LIB, path.join(here, '..', '..', 'WinterDex', 'mobile', 'src', 'lib')].filter(Boolean);
  const lib = kandidaten.find((d) => DATEIEN.every((f) => existsSync(path.join(d, f))));
  if (!lib) console.log('  (übersprungen: kein WinterDex-Ordner mit den Tour-Dateien — WINTERDEX_LIB setzen)');
  else
    for (const f of DATEIEN) {
      const app = readFileSync(path.join(lib, f), 'utf8').replace(/\r\n/g, '\n');
      check(`${f} gleich mobile/src/lib/${f}`, app === lies(`${TOUR}/${f}`));
    }
  // Die Kopien hängen an nichts aus dem Dashboard (sonst wären sie keine Kopien mehr)
  const t = lies(`${TOUR}/strassenTour.ts`);
  const imp = [...t.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]);
  check('strassenTour.ts importiert nur ./geo', imp.length === 1 && imp[0] === './geo', imp);
  check('geo.ts importiert nichts', !/^import /m.test(lies(`${TOUR}/geo.ts`)));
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

console.log(`\n${ok} ok, ${fail} Fehler`);
if (fail) process.exit(1);
