// DokuDex im Dashboard (Qualitätsrunde 01.12.2026): Übersicht zeigt „Kommende Fristen“ wie die Startseite der App —
// nur erkannte Daten ab heute, früheste zuerst. Vorher zählte jedes Dokument mit irgendeiner Frist, auch längst
// abgelaufenen („Mit Fristen“). Die Datums-Erkennung ist eine unveränderte Kopie der App-Datei.
//   Aufruf:  node tests/dokudex-fristen.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const APP = 'C:/Users/2easy/Desktop/DokuDex/src/services/deadlineDate.js';
if (existsSync(APP)) {
  const a = readFileSync(APP, 'utf8').replace(/\r\n/g, '\n');
  check('deadlineDate.js ist eine unveränderte Kopie der App-Datei', a === quelle('src/dokudex/deadlineDate.js'));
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
