// DokuDex: Anzeige wie die App — Typfarben wie DOC_TYPES (Vertrag blau, Rechnung grün, Arztbrief rot, Behörde orange;
// vorher waren Rechnung/Arztbrief/Behörde vertauscht), kein toter Abschnitt „Empfehlung“ (die Dokument-Analyse der App
// liefert keine, nur der Vergleich), Leerzustand der Liste ohne Filter mit Weg statt „Keine Dokumente mit den gewählten Filtern“.
//   Aufruf:  node tests/dokudex-anzeige.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const APPDIR = process.env.DOKUDEX_APP ?? 'C:/Users/2easy/Desktop/DokuDex';

const badges = quelle('src/dokudex/badges.tsx');
const klasse = (typ) => (badges.match(new RegExp(`${typ}: '([^']+)'`)) || [])[1];
const FARBE = { external: 'blau', green: 'grün', red: 'rot', amber: 'orange' };
const web = Object.fromEntries(['contract', 'invoice', 'doctor', 'authority'].map((t) => [t, FARBE[klasse(t)?.split(' ')[1]]]));
check('Vertrag blau, Rechnung grün, Arztbrief rot, Behörde orange', web.contract === 'blau' && web.invoice === 'grün' && web.doctor === 'rot' && web.authority === 'orange', JSON.stringify(web));
const APP = `${APPDIR}/src/utils/helpers.js`;
if (existsSync(APP)) {
  const h = readFileSync(APP, 'utf8');
  const HEX = { '#4F9EF8': 'blau', '#34C759': 'grün', '#FF453A': 'rot', '#FF9F0A': 'orange' };
  const app = Object.fromEntries(['contract', 'invoice', 'doctor', 'authority'].map((t) => [t, HEX[(h.match(new RegExp(`${t}: \{[^}]*color: '(#[0-9A-Fa-f]{6})'`)) || [])[1]]]));
  check('gleich wie die App (utils/helpers.js)', JSON.stringify(app) === JSON.stringify(web), `${JSON.stringify(app)} ≠ ${JSON.stringify(web)}`);
  const form = readFileSync(`${APPDIR}/src/services/analysisShape.js`, 'utf8');
  const analyse = form.slice(form.indexOf('export function normalizeAnalysis'), form.indexOf('export function normalizeComparison'));
  check('App-Analyse kennt keine „recommendation“ (nur der Vergleich)', !analyse.includes('recommendation'));
}
const detail = quelle('src/dokudex/pages/DocumentDetail.tsx');
check('Abschnitt „Empfehlung“ entfernt', !detail.includes('Empfehlung') && !detail.includes('a?.recommendation'));
const liste = quelle('src/dokudex/pages/Documents.tsx');
check('ohne Filter: Leerzustand mit Weg (Scannen in der App)', /!type && !projectId && !search\.trim\(\)\s*\?\s*'Noch keine Dokumente\. Scanne Briefe/.test(liste));
check('mit Filter: „Keine Dokumente mit den gewählten Filtern.“ bleibt', liste.includes("'Keine Dokumente mit den gewählten Filtern.'"));
// --- Wie die App (24.12.2026) -----------------------------------------------------------------------------------------
// Die KI liefert nicht immer Listen aus Texten. Die App bringt das beim Lesen in Form, das Dashboard stürzte daran ab.
const ANALYSEN = [
  { summary: 'Kurz', keyPoints: 'nur ein Text', deadlines: [{ text: 'Zahlung', date: '2027-01-15' }, 'bis 20.01.2027', null, 7], actionItems: { a: 1 }, deadlineDates: [null, 'kaputt'] },
  { documentType: { name: 'Rechnung' }, keyPoints: [{ point: 'A' }, ['x'], '', '  B  '], deadlines: 'bis 05.02.2027' },
  'nur Text', null, [], { deadlines: null, actionItems: ['x'.repeat(2000)] },
];
const { normalizeAnalysis, toDeadlines } = await lade('src/dokudex/analyse.ts');
const formen = ANALYSEN.map((a) => normalizeAnalysis(a));
check('Analyse: Listen sind immer Listen aus Texten', formen.every((a) => [a.keyPoints, a.deadlines, a.actionItems].every((l) => Array.isArray(l) && l.every((x) => typeof x === 'string')) && a.deadlines.length === a.deadlineDates.length));
check('Frist als Objekt: Text und Datum bleiben erhalten', formen[0].deadlines[0].includes('Zahlung') && formen[0].deadlineDates[0] === '2027-01-15', formen[0]);
const formApp = `${APPDIR}/src/services/analysisShape.js`;
if (existsSync(formApp)) {
  const A = await import(pathToFileURL(formApp).href);
  check('gleiches Ergebnis wie die App (analysisShape.js)', JSON.stringify(ANALYSEN.map((a) => A.normalizeAnalysis(a))) === JSON.stringify(formen));
}
check('Liste: fehlende Fristen werden eine leere Liste', JSON.stringify(toDeadlines(null, null)) === '{"deadlines":[],"deadlineDates":[]}');

const api = await lade('src/dokudex/api.ts');
const zeile = { client_id: 'd1', updated_at: '2026-12-01T10:00:00.000Z', deleted_at: null, data: { id: 'd1', title: 'Brief', type: 'fax', createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', analysis: ANALYSEN[0] } };
const client = fakeClient({ documents: [structuredClone(zeile)] });
const gelesen = await api.fetchDocument(client, 'd1');
check('fetchDocument liefert die feste Form', gelesen?.analysis?.keyPoints?.length === 1 && gelesen.analysis.deadlines.every((x) => typeof x === 'string'), gelesen);

const { typVon, TYPE_LABELS } = await lade('src/dokudex/types.ts');
check('unbekannter Typ = „Sonstiges“ wie in der App', typVon('fax') === 'other' && typVon(null) === 'other' && typVon('toString') === 'other' && typVon('invoice') === 'invoice' && TYPE_LABELS.other.endsWith('Sonstiges'));
check('Filter und Formular rechnen mit demselben Typ', liste.includes('typVon(d.type) === type') && quelle('src/dokudex/dialogs.tsx').includes('typVon(editing.type)'));
check('Suche findet auch Notizen (wie die App)', /\(d\.notes \?\? ''\)\.toLowerCase\(\)\.includes\(q\)/.test(liste));

for (const [schluessel, text] of [['whatIsIt', 'Was ist das?'], ['keyPoints', 'Das Wichtigste'], ['deadlines', 'Fristen & Termine'], ['noDeadlinesFoundMsg', 'In diesem Dokument wurden keine Fristen gefunden.'], ['actions', 'Was musst du tun?'], ['notes', 'Meine Notizen']]) {
  check(`Detail: „${text}“`, detail.includes(text));
  const appText = `${APPDIR}/src/i18n/de/detail.ts`;
  if (existsSync(appText)) check(`  … steht so in der App (detail.${schluessel})`, readFileSync(appText, 'utf8').includes(`'detail.${schluessel}': '${text}'`));
}
check('Detail: Hinweis zur KI und erkanntes Datum je Frist', detail.includes('KI-Auswertung – bitte am Dokument prüfen') && detail.includes('Erkanntes Datum: ') && detail.includes('Kein Datum erkannt') && detail.includes('Jahr angenommen'));
check('keine geraden Schlusszeichen nach „', ['pages/Documents.tsx', 'pages/DocumentDetail.tsx', 'pages/Projects.tsx', 'pages/Overview.tsx', 'dialogs.tsx'].every((f) => !/„[^“"\n]*"/.test(quelle(`src/dokudex/${f}`))));
ende();
