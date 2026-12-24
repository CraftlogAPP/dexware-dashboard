// ObjektDex: Wer nur einen Mangel gemeldet hat (keine Leistung), heißt „Mangel gemeldet“ statt „Kontrolle vor Ort“ und zählt nirgends
// als Einsatz, auch nicht als stornierter. In der Rechnung ist so ein Eintrag nicht von selbst angehakt. Gleiche Regel wie in der App
// (mobile/src/lib/nachweisRegeln.ts) und auf der Seite für den Auftraggeber.
// Aufruf:  node tests/objektdex-mangel-gemeldet.test.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { check, ende, lade, quelle } from './q-helfer.mjs';

// parts.tsx enthält React-Bausteine, die node nicht lädt. Die Berichte brauchen daraus nur zwei Uhrzeit-Funktionen.
const PARTS = 'data:text/javascript,export const fmtTimeB=(x)=>x.slice(11,16);export const fmtDateTimeB=(x)=>String(x)';
registerHooks({ resolve: (spec, ctx, next) => (spec === './parts' ? { url: PARTS, shortCircuit: true } : next(spec, ctx)) });

const { einsaetzeMitMangel, nurMangel, vorabAngehakt } = await lade('src/objektdex/nachweisRegeln.ts');
const { buildReportHtml, einsatzTabelle, fotoBloecke } = await lade('src/objektdex/report.ts');
const { kennzahlen } = await lade('src/objektdex/jahresnachweis.ts');
const { buildJahresnachweisHtml } = await lade('src/objektdex/jahresnachweisPdf.ts');
const { einsatzSheets } = await lade('src/objektdex/exportEinsaetze.ts');
const K = await lade('src/objektdex/rechnung/kern.ts');
const V = await lade('src/objektdex/rechnung/vorlage.ts');
const J = JSON.stringify;

const op = (id, stunde, leistungen, mehr = {}) => ({
  id, property_id: 'p1', started_at: `2026-12-02T${stunde}:00:00Z`, ended_at: `2026-12-02T${stunde}:30:00Z`, lat: 48.2, lng: 16.3, gps_accuracy_m: 6, gps_mocked: false, distance_m: 9,
  service_ids: leistungen.map((n) => 's-' + n), services: leistungen.map((n) => ({ id: 's-' + n, name: n, cadence: 'weekly' })), photo_count: 0, notes: null, performer_name: 'Max',
  received_at: null, entry_hash: id.padEnd(20, '0'), canceled: false, cancel_reason: null, canceled_at: null, ...mehr,
});
const storno = { canceled: true, cancel_reason: 'Irrtum', canceled_at: '2026-12-03T08:00:00Z' };
const ops = [
  op('rasen', '07', ['Rasen']),
  op('kontrolle', '08', []),
  op('mangel', '09', [], { photo_count: 1, notes: 'Schloss klemmt' }),
  op('beides', '10', ['Kehren']),
  op('storno', '11', ['Rasen'], storno),
  op('mangelStorno', '12', [], storno),
];
const defect = (id, operation_id, mehr = {}) => ({ id, property_id: 'p1', operation_id, text: 'Text ' + id, photo_count: 0, reporter_name: 'Max', created_at: '2026-12-02T09:00:00Z', entry_hash: null, status: 'open', resolved_at: null, resolved_name: null, resolved_note: null, ...mehr });
const defects = [defect('a', 'mangel'), defect('b', 'beides'), defect('c', 'mangelStorno', { status: 'done', resolved_at: '2026-12-02T15:00:00Z' }), defect('d', null)];

// ── Regel ────────────────────────────────────────────────────────────────────
const mit = einsaetzeMitMangel(defects);
check('nur Einsätze mit Mangel, offen oder erledigt', J([...mit].sort()) === J(['beides', 'mangel', 'mangelStorno']));
check('nur Mangel: ohne Leistung und mit Mangel', J(ops.filter((o) => nurMangel(o, mit)).map((o) => o.id)) === J(['mangel', 'mangelStorno']));
check('Leistung nur als Kennung (Name fehlt) zählt weiter als Leistung', !nurMangel({ id: 'mangel', service_ids: ['s1'], services: [] }, mit));
check('Rechnung: reine Mangel-Meldung nicht angehakt, Rest schon', J(ops.filter((o) => vorabAngehakt(o, mit)).map((o) => o.id)) === J(['rasen', 'kontrolle', 'beides', 'storno']));
check('Rechnung: Mängel nicht geladen → kein Eintrag ohne Leistung angehakt', J(ops.filter((o) => vorabAngehakt(o, null)).map((o) => o.id)) === J(['rasen', 'beides', 'storno']));

// ── PDF-Nachweis ─────────────────────────────────────────────────────────────
const zeilen = (html) => Object.fromEntries([...html.matchAll(/<tr(?: class="cx")?><td><span[^]*?<\/tr>/g)].map((m) => [m[0].match(/mono small">([a-zA-Z]+)0*</)?.[1], m[0].match(/<\/td><td>([^]*?)<\/td>/)[1]]));
const t = zeilen(einsatzTabelle(ops, mit));
check('Tabelle: „Mangel gemeldet“ mit Notiz, echte Kontrolle bleibt', t.mangel === 'Mangel gemeldet<div class="small">Schloss klemmt</div>' && t.kontrolle === 'Kontrolle vor Ort', t);
check('Tabelle: mit Leistung steht die Leistung', t.rasen === 'Rasen' && t.beides === 'Kehren');
check('Tabelle: storniert heißt durchgestrichen „Mangel gemeldet“', t.mangelStorno.startsWith('<s>Mangel gemeldet</s><br><b style="color:#B91C1C">STORNIERT</b>') && t.storno.startsWith('<s>Rasen</s>'), t.mangelStorno);
check('Tabelle ohne Angabe der Mängel wie bisher', zeilen(einsatzTabelle(ops)).mangel.startsWith('Kontrolle vor Ort'));
const FOTO = 'data:image/png;base64,AAAA';
const fotos = new Map([['mangel', [FOTO]], ['kontrolle', [FOTO]], ['rasen', [FOTO]]]);
check('Fotos: Überschrift nennt es auch dort, nie leer', J([...fotoBloecke(ops, fotos, mit).matchAll(/<\/b> · ([^<]*)<\/div>/g)].map((m) => m[1])) === J(['Rasen', 'Kontrolle vor Ort', 'Mangel gemeldet']));
const property = { id: 'p1', name: 'WEG 1', address: 'Weg 1', customer_name: 'HV' };
const bericht = (mehr = {}) => buildReportHtml({ orgName: 'Huber', property, periodLabel: 'Dezember 2026', sollIst: [], services: [], ops, defects, opPhotos: fotos, defectPhotos: new Map(), pro: true, ...mehr });
const kpi = (html) => [...html.matchAll(/<div class="kpi"><span class="small">[^<]*<\/span><b>([^<]*)<\/b>/g)].map((m) => m[1]).join('|');
check('Kopf: 3 Einsätze, 1 storniert, 4 Mängel', kpi(bericht()) === '3|1|4', kpi(bericht()));
check('Kopf: Mangel nicht im Zeitraum, Eintrag zählt trotzdem nicht', kpi(bericht({ defects: [], mitMangel: mit })) === '3|1|0', kpi(bericht({ defects: [], mitMangel: mit })));

// ── Ganzjahres-Nachweis ──────────────────────────────────────────────────────
const k = kennzahlen({ wdOps: null, odOps: ops, mitMangel: mit, sollIst: [], maengel: defects }).objekt;
check('Kennzahlen: 3 Einsätze, 1 storniert, 2 Leistungen', k.einsaetze === 3 && k.storniert === 1 && k.leistungen === 2 && k.maengel === 4, k);
const jahr = buildJahresnachweisHtml({ betrieb: 'Huber', objekt: property, zeitraum: { from: '2026-01-01', to: '2026-12-31', label: '2026' }, fotos: true, od: { sollIst: [], services: [], ops, defects: [], mitMangel: mit, opPhotos: fotos, defectPhotos: new Map(), pro: true }, wd: null });
check('PDF: gleiche Zahlen und Namen', /Einsätze: 3 \(\+ 1 storniert/.test(jahr) && zeilen(jahr).mangel.startsWith('Mangel gemeldet') && zeilen(jahr).kontrolle === 'Kontrolle vor Ort', zeilen(jahr));

// ── Excel-Liste ──────────────────────────────────────────────────────────────
const liste = (mehr = {}) => einsatzSheets({ orgName: 'Huber', properties: [{ ...property, active: true }], ops, mitMangel: mit, from: '2026-12-01', to: '2026-12-31', propertyId: null, person: '', ...mehr });
const sh = Object.fromEntries(liste().map((s) => [s.name, s]));
const spalte = (s, kopf) => s.rows.map((r) => r[s.columns.findIndex((c) => c.header === kopf)]);
check('Blätter in dieser Reihenfolge', J(Object.keys(sh)) === J(['Einsätze', 'Je Objekt', 'Je Leistung', 'Storniert', 'Mangel gemeldet', 'Info']), Object.keys(sh));
check('„Einsätze“ und „Storniert“ ohne reine Mangel-Einträge', J(spalte(sh['Einsätze'], 'Leistungen')) === J(['Rasen', 'Kontrolle vor Ort', 'Kehren']) && J(spalte(sh.Storniert, 'Leistungen')) === J(['Rasen']));
check('Summen je Objekt: 3 Einsätze, 1,5 Stunden, 1 storniert', J([spalte(sh['Je Objekt'], 'Einsätze'), spalte(sh['Je Objekt'], 'Stunden'), spalte(sh['Je Objekt'], 'Storniert')]) === J([[3], [1.5], [1]]), sh['Je Objekt'].rows);
check('„Je Leistung“ kennt „Mangel gemeldet“ nicht', J(spalte(sh['Je Leistung'], 'Leistung').sort()) === J(['Kehren', 'Kontrolle vor Ort', 'Rasen']));
const mb = sh['Mangel gemeldet'];
check('eigenes Blatt mit Zeit, GPS, Notiz, Prüfcode und Storno', mb.rows.length === 2 && mb.rows.every((r) => r.length === mb.columns.length) && spalte(mb, 'GPS-Stempel')[0] === 'ja (±6 m)' && spalte(mb, 'Notiz')[0] === 'Schloss klemmt' && spalte(mb, 'Prüfcode')[0] === 'mangel000000' && J(spalte(mb, 'Storno-Grund')) === J([null, 'Irrtum']), mb.rows);
check('Info nennt Anzahl und Blatt', J(sh.Info.rows).includes('2 (eigenes Blatt „Mangel gemeldet“, zählt nicht als Einsatz)'));
check('ohne solche Einträge kein Blatt und keine Info-Zeile', !/Mangel gemeldet/.test(J(liste({ ops: ops.filter((o) => !nurMangel(o, mit)) }))));
check('ohne Storno keine leeren Storno-Spalten', !liste({ ops: ops.slice(0, 4) }).find((s) => s.name === 'Mangel gemeldet').columns.some((c) => /[Ss]torn/.test(c.header)));

// ── Rechnung (kern.ts ist dieselbe Datei wie in der App) ─────────────────────
const info = (o) => ({ id: o.id, beginn: o.started_at, ende: o.ended_at, tag: '2026-12-02', von: '08:00', bis: '08:30', leistungen: o.services.map((s) => ({ id: s.id, name: s.name })), person: 'Max', pruefcode: o.entry_hash, mangel: nurMangel(o, mit) });
const rechne = (ids, modus = 'je_leistung') => K.positionenVorschlagen({ einsaetze: ops.filter((o) => ids.includes(o.id)).map(info), leistungen: [], preise: { objekt: { art: 'stunde', cent: 4000 }, leistungen: {} }, modus, rundungMin: 0, von: '2026-12-01', bis: '2026-12-31' });
check('von Hand angehakt: eigene Zeile „Mangel gemeldet (Arbeitszeit)“', J(rechne(['kontrolle', 'mangel']).positionen.map((p) => p.text).sort()) === J(['Kontrolle vor Ort (Arbeitszeit)', 'Mangel gemeldet (Arbeitszeit)']), rechne(['kontrolle', 'mangel']).positionen);
check('einzeln abgerechnet: „Mangel gemeldet“ mit Tag', /: Mangel gemeldet$/.test(rechne(['mangel'], 'je_einsatz').positionen[0].text));
check('Anlage: „Mangel gemeldet“ in der Spalte Leistungen', J(K.anlageAus(ops.slice(0, 3).map(info), ['kontrolle', 'mangel'], 0).map((a) => a.leistungen)) === J([[], ['Mangel gemeldet']]));
check('Vorlage zeigt eine leere Leistung weiter als „Kontrolle vor Ort“ (gespeicherte Rechnungen bleiben gleich)', typeof V.rechnungHtml === 'function' && /a\.leistungen\.length \? [^:]+ : 'Kontrolle vor Ort'/.test(quelle('src/objektdex/rechnung/vorlage.ts')));

// ── Seiten nutzen die Regel ──────────────────────────────────────────────────
const rechnung = quelle('src/objektdex/pages/Rechnung.tsx');
check('Rechnung: Mängel geladen, Vorauswahl aus der Regel, eigene Wahl geht vor', /data\.listDefects\(\)\.catch\(\(\) => null\)/.test(rechnung) && /wahl\.get\(id\) \?\? !nichtVorab\.has\(id\)/.test(rechnung) && !/abgewaehlt/.test(rechnung));
check('Rechnung: beide Hinweise und „Neu laden“', /meldet nur einen Mangel und wird nicht abgerechnet\./.test(rechnung) && /Die gemeldeten Mängel ließen sich nicht laden\./.test(rechnung) && />\s*Neu laden\s*</.test(rechnung));
check('Rechnung: ohne geladene Mängel „Ohne Leistung“ statt einer Behauptung', /i\.mangel \? 'Mangel gemeldet' : mitMangel \? 'Kontrolle vor Ort' : 'Ohne Leistung'/.test(rechnung));
for (const [seite, n] of [['Operations', 2], ['PropertyDetail', 1], ['Overview', 2]]) {
  const q = quelle(`src/objektdex/pages/${seite}.tsx`);
  check(`${seite}: Name und Zählung über nurMangel`, (q.match(/nurMangel\(o, mitMangel\)/g) ?? []).length === n && /od\.report\.mangelGemeldet/.test(q) && /einsaetzeMitMangel\(defects\)/.test(q));
}
const einsaetze = quelle('src/objektdex/pages/Operations.tsx');
check('Einsätze: ohne geladene Mängel bleibt die Liste, „Ohne Leistung“ und ein Hinweis', /data\.listDefects\(\)\.catch\(/.test(einsaetze) && /!mitMangel \? 'od\.report\.ohneLeistung'/.test(einsaetze) && /!mitMangel && list\.some\(ohneLeistung\)/.test(einsaetze));
check('Excel-Liste und Nachweise brechen dann ab (kein catch)', /data\.listProperties\(\),\n      data\.listDefects\(\),\n/.test(einsaetze) && ['Report', 'Jahresnachweis'].every((s) => /data\.listDefects\(\),/.test(quelle(`src/objektdex/pages/${s}.tsx`))));
for (const seite of ['Report', 'Jahresnachweis']) check(`${seite}: alle Mängel des Objekts, nicht nur die des Zeitraums`, /mitMangel: einsaetzeMitMangel\(defects\)/.test(quelle(`src/objektdex/pages/${seite}.tsx`)));

// ── Texte: Wort für Wort wie in der App (ObjektDex einsatz.mangelGemeldet) ───
const WORT = { en: 'Defect reported', fr: 'Défaut signalé', it: 'Difetto segnalato', nl: 'Gebrek gemeld', pl: 'Zgłoszono usterkę', cs: 'Závada nahlášena', hu: 'Hiba jelentve', ro: 'Defect raportat', bg: 'Съобщен дефект', fi: 'Vika ilmoitettu', sv: 'Brist rapporterad', nb: 'Avvik meldt', da: 'Mangel anmeldt' };
for (const [l, w] of Object.entries(WORT)) {
  const j = JSON.parse(readFileSync(new URL(`../src/i18n/${l}/od.json`, import.meta.url), 'utf8'));
  check(`${l}: „Ohne Leistung“ übersetzt`, !!j['od.report.ohneLeistung']?.trim() && j['od.report.ohneLeistung'] !== 'Ohne Leistung');
  check(`${l}: Spalte „GPS-Stempel“ nicht mehr fest deutsch`, /GPS/.test(j['od.exportEinsaetze.gpsStempel'] ?? '') && j['od.exportEinsaetze.gpsStempel'] !== 'GPS-Stempel');
  const blatt = j['od.exportEinsaetze.eigenesBlattMangelGemeldet'] ?? '';
  check(`${l}: Wort wie in der App, Blattname passt, höchstens 31 Zeichen`, j['od.report.mangelGemeldet'] === w && blatt.startsWith('{{length}} (') && blatt.includes(w) && w.length <= 31, [j['od.report.mangelGemeldet'], blatt]);
}
ende();
