// Prüfberichte der acht Prüf-Apps: Jeder Bericht nennt nur Vorschriften aus dem Land des Betriebs (src/pruefen/berichtLand.ts).
// Vorher standen deutsche Quellen (DGUV, ASR, TRBS, DIN …) auch in Berichten für Österreich und die Schweiz.
//   [1] AT/CH: eigener Rechtssatz, nichts aus einem anderen Land
//   [2] DE: Wortlaut in Tabelle und Prüfart unverändert, Rechtssatz wie in den Apps (dort am 19.11.2026 berichtigt)
//   [3] Andere Länder: Rechtssatz aus src/<app>/recht.ts in der Sprache des Landes, Hinweis fett darunter; Land ohne Rechtssatz:
//       neutraler Satz, kein „undefined“, keine Vorschrift aus DE/AT/CH
//   [4] Österreich: Angaben, die der Nachweis dort braucht (GurtDex Prüfstelle mit Anschrift, HebeDex Hebezeuge), nur dort
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/bericht-land.test.mjs
//   Mit GURTDEX_REPO / HEBEDEX_REPO=<Ordner der App> zusätzlich: wortgleich mit der App
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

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
  spieldex: ['(Checkliste DIN EN 1176-7)'],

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
/** GerüstDex: Angaben, die Großbritannien und Irland im Bericht verlangen (Schedule 7 bzw. Schedule 5). */
async function geruestPflicht() {
  const { buildReportHtml } = await web('src/geruestdex/report.ts');
  const { GERUESTDEX_VOR_ORT } = await web('src/geruestdex/vorOrt.ts');
  const mangel = (x) => ({ id: 'm', site_id: 's', inspection_id: null, title: 'Belag <lose>', description: null, severity: 'red', scaffold_id: 'g', scaffold_blocked: false, status: 'open', reporter_name: 'Max', resolver_name: null, resolution_note: null, resolved_at: null, created_at: '2026-12-02T08:00:00Z', photo_urls: [], resolution_photo_urls: [], ...x });
  const ort = { id: 's', name: 'Baustelle', address: 'Weg 1', operator_name: 'Bau & Co', operator_contact: 'High Street 1, Leeds' };
  const geruest = [{ id: 'g', name: 'Gerüst Nord', category: 'Fassade', load_class: null, width_class: null, erected_at: null, erected_by: null, retired: false }];
  const html = (land, damages = [], offen, site = ort) => buildReportHtml({ id: 'o', name: 'Muster', land, address: null }, site, [], damages, geruest, 'Dezember 2026', true, undefined, offen);
  const ALLE = ['Auftraggeber (Name und Anschrift): Bau &amp; Co, High Street 1, Leeds</div>', '<th>Geprüft von (Name, Funktion)</th>', '<h2>Weitere nötige Maßnahmen</h2>'];
  for (const land of ['GB', 'IE']) {
    check(`${land}: Auftraggeber mit Anschrift, Funktion, Maßnahmen`, ALLE.every((x) => html(land).includes(x)), ALLE.find((x) => !html(land).includes(x)));
    check(`${land}: nichts offen → „Keine“`, html(land, [mangel({ status: 'resolved' })]).includes('Keine. Es ist kein offener Mangel erfasst.'));
    check(`${land}: offener Mangel mit Ort`, html(land, [mangel({})]).includes('<li>Gerüst Nord: Belag &lt;lose&gt; — Mangel beheben</li>'));
    const alt = html(land, [], [mangel({ scaffold_id: null, scaffold_blocked: true })]);
    check(`${land}: offener Mangel von vor dem Zeitraum, gesperrt`, alt.includes('<li>Baustelle allgemein: Belag &lt;lose&gt; — Mangel beheben, Bereich bis dahin gesperrt lassen</li>') && !alt.includes('Mängel im Zeitraum'));
    check(`${land}: Auftraggeber fehlt → Strich`, html(land, [], [], { ...ort, operator_name: null, operator_contact: ' ' }).includes('Auftraggeber (Name und Anschrift): —</div>'));
    check(`${land}: „Vor Ort“ fragt nach der Funktion`, GERUESTDEX_VOR_ORT.landRecht.prueferAngabe(land)?.label.startsWith('Funktion und Qualifikation'));
  }
  for (const land of ['DE', 'AT', 'CH', 'FI', undefined]) {
    const h = html(land, [mangel({})], [mangel({})]);
    check(`${land}: ohne diese Angaben, Auftraggeber wie bisher`, !ALLE.slice(1).some((x) => h.includes(x)) && h.includes('<div class="meta">Auftraggeber/Bauherr: Bau &amp; Co</div>') && h.includes('<th>Geprüft von</th>') && GERUESTDEX_VOR_ORT.landRecht.prueferAngabe(land ?? null) === null);
  }
}
/** [4] */
async function oesterreich() {
  const app = (name, datei, muster) => {
    const ordner = process.env[`${name}_REPO`];
    return ordner ? readFileSync(path.join(ordner, 'mobile/src', datei), 'utf8').match(muster)?.[1] : null;
  };
  const ANSCHRIFT = '<b>Anschrift der prüfenden Person bzw. Prüfstelle</b> (Prüfbefund nach § 14 Abs. 7 PSA-V): ______________________________';
  for (const land of ['AT', 'DE', 'CH', 'LI', undefined]) {
    const h = await bericht('gurtdex', land);
    check(`GurtDex ${land ?? 'ohne Land'}: Prüfstelle und Anschrift ${land === 'AT' ? 'stehen da' : 'nur in Österreich'}`, land === 'AT' ? h.includes('<div class="meta">Prüfstelle: <b>Muster GmbH</b> · Musterweg 1</div>') && h.includes(`<div class="meta">${ANSCHRIFT}</div>`) : h.includes('<div class="meta"><b>Muster GmbH</b> · Musterweg 1</div>') && !h.includes('Prüfstelle'));
  }
  const zeile = app('GURTDEX', 'pdf/report.ts', /const ANSCHRIFT_AT = '<div>(.*)<\/div>'/);
  if (zeile) check('GurtDex: wie in der App', zeile === ANSCHRIFT, zeile);

  const { AT_HEBEZEUG_HINWEIS } = await web('src/hebedex/types.ts');
  const { HEBEDEX_VOR_ORT } = await web('src/hebedex/vorOrt.ts');
  const { buildReportHtml } = await web('src/hebedex/report.ts');
  const teil = (kind) => ({ id: 't', site_id: 's', name: 'KZ-001', kind, color: null, wll_kg: 1000, length_m: null, nominal_mm: null, rope_kind: null, build_year: null, retired: false, created_at: '2026-01-01T08:00:00Z' });
  const h = (land, kind) => buildReportHtml({ id: 'o', name: 'Muster GmbH', land, address: null }, { id: 's', name: 'Halle', address: 'Weg 1', operator_name: null }, [], [], [teil(kind)], 'Dezember 2026');
  check('HebeDex AT mit Hebezeug: Hinweis direkt nach dem Rechtssatz', satz(h('AT', 'hoist')).endsWith(`Ablegekriterien nach Herstellerangaben. ${AT_HEBEZEUG_HINWEIS}`), satz(h('AT', 'hoist')));
  check('… nicht ohne Hebezeug und nicht in anderen Ländern', ![h('AT', 'chain'), h('DE', 'hoist'), h('CH', 'hoist'), h('GB', 'hoist'), h(undefined, 'hoist')].some((x) => x.includes('Hebezeuge (z. B.')));
  const vor = (land, art, kind) => HEBEDEX_VOR_ORT.kindNote({ kind }, art, land);
  check('… auch vor Ort bei der wiederkehrenden Prüfung', vor('AT', 'expert', 'hoist') === AT_HEBEZEUG_HINWEIS && [['AT', 'visual', 'hoist'], ['AT', 'expert', 'chain'], ['DE', 'expert', 'hoist'], ['CH', 'expert', 'hoist'], [null, 'expert', 'hoist']].every((x) => vor(...x) === null));
  const text = app('HEBEDEX', 'types.ts', /AT_HEBEZEUG_HINWEIS =\s*'([^']+)'/);
  if (text) check('HebeDex: wie in der App', text === AT_HEBEZEUG_HINWEIS, text);
}
const satz = (html) => (html.match(/<div class="legal">([^]*?)<\/div>/) ?? [])[1] ?? '';
const stelle = (html, muster) => html.match(new RegExp(`.{0,50}(?:${muster.source}).{0,50}`))?.[0];

for (const app of Object.keys(DE_FEST)) {
  console.log(app);
  for (const land of ['AT', 'CH']) {
    const html = await bericht(app, land);
    if (DE_FEST[app].some((x) => x.startsWith('<td>Sachkundigen-Prüfung'))) check(`${land}: Name der Prüfart wie bisher, ohne die deutsche Vorschrift`, html.includes('<td>Sachkundigen-Prüfung</td>') && html.includes('— Sachkundigen-Prüfung</h3>'));
    check(`${land}: eigener Rechtssatz`, satz(html).startsWith('Grundlage: ') && EIGEN[land].test(satz(html)), satz(html));
    for (const fremd of ['DE', 'AT', 'CH'].filter((x) => x !== land)) check(`${land}: keine Vorschrift aus ${fremd}`, !stelle(html, EIGEN[fremd]), stelle(html, EIGEN[fremd]));
  }
  const de = await bericht(app, 'DE');
  if (app === 'feuerdex') {
    const [at, ch] = [await bericht(app, 'AT'), await bericht(app, 'CH')];
    check('AT, CH: Druckprüfung neutral, DE weiter „Druckprüffristen (BetrSichV)“', [at, ch].every((h) => h.includes('Druckprüfung des Behälters') && !h.includes('Druckprüffristen')) && !de.includes('Druckprüfung des Behälters'));
  }
  check('DE: Wortlaut unverändert', DE_FEST[app].every((x) => de.includes(x)), DE_FEST[app].find((x) => !de.includes(x)));
  check('DE: eigener Rechtssatz, nichts aus AT/CH', satz(de).startsWith('Grundlage: ') && !stelle(de, EIGEN.AT) && !stelle(de, EIGEN.CH), stelle(de, EIGEN.AT) ?? stelle(de, EIGEN.CH));
  check('DE: keine zurückgezogene DGUV Regel 108-007', !de.includes('108-007'));
  if (existsSync(path.join(ROOT, `src/${app}/recht.ts`))) {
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
    continue;
  }
  const fr = await bericht(app, 'FR');
  check('anderes Land: neutraler Satz, kein „undefined“', satz(fr) === NEUTRAL && !fr.includes('undefined'), satz(fr));
  const fund = Object.values(EIGEN).map((m) => stelle(fr, m)).find(Boolean);
  check('anderes Land: keine Vorschrift aus DE/AT/CH', !fund, fund);
}
/** SpielDex: Norm im Spaltenkopf je Land; Hinweise und Rechtssätze Wort für Wort wie in der App (SPIELDEX_REPO) */
async function spieldex() {
  for (const [land, norm] of [['DE', 'DIN EN 1176-7'], ['AT', 'ÖNORM EN 1176-7'], ['CH', 'SN EN 1176-7'], ['FR', 'EN 1176-7'], [undefined, 'EN 1176-7']])
    check(`SpielDex ${land ?? 'ohne Land'}: Spaltenkopf „Checkliste ${norm}“`, (await bericht('spieldex', land)).includes(`<th>Ergebnis (Checkliste ${norm})</th>`));
  const ordner = process.env.SPIELDEX_REPO;
  if (!ordner) return;
  const { INSPECTION_HINTS, LEGAL_BASIS } = await web('src/spieldex/types.ts');
  const app = ['pdf/report.ts', 'types.ts', 'i18n/de/typen.ts'].map((f) => path.join(ordner, 'mobile/src', f)).filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('');
  for (const [name, text] of [...Object.entries(INSPECTION_HINTS), ...Object.entries(LEGAL_BASIS)]) check(`SpielDex ${name}: wie in der App`, app.includes(`'${text}'`), text);
}
console.log('Österreich: gurtdex, hebedex');
await oesterreich();
console.log('spieldex: Norm je Land');
await spieldex();
console.log('geruestdex: Pflichtangaben');
await geruestPflicht();
console.log(`\n${ok} ok, ${bad} Fehler`);
process.exitCode = bad ? 1 : 0;
