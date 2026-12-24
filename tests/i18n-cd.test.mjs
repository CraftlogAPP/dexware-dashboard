// CraftDex-Bereich in mehreren Sprachen (24.12.2026)
//   [1] Schlüssel: jeder benutzte Schlüssel steht in src/i18n/de/cd.ts, jeder Text dort wird benutzt
//   [2] Alle Sprachen vollständig, Status und Bereiche mit den Worten der App
//   [3] Sprache: /app/craftdex folgt denselben Regeln wie /app/winterdex, im DACH-Raum bleibt es Deutsch
//   [4] Kaufen im Browser nur in deutscher Oberfläche; ein Bestandsabo sehen, verwalten, kündigen, widerrufen geht überall
//   [5] Einzahl und Mehrzahl
//   Aufruf:  node tests/i18n-cd.test.mjs   (CRAFTDEX_APP=<Arbeitskopie> vergleicht die Worte mit der App)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { deutschLaden } from '../tools/i18n/lib.mjs';
import { check, ende, lade, WURZEL } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const K = await lade('src/i18n/index.ts');
await lade('src/i18n/de/cd.ts');
const W = await lade('src/i18n/wahl.ts');
const EK = await lade('src/lib/einzelKasse.ts');
const AA = await lade('src/lib/aboAnzeige.ts');
const I18N = path.join(WURZEL, 'src/i18n');
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))))]));
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : { ...WB.en, ...WB[s] });
const DE = deutschLaden([path.join(I18N, 'de/cd.ts')]);

console.log('[1] Schlüssel');
const dateien = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const benutzt = new Set(dateien(path.join(WURZEL, 'src/craftdex')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/'(cd\.[A-Za-z0-9_.]+)'/g)].map((m) => m[1])));
check(`benutzte Schlüssel sind angelegt (${benutzt.size})`, benutzt.size > 100 && [...benutzt].every((k) => k in DE), [...benutzt].filter((k) => !(k in DE)));
check('kein Text ohne Benutzung', Object.keys(DE).every((k) => benutzt.has(k)), Object.keys(DE).filter((k) => !benutzt.has(k)));

console.log('[2] Sprachen');
const fehlt = SPRACHEN.flatMap((s) => Object.keys(DE).filter((k) => !String(WB[s][k] ?? '').trim()).map((k) => `${s} ${k}`));
check(`${SPRACHEN.length} Sprachen vollständig`, SPRACHEN.length >= 13 && fehlt.length === 0, fehlt.slice(0, 5));
const kauf = SPRACHEN.filter((s) => /browser|navigateur|przeglądar|prohlíže|böngész|браузър|nettleser|webbläsar|selaim/i.test(WB[s]['cd.pro.imGratisPaketSind']));
check('andere Sprachen: Hinweis zum Gratis-Paket verspricht keinen Kauf im Browser', kauf.length === 0, kauf);
const APP = `${appOrdner('CraftDex', 'CRAFTDEX_APP')}/src/i18n/locales`;
if (existsSync(`${APP}/fr.ts`)) {
  const anders = [];
  // Wort, das die App erst mit der nächsten Fassung zeigt (vorher „Matériel“ = Werkzeug und Gerät)
  const bald = { 'fr material': 'Matériel' };
  for (const s of SPRACHEN) {
    if (!existsSync(`${APP}/${s}.ts`)) continue;
    const a = (await import(pathToFileURL(`${APP}/${s}.ts`).href)).default;
    const paare = { angebot: a.status.quote, inArbeit: a.status.in_progress, abgeschlossen: a.status.completed, abgerechnet: a.status.invoiced, handwerk: a.categories.handwerk, arbeit: a.categories.arbeit, sport: a.categories.sport, lernen: a.categories.lernen, sonstiges: a.categories.sonstiges, buero: a.categories.buero, material: a.categories.material, projekt: a.categories.projekt, meeting: a.categories.meeting, admin: a.categories.admin, kunde: a.categories.kunde };
    for (const [k, v] of Object.entries(paare)) if (!WB[s][`cd.types.${k}`].endsWith(v) && bald[`${s} ${k}`] !== v) anders.push(`${s} ${k}: „${WB[s][`cd.types.${k}`]}“ statt „${v}“`);
  }
  check('Status und Bereiche wie in der App', anders.length === 0, anders.slice(0, 5));
}

console.log('[3] Sprachwahl');
const wahl = (x) => W.spracheErmitteln({ pfad: '/app/craftdex/projekte', suche: '', gespeichert: null, browser: ['fr-FR'], zone: 'Europe/Paris', ...x });
check('Frankreich Französisch, Wien und Berlin Deutsch, Link ?l=pl Polnisch', wahl({}) === 'fr' && wahl({ zone: 'Europe/Vienna' }) === 'de' && wahl({ zone: 'Europe/Berlin', browser: ['en-US'] }) === 'de' && wahl({ suche: '?l=pl' }) === 'pl');
// Die CraftDex-App gibt es auch auf Spanisch, das Dashboard nicht: Englisch, nie Deutsch
check('Spanisch → Englisch: Browser in Madrid, Link ?l=es, gemerkte Wahl und App-Konto (auch in Berlin)', wahl({ browser: ['es-ES', 'es', 'en'], zone: 'Europe/Madrid' }) === 'en' && wahl({ browser: ['es-ES'], zone: 'Europe/Madrid' }) === 'en' && wahl({ suche: '?l=es', zone: 'Europe/Berlin' }) === 'en' && wahl({ gespeichert: 'konto:es', zone: 'Europe/Berlin' }) === 'en');
check('Spanisch auch in den anderen Bereichen Englisch, außerhalb Deutsch', ['winterdex', 'objektdex', 'tourdex'].every((b) => wahl({ pfad: `/app/${b}`, suche: '?l=es' }) === 'en') && wahl({ pfad: '/app/gurtdex', suche: '?l=es' }) === 'de');
check('ohne spanischen Wunsch wie bisher: Berlin Deutsch, unbekannte Sprache im Link ohne Wirkung', wahl({ browser: ['es-ES'], zone: 'Europe/Berlin' }) === 'de' && wahl({ suche: '?l=xx', zone: 'Europe/Berlin' }) === 'de');
{
  const merk = new Map();
  let neu = 0;
  globalThis.localStorage = { getItem: (k) => merk.get(k) ?? null, setItem: (k, v) => merk.set(k, v) };
  globalThis.location = { reload: () => (neu += 1) };
  auf('de');
  K.kontoSprache('es');
  check('App-Konto auf Spanisch: Dashboard merkt Englisch und lädt einmal neu', merk.get(W.SPRACH_SPEICHER) === 'konto:en' && neu === 1, [...merk]);
  K.kontoSprache('es');
  check('keine Schleife', neu === 1);
  delete globalThis.localStorage;
  delete globalThis.location;
}
check('Sprachwahl im Kopf: CraftDex ja, GurtDex nein', W.mehrsprachigerBereich('/app/craftdex') && !W.mehrsprachigerBereich('/app/gurtdex'));

console.log('[4] Kaufen nur auf Deutsch, alles andere in jeder Sprache');
const app = { id: 'craftdex', name: 'CraftDex', landingUrl: 'https://craftdex.dexware.app' };
const info = { suite: null, pro: null, suiteBackendActive: false, checked: true };
auf('de');
const deKauf = EK.einzelKonfig('craftdex', { env: {}, search: '' });
const kasse = EK.einzelKasseFuer('craftdex');
check('Deutsch: Kaufkarte wie bisher da', deKauf !== null && deKauf.modus === 'live' && !!kasse, deKauf);
const falsch = [];
for (const s of SPRACHEN) {
  auf(s);
  if (EK.einzelKonfig('craftdex', { env: {}, search: '' }) !== null) falsch.push(`${s} Kaufkarte`);
  if (!EK.kuendigenUrl(app)?.includes('kuendigen') || !EK.widerrufenUrl(app)?.includes('widerrufen') || EK.einzelKasseFuer('craftdex') !== kasse) falsch.push(`${s} Kündigen/Widerruf`);
  const mitAbo = AA.aboAnzeige(app, info, { orgPro: false, bonusUntil: null, kasseAn: false, webPro: { name: 'CraftDex Pro', bis: '2027-12-01T00:00:00Z' } });
  if (!mitAbo.proActive || mitAbo.verwalten !== 'paddle' || !mitAbo.planName.includes('CraftDex Pro')) falsch.push(`${s} Bestandsabo`);
}
check('andere Sprachen: keine Kaufkarte; Bestandsabo sichtbar, kündbar, widerrufbar', falsch.length === 0, falsch.slice(0, 4));

console.log('[5] Einzahl und Mehrzahl');
const n = (s, k, x) => (auf(s), K.$t(k, { n: x, '#': x }));
const viele = 'cd.pages.Projects.projekte2';
check('Deutsch: 0 Projekte, 5 Projekte; 1 Projekt hat einen eigenen Text', n('de', viele, 0) === '0 Projekte' && n('de', viele, 5) === '5 Projekte' && n('de', 'cd.pages.Projects.projekt3', 1) === '1 Projekt');
check('Polnisch 3 projekty, 5 projektów, 22 projekty', n('pl', viele, 3) === '3 projekty' && n('pl', viele, 5) === '5 projektów' && n('pl', viele, 22) === '22 projekty');
check('Tschechisch 3 projekty, 5 projektů', n('cs', viele, 3) === '3 projekty' && n('cs', viele, 5) === '5 projektů');
check('Rumänisch 5 proiecte, 20 de proiecte', n('ro', viele, 5) === '5 proiecte' && n('ro', viele, 20) === '20 de proiecte');
check('Französisch 0 projet, 2 projets', n('fr', viele, 0) === '0 projet' && n('fr', viele, 2) === '2 projets');
auf('de');
ende();
