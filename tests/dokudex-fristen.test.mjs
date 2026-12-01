// DokuDex im Dashboard (Qualitätsrunde 01.12.2026): Übersicht zeigt „Kommende Fristen“ wie die Startseite der App —
// nur erkannte Daten ab heute, früheste zuerst. Vorher zählte jedes Dokument mit irgendeiner Frist, auch längst
// abgelaufenen („Mit Fristen“). Die Datums-Erkennung ist eine unveränderte Kopie der App-Datei.
//   Aufruf:  node tests/dokudex-fristen.test.mjs
import { existsSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const APP = 'C:/Users/2easy/Desktop/DokuDex/src/services/deadlineDate.js';
const WEB = await lade('src/dokudex/deadlineDate.ts');
if (existsSync(APP)) {
  // Gleiche Ergebnisse wie die App-Datei an vielen Beispielen (Signalwörter, Bereiche, ohne Jahr, KI-Datum, Englisch)
  const { pathToFileURL } = await import('node:url');
  const A = await import(pathToFileURL(APP).href);
  const texte = [
    'Zahlung bis 15.01.2025', 'Zahlbar bis 20.12.2026', 'vom 01.01.2026 bis 31.03.2027', '01.01.–31.03.2027', 'Widerspruch bis 05.12.',
    'spätestens 15. Januar 2027', 'due January 15, 2027', 'Rechnungsdatum 10.11.2026, fällig 24.11.2026', '13/01/2027', '03/04/2027',
    'Frist laut Vertrag', 'Kündigung zum 31.12.2026 möglich', 'Termin 31.02.2027', 'bis 15.01.27', 'Abgabe 2027-03-01', '',
  ];
  const refs = [new Date(2026, 11, 1), new Date(2026, 0, 10), new Date(2027, 5, 30)];
  const ai = [null, '2027-02-28', '2026-12-24', 'kaputt'];
  let gleich = 0;
  let verschieden = [];
  for (const t of texte) for (const ref of refs) for (const a of ai) {
    const x = A.parseDeadlineDate(t, { ref, aiDate: a });
    const y = WEB.parseDeadlineDate(t, { ref, aiDate: a });
    const k = (r) => JSON.stringify([r.date ? r.date.getTime() : null, r.source, r.guessedYear]);
    if (k(x) === k(y)) gleich++;
    else verschieden.push(`${t} | ${ref.toDateString()} | ${a}: App ${k(x)} ≠ Web ${k(y)}`);
  }
  check(`Fristen-Erkennung = App (${gleich} Fälle)`, verschieden.length === 0, verschieden.slice(0, 3).join('\n        '));
  const d = new Date(2026, 11, 3);
  check('formatDay/daysUntilDeadline/reminderTimeFor = App', A.formatDay(d) === WEB.formatDay(d) && A.daysUntilDeadline(d, new Date(2026, 11, 1)) === WEB.daysUntilDeadline(d, new Date(2026, 11, 1)) && JSON.stringify(A.reminderTimeFor(d, new Date(2026, 11, 1, 8))) === JSON.stringify(WEB.reminderTimeFor(d, new Date(2026, 11, 1, 8))));
} else console.log('  (DokuDex-Repo nicht gefunden — Vergleich übersprungen)');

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
check('Übersicht nutzt naechsteFristen, nicht mehr „Mit Fristen“', ov.includes('naechsteFristen(docs)') && !ov.includes('withDeadlines'));
check('Abfrage lädt die KI-Daten der Fristen', quelle('src/dokudex/api.ts').includes("'deadline_dates:data->analysis->deadlineDates'"));

ende();
