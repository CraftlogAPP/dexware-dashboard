// KfzDex-Bereich in mehreren Sprachen (24.12.2026)
//   [1] Schlüssel: jeder benutzte Schlüssel steht in src/i18n/de/kd.ts, jeder Text dort wird benutzt
//   [2] Alle Sprachen vollständig, gleiche Platzhalter, Blattnamen höchstens 31 Zeichen, Worte der App
//   [3] Sprache: /app/kfzdex folgt denselben Regeln wie /app/winterdex, im DACH-Raum bleibt es Deutsch
//   [4] Kaufen im Browser nur in deutscher Oberfläche; ein Bestandsabo sehen, verwalten, kündigen, widerrufen geht überall
//   [5] Einlesen: Vorlage und Fuhrpark-Liste jeder Sprache werden erkannt, deutsche Dateien auch in jeder anderen Oberfläche
//   [6] Übliche Listen in anderen Sprachen: Überschriften, Fahrzeugtypen, aktiv, Datum, Intervall, kyrillische Kennzeichen
//   [7] Einzahl und Mehrzahl
//   Aufruf:  node tests/i18n-kd.test.mjs   (KFZDEX_APP=<Arbeitskopie> vergleicht die Worte mit der App)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { deutschLaden } from '../tools/i18n/lib.mjs';
import { check, ende, lade, WURZEL } from './q-helfer.mjs';

const K = await lade('src/i18n/index.ts');
await lade('src/i18n/de/kd.ts');
const W = await lade('src/i18n/wahl.ts');
const EK = await lade('src/lib/einzelKasse.ts');
const AA = await lade('src/lib/aboAnzeige.ts');
const I = await lade('src/kfzdex/importFleet.ts');
const IS = await lade('src/kfzdex/importSprachen.ts');
const X = await lade('src/kfzdex/exportLists.ts');
const TI = await lade('src/lib/tableImport.ts');
const I18N = path.join(WURZEL, 'src/i18n');
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))))]));
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : { ...WB.en, ...WB[s] });
const DE = deutschLaden([path.join(I18N, 'de/kd.ts')]);

console.log('[1] Schlüssel');
const dateien = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const benutzt = new Set(dateien(path.join(WURZEL, 'src/kfzdex')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'(kd\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1])));
check(`benutzte Schlüssel sind angelegt (${benutzt.size})`, benutzt.size > 400 && [...benutzt].every((k) => k in DE), [...benutzt].filter((k) => !(k in DE)));
check('kein Text ohne Benutzung', Object.keys(DE).every((k) => benutzt.has(k)), Object.keys(DE).filter((k) => !benutzt.has(k)));

console.log('[2] Sprachen');
const fehlt = SPRACHEN.flatMap((s) => Object.keys(DE).filter((k) => !String(WB[s][k] ?? '').trim()).map((k) => `${s} ${k}`));
check(`${SPRACHEN.length} Sprachen vollständig`, SPRACHEN.length >= 13 && fehlt.length === 0, fehlt.slice(0, 5));
const felder = (t) => [...String(t).matchAll(/\{\{[^}]+\}\}/g)].map((m) => m[0]).sort().join();
const falschesFeld = SPRACHEN.flatMap((s) => Object.keys(WB[s]).filter((k) => k.startsWith('kd.') && felder(WB[s][k]) !== felder(DE[k.split('#')[0]])).map((k) => `${s} ${k}`));
check('gleiche Platzhalter wie im Deutschen', falschesFeld.length === 0, falschesFeld.slice(0, 5));
const APP = `${process.env.KFZDEX_APP ?? 'C:/Users/2easy/Desktop/KfzDex'}/src/i18n`;
// Texte der App ohne Laden der App: alle 'schlüssel': 'text' aus src/i18n/<sprache>/*.ts
const text = (x) => x.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, '$1');
const appWorte = (s) => Object.fromEntries(readdirSync(`${APP}/${s}`).filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(`${APP}/${s}/${f}`, 'utf8').matchAll(/^\s*'([^']+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`([^`]*)`)/gm)].map((m) => [m[1], text(m[2] ?? m[3] ?? m[4])])));
if (existsSync(`${APP}/fr/uvv.ts`)) {
  // Ergebnisse und alles, was in App und Dashboard auf Deutsch gleich heißt, heißt auch in jeder Sprache gleich
  const ANDERS = /uebersicht$|[fF]ahrer|fahrzeuge2|fahrzeugeSatz|pruefHistorie/; // Reiter „Übersicht“ wie in den anderen Apps; Einzahl/Mehrzahl
  // Im Dashboard schon berichtigt („Импорт на …“ wie bei den Fahrern), in der App erst mit ihrer nächsten Fassung
  const VORAUS = new Set(['bg kd.pages.FleetImport.fahrzeugeImportieren', 'bg kd.pages.Vehicles.fahrzeugeImportieren']);
  const app = Object.fromEntries(['de', ...SPRACHEN].map((s) => [s, appWorte(s)]));
  const anders = [];
  let n = 0;
  for (const [k, d] of Object.entries(DE)) {
    const a = Object.keys(app.de).filter((x) => app.de[x] === d.trim());
    if (!a.length || ANDERS.test(k)) continue;
    n += 1;
    for (const s of SPRACHEN) if (!VORAUS.has(`${s} ${k}`) && !a.some((x) => app[s][x]?.trim() === WB[s][k].trim())) anders.push(`${s} ${k}: „${WB[s][k]}“ statt „${app[s][a[0]]}“`);
  }
  check(`Worte wie in der App (${n})`, n > 100 && anders.length === 0, anders.slice(0, 5));
}

console.log('[3] Sprachwahl');
const wahl = (x) => W.spracheErmitteln({ pfad: '/app/kfzdex/fahrzeuge', suche: '', gespeichert: null, browser: ['fr-FR'], zone: 'Europe/Paris', ...x });
check('Frankreich Französisch, Wien und Berlin Deutsch, Link ?l=pl Polnisch', wahl({}) === 'fr' && wahl({ zone: 'Europe/Vienna' }) === 'de' && wahl({ zone: 'Europe/Berlin', browser: ['en-US'] }) === 'de' && wahl({ suche: '?l=pl' }) === 'pl');
check('Sprachwahl im Kopf: KfzDex ja, GurtDex nein', W.mehrsprachigerBereich('/app/kfzdex') && !W.mehrsprachigerBereich('/app/gurtdex'));

console.log('[4] Kaufen nur auf Deutsch, alles andere in jeder Sprache');
const app = { id: 'kfzdex', name: 'KfzDex', landingUrl: 'https://kfzdex.dexware.app' };
const info = { suite: null, pro: null, suiteBackendActive: false, checked: true };
auf('de');
const deKauf = EK.einzelKonfig('kfzdex', { env: {}, search: '' });
const kasse = EK.einzelKasseFuer('kfzdex');
check('Deutsch: Kaufkarte wie bisher da', deKauf !== null && deKauf.modus === 'live' && !!kasse, deKauf);
const falsch = [];
for (const s of SPRACHEN) {
  auf(s);
  if (EK.einzelKonfig('kfzdex', { env: {}, search: '' }) !== null) falsch.push(`${s} Kaufkarte`);
  if (!EK.kuendigenUrl(app)?.includes('kuendigen') || !EK.widerrufenUrl(app)?.includes('widerrufen') || EK.einzelKasseFuer('kfzdex') !== kasse) falsch.push(`${s} Kündigen/Widerruf`);
  const mitAbo = AA.aboAnzeige(app, info, { orgPro: false, bonusUntil: null, kasseAn: false, webPro: { name: 'KfzDex Pro', bis: '2027-12-01T00:00:00Z' } });
  if (!mitAbo.proActive || mitAbo.verwalten !== 'paddle' || !mitAbo.planName.includes('KfzDex Pro')) falsch.push(`${s} Bestandsabo`);
}
check('andere Sprachen: keine Kaufkarte; Bestandsabo sichtbar, kündbar, widerrufbar', falsch.length === 0, falsch.slice(0, 4));

console.log('[5] Eigene Dateien wieder einlesen');
/** Blatt → Tabelle, wie sie der Import aus der .xlsx liest (Datum als ISO-Tag oder in der Schreibweise der Sprache) */
const tabelle = (blatt) => {
  const rows = [blatt.columns.map((c) => c.header), ...blatt.rows.map((r) => r.map((z) => String((z && typeof z === 'object' ? z.v : z) ?? '')))];
  return { rows, lines: rows.map((_, i) => i + 1) };
};
/** Wie components/ImportWizard.tsx: Überschriften für die Erkennung auf Deutsch lesen (im Test: in der Oberfläche `s`) */
const einlesen = (art, t, s) => {
  auf(s);
  const [felderI, kopf] = art === 'vehicle' ? [I.VEHICLE_FIELDS, I.kopfFahrzeug] : [I.DRIVER_FIELDS, I.kopfFahrer];
  const layout = TI.detectFieldLayout(felderI, { ...t, rows: t.rows.map((r) => r.map(kopf)) });
  const plan = art === 'vehicle' ? I.planVehicles({ table: t, hasHeader: true, mapping: layout.mapping, vehicles: [] }) : I.planDrivers({ table: t, hasHeader: true, mapping: layout.mapping, drivers: [] });
  return { layout, zeilen: plan.rows.map((r) => r.payload), hinweise: plan.rows.flatMap((r) => r.hints).concat(plan.notes) };
};
const ohneNamen = (z) => JSON.stringify(z.map((x) => ({ ...x, name: undefined })));
const now = new Date(2026, 11, 24, 12);
const FAHRZEUGE = ['pkw', 'transporter', 'lkw', 'anhaenger', 'stapler', 'sonstig'].map((type, i) => ({ id: `v${i}`, org_id: 'o', plate: `G-10${i} AB`, name: `Wagen ${i}`, type, first_registration: '2020-05-07', last_uvv: '2026-03-09', created_at: '2026-01-01T08:00:00Z', updated_at: '2026-01-01T08:00:00Z' }));
const FAHRER = [
  { id: 'd1', org_id: 'o', name: 'Anna Berger', license_classes: 'B, C1', check_interval_months: 12, last_check: '2026-10-05', active: true },
  { id: 'd2', org_id: 'o', name: 'Max Huber', license_classes: 'B', check_interval_months: 6, last_check: null, active: false },
];
const liste = () => X.fleetSheets({ org: { id: 'o', name: 'Muster' }, vehicles: FAHRZEUGE, drivers: FAHRER, inspections: [], checks: [], now });
auf('de');
const sollV = ohneNamen(einlesen('vehicle', tabelle(I.vehicleTemplateSheets()[0]), 'de').zeilen);
auf('de');
const sollF = JSON.stringify(einlesen('driver', tabelle(I.driverTemplateSheets()[0]), 'de').zeilen); // mit Namen: Vor- und Nachname dürfen nicht verloren gehen
check('Vorlage Deutsch: 4 Fahrzeuge mit Typ und Datum, 3 Fahrer', /"last_uvv":"2026-02-10"/.test(sollV) && /"stapler"/.test(sollV) && /"check_interval_months":12/.test(sollF) && /"active":false/.test(sollF), [sollV, sollF]);
const schlecht = [];
const blatt = [];
let deutsch; // Vorlagen und Liste aus der deutschen Oberfläche (der erste Durchgang)
for (const s of ['de', ...SPRACHEN]) {
  auf(s);
  const v = tabelle(I.vehicleTemplateSheets()[0]);
  const f = tabelle(I.driverTemplateSheets()[0]);
  const l = liste();
  for (const b of [...l, ...I.vehicleTemplateSheets(), ...I.driverTemplateSheets()]) if (b.name.length > 31 || /[[\]:*?/\\]/.test(b.name)) blatt.push(`${s} ${b.name}`);
  if (new Set(l.map((b) => b.name.toLowerCase())).size !== l.length) blatt.push(`${s} doppelt`);
  const [lv, lf] = [tabelle(l[0]), tabelle(l[1])];
  const pruefe = (von, v, f, lv, lf, sv, sf) => {
    const a = einlesen('vehicle', v, s);
    if (ohneNamen(a.zeilen) !== sv) schlecht.push(`${von} in ${s}: Vorlage Fahrzeuge ${ohneNamen(a.zeilen)}`);
    const b = einlesen('driver', f, s);
    if (JSON.stringify(b.zeilen) !== sf) schlecht.push(`${von} in ${s}: Vorlage Fahrer ${JSON.stringify(b.zeilen)}`);
    const c = einlesen('vehicle', lv, s);
    if (c.zeilen.map((z) => `${z?.plate} ${z?.type} ${z?.first_registration} ${z?.last_uvv} ${z?.name}`).join() !== FAHRZEUGE.map((z) => `${z.plate} ${z.type} ${z.first_registration} ${z.last_uvv} ${z.name}`).join()) schlecht.push(`${von} in ${s}: Liste Fahrzeuge ${JSON.stringify(c.zeilen)}`);
    const d = einlesen('driver', lf, s);
    if (d.zeilen.map((z) => `${z?.name} ${z?.license_classes} ${z?.check_interval_months} ${z?.last_check} ${z?.active}`).join() !== FAHRER.map((z) => `${z.name} ${z.license_classes} ${z.check_interval_months} ${z.last_check} ${z.active}`).join()) schlecht.push(`${von} in ${s}: Liste Fahrer ${JSON.stringify(d.zeilen)}`);
  };
  pruefe(s, v, f, lv, lf, sollV, sollF);
  deutsch ??= [v, f, lv, lf];
  pruefe('de', ...deutsch, sollV, sollF);
}
check('Vorlagen und Fuhrpark-Liste jeder Sprache und die deutschen in jeder Oberfläche: gleiche Fahrzeuge und Fahrer', schlecht.length === 0, schlecht.slice(0, 4));
check('Blattnamen: höchstens 31 Zeichen, ohne verbotene Zeichen, nie doppelt', blatt.length === 0, blatt);

console.log('[6] Listen aus anderen Programmen');
const tab = (...rows) => ({ rows, lines: rows.map((_, i) => i + 1) });
const pl = einlesen('vehicle', tab(['Nr rejestracyjny', 'Marka', 'Model', 'Rodzaj', 'Data pierwszej rejestracji'], ['WA 12345', 'VW', 'Crafter', 'samochód dostawczy', '15.03.2021'], ['WA 99999', 'MAN', 'TGL', 'samochód ciężarowy', '1.2.2019']), 'pl').zeilen;
check('Polnisch: Kennzeichen, Marke vor dem Modell, Typ, Datum', pl[0]?.plate === 'WA 12345' && pl[0].name === 'VW Crafter' && pl[0].type === 'transporter' && pl[0].first_registration === '2021-03-15' && pl[1].type === 'lkw' && pl[1].first_registration === '2019-02-01', pl);
const fr = einlesen('vehicle', tab(['Immatriculation', 'Marque', 'Modèle', 'Type de véhicule', 'Mise en circulation'], ['AB-123-CD', 'Renault', 'Master', 'Fourgon', '05/11/2022']), 'fr').zeilen;
check('Französisch: 05/11/2022 ist der 5. November', fr[0]?.plate === 'AB-123-CD' && fr[0].type === 'transporter' && fr[0].first_registration === '2022-11-05', fr);
const cs = einlesen('driver', tab(['Příjmení', 'Jméno', 'Skupiny ŘP', 'Aktivní'], ['Novák', 'Jan', 'B, C', 'ne']), 'cs');
check('Tschechisch: „ne“ heißt nicht aktiv', cs.zeilen[0]?.active === false && /Novák/.test(cs.zeilen[0].name) && cs.zeilen[0].license_classes === 'B, C', cs.zeilen);
auf('en');
const monate = ['6 months', '1 year', 'every 12 months', '2 ans', '6 miesięcy', '1 rok', '6 mois', '6 месеца', '6 Monate', '1 Jahr', 'halbjährlich', '6', '4 weeks', '30 dni'].map((x) => IS.monateAusZelle(x, 60));
check('Intervall: Monate und Jahre in anderen Sprachen und auf Deutsch, Wochen und Tage nicht', monate.join() === '6,12,12,24,6,12,6,6,6,12,6,6,,', monate);
const gross = tab(['Регистрационен номер'], ['СА 1234 ВТ'], ['CA 1234 BT'], ['ШУ 77']);
auf('bg');
const bg = I.planVehicles({ table: gross, hasHeader: true, mapping: { plate: 0 }, vehicles: [] });
check('kyrillisch und lateinisch geschriebenes Kennzeichen sind dasselbe Schild, ein anderes bleibt eigen', bg.rows.map((r) => r.status).join() === 'ok,dup,ok', bg.rows.map((r) => r.status));
check('zwei bulgarische Namen sind zwei Personen, ein Name mit gedrehter Reihenfolge ist einer', I.personKey('Иван Петров') !== I.personKey('Георги Димитров') && I.personKey('Иван Петров') === I.personKey('Петров Иван'));
auf('de');
const typen = einlesen('vehicle', tab(['Kennzeichen', 'Typ'], ['G-1 A', 'Auto'], ['G-2 A', 'camion'], ['G-3 A', 'Gabelstapler']), 'de').zeilen.map((z) => z.type).join();
check('Deutsche Oberfläche: Typen wie bisher, dazu bisher Unbekanntes in anderen Sprachen', typen === 'pkw,lkw,stapler', typen);

// „car“ steckt in „carrello“, „van“ in „karavan“: kurze Wörter zählen nur einzeln (Fund T5)
const typVon = (s, wort) => einlesen('vehicle', tab(['Kennzeichen', 'Typ'], ['G-1 A', wort]), s);
const falscherTyp = [
  ['fr', 'caravane', 'anhaenger'], ['fr', 'autocar', 'transporter'], ['it', 'carrello', 'sonstig'], ['it', 'carro attrezzi', 'sonstig'], ['it', 'roulotte', 'anhaenger'],
  ['cs', 'karavan', 'anhaenger'], ['hu', 'karaván', 'anhaenger'], ['bg', 'каравана', 'anhaenger'], ['bg', 'автобус', 'transporter'], ['ro', 'rulotă', 'anhaenger'], ['sv', 'husvagn', 'anhaenger'],
  ['en', 'company car', 'pkw'], ['en', 'Car (electric)', 'pkw'], ['en', 'Ford van', 'transporter'], ['en', 'Caravan', 'anhaenger'], ['it', 'carrello elevatore', 'stapler'], ['bg', 'ван', 'transporter'],
  ['de', 'Autobus', 'transporter'], ['de', 'Firmenauto', 'pkw'], ['de', 'Wohnwagen', 'anhaenger'],
].flatMap(([s, w, soll]) => { const e = typVon(s, w); return e.zeilen[0]?.type === soll && (soll !== 'sonstig' || e.hinweise.some((h) => h.includes(w))) ? [] : [`${s} ${w} → ${e.zeilen[0]?.type}`]; });
check('Fahrzeugtyp: Wohnwagen, Reisebus, Handwagen; Unbekanntes mit Hinweis', falscherTyp.length === 0, falscherTyp);
const namen = [['it', 'Nome', 'Cognome'], ['bg', 'Име', 'Фамилия'], ['cs', 'Jméno', 'Příjmení'], ['pl', 'Imię', 'Nazwisko']].filter(([s, v, n]) => einlesen('driver', tab([v, n], ['Max', 'Huber']), s).zeilen[0]?.name !== 'Max Huber');
check('Vorname und Nachname in zwei Spalten ergeben den ganzen Namen', namen.length === 0, namen);
auf('de');

console.log('[7] Einzahl und Mehrzahl');
const n = (s, x) => (auf(s), K.$t('kd.importFleet.fahrzeuge', { zahl: String(x), '#': x }));
check('Deutsch: 0 Fahrzeuge, 5 Fahrzeuge', n('de', 0) === '0 Fahrzeuge' && n('de', 5) === '5 Fahrzeuge');
check('Polnisch 3 pojazdy, 5 pojazdów, 22 pojazdy', n('pl', 3) === '3 pojazdy' && n('pl', 5) === '5 pojazdów' && n('pl', 22) === '22 pojazdy', [n('pl', 3), n('pl', 5), n('pl', 22)]);
check('Tschechisch 3 vozidla, 5 vozidel', n('cs', 3) === '3 vozidla' && n('cs', 5) === '5 vozidel', [n('cs', 3), n('cs', 5)]);
check('Rumänisch 5 vehicule, 20 de vehicule', n('ro', 5) === '5 vehicule' && n('ro', 20) === '20 de vehicule', [n('ro', 5), n('ro', 20)]);
auf('de');
ende();
