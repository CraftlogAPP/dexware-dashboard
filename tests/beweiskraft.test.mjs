// Prüft das Beweiskraft-Paket im Dashboard (NACHTRAG-BEWEISKRAFT-2026-12-11 der WinterDex-Datenbank):
//   • „Zustand vor Ort“ (trocken · nass · Reif/Glätte · Schnee · Eisregen): nur bekannte Werte, im Einsatz-PDF, im
//     Fahrt-Nachweis, im Fahrtenbuch und in der Einsatz-Ansicht — ohne Angabe bleibt alles wie bisher
//   • Hinweis auf die öffentliche Prüfseite (winterdex.dexware.app/pruefen) im Prüf-Hinweis beider Berichte,
//     QR-Code mit dem Prüfcode im Fahrt-Nachweis (Code hinter „#“)
//   • Spalte „zustand“ nur laden, wenn die Datenbank sie hat (wie „nachgetragen“/„ausfuehrung“)
//   • Wortwahl: keine Absolutversprechen
//
//   Aufruf:  node tests/beweiskraft.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(extra).slice(0, 400)}`);
};

const T = await web('src/winterdex/types.ts');
const P = await web('src/winterdex/pruefen.ts');
const REP = await web('src/winterdex/report.ts');
const RR = await web('src/winterdex/routeReport.ts');
const D = await web('src/winterdex/einsatz/demoFahrt.ts');
const TZ = 'Europe/Vienna';
const orgAT = { id: 'o', name: 'Bauhof Musterstadt', land: 'AT', address: 'Hauptplatz 1', created_at: '2026-11-01T00:00:00Z' };
const prop = { id: 'p1', org_id: 'o', name: 'Rathaus', address: 'Hauptplatz 1', lat: 47.07, lng: 15.44, customer_name: null, customer_contact: null, areas: null, duty_times: {}, notes: null, active: true, created_at: '2026-11-01T00:00:00Z' };
const op = (id, extra = {}) => ({
  id, org_id: 'o', property_id: 'p1', started_at: '2026-11-26T04:50:00Z', ended_at: '2026-11-26T05:20:00Z', lat: 47.07, lng: 15.44, gps_accuracy_m: 8, gps_at: '2026-11-26T04:50:00Z',
  action: 'cleared_gritted', grit_material: 'Splitt', grit_amount: null, weather: { temp_c: -2.2 }, notes: null, performed_by: null, performer_name: 'Fahrer 1',
  canceled: false, cancel_reason: null, canceled_at: null, created_at: '2026-11-26T05:21:00Z', entry_hash: 'a'.repeat(64), photo_urls: [], ...extra,
});

// ---------------------------------------------------------------------------------------------------------------- [1]
console.log('\n[1] Zustand vor Ort: Werte wie App und Datenbank');
check('fünf Werte in fester Reihenfolge', JSON.stringify(T.ZUSTAENDE) === JSON.stringify(['trocken', 'nass', 'glaette', 'schnee', 'eisregen']));
check('Beschriftung wie in der App', T.zustandText('glaette') === 'Reif/Glätte' && T.zustandText('eisregen') === 'Eisregen' && T.zustandText('trocken') === 'Trocken');
check('unbekannt / leer / null → nicht angegeben', T.zustandText('matsch') === '' && T.zustandText('') === '' && T.zustandText(null) === '' && T.leseZustand(undefined) === null);
{
  // Gegenprobe mit der Prüfregel im Server-Nachtrag, falls die WinterDex-Arbeitskopie daneben liegt
  let sql = null;
  for (const p of [process.env.WINTERDEX_DIR, path.join(here, '../../WinterDex')].filter(Boolean)) {
    try {
      sql = readFileSync(path.join(p, 'supabase/NACHTRAG-BEWEISKRAFT-2026-12-11.sql'), 'utf8');
      break;
    } catch {
      /* nächste */
    }
  }
  if (!sql) console.log('  (übersprungen: WinterDex-Arbeitskopie ohne NACHTRAG-BEWEISKRAFT)');
  else check('… dieselben Werte wie die Prüfregel der Datenbank', T.ZUSTAENDE.every((z) => sql.includes(`'${z}'`)));
}

// ---------------------------------------------------------------------------------------------------------------- [2]
console.log('\n[2] Einsatz-Nachweis (PDF)');
{
  const html = REP.buildReportHtml(orgAT, prop, [op('e1', { zustand: 'glaette' }), op('e2', { started_at: '2026-11-26T05:30:00Z' }), op('e3', { zustand: 'matsch<b>' })], 'November 2026');
  check('Zustand steht in der Maßnahme-Zelle', html.includes('Zustand vor Ort: Reif/Glätte'));
  check('genau einmal (ohne Angabe / unbekannter Wert: keine Zeile)', (html.match(/Zustand vor Ort: /g) ?? []).length === 1);
  check('unbekannter Wert landet nie roh im Bericht', !html.includes('matsch'));
  check('Prüf-Hinweis nennt die Prüfseite', html.includes(`<b>${T.PRUEF_SEITE}</b>`) && T.PRUEF_SEITE === 'winterdex.dexware.app/pruefen');
  check('… und die Foto-Prüfsumme bei neueren Einträgen', html.includes('Prüfsumme (SHA-256) jedes Fotos'));
  check('… Zustand als Beobachtung, freiwillig (keine Bewertung)', html.includes('Beobachtung der ausführenden Person'));
  check('kein „Prüfung auf Anfrage“ per Mail', !/Prüfung auf Anfrage|support@/.test(html));
  const ohne = REP.buildReportHtml(orgAT, prop, [op('e1', { entry_hash: null })], 'November 2026');
  check('ohne einen Prüfcode: kein Prüf-Hinweis (wie bisher)', !ohne.includes(T.PRUEF_SEITE));
  const objektdex = REP.einsatzTabelle([op('e1', { zustand: 'schnee' })], true, TZ);
  check('ObjektDex-Jahresnachweis (gleiche Tabelle) zeigt den Zustand mit', objektdex.includes('Zustand vor Ort: Schnee'));
}

// ---------------------------------------------------------------------------------------------------------------- [3]
console.log('\n[3] Prüfseite: Link und QR-Code');
{
  const h = 'ab'.repeat(32);
  check('Link: Code hinter „#“ (geht nicht in Server-Protokolle)', P.pruefLink(h) === `https://winterdex.dexware.app/pruefen/#${h}`);
  const svg = P.qrSvg(P.pruefLink(h));
  check('QR-Code als SVG ohne feste Größe', svg.startsWith('<svg') && /viewBox/.test(svg));
  const a = P.pruefEintragAbschnitt(h);
  check('Abschnitt mit QR-Code + Hinweis', a.includes('<svg') && a.includes('Unabhängig prüfen, ohne Anmeldung') && a.includes('ohne Namen und Adresse'));
  check('sichtbarer Prüf-Text ohne „Server“ (Einfach-Prüfung 11.12.)', !/server/i.test(a.replace(/<svg[\s\S]*<\/svg>/, '')));
  check('ohne / ungültiger Prüfcode → nichts', P.pruefEintragAbschnitt(null) === '' && P.pruefEintragAbschnitt('xyz') === '' && P.pruefEintragAbschnitt('A'.repeat(64)) === '');
}

// ---------------------------------------------------------------------------------------------------------------- [4]
console.log('\n[4] Strecken: Fahrt-Nachweis und Fahrtenbuch');
{
  const basis = D.demoRun('demo-bauhof');
  const run = { ...basis, entry_hash: 'c'.repeat(64), zustand: 'eisregen' };
  const html = RR.buildRunHtml(orgAT, run, TZ, {});
  check('Fahrt-Nachweis: Zustand mit Hinweis „Beobachtung … freiwillige Angabe“', html.includes('<b>Zustand vor Ort:</b> Eisregen') && html.includes('freiwillige Angabe'));
  check('… QR-Code mit dem Prüfcode der Fahrt', html.includes('class="pruef-qr"') && html.includes('.pruef-qr svg'));
  check('… Prüf-Hinweis nennt die Prüfseite und die Foto-Prüfsumme', html.includes(T.PRUEF_SEITE) && html.includes('Prüfsumme jedes Fotos'));
  const ohne = RR.buildRunHtml(orgAT, { ...basis, entry_hash: null, zustand: null }, TZ, {});
  check('ohne Prüfcode: kein QR-Code; ohne Zustand: keine Zeile', !ohne.includes('class="pruef-qr"') && !ohne.includes('Zustand vor Ort'));
  const route = { id: 'r1', org_id: 'o', name: 'Runde Nord', notes: null, length_m: 1000, source: 'drawn', property_ids: [], active: true, created_at: '2026-11-01T00:00:00Z', path: [] };
  const log = RR.buildRouteLogHtml(orgAT, route, [{ ...run }, { ...basis, id: 'x2', zustand: null }], 'November 2026', { timeZone: TZ });
  check('Fahrtenbuch: Zustand in der Maßnahme-Spalte, nur bei Angabe', (log.match(/Zustand vor Ort: Eisregen/g) ?? []).length === 1 && (log.match(/Zustand vor Ort/g) ?? []).length === 1);
}

// ---------------------------------------------------------------------------------------------------------------- [5]
console.log('\n[5] Laden und Anzeige (Quelltext)');
{
  const api = lies('src/winterdex/api.ts');
  check('Einsätze: „zustand“ weglassen, wenn die Spalte sicher fehlt', /columnExists\(sb, 'operation', 'zustand'\)/.test(api) && api.includes("${zustand !== false ? ', zustand' : ''}"));
  const routes = lies('src/winterdex/routes.ts');
  check('Fahrten: ebenso', /columnExists\(sb, 'route_run', 'zustand'\)/.test(routes) && routes.includes("${runZustandCol !== false ? ', zustand' : ''}"));
  const det = lies('src/winterdex/pages/OperationDetail.tsx');
  check('Einsatz-Ansicht: Karte „Zustand vor Ort“ nur mit Angabe', /\{zustandText\(op\.zustand\) && \(/.test(det) && det.includes('Zustand vor Ort'));
  const texte = [lies('src/winterdex/report.ts'), lies('src/winterdex/routeReport.ts'), lies('src/winterdex/pruefen.ts')].join('\n');
  check('keine Absolutversprechen („gerichtsfest“, „rechtssicher“, „fälschungssicher“)', !/gerichtsfest|rechtssicher|fälschungssicher|manipulationssicher/i.test(texte));
}

console.log(`\n${fail ? 'FEHLER' : 'OK'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
