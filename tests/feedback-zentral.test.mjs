// „Fehler melden“ für KfzDex, SchutzDex, CraftDex, DokuDex und TourDex über die gemeinsame Funktion app-feedback (C1 #1)
// — VORBEREITET, Schalter aus (Entscheid 01.12.2026: erst nach einem Test mit Beispielkonto freischalten). Geprüft wird
// ohne echten Server: Aufruf wie in den Apps, Fehlertexte, „nicht da“ → E-Mail-Weg, und dass der Menüpunkt aus ist und
// die Seite im Produktions-Build fehlt.
//   Aufruf:  node tests/feedback-zentral.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { check, ende, lade, quelle } from './q-helfer.mjs';

const F = await lade('src/lib/feedbackZentral.ts');
const { SUITE_URL, SUITE_ANON } = await lade('src/lib/abo.ts');

const sb = (token) => ({ auth: { getSession: async () => ({ data: { session: token ? { access_token: token } : null } }) } });
const antwort = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const aufrufe = [];
const fetchOk = async (url, init) => (aufrufe.push({ url, init }), antwort(200, JSON.parse(init.body).action === 'mine' ? { rows: [{ id: 7, kind: 'fehler', body: 'Knopf geht nicht', created_at: '2026-12-01T10:00:00Z', thanked_at: null, reply: 'Danke, behoben', resolved_at: null, resolved_note: null }] } : { id: 'x' }));

await F.zentralSenden(sb('tok-1'), 'kfzdex', 'fehler', '  Der Knopf reagiert nicht.  ', fetchOk);
const a = aufrufe[0];
const body = JSON.parse(a.init.body);
check('Adresse: Suite-Server /app-feedback', a.url === `${SUITE_URL}/app-feedback`);
check('Kopf wie die Apps: apikey + Bearer Suite-anon', a.init.headers.apikey === SUITE_ANON && a.init.headers.Authorization === `Bearer ${SUITE_ANON}`);
check('Inhalt: send, app, Token der App-Anmeldung, kind, getrimmter Text, meta', body.action === 'send' && body.app === 'kfzdex' && body.token === 'tok-1' && body.kind === 'fehler' && body.text === 'Der Knopf reagiert nicht.' && body.meta.platform === 'web');
const meine = await F.zentralMeine(sb('tok-1'), 'tourdex', fetchOk);
check('Meine Meldungen: Antwort übernommen, ohne Pro-Tage', Array.isArray(meine) && meine[0].reply === 'Danke, behoben' && meine[0].id === '7' && meine[0].reward_days === null);

check('ohne Anmeldung → „fehlt“ (E-Mail-Weg)', (await F.zentralMeine(sb(null), 'kfzdex', fetchOk)) === 'fehlt');
check('Funktion fehlt (404) → „fehlt“', (await F.zentralMeine(sb('t'), 'kfzdex', async () => antwort(404, null))) === 'fehlt');
check('App unbekannt (400) → „fehlt“', (await F.zentralMeine(sb('t'), 'kfzdex', async () => antwort(400, { error: 'app unknown' }))) === 'fehlt');
let f = null;
try { await F.zentralSenden(sb('t'), 'kfzdex', 'idee', 'zehn Zeichen und mehr', async () => antwort(429, { error: 'feedback limit' })); } catch (e) { f = e; }
check('Tageslimit kommt als „feedback limit“ an (Formular zeigt den App-Text)', !!f && f.message === 'feedback limit' && !F.zentralNichtDa(f));

check('Schalter aus: Menüpunkt in keiner App', F.ZENTRAL_FEEDBACK_FREI === false && [...F.ZENTRAL_FEEDBACK_APPS].every((id) => !F.zentralImMenue(id)));
check('freigeschaltet nur für die fünf Apps', F.zentralImMenue('kfzdex', true) && !F.zentralImMenue('leiterdex', true));
for (const [a2, f2] of [['kfzdex', 'kfzdex/KfzdexArea.tsx'], ['schutzdex', 'schutzdex/SchutzdexArea.tsx'], ['craftdex', 'craftdex/CraftdexArea.tsx'], ['dokudex', 'dokudex/DokudexArea.tsx'], ['tourdex', 'tourdex/TourdexArea.tsx']]) {
  const q = quelle(`src/${f2}`);
  check(`${a2}: Seite nur mit Schalter oder im Dev-Server, Menü nur mit Schalter`, q.includes('{(ZENTRAL_FEEDBACK_FREI || import.meta.env.DEV) && <Route path="rueckmeldung" element={<FeedbackForm zentral />} />}') && q.includes('{zentralImMenue(app.id) && ('));
}
const form = quelle('src/components/FeedbackForm.tsx');
check('Formular: zentraler Weg ohne Pro-Tage-Versprechen', form.includes("'Wir lesen jede Meldung selbst und antworten hier unter „Deine Meldungen“.'") && form.includes('await zentralSenden(client, app.id, kind, trimmed);'));

ende();
