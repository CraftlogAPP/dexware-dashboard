// WinterDex Monatsbericht für Abrechnung nach Zeit + Zuschlag je Arbeitsmittel + Pauschale je Objekteinsatz
// (Kundenwunsch 03.12.2026) — ohne Browser und ohne Netz.
//   [1] Streumenge lesen (streumenge.ts): App-Format, Tausenderpunkt, Freitext, Umrechnung, nicht lesbar
//   [2] Streumittel-Summen je Objekt + Sorte: nur gleiche Einheiten, g/m² nie summiert, nicht lesbar/ohne Menge gezählt,
//       Stornos nie; Gesamt je Sorte
//   [3] Excel „Je Objekt“: Objekteinsätze + davon mit Streuen, Stunden je Maßnahme und Hand/Gerät/Fahrzeug/ohne Angabe —
//       Summen aus den gerundeten Zeilen, ergeben zusammen die Stunden; Einzelliste mit „Dauer (Min.)“,
//       „Objekteinsatz-Nr.“ und „Ausführung“. Ausführungs-Spalten nur mit Angaben im Zeitraum, dann immer alle (feste
//       Folge); Streumittel-Blatt nur mit Streumengen
//   [4] Blatt „Streumittel“ + Info-Blatt (Gesamt je Sorte, Hinweise)
//   [5] CSV: BOM, Semikolon, CRLF, Dezimalkomma, TT.MM.JJJJ, Ortszeit (Winter/Sommer), Quoting, Formel-Schutz, gleiche
//       Zeilen wie die Excel-Einzelliste
//   [6] Speichern mit Angabe, Datenbank ohne Spalte: Rückfall ohne Feld + Angabe in der Notiz (api.ts insertMitAusfuehrung)
//   [7] Quelltext-Wächter: CSV-Knopf neben Excel (Pro-Sperre gemeinsam), Formulare, Anzeige, Spaltenliste
//   [8] Betriebs-Einstellung „Hand / Gerät / Fahrzeug abfragen“ (erfassung.ts): Standard aus, Server-Antworten, Formulare
//       fragen nur bei an; CSV-Baustein für alle Bereiche (lib/csvDownload.ts, ExcelButton art="csv")
//   [9] Objekteinsätze (objekteinsaetze.ts): überlappend, 30-Minuten-Grenze genau, zwei Mitarbeiter, Storno, ohne Ende,
//       über Mitternacht, Kette, „mit Streuen“, Nummern je Objekt
//   [10] Blatt „Je Mitarbeiter“: Einsätze, Objekte, Stunden, Hand/Gerät/Fahrzeug/ohne, ohne Namen, Stornos nicht
//
//   Aufruf:  node tests/einsatz-abrechnung.test.mjs       (Node ab 22.18, liest die .ts-Dateien direkt)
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
  op('p1', 'cleared', '2026-12-02T05:00:00Z', 80, { ausfuehrung: 'geraet' }),
  op('p1', 'gritted', '2026-12-02T06:00:00Z', 10, { grit_material: 'Salz', grit_amount: '1.500 kg' }),
  op('p1', 'gritted', '2026-12-03T06:00:00Z', 60, { ausfuehrung: 'hand', grit_material: 'Salz', grit_amount: '100 kg', canceled: true, cancel_reason: 'doppelt', canceled_at: '2026-12-03T08:00:00Z' }),
  op('p2', 'gritted', '2026-12-01T06:00:00Z', 30, { ausfuehrung: 'fahrzeug', grit_material: 'Sole', grit_amount: '30 l' }),
  op('p2', 'gritted', '2026-12-02T07:00:00Z', 20, { ausfuehrung: 'hand', grit_material: 'Splitt', grit_amount: '20 g/m²' }),
  op('p2', 'gritted', '2026-12-03T07:00:00Z', 7, { grit_material: 'Splitt', grit_amount: '15 g/m²' }),
  op('p2', 'gritted', '2026-12-04T07:00:00Z', null, { grit_material: 'Splitt', grit_amount: 'eine Schaufel' }),
  op('p3', 'checked_no_action', '2026-12-04T05:00:00Z', 15),
  op('p2', 'cleared_gritted', '2026-12-05T07:00:00Z', 30, { ausfuehrung: 'geraet', grit_material: 'Salz', grit_amount: '' }),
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
  check('Einzelliste: „Dauer (Min.)“ direkt nach „Dauer (Std.)“, ganze Zahl', spalte(ein, 'Dauer (Min.)') === spalte(ein, 'Dauer (Std.)') + 1 && ein.columns[spalte(ein, 'Dauer (Min.)')].kind === 'int');
  check('Einzelliste: „Objekteinsatz-Nr.“ nach „Auftraggeber“, „Ausführung“ direkt nach „Maßnahme“',
    spalte(ein, 'Objekteinsatz-Nr.') === spalte(ein, 'Auftraggeber') + 1 && spalte(ein, 'Ausführung') === spalte(ein, 'Maßnahme') + 1);
  check('Einzelliste: 10 gültige Einsätze (Storno nicht)', ein.rows.length === 10, ein.rows.length);
  const aSp = spalte(ein, 'Ausführung');
  check('Einzelliste (nach Beginn): Hand / Fahrzeug / Gerät / leer', gleich(ein.rows.map((r) => r[aSp]), ['Hand', 'Fahrzeug', 'Gerät', null, 'Hand', null, null, null, 'Hand', 'Gerät']), ein.rows.map((r) => r[aSp]));
  const mSp = spalte(ein, 'Dauer (Min.)');
  check('Dauer (Min.): 45 / 30 / 80 / 10 …, ohne Ende leer', gleich(ein.rows.map((r) => r[mSp]), [45, 30, 80, 10, 20, 7, 15, null, 30, 30]), ein.rows.map((r) => r[mSp]));
  check('Dauer (Min.) passt zu Dauer (Std.) (Std. × 60 auf ±1 Min.)', ein.rows.every((r) => r[mSp] === null || Math.abs(r[spalte(ein, 'Dauer (Std.)')] * 60 - r[mSp]) <= 1));
  const jo = blatt('Je Objekt');
  const H = (name, h) => wert(jo, name, h);
  const STD = ['Std. Geräumt', 'Std. Gestreut', 'Std. Geräumt + gestreut', 'Std. Kontrolliert'];
  const AUSF = ['Std. Hand', 'Std. Gerät', 'Std. Fahrzeug', 'Std. ohne Angabe'];
  check('Je Objekt: Objekteinsätze + davon mit Streuen direkt nach „Einsätze“', spalte(jo, 'Objekteinsätze') === spalte(jo, 'Einsätze') + 1 && spalte(jo, 'davon mit Streuen') === spalte(jo, 'Einsätze') + 2);
  check('Je Objekt: mit Angaben feste Spalten — alle Maßnahmen, Hand, Gerät, Fahrzeug, ohne Angabe (in dieser Folge nach „Stunden“)',
    gleich(jo.columns.slice(spalte(jo, 'Stunden') + 1, spalte(jo, 'Ohne Ende (ohne Stunden)')).map((c) => c.header), [...STD, ...AUSF]));
  check('Wohnanlage Nord: Stunden 2,75 (0,75 + 1,33 + 0,17 + 0,5 — gerundete Zeilen)', H('Wohnanlage Nord', 'Stunden') === 2.75, H('Wohnanlage Nord', 'Stunden'));
  check('… je Maßnahme: Geräumt 1,33 · Gestreut 0,67 · G+g 0,75 · Kontrolliert 0',
    H('Wohnanlage Nord', 'Std. Geräumt') === 1.33 && H('Wohnanlage Nord', 'Std. Gestreut') === 0.67 && H('Wohnanlage Nord', 'Std. Geräumt + gestreut') === 0.75 && H('Wohnanlage Nord', 'Std. Kontrolliert') === 0);
  check('… Hand 1,25 · Gerät 1,33 · Fahrzeug 0 · ohne 0,17 (Storno mit Hand nicht gezählt)',
    H('Wohnanlage Nord', 'Std. Hand') === 1.25 && H('Wohnanlage Nord', 'Std. Gerät') === 1.33 && H('Wohnanlage Nord', 'Std. Fahrzeug') === 0 && H('Wohnanlage Nord', 'Std. ohne Angabe') === 0.17);
  check('Bürohaus Süd: 1,45 Std. = Hand 0,33 + Gerät 0,5 + Fahrzeug 0,5 + ohne 0,12; 1× ohne Ende',
    H('Bürohaus Süd', 'Stunden') === 1.45 && H('Bürohaus Süd', 'Std. Hand') === 0.33 && H('Bürohaus Süd', 'Std. Gerät') === 0.5 && H('Bürohaus Süd', 'Std. Fahrzeug') === 0.5 && H('Bürohaus Süd', 'Std. ohne Angabe') === 0.12 && H('Bürohaus Süd', 'Ohne Ende (ohne Stunden)') === 1);
  check('Objekteinsätze: Wohnanlage Nord 3 (02.12. 05:00–06:20 + 06:00 zusammen), davon mit Streuen 3',
    H('Wohnanlage Nord', 'Objekteinsätze') === 3 && H('Wohnanlage Nord', 'davon mit Streuen') === 3, [H('Wohnanlage Nord', 'Objekteinsätze'), H('Wohnanlage Nord', 'davon mit Streuen')]);
  check('Objekteinsätze: Bürohaus Süd 5 (alle an verschiedenen Tagen), Praxis Mitte 1 ohne Streuen',
    H('Bürohaus Süd', 'Objekteinsätze') === 5 && H('Bürohaus Süd', 'davon mit Streuen') === 5 && H('Praxis Mitte', 'Objekteinsätze') === 1 && H('Praxis Mitte', 'davon mit Streuen') === 0);
  const nSp = spalte(ein, 'Objekteinsatz-Nr.');
  const nrWn = ein.rows.filter((r) => r[spalte(ein, 'Objekt')] === 'Wohnanlage Nord').map((r) => r[nSp]);
  check('Objekteinsatz-Nr. Wohnanlage Nord: 1, 2, 2, 3 (zwei Zeilen einer Gruppe = gleiche Nummer)', gleich(nrWn, [1, 2, 2, 3]), nrWn);
  check('höchste Nummer je Objekt = Objekteinsätze', jo.rows.every((r) => {
    const nrs = ein.rows.filter((x) => x[spalte(ein, 'Objekt')] === r[0]).map((x) => x[nSp]);
    return (nrs.length ? Math.max(...nrs) : 0) === r[spalte(jo, 'Objekteinsätze')];
  }));
  const r2 = (x) => Math.round(x * 100) / 100;
  let stimmig = true;
  for (const row of jo.rows) {
    const st = row[spalte(jo, 'Stunden')];
    const ma = STD.reduce((a, h) => a + row[spalte(jo, h)], 0);
    const au = AUSF.reduce((a, h) => a + row[spalte(jo, h)], 0);
    if (r2(ma) !== st || r2(au) !== st) stimmig = false;
  }
  check('jede Zeile: Summe je Maßnahme = Summe Hand/Gerät/Fahrzeug/ohne = Stunden', stimmig);
  const dauer = ein.rows.reduce((a, r) => a + (r[spalte(ein, 'Dauer (Std.)')] ?? 0), 0);
  const summe = jo.rows.reduce((a, r) => a + r[spalte(jo, 'Stunden')], 0);
  check('Summe „Je Objekt“ = Summe der Dauer-Spalte der Einzelliste', r2(dauer) === r2(summe) && r2(summe) === 4.45, `${dauer} / ${summe}`);

  // Betriebe ohne Ausführung und ohne Streumengen: Liste wie vor dem 03.12. plus die Abrechnungs-Spalten, die es jetzt
  // immer gibt (Dauer in Minuten, Objekteinsatz-Nr., Objekteinsätze, davon mit Streuen) und Blatt „Je Mitarbeiter“
  const BASIS_EINSAETZE = ['Datum', 'Beginn', 'Ende', 'Dauer (Std.)', 'Dauer (Min.)', 'Objekt', 'Adresse', 'Auftraggeber', 'Objekteinsatz-Nr.', 'Maßnahme', 'Streumittel', 'Streumenge', 'Durchgeführt von', 'Wetter (archiviert)', 'GPS-Stempel', 'Notiz', 'Prüfcode'];
  const BASIS_JE_OBJEKT = ['Objekt', 'Adresse', 'Auftraggeber', 'Einsätze', 'Objekteinsätze', 'davon mit Streuen', 'Geräumt', 'Gestreut', 'Geräumt + gestreut', 'Kontrolliert, keine Maßnahme', 'Stunden', 'Ohne Ende (ohne Stunden)', 'Erster Einsatz', 'Letzter Einsatz', 'Storniert'];
  const BASIS_JE_MA = ['Durchgeführt von', 'Einsätze', 'Objekte (Anzahl)', 'Stunden', 'Ohne Ende (ohne Stunden)'];
  const kopf = (s, n) => s.find((x) => x.name === n)?.columns.map((c) => c.header);
  const infoKeys = (s) => s.find((x) => x.name === 'Info').rows.map((r) => (r[0] && typeof r[0] === 'object' ? r[0].v : r[0]));
  const basis = (s) =>
    gleich(kopf(s, 'Einsätze'), BASIS_EINSAETZE) &&
    gleich(kopf(s, 'Je Objekt'), BASIS_JE_OBJEKT) &&
    gleich(kopf(s, 'Je Mitarbeiter'), BASIS_JE_MA) &&
    !s.some((x) => x.name === 'Streumittel') &&
    !infoKeys(s).some((k) => ['Stunden Hand', 'Stunden Gerät', 'Stunden Fahrzeug', 'Stunden ohne Angabe', 'Streumittel gesamt', 'Ausführung', 'Streumittel'].includes(k)) &&
    s.every((x) => x.table === false || x.rows.every((r) => r.length === x.columns.length));
  const ohneAlles = ops.map((o) => ({ ...o, ausfuehrung: null, grit_amount: null }));
  const alt = XL.operationSheets({ org, properties: props, ops: ohneAlles, period, propertyId: null });
  check('ohne Ausführung und ohne Streumengen: nur die Grund-Spalten, kein Streumittel-Blatt, Info ohne Ausführung/Streumittel', basis(alt), JSON.stringify([kopf(alt, 'Einsätze'), kopf(alt, 'Je Objekt'), alt.map((x) => x.name)]));
  check('ältere Datenbank (Feld fehlt ganz, Streumenge leer/Leerzeichen): Grund-Spalten, nichts bricht',
    basis(XL.operationSheets({ org, properties: props, ops: ops.map(({ ausfuehrung, ...o }) => ({ ...o, grit_amount: o.grit_amount ? ' ' : o.grit_amount })), period, propertyId: null })));
  check('Angabe nur bei einem STORNIERTEN Einsatz: keine Ausführungs-Spalten',
    basis(XL.operationSheets({ org, properties: props, ops: ohneAlles.map((o) => (o.canceled ? { ...o, ausfuehrung: 'fahrzeug', grit_amount: '5 kg' } : o)), period, propertyId: null })));
  check('frühere Entwurfs-Werte („maschine“) zählen als nicht angegeben',
    basis(XL.operationSheets({ org, properties: props, ops: ohneAlles.map((o) => ({ ...o, ausfuehrung: 'maschine' })), period, propertyId: null })));
  const nurStreu = XL.operationSheets({ org, properties: props, ops: ops.map((o) => ({ ...o, ausfuehrung: null })), period, propertyId: null });
  check('nur Streumengen: Grund-Spalten, Blatt „Streumittel“ + Info-Summen da',
    gleich(kopf(nurStreu, 'Einsätze'), BASIS_EINSAETZE) && gleich(kopf(nurStreu, 'Je Objekt'), BASIS_JE_OBJEKT) && nurStreu.some((x) => x.name === 'Streumittel') &&
      infoKeys(nurStreu).includes('Streumittel gesamt') && !infoKeys(nurStreu).includes('Stunden Hand'));
  // nur eine Ausführung (alle Gerät): trotzdem alle Ausführungs- und Maßnahmen-Spalten (feste Folge für Formeln)
  const nurGeraet = ops.filter((o) => !o.canceled && o.ended_at).map((o) => ({ ...o, action: 'cleared', ausfuehrung: 'geraet', grit_amount: null }));
  const ng = XL.operationSheets({ org, properties: props, ops: nurGeraet, period, propertyId: null });
  const joG = ng.find((x) => x.name === 'Je Objekt');
  check('nur „Gerät“ im Monat: trotzdem dieselben Spalten (Formeln bleiben gültig), Hand/Fahrzeug/ohne = 0',
    gleich(kopf(ng, 'Je Objekt'), kopf(sheets, 'Je Objekt')) && joG.rows.every((r) => r[spalte(joG, 'Std. Hand')] === 0 && r[spalte(joG, 'Std. Fahrzeug')] === 0 && r[spalte(joG, 'Std. ohne Angabe')] === 0 && r[spalte(joG, 'Std. Gerät')] === r[spalte(joG, 'Stunden')]));
  check('alle Blätter: Zeilenlänge = Spaltenzahl (Tabellen)', sheets.filter((s) => s.table !== false).every((s) => s.rows.every((r) => r.length === s.columns.length)));
  check('Blatt-Reihenfolge: Einsätze, Je Objekt, Je Mitarbeiter, Streumittel, Storniert, Info', gleich(sheets.map((s) => s.name), ['Einsätze', 'Je Objekt', 'Je Mitarbeiter', 'Streumittel', 'Storniert', 'Info']), sheets.map((s) => s.name));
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
  check('Info: Stunden Hand 1,58 / Gerät 1,83 / Fahrzeug 0,5 / ohne Angabe 0,54',
    zeile('Stunden Hand')?.[1] === 1.58 && zeile('Stunden Gerät')?.[1] === 1.83 && zeile('Stunden Fahrzeug')?.[1] === 0.5 && zeile('Stunden ohne Angabe')?.[1] === 0.54,
    JSON.stringify(['Hand', 'Gerät', 'Fahrzeug', 'ohne Angabe'].map((a) => zeile(`Stunden ${a}`))));
  check('Info: Hand + Gerät + Fahrzeug + ohne = Stunden gesamt', Math.round((1.58 + 1.83 + 0.5 + 0.54) * 100) / 100 === zeile('Stunden gesamt')?.[1], zeile('Stunden gesamt'));
  check('Info: Objekteinsätze 9, davon mit Streuen 8', zeile('Objekteinsätze')?.[1] === 9 && zeile('davon mit Streuen')?.[1] === 8, JSON.stringify([zeile('Objekteinsätze'), zeile('davon mit Streuen')]));
  check('Info: Regel „Objekteinsatz“ mit 30 Minuten', /höchstens 30 Minuten/.test(zeile('Objekteinsatz')?.[1] ?? ''), zeile('Objekteinsatz'));
  check('Info: Aufrunden auf angefangene 5 Minuten mit Formel', (zeile('Aufrunden')?.[1] ?? '').startsWith('Aufrunden auf angefangene 5 Minuten: =AUFRUNDEN(Zelle/5;0)*5'), zeile('Aufrunden'));
  check('Info: „Streumittel gesamt“ beginnt mit Splitt (Reihenfolge der Auswahl), g/m² nicht summiert', zeile('Streumittel gesamt')?.[1] === 'Splitt: Angabe je m² – nicht summiert (15–20 g/m²) – 2 Einsätze', zeile('Streumittel gesamt'));
  const alle = info.filter((r) => r[0] === 'Streumittel gesamt' || r[0] === ' ').map((r) => r[1]);
  check('Info: Salz 2.012,5 kg und Sole 30 Liter genannt', alle.includes('Salz: 2.012,5 kg in 3 Einsätzen') && alle.includes('Sole: 30 Liter in 1 Einsatz'), alle);
  check('Info: Hinweise zu Ausführung und Streumittel', /Schneefräse/.test(zeile('Ausführung')?.[1] ?? '') && /g\/m²/.test(zeile('Streumittel')?.[1] ?? ''));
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
    const r = await ins(ohneSpalte, { id: 'x', notes: 'Hof', ausfuehrung: 'fahrzeug' });
    check('ohne Spalte: zweiter Versuch ohne Feld, gespeichert', !r.error && gesendet.length === 2 && !('ausfuehrung' in gesendet[1]));
    check('… Angabe in der Notiz', gesendet[1].notes === 'Hof [Ausführung: Fahrzeug]', gesendet[1].notes);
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
  check('CSV-Knopf (klein, art="csv") direkt neben dem Excel-Knopf', /<ExcelButton\s+onExport=\{exportExcel\}[\s\S]{0,200}\/>\s*<ExcelButton\s+art="csv"\s+onExport=\{exportCsv\}/.test(opsSeite));
  check('CSV und Excel laden über exportDaten (Pro-Sperre requirePro gemeinsam)', /async function exportDaten[\s\S]{0,300}await requirePro\(client\);/.test(opsSeite) && /async function exportCsv\(\) \{\s+const \{ input, name \} = await exportDaten\(\);/.test(opsSeite) && /async function exportExcel\(\) \{\s+const \{ input, name \} = await exportDaten\(\);/.test(opsSeite));
  check('Nachtragen: Feld „Ausführung“ nur, wenn der Betrieb fragt UND die Spalte da ist', opsSeite.includes('...(ausfAbfragen === true && ausfState.data === true') && opsSeite.includes('const ausfAbfragen = useAusfuehrungAbfragen();') && opsSeite.includes('ausfuehrung: leseAusfuehrung(v.ausfuehrung),'));
  const erf = lies('src/winterdex/pages/EinsatzErfassen.tsx');
  check('Außendienst: Abschnitt „Ausführung (optional)“, abwählbar, Hilfszeile Gerät/Fahrzeug', erf.includes('Ausführung (optional)') && erf.includes("set({ ausfuehrung: form.ausfuehrung === a ? null : a })") && erf.includes('{AUSFUEHRUNG_HILFE}'));
  check('Außendienst: nur wenn der Betrieb fragt und die Spalte nicht sicher fehlt (Prüfung abgeschlossen)', erf.includes('const ausfZeigen = ausfuehrungFragen(ausfAbfragen, ausfDa) && ausfDa !== undefined;') && erf.includes('const ausfAbfragen = useAusfuehrungAbfragen();') && erf.includes('ausfuehrung: ausfZeigen ? leseAusfuehrung(form.ausfuehrung) : null,'));
  check('Fahrten bleiben ohne Ausführung (formToRecord unverändert, route_run kennt die Spalte nicht)', !lies('src/winterdex/einsatz/amount.ts').includes('ausfuehrung') && !lies('src/winterdex/aussendienst/StreckeFahren.tsx').includes('ausfuehrung'));
  const be = lies('src/winterdex/einsatz/backend.ts');
  check('Außendienst-Senden: Rückfall Ausführung + GPS-Spalten', be.includes('let { error } = await insertMitAusfuehrung(ins, full);') && be.includes('({ error } = await insertMitAusfuehrung(ins, full));'));
  const api = lies('src/winterdex/api.ts');
  check('Listen laden ausfuehrung nicht, wenn die Spalte sicher fehlt', api.includes("${ausf !== false ? ', ausfuehrung' : ''}") && api.includes("columnExists(sb, 'operation', 'ausfuehrung')"));
  check('Anzeige: Einsatzliste, Objekt, Detail, PDF', ['src/winterdex/pages/Operations.tsx', 'src/winterdex/pages/PropertyDetail.tsx', 'src/winterdex/pages/OperationDetail.tsx', 'src/winterdex/report.ts'].every((f) => lies(f).includes('ausfuehrungText(op.ausfuehrung)')));
}

console.log('\n[8] Betriebs-Einstellung „Hand / Gerät / Fahrzeug abfragen“ + CSV-Baustein');
{
  const E = await web('src/winterdex/erfassung.ts');
  check('Spalte fehlt / kein Betrieb → null (nie fragen)', E.ausfuehrungAbfragenVon(null) === null && E.ausfuehrungAbfragenVon({ id: 'o', name: 'x' }) === null);
  check('Standard aus, nur echtes true = an', E.ausfuehrungAbfragenVon({ ausfuehrung_abfragen: false }) === false && E.ausfuehrungAbfragenVon({ ausfuehrung_abfragen: null }) === false && E.ausfuehrungAbfragenVon({ ausfuehrung_abfragen: 'true' }) === false && E.ausfuehrungAbfragenVon({ ausfuehrung_abfragen: true }) === true);
  check('fragen nur bei an und Spalte nicht sicher fehlend',
    E.ausfuehrungFragen(true, true) && E.ausfuehrungFragen(true, null) && !E.ausfuehrungFragen(true, false) && !E.ausfuehrungFragen(false, true) && !E.ausfuehrungFragen(null, true) && !E.ausfuehrungFragen(undefined, true));
  check('Antwort {ok, an}', gleich(E.erfassungAntwort({ ok: true, an: true }, null), { art: 'ok', an: true }) && gleich(E.erfassungAntwort([{ ok: true, an: false }], null), { art: 'ok', an: false }));
  check('Antwort keine_rechte → Text „Inhaber oder Verwalter“', E.erfassungAntwort({ fehler: 'keine_rechte' }, null).text === E.TEXT_ERFASSUNG_KEINE_RECHTE && /Inhaber oder Verwalter/.test(E.TEXT_ERFASSUNG_KEINE_RECHTE));
  check('RPC fehlt (PGRST202 / 42883) → „fehlt“ (Hinweis Server-Update statt Fehler)', E.erfassungAntwort(null, { code: 'PGRST202', message: 'Could not find the function' }).art === 'fehlt' && E.erfassungAntwort(null, { code: '42883', message: 'x' }).art === 'fehlt');
  check('Netz weg → Netz-Text; unerwartet → Fehler', /Verbindung/.test(E.erfassungAntwort(null, { message: 'Failed to fetch' }).text) && E.erfassungAntwort({ ok: true }, null).art === 'fehler');
  check('Stand-Texte an/aus', /^An/.test(E.erfassungStand(true)) && /^Aus/.test(E.erfassungStand(false)) && /Server-Update/.test(E.TEXT_ERFASSUNG_SERVER_UPDATE));
  const karte = lies('src/winterdex/ErfassungKarte.tsx');
  check('Karte: nur Inhaber/Verwalter (darf), RPC set_ausfuehrung_abfragen, ohne Server gesperrt + Hinweis',
    karte.includes('if (!darf) return null;') && karte.includes("client.rpc('set_ausfuehrung_abfragen', { p_org: orgId, p_an: !an })") && karte.includes('disabled={busy || ohneServer}') && karte.includes('{TEXT_ERFASSUNG_SERVER_UPDATE}') && karte.includes('merkeAusfuehrungAbfragen(orgId, r.an)'));
  const team = lies('src/components/TeamPage.tsx');
  check('Team-Seite: Karte direkt unter „Streumittel“, nur WinterDex, darf = canTeam', /<StreumittelKarte [^\n]*\/>\}\n\n\s*\{\/\*[^\n]*\*\/\}\n\s*\{app\.id === 'winterdex' && orgCtx && <ErfassungKarte client=\{client\} orgId=\{orgCtx\.org\.id\} darf=\{canTeam\} \/>\}/.test(team));
  check('Außendienst lädt die Einstellung beim Zurückkehren still nach', lies('src/winterdex/aussendienst/Aussendienst.tsx').includes('useAusfuehrungAbfragenNachladen(nachladeClient, orgId);'));
  const dl = lies('src/lib/csvDownload.ts');
  check('CSV-Baustein: downloadCsv(name, blatt) = eine Zeile für jede Excel-Liste', /export function downloadCsv\(fileName: string, sheet: XlsxSheet, opts: \{ timeZone\?: string \} = \{\}\): void \{\n\s+saveCsvText\(fileName, sheetToCsv\(sheet, opts\)\);/.test(dl));
  const btn = lies('src/components/ExcelButton.tsx');
  check('ExcelButton art="csv": Text „CSV“, kleiner Knopf, eigenes Symbol, eigener Fehlertext',
    btn.includes("label = art === 'csv' ? 'CSV' : 'Excel-Liste'") && btn.includes("className = art === 'csv' ? 'btn ghost small' : 'btn ghost'") && btn.includes('<FileText className="i" aria-hidden />') && btn.includes('Die CSV-Datei konnte nicht erstellt werden.'));
  check('WinterDex speichert CSV über den Baustein', lies('src/winterdex/exportActions.ts').includes('saveCsvText(fileName, csv);'));
}

console.log('\n[9] Objekteinsätze (Gruppierung)');
{
  const OE = await web('src/winterdex/objekteinsaetze.ts');
  check('Konstante an einer Stelle: 30 Minuten', OE.OBJEKTEINSATZ_LUECKE_MIN === 30 && !/\b30\b/.test(lies('src/winterdex/exportLists.ts').replace(/\/\/.*$/gm, '').replace(/[0-9]{4}-[0-9]{2}-[0-9]{2}/g, '')));
  let k = 0;
  // e(objekt, Beginn ISO, Minuten | null, Maßnahme, extra)
  const e = (p, start, min, action = 'cleared', extra = {}) => ({ id: `g${++k}`, property_id: p, started_at: start, ended_at: min === null ? null : new Date(Date.parse(start) + min * 60000).toISOString(), action, canceled: false, ...extra });
  const zahl = (xs) => OE.objekteinsaetze(xs).gruppen.length;
  const T = '2026-12-10T';
  check('überlappend (zwei Mitarbeiter gleichzeitig, Hand + Gerät) = 1', zahl([e('a', T + '05:00:00Z', 60), e('a', T + '05:10:00Z', 40)]) === 1);
  check('Lücke genau 30 Min. (Ende 06:00 → Beginn 06:30) = 1', zahl([e('a', T + '05:00:00Z', 60), e('a', T + '06:30:00Z', 10)]) === 1);
  check('Lücke 30 Min. + 1 s = 2', zahl([e('a', T + '05:00:00Z', 60), e('a', T + '06:30:01Z', 10)]) === 2);
  check('Lücke 31 Min. = 2', zahl([e('a', T + '05:00:00Z', 60), e('a', T + '06:31:00Z', 10)]) === 2);
  check('nacheinander Hand, dann Fahrzeug (direkt anschließend) = 1', zahl([e('a', T + '05:00:00Z', 30, 'cleared', { ausfuehrung: 'hand' }), e('a', T + '05:30:00Z', 20, 'cleared', { ausfuehrung: 'fahrzeug' })]) === 1);
  check('Kette: A–B–C je 20 Min. Pause (A bis C > 30 Min.) = 1', zahl([e('a', T + '05:00:00Z', 10), e('a', T + '05:30:00Z', 10), e('a', T + '06:00:00Z', 10)]) === 1);
  check('langer Einsatz umschließt späteren Beginn: Ende zählt als Maximum', zahl([e('a', T + '05:00:00Z', 120), e('a', T + '05:10:00Z', 5), e('a', T + '07:20:00Z', 5)]) === 1);
  check('verschiedene Objekte gleichzeitig = 2', zahl([e('a', T + '05:00:00Z', 30), e('b', T + '05:00:00Z', 30)]) === 2);
  check('Storno zählt nicht (auch nicht als Brücke)', zahl([e('a', T + '05:00:00Z', 10), e('a', T + '05:30:00Z', 10, 'cleared', { canceled: true }), e('a', T + '06:00:00Z', 10)]) === 2);
  check('nur Stornos = 0', zahl([e('a', T + '05:00:00Z', 10, 'cleared', { canceled: true })]) === 0);
  check('ohne Ende: Beginn = Ende (05:00 ohne Ende, 05:30 = 1; 05:31 = 2)',
    zahl([e('a', T + '05:00:00Z', null), e('a', T + '05:30:00Z', 10)]) === 1 && zahl([e('a', T + '05:00:00Z', null), e('a', T + '05:31:00Z', 10)]) === 2);
  check('Ende vor Beginn (unplausibel): wie ohne Ende', zahl([{ ...e('a', T + '05:00:00Z', 10), ended_at: T + '04:00:00Z' }, e('a', T + '05:40:00Z', 10)]) === 2);
  check('über Mitternacht (23:50–00:10, dann 00:30) = 1', zahl([e('a', '2026-12-10T22:50:00Z', 20), e('a', '2026-12-10T23:30:00Z', 10)]) === 1);
  check('nächster Tag gleiche Uhrzeit = 2', zahl([e('a', '2026-12-10T05:00:00Z', 30), e('a', '2026-12-11T05:00:00Z', 30)]) === 2);
  check('Reihenfolge der Eingabe egal (unsortiert)', zahl([e('a', T + '06:00:00Z', 10), e('a', T + '05:00:00Z', 40), e('a', T + '05:50:00Z', 5)]) === 1);
  const r = OE.objekteinsaetze([
    e('a', T + '05:00:00Z', 30, 'cleared'),
    e('a', T + '05:20:00Z', 30, 'gritted'),
    e('a', T + '09:00:00Z', 30, 'cleared'),
    e('b', T + '04:00:00Z', 20, 'cleared_gritted'),
    e('a', T + '12:00:00Z', 10, 'checked_no_action'),
  ]);
  const z = OE.objekteinsatzZahlen(r.gruppen);
  check('mit Streuen: Gruppe mit einem „Gestreut“ zählt, reines Räumen/Kontrolle nicht', z.get('a').anzahl === 3 && z.get('a').mitStreuen === 1 && z.get('b').anzahl === 1 && z.get('b').mitStreuen === 1, JSON.stringify([...z]));
  const nrs = [...r.nrVon.entries()].map(([id, nr]) => `${id}:${nr}`).join(' ');
  check('Nummern je Objekt zeitlich ab 1 (a: 1,1,2,3; b: 1)', nrs.includes(`g${k - 4}:1`) && nrs.includes(`g${k - 3}:1`) && nrs.includes(`g${k - 2}:2`) && nrs.includes(`g${k}:3`) && nrs.includes(`g${k - 1}:1`), nrs);
  check('Regeltext nennt die Konstante', OE.OBJEKTEINSATZ_REGEL.includes(`höchstens ${OE.OBJEKTEINSATZ_LUECKE_MIN} Minuten`));
  // in der Liste: zwei Mitarbeiter gleichzeitig = eine Nummer, ein Objekteinsatz
  const zwei = XL.operationSheets({
    org,
    properties: [P('pz', 'Markt Ost', null)],
    ops: [
      op('pz', 'cleared', '2026-12-10T05:00:00Z', 60, { performer_name: 'A', ausfuehrung: 'hand' }),
      op('pz', 'cleared_gritted', '2026-12-10T05:05:00Z', 45, { performer_name: 'B', ausfuehrung: 'geraet' }),
      op('pz', 'cleared', '2026-12-10T06:10:00Z', 20, { performer_name: 'A', ausfuehrung: 'fahrzeug' }),
      op('pz', 'cleared', '2026-12-10T05:30:00Z', 20, { performer_name: 'C', canceled: true }),
    ],
    period,
    propertyId: null,
  });
  const ez = zwei.find((x) => x.name === 'Einsätze');
  const jz = zwei.find((x) => x.name === 'Je Objekt');
  check('Liste: 3 gültige Zeilen, alle Objekteinsatz-Nr. 1; Je Objekt 3 Einsätze = 1 Objekteinsatz, mit Streuen 1',
    ez.rows.every((r0) => r0[spalte(ez, 'Objekteinsatz-Nr.')] === 1) && ez.rows.length === 3 && jz.rows[0][spalte(jz, 'Einsätze')] === 3 && jz.rows[0][spalte(jz, 'Objekteinsätze')] === 1 && jz.rows[0][spalte(jz, 'davon mit Streuen')] === 1);
}

console.log('\n[10] Blatt „Je Mitarbeiter“');
{
  const ma = blatt('Je Mitarbeiter');
  check('Spalten: Durchgeführt von, Einsätze, Objekte (Anzahl), Stunden, Std. Hand/Gerät/Fahrzeug/ohne Angabe, Ohne Ende',
    gleich(ma.columns.map((c) => c.header), ['Durchgeführt von', 'Einsätze', 'Objekte (Anzahl)', 'Stunden', 'Std. Hand', 'Std. Gerät', 'Std. Fahrzeug', 'Std. ohne Angabe', 'Ohne Ende (ohne Stunden)']));
  check('kein Lohn, keine Bewertung (keine Euro-/Lohn-Spalten)', !ma.columns.some((c) => /€|Lohn|Satz|Bewert/i.test(c.header)));
  const A = ma.rows.find((r) => r[0] === 'Mitarbeiter A');
  check('Testdaten (alle „Mitarbeiter A“): 10 Einsätze, 3 Objekte, 4,45 Std. = Summe der Ausführungen, 1× ohne Ende',
    ma.rows.length === 1 && A[1] === 10 && A[2] === 3 && A[3] === 4.45 && Math.round((A[4] + A[5] + A[6] + A[7]) * 100) / 100 === 4.45 && A[8] === 1, JSON.stringify(A));
  const drei = XL.operationSheets({
    org,
    properties: props,
    ops: [
      op('p1', 'cleared', '2026-12-10T05:00:00Z', 60, { performer_name: 'S. Novak', ausfuehrung: 'geraet' }),
      op('p1', 'cleared', '2026-12-10T05:00:00Z', 60, { performer_name: 'M. Huber ', ausfuehrung: 'hand' }),
      op('p2', 'gritted', '2026-12-10T07:00:00Z', 15, { performer_name: 'M. Huber', ausfuehrung: 'fahrzeug' }),
      op('p2', 'gritted', '2026-12-11T07:00:00Z', 15, { performer_name: 'M. Huber', ausfuehrung: 'fahrzeug', canceled: true }),
      op('p3', 'checked_no_action', '2026-12-10T08:00:00Z', 6, { performer_name: '' }),
    ],
    period,
    propertyId: null,
  });
  const m3 = drei.find((x) => x.name === 'Je Mitarbeiter');
  const nach = (n) => m3.rows.find((r) => r[0] === n);
  check('Name mit Leerzeichen am Ende = gleicher Mitarbeiter, Storno nicht gezählt', nach('M. Huber')?.[1] === 2 && nach('M. Huber')?.[2] === 2 && nach('M. Huber')?.[3] === 1.25 && nach('M. Huber')?.[4] === 1 && nach('M. Huber')?.[6] === 0.25, JSON.stringify(nach('M. Huber')));
  check('zweiter Mitarbeiter gleichzeitig: eigene Zeile, Gerät 1', nach('S. Novak')?.[1] === 1 && nach('S. Novak')?.[5] === 1);
  check('ohne Namen: eigene Zeile „(ohne Namen)“ ganz unten, ohne Angabe 0,1', m3.rows.at(-1)[0] === '(ohne Namen)' && m3.rows.at(-1)[7] === 0.1, JSON.stringify(m3.rows.at(-1)));
  check('alphabetisch (M. Huber vor S. Novak)', m3.rows[0][0] === 'M. Huber' && m3.rows[1][0] === 'S. Novak');
  const ohneA = XL.operationSheets({ org, properties: props, ops: ops.map((o) => ({ ...o, ausfuehrung: null })), period, propertyId: null }).find((x) => x.name === 'Je Mitarbeiter');
  check('ohne Ausführung im Zeitraum: Je Mitarbeiter ohne Std.-Hand/Gerät/Fahrzeug-Spalten', gleich(ohneA.columns.map((c) => c.header), ['Durchgeführt von', 'Einsätze', 'Objekte (Anzahl)', 'Stunden', 'Ohne Ende (ohne Stunden)']));
  check('CSV bleibt die Einzelliste (erstes Blatt)', XL.operationCsv({ org, properties: props, ops, period, propertyId: null }).split('\r\n')[0].includes('Objekteinsatz-Nr.') && !XL.operationCsv({ org, properties: props, ops, period, propertyId: null }).includes('Objekte (Anzahl)'));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
