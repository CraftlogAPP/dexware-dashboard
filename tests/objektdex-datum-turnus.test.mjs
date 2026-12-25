// ObjektDex-Bereich: Datum in der Form des Landes (Anzeige UND Eingabe) und „monatlich“ alle n Monate (22.12.2026)
//   [1] Deutsch zeichengleich wie bisher
//   [2] jede Sprache: Angezeigtes liest sich zurück, Muster passt zur Anzeige, nie „TT.MM.“ bzw. „DD.MM.YYYY“ aus dem Deutschen
//   [3] alle 2/3/6/12 Monate: Termine, Text, Heute-Stand wie App (mobile/scripts/test-turnus.mjs) und Datenbank
//   [4] nachgeholte überfällige Leistung zählt als erledigt
//   [5] Quelltext: keine festen Muster, Nachweis und Soll/Ist kennen den Monats-Rhythmus
//   node tests/objektdex-datum-turnus.test.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const S = path.join(here, '..', 'src');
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
const lade = (p) => import(pathToFileURL(path.join(S, p)).href);
const I = await lade('i18n/index.ts');
const T = await lade('objektdex/turnus.ts');
const F = await lade('lib/format.ts');

let ok = 0;
let fail = 0;
const glatt = (x) => String(x).replace(/[\u00a0\u202f]/g, ' ');
const t = (name, ist, soll) => {
  if (glatt(ist) === String(soll)) ok++;
  else {
    fail++;
    console.log(`FEHLER  ${name}\n   ist:  ${glatt(ist)}\n   soll: ${soll}`);
  }
};
const tabelle = (s) => Object.assign({}, ...['od', 'od-pages', 'od-rahmen', 'rahmen'].map((d) => JSON.parse(readFileSync(path.join(S, 'i18n', s, `${d}.json`), 'utf8'))));
const quelle = (f) => readFileSync(path.join(S, 'objektdex', f), 'utf8');

// [1] Deutsch
t('de: Anzeige', T.formatDay('2026-12-01'), '01.12.2026');
t('de: kurz', T.formatTagKurz('2026-12-01'), '01.12.');
t('de: Muster', T.datumsMuster(), 'TT.MM.JJJJ');
t('de: liest 1.12.26', T.parseDay('1.12.26'), '2026-12-01');
t('de: kein ISO, kein Schrägstrich (wie bisher)', `${T.parseDay('2026-12-01')} ${T.parseDay('01/12/2026')} ${T.parseDay('31.02.2026')}`, 'null null null');

// [2] Länder
const LAND = [
  ['en', 'GB', '01/12/2026', 'DD/MM/YYYY'], ['en', 'US', '12/01/2026', 'MM/DD/YYYY'], ['fr', 'FR', '01/12/2026', 'JJ/MM/AAAA'], ['it', 'IT', '01/12/2026', 'GG/MM/AAAA'],
  ['nl', 'NL', '01-12-2026', 'DD-MM-JJJJ'], ['pl', 'PL', '01.12.2026', 'DD.MM.RRRR'], ['sv', 'SE', '2026-12-01', 'ÅÅÅÅ-MM-DD'],
];
for (const [s, land, anzeige, muster] of LAND) {
  I.spracheFuerTest(s, tabelle(s));
  t(`${s}-${land}: Anzeige`, I.mitRegion(land, () => T.formatDay('2026-12-01')), anzeige);
  t(`${s}-${land}: Muster`, I.mitRegion(land, () => T.datumsMuster()), muster);
}
for (const s of I.SPRACHEN.filter((x) => x !== 'de')) {
  I.spracheFuerTest(s, tabelle(s));
  for (const land of s === 'en' ? ['GB', 'US', 'IE'] : [null]) {
    I.mitRegion(land, () => {
      for (const d of ['2026-12-01', '2027-02-28', '2028-02-29']) t(`${s}-${land}: ${glatt(T.formatDay(d))} liest sich zurück`, T.parseDay(T.formatDay(d)), d);
      t(`${s}-${land}: gleiche Form wie fmtDate`, T.formatDay('2026-12-22'), glatt(F.fmtDate('2026-12-22T12:00:00Z', 'UTC')));
      t(`${s}-${land}: Jahr zuerst geht immer`, T.parseDay('2026-12-19'), '2026-12-19');
      t(`${s}-${land}: Unsinn ungültig`, `${T.parseDay('abc')} ${T.parseDay('')} ${T.parseDay('2026-02-31')} ${T.parseDay('1.2')}`, 'null null null null');
      t(`${s}-${land}: Muster so lang wie die Anzeige`, T.datumsMuster().length, T.formatDay('2026-12-22').length);
      t(`${s}-${land}: kurz ohne Jahr, ohne Rest`, /26/.test(T.formatTagKurz('2026-12-10')) || /[/\-\s]$/.test(T.formatTagKurz('2026-12-10')), false);
      const satz = I.$t('od.pages.Report.zeitraumBitteAlsTt', { muster: T.datumsMuster() });
      t(`${s}-${land}: Hinweis nennt das Muster`, satz.includes(T.datumsMuster()) && !satz.includes('{{'), true);
    });
  }
}
I.spracheFuerTest('en', tabelle('en'));
t('en-US: 12/01 ist der 1. Dezember, 13/01 ungültig', I.mitRegion('US', () => `${T.parseDay('12/1/26')} ${T.parseDay('13/01/2026')}`), '2026-12-01 null');
t('en-GB: 1/12 ist der 1. Dezember', I.mitRegion('GB', () => T.parseDay('1/12/2026')), '2026-12-01');

// Zweideutige Tage: „4/3/2027“ ist in den USA der 3. April, in Großbritannien der 4. März
t('en-US: 4/3/2027 = 3. April', I.mitRegion('US', () => ['4/3/2027', '04/03/27', '4-3-2027'].map((x) => T.parseDay(x)).join()), '2027-04-03,2027-04-03,2027-04-03');
t('en-GB: 4/3/2027 = 4. März', I.mitRegion('GB', () => T.parseDay('4/3/2027')), '2027-03-04');
for (const land of ['US', 'GB', 'CA']) {
  let falsch = 0;
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= 12; d++) {
    const x = `2027-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (I.mitRegion(land, () => T.parseDay(T.formatDay(x))) !== x) falsch++;
  }
  t(`en-${land}: alle 144 zweideutigen Tage lesen sich zurück`, falsch, 0);
}

// [3] alle n Monate
I.spracheFuerTest('de', null);
const Q = (n, tag, start) => ({ id: 'Q', active: true, cadence: 'monthly', weekdays: [], monthDay: tag, monthInterval: n, startOn: start, endOn: null });
const q3 = Q(3, 15, '2026-03-01');
const op = (tag, canceled = false) => ({ startedAt: `${tag}T08:00:00Z`, serviceIds: ['Q'], canceled });
t('vierteljährlich: 15.03. und 15.06. ja, 15.04. nein', [T.isDue(q3, '2026-03-15'), T.isDue(q3, '2026-06-15'), T.isDue(q3, '2026-04-15')].join(), 'true,true,false');
t('nächster Termin ab 16.12.', T.nextDue(q3, '2026-12-16'), '2027-03-15');
t('jährlich: nächster Termin', T.nextDue(Q(12, 1, '2026-12-06'), '2026-12-06'), '2027-12-01');
t('Soll 2026', `${T.dueCount(q3, '2026-01-01', '2026-12-31')} ${T.dueCount(Q(1, 15, '2026-01-01'), '2026-01-01', '2026-12-31')}`, '4 12');
t('Juni verpasst → überfällig', T.serviceToday(q3, [], '2026-09-14').overdue, true);
t('Einsatz im Termin-Monat erfüllt den Termin', T.serviceToday(q3, [op('2026-06-12')], '2026-09-14').overdue, false);
t('am 10. erledigt → am 15. erledigt', T.propertyToday([q3], [op('2026-06-12'), op('2026-09-10')], '2026-09-15').status, 'done');
t('Text vierteljährlich', T.cadenceText(q3), 'Vierteljährlich am 15. · Mär · Jun · Sep · Dez');
t('Text halbjährlich', T.cadenceText(Q(6, 31, '2026-02-01')), 'Halbjährlich am Monatsletzten · Feb · Aug');
t('Text jährlich', T.cadenceText(Q(12, 1, '2026-12-06')), 'Jährlich am 1. Dezember');
t('Text monatlich unverändert', `${T.cadenceText(Q(1, 15, '2026-02-01'))} ${T.cadenceText({ cadence: 'monthly', weekdays: [], monthDay: 15 })}`, 'Monatlich am 15. Monatlich am 15.');
t('Rhythmus nur bei monatlich', T.intervallMonate({ cadence: 'weekly', monthInterval: 3 }), 1);
for (const s of I.SPRACHEN.filter((x) => x !== 'de')) {
  I.spracheFuerTest(s, tabelle(s));
  const texte = [q3, Q(2, 31, '2026-01-01'), Q(6, 1, '2026-01-01'), Q(12, 15, '2026-05-01'), Q(12, 31, '2026-05-01')].map((x) => T.cadenceText(x));
  t(`${s}: Rhythmus übersetzt, ohne Platzhalter`, texte.every((x) => x && !/\{\{|undefined|jährlich|Monats/.test(x)) && new Set(texte).size === 5, true);
}
I.spracheFuerTest('de', null);

// [4] nachgeholt
const mo = { id: 'Q', active: true, cadence: 'weekly', weekdays: [1], monthDay: null, startOn: '2026-10-01', endOn: null };
t('Montag verpasst, Dienstag erledigt → erledigt', T.propertyToday([mo], [op('2026-10-12'), op('2026-10-20')], '2026-10-20').status, 'done');
t('storniert → wieder überfällig', T.propertyToday([mo], [op('2026-10-12'), op('2026-10-20', true)], '2026-10-20').status, 'overdue');
t('nur ein Zusatz-Einsatz → nichts fällig', T.propertyToday([mo], [op('2026-10-19'), op('2026-10-20')], '2026-10-20').status, 'none');

// [5] Quelltext
for (const f of ['pages/Leistungen.tsx', 'pages/Operations.tsx', 'pages/PropertyDetail.tsx', 'pages/Report.tsx']) {
  const q = quelle(f);
  t(`${f}: Muster und Eingabe folgen der Sprache`, !/placeholder="TT|parseGermanDay|formatDay\([^)]*\)\.slice\(/.test(q) && /placeholder=\{datumsMuster\(\)\}/.test(q), true);
}
// PropertyDetail rechnet seit 23.12.2026 mit alsTurnus (heute.ts) statt einer eigenen Abschrift
t('pages/PropertyDetail.tsx: kennt „alle n Monate“', /const spec = alsTurnus\(sv\)/.test(quelle('pages/PropertyDetail.tsx')) && /monthInterval: s\.month_interval, startOn: s\.start_on/.test(quelle('heute.ts')), true);
for (const f of ['pages/SollIst.tsx', 'report.ts']) t(`${f}: kennt „alle n Monate“`, /monthInterval: sv\.month_interval, startOn: sv\.start_on/.test(quelle(f)), true);
t('Speichern: Rhythmus nur mitschicken, wenn gewählt', /s\.month_interval != null \? \{ month_interval: s\.month_interval \} : \{\}/.test(quelle('festeTermine.ts')) && /leistungSpalten = \(s: ServiceInput\) => \(\{ name: s\.name\.trim\(\), \.\.\.turnusSpalten\(s\)/.test(quelle('aendern.ts')) && /const row = leistungSpalten\(s\)/.test(quelle('data.ts')), true);

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
