// DokuDex: Anzeige wie die App — Typfarben wie DOC_TYPES (Vertrag blau, Rechnung grün, Arztbrief rot, Behörde orange;
// vorher waren Rechnung/Arztbrief/Behörde vertauscht), kein toter Abschnitt „Empfehlung“ (die Dokument-Analyse der App
// liefert keine, nur der Vergleich), Leerzustand der Liste ohne Filter mit Weg statt „Keine Dokumente mit den gewählten Filtern“.
//   Aufruf:  node tests/dokudex-anzeige.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, quelle } from './q-helfer.mjs';

const badges = quelle('src/dokudex/badges.tsx');
const klasse = (typ) => (badges.match(new RegExp(`${typ}: '([^']+)'`)) || [])[1];
const FARBE = { external: 'blau', green: 'grün', red: 'rot', amber: 'orange' };
const web = Object.fromEntries(['contract', 'invoice', 'doctor', 'authority'].map((t) => [t, FARBE[klasse(t)?.split(' ')[1]]]));
check('Vertrag blau, Rechnung grün, Arztbrief rot, Behörde orange', web.contract === 'blau' && web.invoice === 'grün' && web.doctor === 'rot' && web.authority === 'orange', JSON.stringify(web));
const APP = 'C:/Users/2easy/Desktop/DokuDex/src/utils/helpers.js';
if (existsSync(APP)) {
  const h = readFileSync(APP, 'utf8');
  const HEX = { '#4F9EF8': 'blau', '#34C759': 'grün', '#FF453A': 'rot', '#FF9F0A': 'orange' };
  const app = Object.fromEntries(['contract', 'invoice', 'doctor', 'authority'].map((t) => [t, HEX[(h.match(new RegExp(`${t}: \{[^}]*color: '(#[0-9A-Fa-f]{6})'`)) || [])[1]]]));
  check('gleich wie die App (utils/helpers.js)', JSON.stringify(app) === JSON.stringify(web), `${JSON.stringify(app)} ≠ ${JSON.stringify(web)}`);
  const form = readFileSync('C:/Users/2easy/Desktop/DokuDex/src/services/analysisShape.js', 'utf8');
  const analyse = form.slice(form.indexOf('export function normalizeAnalysis'), form.indexOf('export function normalizeComparison'));
  check('App-Analyse kennt keine „recommendation“ (nur der Vergleich)', !analyse.includes('recommendation'));
}
const detail = quelle('src/dokudex/pages/DocumentDetail.tsx');
check('Abschnitt „Empfehlung“ entfernt', !detail.includes('Empfehlung') && !detail.includes('a?.recommendation'));
const liste = quelle('src/dokudex/pages/Documents.tsx');
check('ohne Filter: Leerzustand mit Weg (Scannen in der App)', /!type && !projectId && !search\.trim\(\)\s*\?\s*'Noch keine Dokumente\. Scanne Briefe/.test(liste));
check('mit Filter: „Keine Dokumente mit den gewählten Filtern.“ bleibt', liste.includes("'Keine Dokumente mit den gewählten Filtern.'"));
ende();
