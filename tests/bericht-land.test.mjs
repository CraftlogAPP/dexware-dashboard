// Prüfberichte der acht Prüf-Apps: Jeder Bericht nennt nur Vorschriften aus dem Land des Betriebs (src/pruefen/berichtLand.ts).
// Vorher standen deutsche Quellen (DGUV, ASR, TRBS, DIN …) auch in Berichten für Österreich und die Schweiz.
//   [1] AT/CH: eigener Rechtssatz, nichts aus einem anderen Land
//   [2] DE: Wortlaut in Tabelle und Prüfart unverändert, Rechtssatz wie in den Apps (dort am 19.11.2026 berichtigt)
//   [3] Andere Länder: Rechtssatz aus src/<app>/recht.ts in der Sprache des Landes, Hinweis fett darunter; Land ohne Rechtssatz:
//       neutraler Satz, kein „undefined“, keine Vorschrift aus DE/AT/CH
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/bericht-land.test.mjs
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = process.env.BERICHT_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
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

const EIGEN = {
  DE: /DGUV|BetrSichV|TRBS|ASR A|ArbSchG|DIN |(?<!A)BGB/,
  AT: /ASchG|AStV|AM-VO|BauV|PSA-V\b|ÖNORM|TRVB|ABGB/,
  CH: /VUV|EKAS|Suva|SN EN|BauAV|VKF|BFU|Art\. ?\d/,
};
const NEUTRAL = 'Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers.';
const DE_FEST = {
  spieldex: ['(Checkliste angelehnt an DIN EN 1176-7)'],
  regaldex: ['(Checkliste angelehnt an DIN EN 15635)'],
  leiterdex: ['(Checkliste angelehnt an DGUV-I 208-016)'],
  toredex: ['(Checkliste angelehnt an ASR A1.7 / DGUV I 208-022)', '<td>Sachkundigen-Prüfung (ASR A1.7)</td>', '— Sachkundigen-Prüfung (ASR A1.7)</h3>'],
  hebedex: ['(Ablegekriterien DGUV I 209-013)'],
  feuerdex: ['(Checkliste angelehnt an ASR A2.2 / DIN 14406-4)', '<td>Sachkundigen-Prüfung (DIN 14406-4)</td>', '— Sachkundigen-Prüfung (DIN 14406-4)</h3>', 'Druckprüffristen (BetrSichV)'],
  geruestdex: ['(Checkliste angelehnt an TRBS 2121-1)'],
  gurtdex: ['(Checkliste angelehnt an DGUV R 112-198 / EN 365)', '<td>Sachkundigen-Prüfung</td>', '— Sachkundigen-Prüfung</h3>'],
};

/** Bericht mit je einer Prüfung pro Prüfart: alle Checklisten-Punkte bemängelt, ein Foto (Anhang). */
export async function bericht(app, land) {
  const { buildReportHtml } = await web(`src/${app}/report.ts`);
  const T = await web(`src/${app}/types.ts`);
  const checklist = Object.fromEntries((T.CHECKLIST ?? []).map((c) => [c.id, 'defect']));
  const org = { id: 'o', name: 'Muster GmbH', land, address: 'Musterweg 1', created_at: '2026-01-01T08:00:00Z' };
  const ort = { id: 's', name: 'Standort 1', address: 'Musterweg 1', operator_name: null };
  const pruefungen = Object.keys(T.INSPECTION_LABELS).map((type, n) => ({
    id: `i${n}`, type, checklist, started_at: '2026-12-01T08:00:00Z', finished_at: '2026-12-01T08:20:00Z', canceled: false,
    notes: null, inspector_name: 'Max Muster', photo_urls: ['https://beispiel.supabase.co/storage/v1/foto.jpg'],
  }));
  return buildReportHtml(org, ort, pruefungen, [], [], 'Dezember 2026');
}
const satz = (html) => (html.match(/<div class="legal">([^]*?)<\/div>/) ?? [])[1] ?? '';
const stelle = (html, muster) => html.match(new RegExp(`.{0,50}(?:${muster.source}).{0,50}`))?.[0];

for (const app of Object.keys(DE_FEST)) {
  console.log(app);
  for (const land of ['AT', 'CH']) {
    const html = await bericht(app, land);
    check(`${land}: eigener Rechtssatz`, satz(html).startsWith('Grundlage: ') && EIGEN[land].test(satz(html)), satz(html));
    for (const fremd of ['DE', 'AT', 'CH'].filter((x) => x !== land)) check(`${land}: keine Vorschrift aus ${fremd}`, !stelle(html, EIGEN[fremd]), stelle(html, EIGEN[fremd]));
  }
  const de = await bericht(app, 'DE');
  check('DE: Wortlaut unverändert', DE_FEST[app].every((x) => de.includes(x)), DE_FEST[app].find((x) => !de.includes(x)));
  check('DE: eigener Rechtssatz, nichts aus AT/CH', satz(de).startsWith('Grundlage: ') && !stelle(de, EIGEN.AT) && !stelle(de, EIGEN.CH), stelle(de, EIGEN.AT) ?? stelle(de, EIGEN.CH));
  check('DE: keine zurückgezogene DGUV Regel 108-007', !de.includes('108-007'));
  for (const land of ['LU', 'XX', undefined]) {
    const html = await bericht(app, land);
    check(`${land ?? 'ohne Land'}: neutraler Satz, kein „undefined“`, satz(html) === NEUTRAL && !html.includes('undefined'), satz(html));
  }
  const { RECHT } = await web(`src/${app}/recht.ts`);
  const e = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  for (const land of Object.keys(RECHT).filter((l) => RECHT[l].satz)) {
    const html = await bericht(app, land);
    const { satz: s, hinweis: h } = RECHT[land];
    const soll = [...Object.entries(s).map(([l, t]) => `<span lang="${l}">${e(t)}</span>`), ...Object.entries(h ?? {}).map(([l, t]) => `<span lang="${l}"><b>${e(t)}</b></span>`)].join('<br />');
    check(`${land}: Rechtssatz des Landes${h ? ' mit Hinweis' : ''}, Wort für Wort`, satz(html) === soll && !html.includes('undefined'), satz(html));
    const rest = html.replace(satz(html), '');
    const fund = Object.values(EIGEN).map((m) => stelle(rest, m)).find(Boolean) ?? stelle(satz(html), /DGUV|BetrSichV|ASchG|EKAS/);
    check(`${land}: keine Vorschrift aus DE/AT/CH`, !fund, fund);
  }
}
console.log('pruefdex');
{
  const { buildReportHtml } = await web('src/pruefdex/report.ts');
  const { LEGAL_BASIS } = await web('src/pruefdex/types.ts');
  const { RECHT } = await web('src/pruefdex/recht.ts');
  const liste = (land) => buildReportHtml({ id: 'o', name: 'Muster GmbH', address: null, ...(land === undefined ? {} : { land }) }, null, []);
  const alt = liste(undefined);
  check('ohne Land, DE, AT, CH: Liste unverändert', [null, 'DE', 'AT', 'CH'].every((l) => liste(l) === alt) && satz(alt) === LEGAL_BASIS && alt.includes('<h1>DGUV-V3-Prüfliste</h1>'));
  check('anderes Land: ohne DGUV, Rechtssatz des Landes', !/DGUV|BetrSichV/.test(liste('FR')) && satz(liste('FR')).includes('lang="fr"') && liste('FR').includes('<h1>Prüfliste</h1>'), satz(liste('FR')));
  check('Belgien: beide Fassungen', Object.keys(RECHT.BE.satz).every((l) => satz(liste('BE')).includes(`lang="${l}"`)) && Object.keys(RECHT.BE.satz).length === 2);
  check('Land ohne Rechtssatz: neutral', satz(liste('LU')) === NEUTRAL && satz(liste('XX')) === NEUTRAL);
}
console.log(`\n${ok} ok, ${bad} Fehler`);
process.exitCode = bad ? 1 : 0;
