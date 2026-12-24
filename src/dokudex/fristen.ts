// „Nächste Fristen“ wie die Startseite der DokuDex-App (HomeScreen upcoming): je Dokument die erkannten Frist-Daten
// (deadlineDate.js = Kopie aus der App), nur ab heute (lokale Mitternacht), früheste zuerst. Bezug für Texte ohne Jahr
// ist das Anlagedatum des Dokuments — wie in der App. Getestet in tests/dokudex-fristen.test.mjs.
import { describeDeadlines } from './deadlineDate';
import type { DocumentSummary } from './types';

export interface KommendeFrist {
  doc: DocumentSummary;
  text: string;
  date: Date;
}

export function naechsteFristen(docs: DocumentSummary[], now: Date = new Date(), sprache = 'de'): KommendeFrist[] {
  const heute = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out: KommendeFrist[] = [];
  for (const doc of docs) {
    if (!doc.deadlines?.length) continue;
    const ref = doc.created_at ? new Date(doc.created_at) : now;
    for (const d of describeDeadlines({ deadlines: doc.deadlines, deadlineDates: doc.deadline_dates ?? [] }, ref, sprache)) {
      if (d.date instanceof Date && !Number.isNaN(d.date.getTime()) && d.date >= heute) out.push({ doc, text: d.text, date: d.date });
    }
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}
