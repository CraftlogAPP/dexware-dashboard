// SPRACHEN im WinterDex-Bereich des Dashboards (Mehrsprachigkeit, 16.12.2026). Ohne Browser und ohne Netz.
//   [1] Wörterbücher: Englisch hat GENAU die deutschen Schlüssel; die übrigen Sprachen nur deutsche Schlüssel (Rest englisch);
//       kein Markup/keine Technik darin (Tags als {{tagN}}, lang="…" aus der Sprache).
//       Je Text: keine fremden Platzhalter, Markup (Tags + Platzhalter darin) gleich, Leerraum am Rand gleich, keine
//       stärkeren Aussagen als im Deutschen („guaranteed“, „legally binding“ …).
//   [2] index.html-Skript (vite.config.ts „dex-sprache“): Deutsch lädt nichts; WinterDex mit englischem Browser in New York
//       lädt das englische Wörterbuch; außerhalb von WinterDex nie; Wörterbuch-Datei setzt Sprache + alle Schlüssel.
//   [3] Kern mit englischem Wörterbuch: Texte englisch, $tDe deutsch, $gebiet passend.
//   node tests/i18n-sprachen.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { deutschLaden } from '../tools/i18n/lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1500)}`);
};
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const DE = deutschLaden(teile.map((t) => path.join(I18N, 'de', `${t}.ts`)));
const sprachen = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const lies = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));

console.log(`\n[1] Wörterbücher (${Object.keys(DE).length} deutsche Texte; Sprachen: ${sprachen.join(' ')})`);
const ph = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
const tags = (s) => [...s.matchAll(/<[^>]*>/g)].map((m) => (/^<\/?([a-zA-Z][\w:-]*)/.exec(m[0])?.[0] ?? m[0].slice(0, 4)) + '|' + ph(m[0]).join(',')).join(' ');
// Rand-Leerraum darf fehlen, wo die Sprache das Wort nicht braucht („ Uhr“ → „“) oder anders anschließt („-App“ → „ app“)
const RAND_FREI = new Set(['rahmen.components.PruefpaketKaufweg.app', 'wd.GlaetteFruehwarnung.uhr', 'wd.schadenfallAkte.uhr4']);
// … und Teile, die die Satzvorlage der Sprache schon mit Abstand einsetzt (tools/i18n/abnahme.mjs: ohne führendes Leerzeichen)
const OHNE_FUEHRENDES = new Set(['wd.schadenfallAkte.eintraege']);
const ANSPRUCH = /legally binding|court-?proof|guarantee(?!s? not)|certified|compliant|legally secure|tamper-proof|admissible/i;
const ANSPRUCH_DE = /rechtssicher|gerichtsfest|garant|gewähr|zertifiz|manipulationssicher|rechtskonform/i;
const EN = lies('en');
check('Englisch: genau die deutschen Schlüssel', Object.keys(EN).length === Object.keys(DE).length && Object.keys(DE).every((k) => typeof EN[k] === 'string'), Object.keys(DE).filter((k) => typeof EN[k] !== 'string').slice(0, 10));
// Prüfbericht B/E: Markup, Sprach-Attribut, Kopfzeilen und Spaltenlisten stehen im Code (Tags als {{tagN}}), nie im Wörterbuch
const TECHNIK = /<\/?[a-zA-Z][^<>]*>|<!|\blang=|Bearer |<\?xml|font-size|text-anchor|\bselect\(/;
{
  const treffer = [];
  for (const s of ['de', ...sprachen]) for (const [k, v] of Object.entries(s === 'de' ? DE : lies(s))) if (TECHNIK.test(v)) treffer.push(`${s} ${k}: ${v.slice(0, 80)}`);
  check('kein Markup/Technik in den Wörterbüchern (Tags als {{tagN}}, lang aus der Sprache)', treffer.length === 0, treffer.slice(0, 8));
}
for (const s of sprachen) {
  const L = lies(s);
  // Mehrzahl-Formen „k#few“ usw. gehören zum deutschen Schlüssel k (tests/i18n-mehrzahl.test.mjs prüft sie genauer)
  const basisVon = (k) => /^(.+)#(zero|one|two|few|many)$/.exec(k)?.[1] ?? k;
  const fremd = Object.keys(L).filter((k) => !(basisVon(k) in DE));
  const fehler = [];
  for (const [k, v] of Object.entries(L)) {
    if (!(basisVon(k) in DE)) continue;
    const d = DE[basisVon(k)];
    const pd = new Set(ph(d));
    if (ph(v).some((x) => !pd.has(x))) fehler.push(`${k}: fremder Platzhalter`);
    if (tags(d) !== tags(v)) fehler.push(`${k}: Markup anders`);
    if (OHNE_FUEHRENDES.has(basisVon(k))) { if (/^\s/.test(v)) fehler.push(`${k}: führendes Leerzeichen (Satzvorlage setzt den Abstand)`); }
    else if (!RAND_FREI.has(k) && (/^\s/.test(d) !== /^\s/.test(v) || /\s$/.test(d) !== /\s$/.test(v))) fehler.push(`${k}: Leerraum am Rand`);
    if (ANSPRUCH.test(v) && !ANSPRUCH_DE.test(d)) fehler.push(`${k}: Aussage stärker als Deutsch`);
  }
  check(`${s}: ${Object.keys(L).length} Texte (${((100 * Object.keys(L).length) / Object.keys(DE).length).toFixed(0)} %), nur bekannte Schlüssel, Platzhalter/Markup/Rand/Aussagen passen`, !fremd.length && !fehler.length, [...fremd.map((k) => `${k}: unbekannt`), ...fehler].slice(0, 12));
}
// Zusammengesetzter Satz der Schadenfall-Akte (schadenfallAkte.ts): „; zusätzlich {{storno}} {{w}}, …“ mit w = 1 Eintrag bzw.
// Mehrzahl-Form — nie zwei Leerzeichen hintereinander (Gesamtprüfung 17.12.: fr/pl „3  entrées annulées“)
{
  const schlecht = [];
  for (const s of ['de', 'en', ...sprachen.filter((x) => x !== 'en')]) {
    const L = s === 'de' ? DE : lies(s);
    const pr = new Intl.PluralRules(s);
    for (const n of [1, 2, 3, 5, 11, 21, 22, 25]) {
      const w = n === 1 ? L['wd.schadenfallAkte.rEintrag'] : (L[`wd.schadenfallAkte.eintraege#${pr.select(n)}`] ?? L['wd.schadenfallAkte.eintraege']);
      const satz = L['wd.schadenfallAkte.zusaetzlichStornierteGekennzeich'].replace('{{storno}}', String(n)).replace('{{w}}', w);
      if (/ {2}|\{\{/.test(satz)) schlecht.push(`${s} ${n}: ${JSON.stringify(satz)}`);
    }
  }
  check('Schadenfall-Akte „zusätzlich N stornierte Einträge“: kein doppeltes Leerzeichen (alle Sprachen, 1–25)', schlecht.length === 0, schlecht.slice(0, 8));
}

console.log('\n[2] index.html: Sprache entscheiden, Wörterbuch laden');
{
  const cfgMod = await import(pathToFileURL(path.join(W, 'vite.config.ts')).href);
  const cfg = typeof cfgMod.default === 'function' ? cfgMod.default({ mode: 'production', command: 'build' }) : cfgMod.default;
  const plugin = cfg.plugins.flat().find((p) => p && p.name === 'dex-sprache');
  check('Plugin „dex-sprache“ in vite.config.ts', !!plugin);
  plugin.configResolved({ command: 'build' });
  const dateien = new Map();
  plugin.buildStart.call({ emitFile: (f) => dateien.set('/' + f.fileName, f.source) });
  const tagListe = plugin.transformIndexHtml.handler();
  const skript = tagListe[0].children;
  check('je Sprache außer Deutsch eine Wörterbuch-Datei unter /assets/', dateien.size === sprachen.length && [...dateien.keys()].every((f) => /^\/assets\/sprache-[a-z]{2}-[0-9a-f]{10}\.js$/.test(f)));
  check('Skript ganz oben im <head>', tagListe[0].tag === 'script' && tagListe[0].injectTo === 'head-prepend');
  const lauf = ({ pfad, suche = '', gespeichert = null, browser, zone, tab }) => {
    const geschrieben = [];
    const doc = { documentElement: { lang: 'de' }, write: (x) => geschrieben.push(x) };
    const win = { location: { pathname: pfad, search: suche }, navigator: { languages: browser, language: browser[0] }, localStorage: { getItem: () => gespeichert }, document: doc, ...(tab ? { sessionStorage: { getItem: (k) => tab[k] ?? null, setItem: (k, w) => { tab[k] = w; } } } : {}) };
    const ctx = vm.createContext({ ...win, window: win, Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) } });
    vm.runInContext(skript, ctx);
    return { gewollt: win.__dexwareSpracheGewollt, geschrieben, lang: doc.documentElement.lang, datei: win.__dexwareSprachDateien };
  };
  const de = lauf({ pfad: '/app/winterdex', browser: ['de-AT', 'de'], zone: 'Europe/Vienna' });
  check('Deutsch (Wien, deutscher Browser): nichts geladen, lang bleibt de', de.gewollt === 'de' && de.geschrieben.length === 0 && de.lang === 'de');
  const dachEn = lauf({ pfad: '/app/winterdex/objekte', browser: ['en-US'], zone: 'Europe/Berlin' });
  check('Deutschland mit englischem Browser: Deutsch, nichts geladen', dachEn.gewollt === 'de' && dachEn.geschrieben.length === 0);
  const andere = lauf({ pfad: '/app/feuerdex', browser: ['en-US'], zone: 'America/New_York' });
  check('andere App (FeuerDex) in New York: Deutsch, nichts geladen', andere.gewollt === 'de' && andere.geschrieben.length === 0);
  // ObjektDex ist seit 21.12.2026 mehrsprachig wie WinterDex (tests/i18n-od-deutsch-unveraendert.test.mjs [3])
  const odDe = lauf({ pfad: '/app/objektdex', browser: ['en-US'], zone: 'Europe/Vienna' });
  const odFi = lauf({ pfad: '/app/objektdex/objekte', browser: ['fi-FI'], zone: 'Europe/Helsinki' });
  check('ObjektDex: in Wien Deutsch (nichts geladen), in Helsinki Finnisch (ein Wörterbuch, lang=fi)', odDe.gewollt === 'de' && odDe.geschrieben.length === 0 && odFi.gewollt === 'fi' && odFi.geschrieben.length === 1 && odFi.lang === 'fi');
  // TourDex seit 24.12.2026 (tests/i18n-td-deutsch-unveraendert.test.mjs [3])
  const tdDe = lauf({ pfad: '/app/tourdex', browser: ['en-US'], zone: 'Europe/Berlin' });
  const tdHu = lauf({ pfad: '/app/tourdex/bericht', browser: ['hu-HU'], zone: 'Europe/Budapest' });
  check('TourDex: in Berlin Deutsch (nichts geladen), in Budapest Ungarisch (ein Wörterbuch, lang=hu)', tdDe.gewollt === 'de' && tdDe.geschrieben.length === 0 && tdHu.gewollt === 'hu' && tdHu.geschrieben.length === 1 && tdHu.lang === 'hu');
  const en = lauf({ pfad: '/app/winterdex', browser: ['en-US', 'en'], zone: 'America/New_York' });
  const enDatei = [...dateien.keys()].find((f) => f.includes('/sprache-en-'));
  check('WinterDex in New York (englischer Browser): englisches Wörterbuch geladen, lang=en', en.gewollt === 'en' && en.geschrieben.length === 1 && en.geschrieben[0] === `<script src="${enDatei}"></script>` && en.lang === 'en', en);
  const fi = lauf({ pfad: '/app/winterdex/heute', browser: ['fi-FI'], zone: 'Europe/Helsinki' });
  check('Finnland: finnisches Wörterbuch', fi.gewollt === 'fi' && fi.geschrieben[0]?.includes('/sprache-fi-'));
  const wahl = lauf({ pfad: '/app/winterdex', gespeichert: 'de', browser: ['en-US'], zone: 'America/New_York' });
  check('selbst gewählt Deutsch: nichts geladen', wahl.gewollt === 'de' && wahl.geschrieben.length === 0);
  // Sprache aus einem Link (24.12.2026): gilt in diesem Tab weiter, wenn „?l=“ nach dem nächsten Klick nicht mehr dasteht
  {
    const wien = { browser: ['de-AT'], zone: 'Europe/Vienna' };
    for (const b of ['winterdex', 'objektdex', 'tourdex', 'craftdex', 'dokudex', 'kfzdex']) {
      const tab = {};
      const erst = lauf({ pfad: `/app/${b}`, suche: '?l=hu', ...wien, tab });
      const klick = lauf({ pfad: `/app/${b}/x`, ...wien, tab });
      const trotzWahl = lauf({ pfad: `/app/${b}/x`, gespeichert: 'de', ...wien, tab });
      const neuerTab = lauf({ pfad: `/app/${b}/x`, ...wien, tab: {} });
      check(`${b}: „?l=hu“ gilt nach dem nächsten Klick weiter, nur in diesem Tab`, erst.gewollt === 'hu' && klick.gewollt === 'hu' && klick.geschrieben.length === 1 && trotzWahl.gewollt === 'hu' && neuerTab.gewollt === 'de', { erst, klick, neuerTab, tab });
    }
    const tab = {};
    lauf({ pfad: '/app/winterdex', suche: '?l=hu', ...wien, tab });
    check('ein neuer Link gewinnt (auch Deutsch), ein ungültiger ändert nichts', lauf({ pfad: '/app/winterdex', suche: '?l=xx', ...wien, tab }).gewollt === 'hu' && lauf({ pfad: '/app/winterdex', suche: '?x=1&l=de', browser: ['fi-FI'], zone: 'Europe/Helsinki', tab }).gewollt === 'de' && lauf({ pfad: '/app/winterdex', browser: ['fi-FI'], zone: 'Europe/Helsinki', tab }).gewollt === 'de');
    const es = {};
    lauf({ pfad: '/app/craftdex', suche: '?l=es', ...wien, tab: es });
    check('Link auf Spanisch (nur in der CraftDex-App vorhanden): Englisch, auch nach dem nächsten Klick', es['dexware.sprache.link'] === 'en' && lauf({ pfad: '/app/craftdex/x', ...wien, tab: es }).gewollt === 'en', es);
    const kunde = {};
    lauf({ pfad: '/nachweis', suche: '?l=fi', ...wien, tab: kunde });
    lauf({ pfad: '/app/feuerdex', suche: '?l=fi', ...wien, tab: kunde });
    lauf({ pfad: '/app/winterdex', ...wien, tab: kunde });
    check('Kunden-Seiten und Bereiche nur auf Deutsch merken nichts; ohne Link wird nichts gespeichert', Object.keys(kunde).length === 0, kunde);
    check('gesperrter Tab-Speicher: „?l=“ wirkt wie bisher', lauf({ pfad: '/app/winterdex', suche: '?l=hu', ...wien }).gewollt === 'hu' && lauf({ pfad: '/app/winterdex', ...wien }).gewollt === 'de');
  }
  // Wörterbuch-Datei ausführen
  const fenster = { __dexwareSpracheGewollt: 'en' };
  vm.runInContext(dateien.get(enDatei), vm.createContext({ window: fenster }));
  check('Wörterbuch-Datei setzt Sprache und alle Schlüssel', fenster.__dexwareSprache === 'en' && Object.keys(fenster.__dexwareWoerter).length === Object.keys(DE).length && fenster.__dexwareWb.en === fenster.__dexwareWoerter);
  check('Skript nennt die Wörterbuch-Dateien (Nachladen für die Berichtssprache)', en.datei?.en === enDatei && Object.keys(en.datei ?? {}).length === sprachen.length);
  // nachgeladen für Nachweise in der Berichtssprache (Seite deutsch): meldet sich nur an, Sprache der Seite bleibt
  const nach = { __dexwareSpracheGewollt: 'de' };
  vm.runInContext(dateien.get(enDatei), vm.createContext({ window: nach }));
  check('nachgeladen (Seite deutsch): nur angemeldet, Seite bleibt deutsch', nach.__dexwareSprache === undefined && nach.__dexwareWoerter === undefined && Object.keys(nach.__dexwareWb.en).length === Object.keys(DE).length);
  const fiDatei = [...dateien.keys()].find((f) => f.includes('/sprache-fi-'));
  const fiF = { __dexwareSpracheGewollt: 'fi' };
  vm.runInContext(dateien.get(fiDatei), vm.createContext({ window: fiF }));
  const FI = lies('fi');
  const beispiel = Object.keys(FI)[0];
  const ohneFi = Object.keys(DE).find((k) => !(k in FI));
  check('Finnisch-Datei: finnisch, wo die App es hat, sonst englisch — nie deutsch', fiF.__dexwareSprache === 'fi' && Object.keys(fiF.__dexwareWoerter).length === Object.keys(DE).length && fiF.__dexwareWoerter[beispiel] === FI[beispiel] && fiF.__dexwareWoerter[ohneFi] === EN[ohneFi]);
}

console.log('\n[3] Kern mit englischem Wörterbuch');
{
  const K = await import(pathToFileURL(path.join(W, 'src/i18n/index.ts')).href);
  for (const t of teile) await import(pathToFileURL(path.join(I18N, 'de', `${t}.ts`)).href);
  const k = Object.keys(DE).find((x) => !ph(DE[x]).length && EN[x] !== DE[x]);
  K.spracheFuerTest('en', EN);
  check('t: englisch; $tDe: deutsch', K.$t(k) === EN[k] && K.$tDe(k) === DE[k], { k, en: K.$t(k), de: K.$tDe(k) });
  check('$gebiet: Englisch → en-GB (ohne Browser in Node)', K.$gebiet('de-DE') === 'en-GB' && K.$gebiet('de-AT') === 'en-GB');
  K.spracheFuerTest('de', null);
  check('zurück: Deutsch', K.$t(k) === DE[k] && K.$gebiet('de-AT') === 'de-AT');
}

console.log('\n[4] Sprache im Kopf wählen, wenn sie aus einem Link kam');
{
  const K = await import(pathToFileURL(path.join(W, 'src/i18n/index.ts')).href);
  const lager = (o) => ({ getItem: (k) => o[k] ?? null, setItem: (k, w) => { o[k] = w; }, removeItem: (k) => { delete o[k]; } });
  const tab = { 'dexware.sprache.link': 'hu' };
  const dauer = {};
  let geladen = 0;
  let adresse = 'https://dashboard.example/app/tourdex/bericht?l=hu&von=2026-12-01#x';
  const setze = (name, value) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  setze('sessionStorage', lager(tab));
  setze('localStorage', lager(dauer));
  setze('location', { get href() { return adresse; }, reload: () => { geladen += 1; } });
  setze('history', { state: null, replaceState: (_s, _t, u) => { adresse = new URL(u, adresse).href; } });
  K.spracheFuerTest('hu', EN);
  K.kontoSprache('pl');
  check('Konto-Sprache wird gemerkt, lädt aber nicht neu, solange der Link gilt', dauer['dexware.sprache.winterdex'] === 'konto:pl' && geladen === 0);
  K.spracheWaehlen('de');
  check('selbst gewählt: Link vergessen, „?l=“ aus der Adresse, einmal neu geladen, übrige Angaben bleiben', dauer['dexware.sprache.winterdex'] === 'de' && !('dexware.sprache.link' in tab) && adresse === 'https://dashboard.example/app/tourdex/bericht?von=2026-12-01#x' && geladen === 1, { adresse, geladen, tab, dauer });
  K.spracheFuerTest('de', null);
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
