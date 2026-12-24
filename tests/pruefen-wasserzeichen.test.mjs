// Paywall-Lücke Prüfbericht (Qualitätsrunde 01.12.2026): Das Dashboard druckte Gratis-Betrieben den Prüfbericht ohne das
// Wasserzeichen „Erstellt mit <App> Free“, das die Apps setzen. Jetzt in allen 8 Orts-Prüf-Apps wie im App-PDF.
// PrüfDex hat im App-PDF kein Wasserzeichen → auch im Dashboard keines (Gleichstand).
//   Aufruf:  node tests/pruefen-wasserzeichen.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const W = await lade('src/pruefen/wasserzeichen.ts');
check('Pro → kein Wasserzeichen', W.wasserzeichenHtml('leiterdex', 'LeiterDex', true) === '');
check('Gratis → „Erstellt mit LeiterDex Free“', W.wasserzeichenHtml('leiterdex', 'LeiterDex', false).includes('Erstellt mit LeiterDex Free'));

const APPS = { leiterdex: 'LeiterDex', feuerdex: 'FeuerDex', toredex: 'ToreDex', gurtdex: 'GurtDex', hebedex: 'HebeDex', geruestdex: 'GeruestDex', regaldex: 'RegalDex', spieldex: 'SpielDex' };
for (const [id, repo] of Object.entries(APPS)) {
  const rep = quelle(`src/${id}/report.ts`);
  const page = quelle(`src/${id}/pages/Report.tsx`);
  check(`${id}: Bericht kennt „pro“ (Standard ohne Wasserzeichen) und setzt es nach <body>`, /\n  pro = true,\n(?:  [^\n]+\n)*\): string \{/.test(rep) && new RegExp(`<body>\\n  \\$\\{wasserzeichenHtml\\('${id}', '[^']+', pro\\)\\}`).test(rep));
  check(`${id}: Seite fragt den Pro-Stand des Betriebs und gibt ihn weiter`, /fetchOrgPro\(client, app\.id\)/.test(page) && /\n {10}pro,\n(?: {10}\w+,\n)* {8}\);/.test(page));
  // Farbe wie im App-PDF
  const appPdf = `C:/Users/2easy/Desktop/${repo}/mobile/src/pdf/report.ts`;
  if (existsSync(appPdf)) {
    const farbe = /\.watermark \{[\s\S]*?color: (rgba\([^)]*\))/.exec(readFileSync(appPdf, 'utf8'))?.[1];
    check(`${id}: Farbe wie im App-PDF (${farbe})`, !!farbe && W.WASSERZEICHEN_FARBE[id] === farbe);
  }
}
check('PrüfDex bleibt ohne Wasserzeichen (App-PDF hat keines)', !quelle('src/pruefdex/report.ts').includes('wasserzeichen'));

// Ein echter Bericht (LeiterDex) mit leeren Listen
const L = await lade('src/leiterdex/report.ts');
const org = { id: 'o1', name: 'Muster Haustechnik GmbH', land: 'DE' };
const site = { id: 's1', name: 'Werkstatt', address: 'Industriestraße 4, 12345 Musterstadt', active: true };
const frei = L.buildReportHtml(org, site, [], [], [], '01.11.2026 – 30.11.2026', false);
const pro = L.buildReportHtml(org, site, [], [], [], '01.11.2026 – 30.11.2026', true);
const alt = L.buildReportHtml(org, site, [], [], [], '01.11.2026 – 30.11.2026');
check('LeiterDex-Bericht Gratis: Wasserzeichen drin', frei.includes('Erstellt mit LeiterDex Free'));
check('LeiterDex-Bericht Pro: kein Wasserzeichen', !pro.includes('Erstellt mit LeiterDex Free'));
check('ohne Angabe wie bisher (kein Wasserzeichen)', !alt.includes('LeiterDex Free'));

ende();
