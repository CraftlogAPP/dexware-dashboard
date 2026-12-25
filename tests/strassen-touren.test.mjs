// WinterDex Touren (12.12.2026) im Dashboard — Lese-Seite (src/winterdex/strassenTour.ts), Bericht (routeReport.ts tourBlock)
// und Quelltext-Wächter der Seiten. Der Server rechnet und versiegelt die Straßenliste (WinterDex NACHTRAG-TOUREN-2026-12-12);
// das Dashboard liest nur. Erfundene Beispiele, keine Kundendaten.
//   [1] Straßen einer Vorlage lesen (Regeln wie Server/App), Anfahrt-Stücke
//   [2] Straßenliste eines Nachweises lesen: Kaputtes fällt weg, Status ergänzt
//   [3] Zeilen: chronologisch, Anfahrt grau, nicht gefahrene am Ende
//   [4] „Läuft gerade“: Antwort lesen, Texte in der Zone des Betriebs
//   [5] Bericht: Tour-Nachweis mit Straßenliste; alte Fahrt unverändert; Fahrtenbuch mit g/n
//   [6] Quelltext: Spalten nur mit Nachtrag, RPC ohne Fehler, Seiten zeigen Liste/Stand
//
//   Aufruf:  node tests/strassen-touren.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
const J = (x) => JSON.stringify(x);

const T = await web('src/winterdex/strassenTour.ts');
const RR = await web('src/winterdex/routeReport.ts');
const D = await web('src/winterdex/einsatz/demoFahrt.ts');
const W = 'Europe/Vienna';
const orgAT = { id: 'o', name: 'Bauhof Musterstadt', land: 'AT', address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z' };

console.log('\n[1] Straßen einer Vorlage');
{
  const ab = T.leseAbschnitte([{ name: ' Haupt\u0007straße  ', von: 2, bis: 5 }, { von: 5, bis: 9 }], 12);
  check('gelesen, Name gesäubert, fehlender Name → „Straße 2“', J(ab) === J([{ name: 'Haupt straße', von: 2, bis: 5 }, { name: 'Straße 2', von: 5, bis: 9 }]), ab);
  check('ungültig → null (alte Strecke)', [
    T.leseAbschnitte([], 10),
    T.leseAbschnitte([{ von: 3, bis: 2 }], 10),
    T.leseAbschnitte([{ von: 0, bis: 10 }], 10),
    T.leseAbschnitte([{ von: 0, bis: 5 }, { von: 4, bis: 8 }], 10),
    T.leseAbschnitte([{ von: 1.5, bis: 4 }], 10),
    T.leseAbschnitte('x', 10),
  ].every((x) => x === null));
  const pfad = Array.from({ length: 10 }, (_, i) => [48 + i / 1000, 16]);
  const an = T.anfahrtPfade(pfad, [{ name: 'A', von: 2, bis: 4 }, { name: 'B', von: 6, bis: 8 }]);
  check('Anfahrt: vor, zwischen und nach den Straßen', J(an.map((s) => [s.length, s[0][0]])) === J([[3, 48], [3, 48.004], [2, 48.008]]), an.map((s) => s.length));
  check('Straße = Teilpfad inklusive Rand', T.abschnittPfad(pfad, { name: 'A', von: 2, bis: 4 }).length === 3);
}

const START = '2026-12-12T04:30:00.000Z'; // 05:30 Wien
const iso = (s) => new Date(Date.parse(START) + s * 1000).toISOString();
const LISTE = [
  { art: 'strasse', nr: 0, name: 'Hauptstraße', status: 'gefahren', beginn: iso(120), ende: iso(400), pct: 100, befahrungen: 1 },
  { art: 'strasse', nr: 1, name: 'Schulgasse', status: 'offen', pct: 0, befahrungen: 0 },
  { art: 'strasse', nr: 2, name: 'Feldweg', status: 'teilweise', beginn: iso(500), ende: iso(600), pct: 55.5, befahrungen: 1 },
  { art: 'zusatz', name: 'Gewerbestraße', beginn: iso(420), ende: iso(480), m: 320 },
  { art: 'anfahrt', beginn: iso(0), ende: iso(120), m: 1250 },
  { art: 'anfahrt', beginn: iso(400), ende: iso(420), m: 90 },
];

console.log('\n[2] Straßenliste eines Nachweises');
{
  check('hin und zurück gleich', J(T.leseNachweisAbschnitte(JSON.parse(J(LISTE)))) === J(LISTE));
  const k = T.leseNachweisAbschnitte([null, 5, { art: 'strasse' }, { art: 'anfahrt', beginn: 'x', ende: 'y' }, { art: 'strasse', nr: 3, pct: 90, befahrungen: 1 }]);
  check('Kaputtes fällt weg, Status aus % ergänzt, Name „Straße 4“', k && k.length === 1 && k[0].status === 'gefahren' && k[0].name === 'Straße 4', k);
  check('nichts → null (alte Fahrt)', T.leseNachweisAbschnitte(null) === null && T.leseNachweisAbschnitte([]) === null);
  check('Zahlen: 1 von 3 gefahren', J(T.nachweisZahlen(LISTE)) === J({ gefahren: 1, gesamt: 3 }) && T.nachweisZahlen(null) === null);
}

console.log('\n[3] Zeilen');
{
  const z = T.nachweisZeilen(LISTE);
  check('Reihenfolge: Anfahrt, Hauptstraße, Anfahrt, Zusatz, Feldweg, dann nicht gefahren',
    J(z.map((x) => x.titel)) === J(['Anfahrt', 'Hauptstraße', 'Anfahrt', 'Gewerbestraße', 'Feldweg', 'Schulgasse']), z.map((x) => x.titel));
  check('Anfahrt grau mit Länge', z[0].grau && z[0].text === 'zählt nicht · 1,3 km' && z[2].text === 'zählt nicht · 90 m', z[0]);
  check('teilweise mit %, nicht gefahren ohne Zeit', z[4].pct === 55.5 && !z[5].beginn && z[5].text === 'nicht gefahren');
  check('zusätzlich: „vom Fahrer markiert“ mit Länge (wie die App)', z[3].text === 'zusätzlich, vom Fahrer markiert · 320 m' && !z[3].grau);
}

console.log('\n[4] Läuft gerade');
{
  const l = T.leseTourLaeufe([
    { id: 'a', route_id: 'r', ich: false, name: 'Mathias', art: 'tour', gestartet: '2026-12-12T04:34:00Z', herzschlag: '2026-12-12T04:50:00Z', fertig: 3, gesamt: 7, status: 'laeuft' },
    { id: 'b', art: 'frei', gestartet: '2026-12-12T05:00:00Z', status: 'unterbrochen' },
    { id: 7 },
    null,
  ]);
  check('Unbrauchbares fällt weg', l.length === 2 && T.leseTourLaeufe('x').length === 0);
  check('„Läuft gerade – Mathias seit 05:34 Uhr, 3 von 7 Straßen“ (Zone Wien)', T.laufText(l[0], W) === 'Läuft gerade – Mathias seit 05:34 Uhr, 3 von 7 Straßen', T.laufText(l[0], W));
  check('unterbrochen, ohne Namen', T.laufText(l[1], W) === 'Unterbrochen – Jemand aus dem Team, zuletzt 06:00 Uhr', T.laufText(l[1], W));
  const bo = T.leseTourLaeufe([{ id: 'c', route_id: 'r', name: 'Mathias', art: 'tour', gestartet: '2026-12-12T04:34:00Z', beendet: '2026-12-12T05:20:00Z', fertig: 3, gesamt: 7, status: 'beendet_offen' }])[0];
  check('automatisch beendet, nicht gespeichert → „Beendet (nicht gespeichert) – Mathias, 05:34–06:20 Uhr, 3 von 7 Straßen“', T.laufText(bo, W) === 'Beendet (nicht gespeichert) – Mathias, 05:34–06:20 Uhr, 3 von 7 Straßen', T.laufText(bo, W));
}

console.log('\n[5] Bericht');
{
  const basis = D.demoRun('demo-bauhof');
  const t0 = Date.parse(basis.started_at);
  const i2 = (s) => new Date(t0 + s * 1000).toISOString();
  const run = {
    ...basis,
    route_name: 'Morgenrunde Nord',
    abschnitte: [
      { art: 'strasse', nr: 0, name: 'Hauptstraße', status: 'gefahren', beginn: i2(60), ende: i2(240), pct: 100, befahrungen: 1 },
      { art: 'strasse', nr: 1, name: 'Schulgasse <b>', status: 'offen', pct: 0, befahrungen: 0 },
      { art: 'anfahrt', beginn: i2(0), ende: i2(60), m: 450 },
    ],
  };
  const h = RR.buildRunHtml(orgAT, run, W);
  check('Straßen-Tour – Nachweis: Titel, „1 von 2 Straßen gefahren“, Abdeckung der Straßen', h.includes('<h1>Straßen-Tour – Nachweis Winterdienst</h1>') && h.includes('<b>1 von 2</b><span>Straßen gefahren') && (!basis.planned_path || h.includes('der Straßen abgedeckt')));
  check('… Anfahrt grau mit Uhrzeit vor der Hauptstraße', /<tr class="grau"><td>\d\d:\d\d–\d\d:\d\d<\/td><td>↔<\/td><td>Anfahrt<\/td><td>zählt nicht · 450 m/.test(h) && h.indexOf('>Anfahrt<') < h.indexOf('>Hauptstraße<'));
  check('… nicht gefahren rot, ohne Zeit, Name escaped', /<tr class="warn"><td>—<\/td><td>✗<\/td><td>Schulgasse &lt;b&gt;<\/td><td>nicht gefahren/.test(h));
  const alt = RR.buildRunHtml(orgAT, basis, W);
  check('alte Fahrt: „Strecken-Nachweis“ ohne Straßenliste', alt.includes('<h1>Strecken-Nachweis Winterdienst</h1>') && !alt.includes('Straßen der Tour'));
  // Prüfbericht 12.12. Punkt 11: Fußnote + Skizze (Straßen als Vorlage, Anfahrt gestrichelt; von/bis vom Server)
  check('… Fußnote: „per GPS ermittelt oder vom Betrieb vergeben“, „+ = zusätzliche Straße, vom Fahrer markiert“', h.includes('per GPS ermittelt oder vom Betrieb vergeben') && h.includes('+ = zusätzliche Straße, vom Fahrer markiert'));
  const bv = D.demoRun('demo-vorlage');
  const nP = bv?.planned_path?.length ?? 0;
  const tourV = { ...bv, abschnitte: run.abschnitte };
  const mitBereich = { ...tourV, abschnitte: run.abschnitte.map((a) => (a.art !== 'strasse' ? a : a.nr === 0 ? { ...a, von: 0, bis: Math.floor(nP / 3) } : { ...a, von: Math.floor((2 * nP) / 3), bis: nP - 1 })) };
  const sk = RR.buildRunHtml(orgAT, mitBereich, W);
  const ohne = RR.buildRunHtml(orgAT, tourV, W);
  check('Skizze einer Tour: 2 Straßen breit, Anfahrt gestrichelt, Legende „Straßen der Tour“ + „Anfahrt (zählt nicht)“', nP >= 6 && (sk.match(/stroke-width="10"/g) || []).length === 2 && /stroke-width="3" stroke-dasharray="6 6"/.test(sk) && sk.includes('■</span> Straßen der Tour') && sk.includes('┄</span> Anfahrt (zählt nicht)'), nP);
  check('… ohne Bereich (alte Angabe) → ganze Linie als Vorlage wie bisher', (ohne.match(/stroke-width="10"/g) || []).length === 1 && ohne.includes('■</span> Strecken-Vorlage'));
  const route = { id: 'r', org_id: 'o', name: 'Morgenrunde Nord', notes: null, length_m: 2400, source: 'recorded', property_ids: [], active: true, created_at: basis.started_at, path: null,
    abschnitte: [{ name: 'Hauptstraße', von: 0, bis: 3 }, { name: 'Schulgasse', von: 5, bis: 9 }] };
  const log = RR.buildRouteLogHtml(orgAT, route, [run, basis], 'Dezember 2026', { timeZone: W });
  check('Fahrtenbuch: „— Straßen-Tour“, Straßen genannt, g/n je Fahrt, alte Fahrt nur %', log.includes('Fahrtenbuch Winterdienst — Straßen-Tour') && log.includes('2 Straßen (Hauptstraße, Schulgasse)') &&
    log.includes('<b>1/2 Straßen</b>'));
}

console.log('\n[6] Quelltext');
{
  const r = lies('src/winterdex/routes.ts');
  check('Spalten „abschnitte“ nur, wenn es sie gibt (ohne Nachtrag alles wie bisher)', /columnExists\(sb, 'route', 'abschnitte'\)/.test(r) && /columnExists\(sb, 'route_run', 'abschnitte'\)/.test(r));
  check('„Läuft gerade“: RPC tour_lauf_stand, nie ein Fehler', /sb\.rpc\('tour_lauf_stand', \{ p_org: org \}\)/.test(r) && /return res\.error \? \[\] : leseTourLaeufe/.test(r));
  check('route_run nie update/upsert', !/from\('route_run'\)\s*\.(update|upsert|insert)/.test(r));
  // Datenverkehr: Straßenlisten nie in den Listen, die alle 30 s neu laden — nur heutige Fahrten bzw. beim Fahrtenbuch-PDF
  const listen = r.slice(r.indexOf('export async function fetchRuns'), r.indexOf('export async function fetchRun('));
  check('Listen (fetchRuns/fetchRecentRuns) laden keine Straßenlisten', !/abschnitte'/.test(listen.replace(/export async function fetchRunAbschnitte[\s\S]*?\n}\n/, '')), listen.length);
  check('Straßenlisten nur gezielt: heute (Strecken-Seite) und beim Fahrtenbuch-PDF', /mitHeutigenStrassen\(client, recent, \(r\) => localDay\(r\.started_at\) === heute\)/.test(lies('src/winterdex/pages/Routes.tsx')) &&
    /fetchRunAbschnitte\(sb, heuteIds\)/.test(r) &&
    /fetchRunAbschnitte\(client, runs\.map/.test(lies('src/winterdex/pages/RouteDetail.tsx')));
  const rs = lies('src/winterdex/pages/Routes.tsx');
  check('Strecken-Seite: „Läuft gerade“ + Tour mit Straßenzahl + heute g/n', /Läuft gerade/.test(rs) && /laufText\(l, tz\)/.test(rs) && /Tour · \$\{strassenWort\(strassen\)\}/.test(rs) && /\bstand\.g\b/.test(rs));
  const rd = lies('src/winterdex/pages/RunDetail.tsx');
  check('Fahrt-Seite: Straßenliste mit Anfahrt grau', /nachweisZeilen\(run\.abschnitte\)/.test(rd) && /Straßen der Tour/.test(rd) && /z\.grau/.test(rd));
  check('Tour-Seite: Straßen in Reihenfolge', /Straßen der Tour/.test(lies('src/winterdex/pages/RouteDetail.tsx')));
  check('Strecken-Seite: automatisch beendet, nicht gespeichert, steht mit Hinweis dabei', /l\.status === 'beendet_offen'\)/.test(rs) && /nicht gespeichert<\/span>/.test(rs));
  const kb = lies('src/winterdex/kartenBild.ts');
  check('Kartenbild (Einzel + Fahrtenbuch): Straßen als Vorlage, Anfahrt gestrichelt', /inhalt\.teile\?\.plans\.length/.test(kb) && /ctx\.setLineDash\(\[6, 6\]\)/.test(kb) && /ctx\.setLineDash\(\[\]\)/.test(kb) &&
    /teile: tourTeileAusNachweis\(run\.planned_path, run\.abschnitte\)/.test(lies('src/winterdex/routeReport.ts')) && /teile: route\.path && route\.path\.length >= 2 && route\.abschnitte\?\.length/.test(lies('src/winterdex/routeReport.ts')));
  check('Objekt-Tour (tour.ts) unangetastet getrennt', /export function nachTour|export const nachTour/.test(lies('src/winterdex/tour.ts')) && !/strassenTour/.test(lies('src/winterdex/tour.ts')));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
