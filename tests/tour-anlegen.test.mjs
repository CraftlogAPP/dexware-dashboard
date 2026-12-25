// Straßen-Tour im Büro auf der Karte anlegen (14.12.2026) — erfundenes Wegenetz in Musterstadt, keine Kundendaten.
//   [1] Wegenetz lesen (Overpass-Antwort), Gehsteige/Baustellen wie der Server weglassen
//   [2] Einrasten und Verbinden entlang der Straßen (kürzester Weg), Namensvorschlag
//   [3] Abfrage und Laden: Kacheln/Filter wie der Server, Dienste der Reihe nach, eine Abfrage gleichzeitig, Pause nach Störung,
//       „duplicate_query“ abwarten, Pakete zu 4 Kacheln (Mitte zuerst), Klick überholt das Vorladen
//   [4] Neue Tour bauen: Format wie die App, gemeinsame Ecke, Anfahrt entlang der Straße — und mit der Rechnung der App
//       abgefahren: alle Straßen gefahren bzw. die ausgelassene offen
//   [5] Bearbeiten: unverändert gespeichert = Linie und Straßen bit-gleich; Weg vor/nach/zwischen den Straßen bleibt,
//       solange die Nachbarn bleiben; alte Strecke ohne Straßenliste = eine Straße
//   [6] Quelltext: Seite nur für Inhaber/Verwalter, Adressen, Speichern im App-Format, Dienste wie der Server
//
//   Aufruf:  node tests/tour-anlegen.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
//            WINTERDEX_BACKEND=…/WinterDex/backend/src/strassen  → vergleicht Filter/Kacheln/Dienste mit dem Server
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

const N = await web('src/winterdex/tourEditor/strassenNetz.ts');
const B = await web('src/winterdex/tourEditor/tourBau.ts');
const T = await web('src/winterdex/aussendienst/tour/strassenTour.ts');
const S = await web('src/winterdex/strassenTour.ts');

// Musterstadt (lat 48,0 / lng 14,0): Hauptstraße nach Osten, Schulgasse nach Norden, Kirchweg oben nach Osten, ein Feldweg
// ohne Namen verbindet die Ostenden. Dazu ein Gehsteig und eine Baustelle (dürfen nicht zählen) und ein Weg weit weg.
const weg = (id, tags, punkte) => ({
  type: 'way',
  id,
  nodes: punkte.map((p) => p[0]),
  geometry: punkte.map((p) => ({ lat: p[1], lon: p[2] })),
  tags,
});
const H = [1, 2, 3, 4, 5, 6, 7].map((n, i) => [n, 48.0, +(14 + i * 0.001).toFixed(4)]);
const SG = [[4, 48.0, 14.003], [11, 48.001, 14.003], [12, 48.002, 14.003], [13, 48.003, 14.003]];
const KW = [[13, 48.003, 14.003], [21, 48.003, 14.004], [22, 48.003, 14.005], [23, 48.003, 14.006]];
const FW = [[7, 48.0, 14.006], [31, 48.001, 14.006], [32, 48.002, 14.006], [23, 48.003, 14.006]];
const antwort = {
  version: 0.6,
  elements: [
    weg(100, { highway: 'residential', name: 'Hauptstraße' }, H),
    weg(101, { highway: 'residential', name: 'Schulgasse' }, SG),
    weg(102, { highway: 'residential', name: 'Kirchweg' }, KW),
    weg(103, { highway: 'track' }, FW),
    weg(104, { highway: 'footway', footway: 'sidewalk', name: 'Hauptstraße' }, [[41, 48.00005, 14.0], [42, 48.00005, 14.006]]),
    weg(105, { highway: 'construction', name: 'Neubaustraße' }, [[51, 48.0015, 14.0], [52, 48.0015, 14.002]]),
    weg(106, { highway: 'service', area: 'yes' }, [[61, 48.0005, 14.0005], [62, 48.0005, 14.001], [63, 48.0008, 14.001], [61, 48.0005, 14.0005]]),
    weg(107, { highway: 'residential', name: 'Fernweg' }, [[71, 48.05, 14.05], [72, 48.05, 14.051]]),
    { type: 'node', id: 999, lat: 48, lon: 14 },
  ],
};

// ---------------------------------------------------------------------------------------------- [1] lesen
console.log('\n[1] Wegenetz lesen');
const wege = N.leseOverpass(antwort);
check('5 Wege (ohne Gehsteig, Baustelle, Fläche)', wege?.length === 5, wege?.map((w) => w.id));
check('Feldweg ohne Namen → name null', wege?.find((w) => w.id === 103)?.name === null);
check('Fehlermeldung von Overpass → null', N.leseOverpass({ elements: [], remark: 'runtime error: Query timed out' }) === null);
check('kaputte Antwort → null', N.leseOverpass('<html>') === null && N.leseOverpass(null) === null);
const netz = new N.StrassenNetz();
check('hinzu: 5 neue Wege', netz.hinzu(wege) === 5);
check('hinzu doppelt (Nachbar-Kachel): 0 neue', netz.hinzu(wege) === 0 && netz.anzahlWege === 5);

// ---------------------------------------------------------------------------------------------- [2] einrasten, verbinden
console.log('\n[2] Einrasten und Verbinden');
const nahe = (a, b, m = 0.5) => N.abstandM(a, b) <= m;
{
  const f = netz.fangen([48.00009, 14.0015], 25);
  check('Klick 10 m neben der Hauptstraße rastet auf ihr ein', f && nahe(f.punkt, [48.0, 14.0015]) && Math.abs(f.abstand - 10) < 0.5, f);
  check('60 m daneben (Grenze 25 m) → kein Einrasten', netz.fangen([48.00054, 14.0015], 25) === null);
  check('Gehsteig zählt nicht (rastet auf der Fahrbahn ein)', nahe(netz.fangen([48.00006, 14.0045], 25).punkt, [48.0, 14.0045]));
}
{
  // West auf der Hauptstraße → Mitte der Schulgasse: um die Ecke (Knoten 4)
  const a = netz.fangen([48.0, 14.0005], 10);
  const b = netz.fangen([48.0015, 14.003], 10);
  const w = netz.verbinden(a, b);
  const m = B.streckeM(w.punkte);
  check('Weg folgt der Straße um die Ecke', w && w.punkte.some((p) => nahe(p, [48.0, 14.003])) && Math.abs(m - (0.0025 * 111320 * Math.cos((48 * Math.PI) / 180) + 0.0015 * 110574)) < 3, { m });
  const hs = w.meterJeName.get('Hauptstraße') ?? 0;
  const sg = w.meterJeName.get('Schulgasse') ?? 0;
  check('Meter je Name: Hauptstraße ~186 m, Schulgasse ~166 m', Math.abs(hs - 186.2) < 3 && Math.abs(sg - 165.9) < 3, { hs, sg });
  check('Namensvorschlag = Name mit den meisten Metern', N.nameVorschlag(w.meterJeName, m) === 'Hauptstraße');
  check('kein Vorschlag, wenn kein Name ≥ 40 % trägt', N.nameVorschlag(new Map([['A', 30], ['B', 30]]), 100) === null);
}
{
  // Ostende Hauptstraße → Ostende Kirchweg: über den Feldweg (kürzer als über die Schulgasse)
  const w = netz.verbinden(netz.fangen([48.0, 14.0058], 10), netz.fangen([48.003, 14.0058], 10));
  check('kürzester Weg: über den Feldweg', w && w.punkte.some((p) => nahe(p, [48.001, 14.006])) && !w.punkte.some((p) => nahe(p, [48.001, 14.003])));
  check('Feldweg ohne Namen → nicht im Namensvorschlag', w && !w.meterJeName.has('null') && [...w.meterJeName.keys()].every((k) => k === 'Hauptstraße' || k === 'Kirchweg'), [...(w?.meterJeName.keys() ?? [])]);
}
{
  const w = netz.verbinden(netz.fangen([48.0, 14.0012], 10), netz.fangen([48.0, 14.0018], 10));
  check('gleiches Teilstück → direkt (2 Punkte)', w?.punkte.length === 2);
  check('Fernweg nicht verbunden → null (Aufrufer verbindet gerade)', netz.verbinden(netz.fangen([48.0, 14.001], 10), netz.fangen([48.05, 14.0505], 10)) === null);
  // Radweg ohne Namen 8 m neben der Hauptstraße → Name der Straße daneben
  const rad = new N.StrassenNetz();
  rad.hinzu(N.leseOverpass({ elements: [weg(200, { highway: 'residential', name: 'Hauptstraße' }, H), weg(201, { highway: 'cycleway' }, [[81, 48.00007, 14.0], [82, 48.00007, 14.006]])] }));
  const rw = rad.verbinden(rad.fangen([48.0001, 14.001], 5), rad.fangen([48.0001, 14.004], 5));
  check('Radweg ohne Namen: kein Name aus dem Weg selbst', rw && N.nameVorschlag(rw.meterJeName, B.streckeM(rw.punkte)) === null);
  check('… aber Name der Straße daneben (nameNahe)', rad.nameNahe(rw.punkte) === 'Hauptstraße');
  check('nameNahe: weit weg (> 20 m) → null', rad.nameNahe([[48.001, 14.001], [48.001, 14.004]]) === null);
  // Inselstück: Radweg ohne Anschluss 10 m neben der Schulgasse (kommt in OSM vor) — Ausweiche übers zusammenhängende Netz
  const insel = new N.StrassenNetz();
  const viele = Array.from({ length: 20 }, (_, i) => [900 + i, 48.0, +(14 + i * 0.0003).toFixed(4)]);
  insel.hinzu(N.leseOverpass({ elements: [weg(300, { highway: 'residential', name: 'Hauptstraße' }, viele), weg(301, { highway: 'residential', name: 'Schulgasse' }, [[909, 48.0, 14.0027], [1911, 48.001, 14.0027], [1912, 48.002, 14.0027]]), weg(302, { highway: 'cycleway' }, [[95, 48.0005, 14.00283], [96, 48.0019, 14.00283]])] }));
  const fi = insel.fangen([48.0019, 14.00283], 3);
  const fh = insel.fangen([48.0, 14.0003], 3);
  check('Inselstück: Teilgröße 2, Netz 22', insel.teilGroesse(95) === 2 && insel.teilGroesse(900) === 22, [insel.teilGroesse(95), insel.teilGroesse(900)]);
  check('Inselstück: direkter Weg ins Netz → null', insel.verbinden(fi, fh) === null);
  const vp = insel.verbindenPunkte([48.0019, 14.00283], [48.0, 14.0003], fi, fh);
  check('… Ausweiche: über die Schulgasse (≤ 25 m daneben) zur Hauptstraße', vp && vp.punkte.some((p) => nahe(p, [48.0, 14.0027])) && nahe(vp.punkte[0], [48.0019, 14.00283]) && nahe(vp.punkte.at(-1), [48.0, 14.0003]), vp?.punkte);
  check('… gleiche Einrast-Stellen auf verbundenem Netz: unverändert der direkte Weg', insel.verbindenPunkte([48.0, 14.0003], [48.001, 14.0027], fh, insel.fangen([48.001, 14.0027], 3))?.punkte.length === insel.verbinden(fh, insel.fangen([48.001, 14.0027], 3))?.punkte.length);
  check('glatt: doppelte Punkte (< 0,3 m) weg, 1 m bleibt', N.glatt([[48, 14], [48, 14], [48.000001, 14], [48.00001, 14], [48.001, 14]]).length === 3);
}

// ---------------------------------------------------------------------------------------------- [3] Abfrage und Laden
console.log('\n[3] Abfrage und Laden');
{
  check('zellenUm: Klick mitten in einer Kachel → nur diese', N.zellenUm(48.0025, 14.00375).length === 1);
  check('zellenUm: Klick an einer Kachel-Ecke → 4 Kacheln', N.zellenUm(48.0050001, 14.0025001).length === 4);
  const z = N.zellenInBox(48.0012 - 0.005, 14.0012 - 0.0075, 48.0012 + 0.005, 14.0012 + 0.0075);
  check('zellenInBox: 3 × 3 Kacheln', z.length === 9 && new Set(z).size === 9);
  check('zelleVon wie der Server', N.zelleVon(48.0012, 14.0012) === `${Math.floor(48.0012 / 0.005)}:${Math.floor(14.0012 / 0.0075)}`);
  const q = N.overpassAbfrage(z);
  check('Abfrage: eine Box je Reihe (3 Reihen)', (q.match(/way\["highway"\]/g) ?? []).length === 3, q);
  check('Abfrage: Gehsteige/Bau/Flächen ausgeschlossen, Geometrie mit Knoten', /"footway"!~"\^\(sidewalk\|crossing\|traffic_island\)\$"/.test(q) && /"area"!~"\^yes\$"/.test(q) && /out body geom qt;$/.test(q));
  check('Abfrage enthält nur Zahlen-Rechtecke (keine Namen, keine Kennungen)', !/[A-Za-zÄÖÜäöüß]{3,}\s*\(/.test(q.replace(/way\[[^\]]*\]/g, '')) && /\(\d+\.\d+,\d+\.\d+,\d+\.\d+,\d+\.\d+\)/.test(q));
  check('zu großer Ausschnitt (> 16 Kacheln) wird nicht geladen', N.NETZ_MAX_ZELLEN === 16 && N.zellenInBox(48, 14, 48.03, 14.03).length > 16);

  const back = process.env.WINTERDEX_BACKEND ?? path.join(here, '..', '..', 'WinterDex', 'backend', 'src', 'strassen');
  if (!existsSync(path.join(back, 'netz.ts'))) console.log('  (Vergleich mit dem Server übersprungen — WINTERDEX_BACKEND setzen)');
  else {
    const srv = readFileSync(path.join(back, 'netz.ts'), 'utf8');
    const anb = readFileSync(path.join(back, 'anbieter.ts'), 'utf8');
    const meins = lies('src/winterdex/tourEditor/strassenNetz.ts');
    const wert = (s, k) => s.match(new RegExp(`const ${k} = "([^"]+)"`))?.[1] ?? s.match(new RegExp(`const ${k} = '([^']+)'`))?.[1];
    check('HIGHWAY_AUS gleich dem Server', wert(srv, 'HIGHWAY_AUS') && wert(srv, 'HIGHWAY_AUS') === wert(meins, 'HIGHWAY_AUS'));
    check('FOOTWAY_AUS gleich dem Server', wert(srv, 'FOOTWAY_AUS') && wert(srv, 'FOOTWAY_AUS') === wert(meins, 'FOOTWAY_AUS'));
    const zs = srv.match(/export const ZELLE = (\{[^}]+\})/)?.[1].replace(/\s/g, '');
    check('Kacheln gleich dem Server', zs && zs === JSON.stringify(N.NETZ_ZELLE).replace(/"/g, ''), zs);
    check('NETZ_FORMAT gleich dem Server', srv.match(/export const NETZ_FORMAT = (\d+);/)?.[1] === String(N.NETZ_FORMAT));
    check('Dienste wie der Server (dresel, dann private.coffee)', anb.includes(N.OVERPASS_DIENSTE[0]) && anb.includes(N.OVERPASS_DIENSTE[1]) && N.OVERPASS_DIENSTE.length === 2);
  }

  // Dienste der Reihe nach
  const rufe = [];
  const holen = (antworten) => async (url, init) => {
    rufe.push({ url, init });
    const a = antworten.shift();
    if (a instanceof Error) throw a;
    return { ok: a.status === 200, status: a.status, text: async () => (typeof a.body === 'string' ? a.body : JSON.stringify(a.body)) };
  };
  const w1 = await N.ladeWege('Q', ['https://a/api', 'https://b/api'], holen([{ status: 406, body: null }, { status: 200, body: antwort }]));
  check('erster Dienst 406 → zweiter liefert', w1.length === 5 && rufe.length === 2 && rufe[1].url === 'https://b/api');
  check('POST mit data=…', rufe[0].init.method === 'POST' && rufe[0].init.body === 'data=Q');
  rufe.length = 0;
  let fehler = null;
  try {
    await N.ladeWege('Q', ['https://a/api', 'https://b/api'], holen([new TypeError('Failed to fetch'), { status: 200, body: { remark: 'runtime error: out of memory', elements: [] } }]));
  } catch (e) {
    fehler = e;
  }
  check('beide gestört → Fehler (nie parallel: 2 Abrufe nacheinander)', fehler instanceof Error && rufe.length === 2);
  // Fehler als XML mit Status 200 (so meldet Overpass) — „duplicate_query“ = dieselbe Abfrage läuft von dieser IP schon
  const xml = (t) => `<?xml version="1.0" encoding="UTF-8"?><osm><remark>x</remark></osm><p><strong style="color:#FF0000">Error</strong>: runtime error: ${t} </p>`;
  check('Fehlertext aus XML', N.overpassFehler(xml('open64: 0 Success /osm3s_osm_base Dispatcher_Client::request_read_and_idx::duplicate_query')).includes('duplicate_query'));
  rufe.length = 0;
  const pausen = [];
  const w2 = await N.ladeWege('Q', ['https://a/api', 'https://b/api'], holen([{ status: 200, body: xml('duplicate_query') }, { status: 200, body: antwort }]), async (ms) => void pausen.push(ms));
  check('duplicate_query → kurz warten, gleicher Dienst noch einmal', w2.length === 5 && rufe.length === 2 && rufe[1].url === 'https://a/api' && pausen.length === 1, { rufe: rufe.map((r) => r.url), pausen });
  rufe.length = 0;
  pausen.length = 0;
  const dup = { status: 200, body: xml('duplicate_query') };
  const w3 = await N.ladeWege('Q', ['https://a/api', 'https://b/api'], holen([dup, dup, dup, dup, { status: 200, body: antwort }]), async (ms) => void pausen.push(ms));
  check('… viermal doppelt → nächster Dienst', w3.length === 5 && rufe.length === 5 && rufe[4].url === 'https://b/api' && pausen.join() === '1500,1500,1500', { rufe: rufe.map((r) => r.url), pausen });
  check('… 1. und 2. Versuch unverändert, 3. und 4. mit Kommentar am Ende (anderer Text, gleiche Abfrage)', rufe[0].init.body === 'data=Q' && rufe[1].init.body === 'data=Q' && rufe[2].init.body === 'data=' + encodeURIComponent('Q\n/* 1 */') && rufe[3].init.body === 'data=' + encodeURIComponent('Q\n/* 2 */'), rufe.map((r) => r.init.body));
  rufe.length = 0;
  const w4 = await N.ladeWege('Q', ['https://a/api', 'https://b/api'], holen([{ status: 200, body: xml('open64: 2 No such file or directory /opt/osm/db//osm3s_osm_base') }, { status: 200, body: antwort }]));
  check('anderer Fehler als XML → sofort nächster Dienst', w4.length === 5 && rufe.length === 2 && rufe[1].url === 'https://b/api');

  // Lader: eine Abfrage gleichzeitig, jede Kachel einmal, nach Störung 60 s Pause
  let jetzt = 1_000_000;
  let abrufe = 0;
  let stoerung = false;
  const lader = new N.NetzLader(async () => {
    abrufe++;
    await new Promise((r) => setTimeout(r, 5));
    if (stoerung) throw new Error('weg');
    return wege;
  }, () => jetzt);
  const zz = N.zellenInBox(48.0, 14.0, 48.004, 14.006); // 1 × 1 … kleine Gegend
  const [r1, r2] = await Promise.all([lader.sichern(zz), lader.sichern(zz)]);
  check('gleiche Kacheln zweimal gleichzeitig → 1 Abfrage, beide true', abrufe === 1 && r1 && r2 && lader.zustand === 'da', { abrufe, n: zz.length });
  check('geladene Kacheln → keine neue Abfrage', (await lader.sichern(zz.slice(0, 1))) && abrufe === 1);
  check('Netz des Laders hat die Wege', lader.netz.anzahlWege === 5);
  stoerung = true;
  const anders = N.zellenInBox(48.02, 14.02, 48.021, 14.021);
  check('Störung → false, Zustand gestört', !(await lader.sichern(anders)) && lader.zustand === 'gestoert' && abrufe === 2);
  check('innerhalb 30 s keine neue Abfrage', N.NETZ_PAUSE_MS === 30000 && !(await lader.sichern(anders)) && abrufe === 2);
  jetzt += 31000;
  stoerung = false;
  check('nach 30 s wieder versucht', (await lader.sichern(anders)) && abrufe === 3 && lader.zustand === 'da');

  // Pakete zu 4 Kacheln, Mitte zuerst; ein Klick (vorne) überholt das Vorladen
  const reihen = [];
  const l2 = new N.NetzLader(async (q) => {
    reihen.push((q.match(/\(\d+\.\d+,\d+\.\d+,\d+\.\d+,\d+\.\d+\)/g) ?? []).length);
    await new Promise((r) => setTimeout(r, 5));
    return [];
  });
  const gross = N.zellenInBox(47.0, 15.0, 47.0149, 15.0224); // 3 Reihen × 3 Spalten = 9 Kacheln
  const mitteZ = N.zelleVon(47.0075, 15.01125);
  const klickZ = N.zelleVon(47.0001, 15.0001); // Ecke unten links — kommt beim Vorladen zuletzt
  let erstesPaket = null;
  const l3 = new N.NetzLader(async (q) => {
    if (!erstesPaket) erstesPaket = q;
    await new Promise((r) => setTimeout(r, 5));
    return [];
  });
  const vor = l3.sichern(gross, { mitte: [47.0075, 15.01125] });
  const klick = l3.sichern([klickZ], { vorne: true });
  check('Vorladen: 9 Kacheln in 3 Paketen', gross.length === 9);
  await Promise.all([vor, klick, l2.sichern(gross, { mitte: [47.0075, 15.01125] })]);
  check('… höchstens 4 Kacheln je Abfrage', reihen.length === 3 && reihen.every((n) => n <= 4), reihen);
  const [ka, kb] = klickZ.split(':').map(Number);
  const [ma, mb] = mitteZ.split(':').map(Number);
  const box = (a, b) => [a * 0.005 - 0.0008, b * 0.0075 - 0.0012].map((x) => (Math.round(x * 1e6) / 1e6).toString()).join(',');
  check('… das erste Paket enthält die Kartenmitte', erstesPaket.includes(box(ma, mb)));
  check('… der Klick wartet nicht auf das ganze Vorladen (sein Paket kommt als zweites)', l3.hat(klickZ) && erstesPaket && !erstesPaket.includes(box(ka, kb)));
}

// ---------------------------------------------------------------------------------------------- [3b] Server-Speicher
const J = (x) => JSON.stringify(x);
console.log('\n[3b] Wegenetz zuerst aus dem Server-Speicher (strassen_netz_buero), fehlende Kacheln von Overpass');
{
  // zwei Kacheln mit je einem Ausschnitt desselben Wegs 77 (Knoten 0–2 und 2–4, überlappend am Knoten 2) + Parkplatz + Fläche
  const za = N.zelleVon(48.0010, 14.0010);
  const zb = N.zelleVon(48.0060, 14.0010);
  const ko = (pts) => pts.flatMap(([a, b]) => [Math.round(a * 1e6), Math.round(b * 1e6)]);
  const P = [[48.001, 14.001], [48.003, 14.001], [48.005, 14.001], [48.007, 14.001], [48.009, 14.001]];
  const kachel = (z, w, v = 1) => ({ zelle: z, wege: { v, w } });
  const antwort = [
    kachel(za, [
      [77, 'residential', 'Lindenweg', null, '', 0, [1, 2, 3], ko(P.slice(0, 3))],
      [88, 'parking', null, null, 'a', 0, [9, 10, 11, 9], ko([P[0], P[1], [48.002, 14.002], P[0]])],
      [99, 'pedestrian', 'Platz', null, 'a', 0, [20, 21, 22, 20], ko([P[0], P[1], [48.002, 14.0], P[0]])],
      [98, 'service', 'Hof', null, 'a', 0, [30, 31, 32, 30], ko([P[0], P[1], [48.002, 14.0], P[0]])],
    ]),
    kachel(zb, [[77, 'residential', 'Lindenweg', null, '', 2, [3, 4, 5], ko(P.slice(2, 5))]]),
    kachel('1:1', [[5, 'residential', null, null, '', 0, [1, 2], ko(P.slice(0, 2))]], 0), // altes Format → nicht geliefert
    kachel('2:2', [[5, 'residential', null, null, '', 0, [1, 2], [1, 2, 3]]]), // kaputt (Koordinaten passen nicht) → nicht geliefert
  ];
  const { zellen, wege: ws } = N.wegeAusSpeicher(antwort);
  check('Format wie der Server (NETZ_FORMAT 1)', N.NETZ_FORMAT === 1);
  check('gelieferte Kacheln: nur die beiden gültigen (altes Format/kaputt → Overpass)', zellen.length === 2 && zellen.includes(za) && zellen.includes(zb), zellen);
  const linde = ws.filter((w) => w.name === 'Lindenweg');
  check('Ausschnitte desselben Wegs wieder ein Weg (Knoten 1–5, überlappender Knoten einmal)', linde.length === 1 && J(linde[0].nodes) === J([1, 2, 3, 4, 5]), ws);
  check('… Koordinaten zurück in Grad', Math.abs(linde[0].geom[4][0] - 48.009) < 1e-9 && Math.abs(linde[0].geom[4][1] - 14.001) < 1e-9);
  check('… Kennung negativ (nie gleich einer OSM-Kennung aus Overpass)', linde[0].id < 0 && linde[0].id === N.speicherWegId(77, 0));
  check('Parkplätze und Flächen fallen weg, Fußgängerzone/Platz bleibt (wie Overpass ohne area=yes)', ws.length === 2 && ws.some((w) => w.name === 'Platz') && !ws.some((w) => w.name === 'Hof'), ws.map((w) => w.name));
  check('Lücke im Weg (fehlende Kachel dazwischen) → zwei Stücke', N.wegeAusSpeicher([kachel(za, [[7, 'residential', 'A', null, '', 0, [1, 2], ko(P.slice(0, 2))], [7, 'residential', 'A', null, '', 5, [6, 7], ko(P.slice(3, 5))]])]).wege.length === 2);
  check('Unsinn → nichts geliefert', N.wegeAusSpeicher(null).zellen.length === 0 && N.wegeAusSpeicher([{ zelle: 'x', wege: {} }]).zellen.length === 0);

  // Lader: Speicher zuerst, Rest Overpass
  const zz = [za, zb, N.zelleVon(48.0010, 14.0090)];
  let overpassAbfragen = [];
  let speicherAbfragen = [];
  const l = new N.NetzLader(async (q) => {
    overpassAbfragen.push((q.match(/\(\d+\.\d+,\d+\.\d+,\d+\.\d+,\d+\.\d+\)/g) ?? []).length);
    return [];
  }, Date.now, async (z) => {
    speicherAbfragen.push(z.slice());
    return antwort;
  });
  check('Lader: alle 3 Kacheln da', await l.sichern(zz));
  check('… 2 aus dem Speicher, nur die fehlende von Overpass (1 Abfrage, 1 Rechteck)', l.herkunft.speicher === 2 && l.herkunft.overpass === 1 && J(overpassAbfragen) === J([1]) && speicherAbfragen.length === 1, { h: l.herkunft, overpassAbfragen });
  check('… Wege aus dem Speicher im Netz (Einrasten am Lindenweg)', l.netz.fangen([48.005, 14.0011], 20)?.abstand < 10);
  // alles im Speicher → gar keine Overpass-Abfrage, auch wenn Overpass gestört ist
  overpassAbfragen = [];
  const l2 = new N.NetzLader(async () => {
    throw new Error('Overpass gestört');
  }, Date.now, async () => antwort);
  check('Overpass gestört, Kacheln im Speicher → trotzdem da, keine Störung', (await l2.sichern([za, zb])) && l2.zustand === 'da');
  // Speicher-Fehler (Nachtrag fehlt / keine Rechte) → für diese Seite nur noch Overpass, Zeichnen geht weiter
  let sp = 0;
  const l3 = new N.NetzLader(async () => [], Date.now, async () => {
    sp++;
    throw new Error('PGRST202');
  });
  const ok1 = await l3.sichern([za]);
  const ok2 = await l3.sichern([zb]);
  check('Speicher-Fehler → Overpass wie bisher, Speicher nur einmal gefragt', ok1 && ok2 && sp === 1 && l3.herkunft.overpass === 2, { sp, h: l3.herkunft });
  check('ohne Speicher (Beispieldaten) → nur Overpass', (await new N.NetzLader(async () => []).sichern([za])) === true);
}

// ---------------------------------------------------------------------------------------------- [4] neue Tour
console.log('\n[4] Neue Tour bauen und mit der Rechnung der App abfahren');
// gezeichnet wie auf der Seite: Anfang + Ende je Straße, verbunden entlang der Straßen
const zeichne = (...klicks) => {
  const f = klicks.map((k) => netz.fangen(k, 20));
  let p = [f[0].punkt];
  for (let i = 1; i < f.length; i++) p = p.concat(netz.verbinden(f[i - 1], f[i]).punkte.slice(1));
  return N.glatt(p);
};
const verbinden = (a, b) => {
  const f1 = netz.fangen(a, 3);
  const f2 = f1 && netz.fangen(b, 3);
  return f1 && f2 ? (netz.verbinden(f1, f2)?.punkte ?? null) : null;
};
const neu = [
  { key: 'a', name: 'Hauptstraße', punkte: zeichne([48.0, 14.0], [48.0, 14.003]), orig: null },
  { key: 'b', name: 'Schulgasse', punkte: zeichne([48.0, 14.003], [48.003, 14.003]), orig: null },
  { key: 'c', name: '  ', punkte: zeichne([48.003, 14.0045], [48.003, 14.006]), orig: null },
];
check('Prüfung ok', B.tourFehler('Ortskern', neu) === null, B.tourFehler('Ortskern', neu));
const bau = B.tourBauen(neu, null, verbinden);
check('Bau-Prüfung ok', B.bauFehler(bau) === null, B.bauFehler(bau));
const gelesen = S.leseAbschnitte(bau.abschnitte, bau.path.length);
check('Straßenliste nach den Regeln der App/des Servers gültig', gelesen?.length === 3, bau.abschnitte);
check('Schulgasse beginnt an der Ecke, an der die Hauptstraße endet (gemeinsamer Punkt)', bau.abschnitte[1].von === bau.abschnitte[0].bis);
check('leerer Name → „Straße 3“', bau.abschnitte[2].name === 'Straße 3');
check('eine Anfahrt (Schulgasse-Ende → Kirchweg), entlang der Straße', bau.anfahrten.length === 1 && bau.anfahrten[0].every((p) => Math.abs(p[0] - 48.003) < 1e-6));
check('Koordinaten auf 6 Stellen gerundet', bau.path.every(([a, b]) => a === Math.round(a * 1e6) / 1e6 && b === Math.round(b * 1e6) / 1e6));
// abfahren: die ganze Linie alle ~5 m (1 s)
const dicht = (p) => {
  const out = [];
  for (let i = 1; i < p.length; i++) {
    const n = Math.max(1, Math.ceil(N.abstandM(p[i - 1], p[i]) / 5));
    for (let k = 0; k < n; k++) out.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * k) / n, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * k) / n]);
  }
  out.push(p[p.length - 1]);
  return out;
};
const fahrt = (pts) => [pts.map((p, i) => [+p[0].toFixed(7), +p[1].toFixed(7), i, 5])];
{
  const R = T.tourRechner(bau.path, gelesen);
  const e = T.tourAuswerten(R, fahrt(dicht(bau.path)), '2026-12-15T05:00:00.000Z');
  check('ganz abgefahren: alle 3 Straßen gefahren', e.strassen.length === 3 && e.strassen.every((s) => s.status === 'gefahren' && s.pct >= 95), e.strassen.map((s) => [s.name, s.status, s.pct]));
  check('Uhrzeiten in Fahr-Reihenfolge', e.strassen.every((s, i) => !i || s.beginn >= e.strassen[i - 1].beginn));
  const bisEcke = bau.path.slice(0, bau.abschnitte[1].bis + 1);
  const e2 = T.tourAuswerten(R, fahrt(dicht(bisEcke)), '2026-12-15T05:00:00.000Z');
  check('nur Hauptstraße + Schulgasse gefahren → Straße 3 offen', e2.strassen[0].status === 'gefahren' && e2.strassen[1].status === 'gefahren' && e2.strassen[2].status === 'offen', e2.strassen.map((s) => [s.name, s.status, s.pct]));
}

// ---------------------------------------------------------------------------------------------- [5] bearbeiten
console.log('\n[5] Bearbeiten');
{
  // wie aus der App: Weg vom Hof vor der ersten Straße, Anfahrt mit Umweg (echte Spur), Rückweg nach der letzten
  const vorweg = [[47.999, 13.999], [47.9995, 13.9995]];
  const s1 = [[48.0, 14.0], [48.0, 14.001], [48.0, 14.002], [48.0, 14.003]];
  const anf = [[48.0002, 14.0035], [48.0004, 14.004]];
  const s2 = [[48.0005, 14.004], [48.001, 14.004], [48.0015, 14.004]];
  const s3 = [[48.0015, 14.004], [48.0015, 14.005]];
  const rueck = [[48.001, 14.0055], [48.0, 14.006]];
  const path0 = [...vorweg, ...s1, ...anf, ...s2, ...s3.slice(1), ...rueck];
  const ab0 = [
    { name: 'Hauptstraße', von: 2, bis: 5 },
    { name: 'Ostgasse', von: 8, bis: 10 },
    { name: 'Querweg', von: 10, bis: 11 },
  ];
  check('Muster-Tour gültig', S.leseAbschnitte(ab0, path0.length)?.length === 3);
  const v = B.vorlageLesen(path0, ab0);
  const st = B.strassenAusVorlage(v);
  check('Straßen aus der Tour: 3, Linien unverändert', st.length === 3 && st.every((s, i) => s.orig === i) && JSON.stringify(st[1].punkte) === JSON.stringify(s2));
  const gerade = () => null;
  const gleich = B.tourBauen(st, v, gerade);
  check('unverändert gespeichert → Linie bit-gleich', JSON.stringify(gleich.path) === JSON.stringify(path0));
  check('unverändert gespeichert → Straßen gleich', JSON.stringify(gleich.abschnitte) === JSON.stringify(ab0), gleich.abschnitte);
  check('Weg vorher/nachher + Anfahrt als gestrichelte Stücke', gleich.anfahrten.length === 3);
  const umbenannt = B.tourBauen(st.map((s, i) => (i === 1 ? { ...s, name: 'Ostgasse Nord' } : s)), v, gerade);
  check('nur umbenannt → Linie gleich, Name neu', JSON.stringify(umbenannt.path) === JSON.stringify(path0) && umbenannt.abschnitte[1].name === 'Ostgasse Nord');
  const getauscht = B.tourBauen([st[0], st[2], st[1]], v, gerade);
  const gg = S.leseAbschnitte(getauscht.abschnitte, getauscht.path.length);
  check('Reihenfolge getauscht → gültig, Hof-Weg bleibt, Rückweg fällt weg (letzte Straße ist eine andere)', gg?.length === 3 && JSON.stringify(getauscht.path.slice(0, 2)) === JSON.stringify(vorweg) && !getauscht.path.some((p) => p[1] === 14.006));
  check('… alte Anfahrt (Umweg) nicht mehr drin', !getauscht.path.some((p) => p[0] === 48.0002));
  const ohne2 = B.tourBauen([st[0], st[2]], v, gerade);
  check('mittlere Straße entfernt → 2 Straßen, Rückweg bleibt (letzte Straße unverändert)', S.leseAbschnitte(ohne2.abschnitte, ohne2.path.length)?.length === 2 && ohne2.path.at(-1)[1] === 14.006);
  const gedreht = B.tourBauen([{ ...st[0], punkte: st[0].punkte.slice().reverse(), orig: null }, st[1], st[2]], v, gerade);
  check('erste Straße umgedreht → Hof-Weg fällt weg, gültig', S.leseAbschnitte(gedreht.abschnitte, gedreht.path.length)?.length === 3 && gedreht.path[0][1] === 14.003);
  const alt = B.vorlageLesen(path0, null);
  const altB = B.tourBauen(B.strassenAusVorlage(alt), alt, gerade);
  check('alte Strecke ohne Straßenliste → eine Straße über die ganze Linie', altB.abschnitte.length === 1 && altB.abschnitte[0].von === 0 && altB.abschnitte[0].bis === path0.length - 1 && altB.abschnitte[0].name === 'Straße 1');
  check('Prüfung: Name fehlt', B.tourFehler(' ', st) === 'Bitte gib der Straßen-Tour einen Namen.');
  check('Prüfung: keine Straße', /mindestens eine Straße/.test(B.tourFehler('X', [])));
  check('Prüfung: zu kurze Straße', /Straße 2 ist kürzer als 10 m/.test(B.tourFehler('X', [st[0], { key: 'k', name: '', punkte: [[48, 14], [48, 14.00005]], orig: null }])));
  check('Bau-Prüfung: zu viele Punkte', /zu lang/.test(B.bauFehler({ path: new Array(20001).fill([48, 14]), abschnitte: [], anfahrten: [] })));
}

// ---------------------------------------------------------------------------------------------- [6] Quelltext
console.log('\n[6] Quelltext');
{
  const ed = lies('src/winterdex/pages/TourEditor.tsx');
  const area = lies('src/winterdex/WinterdexArea.tsx');
  const liste = lies('src/winterdex/pages/Routes.tsx');
  const det = lies('src/winterdex/pages/RouteDetail.tsx');
  const netzQ = lies('src/winterdex/tourEditor/strassenNetz.ts');
  check('Seite nur für Inhaber/Verwalter', /if \(!isOwnerOrAdmin\(org\?\.role\)\)/.test(ed));
  check('Adressen strecken/neu und strecken/:id/bearbeiten vor strecken/:id', area.indexOf('path="strecken/neu"') > 0 && area.indexOf('path="strecken/:id/bearbeiten"') > 0 && area.indexOf('path="strecken/neu"') < area.indexOf('path="strecken/:id"'));
  check('Seite als eigener Chunk (lazy)', /lazy\(\(\) => import\('\.\/pages\/TourEditor'\)/.test(area));
  check('Speichern im App-Format (path + abschnitte, source recorded)', /from\('route'\)\.insert\(\{[\s\S]*?path: t\.path,[\s\S]*?source: 'recorded',[\s\S]*?abschnitte: t\.abschnitte,/.test(ed));
  check('Straßenliste nie wortgleich mit der alten (Server leerte sonst die Straßen)', /quelle: 'buero'/.test(ed));
  check('Bearbeiten ändert nur Name, Linie und Straßen', /aendereTour\(client, rid, \{ name: t\.name, path: t\.path, abschnitte: t\.abschnitte \}\)/.test(ed) && /speichereTour\(client, d\.route, t, vorher\)/.test(ed));
  check('Gespeichert wird die gebaute Linie mit Straßenliste', /speichernDb\(\{ name: name\.trim\(\), path: b\.path, abschnitte, strassen: /.test(ed));
  check('Gratis-Grenzen angezeigt (1 aktive Tour, 3 Straßen)', /keineFreieTour/.test(ed) && /zuVieleStrassen/.test(ed) && /istGratisGrenze\(e\)/.test(ed));
  check('Ungespeichertes geschützt', /useUnsavedGuard\(dirty \|\| teile\.length > 0\)/.test(ed));
  check('Liste: Knopf „Neue Straßen-Tour“ nur für Inhaber/Verwalter', /isOwnerOrAdmin\(org\?\.role\) && \(\s*<Link className="btn small" to="neu">/.test(liste));
  check('Tour-Seite: „Straßen-Tour bearbeiten“ nur für Inhaber/Verwalter', /isOwnerOrAdmin\(org\?\.role\) && route\.source !== 'objects'[\s\S]{0,120}\/bearbeiten/.test(det));
  check('nur die Dienste wie der Server (nie overpass-api.de/nominatim aus dem Browser)', !/overpass-api\.de|nominatim/.test(netzQ.replace(/^\/\/.*$/gm, '')));
  check('Quellenangabe OpenStreetMap', /© OpenStreetMap-Mitwirkende \(ODbL\)/.test(ed));
  check('Wegenetz zuerst aus dem Server-Speicher (rpc strassen_netz_buero), Lader bekommt ihn', /client\.rpc\('strassen_netz_buero', \{ p_zellen: zellen \}\)/.test(ed) && /new NetzLader\(undefined, undefined, netzSpeicher \?\? null\)/.test(ed) && /netzSpeicher=\{netzSpeicher\}/.test(ed));
  check('Browser schreibt NIE in den Speicher (nur der Server)', !/strassen_netz_speichern|strassen_netz_wuensche/.test(ed + netzQ));
}

{
  console.log('\n[7] Außendienst-Karte: Ausschnitt nach Objekten, Touren nur in ihrer Nähe (wie die App, 14.12.)');
  const K = await web('src/winterdex/aussendienst/kartenAusschnitt.ts');
  const horn = [[48.6604, 15.65], [48.6612, 15.6541], [48.6598, 15.6577]];
  const imOrt = [[48.662, 15.651], [48.665, 15.66]];
  const graz = [[47.07, 15.44], [47.071, 15.445]];
  const kp = K.kartenPunkte(horn, [...imOrt, ...graz]);
  check('Probe-Tour in Graz zählt nicht, Tour im Ort schon', kp.length === 5 && !kp.some((p) => p[0] < 48), kp);
  check('ohne Objekte: Touren allein', K.kartenPunkte([], graz).length === 2);
  const karte = lies('src/winterdex/aussendienst/Karte.tsx');
  check('Karte nimmt kartenPunkte für „Alle“', /const allBox = boxOf\(\s*kartenPunkte\(/.test(karte));
}

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
