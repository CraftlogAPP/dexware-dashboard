// WinterDex Monatsbericht für Abrechnung nach Zeit + Gerätezuschlag (Kundenwunsch 03.12.2026) — ohne Browser und ohne Netz.
//   [1] Streumenge lesen (streumenge.ts): App-Format, Tausenderpunkt, Freitext, Umrechnung, nicht lesbar
//   [2] Streumittel-Summen je Objekt + Sorte: nur gleiche Einheiten, g/m² nie summiert, nicht lesbar/ohne Menge gezählt,
//       Stornos nie; Gesamt je Sorte
//   [3] Excel „Je Objekt“: Stunden je Maßnahme und Hand/Maschine/ohne Angabe — Summen aus den gerundeten Zeilen, ergeben
//       zusammen die Stunden; Spalten Hand/Maschine nur, wenn im Zeitraum angegeben; Einzelliste mit „Ausführung“
//   [4] Blatt „Streumittel“ + Info-Blatt (Gesamt je Sorte, Hinweise)
//   [5] CSV: BOM, Semikolon, CRLF, Dezimalkomma, TT.MM.JJJJ, Ortszeit (Winter/Sommer), Quoting, Formel-Schutz, gleiche
//       Zeilen wie die Excel-Einzelliste
//   [6] Speichern mit Angabe, Datenbank ohne Spalte: Rückfall ohne Feld + Angabe in der Notiz (api.ts insertMitAusfuehrung)
//   [7] Quelltext-Wächter: CSV-Knopf neben Excel (Pro-Sperre gemeinsam), Formulare, Anzeige, Spaltenliste
//
//   Aufruf:  node tests/wenger-abrechnung.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const SM = await web('src/winterdex/streumenge.ts');
const XL = await web('src/winterdex/exportLists.ts');
const CSV = await web('src/lib/csv.ts');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 600)}`);
};
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\n[1] Streumenge lesen');
{
  const L = (t) => SM.leseStreumenge(t);
  const faelle = [
    ['12,5 kg', 12.5, 'kg'],
    ['1500 kg', 1500, 'kg'],
    ['1.500 kg', 1500, 'kg'],
    ['1.500,5 kg', 1500.5, 'kg'],
    ['12.5 kg', 12.5, 'kg'],
    ['ca. 10 kg', 10, 'kg'],
    ['10kg', 10, 'kg'],
    ['  10   KG ', 10, 'kg'],
    ['0,5 t', 500, 'kg'],
    ['250 g', 0.25, 'kg'],
    ['30 l', 30, 'l'],
    ['20 Liter', 20, 'l'],
    ['500 ml', 0.5, 'l'],
    ['20 g/m²', 20, 'g/m²'],
    ['15 g/m2', 15, 'g/m²'],
    ['0.125 kg', 0.125, 'kg'],
  ];
  for (const [t, m, e] of faelle) {
    const r = L(t);
    check(`„${t}“ → ${m} ${e}`, r && r.menge === m && r.einheit === e, r);
  }
  for (const t of ['eine Schaufel', '120', '10-15 kg', '10–15 kg', '2 Eimer', '10 kg Salz', '1,500,5 kg', '', '   ', null, undefined, '-5 kg']) {
    check(`nicht lesbar: ${JSON.stringify(t)}`, L(t) === null, L(t));
  }
  check('istLeer: leer/Leerzeichen/null', SM.istLeer('') && SM.istLeer('  ') && SM.istLeer(null) && !SM.istLeer('x'));
}

// ---------------------------------------------------------------- Beispieldaten (erfunden, keine Kundendaten)
const P = (id, name, customer, active = true) => ({ id, org_id: 'o', name, address: `${name}weg 1, 12345 Musterstadt`, customer_name: customer, active, lat: null, lng: null });
const props = [P('p1', 'Wohnanlage Nord', 'Hausverwaltung A'), P('p2', 'Bürohaus Süd', 'Hausverwaltung A'), P('p3', 'Praxis Mitte', null)];
let n = 0;
const op = (prop, action, start, min, extra = {}) => ({
  id: `e${++n}`,
  org_id: 'o',
  property_id: prop,
  started_at: start,
  ended_at: min === null ? null : new Date(Date.parse(start) + min * 60000).toISOString(),
  lat: 51.5,
  lng: 7.4,
  gps_accuracy_m: 8,
  action,
  grit_material: null,
  grit_amount: null,
  weather: null,
  notes: null,
  performed_by: 'u',
  performer_name: 'Mitarbeiter A',
  canceled: false,
  cancel_reason: null,
  canceled_at: null,
  created_at: start,
  entry_hash: 'abcdef0123456789',
  ausfuehrung: null,
  ...extra,
});
const ops = [
  op('p1', 'cleared_gritted', '2026-12-01T05:00:00Z', 45, { ausfuehrung: 'hand', grit_material: 'Salz', grit_amount: '12,5 kg' }),
  op('p1', 'cleared', '2026-12-02T05:00:00Z', 80, { ausfuehrung: 'maschine' }),
  op('p1', 'gritted', '2026-12-02T06:00:00Z', 10, { grit_material: 'Salz', grit_amount: '1.500 kg' }),
  op('p1', 'gritted', '2026-12-03T06:00:00Z', 60, { ausfuehrung: 'hand', grit_material: 'Salz', grit_amount: '100 kg', canceled: true, cancel_reason: 'doppelt', canceled_at: '2026-12-03T08:00:00Z' }),
  op('p2', 'gritted', '2026-12-01T06:00:00Z', 30, { ausfuehrung: 'maschine', grit_material: 'Sole', grit_amount: '30 l' }),
  op('p2', 'gritted', '2026-12-02T07:00:00Z', 20, { ausfuehrung: 'hand', grit_material: 'Splitt', grit_amount: '20 g/m²' }),
  op('p2', 'gritted', '2026-12-03T07:00:00Z', 7, { grit_material: 'Splitt', grit_amount: '15 g/m²' }),
  op('p2', 'gritted', '2026-12-04T07:00:00Z', null, { grit_material: 'Splitt', grit_amount: 'eine Schaufel' }),
  op('p3', 'checked_no_action', '2026-12-04T05:00:00Z', 15),
  op('p2', 'cleared_gritted', '2026-12-05T07:00:00Z', 30, { ausfuehrung: 'maschine', grit_material: 'Salz', grit_amount: '' }),
  op('p1', 'gritted', '2026-12-05T06:00:00Z', 30, { ausfuehrung: 'hand', grit_material: 'Salz', grit_amount: '0,5 t' }),
];
const org = { id: 'o', name: 'Reinigung Muster GmbH', land: 'DE' };
const period = { from: '2026-12-01', to: '2026-12-31' };
const sheets = XL.operationSheets({ org, properties: props, ops, period, propertyId: null, wetter: null });
const blatt = (name) => sheets.find((s) => s.name === name);
const spalte = (sh, header) => sh.columns.findIndex((c) => c.header === header);
const wert = (sh, rowName, header) => sh.rows.find((r) => r[0] === rowName)?.[spalte(sh, header)];

console.log('\n[2] Streumittel-Summen');
{
  const s = SM.streuSummen(ops, ['p1', 'p2', 'p3'], ['Splitt', 'Salz', 'Sole', 'Granulat', 'Sonstiges']);
  const kurz = s.map((x) => [x.propertyId, x.material, x.art, x.menge, x.einsaetze]);
  check(
    'je Objekt + Sorte + Einheit, Reihenfolge Objekt → Streumittel → Einheit',
    gleich(kurz, [
      ['p1', 'Salz', 'kg', 2012.5, 3],
      ['p2', 'Splitt', 'g/m²', null, 2],
      ['p2', 'Splitt', 'unlesbar', null, 1],
      ['p2', 'Salz', 'ohne', null, 1],
      ['p2', 'Sole', 'l', 30, 1],
    ]),
    kurz,
  );
  check('Storno (100 kg) nicht in der Summe', s[0].menge === 2012.5);
  check('t umgerechnet (0,5 t = 500 kg), Tausenderpunkt (1.500 kg)', s[0].menge === 12.5 + 1500 + 500);
  const gm = s.find((x) => x.art === 'g/m²');
  check('g/m²: nicht summiert, Spanne 15–20', gm.menge === null && gm.von === 15 && gm.bis === 20 && SM.streuHinweis(gm) === 'Angabe je m² – nicht summiert (15–20 g/m²)', SM.streuHinweis(gm));
  const un = s.find((x) => x.art === 'unlesbar');
  check('nicht lesbar: gezählt, Original genannt', un.einsaetze === 1 && SM.streuHinweis(un) === 'Menge nicht lesbar – nicht summiert: „eine Schaufel“', SM.streuHinweis(un));
  check('ohne Menge: gezählt', SM.streuHinweis(s.find((x) => x.art === 'ohne')) === 'ohne Mengenangabe');
  check('Einsätze ohne Streumittel und Menge (Räumen, Kontrolle) kommen nicht vor', !s.some((x) => x.propertyId === 'p3'));
  const g = SM.streuGesamt([...s, { propertyId: 'p3', material: 'Salz', art: 'kg', menge: 0.25, einsaetze: 1, von: null, bis: null, texte: [] }]);
  check('Gesamt je Sorte: Salz kg über Objekte summiert', g.find((x) => x.material === 'Salz' && x.art === 'kg')?.menge === 2012.75);
  check('Kurztext Info-Blatt', SM.streuKurz(s[0]) === '2.012,5 kg in 3 Einsätzen' && SM.streuKurz(s[4]) === '30 Liter in 1 Einsatz', `${SM.streuKurz(s[0])} | ${SM.streuKurz(s[4])}`);
  const ohneMat = SM.streuSummen([{ property_id: 'p9', grit_material: null, grit_amount: '5 kg' }]);
  check('Menge ohne Streumittel: eigene Zeile „(Streumittel nicht angegeben)“', ohneMat[0]?.material === SM.OHNE_STREUMITTEL && ohneMat[0]?.menge === 5);
}

console.log('\n[3] Excel „Je Objekt“ und Einzelliste');
{
  const ein = blatt('Einsätze');
  check('Einzelliste: Spalte „Ausführung“ direkt nach „Maßnahme“', spalte(ein, 'Ausführung') === spalte(ein, 'Maßnahme') + 1);
  check('Einzelliste: 10 gültige Einsätze (Storno nicht)', ein.rows.length === 10, ein.rows.length);
  const aSp = spalte(ein, 'Ausführung');
  check('Einzelliste (nach Beginn): Hand / Maschine / leer', gleich(ein.rows.map((r) => r[aSp]), ['Hand', 'Maschine', 'Maschine', null, 'Hand', null, null, null, 'Hand', 'Maschine']), ein.rows.map((r) => r[aSp]));
  const jo = blatt('Je Objekt');
  const H = (name, h) => wert(jo, name, h);
  check('Spalten Stunden je Maßnahme + Hand/Maschine/ohne', ['Std. Geräumt', 'Std. Gestreut', 'Std. Geräumt + gestreut', 'Std. Kontrolliert', 'Std. Hand', 'Std. Maschine', 'Std. ohne Angabe (Hand/Maschine)'].every((h) => spalte(jo, h) > spalte(jo, 'Stunden')));
  check('Wohnanlage Nord: Stunden 2,75 (0,75 + 1,33 + 0,17 + 0,5 — gerundete Zeilen)', H('Wohnanlage Nord', 'Stunden') === 2.75, H('Wohnanlage Nord', 'Stunden'));
  check('… je Maßnahme: Geräumt 1,33 · Gestreut 0,67 · G+g 0,75 · Kontrolliert 0',
    H('Wohnanlage Nord', 'Std. Geräumt') === 1.33 && H('Wohnanlage Nord', 'Std. Gestreut') === 0.67 && H('Wohnanlage Nord', 'Std. Geräumt + gestreut') === 0.75 && H('Wohnanlage Nord', 'Std. Kontrolliert') === 0);
  check('… Hand 1,25 · Maschine 1,33 · ohne 0,17 (Storno mit Hand nicht gezählt)',
    H('Wohnanlage Nord', 'Std. Hand') === 1.25 && H('Wohnanlage Nord', 'Std. Maschine') === 1.33 && H('Wohnanlage Nord', 'Std. ohne Angabe (Hand/Maschine)') === 0.17);
  check('Bürohaus Süd: 1,45 Std. = Hand 0,33 + Maschine 1 + ohne 0,12; 1× ohne Ende',
    H('Bürohaus Süd', 'Stunden') === 1.45 && H('Bürohaus Süd', 'Std. Hand') === 0.33 && H('Bürohaus Süd', 'Std. Maschine') === 1 && H('Bürohaus Süd', 'Std. ohne Angabe (Hand/Maschine)') === 0.12 && H('Bürohaus Süd', 'Ohne Ende (ohne Stunden)') === 1);
  const r2 = (x) => Math.round(x * 100) / 100;
  let stimmig = true;
  for (const row of jo.rows) {
    const st = row[spalte(jo, 'Stunden')];
    const ma = ['Std. Geräumt', 'Std. Gestreut', 'Std. Geräumt + gestreut', 'Std. Kontrolliert'].reduce((a, h) => a + row[spalte(jo, h)], 0);
    const au = ['Std. Hand', 'Std. Maschine', 'Std. ohne Angabe (Hand/Maschine)'].reduce((a, h) => a + row[spalte(jo, h)], 0);
    if (r2(ma) !== st || r2(au) !== st) stimmig = false;
  }
  check('jede Zeile: Summe je Maßnahme = Summe Hand/Maschine/ohne = Stunden', stimmig);
  const dauer = ein.rows.reduce((a, r) => a + (r[spalte(ein, 'Dauer (Std.)')] ?? 0), 0);
  const summe = jo.rows.reduce((a, r) => a + r[spalte(jo, 'Stunden')], 0);
  check('Summe „Je Objekt“ = Summe der Dauer-Spalte der Einzelliste', r2(dauer) === r2(summe) && r2(summe) === 4.45, `${dauer} / ${summe}`);
  // ohne jede Angabe im Zeitraum: keine Hand/Maschine-Spalten (Liste wie bisher), Stunden je Maßnahme bleiben
  const ohneA = XL.operationSheets({ org, properties: props, ops: ops.map((o) => ({ ...o, ausfuehrung: null })), period, propertyId: null });
  const jo2 = ohneA.find((s) => s.name === 'Je Objekt');
  check('ohne Angaben im Zeitraum: keine Spalten Hand/Maschine, Stunden je Maßnahme da', spalte(jo2, 'Std. Hand') === -1 && spalte(jo2, 'Std. Geräumt') > 0 && jo2.rows.every((r) => r.length === jo2.columns.length));
  check('ältere Datenbank (Feld fehlt ganz): Einzelliste „Ausführung“ leer, nichts bricht', (() => {
    const s = XL.operationSheets({ org, properties: props, ops: ops.map(({ ausfuehrung, ...o }) => o), period, propertyId: null });
    const e = s.find((x) => x.name === 'Einsätze');
    return e.rows.every((r) => r[spalte(e, 'Ausführung')] === null) && !s.find((x) => x.name === 'Je Objekt').columns.some((c) => c.header === 'Std. Hand');
  })());
  check('alle Blätter: Zeilenlänge = Spaltenzahl (Tabellen)', sheets.filter((s) => s.table !== false).every((s) => s.rows.every((r) => r.length === s.columns.length)));
  check('Blatt-Reihenfolge: Einsätze, Je Objekt, Streumittel, Storniert, Info', gleich(sheets.map((s) => s.name), ['Einsätze', 'Je Objekt', 'Streumittel', 'Storniert', 'Info']), sheets.map((s) => s.name));
}

console.log('\n[4] Blatt „Streumittel“ und Info');
{
  const st = blatt('Streumittel');
  check('Spalten: Objekt, Adresse, Auftraggeber, Streumittel, Menge, Einheit, Einsätze, Hinweis', gleich(st.columns.map((c) => c.header), ['Objekt', 'Adresse', 'Auftraggeber', 'Streumittel', 'Menge', 'Einheit', 'Einsätze', 'Hinweis']));
  const wn = st.rows.filter((r) => r[0] === 'Wohnanlage Nord');
  check('Wohnanlage Nord: genau eine Zeile Salz 2012,5 kg (3 Einsätze)', wn.length === 1 && gleich(wn[0].slice(3, 7), ['Salz', 2012.5, 'kg', 3]), wn);
  check('Bürohaus Süd: Sole 30 Liter', st.rows.some((r) => r[0] === 'Bürohaus Süd' && r[3] === 'Sole' && r[4] === 30 && r[5] === 'Liter'));
  check('g/m² ohne Menge, mit Hinweis', st.rows.some((r) => r[3] === 'Splitt' && r[4] === null && r[5] === 'g/m²' && /nicht summiert/.test(r[7])));
  check('Objekt-Reihenfolge wie „Je Objekt“', st.rows[0][0] === blatt('Je Objekt').rows[0][0]);
  const info = blatt('Info').rows.map((r) => r.map((c) => (c && typeof c === 'object' ? c.v : c)));
  const zeile = (k) => info.find((r) => r[0] === k);
  check('Info: Stunden Hand / Maschine / ohne Angabe', zeile('Stunden Hand')?.[1] === 1.58 && zeile('Stunden Maschine')?.[1] === 2.33 && zeile('Stunden ohne Angabe')?.[1] === 0.54, JSON.stringify([zeile('Stunden Hand'), zeile('Stunden Maschine'), zeile('Stunden ohne Angabe')]));
  check('Info: Hand + Maschine + ohne = Stunden gesamt', Math.round((1.58 + 2.33 + 0.54) * 100) / 100 === zeile('Stunden gesamt')?.[1], zeile('Stunden gesamt'));
  check('Info: „Streumittel gesamt“ beginnt mit Splitt (Reihenfolge der Auswahl), g/m² nicht summiert', zeile('Streumittel gesamt')?.[1] === 'Splitt: Angabe je m² – nicht summiert (15–20 g/m²) – 2 Einsätze', zeile('Streumittel gesamt'));
  const alle = info.filter((r) => r[0] === 'Streumittel gesamt' || r[0] === ' ').map((r) => r[1]);
  check('Info: Salz 2.012,5 kg und Sole 30 Liter genannt', alle.includes('Salz: 2.012,5 kg in 3 Einsätzen') && alle.includes('Sole: 30 Liter in 1 Einsatz'), alle);
  check('Info: Hinweise zu Hand/Maschine und Streumittel', !!zeile('Hand / Maschine') && /g\/m²/.test(zeile('Streumittel')?.[1] ?? ''));
}

console.log('\n[5] CSV');
{
  const csv = XL.operationCsv({ org, properties: props, ops, period, propertyId: null, wetter: null });
  check('UTF-8-BOM am Anfang', csv.charCodeAt(0) === 0xfeff);
  const zeilen = csv.slice(1).split('\r\n');
  check('CRLF, letzte Zeile leer (Zeilenende)', zeilen.at(-1) === '' && !csv.slice(1).replace(/\r\n/g, '').includes('\n'));
  const kopf = zeilen[0].split(';');
  check('Kopfzeile = Spalten der Excel-Einzelliste', gleich(kopf, blatt('Einsätze').columns.map((c) => c.header)), kopf);
  check('Zeilen = Excel-Einzelliste (10, ohne Storno)', zeilen.length - 2 === 10, zeilen.length);
  const z1 = zeilen[1].split(';');
  const i = (h) => kopf.indexOf(h);
  check('Datum TT.MM.JJJJ, Beginn in Ortszeit (05:00 UTC = 06:00 MEZ)', z1[i('Datum')] === '01.12.2026' && z1[i('Beginn')] === '06:00' && z1[i('Ende')] === '06:45', z1.slice(0, 4));
  check('Dezimalkomma: Dauer 0,75', z1[i('Dauer (Std.)')] === '0,75', z1[i('Dauer (Std.)')]);
  check('Ausführung „Hand“, Streumenge als Text „12,5 kg“', z1[i('Ausführung')] === 'Hand' && z1[i('Streumenge')] === '12,5 kg');
  check('ohne Ende: Ende und Dauer leer', zeilen.some((z) => { const f = z.split(';'); return f[i('Streumenge')] === 'eine Schaufel' && f[i('Ende')] === '' && f[i('Dauer (Std.)')] === ''; }));
  // Sommerzeit + Ende am nächsten Tag + Sonderzeichen
  const sommer = XL.operationCsv({
    org,
    properties: [P('px', 'Halle "West"; Tor 2', null)],
    ops: [
      { ...op('px', 'cleared', '2026-07-01T21:30:00Z', 90), notes: '=HYPERLINK("http://x")', performer_name: 'Zeile1\nZeile2', weather: { temp_c: -2, source: 'test', fetched_at: '2026-07-01T21:30:00Z' } },
      { ...op('px', 'cleared', '2026-07-02T08:00:00Z', 30), notes: '-Restschnee', performer_name: '+49 Rufbereitschaft' },
    ],
    period: { from: '2026-07-01', to: '2026-07-02' },
    propertyId: null,
  });
  const s1 = sommer.slice(1).split('\r\n');
  const f = s1[1];
  check('Sommerzeit: 21:30 UTC = 23:30 MESZ, Datum 01.07.2026', f.startsWith('01.07.2026;23:30;'), f.slice(0, 40));
  check('Ende am nächsten Tag mit Datum „02.07.2026 01:00“', f.includes(';02.07.2026 01:00;'), f.slice(0, 60));
  check('Semikolon/Anführungszeichen im Text: in "…" mit ""', f.includes('"Halle ""West""; Tor 2"'), f);
  check('Zeilenumbruch im Feld: in Anführungszeichen', sommer.includes('"Zeile1\nZeile2"'));
  check('Formel-Schutz: =HYPERLINK → \'=HYPERLINK', sommer.includes(`"'=HYPERLINK(""http://x"")"`));
  check('Formel-Schutz: „-Restschnee“ und „+49 …“ mit \'', sommer.includes(";'-Restschnee;") && sommer.includes(";'+49 Rufbereitschaft;"), s1[2]);
  check('Wetter „-2 °C“ lesbar mit echtem Minus (U+2212), ohne \'', sommer.includes(';−2 °C;'), f);
  check('Zahl-Spalten unverändert (keine Anführungszeichen, kein \')', /;1,50;/.test(f), f);
  check('csvZahl: int/dec1/dec2/num', CSV.csvZahl(3, 'int') === '3' && CSV.csvZahl(2.25, 'dec1') === '2.3'.replace('.', ',') && CSV.csvZahl(1, 'dec2') === '1,00' && CSV.csvZahl(2012.5, 'num') === '2012,5');
  check('csvZeit: Kalendertag ohne Zeitzone', CSV.csvZeit('2026-12-24', 'date', 'Europe/Berlin') === '24.12.2026');
}

console.log('\n[6] Speichern ohne Spalte (Rückfall)');
{
  const API = await web('src/winterdex/api.ts');
  const f = API.insertMitAusfuehrung;
  const state = { get ausfCol() { return ausfColStand; } };
  let ausfColStand = null;
  if (f) {
    const ins = async (insert, row) => {
      const r = await f(insert, row);
      // gemerkter Stand: über ausfuehrungSpalte() lesbar, ohne Netz (Merker ist gesetzt → keine Abfrage)
      ausfColStand = await API.ausfuehrungSpalte({ from: () => { throw new Error('keine Abfrage erwartet'); } });
      return r;
    };
    const gesendet = [];
    const ohneSpalte = (r) => {
      gesendet.push({ ...r });
      return Promise.resolve({ error: 'ausfuehrung' in r ? { code: 'PGRST204', message: "Could not find the 'ausfuehrung' column of 'operation' in the schema cache" } : null });
    };
    const r = await ins(ohneSpalte, { id: 'x', notes: 'Hof', ausfuehrung: 'maschine' });
    check('ohne Spalte: zweiter Versuch ohne Feld, gespeichert', !r.error && gesendet.length === 2 && !('ausfuehrung' in gesendet[1]));
    check('… Angabe in der Notiz', gesendet[1].notes === 'Hof [Ausführung: Maschine]', gesendet[1].notes);
    check('… Spalte als fehlend gemerkt', state.ausfCol === false);
    gesendet.length = 0;
    const r2 = await ins(ohneSpalte, { id: 'y', notes: null, ausfuehrung: null });
    check('ohne Angabe: ein Versuch, kein Schlüssel ausfuehrung, Notiz unverändert', !r2.error && gesendet.length === 1 && !('ausfuehrung' in gesendet[0]) && gesendet[0].notes === null);
    gesendet.length = 0;
    const mitSpalte = (r) => {
      gesendet.push({ ...r });
      return Promise.resolve({ error: null });
    };
    await ins(mitSpalte, { id: 'z', notes: null, ausfuehrung: 'hand' });
    check('mit Spalte: ein Versuch mit ausfuehrung = hand, gemerkt', gesendet.length === 1 && gesendet[0].ausfuehrung === 'hand' && state.ausfCol === true);
  }
}

console.log('\n[7] Quelltext-Wächter');
{
  const opsSeite = lies('src/winterdex/pages/Operations.tsx');
  check('CSV-Knopf neben dem Excel-Knopf', /<ExcelButton\s+onExport=\{exportExcel\}[\s\S]{0,200}\/>\s*<ExcelButton\s+onExport=\{exportCsv\}\s+label="CSV"/.test(opsSeite));
  check('CSV und Excel laden über exportDaten (Pro-Sperre requirePro gemeinsam)', /async function exportDaten[\s\S]{0,300}await requirePro\(client\);/.test(opsSeite) && /async function exportCsv\(\) \{\s+const \{ input, name \} = await exportDaten\(\);/.test(opsSeite) && /async function exportExcel\(\) \{\s+const \{ input, name \} = await exportDaten\(\);/.test(opsSeite));
  check('Nachtragen: Feld „Ausführung“ nur bei vorhandener Spalte', opsSeite.includes('...(ausfState.data === true') && opsSeite.includes('ausfuehrung: leseAusfuehrung(v.ausfuehrung),'));
  const erf = lies('src/winterdex/pages/EinsatzErfassen.tsx');
  check('Außendienst: Abschnitt „Ausführung (optional)“, abwählbar, Hinweis zwei Einsätze', erf.includes('Ausführung (optional)') && erf.includes("set({ ausfuehrung: form.ausfuehrung === a ? null : a })") && erf.includes('Beides gemacht? Dann zwei Einsätze anlegen – einen für Hand, einen für Maschine.'));
  check('Außendienst: nur wenn die Spalte nicht sicher fehlt', erf.includes('const ausfZeigen = ausfDa === true || ausfDa === null;') && erf.includes('ausfuehrung: ausfZeigen ? leseAusfuehrung(form.ausfuehrung) : null,'));
  check('Fahrten bleiben ohne Ausführung (formToRecord unverändert, route_run kennt die Spalte nicht)', !lies('src/winterdex/einsatz/amount.ts').includes('ausfuehrung') && !lies('src/winterdex/aussendienst/StreckeFahren.tsx').includes('ausfuehrung'));
  const be = lies('src/winterdex/einsatz/backend.ts');
  check('Außendienst-Senden: Rückfall Ausführung + GPS-Spalten', be.includes('let { error } = await insertMitAusfuehrung(ins, full);') && be.includes('({ error } = await insertMitAusfuehrung(ins, full));'));
  const api = lies('src/winterdex/api.ts');
  check('Listen laden ausfuehrung nur, wenn die Spalte da ist', api.includes("${ausf ? ', ausfuehrung' : ''}") && api.includes("columnExists(sb, 'operation', 'ausfuehrung')"));
  check('Anzeige: Einsatzliste, Objekt, Detail, PDF', ['src/winterdex/pages/Operations.tsx', 'src/winterdex/pages/PropertyDetail.tsx', 'src/winterdex/pages/OperationDetail.tsx', 'src/winterdex/report.ts'].every((f) => lies(f).includes('ausfuehrungText(op.ausfuehrung)')));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
