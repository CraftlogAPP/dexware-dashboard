// Büro-Prüfung in den 8 Orts-Prüf-Apps (Qualitätsrunde 01.12.2026): kein Zeitpunkt in der Zukunft; „Mangel“-Punkte
// führen nach Rückfrage direkt zu „Mangel melden“ mit vorgewählter Einheit bzw. Ort (in der App öffnet ein Mangel-Punkt
// den Mangel-Dialog — im Büro meldete die Prüfung den Mangel bisher gar nicht).
//   Aufruf:  node tests/pruefen-buero-pruefung.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const B = await lade('src/pruefen/bueroPruefung.ts');
const { LEITERDEX_VOR_ORT: L } = await lade('src/leiterdex/vorOrt.ts');
const { REGALDEX_VOR_ORT: R } = await lade('src/regaldex/vorOrt.ts');

const jetzt = Date.parse('2026-12-01T10:00:00.000Z');
let f = null;
try { B.pruefeZeitpunkt('2026-12-02T08:00:00.000Z', jetzt); } catch (e) { f = e; }
check('Zeitpunkt morgen → abgelehnt', /nicht in der Zukunft/.test(f?.message ?? ''));
f = null;
try { B.pruefeZeitpunkt('2026-12-01T10:03:00.000Z', jetzt); B.pruefeZeitpunkt('2026-11-20T07:00:00.000Z', jetzt); } catch (e) { f = e; }
check('jetzt (+3 Min Uhrenspielraum) und Vergangenheit → erlaubt', f === null, f?.message);

let text = null;
check('keine Mangel-Punkte → keine Frage', B.mangelNachfrage(L, { a: 'ok', b: 'na' }, (t) => ((text = t), true)) === null && text === null);
check('Mangel-Punkt → Frage, OK = gleich melden', B.mangelNachfrage(L, { a: 'ok', b: 'defect' }, (t) => ((text = t), true)) === true && /1 Prüfpunkt als „Mangel“/.test(text), text);
check('RegalDex sagt „Schaden“', B.mangelNachfrage(R, { a: 'defect', b: 'defect' }, (t) => ((text = t), false)) === false && /2 Prüfpunkte als „Schaden“/.test(text) && /„Schäden“/.test(text), text);
check('Adresse LeiterDex: Mängel mit Leiter', B.meldenPfad(L, 'leiterdex', { einheit: 'l1', ort: 's1' }) === '/app/leiterdex/maengel?melden=1&einheit=l1&ort=s1');
check('Adresse RegalDex: Schäden mit Lager', B.meldenPfad(R, 'regaldex', { ort: 'w1' }) === '/app/regaldex/schaeden?melden=1&ort=w1');
check('Vorwahl lesen', JSON.stringify(B.meldenVorwahl(new URLSearchParams('melden=1&einheit=l1'))) === '{"einheit":"l1","ort":""}' && B.meldenVorwahl(new URLSearchParams('')) === null);

const seiten = { leiterdex: ['Defects', 'ladder_id'], feuerdex: ['Defects', 'extinguisher_id'], toredex: ['Defects', 'gate_id'], gurtdex: ['Defects', 'item_id'], hebedex: ['Defects', 'item_id'], geruestdex: ['Defects', 'site_id'], regaldex: ['Damages', 'warehouse_id'], spieldex: ['Defects', 'playground_id'] };
for (const [a, [p, key]] of Object.entries(seiten)) {
  const insp = quelle(`src/${a}/pages/Inspections.tsx`);
  const def = quelle(`src/${a}/pages/${p}.tsx`);
  check(`${a}: Prüfung prüft Zeitpunkt + fragt bei Mangel-Punkten + öffnet „melden“`, insp.includes('pruefeZeitpunkt(started);') && /const gleichMelden = mangelNachfrage\(/.test(insp) && /if \(gleichMelden\) navigate\(meldenPfad\(/.test(insp));
  check(`${a}: Mängel-Seite öffnet „melden“ mit Vorwahl (${key})`, def.includes('meldenVorwahl(params)') && new RegExp(`${key}: vorwahl\\?\\.(einheit|ort) \\?\\? ''`).test(def) && def.includes('onClose={schliesseMelden}'));
}
ende();
