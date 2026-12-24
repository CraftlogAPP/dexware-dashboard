// DokuDex-Bereich in mehreren Sprachen (24.12.2026)
//   [1] Schlüssel: jeder benutzte Schlüssel steht in src/i18n/de/dk.ts, jeder Text dort wird benutzt
//   [2] Alle Sprachen vollständig; Reiter, Überschriften, Dokumenttypen und Fristzeile mit den Worten der App
//   [3] Sprache: /app/dokudex folgt denselben Regeln wie /app/winterdex, im DACH-Raum bleibt es Deutsch
//   [4] Kaufen im Browser nur in deutscher Oberfläche; ein Bestandsabo sehen, verwalten, kündigen, widerrufen geht überall
//   [5] Einzahl und Mehrzahl
//   Aufruf:  node tests/i18n-dk.test.mjs   (DOKUDEX_APP=<Arbeitskopie> vergleicht die Worte mit der App)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { deutschLaden } from '../tools/i18n/lib.mjs';
import { check, ende, lade, WURZEL } from './q-helfer.mjs';

const K = await lade('src/i18n/index.ts');
await lade('src/i18n/de/dk.ts');
const W = await lade('src/i18n/wahl.ts');
const EK = await lade('src/lib/einzelKasse.ts');
const AA = await lade('src/lib/aboAnzeige.ts');
const I18N = path.join(WURZEL, 'src/i18n');
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))))]));
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : { ...WB.en, ...WB[s] });
const DE = deutschLaden([path.join(I18N, 'de/dk.ts')]);

console.log('[1] Schlüssel');
const dateien = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const benutzt = new Set(dateien(path.join(WURZEL, 'src/dokudex')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'(dk\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1])));
check(`benutzte Schlüssel sind angelegt (${benutzt.size})`, benutzt.size > 100 && [...benutzt].every((k) => k in DE), [...benutzt].filter((k) => !(k in DE)));
check('kein Text ohne Benutzung', Object.keys(DE).every((k) => benutzt.has(k)), Object.keys(DE).filter((k) => !benutzt.has(k)));

console.log('[2] Sprachen');
const fehlt = SPRACHEN.flatMap((s) => Object.keys(DE).filter((k) => !String(WB[s][k] ?? '').trim()).map((k) => `${s} ${k}`));
check(`${SPRACHEN.length} Sprachen vollständig`, SPRACHEN.length >= 13 && fehlt.length === 0, fehlt.slice(0, 5));
const APP = `${process.env.DOKUDEX_APP ?? 'C:/Users/2easy/Desktop/DokuDex'}/src/i18n`;
// Texte der App ohne Laden der App: alle 'schlüssel': 'text' aus src/i18n/<sprache>/*.ts
const text = (x) => x.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\(.)/g, '$1');
const appWorte = (s) => Object.fromEntries(readdirSync(`${APP}/${s}`).filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(`${APP}/${s}/${f}`, 'utf8').matchAll(/^\s*'([^']+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`([^`]*)`)/gm)].map((m) => [m[1], text(m[2] ?? m[3] ?? m[4])])));
if (existsSync(`${APP}/fr`)) {
  // Überschriften, Reiter, Dokumenttypen und Fristzeile Wort für Wort wie in der App
  const WORTE = {
    'DokudexArea.dokumente': 'documents.tabDocs', 'DokudexArea.projekte': 'documents.tabProjects', 'dialogs.projekt': 'detail.project', 'dialogs.meineNotizen': 'detail.notes',
    'pages.DocumentDetail.wasIstDas': 'detail.whatIsIt', 'pages.DocumentDetail.dasWichtigste': 'detail.keyPoints', 'pages.DocumentDetail.fristenTermine': 'detail.deadlines',
    'pages.DocumentDetail.keineKonkretenFristen': 'detail.noDeadlinesFoundMsg', 'pages.DocumentDetail.wasMusstDuTun': 'detail.actions', 'pages.DocumentDetail.kiAuswertungBitteAm': 'analysis.aiHint',
    'pages.DocumentDetail.erkanntesDatum': 'analysis.deadlineDetected', 'pages.DocumentDetail.jahrAngenommen': 'analysis.deadlineYearAssumed', 'pages.Overview.naechsteFristen': 'home.nextDeadlines', 'pages.Overview.zuletztHinzugefuegt': 'home.recentTitle',
    'types.vertrag': 'scan.types.contract', 'types.rechnung': 'scan.types.invoice', 'types.arztbrief': 'scan.types.doctor', 'types.behoerdenbrief': 'scan.types.authority', 'types.sonstiges': 'scan.types.other',
  };
  const kern = (x) => x.replace('{{date}}', '{{formatDay}}{{w}}').replace(/\u00a0/g, ' ').trim();
  const anders = [];
  for (const s of SPRACHEN) {
    const app = appWorte(s);
    for (const [k, a] of Object.entries(WORTE)) if (!app[a] || !kern(WB[s][`dk.${k}`]).includes(kern(app[a]))) anders.push(`${s} ${k}: „${WB[s][`dk.${k}`]}“ statt „${app[a]}“`);
  }
  check('Reiter, Überschriften, Dokumenttypen und Fristzeile wie in der App', anders.length === 0, anders.slice(0, 5));
}

console.log('[3] Sprachwahl');
const wahl = (x) => W.spracheErmitteln({ pfad: '/app/dokudex/dokumente', suche: '', gespeichert: null, browser: ['fr-FR'], zone: 'Europe/Paris', ...x });
check('Frankreich Französisch, Wien und Berlin Deutsch, Link ?l=pl Polnisch', wahl({}) === 'fr' && wahl({ zone: 'Europe/Vienna' }) === 'de' && wahl({ zone: 'Europe/Berlin', browser: ['en-US'] }) === 'de' && wahl({ suche: '?l=pl' }) === 'pl');
check('Spanisch im Link: Englisch, nie Deutsch', wahl({ suche: '?l=es' }) === 'en');
check('Sprachwahl im Kopf: DokuDex ja, GurtDex nein', W.mehrsprachigerBereich('/app/dokudex') && !W.mehrsprachigerBereich('/app/gurtdex'));

console.log('[4] Kaufen nur auf Deutsch, alles andere in jeder Sprache');
const app = { id: 'dokudex', name: 'DokuDex', landingUrl: 'https://dokudex.dexware.app' };
const info = { suite: null, pro: null, suiteBackendActive: false, checked: true };
auf('de');
const deKauf = EK.einzelKonfig('dokudex', { env: {}, search: '' });
const kasse = EK.einzelKasseFuer('dokudex');
check('Deutsch: Kaufkarte wie bisher da', deKauf !== null && deKauf.modus === 'live' && !!kasse, deKauf);
const falsch = [];
for (const s of SPRACHEN) {
  auf(s);
  if (EK.einzelKonfig('dokudex', { env: {}, search: '' }) !== null) falsch.push(`${s} Kaufkarte`);
  if (!EK.kuendigenUrl(app)?.includes('kuendigen') || !EK.widerrufenUrl(app)?.includes('widerrufen') || EK.einzelKasseFuer('dokudex') !== kasse) falsch.push(`${s} Kündigen/Widerruf`);
  const mitAbo = AA.aboAnzeige(app, info, { orgPro: false, bonusUntil: null, kasseAn: false, webPro: { name: 'DokuDex Pro', bis: '2027-12-01T00:00:00Z' } });
  if (!mitAbo.proActive || mitAbo.verwalten !== 'paddle' || !mitAbo.planName.includes('DokuDex Pro')) falsch.push(`${s} Bestandsabo`);
}
check('andere Sprachen: keine Kaufkarte; Bestandsabo sichtbar, kündbar, widerrufbar', falsch.length === 0, falsch.slice(0, 4));

console.log('[5] Einzahl und Mehrzahl');
const n = (s, x) => (auf(s), K.$t('dk.pages.Documents.dokumente2', { length: x, '#': x }));
const ohne = (s, x) => (auf(s), K.$t('dk.pages.Projects.dokumenteOhneProjekt', { unassigned: x, '#': x }));
check('Deutsch: 0 Dokumente, 5 Dokumente; 1 Dokument hat einen eigenen Text', n('de', 0) === '0 Dokumente' && n('de', 5) === '5 Dokumente' && K.$t('dk.pages.Documents.t1Dokument') === '1 Dokument');
check('Polnisch 3 dokumenty, 5 dokumentów, 22 dokumenty', n('pl', 3) === '3 dokumenty' && n('pl', 5) === '5 dokumentów' && n('pl', 22) === '22 dokumenty');
check('Tschechisch 3 dokumenty, 5 dokumentů', n('cs', 3) === '3 dokumenty' && n('cs', 5) === '5 dokumentů');
check('Rumänisch 5 documente, 20 de documente', n('ro', 5) === '5 documente' && n('ro', 20) === '20 de documente');
check('Französisch 0 document, 2 documents', n('fr', 0) === '0 document' && n('fr', 2) === '2 documents');
check('ohne Projekt: genauso', ohne('pl', 3) === '3 dokumenty bez projektu.' && ohne('ro', 20) === '20 de documente fără proiect.' && ohne('fr', 0) === '0 document sans projet.');
auf('de');
ende();
