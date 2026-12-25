// MEHRZAHL im Büro-Dashboard (Mehrsprachigkeit, 16.12.2026): Deutsch kennt eins/sonst, Polnisch/Tschechisch/Rumänisch mehr
// (2–4, 5+, 0), Französisch nimmt für 0 die Einzahl. Die Zähl-Ternäre im Code bleiben; ihr Mehrzahl-Zweig trägt den Zählwert
// '#' und t() wählt in anderen Sprachen „<schlüssel>#few|many|one“ nach Intl.PluralRules (wie die App).
//   [Kern]       Auswahl der Form je Sprache; Deutsch/Englisch ohne Wirkung; fehlende Form → Schlüssel selbst
//   [Umbau]      jeder Mehrzahl-Zweig eines Zähl-Ternärs trägt '#'; Liste in tools/i18n/umbau.json „mehrzahl“ stimmt
//   [Wörterbuch] Formen nur, wo die Sprache sie braucht, nur zu eigenem Grundtext, gleiche Platzhalter; Englisch ohne Formen
//   [Endungen]   deutsche Endungs-Platzhalter („Foto{{w}}“, „Warnung{{w}}“) durch ganze Wörter ersetzt — Deutsch gleich
//   node tests/i18n-mehrzahl.test.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handLaden } from '../tools/i18n/hand.mjs';
import { mehrzahlMarkieren, ts } from '../tools/i18n/lib.mjs';
import { formSchluessel, noetigeFormen } from '../tools/i18n/mehrzahl.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(here, '..');
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};
const web = (f) => import(pathToFileURL(path.join(W, f)).href);
const lies = (f) => readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n');

// Wörterbücher wie im Browser (vite.config.ts: übrige Sprachen = Englisch + eigene Texte)
const I18N = path.join(W, 'src/i18n');
const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const json = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const EIGEN = Object.fromEntries(SPRACHEN.map((s) => [s, json(s)]));
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, s === 'en' ? EIGEN.en : { ...EIGEN.en, ...EIGEN[s] }]));
const K = await web('src/i18n/index.ts');
for (const t of teile) await web(`src/i18n/de/${t}.ts`);
const auf = (s, woerter) => K.spracheFuerTest(s, s === 'de' ? null : (woerter ?? WB[s]));
const MANIFEST = JSON.parse(lies('tools/i18n/umbau.json'));
// ObjektDex-Dashboard (21.12.2026): eigene Liste; die Dateien sind nach dem einmaligen Umbau von Hand gepflegt
const MANIFEST_OD = JSON.parse(lies('tools/i18n/umbau-od.json'));
// TourDex-Dashboard (24.12.2026): genauso
const MANIFEST_TD = JSON.parse(lies('tools/i18n/umbau-td.json'));
// CraftDex-Dashboard (24.12.2026): genauso
const MANIFEST_CD = JSON.parse(lies('tools/i18n/umbau-cd.json'));
// DokuDex-Dashboard (24.12.2026): genauso
const MANIFEST_DK = JSON.parse(lies('tools/i18n/umbau-dk.json'));
// KfzDex-Dashboard (24.12.2026): genauso
const MANIFEST_KD = JSON.parse(lies('tools/i18n/umbau-kd.json'));

// ---------------------------------------------------------------------------------------------------------------- [Kern]
console.log('\n[Kern] Form je Sprache');
{
  check('Kategorien wie CLDR: pl 2/22 few, 5/12/0 many; cs 3 few; ro 0/19 few, 20 other; fr 0 one', K.mehrzahlForm('pl', 2) === 'few' && K.mehrzahlForm('pl', 22) === 'few' && K.mehrzahlForm('pl', 5) === 'many' && K.mehrzahlForm('pl', 12) === 'many' && K.mehrzahlForm('pl', 0) === 'many' && K.mehrzahlForm('cs', 3) === 'few' && K.mehrzahlForm('ro', 0) === 'few' && K.mehrzahlForm('ro', 19) === 'few' && K.mehrzahlForm('ro', 20) === 'other' && K.mehrzahlForm('fr', 0) === 'one' && K.mehrzahlForm('pl', NaN) === null);
  check('nötige Formen: pl few+many, cs few, ro few, fr one, übrige keine', JSON.stringify(noetigeFormen('pl')) === '["few","many"]' && JSON.stringify(noetigeFormen('cs')) === '["few"]' && JSON.stringify(noetigeFormen('ro')) === '["few"]' && JSON.stringify(noetigeFormen('fr')) === '["one"]' && ['en', 'de', 'sv', 'fi', 'nb', 'da', 'nl', 'it', 'hu', 'bg'].every((s) => noetigeFormen(s).length === 0));
  const k = 'test.objekte';
  const pl = { [k]: '{{n}} obiektu', [`${k}#few`]: '{{n}} obiekty', [`${k}#many`]: '{{n}} obiektów' };
  auf('pl', pl);
  const p = (n) => K.t(k, { n, '#': n });
  check('Polnisch: 2/3/4/22 obiekty, 0/5/12/25 obiektów, 1,5 Grundtext', p(2) === '2 obiekty' && p(4) === '4 obiekty' && p(22) === '22 obiekty' && p(0) === '0 obiektów' && p(5) === '5 obiektów' && p(12) === '12 obiektów' && p(25) === '25 obiektów' && p(1.5) === '1.5 obiektu', [p(2), p(5), p(22), p(12)]);
  check('ohne Zählwert, mit Text statt Zahl: Grundtext', K.t(k, { n: 3 }) === '3 obiektu' && K.t(k, { n: 3, '#': '3' }) === '3 obiektu');
  auf('cs', { [k]: '{{n}} objektů', [`${k}#few`]: '{{n}} objekty' });
  check('Tschechisch: 3 objekty, 5 objektů', K.t(k, { n: 3, '#': 3 }) === '3 objekty' && K.t(k, { n: 5, '#': 5 }) === '5 objektů');
  auf('ro', { [k]: '{{n}} de obiective', [`${k}#few`]: '{{n}} obiective' });
  check('Rumänisch: 0/7/19 obiective, 20/105 „de“', K.t(k, { n: 0, '#': 0 }) === '0 obiective' && K.t(k, { n: 7, '#': 7 }) === '7 obiective' && K.t(k, { n: 20, '#': 20 }) === '20 de obiective' && K.t(k, { n: 120, '#': 120 }) === '120 de obiective');
  auf('fr', { [k]: '{{n}} sites', [`${k}#one`]: '{{n}} site' });
  check('Französisch: 0 site (Einzahl), 2 sites', K.t(k, { n: 0, '#': 0 }) === '0 site' && K.t(k, { n: 2, '#': 2 }) === '2 sites');
  auf('pl', { [k]: '{{n}} obiektu' });
  check('Form fehlt → Grundtext', K.t(k, { n: 2, '#': 2 }) === '2 obiektu');
  auf('de');
  const echt = 'wd.einsatzDaten.objekte';
  check('Deutsch: Zählwert ohne jede Wirkung (gleich wie ohne)', K.t(echt, { n: 3, '#': 3 }) === K.t(echt, { n: 3 }) && K.t(echt, { n: 3, '#': 3 }) === '3 Objekte' && K.tDe(echt, { n: 0, '#': 0 }) === '0 Objekte');
  auf('en');
  check('Englisch: Grundtext (keine Formen)', K.t(echt, { n: 0, '#': 0 }) === '0 properties' || /^0 /.test(K.t(echt, { n: 0, '#': 0 })));
  auf('pl');
  check('echtes Wörterbuch Polnisch: wd.einsatzDaten.objekte 3/5', K.t(echt, { n: 3, '#': 3 }) === WB.pl[`${echt}#few`].replace('{{n}}', '3') && K.t(echt, { n: 5, '#': 5 }) === WB.pl[`${echt}#many`].replace('{{n}}', '5'));
  auf('de');
}

// ---------------------------------------------------------------------------------------------------------------- [Umbau]
console.log('\n[Umbau] Zählwert an jedem Mehrzahl-Zweig');
{
  // dazu neue Dateien mit Grund + Test, die $t benutzen (z. B. aussendienst/tourTexte.ts) — wie tools/i18n/umbau.mjs
  const dateien = [...MANIFEST.dateien, ...(MANIFEST.neu ?? []).filter((k) => k.grund && k.pruefung && existsSync(path.join(W, k.datei))).map((k) => k.datei)];
  const nochOffen = [];
  const gefunden = new Set();
  let stellen = 0;
  for (const rel of dateien) {
    const text = lies(rel);
    const r = mehrzahlMarkieren(text, rel);
    if (r.text !== text) nochOffen.push(rel);
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const lauf = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['$t', '$tj'].includes(n.expression.text) && ts.isStringLiteral(n.arguments[0]) && n.arguments[1] && ts.isObjectLiteralExpression(n.arguments[1]) && n.arguments[1].properties.some((p) => p.name?.getText(sf) === "'#'")) {
        gefunden.add(n.arguments[0].text);
        stellen++;
      }
      ts.forEachChild(n, lauf);
    };
    lauf(sf);
  }
  check('kein Zähl-Ternär ohne Zählwert im Mehrzahl-Zweig (Umbau erneut angewendet: nichts zu tun)', nochOffen.length === 0, nochOffen);
  const liste = new Set(MANIFEST.mehrzahl);
  check(`umbau.json „mehrzahl“ = alle Schlüssel mit Zählwert (${liste.size} Schlüssel, ${stellen} Stellen)`, liste.size >= 70 && [...gefunden].every((k) => liste.has(k)) && [...liste].every((k) => gefunden.has(k)), { fehlt: [...gefunden].filter((k) => !liste.has(k)), zuviel: [...liste].filter((k) => !gefunden.has(k)) });
  const pk = lies('src/lib/paddleKasse.ts');
  check('Beispiele: Abo-Laufzeit (auch verschachtelt n === 12), Rückblick, Foto-Zahl, Warnungen', /\$t\('rahmen\.lib\.paddleKasse\.fuerMonate', \{ n, '#': n \}\)/.test(pk) && /n === 12 \? \$t\('rahmen\.lib\.paddleKasse\.proJahr', \{ '#': n \}\)/.test(pk) && /\$t\('wd\.RueckblickHinweis\.einsaetze', \{ '#': r\.einsaetze \}\)/.test(lies('src/winterdex/RueckblickHinweis.tsx')) && /\$t\('wd\.report\.fotos', \{ gesamt, '#': gesamt \}\)/.test(lies('src/winterdex/report.ts')) && /\$t\('wd\.keinEinsatz\.amtlicheWarnungen', \{ '#': ws\.length \}\)/.test(lies('src/winterdex/keinEinsatz.ts')));
  check('Eins-Zweig ohne Zählwert (1 ist in allen Sprachen „one“)', /r\.einsaetze === 1 \? \$t\('wd\.RueckblickHinweis\.einsatz'\) :/.test(lies('src/winterdex/RueckblickHinweis.tsx')));
  // Mini-Fälle des Markierers
  const m = (src) => mehrzahlMarkieren(src, 'x.ts').text;
  check('Markierer: === 1 / !== 1 / > 1 / >= 2 / < 2; nichts bei Aufrufen, anderen Zahlen, Index-Vergleich ohne $t', m("a = n === 1 ? $t('a') : $t('b', { n });") === "a = n === 1 ? $t('a') : $t('b', { n, '#': n });" && m("a = x.length !== 1 ? $t('b') : $t('a');") === "a = x.length !== 1 ? $t('b', { '#': x.length }) : $t('a');" && m("a = n > 1 ? $t('b', {}) : '';") === "a = n > 1 ? $t('b', { '#': n }) : '';" && m("a = n >= 2 ? $t('b') : $t('a');") === "a = n >= 2 ? $t('b', { '#': n }) : $t('a');" && m("a = n < 2 ? $t('a') : $t('b');") === "a = n < 2 ? $t('a') : $t('b', { '#': n });" && m("a = f() === 1 ? $t('a') : $t('b');") === "a = f() === 1 ? $t('a') : $t('b');" && m("a = n === 2 ? $t('a') : $t('b');") === "a = n === 2 ? $t('a') : $t('b');" && m("a = i === 1 ? 'x' : 'y';") === "a = i === 1 ? 'x' : 'y';");
}

// ---------------------------------------------------------------------------------------------------------------- [ObjektDex, TourDex, CraftDex, DokuDex, KfzDex]
for (const [name, datei, M, mindestens] of [['ObjektDex', 'umbau-od.json', MANIFEST_OD, 10], ['TourDex', 'umbau-td.json', MANIFEST_TD, 3], ['CraftDex', 'umbau-cd.json', MANIFEST_CD, 2], ['DokuDex', 'umbau-dk.json', MANIFEST_DK, 2], ['KfzDex', 'umbau-kd.json', MANIFEST_KD, 10]]) {
  console.log(`\n[${name}] Zählwert-Schlüssel der ${name}-Dateien`);
  const gefunden = new Set();
  for (const rel of new Set([...M.dateien, ...M.rahmen])) {
    const text = lies(rel);
    const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const lauf = (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && ['$t', '$tj'].includes(n.expression.text) && ts.isStringLiteral(n.arguments[0]) && n.arguments[1] && ts.isObjectLiteralExpression(n.arguments[1])
        && n.arguments[1].properties.some((p) => p.name && ts.isStringLiteral(p.name) && p.name.text === '#')) gefunden.add(n.arguments[0].text);
      ts.forEachChild(n, lauf);
    };
    lauf(sf);
  }
  const od = new Set(M.mehrzahl);
  const fremd = new Set(MANIFEST.mehrzahl);
  check(`${datei} „mehrzahl“ = alle Schlüssel mit Zählwert in den ${name}-Dateien (${od.size})`, od.size >= mindestens && [...gefunden].every((k) => od.has(k) || fremd.has(k)) && [...od].every((k) => gefunden.has(k)),
    { fehlt: [...gefunden].filter((k) => !od.has(k) && !fremd.has(k)), zuviel: [...od].filter((k) => !gefunden.has(k)) });
}

// ---------------------------------------------------------------------------------------------------------------- [Wörterbuch]
console.log('\n[Wörterbuch] Formen');
{
  const enFormen = Object.keys(EIGEN.en).filter((k) => formSchluessel(k));
  check('Englisch ohne Formen (sonst erbten sie die übrigen Sprachen über das englische Grundwörterbuch)', enFormen.length === 0, enFormen.slice(0, 5));
  const liste = new Set([...MANIFEST.mehrzahl, ...MANIFEST_OD.mehrzahl, ...MANIFEST_TD.mehrzahl, ...MANIFEST_CD.mehrzahl, ...MANIFEST_DK.mehrzahl, ...MANIFEST_KD.mehrzahl]);
  const ph = (s) => [...String(s).matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1]).sort().join(',');
  const fehler = [];
  const stand = [];
  for (const s of SPRACHEN.filter((x) => x !== 'en')) {
    const noetig = noetigeFormen(s);
    for (const k of Object.keys(EIGEN[s])) {
      const f = formSchluessel(k);
      if (!f) continue;
      const [basis, form] = f;
      if (EIGEN[s][basis] === undefined) fehler.push(`${s} ${k}: kein eigener Grundtext`);
      if (!noetig.includes(form)) fehler.push(`${s} ${k}: Form „${form}“ braucht ${s} nicht`);
      if (!liste.has(basis)) fehler.push(`${s} ${k}: ${basis} ist kein Mehrzahl-Zweig`);
      if (ph(EIGEN[s][k]) !== ph(EIGEN[s][basis] ?? '')) fehler.push(`${s} ${k}: Platzhalter anders als der Grundtext`);
    }
    if (noetig.length) {
      const eigen = [...liste].filter((b) => EIGEN[s][b] !== undefined);
      const voll = eigen.filter((b) => noetig.every((c) => EIGEN[s][`${b}#${c}`] !== undefined));
      stand.push(`${s} ${voll.length}/${eigen.length}`);
    }
  }
  check('jede Form: eigener Grundtext, nötige Kategorie, Mehrzahl-Zweig, gleiche Platzhalter', fehler.length === 0, fehler.slice(0, 8));
  console.log(`  (Stand: Mehrzahl-Zweige mit eigenem Text und allen Formen — ${stand.join(', ')}; Rest kommt mit der Übersetzung)`);
}

// ---------------------------------------------------------------------------------------------------------------- [Endungen]
console.log('\n[Endungen] ganze Wörter statt „Foto{{w}}“ — Deutsch gleich');
{
  const hand = handLaden(W).filter((a) => a.test === 'tests/i18n-mehrzahl.test.mjs [Endungen]');
  check('4 Handänderungen (report, routeReport, keinEinsatz, schadenfallAkte)', hand.length === 4 && ['report.ts', 'routeReport.ts', 'keinEinsatz.ts', 'schadenfallAkte.ts'].every((f) => hand.some((a) => a.datei === `src/winterdex/${f}`)));
  // Warnungen: alte Endung und neue Wörter gleich für jede Anzahl
  const alt = (n, vor) => `${vor}${n > 1 ? 'en' : ''}`;
  const neuW = (n) => (n > 1 ? K.t('wd.keinEinsatz.amtlicheWarnungen', { '#': n }) : K.t('wd.keinEinsatz.amtlicheWarnung'));
  const neuA = (n) => (n > 1 ? K.t('wd.schadenfallAkte.zumZeitpunktGueltigeAmtliche', { '#': n }) : K.t('wd.schadenfallAkte.zumZeitpunktGueltigeAmtliche2'));
  check('„Amtliche Warnung(en)“ und „Zum Zeitpunkt gültige amtliche Warnung(en)“ für 1–5 gleich', [1, 2, 3, 4, 5].every((n) => neuW(n) === alt(n, 'Amtliche Warnung') && neuA(n) === alt(n, 'Zum Zeitpunkt gültige amtliche Warnung')));
  const ke = hand.find((a) => a.datei === 'src/winterdex/keinEinsatz.ts');
  const sa = hand.find((a) => a.datei === 'src/winterdex/schadenfallAkte.ts');
  check('… und genau diese Ersetzung im Code (Rest der Zeile unverändert)', ke?.ersetzen?.[0]?.[0].endsWith(": ${ws") && ke.ersetzen[0][1] === "      `${ws.length > 1 ? 'Amtliche Warnungen' : 'Amtliche Warnung'}: ${ws" && sa?.ersetzen?.[0]?.[1].includes("${z.length > 1 ? 'Zum Zeitpunkt gültige amtliche Warnungen' : 'Zum Zeitpunkt gültige amtliche Warnung'}: ${z.map("));
  // Foto-Zahl im Nachweis und im Fahrt-PDF: echte Ausgabe
  const REP = await web('src/winterdex/report.ts');
  const RR = await web('src/winterdex/routeReport.ts');
  const D = await web('src/winterdex/einsatz/demoFahrt.ts');
  const org = { id: 'o', name: 'Bauhof', land: 'AT', address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z' };
  const prop = { id: 'p1', org_id: 'o', name: 'Rathaus', address: 'Hauptplatz 1', lat: 47.07, lng: 15.44, customer_name: null, customer_contact: null, areas: null, duty_times: {}, notes: null, active: true, created_at: '2026-11-01T00:00:00Z' };
  const op = (id, photo_total) => ({ id, org_id: 'o', property_id: 'p1', started_at: '2026-11-26T04:50:00Z', ended_at: '2026-11-26T05:20:00Z', lat: 47.07, lng: 15.44, gps_accuracy_m: 10, gps_at: '2026-11-26T04:50:00Z', gps_dist_m: 5, action: 'cleared', grit_material: null, grit_amount: null, weather: null, notes: null, performed_by: null, performer_name: 'A', ausfuehrung: 'hand', zustand: null, canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-11-26T05:21:00Z', received_at: '2026-11-26T05:21:00Z', entry_hash: 'a'.repeat(64), photo_urls: [], photo_total, nachgetragen: false });
  const html = REP.buildReportHtml(org, prop, [op('e1', 1), op('e2', 3)], 'November 2026');
  const zelle = (n) => `${n} Foto${n === 1 ? '' : 's'}<div data-foto-satz="e${n === 1 ? 1 : 2}" data-drin="0" style="font-size:10px;color:#B91C1C;font-weight:700">in diesem Bericht nicht enthalten — weiterhin beim Einsatz gespeichert</div>`;
  check('Nachweis: „1 Foto“ / „3 Fotos“ mit Hinweis wie bisher', html.includes(zelle(1)) && html.includes(zelle(3)));
  const satz = (n) => `<div class="warn small" data-foto-satz="${run.id}" data-drin="0">${n} Foto${n === 1 ? '' : 's'} zu dieser Fahrt gespeichert, davon 0 in diesem Bericht — die übrigen sind weiterhin bei der Fahrt gespeichert (App/Dashboard).</div>`;
  const run = D.demoRun('demo-frei');
  check('Fahrt-PDF: Foto-Hinweis 1/3 wie bisher', RR.buildRunHtml(org, { ...run, photo_urls: [], photo_total: 1 }, 'Europe/Vienna', {}).includes(satz(1)) && RR.buildRunHtml(org, { ...run, photo_urls: [], photo_total: 3 }, 'Europe/Vienna', {}).includes(satz(3)));
  auf('en');
  const en = REP.buildReportHtml({ ...org, berichtssprache: 'en' }, prop, [op('e1', 1), op('e2', 3)], 'November 2026');
  check('Englisch: „1 photo“ / „3 photos“ (vorher „Official warningen“-Muster)', /\b1 photo</.test(en) && /\b3 photos</.test(en), en.match(/\d photos?[^<]{0,5}</g));
  auf('de');
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
