// CraftDex im Dashboard: Beträge in der Währung des Projekts (wie App src/lib/waehrung.ts, International 24.12.2026) —
// Speicher-Nachbau, kein Server.   Aufruf:  node tests/craftdex-waehrung.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';
import { pathToFileURL } from 'node:url';
import { appOrdner } from './app-stand.mjs';

const W = await lade('src/craftdex/waehrung.ts');
const API = await lade('src/craftdex/api.ts');

console.log('Teil 1 — Regeln wie in der App');
check('alte Projekte ohne Angabe sind Euro, egal welche Vorgabe', W.projektWaehrung({ budget: 100 }, 'CHF') === 'EUR');
check('Projekt mit Franken bleibt Franken', W.projektWaehrung({ costs: [{}], currency: 'CHF' }) === 'CHF');
check('ohne Beträge gilt die Vorgabe', W.projektWaehrung({ costs: [] }, 'CHF') === 'CHF');
check('unlesbares Kürzel bricht nichts', W.formatBetrag(5, W.projektWaehrung({ budget: 5, currency: 'Franken' })).includes('€'));
const z = (id, o) => ({ id, created_ms: 1, currency: null, budget: null, erster_preis: null, ...o });
check('neuestes Projekt mit Beträgen zählt', W.waehrungVorgabe([z('a', { budget: 1, created_ms: 5, currency: 'PLN' }), z('b', { erster_preis: 0, created_ms: 9, currency: 'CHF' }), z('c', { created_ms: 99, currency: 'HUF' })], 'DE') === 'CHF');
check('bestehender Betrieb in der Schweiz bleibt bei Euro', W.waehrungVorgabe([z('a', { budget: 1 })], 'CH') === 'EUR');
check('Beispiel-Projekte zählen nicht', W.waehrungVorgabe([z('seed-1', { budget: 1 })], 'CH') === 'CHF');
check('ohne Beträge: Land des Browsers, sonst Euro', W.waehrungVorgabe([], W.browserLand('de-CH')) === 'CHF' && W.waehrungVorgabe([], W.browserLand('de')) === 'EUR' && W.waehrungVorgabe([], null) === 'EUR');
check('Anzeige', W.formatBetrag(1500, 'EUR').replace(/\s/g, ' ') === '1.500,00 €' && W.formatBetrag(1500, 'CHF').replace(/\s/g, ' ') === 'CHF 1’500.00' && W.formatBetrag(1500, 'PLN').replace(/\s/g, ' ') === '1.500,00 zł' && W.waehrungZeichen('SEK') === 'kr');

console.log('Teil 2 — Speichern');
const leer = { title: 'T', category: 'handwerk', estimatedHours: 1, loggedHours: 0, steps: [], materials: [], costs: [], createdAt: 5, updatedAt: 5 };
// Der Nachbau liefert ganze Zeilen; die Kurzspalten der Vorgabe-Abfrage stehen darum mit in der Zeile
const zeile = (id, data, kurz = {}) => ({ id, user_id: 'u1', deleted: false, data: { id, ...leer, ...data }, created_ms: 5, currency: null, budget: null, erster_preis: null, ...kurz });
const chf = zeile('alt', { budget: 10, currency: 'CHF' }, { budget: 10, currency: 'CHF' });
const kopf = { title: 'T', category: 'handwerk', status: undefined, description: undefined, estimatedHours: 1, customerName: undefined, deadlineMs: null };
const daten = (sb, id) => sb.tabellen.projects.find((p) => p.id === id).data;

let sb = fakeClient({ projects: [structuredClone(chf), zeile('neu', {})] });
await API.addCost(sb, 'neu', 'Holz', 50);
check('erster Kostenpunkt übernimmt die Währung des Betriebs', daten(sb, 'neu').currency === 'CHF' && daten(sb, 'neu').costs.length === 1);
await API.updateProjectHead(sb, 'alt', { ...kopf, budget: 20 });
check('Bearbeiten im Browser behält die Währung', daten(sb, 'alt').currency === 'CHF' && daten(sb, 'alt').budget === 20);

sb = fakeClient({ projects: [structuredClone(chf), zeile('euro', { costs: [{ id: 'c', name: 'x', price: 5 }] })] });
await API.addCost(sb, 'euro', 'Holz', 50);
check('altes Euro-Projekt wird nie umgestellt', daten(sb, 'euro').currency === undefined && daten(sb, 'euro').costs.length === 2);
await API.updateProjectHead(sb, 'euro', { ...kopf, budget: null });
check('ohne neuen Betrag keine Angabe', daten(sb, 'euro').currency === undefined);

sb = fakeClient({ projects: [structuredClone(chf)] });
await API.insertProject(sb, 'u1', { ...kopf, budget: 300 });
await API.insertProject(sb, 'u1', { ...kopf, budget: null });
const neu = sb.tabellen.projects.slice(1).map((p) => p.data);
check('neues Projekt mit Budget: Währung des Betriebs', neu[0].currency === 'CHF' && neu[0].budget === 300);
check('neues Projekt ohne Budget: keine Angabe', neu[1].currency === undefined);

console.log('Teil 3 — kein festes „€“ mehr');
for (const f of ['src/craftdex/dialogs.tsx', 'src/craftdex/pages/Projects.tsx', 'src/craftdex/pages/ProjectDetail.tsx']) check(f, !/€|'EUR' \}/.test(quelle(f)));
try {
  const { readFileSync } = await import('node:fs');
  const APP = `${appOrdner('CraftDex')}/src/lib/waehrung.ts`;
  const app = readFileSync(APP, 'utf8');
  const land = (t) => /JE_LAND[^=]*= \{([\s\S]*?)\};/.exec(t)?.[1].replace(/\s+/g, ' ').trim();
  const A = await import(pathToFileURL(APP).href);
  const anders = [];
  for (const s of ['de', 'en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'])
    for (const w of A.WAEHRUNGEN) for (const n of [0, 5, 12.5, 1500, 1234567.89, -40]) if (A.formatBetrag(n, w, s) !== W.formatBetrag(n, w, s)) anders.push([s, w, n]);
  check('Beträge in 14 Sprachen und allen Währungen Zeichen für Zeichen wie die App', anders.length === 0 && A.WAEHRUNGEN.every((w) => A.waehrungZeichen(w) === W.waehrungZeichen(w)), anders.slice(0, 4));
  check('Länder wie in der App', !!land(app) && land(app) === land(quelle('src/craftdex/waehrung.ts')));
} catch {
  console.log('  (App-Zweig nicht gefunden — Vergleich übersprungen)');
}

ende();
