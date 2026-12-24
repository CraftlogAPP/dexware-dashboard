// Prüfberichte im Dashboard sagen dasselbe wie das PDF der App (src/<app>/berichtTexte.ts): Vorschriften neben dem Zeitraum,
// Spaltenkopf, Name der Prüfart, Fußzeile (wer prüft, was aufzubewahren ist).
//   [1] Der Bericht zeigt die Worte seines Landes, in Tabelle und Fotoanhang, ohne Platzhalter
//   [2] „append-only“ steht in keinem Bericht mehr
//   [3] Mit GURTDEX_REPO, LEITERDEX_REPO … =<Ordner der App>: jedes Stück steht wörtlich in der App
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/bericht-wie-app.test.mjs
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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
const web = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
let ok = 0;
let bad = 0;
const check = (name, cond, detail) => {
  if (cond) ok++;
  else bad++;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `  → ${detail}`}`);
};
const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Je eine Prüfung pro Prüfart mit Foto, damit Tabelle und Anhang den Namen zeigen. */
async function bericht(app, land) {
  const { buildReportHtml } = await web(`src/${app}/report.ts`);
  const T = await web(`src/${app}/types.ts`);
  const pruefungen = Object.keys(T.INSPECTION_LABELS).map((type, n) => ({
    id: `i${n}`, type, checklist: {}, started_at: '2026-12-01T08:00:00Z', finished_at: '2026-12-01T08:20:00Z', canceled: false,
    notes: null, inspector_name: 'Max Muster', photo_urls: ['https://beispiel.supabase.co/storage/v1/foto.jpg'],
  }));
  const org = { id: 'o', name: 'Muster GmbH', land, address: null, created_at: '2026-01-01T08:00:00Z' };
  return buildReportHtml(org, { id: 's', name: 'Standort 1', address: 'Musterweg 1', operator_name: null }, pruefungen, [], [], 'Dezember 2026');
}

const APPS = ['gurtdex', 'leiterdex', 'regaldex', 'geruestdex', 'toredex', 'hebedex', 'feuerdex'];
for (const app of APPS) {
  console.log(app);
  const { BERICHT_TEXTE: B } = await web(`src/${app}/berichtTexte.ts`);
  const { RECHT } = await web(`src/${app}/recht.ts`);
  for (const land of ['DE', 'AT', 'CH', 'LI', 'FR', 'BE', 'GB', 'LU', undefined]) {
    const html = await bericht(app, land);
    const w = B[land] ?? B.sonst;
    const name = land ?? 'ohne Land';
    const kopf = B[land] ? w.kopf : (RECHT[land]?.kopf ?? '');
    const teile = typeof kopf === 'string' ? [kopf] : Object.values(kopf);
    check(`${name}: Vorschriften neben dem Zeitraum`, html.includes(`Zeitraum: Dezember 2026${teile.map(e).join('')} · `), html.match(/Zeitraum:.{0,120}/)?.[0]);
    check(`${name}: Spaltenkopf`, html.includes(`<th>${e(w.spalte)}</th>`), w.spalte);
    for (const [art, wort] of Object.entries(w.arten)) check(`${name}: Prüfart ${art} in Tabelle und Fotoanhang`, html.includes(`<td>${e(wort)}</td>`) && html.includes(`— ${e(wort)}</h3>`), wort);
    const [vor, nach] = w.fuss.split('{{jetzt}}').map(e);
    check(`${name}: Fußzeile mit Zeitpunkt`, html.includes(`<span>${vor}`) && html.includes(`${nach}</span>`) && vor !== undefined && nach !== undefined);
    check(`${name}: kein Platzhalter, kein „undefined“`, !/\{\{|undefined/.test(html), html.match(/.{0,40}(?:\{\{|undefined).{0,40}/)?.[0]);
    if (app === 'regaldex') check(`${name}: Ampel mit der Norm des Landes`, html.includes(`Ampelverfahren nach ${w.spalte.match(/an (.*)\)$/)[1]}: Grün — `));
  }
  check('alle Prüfarten benannt', (await web(`src/${app}/types.ts`)) && ['DE', 'AT', 'CH', 'sonst'].every((l) => Object.keys(B[l].arten).join() === Object.keys(B.DE.arten).join()));

  const ordner = process.env[`${app.toUpperCase()}_REPO`];
  if (!ordner) continue;
  const lies = (d) => (existsSync(d) ? readFileSync(d, 'utf8').replace(/\r\n/g, '\n') : '');
  const src = path.join(ordner, 'mobile/src');
  const deutsch = readdirSync(path.join(src, 'i18n/de')).filter((d) => d.endsWith('.ts')).map((d) => lies(path.join(src, 'i18n/de', d)));
  const quelle = [lies(path.join(src, 'types.ts')), lies(path.join(src, 'pdf/report.ts')), ...deutsch].join('\n').replace(/\\'/g, "'");
  const kennt = (s) => quelle.includes(`'${s}'`) || quelle.includes(`"${s}"`) || quelle.includes(`\`${s}\``);
  // Vorlagen der App („Ergebnis ({{checkliste}})“, Fußzeile aus mehreren Sätzen) als Muster
  const vorlagen = [...quelle.matchAll(/'pdf\.[^']+':\s*(['"])(.+?)\1,\n/g)].map((m) => m[2]);
  const muster = (v) => new RegExp(`^${v.split(/\{\{\w+\}\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}(?: |$)`);
  for (const l of ['DE', 'AT', 'CH', 'sonst']) {
    const w = B[l];
    if (w.kopf) check(`${l}: Vorschriften wie in der App`, kennt(w.kopf) || kennt(w.kopf.slice(3)), w.kopf);
    for (const wort of Object.values(w.arten)) check(`${l}: „${wort}“ wie in der App`, kennt(wort), wort);
    const spalte = vorlagen.filter((v) => /^Ergebnis/.test(v)).map((v) => w.spalte.match(muster(v))).find((m) => m && m[0].trim() === w.spalte && (m.length === 1 || kennt(m[1])));
    check(`${l}: Spaltenkopf wie in der App`, kennt(w.spalte) || !!spalte, w.spalte);
    let rest = w.fuss;
    for (let n = 0; rest && n < 8; n++) {
      const treffer = vorlagen.map((v) => rest.match(muster(v))).filter((m) => m && (m.length === 1 || m.slice(1).every((x) => x === '{{jetzt}}' || kennt(x) || kennt(x.replace(/^eine /, ''))))).sort((a, b) => b[0].length - a[0].length)[0];
      if (!treffer) break;
      rest = rest.slice(treffer[0].length);
    }
    check(`${l}: Fußzeile Satz für Satz wie in der App`, rest === '', rest);
  }
}

console.log('alle Berichte');
for (const d of readdirSync(path.join(ROOT, 'src')).filter((d) => existsSync(path.join(ROOT, `src/${d}/report.ts`)))) {
  const zeilen = readFileSync(path.join(ROOT, `src/${d}/report.ts`), 'utf8').split('\n').filter((z) => /append-only/i.test(z) && !/^\s*(?:\/\/|\*|\/\*)/.test(z));
  check(`${d}: ohne „append-only“`, zeilen.length === 0, zeilen[0]);
}
console.log(`\n${ok} ok, ${bad} Fehler`);
process.exitCode = bad ? 1 : 0;
