// SchutzDex: Unterweisung selbst schreiben / bearbeiten im Browser (07.12.2026) — Angleichung an die App vc47
// (briefingEditor.ts, updateBriefing): gleiche Grenzen + Prüftexte, Aufräumen, neue Version nur auf aktuellem Stand.
//   Aufruf:  node tests/schutzdex-unterweisung-editor.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const E = await lade('src/schutzdex/unterweisungEditor.ts');
const U = await lade('src/schutzdex/unterweisungNeu.ts');

// ── gleich wie die App (wenn das App-Projekt auf diesem Rechner liegt)
const APP = `${appOrdner('SchutzDex')}/src/lib/briefingEditor.ts`;
if (existsSync(APP)) {
  const app = readFileSync(APP, 'utf8');
  const grenzen = (q) => q.match(/export const GRENZEN = \{[\s\S]*?\} as const;/)?.[0].replace(/\s+/g, ' ');
  check('Grenzen wie die App', grenzen(app) === grenzen(quelle('src/schutzdex/unterweisungEditor.ts')));
  const texte = (q) => [...q.matchAll(/return [`'](.*?)[`'];/g)].map((m) => m[1]).join('|');
  check('Prüftexte wie die App', texte(app) === texte(quelle('src/schutzdex/unterweisungEditor.ts')));
}

// ── Aufräumen + Prüfen
const roh = {
  titel: ' Glasreinigung ',
  content: [{ titel: ' Leiter ', text: '', kernpunkte: ['Standsicher aufstellen', ' ', ''] }, { titel: '', text: '', kernpunkte: [''] }],
  questions: [{ frage: 'Wie?', optionen: ['', 'Standsicher', 'Egal'], loesung_index: 1 }, { frage: '', optionen: ['', ''], loesung_index: 0 }],
};
const b = E.bereinigen(roh);
check('leere Abschnitte/Punkte/Fragen fallen weg', b.content.length === 1 && b.content[0].kernpunkte.length === 1 && b.questions.length === 1);
check('richtige Antwort bleibt dieselbe, wenn davor eine leere wegfällt', b.questions[0].optionen[b.questions[0].loesung_index] === 'Standsicher');
check('vollständig → kein Fehler', E.pruefen(roh) === null);
check('ohne Titel → Hinweis', E.pruefen({ ...roh, titel: ' ' }) === 'Bitte einen Titel eintragen.');
check('richtige Antwort leer → Hinweis', /richtige Antwort/.test(E.pruefen({ ...roh, questions: [{ frage: 'x', optionen: ['a', 'b', ''], loesung_index: 2 }] }) ?? ''));
check('zwei gleiche Antworten → Hinweis', /gleich/.test(E.pruefen({ ...roh, questions: [{ frage: 'x', optionen: ['Ja', 'ja'], loesung_index: 0 }] }) ?? ''));
check('Checkliste ohne Fragen ist erlaubt', E.pruefen({ titel: 'Checkliste Büro', content: [{ titel: '', text: '', kernpunkte: ['Fenster zu'] }], questions: [] }) === null);
check('leerer Entwurf zum Selbstschreiben', E.leererEntwurf().content.length === 1 && E.leererEntwurf().questions.length === 0);
check('unverändert = kein Speichern nötig', E.inhaltGleich(roh, E.bereinigen(roh)));
check('kaputter Bestand → bearbeitbar ohne Absturz', E.alsEntwurf({ titel: 'x', content: 'kaputt', questions: null }).content.length === 1);

// ── Speichern „selbst geschrieben“ + neue Version nur auf aktuellem Stand
const db = { briefing: [] };
const sb = fakeClient(db);
await U.speichereUnterweisung(sb, { orgId: 'o1', entwurf: b, land: 'DE', branche: null, taetigkeit: null, thema: null, generiertVon: 'manuell' });
check('selbst geschrieben → generiert_von manuell, Version 1', db.briefing[0].generiert_von === 'manuell' && db.briefing[0].version === 1);
const id = (db.briefing[0].id ??= 'b1');
const geladen = await U.ladeUnterweisung(sb, id);
check('laden liefert Inhalt', geladen?.content?.length === 1);
check('unbekannte ID → null', (await U.ladeUnterweisung(sb, 'gibtsnicht')) === null);
const v2 = await U.aktualisiereUnterweisung(sb, id, 1, { ...b, titel: 'Glasreinigung neu' });
check('Ändern → Version 2, neuer Titel', v2 === 2 && db.briefing[0].version === 2 && db.briefing[0].titel === 'Glasreinigung neu');
let veraltet = '';
try { await U.aktualisiereUnterweisung(sb, id, 1, { ...b, titel: 'Alter Stand' }); } catch (e) { veraltet = e.message; }
check('veralteter Stand (z. B. in der App geändert) → Fehler, nichts überschrieben', /inzwischen geändert/.test(veraltet) && db.briefing[0].titel === 'Glasreinigung neu');

// ── Einbindung
const neu = quelle('src/schutzdex/pages/UnterweisungNeu.tsx');
check('„Selbst schreiben (ohne KI)“ + „Bearbeiten“', /Selbst schreiben \(ohne KI\)/.test(neu) && />\s*Bearbeiten\s*</.test(neu));
check('Selbst schreiben prüft die Gratis-Grenze vorher (wie die App)', /onSelbst[\s\S]*?await frei\(\)/.test(neu));
check('Speichern prüft + bereinigt + Herkunft', /pruefen\(entwurf\)/.test(neu) && /bereinigen\(entwurf\)/.test(neu) && /generiertVon: herkunft/.test(neu));
const detail = quelle('src/schutzdex/pages/UnterweisungDetail.tsx');
check('Detail: Rückfrage bei vorhandenen Nachweisen', /countBriefingCompletions/.test(detail) && /bisherigen Nachweise bleiben unverändert/.test(detail));
check('Route unterweisungen/:id + Titel verlinkt', /path="unterweisungen\/:id"/.test(quelle('src/schutzdex/SchutzdexArea.tsx')) && /unterweisungen\/\$\{b\.id\}/.test(quelle('src/schutzdex/pages/Briefings.tsx')));

ende('schutzdex-unterweisung-editor');
