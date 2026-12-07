// SchutzDex: neue Unterweisung im Browser (07.12.2026, Web-Paket B2): KI-Antwort geprüft wie validateBriefing der App,
// Gratis-Grenze 1 (unklar → nie still erlauben), Speichern wie createBriefing, Einbindung (Route, Knopf, Pro-Weg).
//   Aufruf:  node tests/schutzdex-unterweisung-neu.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const U = await lade('src/schutzdex/unterweisungNeu.ts');

// ── Prüfung der KI-Antwort
const gut = {
  titel: ' Leitern sicher benutzen ',
  content: [{ titel: 'Vor der Benutzung', text: 'Sichtprüfung …', kernpunkte: ['Sprossen prüfen', ' ', 3] }],
  questions: [{ frage: 'Wann prüfen?', optionen: ['Vor jeder Benutzung', 'Einmal im Jahr'], loesung_index: 0 }],
};
const p = U.pruefeUnterweisung(gut);
check('Titel getrimmt', p.titel === 'Leitern sicher benutzen');
check('leere / falsche Kernpunkte fallen weg', p.content[0].kernpunkte.length === 1);
check('Frage bleibt mit Lösung', p.questions[0].loesung_index === 0 && p.questions[0].optionen.length === 2);
const wirft = (v) => { try { U.pruefeUnterweisung(v); return false; } catch { return true; } };
check('ohne Titel → Fehler', wirft({ ...gut, titel: '' }));
check('ohne Abschnitte → Fehler', wirft({ ...gut, content: [] }));
check('leerer Abschnitt → Fehler', wirft({ ...gut, content: [{ titel: ' ', text: '' }] }));
check('Lösung außerhalb → Fehler', wirft({ ...gut, questions: [{ frage: 'x', optionen: ['a', 'b'], loesung_index: 2 }] }));
check('leere Antwort → Fehler (nicht still entfernen, sonst verrutscht die Lösung)', wirft({ ...gut, questions: [{ frage: 'x', optionen: ['a', ' ', 'c'], loesung_index: 2 }] }));
check('nur 1 Antwort → Fehler', wirft({ ...gut, questions: [{ frage: 'x', optionen: ['a'], loesung_index: 0 }] }));
check('keine Fragen-Liste → Fehler', wirft({ ...gut, questions: undefined }));
check('Themen: Komma, leer weg, höchstens 10', U.themenListe(' a, ,b,c,d,e,f,g,h,i,j,k ').length === 10 && U.themenListe('').length === 0);

// ── Gratis-Grenze (Fake-Server)
const leer = fakeClient({ briefing: [] });
check('0 Unterweisungen → frei ohne Pro', (await U.unterweisungFrei(leer, async () => false)) === true);
const eine = fakeClient({ briefing: [{ id: 'b1', org_id: 'o1' }] });
check('1 Unterweisung, kein Pro → nicht frei', (await U.unterweisungFrei(eine, async () => false)) === false);
check('1 Unterweisung, Pro → frei', (await U.unterweisungFrei(eine, async () => true)) === true);
let unklar = false;
try { await U.unterweisungFrei(eine, async () => null); } catch { unklar = true; }
check('Pro unklar → Fehler „gleich nochmal“, nie still frei', unklar);
const kaputt = { from: () => ({ select: async () => ({ count: null, error: { message: 'x' } }) }) };
let zahlUnklar = false;
try { await U.unterweisungFrei(kaputt, async () => true); } catch { zahlUnklar = true; }
check('Zahl nicht ermittelbar → Fehler, nie still frei', zahlUnklar);

// ── Speichern wie createBriefing der App
const db = { briefing: [] };
await U.speichereUnterweisung(fakeClient(db), { orgId: 'o1', entwurf: p, land: 'AT', branche: 'Bau', taetigkeit: null, thema: 'Leitern' });
const z = db.briefing[0];
check('genau eine Zeile mit Betrieb, Land, Thema', db.briefing.length === 1 && z.org_id === 'o1' && z.land === 'AT' && z.thema === 'Leitern');
check('Quelle KI, Version 1, Inhalt + Fragen', z.generiert_von === 'ki' && z.version === 1 && z.content.length === 1 && z.questions.length === 1);

// ── KI-Aufruf
const echtFetch = globalThis.fetch;
let gesendet = null;
globalThis.fetch = async (url, init) => { gesendet = { url, init }; return new Response(JSON.stringify(gut), { status: 200 }); };
await U.kiUnterweisung({ access_token: 'tok' }, { land: 'DE', branche: 'Bau', themen: ['Leitern'] });
check('KI: /generate-briefing mit Token und Themen', /\/generate-briefing$/.test(gesendet.url) && gesendet.init.headers.Authorization === 'Bearer tok' && JSON.parse(gesendet.init.body).themen[0] === 'Leitern');
globalThis.fetch = async () => new Response(JSON.stringify({ title: 'kaputt' }), { status: 200 });
let unvollstaendig = '';
try { await U.kiUnterweisung({ access_token: 'tok' }, { land: 'DE', branche: 'Bau' }); } catch (e) { unvollstaendig = e.message; }
check('KI: unvollständige Antwort → verständlicher Fehler', /unvollständige Antwort/.test(unvollstaendig));
globalThis.fetch = echtFetch;

// ── Einbindung
const area = quelle('src/schutzdex/SchutzdexArea.tsx');
check('Route unterweisungen/neu', /path="unterweisungen\/neu" element=\{<UnterweisungNeu \/>\}/.test(area));
const liste = quelle('src/schutzdex/pages/Briefings.tsx');
check('Liste: Knopf „Neue Unterweisung (KI)“', /unterweisungen\/neu`\}>＋ Neue Unterweisung \(KI\)/.test(liste));
const seite = quelle('src/schutzdex/pages/UnterweisungNeu.tsx');
check('Grenze vor KI-Aufruf, vor „Selbst schreiben“ UND vor dem Speichern', (seite.match(/await frei\(\)/g) ?? []).length === 3);
check('Server-Ablehnung „Gratis-Grenze“ → Pro-Hinweis', /istGratisGrenze\(e\)\) setKeinPro\(true\)/.test(seite));
check('Pro-Hinweis verlinkt die Abo-Seite im Browser', /\/abo`\}>SchutzDex Pro im Browser ansehen/.test(seite) && /im Browser unter „Abo“/.test(U.UNTERWEISUNG_GRENZE_TEXT));
check('KI-Entwurf wird vor dem Speichern zur Prüfung angezeigt (Hinweis)', /KI-Entwurf: Bitte vor dem Einsatz fachlich prüfen/.test(seite));

ende('schutzdex-unterweisung-neu');
