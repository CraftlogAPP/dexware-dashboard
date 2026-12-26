// DokuDex im Dashboard (Qualitätsrunde 01.12.2026): Übersicht zeigt „Kommende Fristen“ wie die Startseite der App —
// nur erkannte Daten ab heute, früheste zuerst. Vorher zählte jedes Dokument mit irgendeiner Frist, auch längst
// abgelaufenen („Mit Fristen“). Die Datums-Erkennung ist eine unveränderte Kopie der App-Datei.
//   Aufruf:  node tests/dokudex-fristen.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const APP = `${process.env.DOKUDEX_APP ?? 'C:/Users/2easy/Desktop/DokuDex'}/src/services/deadlineDate.js`;
// Die App-Dateien importieren sich ohne Endung (.js, Ordner mit index.ts), die Helfer kennen nur „.ts“
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (!/^\.\.?\//.test(spec) || /\.[a-z]+$/i.test(spec)) throw e;
      try {
        return next(`${spec}.js`, ctx);
      } catch {
        return next(`${spec}/index.ts`, ctx);
      }
    }
  },
});
const WEB = await lade('src/dokudex/deadlineDate.ts');

// „vor dem 15.“: Der 15. gehört nicht mehr zur Frist, letzter Tag ist der 14. — ohne App-Ordner geprüft
const tag = (t, language) => {
  const r = WEB.parseDeadlineDate(t, { ref: new Date(2026, 11, 1), language });
  return r.date ? WEB.isoOf(r.date) : null;
};
const VOR = [
  ['Widerspruch vor dem 15.01.2027', undefined, '2027-01-14'],
  ['Kündigung vor Freitag, dem 15. Januar 2027', undefined, '2027-01-14'],
  ['Zahlung bis zum 15.01.2027', undefined, '2027-01-15'],
  ['Nicht vor dem 15.01.2027 bezahlen', undefined, '2027-01-15'],
  ['14 Tage vor dem 15.01.2027', undefined, '2027-01-15'],
  ['Pay before January 15, 2027', 'en', '2027-01-14'],
  ['À payer avant le 15 janvier 2027', 'fr', '2027-01-14'],
  ["À payer jusqu'au 15 janvier 2027", 'fr', '2027-01-15'],
  ['Zapłata przed 15 stycznia 2027', 'pl', '2027-01-14'],
];
const falsch = VOR.filter(([t, l, soll]) => tag(t, l) !== soll).map(([t, l, soll]) => `${t}: ${tag(t, l)} statt ${soll}`);
check(`„vor dem 15.“ ist der 14., „bis zum 15.“ der 15. (${VOR.length} Fälle)`, falsch.length === 0, falsch.join('\n        '));

// Stände der App ohne die weiteren Sprachen (vor 24.12.2026) kennen die Regel noch nicht → dort kein Vergleich
if (existsSync(APP) && existsSync(APP.replace('deadlineDate.js', 'fristSprachen.js'))) {
  // Gleiche Ergebnisse wie die App-Datei an vielen Beispielen (Signalwörter, Bereiche, ohne Jahr, KI-Datum, Englisch)
  const { pathToFileURL } = await import('node:url');
  const A = await import(pathToFileURL(APP).href);
  // Stände der App ohne die Regel zum Jahreswechsel (Jahr davor, jährliche Termine, Kündigungen): Texte ohne Jahr dort nicht vergleichen,
  // sie stehen in tests/jahreswechsel.test.mjs
  const appKennt = readFileSync(APP, 'utf8').includes('KUENDIGEN');
  const ohneJahr = (t, ref) => WEB.findDates(t, ref).some((f) => f.guessed);
  const texte = [
    'Zahlung bis 15.01.2025', 'Zahlbar bis 20.12.2026', 'vom 01.01.2026 bis 31.03.2027', '01.01.–31.03.2027', 'Widerspruch bis 05.12.',
    'spätestens 15. Januar 2027', 'due January 15, 2027', 'Rechnungsdatum 10.11.2026, fällig 24.11.2026', '13/01/2027', '03/04/2027',
    'Frist laut Vertrag', 'Kündigung zum 31.12.2026 möglich', 'Termin 31.02.2027', 'bis 15.01.27', 'Abgabe 2027-03-01', '',
    ...VOR.map(([t]) => t), 'Entro il 5 marzo 2027', 'Vóór 5 maart 2027 opzeggen', 'Do 5 marca 2027', '2027. március 5. előtt', 'március 5-ig', 'Viimeistään 5.3.2027', 'до 5 март 2027 г.',
    'Betala senast 5 mars 2027', 'Betal før 5. marts 2027', 'Plata până la 5 martie 2027', 'Zaplaťte před 5. březnem 2027', 'vor dem 15.01.2027 um 12 Uhr',
  ];
  const sprachen = [undefined, 'en', 'fr', 'it', 'nl', 'pl', 'cs', 'ro', 'bg', 'fi', 'sv', 'nb', 'da', 'hu'];
  const refs = [new Date(2026, 11, 1), new Date(2026, 0, 10), new Date(2027, 5, 30)];
  const ai = [null, '2027-02-28', '2026-12-24', 'kaputt'];
  let gleich = 0;
  let ausgelassen = 0;
  let verschieden = [];
  for (const language of sprachen) for (const t of texte) for (const ref of refs) for (const a of ai) {
    if (!appKennt && ohneJahr(t, ref)) { ausgelassen++; continue; }
    const x = A.parseDeadlineDate(t, { ref, aiDate: a, language });
    const y = WEB.parseDeadlineDate(t, { ref, aiDate: a, language });
    const k = (r) => JSON.stringify([r.date ? r.date.getTime() : null, r.source, r.guessedYear]);
    if (k(x) === k(y)) gleich++;
    else verschieden.push(`${language ?? 'de'} | ${t} | ${ref.toDateString()} | ${a}: App ${k(x)} ≠ Web ${k(y)}`);
  }
  check(`Fristen-Erkennung = App (${gleich} Fälle${ausgelassen ? `, ${ausgelassen} ohne Jahr nicht verglichen: die App kennt die Regel zum Jahreswechsel noch nicht` : ''})`, gleich > 1000 && verschieden.length === 0, verschieden.slice(0, 3).join('\n        '));
  const woerter = await import(pathToFileURL(APP.replace('deadlineDate.js', 'fristSprachen.js')).href);
  check('Fristen-Wörter der weiteren Sprachen = App', JSON.stringify(woerter.FRIST_SPRACHE) === JSON.stringify((await lade('src/dokudex/fristSprachen.ts')).FRIST_SPRACHE));
  const d = new Date(2026, 11, 3);
  check('formatDay/daysUntilDeadline/reminderTimeFor = App', A.formatDay(d) === WEB.formatDay(d) && A.daysUntilDeadline(d, new Date(2026, 11, 1)) === WEB.daysUntilDeadline(d, new Date(2026, 11, 1)) && JSON.stringify(A.reminderTimeFor(d, new Date(2026, 11, 1, 8))) === JSON.stringify(WEB.reminderTimeFor(d, new Date(2026, 11, 1, 8))));
} else console.log('  (DokuDex-Repo mit fristSprachen.js nicht gefunden — Vergleich übersprungen)');

const F = await lade('src/dokudex/fristen.ts');
const now = new Date(2026, 11, 1, 9, 0, 0);
const doc = (id, deadlines, extra = {}) => ({ id, updated_at: '', title: `Dok ${id}`, type: 'invoice', project_id: null, ai_type: null, summary: null, deadlines, notes: null, created_at: '2026-11-20T10:00:00.000Z', ...extra });
const docs = [
  doc('alt', ['Zahlung bis 15.01.2025']),
  doc('bald', ['Zahlbar bis 20.12.2026', 'Widerspruch bis 05.12.2026']),
  doc('ohne', ['Frist laut Vertrag']),
  doc('ki', ['Kündigung spätestens drei Monate vorher'], { deadline_dates: ['2027-02-28'] }),
  doc('heute', ['Abgabe bis 01.12.2026']),
];
const u = F.naechsteFristen(docs, now);
const ids = u.map((x) => `${x.doc.id}:${x.date.getDate()}.${x.date.getMonth() + 1}.`);
check('abgelaufene Frist zählt nicht', !u.some((x) => x.doc.id === 'alt'), ids);
check('Frist ohne erkennbares Datum zählt nicht', !u.some((x) => x.doc.id === 'ohne'));
check('heute fällig zählt noch', u.some((x) => x.doc.id === 'heute'));
check('KI-Datum wird genutzt (28.02.2027)', u.some((x) => x.doc.id === 'ki' && x.date.getFullYear() === 2027));
check('früheste zuerst: heute → 05.12. → 20.12. → 2027', ids.join(',') === 'heute:1.12.,bald:5.12.,bald:20.12.,ki:28.2.', ids);
const ov = quelle('src/dokudex/pages/Overview.tsx');
check('Übersicht nutzt naechsteFristen, nicht mehr „Mit Fristen“', ov.includes('naechsteFristen(docs') && !ov.includes('withDeadlines'));
check('Abfrage lädt die KI-Daten der Fristen', quelle('src/dokudex/api.ts').includes("'deadline_dates:data->analysis->deadlineDates'"));

ende();
