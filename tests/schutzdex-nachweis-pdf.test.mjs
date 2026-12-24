// SchutzDex: Nachweis-PDF im Browser (07.12.2026, Web-Paket B4) — wie buildNachweisHtml der App: eine Seite je Nachweis,
// Rechtsgrundlage je Land, Unterschrift nur als eingebettetes Bild, Gratis mit Wasserzeichen, Pro ohne; Druck lädt die
// Unterschrift erst beim Klick; Pro unklar → „gleich nochmal“ (proFuerGrenze), nie still ohne Wasserzeichen.
//   Aufruf:  node tests/schutzdex-nachweis-pdf.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

// Für den Abgleich des Wortlauts: die erste Arbeitskopie der App, die Sprachen schon kennt (sonst SCHUTZDEX_REPO)
const schutzdexApp = () =>
  (process.env.SCHUTZDEX_REPO ? [process.env.SCHUTZDEX_REPO] : ['C:/Users/2easy/Desktop/SchutzDex', 'C:/Users/2easy/Desktop/_Arbeitskopien/SchutzDex/SchutzDex-wt-durchgefallen'])
    .find((r) => existsSync(path.join(r, 'src/lib/sprachen.ts')));

const N = await lade('src/schutzdex/nachweisPdf.ts');

const sig = 'data:image/png;base64,iVBORw0KGgo=';
const z = (id, extra = {}) => ({
  id, member_id: 'm1', briefing_id: 'b1', briefing_version: 2, abgeschlossen_am: '2026-12-07T08:00:00Z',
  check_score: 80, check_passed: true, signed_name: 'Max Muster', device_info: 'Chrome', signature_path: sig, ...extra,
});
const namen = { mitarbeiter: new Map([['m1', 'Max Muster']]), unterweisungen: new Map([['b1', 'Leitern (aktuell)']]) };
const kopf = { orgName: 'Holzbau & Co', land: 'DE', branche: 'Zimmerei' };

const free = N.nachweiseHtml([z('c1')], kopf, namen, { pro: false });
check('Gratis: Wasserzeichen wie die App', free.includes(N.FREE_WASSERZEICHEN) && N.FREE_WASSERZEICHEN === 'Erstellt mit SchutzDex Free');
check('Pro: ohne Wasserzeichen', !N.nachweiseHtml([z('c1')], kopf, namen, { pro: true }).includes('class="watermark"'));
check('Unterschrift als Bild', free.includes(`src="${sig}"`));
check('Rechtsgrundlage DE (§ 12 ArbSchG)', free.includes('§ 12 ArbSchG'));
check('AT → § 14 ASchG', N.nachweiseHtml([z('c1')], { ...kopf, land: 'AT' }, namen, { pro: true }).includes('§ 14 ASchG'));
check('Betrieb escaped', free.includes('Holzbau &amp; Co'));
check('Titel aus der Liste, wenn beim Unterschreiben keiner gespeichert', free.includes('Leitern (aktuell)'));
const mitTitel = N.nachweiseHtml([z('c1', { briefing_titel: 'Leitern (damals)' })], kopf, namen, { pro: true });
check('Titel beim Unterschreiben hat Vorrang', mitTitel.includes('Leitern (damals)') && !mitTitel.includes('Leitern (aktuell)'));
const boese = N.nachweiseHtml([z('c1', { signature_path: '"><script>x</script>', signed_name: '<img src=x onerror=1>', device_info: '<b>x</b>' })], kopf, namen, { pro: true });
check('eingeschleustes HTML: keine Unterschrift, alles escaped', boese.includes('Keine Unterschrift erfasst') && !boese.includes('<script>x') && !boese.includes('<img src=x') && !boese.includes('<b>x</b>'));
check('fremde Bild-Links fallen weg', N.unterschriftSrc('https://evil.example/x.png') === '' && N.unterschriftSrc(sig) === sig);
const ohneFragen = N.nachweiseHtml([z('c1', { check_score: null })], kopf, namen, { pro: true });
check('ohne Fragen: nicht „100 % bestanden“', ohneFragen.includes('Kein Verständnis-Check'));
const pruef = N.nachweiseHtml([z('c1', { entry_hash: 'abc123', content_hash: 'def456', received_at: '2026-12-07T08:00:05Z', unterwiesen_von: 'Chefin' })], kopf, namen, { pro: true });
check('Prüfcode, Inhalts-Prüfsumme, Server-Eingang, Unterwiesen durch', ['abc123', 'def456', 'Server-Eingang', 'Chefin'].every((x) => pruef.includes(x)));
// ── Sprache der Unterweisung (App seit 12/2026): gleicher Wortlaut wie im Nachweis-PDF der App
const mitSprache = (extra) => N.nachweiseHtml([z('c1', extra)], kopf, namen, { pro: true });
check('ohne Angabe (ältere Nachweise, Datenbank ohne die Spalte): keine Zeile „Sprache“', !mitSprache({}).includes('Sprache') && !mitSprache({ sprache: null, uebersetzung_hash: null }).includes('>Sprache<'));
check('auf Deutsch unterwiesen', mitSprache({ sprache: 'de' }).includes('<td class="key">Sprache</td><td class="val">Deutsch</td>'));
const polnisch = mitSprache({ sprache: 'pl', uebersetzung_hash: 'fedcba' });
check('mit Übersetzung: beide Sprachen, „automatisch übersetzt“ und die Prüfsumme der Übersetzung', polnisch.includes('Deutsch und Polnisch <span class="muted">(Polnisch automatisch übersetzt)</span>') && polnisch.includes('Übersetzung (SHA-256)') && polnisch.includes('fedcba'));
check('unbekanntes Kürzel: zeigt das Kürzel statt nur „Deutsch“, eingeschleustes HTML bleibt Text', mitSprache({ sprache: 'xx' }).includes('Deutsch und XX') && !mitSprache({ sprache: '<b>' }).includes('<B>'));
const app = schutzdexApp();
if (app) {
  const { nachweisSprache } = await lade('src/schutzdex/sprachen.ts');
  const { nachweisSprache: appSprache, FREMDSPRACHEN } = await import(pathToFileURL(path.join(app, 'src/lib/sprachen.ts')).href);
  const codes = [null, '', 'de', 'xx', ...FREMDSPRACHEN.map((s) => s.code)];
  check(`gleicher Wortlaut wie in der App (${codes.length} Fälle)`, codes.every((c) => JSON.stringify(nachweisSprache(c)) === JSON.stringify(appSprache(c))));
  const pdf = readFileSync(path.join(app, 'src/lib/pdf.ts'), 'utf8');
  check('Erklärung zur Übersetzung wie in der App', pdf.includes('Prüfsumme der gezeigten Übersetzung. Der deutsche Text stand immer daneben.') && polnisch.includes('Prüfsumme der gezeigten Übersetzung. Der deutsche Text stand immer daneben.'));
} else console.log('  (App mit Sprachen nicht gefunden, Abgleich übersprungen: SCHUTZDEX_REPO setzen)');

const zwei = N.nachweiseHtml([z('c1'), z('c2', { member_id: 'mX', signed_name: 'Erika' })], kopf, namen, { pro: true });
check('mehrere: je Nachweis eine Seite', (zwei.match(/class="seite"/g) ?? []).length === 2 && /page-break-before: always/.test(zwei));
check('unbekannter Mitarbeiter → Name aus der Unterschrift', zwei.includes('Erika'));

// ── Laden (Fake-Server): Reihenfolge wie angefragt, Obergrenze
const db = { completion: [z('c1'), z('c2'), z('c3')] };
const geladen = await N.ladeNachweise(fakeClient(db), ['c3', 'c1']);
check('lädt genau die angefragten, in dieser Reihenfolge', geladen.map((x) => x.id).join() === 'c3,c1');
let zuViele = false;
try { await N.ladeNachweise(fakeClient(db), Array.from({ length: N.MAX_NACHWEISE_JE_DRUCK + 1 }, (_, i) => `x${i}`)); } catch { zuViele = true; }
check('mehr als die Obergrenze → verständlicher Fehler', zuViele);

// ── Einbindung
const seite = quelle('src/schutzdex/pages/Completions.tsx');
check('Knopf „PDF“ je Zeile + „Alle angezeigten als PDF“', /drucken\(\[c\.id\]\)/.test(seite) && /Alle angezeigten als PDF/.test(seite));
check('Druckfenster öffnet im Klick (openReportWindowAfter)', /openReportWindowAfter\(async/.test(seite));
check('Pro über proFuerGrenze (unklar = gleich nochmal)', /schutzProStand\(app, session \?\? null\)\.then\(proFuerGrenze\)/.test(seite));
check('Kopf mit th.st-freier leerer Spalte (Handy-Regel unberührt)', /<th><\/th>\s*<\/tr>/.test(seite));
check('Vor Ort „Mehr“ verweist auf das PDF unter „Nachweise“', /Nachweis-PDF mit Unterschrift unter „Nachweise“/.test(quelle('src/schutzdex/vorOrt/Mehr.tsx')));

ende('schutzdex-nachweis-pdf');
