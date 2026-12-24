// AngebotDex-Portal: „Diese Woche“ und Start sagen nur dann, dass nichts fällig ist, wenn jede Anlage eine Frist hat.
// Ohne Wartung und ohne Datum der Inbetriebnahme gibt es kein Fälligkeitsdatum; bis 24.12.2026 stand trotzdem
// „Diese Woche ist nichts fällig ✓“ da.
//   Aufruf:  node tests/angebotdex-woche.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const L = await lade('src/installateurdex/auswertung/logic.ts');
const P = await lade('src/installateurdex/portfolio.ts');

const montag = P.startOfWeek();
const org = { land: 'DE', settings: {}, prices: {} };
const site = { id: 's', name: 'Haus', active: true };
const tage = (n) => new Date(Date.now() + n * 86400000).toISOString();
const anlage = (id, mehr = {}) => ({ id, name: id, site_id: 's', kind: 'gas_boiler', interval_months: 12, install_date: null, retired: false, is_demo: false, contract: false, ...mehr });
// Wärmepumpe mit R410A über der Schwelle → Pflicht-Dichtheitskontrolle
const kaelte = (id, mehr = {}) => anlage(id, { kind: 'heat_pump', refrigerant: 'R410A', refrigerant_kg: 10, ...mehr });
const woche = (assets, wartung = [], dicht = [], sites = [site]) => L.weeklyBriefing(org, assets, sites, new Map(wartung), new Map(dicht), [], montag);
const bild = (w) => [L.wochenTitel(w), P.ohneFristSatz(w.ohneWartung, w.ohneDichtheit)];
const steht = (name, w, titel, satz) => check(name, JSON.stringify(bild(w)) === JSON.stringify([titel, satz]), bild(w));

const KEINE = 'Diese Woche ist keine Wartung und keine Dichtheitskontrolle fällig ✓';
steht('alle Anlagen mit Frist, nichts fällig → Haken, und er nennt, was geprüft ist', woche([anlage('a'), anlage('b', { install_date: tage(-30).slice(0, 10) })], [['a', tage(-60)]]), KEINE, null);
steht('nie gewartet, ohne Datum → kein Haken', woche([anlage('a'), anlage('b'), anlage('c')], [['a', tage(-60)]]), 'Diese Woche läuft keine Frist ab', '2 Anlagen sind ohne Wartung und ohne Datum der Inbetriebnahme, dafür gibt es keine Frist.');
steht('eine Anlage: Einzahl', woche([anlage('a')]), 'Diese Woche läuft keine Frist ab', '1 Anlage ist ohne Wartung und ohne Datum der Inbetriebnahme, dafür gibt es keine Frist.');
const wp = woche([kaelte('k')], [['k', tage(-60)]]);
steht('Wartung gemacht, Dichtheitskontrolle nie dokumentiert → kein Haken', wp, 'Diese Woche läuft keine Frist ab', 'Bei 1 Anlage ist noch keine Dichtheitskontrolle (F-Gas) dokumentiert.');
steht('beide gemacht → Haken', woche([kaelte('k')], [['k', tage(-60)]], [['k', { at: tage(-20), open: false }]]), KEINE, null);
const gemischt = woche([anlage('a'), anlage('b')], [['a', tage(-400)]]);
check('etwas fällig: Titel wie im Briefing der App, der Satz kommt dazu', /^Diese Woche: 1 Wartung fällig \(1 überfällig\)\.$/.test(L.wochenTitel(gemischt)) && gemischt.ohneWartung === 1, bild(gemischt));
steht('außer Betrieb, Beispiel und archiviertes Objekt zählen nicht', woche([anlage('a'), anlage('b', { retired: true }), anlage('c', { is_demo: true }), anlage('d', { site_id: 'alt' })], [['a', tage(-60)]], [], [site, { id: 'alt', name: 'Alt', active: false }]), KEINE, null);
steht('keine eigenen Anlagen → keine Entwarnung', woche([]), 'Noch keine eigenen Anlagen angelegt', null);

const seite = quelle('src/installateurdex/auswertung/Woche.tsx');
check('„Diese Woche“ zeigt Titel und Satz, mit Weg zu den Anlagen ohne Datum', seite.includes('{wochenTitel(w)}') && seite.includes('{ohneFrist}') && seite.includes('/wartung?f=never') && !seite.includes('nichts fällig'));
const start = quelle('src/installateurdex/pages/Start.tsx');
check('Start: der Satz steht vor „In den nächsten 30 Tagen ist keine Wartung fällig.“', start.includes('{ohneFrist}') && start.indexOf('{ohneFrist}') < start.indexOf('ist keine Wartung fällig.'));
ende();
