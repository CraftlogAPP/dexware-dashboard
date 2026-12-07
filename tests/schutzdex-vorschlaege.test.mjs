// SchutzDex: „Welche Unterweisungen brauche ich?“ im Browser (07.12.2026) — wie SuggestBriefingsScreen der App:
// Prüfung wie validateSuggestions, KI-Aufruf /suggest-briefings, Merken je Betrieb, Einbindung (Route, Knopf, Thema übernehmen).
//   Aufruf:  node tests/schutzdex-vorschlaege.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

// localStorage für Node nachbilden
const speicher = new Map();
globalThis.localStorage = {
  getItem: (k) => (speicher.has(k) ? speicher.get(k) : null),
  setItem: (k, v) => speicher.set(k, String(v)),
  removeItem: (k) => speicher.delete(k),
};

const V = await lade('src/schutzdex/vorschlaege.ts');

// ── Prüfung der KI-Antwort (wie validateSuggestions der App)
const p = V.pruefeVorschlaege({ themen: [{ thema: ' Leitern ', beschreibung: 'Sicher benutzen' }, { thema: 'PSA' }, 'kaputt'] });
check('unvollständige Einträge fallen weg, Text getrimmt', p.length === 1 && p[0].thema === 'Leitern');
const wirft = (v) => { try { V.pruefeVorschlaege(v); return false; } catch { return true; } };
check('keine Themen-Liste → Fehler', wirft({ x: 1 }));
check('nur unvollständige → Fehler', wirft({ themen: [{ thema: 'x' }] }));
check('kein Objekt → Fehler', wirft(null));

// ── KI-Aufruf
const echtFetch = globalThis.fetch;
let gesendet = null;
globalThis.fetch = async (url, init) => {
  gesendet = { url, init };
  return new Response(JSON.stringify({ themen: [{ thema: 'Brandschutz', beschreibung: 'Jährlich' }] }), { status: 200 });
};
const r = await V.kiVorschlaege({ access_token: 'tok' }, { land: 'AT', branche: 'Reinigung' });
check('KI: /suggest-briefings mit Token, Land, Branche', /\/suggest-briefings$/.test(gesendet.url) && gesendet.init.headers.Authorization === 'Bearer tok' && JSON.parse(gesendet.init.body).land === 'AT' && JSON.parse(gesendet.init.body).branche === 'Reinigung');
check('KI: Antwort geprüft zurück', r.length === 1 && r[0].thema === 'Brandschutz');
globalThis.fetch = async () => new Response(JSON.stringify({ error: 'quota_exceeded' }), { status: 429 });
let kontingent = '';
try { await V.kiVorschlaege({ access_token: 'tok' }, { land: 'DE', branche: 'Bau' }); } catch (e) { kontingent = e.message; }
check('KI: Tageskontingent → verständlicher Hinweis', /Tageskontingent/.test(kontingent));
globalThis.fetch = echtFetch;

// ── Merken je Betrieb (stabile Vorschläge, Markierung über das Thema)
check('nichts gemerkt → null', V.gemerkteVorschlaege('o1') === null);
V.merkeVorschlaege('o1', r);
check('gemerkt → gleiche Vorschläge', V.gemerkteVorschlaege('o1')?.[0]?.thema === 'Brandschutz');
check('anderer Betrieb getrennt', V.gemerkteVorschlaege('o2') === null);
speicher.set('schutzdex_vorschlaege_v1:o3', '{kaputt');
check('kaputter Speicher → neu holen statt Absturz', V.gemerkteVorschlaege('o3') === null);
check('Abgleich ohne Groß/Klein + Rand', V.normThema(' Brandschutz ') === V.normThema('brandschutz'));

// ── Einbindung
const area = quelle('src/schutzdex/SchutzdexArea.tsx');
check('Route unterweisungen/vorschlaege', /path="unterweisungen\/vorschlaege" element=\{<UnterweisungVorschlaege \/>\}/.test(area));
check('Liste: Knopf „Welche Unterweisungen brauche ich?“', /unterweisungen\/vorschlaege`\}>Welche Unterweisungen brauche ich\?/.test(quelle('src/schutzdex/pages/Briefings.tsx')));
const seite = quelle('src/schutzdex/pages/UnterweisungVorschlaege.tsx');
check('„Erstellen“ übergibt das Thema', /neu\?thema=\$\{encodeURIComponent\(it\.thema\)\}/.test(seite));
check('Hinweis „verbindliche Auswahl aus der Gefährdungsbeurteilung“', /verbindliche Auswahl ergibt sich aus deiner Gefährdungsbeurteilung/.test(seite));
check('Neue Unterweisung übernimmt ?thema=', /suche\.get\('thema'\)/.test(quelle('src/schutzdex/pages/UnterweisungNeu.tsx')));

ende('schutzdex-vorschlaege');
