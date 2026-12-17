// HANDÄNDERUNGEN des Sprach-Umbaus (tools/i18n/hand.json, Prüfbericht Dashboard 16.12.2026): Stellen, an denen Code einen
// Text VERGLICH oder einen gespeicherten Wert aus einem Text baute — mit Übersetzung wäre das still falsch geworden.
// Jede Änderung: auf Deutsch dasselbe Ergebnis wie vorher, in anderen Sprachen richtig.
//   [0]   hand.json: jede Änderung nennt einen Test, der sie prüft
//   [C14] Wochentag als Zahl (Schadenfall-Akte: Räumzeit am Wochenende — vorher in anderen Sprachen immer Mo–Fr)
//   [Fmt] Datums-/Zahlformat-Zwischenspeicher je Gebietsschema; Zeitspanne ohne „ Uhr“-Abschneiden
//   [C15] Fehlerart (Netz/Berechtigung/Anmeldung) als Kennzeichen am Fehler
//   [C16] Server-Meldung (Deutsch) gegen festen deutschen Anfang
//   [C17] Anzeige per Kennzeichen (betroffen erledigt, Archiv-Vermerk ohne Prüfcode, Doppelung als Zeile, Fahrt-Art-Symbol)
//   [C13] Objektliste: Vorlage/Export in jeder Sprache → Import erkennt die Spalten wieder
//   [A]   Gespeicherte Werte (Notizen, Ersatznamen „Straße N“ im Server-Prüfcode, Tour-Name) immer Deutsch
//   node tests/i18n-hand.test.mjs
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handLaden } from '../tools/i18n/hand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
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
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');

// Wörterbücher wie im Browser (übrige Sprachen = Englisch + eigene Texte)
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const EN = json('en');
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, s === 'en' ? EN : { ...EN, ...json(s) }]));

const K = await web('src/i18n/index.ts');
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : WB[s]);
/** f in jeder Sprache (Oberfläche), danach wieder Deutsch */
const inJeder = (f) => {
  const r = Object.fromEntries(['de', ...SPRACHEN].map((s) => (auf(s), [s, f()])));
  auf('de');
  return r;
};
auf('de');

// ---------------------------------------------------------------------------------------------------------------- [0]
console.log('\n[0] tools/i18n/hand.json');
{
  const hand = handLaden(W);
  const ohne = hand.filter((a) => !a.test || !existsSync(path.join(W, a.test.split(' ')[0])));
  check(`${hand.length} Handänderungen, jede mit vorhandenem Test`, hand.length > 0 && ohne.length === 0, ohne.map((a) => a.datei));
  const hier = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  const marken = hand.filter((a) => a.test.startsWith('tests/i18n-hand.test.mjs')).map((a) => /\[(\w+)\]/.exec(a.test)?.[1]);
  check('… die auf diesen Test zeigen, haben hier ihren Abschnitt', marken.every((m) => m && hier.includes(`console.log('\\n[${m}]`)), marken);
}

// ---------------------------------------------------------------------------------------------------------------- [C14]
console.log('\n[C14] Wochentag als Zahl');
const HN = await web('src/winterdex/heuteNachtDaten.ts');
const SA = await web('src/winterdex/schadenfallAkte.ts');
{
  const NAMEN = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const zonen = ['Europe/Vienna', 'America/New_York', 'Asia/Tokyo', 'Pacific/Auckland', 'Pacific/Honolulu', 'Europe/Helsinki'];
  let n = 0;
  const falsch = [];
  for (const tz of zonen)
    for (let ms = Date.UTC(2026, 0, 1); ms < Date.UTC(2027, 2, 1); ms += 5 * 3600e3 + 7 * 60e3) {
      n++;
      if (NAMEN.indexOf(HN.wochentag(ms, tz)) !== HN.wochentagNr(ms, tz)) falsch.push(`${tz} ${new Date(ms).toISOString()}`);
    }
  check(`wochentagNr = deutscher Name (${n} Zeitpunkte in ${zonen.length} Zonen, auch um Mitternacht)`, falsch.length === 0, falsch.slice(0, 5));
  const duty = { mo_fr: '7 - 20', sa: '8-18', so: '9-12' };
  const at = (iso) => Date.parse(iso);
  const tz = 'Europe/Vienna';
  const fall = () => [SA.raeumzeitAm(duty, at('2026-12-19T09:00:00Z'), tz), SA.raeumzeitAm(duty, at('2026-12-20T09:00:00Z'), tz), SA.raeumzeitAm(duty, at('2026-12-21T09:00:00Z'), tz), SA.raeumzeitAm(duty, at('2026-12-19T23:30:00Z'), tz)].join('|');
  const r = inJeder(fall);
  check('Räumzeit Sa/So/Mo (auch Sa 23:30 UTC = So in Wien) — Deutsch wie bisher', r.de === '8–18|9–12|7–20|9–12', r.de);
  check('… in jeder Sprache dieselbe (vorher englisch „Sat“ → Mo–Fr)', Object.values(r).every((x) => x === r.de), r);
  auf('en');
  check('… (Gegenprobe: der Name ist in Englisch wirklich anders)', HN.wochentag(at('2026-12-19T09:00:00Z'), tz) !== 'Sa');
  auf('de');
}

// ---------------------------------------------------------------------------------------------------------------- [Format]
console.log('\n[Format] Zwischenspeicher je Gebietsschema, Zeitspanne');
const F = await web('src/lib/format.ts');
const R = await web('src/winterdex/routes.ts');
const FZ = await web('src/winterdex/fahrtZeit.ts');
{
  const tz = 'Europe/Vienna';
  const a = '2026-12-16T06:05:00Z';
  const b = '2026-12-16T06:40:00Z';
  check('Deutsch: fmtUhrzeit + „ Uhr“ = fmtTime; leer → „—“', F.fmtUhrzeit(a, tz) + ' Uhr' === F.fmtTime(a, tz) && F.fmtUhrzeit(null) === '—' && F.fmtTime(null) === '—');
  check('Deutsch: Zeitspanne wie bisher (fmtTime ohne „ Uhr“ – Ende)', R.fmtTimeSpan(a, b, tz) === `${F.fmtTime(a, tz).replace(/ Uhr$/, '')}–${F.fmtTime(b, tz)}`, R.fmtTimeSpan(a, b, tz));
  const runde = () => [F.fmtDate(a, tz), F.fmtNum(1.5), F.fmtTime(a, tz), FZ.fmtUhr(Date.parse(a), tz), HN.wochentag(Date.parse(a), tz)].join(' | ');
  const de1 = runde();
  auf('en');
  const en = runde();
  auf('fi');
  const fi = runde();
  auf('de');
  const de2 = runde();
  check('Deutsch → Englisch → Finnisch → Deutsch: jede Sprache ihr Format, danach wieder genau deutsch', de1 === de2 && en !== de1 && fi !== en && de1.startsWith('16.12.2026 | 1,5 | 07:05 Uhr'), { de1, en, fi, de2 });
  auf('en');
  check('Englisch: Zeitspanne ohne deutsches „Uhr“', !/Uhr/.test(R.fmtTimeSpan(a, b, tz)), R.fmtTimeSpan(a, b, tz));
  auf('de');
}

// ---------------------------------------------------------------------------------------------------------------- [C15]
console.log('\n[C15] Fehlerart als Kennzeichen');
const OA = await web('src/lib/orgApi.ts');
{
  const faelle = [
    [{ message: 'TypeError: Failed to fetch' }, 'netz'],
    [{ message: 'new row violates row-level security policy', code: '42501' }, 'recht'],
    [{ message: 'JWT expired', code: 'PGRST301' }, 'anmeldung'],
    [{ message: 'duplicate key value' }, null],
  ];
  check('dbFehlerArt: netz / recht / anmeldung / sonst null', faelle.every(([e, art]) => OA.dbFehlerArt(e) === art));
  const de = faelle.map(([e]) => OA.readableDbError(e));
  check('readableDbError Deutsch wie bisher', de[0].startsWith('keine Verbindung zum Server') && de[1].startsWith('dafür fehlt dir die Berechtigung') && de[2].startsWith('deine Anmeldung ist abgelaufen') && de[3] === 'duplicate key value', de);
  auf('en');
  const en = faelle.map(([e]) => OA.readableDbError(e));
  let wurf = null;
  const ce = console.error;
  console.error = () => {}; // fail() schreibt die Originalmeldung in die Konsole
  try {
    OA.fail('Speichern fehlgeschlagen', faelle[1][0]);
  } catch (e) {
    wurf = e;
  } finally {
    console.error = ce;
  }
  auf('de');
  check('Englisch: Text übersetzt, Art gleich (vorher Textvergleich in PropertyImport)', en[0] !== de[0] && faelle.every(([e, art]) => OA.dbFehlerArt(e) === art));
  check('fail() wirft DbFehler mit Art und Server-Meldung', wurf instanceof OA.DbFehler && wurf.art === 'recht' && wurf.roh === faelle[1][0].message);
  const pi = lies('src/winterdex/pages/PropertyImport.tsx');
  check('PropertyImport: „Rest scheitert genauso“ per istFatal (Art/Gratis-Grenze), nicht per übersetztem Text', (pi.match(/if \(istFatal\(e\)\) fatal = /g) ?? []).length === 2 && pi.includes('e instanceof DbFehler ? e.art !== null || FATAL.test(e.roh)') && !/FATAL\.test\(why\(e\)\)|FATAL\.test\(reason\)/.test(pi));
}

// ---------------------------------------------------------------------------------------------------------------- [C16]
console.log('\n[C16] Server-Meldung Auftraggeber-Bericht');
const AB = await web('src/winterdex/auftraggeberBericht.ts');
{
  const server = { message: 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.' };
  const r = inJeder(() => AB.berichtFehlerArt(server));
  check('deutsche Server-Meldung → „pro“ in jeder Sprache (vorher nur, solange die Oberfläche deutsch war)', Object.values(r).every((x) => x === 'pro'), r);
  check('fester Anfang = erste 40 Zeichen des deutschen Texts (wie bisher)', AB.TEXT_BERICHT_PRO.slice(0, 40) === 'Den Nachweis automatisch per Mail gibt e' && lies('src/winterdex/auftraggeberBericht.ts').includes("/^Den Nachweis automatisch per Mail gibt e/.test(t)"));
}

// ---------------------------------------------------------------------------------------------------------------- [C17]
console.log('\n[C17] Anzeige per Kennzeichen');
{
  const d = (amp) => ({ je_ort: amp.map(([art, ref_id, ampel]) => ({ art, ref_id, ampel })) });
  const lagen = [d([['objekt', 'a', 2], ['objekt', 'b', 1], ['strecke', 's', 1]]), d([['objekt', 'a', 2]]), d([['strecke', 's', 2]]), d([])];
  const erledigt = [null, new Set(), new Set(['a']), new Set(['a', 'b'])];
  const aus = [];
  for (const x of lagen) for (const e of erledigt) {
    const z = HN.betroffenZeile(x, e);
    if (/erledigt/.test(z ?? '') !== HN.betroffenAllesErledigt(x, e)) aus.push([x.je_ort.length, e && [...e], z]);
  }
  check('betroffenAllesErledigt = bisheriger Textvergleich /erledigt/ (16 Fälle, Deutsch)', aus.length === 0, aus);
  check('HeuteNacht.tsx: Symbol per Kennzeichen; Zweig „Betroffen: N Strecken“ (kam nie vor) entfernt', lies('src/winterdex/HeuteNacht.tsx').includes('icon={betrErledigt ? CircleCheck : Building2} ton={betrErledigt ? ') && !lies('src/winterdex/HeuteNacht.tsx').includes('Signpost'));
  const WB2 = await web('src/winterdex/wetterBeleg.ts');
  const b = { erstellt_at: '2026-12-16T05:00:00Z', entry_hash: 'f'.repeat(64) };
  check('archivVermerk ohne Prüfcode = bisheriges Abschneiden (Deutsch)', WB2.archivVermerk(b, 'Europe/Vienna', false) === WB2.archivVermerk(b, 'Europe/Vienna').replace(/ · Prüfcode .*$/, ''), WB2.archivVermerk(b, 'Europe/Vienna', false));
  auf('en');
  const ohne = WB2.archivVermerk(b, 'Europe/Vienna', false);
  auf('de');
  check('… Englisch: ohne Prüfcode-Teil', !/Prüfcode|verification code|ffffff/.test(ohne), ohne);
  const IO = await web('src/winterdex/importObjects.ts');
  const plan = IO.buildPlan({ table: { rows: [['Name', 'Adresse'], ['Haus A', 'Hauptplatz 1, 8200 Gleisdorf'], ['Haus B', 'Gasse 2, 8200 Gleisdorf'], ['Haus A', 'Hauptplatz 1, 8200 Gleisdorf']], lines: [1, 2, 3, 4] }, hasHeader: true, mapping: { name: 0, address: 1 }, land: 'AT', existing: [] });
  const dup = plan.rows.find((r) => r.status === 'dup');
  check('Doppelung: Zeile als Zahl (dupOf), Grund-Text Deutsch wie bisher, Anzeige = bisheriges Abschneiden', !!dup && dup.dupOf === 2 && dup.reason === 'doppelt in der Liste (wie Zeile 2)' && `(wie Zeile ${dup.dupOf})` === dup.reason.replace(/^doppelt in der Liste /, ''), dup);
  check('PropertyImport zeigt die Zeile aus dupOf (übersetzbar)', lies('src/winterdex/pages/PropertyImport.tsx').includes("row.dupOf !== undefined ? $t('wd.pages.PropertyImport.wieZeile', { dupOf: row.dupOf }) : row.reason"));
  const st = lies('src/winterdex/aussendienst/Strecken.tsx');
  check('Strecken: Symbol je Fahrt-Art per Stelle; „Freie Fahrt“ steht zuletzt', st.includes('{i === arten.length - 1 ? <Car /> : <MapIcon />} {a}') && /const arten = \[\.\.\.\(act\.length \|\| owner \? \[\$t\('[\w.]+'\)\] : \[\]\), \$t\('[\w.]+'\)\];/.test(st));
  check('heuteNachtDaten: „Starke …“ klein nur auf Deutsch per Ersetzen, sonst erster Buchstabe', lies('src/winterdex/heuteNachtDaten.ts').includes("const klein = (w: string) => (sprache() === 'de' ? w.replace(/^Starke /, 'starke ') : w.charAt(0).toLowerCase() + w.slice(1));"));
}

// ---------------------------------------------------------------------------------------------------------------- [C13]
console.log('\n[C13] Objektliste: Vorlage/Export in jeder Sprache, Import erkennt sie');
{
  const IO = await web('src/winterdex/importObjects.ts');
  const EX = await web('src/winterdex/exportLists.ts');
  const kopf = () => ({ vorlage: [...IO.TEMPLATE_HEADER], export: EX.propertySheets({ id: 'o', name: 'B', land: 'AT' }, [])[0].columns.map((c) => c.header) });
  // TEMPLATE_HEADER ist eine Text-Konstante des Moduls → folgt dem Sprachwechsel (spracheFuerTest berechnet sie neu)
  const k = inJeder(kopf);
  auf('de');
  const soll = { vorlage: IO.guessMapping(k.de.vorlage), export: IO.guessMapping(k.de.export) };
  check(`Deutsch: Vorlage erkennt ${Object.keys(soll.vorlage).length} Felder, Export ${Object.keys(soll.export).length}`, Object.keys(soll.vorlage).length >= 10 && Object.keys(soll.export).length >= 8, soll);
  const abw = [];
  for (const s of SPRACHEN) {
    for (const art of ['vorlage', 'export']) {
      if (s === 'en' && JSON.stringify(k[s][art]) === JSON.stringify(k.de[art])) abw.push(`${s} ${art}: Kopf nicht übersetzt`);
      // gelesen mit deutscher UND mit derselben Oberfläche
      const m1 = JSON.stringify(IO.guessMapping(k[s][art]));
      auf(s);
      const m2 = JSON.stringify(IO.guessMapping(k[s][art]));
      auf('de');
      if (m1 !== JSON.stringify(soll[art]) || m2 !== m1) abw.push(`${s} ${art}: ${m1}`);
    }
  }
  check(`exportieren → importieren in ${SPRACHEN.length} Sprachen: dieselbe Zuordnung wie Deutsch (mit jeder Oberfläche)`, abw.length === 0, abw);
  check('Deutsch-Erkennung unverändert (deutsche Köpfe gehen nicht durch die Tabelle)', lies('src/winterdex/importObjects.ts').includes('return deutschBekannt(k) ? k : headerKey(kopfAufDeutsch(h));'));
  let aktuell = true;
  try {
    execFileSync(process.execPath, [path.join(W, 'tools/i18n/spalten.mjs'), '--pruefen'], { encoding: 'utf8' });
  } catch {
    aktuell = false;
  }
  check('src/i18n/spalten-tabelle.ts aktuell zu den Wörterbüchern (node tools/i18n/spalten.mjs)', aktuell);
}

// ---------------------------------------------------------------------------------------------------------------- [A]
console.log('\n[A] Gespeicherte Werte immer Deutsch');
{
  const SE = await web('src/winterdex/einsatz/send.ts');
  const T = await web('src/winterdex/types.ts');
  const ST = await web('src/winterdex/aussendienst/tour/strassenTour.ts');
  const S2 = await web('src/winterdex/strassenTour.ts');
  const eintraege = [{ art: 'strasse', name: 'Schulgasse', status: 'offen' }, { art: 'strasse', name: 'Hauptstraße', status: 'gefahren' }, { art: 'strasse', name: 'Kirchweg', status: 'teilweise' }];
  const werte = () =>
    JSON.stringify({
      foto1: SE.missingPhotoNote(null, 1),
      foto3: SE.missingPhotoNote('Notiz', 3),
      ausf: T.ausfuehrungNotiz('hand'),
      tour: ST.tourNotizKurz(eintraege),
      ersatz: S2.leseAbschnitte([{ von: 0, bis: 2 }, { von: 2, bis: 4, name: 'Ring' }], 10),
      tourName: ST.TOUR_NAME_ERSATZ,
    });
  const r = inJeder(werte);
  auf('de');
  const de = JSON.parse(r.de);
  check('Deutsch wie bisher', de.foto1 === '[Hinweis: 1 Foto war auf dem Gerät nicht mehr lesbar und fehlt im Nachweis.]' && de.foto3.endsWith('\n[Hinweis: 3 Fotos waren auf dem Gerät nicht mehr lesbar und fehlt im Nachweis.]') && de.tour.startsWith('Straßen-Tour: 1 von 3 Straßen gefahren; Schulgasse (nicht gefahren), Kirchweg (teilweise gefahren)') && de.ersatz[0].name === 'Straße 1' && de.ersatz[1].name === 'Ring' && de.tourName === 'Neue Straßen-Tour' && de.ausf.startsWith('[Ausführung: '), de);
  const anders = Object.entries(r).filter(([, v]) => v !== r.de).map(([s, v]) => `${s}: ${v.slice(0, 200)}`);
  check(`in ${SPRACHEN.length} anderen Oberflächen-Sprachen genau dieselben gespeicherten Werte`, anders.length === 0, anders);
  auf('en');
  check('… (Gegenprobe: die Anzeige derselben Status-Wörter ist in Englisch übersetzt)', ST.STATUS_TEXT.offen !== 'nicht gefahren' && ST.STATUS_TEXT.gefahren !== 'gefahren', ST.STATUS_TEXT);
  auf('de');
  const sp = JSON.parse(lies('tools/i18n/ausnahmen/speichern.json'));
  check('Ausnahmen „speichern“: jede Datei mit Grund', Object.values(sp.dateien).every((v) => v._warum && v.speichern.length));
}

// ---------------------------------------------------------------------------------------------------------------- [Reste]
console.log('\n[Reste] Deutsche Reste in der Oberfläche (Volltext 17.12.)');
{
  const MT = await web('src/winterdex/mitteilungenDaten.ts');
  const HN = await web('src/winterdex/heuteNachtDaten.ts');
  const KL = await web('src/winterdex/kundenLink.ts');
  const AK = await web('src/winterdex/schadenfallAkte.ts');
  const F = await web('src/lib/format.ts');
  const T = await web('src/winterdex/types.ts');
  auf('de');
  // Kennzeichen bleiben Deutsch (Vergleiche, Tests); Anzeige-Texte daneben
  check('Mitteilungen: Gruppe bleibt Kennzeichen, GRUPPE_TEXT Deutsch = Kennzeichen', ['Heute', 'Gestern', 'Älter'].every((g) => MT.GRUPPE_TEXT[g] === g));
  const nacht = Date.parse('2026-11-26T21:32:00Z');
  const tag = Date.parse('2026-11-26T09:00:00Z');
  check('Heute Nacht: hnTitel bleibt Kennzeichen, hnTitelText Deutsch gleich', HN.hnTitel(nacht, 'Europe/Vienna') === 'Heute Nacht' && HN.hnTitelText(nacht, 'Europe/Vienna') === 'Heute Nacht' && HN.hnTitel(tag, 'Europe/Vienna') === 'Heute' && HN.hnTitelText(tag, 'Europe/Vienna') === 'Heute');
  check('Stufen-Wörter: STUFE_WORT_KURZ unverändert (wie die App), Anzeige Deutsch gleich, Legende gleich',
    JSON.stringify(HN.STUFE_WORT_KURZ) === JSON.stringify(['keine', 'möglich', 'wahrscheinlich', 'stark']) && [0, 1, 2, 3].every((i) => HN.STUFE_WORT_ANZEIGE[i] === HN.STUFE_WORT_KURZ[i]) &&
      JSON.stringify(HN.LEGENDE_STUFEN) === JSON.stringify([{ ampel: 0, wort: 'keine' }, { ampel: 1, wort: 'möglich' }, { ampel: 2, wort: 'wahrscheinlich' }, { ampel: 3, wort: 'stark / Eisregen' }, { ampel: null, wort: 'unbekannt' }]), HN.LEGENDE_STUFEN);
  const links = [{ abrufe: 0, zuletztAbgerufenAt: null }, { abrufe: 7, zuletztAbgerufenAt: '2026-12-02T07:41:00Z' }, { abrufe: 1, zuletztAbgerufenAt: 'kaputt' }];
  check('Kunden-Links: abrufKurz = abrufText ohne „Zuletzt geöffnet: “ (Deutsch)', links.every((l) => KL.abrufKurz(l) === KL.abrufText(l).replace('Zuletzt geöffnet: ', '')), links.map((l) => [KL.abrufKurz(l), KL.abrufText(l)]));
  check('Kunden-Links: Namens-Einstellung „Name“ Deutsch gleich', KL.NAMEN_TEXT.name === 'Name');
  const isos = ['2026-12-02T07:41:00Z', '2026-12-02T23:05:00Z', '2026-06-30T12:00:00Z'];
  check('Strecke fahren: fmtUhrzeit = fmtTime ohne „ Uhr“ (Deutsch)', isos.every((i) => F.fmtUhrzeit(i) === F.fmtTime(i).replace(' Uhr', '')), isos.map((i) => [F.fmtUhrzeit(i), F.fmtTime(i)]));
  const herkunftDe = {
    n: 'GeoSphere Austria, Wettermodell (berechnet, 1-km-Raster)', a: 'GeoSphere Austria, Kurzfrist-Analyse (berechnet, 1-km-Raster)',
    m: 'Deutscher Wetterdienst, Stationsvorhersage MOSMIX (berechnet)', p: 'Deutscher Wetterdienst, Stationsmeldung (gemessen an einer Station in der Umgebung)',
    r: 'Deutscher Wetterdienst, Radar-Niederschlag RADOLAN (gemessen per Radar)', c: 'MeteoSchweiz, Messnetz SwissMetNet (gemessen an einer Station in der Umgebung)',
  };
  check('Akte: Herkunft der Wetterwerte Deutsch Wort für Wort wie bisher', Object.entries(herkunftDe).every(([q, t]) => AK.HERKUNFT[q].lang === t));
  check('Zustand „Reif/Glätte“ Deutsch gleich', T.ZUSTAND_LABELS.glaette === 'Reif/Glätte');
  // in jeder anderen Sprache: kein deutsches Wort mehr
  const werte = () => JSON.stringify({
    gruppe: ['Heute', 'Gestern', 'Älter'].map((g) => MT.GRUPPE_TEXT[g]), titel: [HN.hnTitelText(nacht, 'Europe/Vienna'), HN.hnTitelText(tag, 'Europe/Vienna')],
    stufen: HN.LEGENDE_STUFEN.map((x) => x.wort), kurz: KL.abrufKurz(links[1]), name: KL.NAMEN_TEXT.name, herkunft: Object.keys(herkunftDe).map((q) => AK.HERKUNFT[q].lang), zustand: T.ZUSTAND_LABELS.glaette,
  });
  const r = inJeder(werte);
  const deutschDrin = /\b(Heute|Gestern|Älter|Nacht|keine|möglich|wahrscheinlich|unbekannt|Eisregen|abgerufen|Wettermodell|Kurzfrist|Stationsmeldung|gemessen|berechnet|Reif|Glätte)\b/;
  const reste = Object.entries(r).filter(([s, v]) => s !== 'de' && deutschDrin.test(v)).map(([s, v]) => `${s}: ${v.match(deutschDrin)[0]}`);
  check(`in ${SPRACHEN.length} anderen Sprachen kein deutsches Wort in Gruppen, Titel, Stufen, Kunden-Link-Spalte, Akte-Herkunft, Zustand`, reste.length === 0, reste);
  const quelle = (f) => lies(f);
  check('Quelle: keine Ersetzung deutscher Teilstücke mehr (Uhr, Zuletzt geöffnet)', !/\.replace\(' Uhr', ''\)/.test(quelle('src/winterdex/aussendienst/StreckeFahren.tsx')) && !quelle('src/winterdex/pages/KundenLinks.tsx').includes("replace('Zuletzt geöffnet: '"));
  auf('de');
}

// ---------------------------------------------------------------------------------------------------------------- [QuellenDE]
console.log('\n[QuellenDE] Datenquellen für Betriebe in Deutschland (master 16.12.) folgen dem Sprachwechsel');
{
  const WG = await web('src/winterdex/wetterGuide.ts');
  auf('de');
  const de = WG.quellenFuer('DE');
  check('Deutsch: DWD zuerst, GeoSphere mit Zusatz an dritter Stelle, sonst Wort für Wort QUELLEN (Reihenfolge wie master)',
    de.length === 6 && de[0] === WG.QUELLEN[1] && de[1] === WG.QUELLEN[2] && de[3] === WG.QUELLEN[3] && de[4] === WG.QUELLEN[4] && de[5] === WG.QUELLEN[5]
      && de[2] === 'Datenquelle: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0; für Orte in Österreich, in Deutschland nur ergänzend beim Schnee-Wecker und beim Pro-Wetterverlauf)', de);
  check('Deutsch: AT/CH/ohne Land = QUELLEN; Quellenzeile DE beginnt mit dem DWD, sonst QUELLEN_ZEILE',
    WG.quellenFuer('AT') === WG.QUELLEN && WG.quellenFuer(null) === WG.QUELLEN && WG.quellenZeileFuer('CH') === WG.QUELLEN_ZEILE
      && WG.quellenZeileFuer('DE').startsWith('Datenbasis: Deutscher Wetterdienst, eigene Berechnungen (Vorhersagen'));
  const r = inJeder(() => JSON.stringify({ de: WG.quellenFuer('DE'), q: WG.QUELLEN, zeile: WG.quellenZeileFuer('DE') }));
  const falsch = Object.entries(r).filter(([s, v]) => {
    const x = JSON.parse(v);
    return x.de[0] !== x.q[1] || x.de[5] !== x.q[5] || (s !== 'de' && (x.de[2] === de[2] || x.zeile === WG.quellenZeileFuer('DE') || /Orte in Österreich|ergänzend/.test(v)));
  }).map(([s]) => s);
  check(`in ${SPRACHEN.length} anderen Sprachen: Liste in der Sprache der Oberfläche (nicht die beim Laden festgehaltene), kein deutscher Zusatz`, falsch.length === 0, falsch);
  auf('de');
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
