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
//   [Dritte] Punkt 4: Kartenbild-Beschriftung, „Mitarbeiter 3“, Excel-Blattnamen, „Strecke“ (Route/Länge) in der Berichtssprache
//   [Rueckblick] Monatsrückblick-Bild: App-Kopie mit Text-Tabelle, Deutsch wie bisher, Bild in der Berichtssprache
//   [Rechtstexte] Datenschutz/Impressum/AGB je Sprache (lib/rechtsUrl.ts = App = Edge), Mail-Vorschau in der Berichtssprache
//   [Wörter] Bulgarisch „Fahrzeug“ = „превозно средство“ wie die App (kein „возило“)
//   [Kündigung] fi/ro/pl/cs/hu: Kündigung mit dem Wort der Rechtstexte (Update 2, U27); pl „Gesehen“ = „Odczytano“ wie die App
//   [Streumittel] Streumittel in der Sprache, die gerade gilt (Update 2, wie App N2): Liste, PDF, Excel, Erfassen, Rückblick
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
  await web('src/winterdex/aussendienst/tourTexte.ts'); // setzt die Text-Tabellen der Tour-Kopie je Sprache (wie die Fahr-Ansicht)
  const S2 = await web('src/winterdex/strassenTour.ts');
  const eintraege = [{ art: 'strasse', name: 'Schulgasse', status: 'offen' }, { art: 'strasse', name: 'Hauptstraße', status: 'gefahren' }, { art: 'strasse', name: 'Kirchweg', status: 'teilweise' }];
  const werte = () =>
    JSON.stringify({
      foto1: SE.missingPhotoNote(null, 1),
      foto3: SE.missingPhotoNote('Notiz', 3),
      ausf: T.ausfuehrungNotiz('hand'),
      // gespeichert wird die Tour-Notiz in deutsch(…) (einsatz/backend.ts, wie die App data/routes.ts deutschFuerSpeicher)
      tour: K.deutsch(() => ST.tourNotizKurz(eintraege)),
      ersatz: S2.leseAbschnitte([{ von: 0, bis: 2 }, { von: 2, bis: 4, name: 'Ring' }], 10),
      tourName: ST.TOUR_NAME_ERSATZ,
    });
  const r = inJeder(werte);
  auf('de');
  const de = JSON.parse(r.de);
  check('Deutsch wie bisher', de.foto1 === '[Hinweis: 1 Foto war auf dem Gerät nicht mehr lesbar und fehlt im Nachweis.]' && de.foto3.endsWith('\n[Hinweis: 3 Fotos waren auf dem Gerät nicht mehr lesbar und fehlt im Nachweis.]') && de.tour.startsWith('Straßen-Tour: 1 von 3 Straßen gefahren; Schulgasse (nicht gefahren), Kirchweg (teilweise gefahren)') && de.ersatz[0].name === 'Straße 1' && de.ersatz[1].name === 'Ring' && de.tourName === 'Neue Straßen-Tour' && de.ausf.startsWith('[Ausführung: '), de);
  const anders = Object.entries(r).filter(([, v]) => v !== r.de).map(([s, v]) => `${s}: ${v.slice(0, 200)}`);
  check(`in ${SPRACHEN.length} anderen Oberflächen-Sprachen genau dieselben gespeicherten Werte`, anders.length === 0, anders);
  check('einsatz/backend.ts speichert die Tour-Notiz in deutsch(…)', /const kurz = deutsch\(\(\) => tourNotizKurz\(row\.abschnitte \?\? \[\]\)\);/.test(lies('src/winterdex/einsatz/backend.ts')));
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

// ---------------------------------------------------------------------------------------------------------------- [Dritte]
console.log('\n[Dritte] Punkt 4: was im Nachweis/in der Liste für Dritte steht, folgt der Berichtssprache (Kartenbild, „Mitarbeiter 3“, Excel-Blätter, „Strecke“)');
{
  globalThis.__dexwareWb = WB;
  const BE = await web('src/i18n/bericht.ts');
  const KB = await web('src/winterdex/kartenBild.ts');
  const FZ = await web('src/winterdex/fahrtZeit.ts');
  const DF = await web('src/winterdex/einsatz/demoFahrt.ts');
  const RR = await web('src/winterdex/routeReport.ts');
  const ED = await web('src/winterdex/einsatzDaten.ts');
  const WP = await web('src/winterdex/winterdienstPlan.ts');
  const XL = await web('src/winterdex/exportLists.ts');
  const ST = await web('src/winterdex/strassenTour.ts');
  const AT = { id: 'o', name: 'Bauhof Musterstadt', land: 'AT' };
  const FI = { id: 'o', name: 'Kunnossapito Oy', land: 'FI' };
  const US = { id: 'o', name: 'Snow Co', land: 'US', zeitzone: 'America/Chicago' };

  // Kartenbild ohne Browser: Leinwand und Kacheln nachgebaut, jede Beschriftung wird mitgeschrieben
  const texte = [];
  const ctx = new Proxy({}, { get: (o, k) => (k === 'fillText' ? (t) => texte.push(String(t)) : k === 'measureText' ? (t) => ({ width: String(t).length * 6.6 }) : k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
  const vorher = { document: globalThis.document, Image: globalThis.Image };
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx, toDataURL: () => 'data:image/jpeg;base64,AA' }) };
  globalThis.Image = class { set src(u) { this._s = u; setTimeout(() => this.onload?.(), 0); } get src() { return this._s; } };
  const run = DF.demoRun('demo-bauhof');
  const F = FZ.fahrtDaten(run.track, run.started_at, run.ended_at, run.gaps);
  const bild = async (org, ui) => {
    auf(ui);
    texte.length = 0;
    const kb = await KB.kartenBilder(F, { plan: null, marken: [], startLabel: null, endeLabel: null }, { timeZone: 'Europe/Vienna', org });
    const r = { zeiten: kb ? kb.ausschnitte.map((a) => a.zeiten).filter(Boolean) : [], texte: [...texte], ui: K.$t('wd.kartenBild.openstreetmapMitwirkende') };
    auf('de');
    return r;
  };
  const fiQ = WB.fi['wd.kartenBild.openstreetmapMitwirkende'];
  const enQ = WB.en['wd.kartenBild.openstreetmapMitwirkende'];
  const bAT = await bild(AT, 'en');
  check('Kartenbild Betrieb AT, Oberfläche Englisch: Besuchszeiten „… Uhr“ (24 h), Quelle „© OpenStreetMap-Mitwirkende“',
    bAT.zeiten.length === 3 && bAT.zeiten.every((z) => /^\d\d:\d\d–\d\d:\d\d.* Uhr$/.test(z)) && bAT.texte.includes('© OpenStreetMap-Mitwirkende'), bAT);
  const bFI = await bild(FI, 'de');
  check('Kartenbild Betrieb FI, Oberfläche Deutsch: Besuchszeiten und Quelle finnisch (vorher nach dem Laden der Kacheln in der Oberflächen-Sprache)',
    bFI.zeiten.length === 3 && bFI.zeiten.every((z) => !/Uhr/.test(z) && /\d\d\.\d\d/.test(z)) && bFI.texte.includes(fiQ) && !bFI.texte.includes('© OpenStreetMap-Mitwirkende') && fiQ !== '© OpenStreetMap-Mitwirkende', bFI);
  const bUS = await bild(US, 'de');
  check('Kartenbild Betrieb USA: Besuchszeiten 12 h (AM/PM), Quelle englisch', bUS.zeiten.length === 3 && bUS.zeiten.every((z) => /AM|PM/.test(z)) && bUS.texte.includes(enQ), bUS);
  const bOhne = await bild(null, 'en');
  check('ohne Betrieb: Sprache der Oberfläche (wie bisher)', bOhne.texte.includes(enQ) && bOhne.zeiten.every((z) => !/Uhr/.test(z)), bOhne);
  check('danach wieder die Sprache der Oberfläche (Text-Konstanten der Module zurück)', bFI.ui === '© OpenStreetMap-Mitwirkende' && bAT.ui === enQ, [bFI.ui, bAT.ui]);
  // Sammel-Nachweis: ein Kachelsatz, alle Fahrten
  auf('de');
  texte.length = 0;
  const sam = await KB.kartenBilderSammel([{ F, missed: null }, { F, missed: null }], { timeZone: 'Europe/Vienna', org: FI });
  check('Sammel-Kartenbilder Betrieb FI: Quelle finnisch, danach Oberfläche Deutsch', sam.length === 2 && sam.every(Boolean) && texte.filter((t) => t === fiQ).length === 2 && K.$t('wd.kartenBild.openstreetmapMitwirkende') === '© OpenStreetMap-Mitwirkende', texte);
  // Einzel-PDF mit Karte: Zeitmarken im Bild in der Berichtssprache (Finnisch 09.35, nicht 09:35)
  auf('de');
  texte.length = 0;
  const html = await RR.buildRunHtmlMitKarte(FI, run, null, { timeZone: 'Europe/Helsinki' });
  const uhrzeiten = texte.filter((t) => /^\d\d[.:]\d\d$/.test(t));
  check('Fahrt-PDF mit Karte, Betrieb FI: Zeitmarken im Kartenbild finnisch (09.35), PDF-Text finnisch', uhrzeiten.length >= 3 && uhrzeiten.every((t) => t.includes('.')) && html.includes(fiQ) && html.includes('<img'), uhrzeiten.slice(0, 6));
  texte.length = 0;
  await RR.buildRunHtmlMitKarte(AT, run, null, { timeZone: 'Europe/Vienna' });
  const uhrAT = texte.filter((t) => /^\d\d[.:]\d\d$/.test(t));
  check('… Betrieb AT: Zeitmarken wie bisher (09:35)', uhrAT.length >= 3 && uhrAT.every((t) => t.includes(':')), uhrAT.slice(0, 6));
  globalThis.document = vorher.document;
  globalThis.Image = vorher.Image;
  const kbq = lies('src/winterdex/kartenBild.ts');
  const rrq = lies('src/winterdex/routeReport.ts');
  check('Quelltext: zeichne() läuft in imBild (Übersicht, Ausschnitte, Sammel); routeReport gibt den Betrieb mit und rechnet die Zeitmarken im Bericht',
    (kbq.match(/imBild\(opts\.org, \(\) => zeichne\(/g) ?? []).length === 2 && kbq.includes('return imBild(opts.org, () => fahrten.map(') && rrq.includes('const zt = imBericht(org, () => zeitTeile(run, tz));')
      && rrq.includes('{ zeitlimitMs: opts.zeitlimitMs, timeZone: tz, org }') && /timeZone: tz,\n\s+org,\n/.test(rrq));

  // „Mitarbeiter 3“: Ersatzname erst beim Lesen — im Winterdienst-Plan in der Berichtssprache
  auf('en');
  const team = ED.mitgliederAus([{ u: 'u1', n: 'Eva Gruber', rolle: 'owner' }, { u: 'u2', n: null, rolle: 'worker' }, { u: 'u3', n: null, rolle: 'admin' }], new Map());
  const enName = team[2].name;
  const atName = BE.imBericht(AT, () => team[2].name);
  const fiName = BE.imBericht(FI, () => WP.zustaendigText(['u2', 'u3'], team));
  auf('de');
  const deName = team[2].name;
  check('Ersatzname folgt der Sprache, die gerade gilt (Oberfläche EN, Bericht AT = „Verwalter 3“, Bericht FI finnisch)',
    enName === `${WB.en['wd.einsatzDaten.verwalter']} 3` && atName === 'Verwalter 3' && deName === 'Verwalter 3' && fiName === `${WB.fi['wd.einsatzDaten.mitarbeiter']} 2, ${WB.fi['wd.einsatzDaten.verwalter']} 3` && team[0].name === 'E. Gruber', [enName, atName, fiName, deName]);
  check('… JSON/Kopie trägt den Namen (Getter wird gelesen)', JSON.parse(JSON.stringify(team))[1].name === 'Mitarbeiter 2' && { ...team[2] }.name === 'Verwalter 3');

  // Excel-Blattnamen in der Sprache der Liste; die Hinweise nennen genau diese Blätter
  const P = (id, name) => ({ id, org_id: 'o', name, address: `${name}weg 1, 12345 Musterstadt`, customer_name: null, active: true, lat: null, lng: null });
  const op = (id, action, start, extra = {}) => ({ id, org_id: 'o', property_id: 'p1', started_at: start, ended_at: new Date(Date.parse(start) + 1800e3).toISOString(), lat: 51.5, lng: 7.4, gps_accuracy_m: 8, action, grit_material: 'Salz', grit_amount: '12,5 kg', weather: null, notes: null, performed_by: 'u', performer_name: 'Mitarbeiter A', canceled: false, cancel_reason: null, canceled_at: null, created_at: start, entry_hash: 'abcdef0123456789', ausfuehrung: 'hand', ...extra });
  const ops = [op('e1', 'cleared_gritted', '2026-12-01T05:00:00Z'), op('e2', 'gritted', '2026-12-02T05:00:00Z', { canceled: true, cancel_reason: 'doppelt', canceled_at: '2026-12-02T08:00:00Z' })];
  const blaetter = inJeder(() => {
    const sh = XL.operationSheets({ org: AT, properties: [P('p1', 'Wohnanlage Nord')], ops, period: { from: '2026-12-01', to: '2026-12-31' }, propertyId: null, wetter: null });
    return { namen: sh.map((s) => s.name), alles: JSON.stringify(sh), obj: XL.propertySheets(AT, [P('p1', 'Wohnanlage Nord')]).map((s) => s.name) };
  });
  check('Deutsch: Blattnamen wie bisher', JSON.stringify(blaetter.de.namen) === JSON.stringify(['Einsätze', 'Je Objekt', 'Je Mitarbeiter', 'Streumittel', 'Storniert', 'Info']) && JSON.stringify(blaetter.de.obj) === JSON.stringify(['Objekte', 'Info']), blaetter.de);
  const blattFalsch = [];
  for (const s of SPRACHEN) {
    const w = WB[s];
    const soll = ['einsaetze', 'jeObjekt', 'jeMitarbeiter', 'streumittel', 'storniert', 'info'].map((k) => w[`wd.exportLists.${k}`]);
    if (JSON.stringify(blaetter[s].namen) !== JSON.stringify(soll)) blattFalsch.push(`${s}: ${blaetter[s].namen} ≠ ${soll}`);
    if (blaetter[s].namen.some((n) => /Einsätze|Storniert|Streumittel|Je /.test(n))) blattFalsch.push(`${s}: deutsch ${blaetter[s].namen}`);
    // Hinweistexte nennen die Blätter beim Namen
    for (const [text, blatt] of [['eigenesBlattStorniertNicht', 'storniert'], ['aufrundenAufAngefangene5', 'einsaetze'], ['blattStreumittelMengenJe', 'streumittel']]) {
      if (!w[`wd.exportLists.${text}`].includes(w[`wd.exportLists.${blatt}`])) blattFalsch.push(`${s}: ${text} nennt „${w[`wd.exportLists.${blatt}`]}“ nicht`);
    }
    if (blaetter[s].obj[0] !== w['wd.exportLists.objekte']) blattFalsch.push(`${s}: Objekte ${blaetter[s].obj}`);
  }
  check(`in ${SPRACHEN.length} Sprachen: Blattnamen übersetzt, Hinweise nennen dieselben Namen (vorher z. B. cs/pl „Storniert“)`, blattFalsch.length === 0, blattFalsch);
  check('Quelltext: jedes Blatt heißt nach BLATT (keine deutschen Blattnamen mehr im Code)', (lies('src/winterdex/exportLists.ts').match(/ name: BLATT\.\w+,/g) ?? []).length === 10 && !/ name: '/.test(lies('src/winterdex/exportLists.ts')));

  // „Strecke“ = Vorlage (Route) im Nachweis/Plan/Excel; nur die Spalte der Straßen-Tabelle meint die gefahrene Länge
  const ROUTE = ['wd.exportLists.strecke', 'wd.routeReport.strecke', 'wd.schadenfallAkte.strecke', 'wd.streckeLoeschen.strecke', 'wd.winterdienstPlan.strecke'];
  const streckeFalsch = [];
  for (const s of SPRACHEN) {
    const w = WB[s];
    const r = new Set(ROUTE.map((k) => w[k]));
    if (r.size !== 1) streckeFalsch.push(`${s}: Route uneinheitlich ${[...r]}`);
    if (w['wd.strassenTour.strecke'] !== w['wd.FahrtAnsicht.strecke']) streckeFalsch.push(`${s}: Spalte ${w['wd.strassenTour.strecke']} ≠ Fahrt-Ansicht ${w['wd.FahrtAnsicht.strecke']}`);
    if (!['nb', 'sv'].includes(s) && w['wd.strassenTour.strecke'] === w['wd.routeReport.strecke']) streckeFalsch.push(`${s}: Route = Länge (${w['wd.routeReport.strecke']})`);
  }
  auf('de');
  check(`„Strecke“ in ${SPRACHEN.length} Sprachen: Route einheitlich (vorher meist „Distance“), Spalte der Straßen-Tabelle = gefahrene Länge (nb/sv: ein Wort für beides)`, streckeFalsch.length === 0, streckeFalsch);
  check('Deutsch: Spaltenkopf weiter „Strecke“; Straßen-Tabelle nimmt streckeSpalte()', ST.streckeSpalte() === 'Strecke' && rrq.includes('<th class="r">${streckeSpalte()}</th>'));
  delete globalThis.__dexwareWb;
}

// ---------------------------------------------------------------------------------------------------------------- [Rueckblick]
console.log('\n[Rueckblick] Monatsrückblick-Bild: App-Kopie mit Text-Tabelle; Bild und Satz in der Sprache bzw. Berichtssprache');
{
  globalThis.__dexwareWb = WB;
  const { createHash } = await import('node:crypto');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const os = await import('node:os');
  const BE = await web('src/i18n/bericht.ts');
  const MR = await web('src/winterdex/monatsRueckblick.ts');
  const RD = await web('src/winterdex/rueckblickDaten.ts');
  // Kopie = App-Stand 89b564f (Fingerabdruck); mit der App daneben auch byte-gleich
  const RB_SHA = '1738c37691b1f2331b9f59de23f09a31d5720e6eb122fe9f8aa029c4283d53c5'; // App 01ce634: Mengen-Haken für lb/gal
  const kopie = lies('src/winterdex/monatsRueckblick.ts');
  check('Kopie = Stand der App-Quelle (Fingerabdruck, App feat/intl-update2-app 01ce634)', createHash('sha256').update(kopie).digest('hex') === RB_SHA, createHash('sha256').update(kopie).digest('hex'));
  const mobil = process.env.WINTERDEX_MOBILE ?? [path.join(W, '../../../WinterDex-wt-intl/mobile')].find((p) => existsSync(path.join(p, 'src/lib/monatsRueckblick.ts')));
  // Die Release-App 1.1.0 (vc74, release/international) hat die Kopie noch ohne Mengen-Haken (sha c1db74b3…). Das ist bis zum
  // nächsten App-Bau so erwartet (Haken kommt mit feat/intl-update2-app). Gegen sie gilt: App genau dieser Stand, Kopie genau RB_SHA.
  const RB_SHA_RELEASE = 'c1db74b3fb5b936d16f6c0deaee4f788f598c2653c5fa53aa4a7b4e4e48a7ca3';
  if (mobil && existsSync(path.join(mobil, 'src/lib/monatsRueckblick.ts'))) {
    const appKopie = readFileSync(path.join(mobil, 'src/lib/monatsRueckblick.ts'), 'utf8').replace(/\r\n/g, '\n');
    if (createHash('sha256').update(appKopie).digest('hex') === RB_SHA_RELEASE) check('… App = Release 1.1.0 ohne Mengen-Haken (bis zum nächsten App-Bau erwartet), Kopie = Stand mit Haken', createHash('sha256').update(kopie).digest('hex') === RB_SHA);
    else check('… byte-gleich mit der App (WINTERDEX_MOBILE)', appKopie === kopie);
  }
  else console.log('  (Abgleich mit der App übersprungen — WINTERDEX_MOBILE setzen)');

  // Deutsch Zeichen für Zeichen wie die alte Kopie (Ausgangsstand) — Bild, Satz, Teilen-Text, Kacheln, Titel
  const basis = JSON.parse(lies('tools/i18n/umbau.json')).basis;
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'rb-alt-'));
  writeFileSync(path.join(tmp, 'alt.ts'), execFileSync('git', ['-C', W, 'show', `${basis}:src/winterdex/monatsRueckblick.ts`], { encoding: 'utf8' }));
  const ALT = await import(pathToFileURL(path.join(tmp, 'alt.ts')).href);
  const NOV = { j: 2026, m: 11 };
  const e = (t, action, grit_amount, x = {}) => ({ started_at: t, action, grit_material: 'Salz', grit_amount, property_id: x.p ?? 'A', canceled: x.canceled ?? false });
  const ops = [e('2026-11-03T05:00:00Z', 'gritted', '1.200 kg'), e('2026-11-04T02:10:00Z', 'cleared_gritted', '600,5 kg', { p: 'B' }), e('2026-11-05T05:00:00Z', 'cleared', null, { p: 'C' }), e('2026-11-10T05:00:00Z', 'checked_no_action', null)];
  const fahrten = [{ started_at: '2026-11-12T03:00:00Z', action: 'cleared_gritted', grit_material: 'Sole', grit_amount: '240 l', track_length_m: 15430 }];
  const beispiele = (M) => [
    M.rueckblickRechnen(NOV, ops, fahrten, { vormonat: 3 }),
    M.rueckblickRechnen(NOV, ops.slice(0, 1), [], { vormonat: 1 }),
    M.rueckblickRechnen(NOV, ops, [], { vormonat: 9, stand: Date.parse('2026-11-20T10:00:00Z') }),
    M.rueckblickRechnen(NOV, [], fahrten.map((f) => ({ ...f, track_length_m: 0 }))),
  ];
  const alles = (M, rs) => rs.map((r) => [M.rueckblickSvg(r), M.rueckblickSvg(r, { wir: true }), M.rueckblickSatz(r), M.rueckblickSatz(r, true), M.teilenText(r), JSON.stringify(M.kacheln(r)), M.rbTitel(r.monat), M.unterzeile(r), JSON.stringify(M.vergleichText(r))].join('\n'));
  auf('de');
  const aDe = alles(ALT, beispiele(ALT));
  const nDe = alles(MR, beispiele(MR));
  check(`Deutsch: Bild/Satz/Teilen/Kacheln Zeichen für Zeichen wie die alte Kopie (${aDe.length} Beispiele)`, aDe.length === 4 && aDe.every((x, i) => x === nDe[i]), nDe.map((x, i) => (x === aDe[i] ? 'gleich' : x.slice(0, 200))));
  const rs = beispiele(MR);
  const deSvg = MR.rueckblickSvg(rs[0]);
  // jede Sprache der Oberfläche: Bild ohne deutsche Wörter, Kopf wie in der App
  const DEUTSCH = /MONATSRÜCKBLICK|Einsätze|Einsatz |dokumentiert|gefahren|betreut|Nächte|Am häufigsten|Gestreut|meist |Dein |Euer |Stand /; // Monat eigens geprüft (November ist auch Englisch)
  const sprachFalsch = [];
  for (const s of SPRACHEN) {
    auf(s);
    const svg = MR.rueckblickSvg(rs[0]) + MR.rueckblickSvg(rs[2], { wir: true });
    const satz = MR.rueckblickSatz(rs[0]) + MR.teilenText(rs[0]) + MR.rueckblickSatz(rs[2]);
    if (DEUTSCH.test(svg + satz)) sprachFalsch.push(`${s}: deutsch „${(svg + satz).match(DEUTSCH)[0]}“`);
    if (!svg.includes(WB[s]['wd.rueckblickDaten.monatsrueckblick'].replace(/&/g, '&amp;'))) sprachFalsch.push(`${s}: Kopf fehlt`);
    if (MR.monatsName(NOV) !== WB[s]['wd.rueckblickDaten.november']) sprachFalsch.push(`${s}: Monat ${MR.monatsName(NOV)}`);
  }
  auf('de');
  check(`in ${SPRACHEN.length} Sprachen der Oberfläche: Bild und Satz ohne deutsche Wörter, Kopf und Monat wie die App`, sprachFalsch.length === 0, sprachFalsch);
  check('… danach wieder Deutsch (Text-Tabelle zurückgesetzt)', MR.rueckblickSvg(rs[0]) === deSvg);
  // Zahlen und Uhrzeit nach dem Gebietsschema
  auf('fr');
  const fr = { zahl: MR.zahlText(12345) + ' ' + MR.zahlText(12.5, 1), uhr: JSON.stringify(MR.kacheln({ ...rs[0], objekte: 3, naechte: 5, tage: 5, fruehester: '03:10' })) };
  auf('en');
  const en = { zahl: MR.zahlText(12345) + ' ' + MR.zahlText(12.5, 1), uhr: JSON.stringify(MR.kacheln({ ...rs[0], objekte: 3, naechte: 5, tage: 5, fruehester: '03:10' })), km: MR.kmText(15.43) };
  auf('pl');
  const pl = MR.rueckblickSatz(rs[0]);
  auf('de');
  check('Zahlen/Uhrzeit: Französisch „12 345“ (geschütztes Leerzeichen) und „12,5“, Englisch „12,345“ und „12.5“; frühester Start „3:10“ ohne „Uhr“ (Stunde wie die App: numerisch); km bleibt', /^12[\u202f\u00a0]345 12,5$/u.test(fr.zahl) && en.zahl === '12,345 12.5' && !/Uhr/.test(en.uhr + fr.uhr) && en.uhr.includes('"wert":"3:10"') && en.km === '15.4 km', [fr.zahl, en.zahl, en.km, en.uhr, fr.uhr]);
  check(`Mehrzahl wie die App (Polnisch ${rs[0].einsaetze} Einsätze → „many“, 3 Objekte → „few“)`, rs[0].einsaetze === 5 && pl.includes(`5 ${WB.pl['wd.rueckblickDaten.mitWinterdexEinsaetzeDokumentier#many'].split('{{zahl}} ')[1]}`) && pl.includes(`3 ${WB.pl['wd.rueckblickDaten.objekteBetreut#few']}`), pl);
  // Berichtssprache: Bild zum Teilen in der Sprache des Betriebs, Seite in der Sprache der Oberfläche
  auf('en');
  const svgFi = RD.rueckblickSvgFuer({ land: 'FI' }, rs[0]);
  const svgAt = RD.rueckblickSvgFuer({ land: 'AT' }, rs[0]);
  const svgOhne = RD.rueckblickSvgFuer(null, rs[0]);
  const satzFi = RD.rbImBericht({ land: 'FI' }, () => MR.rueckblickSatz(rs[0]));
  const nachher = MR.rueckblickSatz(rs[0]);
  auf('de');
  check('Bild Betrieb FI (Oberfläche EN): finnisch; Betrieb AT: Deutsch Zeichen für Zeichen; ohne Betrieb: Oberfläche',
    svgFi.includes(WB.fi['wd.rueckblickDaten.monatsrueckblick']) && svgAt === deSvg && svgOhne.includes(WB.en['wd.rueckblickDaten.monatsrueckblick']) && satzFi.includes(WB.fi['wd.rueckblickDaten.november']));
  check('… danach Satz wieder in der Oberfläche (Englisch)', nachher.includes('November') && !/Einsätze|dokumentiert/.test(nachher) && !nachher.includes(WB.fi['wd.rueckblickDaten.november']), nachher);
  const seite = lies('src/winterdex/pages/Rueckblick.tsx');
  check('Seite: Bild und Bildtext mit dem Betrieb (Berichtssprache), Herunterladen mit dem Betrieb',
    seite.includes('encodeURIComponent(rueckblickSvgFuer(org, r, { wir }))') && seite.includes('alt={rbImBericht(org, () => rueckblickSatz(r, wir))}') && seite.includes('rueckblickHerunterladen(r, { org })') && seite.includes('org={orgCtx?.org ?? null}'));
  check('PNG: Bild über rueckblickSvgFuer (Betrieb) — Texte setzt rueckblickTexteSetzen bei jedem Sprachwechsel', lies('src/winterdex/rueckblickDaten.ts').includes('const svg = rueckblickSvgFuer(opts.org, r, { wir: opts.wir });') && lies('src/winterdex/rueckblickDaten.ts').includes('modulText(rueckblickTexteSetzen);'));
  rmSync(tmp, { recursive: true, force: true });
  delete globalThis.__dexwareWb;
}


// ---------------------------------------------------------------------------------------------------------------- [Rechtstexte]
console.log('\n[Rechtstexte] Rechtstexte je Sprache (lib/rechtsUrl.ts = App = Edge): Deutsch wie bisher, 12 Sprachen eigene Fassung, sonst englisch');
{
  globalThis.__dexwareWb = WB;
  const { createHash } = await import('node:crypto');
  const R = await web('src/lib/rechtsUrl.ts');
  // EINE Regel: Zeichen für Zeichen gleich in App (mobile/src/lib/rechtsUrl.ts) und Edge (supabase/functions/_shared/rechtsUrl.ts)
  // 18.12.2026: fr it nl pl cs hu ro bg fi sv nb da → /<sprache>/… (vorher 434debc7…: jede Sprache außer Deutsch → /en/…)
  const RECHT_SHA = '368a8caad5b7322b45b821ad8b55077c571191d05dd1fe32a253fcb230b83fb7';
  const quelle = lies('src/lib/rechtsUrl.ts');
  const fp = createHash('sha256').update(quelle).digest('hex');
  check('Regel = gemeinsame Fassung (Fingerabdruck wie App und Edge Function)', fp === RECHT_SHA, fp);
  const mobil = process.env.WINTERDEX_MOBILE ?? [path.join(W, '../../../WinterDex-wt-intl/mobile')].find((p) => existsSync(path.join(p, 'src/lib/rechtsUrl.ts')));
  if (mobil && existsSync(path.join(mobil, 'src/lib/rechtsUrl.ts'))) check('… byte-gleich mit der App', readFileSync(path.join(mobil, 'src/lib/rechtsUrl.ts'), 'utf8').replace(/\r\n/g, '\n') === quelle);
  else console.log('  (Abgleich mit der App übersprungen — App-Kopie noch nicht da bzw. WINTERDEX_MOBILE setzen)');

  const WEB = 'https://winterdex.dexware.app';
  const BISHER = { datenschutz: `${WEB}/datenschutz.html`, impressum: `${WEB}/impressum.html`, agb: `${WEB}/agb.html`, avv: `${WEB}/avv.html`, 'konto-loeschung': `${WEB}/konto-loeschung.html` };
  const DATEI = { datenschutz: 'privacy', impressum: 'imprint', agb: 'terms', avv: 'dpa', 'konto-loeschung': 'delete-account' };
  // Sprachen mit eigenen Rechtstexten auf winterdex.dexware.app (wie tools/sprachseiten.js RECHT_EIGEN in winterdex-web)
  const EIGEN = ['fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'];
  const fassung = (ordner, seite) => `${WEB}/${ordner}/${DATEI[seite]}.html`;
  /** erwarteter Ordner je Sprachangabe: eigene Fassung (auch mit Region, no/nn = nb), sonst en */
  const ORDNER = { en: 'en', 'en-GB': 'en', 'en-US': 'en', xx: 'en', es: 'en', 'fr-CH': 'fr', FR_be: 'fr', ' nb ': 'nb', no: 'nb', nn: 'nb', 'sv-FI': 'sv' };
  for (const c of EIGEN) ORDNER[c] = c;
  const falsch = [];
  for (const seite of Object.keys(BISHER)) {
    for (const s of [undefined, null, '', 'de', 'DE', 'de-AT', 'de_CH']) if (R.rechtsUrl(seite, s) !== BISHER[seite]) falsch.push(`${seite}/${s}: ${R.rechtsUrl(seite, s)}`);
    for (const [s, o] of Object.entries(ORDNER)) if (R.rechtsUrl(seite, s) !== fassung(o, seite)) falsch.push(`${seite}/${s}: ${R.rechtsUrl(seite, s)}`);
  }
  check(`5 Seiten: Deutsch/ohne Sprache = bisherige Adresse; ${EIGEN.length} Sprachen = /<sprache>/… (auch mit Region); en und unbekannte = /en/…`, falsch.length === 0, falsch);
  check('jede Oberflächen-Sprache außer de/en hat eine eigene Fassung (SPRACHEN = EIGEN + en)', SPRACHEN.filter((s) => s !== 'en').every((s) => EIGEN.includes(s)) && EIGEN.every((s) => SPRACHEN.includes(s)), SPRACHEN);
  check('Anker bleibt in allen Fassungen gleich', R.rechtsUrl('datenschutz', 'fi', 'kunden-link') === `${WEB}/fi/privacy.html#kunden-link` && R.rechtsUrl('datenschutz', 'en', 'kunden-link') === `${WEB}/en/privacy.html#kunden-link` && R.rechtsUrl('datenschutz', 'de', 'kunden-link') === `${WEB}/datenschutz.html#kunden-link`);
  // die verlinkten Anker gibt es in der deutschen, der englischen und jeder Sprachfassung (winterdex-web, wenn daneben)
  const webOrdner = process.env.WINTERDEX_WEB ?? [path.join(W, '../../../winterdex-web-wt-intl'), path.join(W, '../../../winterdex-web')].find((p) => existsSync(path.join(p, 'en/privacy.html')));
  if (webOrdner) {
    const ids = (f) => new Set([...readFileSync(path.join(webOrdner, f), 'utf8').matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    const de = ids('datenschutz.html');
    const en = ids('en/privacy.html');
    const anker = ['kunden-link', 'auftraggeber-bericht'];
    check(`verlinkte Anker (${anker.join(', ')}) in datenschutz.html und en/privacy.html`, anker.every((a) => de.has(a) && en.has(a)), { de: [...de], en: [...en] });
    const da = EIGEN.filter((c) => existsSync(path.join(webOrdner, c, 'privacy.html')));
    if (da.length) check(`… und in <sprache>/privacy.html (${da.join(' ')})`, da.every((c) => { const x = ids(`${c}/privacy.html`); return anker.every((a) => x.has(a)); }), da.filter((c) => { const x = ids(`${c}/privacy.html`); return !anker.every((a) => x.has(a)); }));
    else console.log('  (Sprachfassungen <sprache>/privacy.html in diesem winterdex-web-Stand noch nicht vorhanden)');
  } else console.log('  (Anker-Abgleich mit winterdex-web übersprungen — WINTERDEX_WEB setzen)');

  // Nachweis-Seite (Kunden-Link): Deutsch = die bisherigen Konstanten, sonst die Fassung der Sprache
  const ND = await web('src/kunden/nachweisDaten.ts');
  const ndFalsch = SPRACHEN.filter((s) => ND.datenschutzLink(s) !== `${fassung(ORDNER[s], 'datenschutz')}#kunden-link` || ND.impressumLink(s) !== fassung(ORDNER[s], 'impressum'));
  check(`Nachweis-Seite: Deutsch = DATENSCHUTZ_LINK/IMPRESSUM_LINK (unverändert), ${SPRACHEN.length} Sprachen = Fassung der Sprache`,
    ND.DATENSCHUTZ_LINK === `${WEB}/datenschutz.html#kunden-link` && ND.IMPRESSUM_LINK === `${WEB}/impressum.html` && ND.datenschutzLink('de') === ND.DATENSCHUTZ_LINK && ND.impressumLink('de') === ND.IMPRESSUM_LINK && ndFalsch.length === 0, ndFalsch);
  const ns = lies('src/kunden/NachweisSeite.tsx');
  check('Nachweis-Seite: Fuß nimmt die Sprache der Seite (f.sprache)', /href=\{datenschutzLink\(f\.sprache\)\}/.test(ns) && /href=\{impressumLink\(f\.sprache\)\}/.test(ns) && !/DATENSCHUTZ_LINK|IMPRESSUM_LINK/.test(ns));
  const ab = lies('src/kunden/AbmeldenSeite.tsx');
  // seit 19.12.2026 je App: ObjektDex (#o=) verlinkt objektdex.dexware.app (tests/auftraggeber-abmelden.test.mjs [5]), WinterDex wie bisher
  check('Abmelde-Seite: Fuß nimmt die Sprache der Seite; Deutsch = DATENSCHUTZ_BERICHT_LINK wie bisher',
    /<Fuss t=\{t\} sprache=\{sprache\} app=\{appId\} \/>/.test(ab) && /: datenschutzBerichtLink\(sprache\)\}/.test(ab) && /: impressumLink\(sprache\)\}/.test(ab)
      && ND.datenschutzBerichtLink('de') === ND.DATENSCHUTZ_LINK.replace(/#.*$/, '#auftraggeber-bericht') && ND.datenschutzBerichtLink(null) === `${WEB}/datenschutz.html#auftraggeber-bericht`
      && SPRACHEN.every((s) => ND.datenschutzBerichtLink(s) === `${fassung(ORDNER[s], 'datenschutz')}#auftraggeber-bericht`));

  // Mail-Vorschau im Dashboard: in der Berichtssprache wie die App und der Versand (Edge); Deutsch wie bisher
  const M = await web('src/winterdex/auftraggeberMail.ts');
  const B = await web('src/winterdex/auftraggeberBericht.ts');
  const Z = 'Europe/Vienna';
  const op = { id: 'a', started_at: '2026-12-14T04:12:00Z', ended_at: '2026-12-14T04:38:00Z', action: 'cleared_gritted', grit_material: 'Splitt', grit_amount: 'ca. 8 kg', lat: 48.2, gps_accuracy_m: 10, distance_m: 20, canceled: false, weather: null, entry_hash: 'ABCDEF0123456789ff' };
  const basisO = { betrieb: 'Muster GmbH', objekt: '', adresse: 'Lindenweg 4', zone: Z, jetzt: new Date('2026-12-15T22:30:00Z') };
  const mail = (d) => { const m = M.berichtModell(d); return { html: M.berichtHtml(m), text: M.berichtText(m), betreff: m.betreff, name: m.objekte[0]?.name }; };
  const deutschGleich = [];
  for (const [name, o] of [['Beispiel, ohne Sprache', { ...basisO, ops: [] }], ["Beispiel, 'de'", { ...basisO, ops: [], sprache: 'de' }], ['echter Einsatz', { ...basisO, objekt: 'WEG', ops: [op] }]]) {
    const r = B.vorschauDaten(o);
    // so sahen die Daten vorher aus: Ersatzname „Objekt“ statt leer, Datenschutz als Konstante
    const vorher = { ...r.daten, objekte: r.daten.objekte.map((x) => ({ ...x, name: x.name || 'Objekt' })), datenschutzUrl: B.DATENSCHUTZ_URL };
    const a = mail(r.daten);
    const b = mail(vorher);
    if (!(a.html === b.html && a.text === b.text && a.betreff === b.betreff && !('sprache' in r.daten) && r.daten.datenschutzUrl === B.DATENSCHUTZ_URL && (o.ops.length || r.daten.objekte[0].einsaetze[0].menge === 'ca. 10 kg'))) deutschGleich.push(name);
  }
  check('Vorschau Deutsch (ohne Sprache / „de“): Mail Zeichen für Zeichen wie vorher, Datenschutz = DATENSCHUTZ_URL, kein Sprach-Feld', deutschGleich.length === 0, deutschGleich);
  // Deutsch bei englischer/finnischer Oberfläche (AT-Betrieb): dieselbe deutsche Mail (vorher wurde „Objekt“ zu „Property“)
  const jeOberflaeche = inJeder(() => mail(B.vorschauDaten({ ...basisO, ops: [], sprache: 'de' }).daten).html);
  check(`Vorschau Deutsch in allen ${SPRACHEN.length + 1} Oberflächen-Sprachen gleich (Ersatzname „Objekt“ auch bei englischer Oberfläche)`, new Set(Object.values(jeOberflaeche)).size === 1 && /Objekt/.test(jeOberflaeche.de) && !/Property/.test(jeOberflaeche.en));
  const vFalsch = [];
  for (const s of SPRACHEN) {
    const r = B.vorschauDaten({ ...basisO, ops: [], sprache: s });
    const m = mail(r.daten);
    const dsUrl = `${fassung(ORDNER[s], 'datenschutz')}#auftraggeber-bericht`;
    const ok2 = r.daten.sprache === s && r.daten.datenschutzUrl === dsUrl && m.html.includes(dsUrl) && !m.html.includes('datenschutz.html')
      && m.name && (s !== 'en' || m.name === 'Property') && r.daten.objekte[0].einsaetze[0].menge === (s === 'en' ? 'approx. 10 kg' : '10 kg') && !/ca\. 10 kg|Muster GmbH über WinterDex/.test(m.html)
      && M.absenderAnzeige('Muster GmbH', undefined, undefined, M.berichtModell(r.daten).sprache) !== M.absenderAnzeige('Muster GmbH');
    if (!ok2) vFalsch.push(s);
  }
  check(`Vorschau in ${SPRACHEN.length} Berichtssprachen: Sprache der Mail, Datenschutz-Link in der Fassung der Sprache, Ersatzname/Menge/Absender in dieser Sprache`, vFalsch.length === 0, vFalsch);
  check('Absender/Datum in der Vorschau: Deutsch wie bisher', M.absenderAnzeige('Muster GmbH', undefined, undefined, 'de') === M.absenderAnzeige('Muster GmbH') && M.tagLang('2026-12-15', 'de') === M.tagLang('2026-12-15'));
  const teil = lies('src/winterdex/AuftraggeberBerichtTeil.tsx');
  const karte = lies('src/winterdex/KundenLinkKarte.tsx');
  check('Vorschau verdrahtet: Karte gibt berichtsSpracheVon(org) weiter, Teil an vorschauDaten; Absender in der Sprache der Mail, Datum in der Oberfläche',
    /berichtsSprache=\{berichtsSpracheVon\(betriebOrg\)\}/.test(karte) && /ops: ops \?\? \[\], sprache: berichtsSprache \}/.test(teil)
      && /absenderAnzeige\(vorschau\.modell\.betrieb, undefined, undefined, vorschau\.modell\.sprache\)/.test(teil) && /tagLang\(vorschau\.tag, sprache\(\)\)/.test(teil));

  // Anmeldung: AGB/Datenschutz für WinterDex in der Sprache der Oberfläche, andere Apps wie bisher
  const login = lies('src/auth/LoginScreen.tsx');
  const reg = lies('src/apps/registry.ts');
  check('Anmeldung: rechtLink nur für die WinterDex-Seite (RECHT_WEB = landingUrl von WinterDex), sonst Adresse wie bisher',
    /landingUrl === RECHT_WEB \? rechtsUrl\(seite, sprache\(\)\) : `\$\{landingUrl\}\/\$\{seite\}\.html`/.test(login) && /href=\{rechtLink\(app\.landingUrl, 'agb'\)\}/.test(login) && /href=\{rechtLink\(app\.landingUrl, 'datenschutz'\)\}/.test(login)
      && reg.includes(`landingUrl: '${R.RECHT_WEB}'`) && R.rechtsUrl('agb', 'de') === `${R.RECHT_WEB}/agb.html` && R.rechtsUrl('datenschutz', 'de') === `${R.RECHT_WEB}/datenschutz.html`);
  delete globalThis.__dexwareWb;
}

// ---------------------------------------------------------------------------------------------------------------- [Wörter]
console.log('\n[Wörter] Bulgarisch „Fahrzeug“ = „превозно средство“ wie die App (Gesamtprüfung Runde 2, K6)');
{
  const BG = path.join(W, 'src/i18n/bg');
  const werte = Object.assign({}, ...readdirSync(BG).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(BG, f), 'utf8'))));
  const speicher = JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt/bg.json'), 'utf8'));
  const alt = /возил/i;
  check('Dashboard bg: kein „возило“ (Wörterbuch und Speicher)', !Object.values(werte).some((v) => alt.test(v)) && !Object.values(speicher).some((e) => alt.test(e.t)),
    Object.keys(werte).filter((k) => alt.test(werte[k])));
  const fahrzeug = Object.keys(speicher).filter((k) => /Fahrzeug/.test(speicher[k].de) && /Hand \/ Gerät \/ Fahrzeug|das Fahrzeug|fürs Fahrzeug|mit einem Fahrzeug/.test(speicher[k].de));
  check(`Dashboard bg: ${fahrzeug.length} Texte zu „Fahrzeug“ (Hand/Gerät/Fahrzeug, das/fürs/mit einem Fahrzeug) sagen „превозно/превозното средство“`,
    fahrzeug.length >= 7 && fahrzeug.every((k) => /превозн(о|ото) средство/.test(werte[k] ?? '')), fahrzeug.filter((k) => !/превозн(о|ото) средство/.test(werte[k] ?? '')));
  const app = process.env.WINTERDEX_MOBILE;
  if (app && existsSync(path.join(app, 'src/i18n/bg'))) {
    const appText = readdirSync(path.join(app, 'src/i18n/bg')).map((f) => readFileSync(path.join(app, 'src/i18n/bg', f), 'utf8')).join('\n');
    check('App bg: dasselbe Wort (kein „возило“, „превозно средство“ vorhanden)', !alt.test(appText) && /превозно средство/.test(appText));
  } else console.log('  –     ohne WINTERDEX_MOBILE: App-Wort nicht abgeglichen');
}

// ---------------------------------------------------------------------------------------------------------------- [Kündigung]
console.log('\n[Kündigung] fi/ro/pl/cs/hu: ein Wort für die Kündigung wie die Rechtstexte (Update 2, U27; Berichte fi-W1, RO-W1, P4, C3, H2)');
{
  const FALSCH = { fi: /\b(peru|perua|perut|peruttu|peruttavissa|peruttavaa|peruminen|peruutus|peruutuksen)\b/i, ro: /\banul(a|are|area|ați|at)\b/i, pl: /\banul/i,
    cs: /\b(zruš|ruší)/i, hu: /lemond|le nem mond|\bmond(d|od|hatod) le\b/i };
  const RICHTIG = { fi: /irtisano/i, ro: /rezili/i, pl: /wypowie|wypowiad/i, cs: /vypov|výpov/i, hu: /felmond|fel nem mond|\bmond(d|od|hatod) fel\b/i };
  for (const s of Object.keys(FALSCH)) {
    const ordner = path.join(W, 'src/i18n', s);
    const werte = Object.assign({}, ...readdirSync(ordner).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(ordner, f), 'utf8'))));
    const speicher = JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'));
    const kuend = Object.keys(speicher).filter((k) => /kündig|Kündig|kündbar/.test(speicher[k].de) && !/angekündigt|ankündig/i.test(speicher[k].de));
    const falsch = kuend.filter((k) => FALSCH[s].test(werte[k] ?? '') || !RICHTIG[s].test(werte[k] ?? ''));
    check(`Dashboard ${s}: alle ${kuend.length} Texte zur Kündigung mit dem Rechtswort, ohne das alte`, kuend.length >= 25 && falsch.length === 0, falsch.slice(0, 5).map((k) => `${k}: ${werte[k]}`));
    check(`… ${s}: Speicher (tools/i18n/uebersetzt) = Wörterbuch`, kuend.every((k) => speicher[k].t === werte[k]), kuend.filter((k) => speicher[k].t !== werte[k]));
  }
  const ro = Object.assign({}, ...readdirSync(path.join(W, 'src/i18n/ro')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(W, 'src/i18n/ro', f), 'utf8'))));
  const abbrechen = ['rahmen.components.form.abbrechen', 'wd.aussendienst.StreckeDetail.abbrechen', 'wd.pages.TourEditor.abbrechen', 'wd.GratisHinweise.abbrechen'];
  const storniert = ['rahmen.components.ui.storniert', 'wd.RouteSketch.storniert', 'wd.exportLists.storniertAm', 'wd.pages.OperationDetail.storniertAmBegruendung'];
  check('ro: „Abbrechen“ bleibt „Anulați“, „Storniert“ bleibt „Anulat“ (kein Kündigungs-Wort)',
    abbrechen.length > 0 && abbrechen.every((k) => ro[k] === 'Anulați') && storniert.length > 0 && storniert.every((k) => /^Anulat\b/.test(ro[k])), [...abbrechen, ...storniert].map((k) => ro[k]));
  // Fußzeilen-Links wie die Rechtstexte auf dexware.app (Liste von intl-recht, ro nach RO-W1 „Reziliați“)
  const LINK_KUENDIGEN = { en: 'Cancel contracts here', fr: 'Résilier les contrats ici', it: 'Disdici i contratti qui', nl: 'Contracten hier opzeggen', pl: 'Wypowiedz umowy tutaj', cs: 'Vypovědět smlouvy zde', hu: 'Szerződések felmondása itt', ro: 'Reziliați contractele aici', bg: 'Прекратете договорите тук', fi: 'Irtisano sopimukset tästä', sv: 'Säg upp avtal här', nb: 'Si opp avtaler her', da: 'Opsig aftaler her' };
  const LINK_ERSTATTUNG = { en: 'Withdrawal & refund', fr: 'Rétractation et remboursement', it: 'Recesso e rimborso', nl: 'Herroeping & terugbetaling', pl: 'Odstąpienie i zwrot', cs: 'Odstoupení a vrácení peněz', hu: 'Elállás és visszatérítés', ro: 'Retragere și rambursare', bg: 'Отказ и възстановяване на суми', fi: 'Peruuttaminen & maksun palautus', sv: 'Ånger & återbetalning', nb: 'Angrerett og refusjon', da: 'Fortrydelse og refusion' };
  const R = 'rahmen.components.';
  const abweichend = [];
  for (const s of Object.keys(LINK_KUENDIGEN)) {
    const w = JSON.parse(readFileSync(path.join(W, 'src/i18n', s, 'rahmen.json'), 'utf8'));
    for (const k of ['AboPage.vertraegeHierKuendigen', 'LegalLinks.vertraegeHierKuendigen']) if (w[R + k] !== LINK_KUENDIGEN[s]) abweichend.push(`${s} ${k}: ${w[R + k]}`);
    for (const k of ['AboPage.widerrufErstattung', 'PaddleKasse.widerrufErstattung', 'WebBuy.widerrufErstattung']) if (w[R + k] !== LINK_ERSTATTUNG[s]) abweichend.push(`${s} ${k}: ${w[R + k]}`);
  }
  check('Links „Verträge hier kündigen“ und „Widerruf & Erstattung“ in 13 Sprachen wortgleich mit den Rechtstexten (fi „maksun palautus“, ro „Reziliați“)', abweichend.length === 0, abweichend);
  const fi = Object.assign({}, ...readdirSync(path.join(W, 'src/i18n/fi')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(W, 'src/i18n/fi', f), 'utf8'))));
  check('fi: Widerruf bleibt „peruuttaminen“ (Paddle-Text)', /Peruuttaminen ja maksun palautus/.test(fi['rahmen.components.PaddleKasse.verkaeuferUndVertragspartnerFuer']) && /irtisanot sen/.test(fi['rahmen.components.PaddleKasse.verkaeuferUndVertragspartnerFuer']));
  // pl: Knopf „Gesehen“ heißt wie in der App „Odczytano“ (vorher „Przyjęto“; App scripts/test-kuendigung-wort.js [3])
  const pl = Object.assign({}, ...readdirSync(path.join(W, 'src/i18n/pl')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(W, 'src/i18n/pl', f), 'utf8'))));
  const GES = ['wd.EinsatzSteuerung.gesehen', 'wd.EinsatzSteuerung.gesehenUmUhr', 'wd.EinsatzSteuerung.deinTeamBekommtEine', 'wd.einsatzDaten.nochNichtGesehen', 'wd.einsatzDaten.jetztEineStilleMitteilung'];
  check('pl: „Gesehen“ = „Odczytano“ wie in der App (Knopf, Uhrzeit, „jeszcze nie odczytano“, zitiert „Odczytano”)',
    pl[GES[0]] === 'Odczytano' && pl[GES[1]] === 'Odczytano o {{uhr}} ✓' && pl[GES[3]] === 'jeszcze nie odczytano' && [GES[2], GES[4]].every((k) => pl[k].includes('„Odczytano”'))
      && GES.every((k) => !/rzyję/i.test(pl[k])), GES.map((k) => pl[k]));
}

// ---------------------------------------------------------------------------------------------------------------- [Streumittel]
console.log('\n[Streumittel] Streumittel in der Sprache, die gerade gilt (Update 2, wie App N2): gespeichert bleibt der deutsche Schlüssel');
{
  globalThis.__dexwareWb = WB;
  const SM = await web('src/winterdex/streumittel.ts');
  const LB = await web('src/winterdex/labels.ts');
  const MR = await web('src/winterdex/monatsRueckblick.ts');
  await web('src/winterdex/rueckblickDaten.ts');
  const V = await import(pathToFileURL(path.join(W, 'tools/i18n/enUS.mjs')).href);
  const KEYS = ['Splitt', 'Salz', 'Sole', 'Granulat', 'Sonstiges'];
  // Deutsch Zeichen für Zeichen wie vorher (Ausgangsstand: Schlüssel roh, „z. B. …“, „… und …“)
  auf('de');
  check('Deutsch: Name = gespeicherter Schlüssel, freier Text bleibt', KEYS.every((k) => SM.streumittelName(k) === k) && SM.streumittelName('Rollsplitt 2/4') === 'Rollsplitt 2/4');
  check('Deutsch: gritLabel wie vorher („Splitt (2 kg)“, „Salz“, „—“, freier Text)',
    LB.gritLabel('Splitt', '2 kg') === 'Splitt (2 kg)' && LB.gritLabel('Salz', null) === 'Salz' && LB.gritLabel(null, '2 kg') === '—' && LB.gritLabel('Rollsplitt', '1 Sack') === 'Rollsplitt (1 Sack)');
  check('Deutsch: Nachtrag-Beispiel und Speicher-Meldung wie vorher',
    SM.nachtragBeispiel([]) === 'z. B. Splitt, Salz' && SM.nachtragBeispiel(['Splitt']) === 'z. B. Salz, Sole'
      && SM.gespeichertText(['Splitt', 'Sole']) === 'Gespeichert – beim Erfassen stehen jetzt: Salz, Granulat und Sonstiges.', [SM.nachtragBeispiel([]), SM.gespeichertText(['Splitt', 'Sole'])]);
  const NOV = { j: 2026, m: 11 };
  const op = (t, g, menge) => ({ started_at: t, action: 'gritted', grit_material: g, grit_amount: menge, property_id: 'A', canceled: false });
  const rs = MR.rueckblickRechnen(NOV, [op('2026-11-03T05:00:00Z', 'Splitt', '12 kg'), op('2026-11-04T05:00:00Z', 'Splitt', '8 kg'), op('2026-11-05T05:00:00Z', 'Salz', '4 kg')], [], { vormonat: 1 });
  const rsFrei = MR.rueckblickRechnen(NOV, [op('2026-11-03T05:00:00Z', 'Rollsplitt', '12 kg')], [], { vormonat: 1 });
  check('Deutsch: Rückblick-Satz „meist Splitt“ wie vorher', MR.rueckblickSatz(rs).includes('gestreut, meist Splitt') && MR.rueckblickSvg(rs).includes('meist Splitt'), MR.rueckblickSatz(rs));
  // jede andere Sprache: Name aus dem Wörterbuch, kein deutscher Schlüssel in Liste/PDF/Rückblick
  const falsch = [];
  for (const s of SPRACHEN) {
    auf(s);
    for (const k of KEYS) if (SM.streumittelName(k) !== WB[s][`wd.streumittel.name${k}`]) falsch.push(`${s} ${k}: ${SM.streumittelName(k)}`);
    const roh = KEYS.filter((k) => k !== 'Granulat').find((k) => LB.gritLabel(k, '2 kg').startsWith(`${k} `) || SM.nachtragBeispiel([]).includes(k) || SM.gespeichertText([]).includes(k));
    if (roh) falsch.push(`${s}: deutscher Schlüssel „${roh}“ in Anzeige`);
    if (SM.streumittelName('Rollsplitt 2/4') !== 'Rollsplitt 2/4') falsch.push(`${s}: freier Text verändert`);
    const satz = MR.rueckblickSatz(rs);
    const klein = WB[s]['wd.streumittel.nameSplitt'].toLocaleLowerCase(K.gebiet('de-DE'));
    if (!satz.includes(klein) || /Splitt/.test(satz + MR.rueckblickSvg(rs))) falsch.push(`${s}: Rückblick „${satz}“`);
    if (!MR.rueckblickSatz(rsFrei).includes('Rollsplitt')) falsch.push(`${s}: Rückblick freier Text`);
  }
  auf('de');
  check(`in ${SPRACHEN.length} Sprachen: Name aus dem Wörterbuch, keine deutschen Schlüssel in Liste/Detail/PDF (gritLabel), Nachtrag, Team-Karte, Rückblick (klein im Satz); freier Text bleibt`, falsch.length === 0, falsch);
  // Englisch britisch „Grit“, im Nachweis eines US-Betriebs „Sand“ (wie die App WERTE_US)
  auf('en');
  globalThis.__dexwareEnUS = V.ueberlagerung(EN);
  const gb = LB.gritLabel('Splitt', '2 kg');
  const us = K.mitRegion('US', () => LB.gritLabel('Splitt', '2 kg'));
  const usSatz = K.mitRegion('US', () => MR.rueckblickSatz(rs));
  delete globalThis.__dexwareEnUS;
  auf('de');
  // Menge im US-Betrieb in lb (Update 2, lb/gal — gespeichert bleibt „2 kg“; tests/streu-us.test.mjs)
  check('Englisch: „Grit (2 kg)“, US-Betrieb: „Sand (4.41 lb)“ und Rückblick „mostly sand“', gb === 'Grit (2 kg)' && us === 'Sand (4.41 lb)' && /mostly sand/.test(usSatz), [gb, us, usSatz]);
  // Namen gleich der App (typen.streumittel.*), wenn die App daneben liegt
  const app = process.env.WINTERDEX_MOBILE;
  if (app && existsSync(path.join(app, 'src/i18n/en/typen.ts'))) {
    const abw = [];
    for (const s of SPRACHEN) {
      const q = readFileSync(path.join(app, 'src/i18n', s, 'typen.ts'), 'utf8');
      for (const k of KEYS) {
        const m = new RegExp(`'typen\\.streumittel\\.${k}': '((?:[^'\\\\]|\\\\.)*)'`).exec(q);
        if (!m || m[1].replace(/\\'/g, "'") !== WB[s][`wd.streumittel.name${k}`]) abw.push(`${s} ${k}: App ${m?.[1]} · Dashboard ${WB[s][`wd.streumittel.name${k}`]}`);
      }
    }
    check('Namen in allen Sprachen = App (typen.streumittel.*, WINTERDEX_MOBILE)', abw.length === 0, abw);
  } else console.log('  –     ohne WINTERDEX_MOBILE: App-Namen nicht abgeglichen');
  // jede Anzeige-Stelle nimmt den Namen (Quelltext)
  const q = (f) => lies(f);
  check('Anzeige-Stellen: Erfassen (Außendienst + Seite), Team-Karte (Knopf, Titel, „Sonstiges“), Excel (Einsätze, Fahrten, Mengen, gesamt), Rückblick',
    q('src/winterdex/aussendienst/Felder.tsx').includes('{streumittelName(m)}') && q('src/winterdex/pages/EinsatzErfassen.tsx').includes('{streumittelName(m)}')
      && (q('src/winterdex/StreumittelKarte.tsx').match(/streumittelName\(/g) ?? []).length === 4
      && (q('src/winterdex/exportLists.ts').match(/streumittelName\(/g) ?? []).length === 4
      && (q('src/winterdex/rueckblickDaten.ts').match(/mittelText\(mittel\)/g) ?? []).length === 3
      && !/\{m\}\s*<\/button>/.test(q('src/winterdex/aussendienst/Felder.tsx') + q('src/winterdex/pages/EinsatzErfassen.tsx')));
  // Excel „Streumittel gesamt“: Kurztext als Satz je Sprache (vorher fest deutsches „in“, Liter/Job groß im Satz)
  const MG = await web('src/winterdex/streumenge.ts');
  const su = (art, menge, einsaetze) => ({ propertyId: 'p', material: 'Salz', art, menge, einsaetze, von: null, bis: null, texte: [] });
  auf('de');
  const alt = (s) => `${s.menge.toLocaleString('de-DE', { maximumFractionDigits: 2 })} ${s.art === 'l' ? 'Liter' : 'kg'} in ${s.einsaetze} ${s.einsaetze === 1 ? 'Einsatz' : 'Einsätzen'}`;
  const abwDe = [];
  for (const art of ['kg', 'l']) for (const n of [1, 2, 3, 5, 11, 21, 22, 42, 101, 1000]) for (const m of [0, 1, 2.5, 1250.5, 12345.67]) {
    const s = su(art, m, n);
    if (MG.streuKurz(s) !== alt(s)) abwDe.push(`${MG.streuKurz(s)} ≠ ${alt(s)}`);
  }
  check('Deutsch: Kurztext Zeichen für Zeichen wie vorher (kg/Liter, 1–1000 Einsätze, 100 Fälle)', abwDe.length === 0
    && MG.streuKurz(su('kg', 1250.5, 42)) === '1.250,5 kg in 42 Einsätzen' && MG.streuKurz(su('l', 3, 1)) === '3 Liter in 1 Einsatz', abwDe.slice(0, 3));
  const kurz = (s) => { auf(s); const r = [MG.streuKurz(su('kg', 1250.5, 42)), MG.streuKurz(su('l', 3, 1)), MG.streuKurz(su('kg', 7, 2)), MG.streuKurz(su('kg', 7, 5)), MG.streuKurz(su('kg', 7, 25))]; auf('de'); return r; };
  const en = kurz('en');
  check('en: „1,250.5 kg in 42 jobs“, „3 l in 1 job“', en[0] === '1,250.5 kg in 42 jobs' && en[1] === '3 l in 1 job' && en[2] === '7 kg in 2 jobs', en);
  const pl = kurz('pl'); const cs = kurz('cs'); const ro = kurz('ro'); const fr = kurz('fr');
  check('pl/cs/ro/fr: Vorwort und Fall der Sprache (w 1 zleceniu, při 1 zásahu, în 25 de intervenții, en 2 interventions)',
    pl[1] === '3 l w 1 zleceniu' && pl[2] === '7 kg w 2 zleceniach' && pl[3] === '7 kg w 5 zleceniach'
      && cs[1] === '3 l při 1 zásahu' && cs[2] === '7 kg při 2 zásazích'
      && ro[1] === '3 l în 1 intervenție' && ro[3] === '7 kg în 5 intervenții' && ro[4] === '7 kg în 25 de intervenții'
      && fr[1] === '3 l en 1 intervention' && fr[2] === '7 kg en 2 interventions', { pl, cs, ro, fr });
  const deutschRest = [];
  for (const s of SPRACHEN) for (const x of kurz(s)) if (/Liter|Einsatz|Einsätze|Litres| in \d.*Einsätzen|\{\{/.test(x) || (!['en', 'it'].includes(s) && / in \d/.test(x))) deutschRest.push(`${s}: ${x}`);
  check(`13 Sprachen: kein deutsches „in“/„Liter“/„Einsätzen“, keine offenen Platzhalter`, deutschRest.length === 0, deutschRest);
  delete globalThis.__dexwareWb;
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
