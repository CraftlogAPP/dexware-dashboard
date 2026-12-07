// SchutzDex: Nachweis-PDF im Browser (07.12.2026, Web-Paket B4) — wie buildNachweisHtml der App: eine Seite je Nachweis,
// Rechtsgrundlage je Land, Unterschrift nur als eingebettetes Bild, Gratis mit Wasserzeichen, Pro ohne; Druck lädt die
// Unterschrift erst beim Klick; Pro unklar → „gleich nochmal“ (proFuerGrenze), nie still ohne Wasserzeichen.
//   Aufruf:  node tests/schutzdex-nachweis-pdf.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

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
