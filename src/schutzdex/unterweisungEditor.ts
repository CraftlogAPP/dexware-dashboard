// Unterweisung selbst schreiben / bearbeiten im Browser (07.12.2026, Angleichung an die App vc47) — 1:1 aus
// SchutzDex src/lib/briefingEditor.ts (Grenzen, Aufräumen, Prüftexte). Bitte gleich halten: tests/schutzdex-unterweisung-editor.test.mjs
// vergleicht die Grenzen mit der App-Datei, wenn sie auf dem Rechner liegt.
//  - KI-Entwurf vor dem Speichern umformulieren, ganz eigene Unterweisung bzw. Checkliste ohne KI ('manuell'),
//  - gespeicherte Unterweisung ändern → neue Version (bisherige Nachweise behalten Version + Prüfsumme).
import type { Abschnitt as BriefingSection, Frage as BriefingQuestion } from './unterweisungNeu';

export interface Entwurf {
  titel: string;
  content: BriefingSection[];
  questions: BriefingQuestion[];
}

/** Obergrenzen je Feld (Server speichert jsonb ohne eigene Grenze — hier gegen versehentlich riesige Texte). */
export const GRENZEN = {
  titel: 120,
  abschnittTitel: 120,
  text: 4000,
  punkt: 300,
  frage: 300,
  antwort: 200,
  abschnitte: 20,
  punkte: 30,
  fragen: 15,
  antworten: 5,
} as const;

/** Startpunkt „Selbst schreiben“: ein leerer Abschnitt, keine Fragen (Verständnis-Check ist freiwillig). */
export function leererEntwurf(): Entwurf {
  return { titel: '', content: [{ titel: '', text: '', kernpunkte: [''] }], questions: [] };
}

export function neuerAbschnitt(): BriefingSection {
  return { titel: '', text: '', kernpunkte: [''] };
}

export function neueFrage(): BriefingQuestion {
  return { frage: '', optionen: ['', ''], loesung_index: 0 };
}

const t = (s: unknown): string => (typeof s === 'string' ? s.trim() : '');

/**
 * Für das Speichern aufräumen: Leerzeichen am Rand weg, leere Kernpunkte und ganz leere Abschnitte weg,
 * leere Antworten weg (die richtige Antwort bleibt dieselbe), ganz leere Fragen weg.
 * Eine Frage, deren richtige Antwort leer ist, bleibt stehen (mit loesung_index -1) — pruefen() meldet sie.
 */
export function bereinigen(e: Entwurf): Entwurf {
  const content = (e.content ?? [])
    .map((s) => ({
      titel: t(s.titel),
      text: t(s.text),
      kernpunkte: (s.kernpunkte ?? []).map(t).filter(Boolean),
    }))
    .filter((s) => s.titel || s.text || s.kernpunkte.length);
  const questions = (e.questions ?? [])
    .map((q) => {
      const roh = (q.optionen ?? []).map(t);
      const optionen: string[] = [];
      let loesung = -1;
      roh.forEach((o, i) => {
        if (!o) return;
        if (i === q.loesung_index) loesung = optionen.length;
        optionen.push(o);
      });
      return { frage: t(q.frage), optionen, loesung_index: loesung };
    })
    .filter((q) => q.frage || q.optionen.length);
  return { titel: t(e.titel), content, questions };
}

/** Erster Fehler in Alltagssprache (für den Hinweis beim Speichern) oder null, wenn alles passt. */
export function pruefen(roh: Entwurf): string | null {
  const e = bereinigen(roh);
  if (!e.titel) return 'Bitte einen Titel eintragen.';
  if (e.titel.length > GRENZEN.titel) return `Der Titel ist zu lang (höchstens ${GRENZEN.titel} Zeichen).`;
  if (!e.content.length) return 'Bitte mindestens einen Abschnitt mit Text oder Punkten ausfüllen.';
  if (e.content.length > GRENZEN.abschnitte) return `Höchstens ${GRENZEN.abschnitte} Abschnitte.`;
  for (let i = 0; i < e.content.length; i++) {
    const s = e.content[i];
    const n = `Abschnitt ${i + 1}`;
    if (!s.text && !s.kernpunkte?.length) return `${n}: Bitte einen Text oder mindestens einen Punkt eintragen.`;
    if (s.titel.length > GRENZEN.abschnittTitel) return `${n}: Die Überschrift ist zu lang.`;
    if (s.text.length > GRENZEN.text) return `${n}: Der Text ist zu lang (höchstens ${GRENZEN.text} Zeichen).`;
    if ((s.kernpunkte?.length ?? 0) > GRENZEN.punkte) return `${n}: Höchstens ${GRENZEN.punkte} Punkte.`;
    if (s.kernpunkte?.some((k) => k.length > GRENZEN.punkt)) return `${n}: Ein Punkt ist zu lang (höchstens ${GRENZEN.punkt} Zeichen).`;
  }
  if (e.questions.length > GRENZEN.fragen) return `Höchstens ${GRENZEN.fragen} Fragen.`;
  for (let i = 0; i < e.questions.length; i++) {
    const q = e.questions[i];
    const n = `Frage ${i + 1}`;
    if (!q.frage) return `${n}: Bitte die Frage eintragen.`;
    if (q.frage.length > GRENZEN.frage) return `${n}: Die Frage ist zu lang.`;
    if (q.optionen.length < 2) return `${n}: Bitte mindestens zwei Antworten eintragen.`;
    if (q.optionen.length > GRENZEN.antworten) return `${n}: Höchstens ${GRENZEN.antworten} Antworten.`;
    if (q.optionen.some((o) => o.length > GRENZEN.antwort)) return `${n}: Eine Antwort ist zu lang.`;
    if (q.loesung_index < 0) return `${n}: Bitte die richtige Antwort ausfüllen und markieren.`;
    if (new Set(q.optionen.map((o) => o.toLowerCase())).size !== q.optionen.length) return `${n}: Zwei Antworten sind gleich.`;
  }
  return null;
}

/** Inhalt gleich (nach dem Aufräumen)? Dann ist Speichern unnötig und es entsteht keine neue Version. */
export function inhaltGleich(a: Entwurf, b: Entwurf): boolean {
  return JSON.stringify(bereinigen(a)) === JSON.stringify(bereinigen(b));
}

/** Gespeicherte Unterweisung als bearbeitbarer Entwurf (je Abschnitt mindestens ein leeres Punkt-Feld zum Weiterschreiben). */
export function alsEntwurf(b: { titel: string; content: unknown; questions: unknown }): Entwurf {
  const content: BriefingSection[] = Array.isArray(b.content)
    ? (b.content as Record<string, unknown>[])
        .filter((s) => s && typeof s === 'object')
        .map((s) => ({
          titel: typeof s.titel === 'string' ? s.titel : '',
          text: typeof s.text === 'string' ? s.text : '',
          kernpunkte: Array.isArray(s.kernpunkte) ? (s.kernpunkte as unknown[]).filter((k): k is string => typeof k === 'string') : [],
        }))
    : [];
  const questions: BriefingQuestion[] = Array.isArray(b.questions)
    ? (b.questions as Record<string, unknown>[])
        .filter((q) => q && typeof q === 'object')
        .map((q) => ({
          frage: typeof q.frage === 'string' ? q.frage : '',
          optionen: Array.isArray(q.optionen) ? (q.optionen as unknown[]).map((o) => (typeof o === 'string' ? o : '')) : ['', ''],
          loesung_index: typeof q.loesung_index === 'number' ? q.loesung_index : 0,
        }))
    : [];
  return { titel: b.titel ?? '', content: content.length ? content : [neuerAbschnitt()], questions };
}
