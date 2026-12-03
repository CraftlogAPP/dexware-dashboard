// „Erste Schritte“: einmal ausgeblendet bleibt die Karte weg – auch wenn der Betrieb beim ersten Rendern noch lädt.
// Fund 02.12.2026: der Ausblende-Merker wurde nur beim ersten Rendern gelesen (orgId noch leer → „nicht ausgeblendet“),
// die Karte kam danach trotz „Ausblenden“ oft wieder.
//   Aufruf:  node tests/erste-schritte-ausblenden.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const L = await lade('src/lib/ersteSchritte.ts');
const speicher = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

const s = speicher();
L.writeHidden(s, 'winterdex', 'org-1');
check('ausgeblendet je App + Betrieb gemerkt', L.readHidden(s, 'winterdex', 'org-1') === true);
check('anderer Betrieb nicht betroffen', L.readHidden(s, 'winterdex', 'org-2') === false);
check('leere Betriebs-ID (Betrieb lädt noch) liest nicht den Merker', L.readHidden(s, 'winterdex', '') === false);
check('gesperrter Speicher: kein Absturz, Karte erscheint', L.readHidden({ getItem: () => { throw new Error('x'); }, setItem() {} }, 'a', 'b') === false);

const src = await quelle('src/components/ErsteSchritte.tsx');
check('Merker wird nicht nur einmal beim ersten Rendern gelesen', !/useState\(\s*\(\)\s*=>\s*readHidden\(/.test(src));
check('Merker wird mit geladener Betriebs-ID gelesen', /orgId !== '' && readHidden\(localStore\(\), app\.id, orgId\)/.test(src));

ende('erste-schritte-ausblenden');
