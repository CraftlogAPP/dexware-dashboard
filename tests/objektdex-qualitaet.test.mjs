// Qualitätsrunde 01.12.2026 – ObjektDex-Bereich: Regeln, die App und Web gleich halten (src/objektdex/nachweisRegeln.ts)
//   • Kartenpunkt: geänderte Adresse leert den alten Punkt (sonst falscher „Abstand zum Objekt“ unveränderlich im Prüfcode)
//   • PDF-Nachweis: Start-Zeitraum wie App (Vormonat, außer leer und dieser Monat nicht) und gleiche Mängel-Auswahl
//   • Quelltext-Wächter: Dialog fragt nach, Speichern schreibt lat/lng null, Report/Jahresnachweis nutzen die Regeln,
//     Menü mit Ganzjahres-Nachweis, Texte „PDF-Nachweis“ und „Mehr › ObjektDex Pro“
//   Aufruf:  node tests/objektdex-qualitaet.test.mjs   (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau ObjektDex 21.12.2026)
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

const R = await web('src/objektdex/nachweisRegeln.ts');

let ok = 0;
let fail = 0;
function check(name, cond, info) {
  if (cond) ok++;
  else {
    fail++;
    console.log('✗', name, info === undefined ? '' : JSON.stringify(info));
  }
}

// ── Kartenpunkt ──────────────────────────────────────────────────────────────
const mitPunkt = { address: 'Musterweg 3, 12345 Beispielstadt', lat: 48.1, lng: 11.5 };
const ohnePunkt = { address: 'Musterweg 3, 12345 Beispielstadt', lat: null, lng: null };
check('gleiche Adresse → nicht geändert', !R.adresseGeaendertMitPunkt(mitPunkt, 'Musterweg 3, 12345 Beispielstadt'));
check('nur Leerzeichen/Groß-klein → nicht geändert', !R.adresseGeaendertMitPunkt(mitPunkt, '  musterweg 3,  12345 beispielstadt '));
check('andere Hausnummer → geändert', R.adresseGeaendertMitPunkt(mitPunkt, 'Musterweg 5, 12345 Beispielstadt'));
check('Adresse gelöscht → geändert', R.adresseGeaendertMitPunkt(mitPunkt, ''));
check('ohne Punkt → nie fragen', !R.adresseGeaendertMitPunkt(ohnePunkt, 'Anderer Weg 1'));
check('neues Objekt (kein alt) → nie fragen', !R.adresseGeaendertMitPunkt(undefined, 'Anderer Weg 1'));
check('nur lat gesetzt → kein vollständiger Punkt', !R.adresseGeaendertMitPunkt({ address: 'A', lat: 1, lng: null }, 'B'));
check('geändert + gewählt → leeren', R.kartenpunktLeeren(mitPunkt, 'Musterweg 5', true));
check('geändert + abgewählt → behalten', !R.kartenpunktLeeren(mitPunkt, 'Musterweg 5', false));
check('nicht geändert + gewählt → behalten', !R.kartenpunktLeeren(mitPunkt, 'Musterweg 3, 12345 Beispielstadt', true));

// ── Start-Zeitraum ───────────────────────────────────────────────────────────
const today = '2026-12-01';
const op = (iso, canceled = false) => ({ started_at: iso, canceled });
check('Zeitraum Vormonat', JSON.stringify(R.monatsZeitraum('prev', today)) === JSON.stringify({ from: '2026-11-01', to: '2026-11-30' }));
check('Zeitraum dieser Monat bis heute', JSON.stringify(R.monatsZeitraum('month', '2026-12-17')) === JSON.stringify({ from: '2026-12-01', to: '2026-12-17' }));
check('Januar → Vormonat Dezember', R.monatsZeitraum('prev', '2027-01-05').from === '2026-12-01');
check('keine Einsätze → Vormonat', R.startZeitraum([], today) === 'prev');
check('Vormonat mit Einsatz → Vormonat', R.startZeitraum([op('2026-11-20T08:00:00Z'), op('2026-12-01T08:00:00Z')], today) === 'prev');
check('nur dieser Monat → dieser Monat', R.startZeitraum([op('2026-12-01T08:00:00Z')], today) === 'month');
check('Vormonat nur storniert → dieser Monat', R.startZeitraum([op('2026-11-20T08:00:00Z', true), op('2026-12-01T07:00:00Z')], today) === 'month');
// Berliner Tag: 30.11. 23:30 UTC = 01.12. 00:30 Berlin → gehört zum Dezember
check('Mitternacht Berlin zählt richtig', R.startZeitraum([op('2026-11-30T23:30:00Z')], today) === 'month');

// ── Mängel im Zeitraum ───────────────────────────────────────────────────────
const m = (id, status, created, resolved = null) => ({ id, status, created_at: created, resolved_at: resolved });
const defects = [
  m('offen-alt', 'open', '2026-09-03T08:00:00Z'),
  m('offen-im', 'open', '2026-11-10T08:00:00Z'),
  m('offen-danach', 'open', '2026-12-01T08:00:00Z'),
  m('erledigt-im', 'done', '2026-11-05T08:00:00Z', '2026-11-08T08:00:00Z'),
  m('alt-im-erledigt', 'done', '2026-10-02T08:00:00Z', '2026-11-15T08:00:00Z'),
  m('alt-vorher-erledigt', 'done', '2026-09-02T08:00:00Z', '2026-10-15T08:00:00Z'),
  m('gemeldet-im-danach-erledigt', 'done', '2026-11-28T08:00:00Z', '2026-12-01T08:00:00Z'),
  m('ganzer-zeitraum-offen', 'done', '2026-10-02T08:00:00Z', '2026-12-05T08:00:00Z'),
  m('danach-gemeldet-erledigt', 'done', '2026-12-02T08:00:00Z', '2026-12-05T08:00:00Z'),
  // Ortstag Berlin: 31.10. 23:30 UTC = 01.11. 00:30 → am ersten Tag des Zeitraums erledigt
  m('am-ersten-tag-erledigt', 'done', '2026-10-02T08:00:00Z', '2026-10-31T23:30:00Z'),
  m('am-letzten-tag-gemeldet', 'done', '2026-11-30T22:30:00Z', '2026-12-05T08:00:00Z'),
  m('erledigt-ohne-datum-alt', 'done', '2026-10-02T08:00:00Z'),
];
const ids = R.maengelImZeitraum(defects, '2026-11-01', '2026-11-30').map((d) => d.id);
check('offen, vor dem Zeitraum gemeldet → drin', ids.includes('offen-alt'), ids);
check('offen, im Zeitraum gemeldet → drin', ids.includes('offen-im'), ids);
check('offen, NACH dem Zeitraum gemeldet → nicht drin', !ids.includes('offen-danach'), ids);
check('im Zeitraum gemeldet und erledigt → drin', ids.includes('erledigt-im'), ids);
check('älter, im Zeitraum erledigt → drin', ids.includes('alt-im-erledigt'), ids);
check('älter, vorher erledigt → nicht drin', !ids.includes('alt-vorher-erledigt'), ids);
check('im Zeitraum gemeldet, danach erledigt → drin', ids.includes('gemeldet-im-danach-erledigt'), ids);
check('davor gemeldet, danach erledigt (die ganze Zeit offen) → drin', ids.includes('ganzer-zeitraum-offen'), ids);
check('danach gemeldet und erledigt → nicht drin', !ids.includes('danach-gemeldet-erledigt'), ids);
check('am ersten Tag erledigt (Ortstag) → drin', ids.includes('am-ersten-tag-erledigt'), ids);
check('am letzten Tag gemeldet (Ortstag) → drin', ids.includes('am-letzten-tag-gemeldet'), ids);
check('erledigt ohne Datum, davor gemeldet → nicht drin', !ids.includes('erledigt-ohne-datum-alt'), ids);

// ── Quelltext-Wächter ────────────────────────────────────────────────────────
const detail = lies('src/objektdex/pages/PropertyDetail.tsx');
check('Dialog: Feld „Kartenpunkt neu“ nur bei geänderter Adresse', /key: 'kartenpunkt_neu'[\s\S]{0,600}showIf: \(cur: FormValues\) => adresseGeaendertMitPunkt\(property/.test(detail));
check('Dialog: vorgewählt (neu bestimmen)', /mitPunkt \? \{ kartenpunkt_neu: true \}/.test(detail));
check('Dialog: übergibt kartenpunkt_leeren', /kartenpunkt_leeren: kartenpunktLeeren\(property, s\(v\.address\), v\.kartenpunkt_neu === true\)/.test(detail));
check('Detail: Hinweis „Noch kein Kartenpunkt“', detail.includes('Noch kein Kartenpunkt'));
const data = lies('src/objektdex/data.ts');
check('Speichern: lat/lng null nur beim Ändern mit kartenpunkt_leeren', /p\.id && p\.kartenpunkt_leeren \? \{ lat: null, lng: null \}/.test(data));
const demo = lies('src/objektdex/demo.ts');
check('Beispieldaten: leeren ebenso', /kartenpunkt_leeren && p\.id \? \{ lat: null, lng: null \}/.test(demo));
const form = lies('src/components/form.tsx');
check('FormDialog: verborgene Felder sind nie Pflicht', /if \(f\.showIf && !f\.showIf\(values\)\) continue;/.test(form));
const report = lies('src/objektdex/pages/Report.tsx');
check('Report: Start-Zeitraum wie App', /setScope\(startZeitraum\(ops, today\)\)/.test(report) && /scopeGewaehlt\.current/.test(report));
check('Report: Mängel wie App', /maengelImZeitraum\(/.test(report) && !/d\.status === 'open' \|\|/.test(report));
check('Report: Chips merken die eigene Wahl', (report.match(/pickScope\('(prev|month|free)'\)/g) ?? []).length === 3);
const jahr = lies('src/objektdex/pages/Jahresnachweis.tsx');
check('Jahresnachweis: Mängel wie App (Regel 1)', /maengelImZeitraum\(/.test(jahr) && !/d\.status === 'open' \|\|/.test(jahr));
const area = lies('src/objektdex/ObjektdexArea.tsx');
check('Menü: Ganzjahres-Nachweis für Inhaber/Verwalter (nur deutsche Oberfläche im DACH-Raum, betrieb.ts)', /role === 'owner' \|\| role === 'admin'\) && dexwareAngeboteSichtbar\(\) && \([\s\S]{0,120}jahresnachweis[\s\S]{0,120}Ganzjahres-Nachweis/.test(area));
check('Menü: „PDF-Nachweis“ (wie App)', area.includes('PDF-Nachweis') && !area.includes('Nachweis-PDF</NavLink>'));
for (const f of ['src/objektdex/pages/Team.tsx', 'src/objektdex/pages/AusWinterdex.tsx'])
  check(`${f}: kein App-Punkt „Abo“ mehr`, !lies(f).includes('unter „Abo“'));
const ov = lies('src/objektdex/pages/Overview.tsx');
check('Heute: „nichts fällig“ eingeklappt, offen nur ohne Fälliges', /<details key=\{st\} className="od-group od-none-fold" open=\{withDue\.length === 0\}>/.test(ov));
check('Heute: Leerzustand mit Wegen (Inhaber)', ov.includes('Aus einer Excel-Liste') && ov.includes('Aus WinterDex übernehmen'));

const def = lies('src/objektdex/pages/Defects.tsx');
check('Mängel: Filter ?objekt= mit Weg zurück zu allen', def.includes("params.get('objekt')") && def.includes('alle Objekte zeigen'));
check('Objekt: „Alle →“ führt zu den Mängeln dieses Objekts', detail.includes('/maengel?objekt=${p.id}'));
const soll = lies('src/objektdex/pages/SollIst.tsx');
check('Soll/Ist: Leerzustand mit Weg statt leerer Seite', /chosen.length === 0 ?/.test(soll) && soll.includes('Zu den Objekten'));
console.log(`objektdex-qualitaet: ${ok} ok, ${fail} falsch`);
process.exit(fail ? 1 : 0);
