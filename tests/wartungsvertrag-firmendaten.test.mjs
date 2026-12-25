// Wartungsvertrag im Betriebsportal (28.11.2026, wie App InstallateurDex de6a36e): fehlende Firmendaten (Telefon, E-Mail …
// für die Widerrufsbelehrung) werden IM Vertrag eingetragen — Abschnitt „Deine Firmendaten“ vor Druck und Unterschrift.
// Vorher führte „Firmendaten ergänzen →“ aus dem Vertrag heraus zu Rechnungen → Firmendaten, alle Eingaben waren weg.
//   [1] vertragLogik.fehlendeFirmenfelder: welche Felder zum Eintragen erscheinen
//   [2] Meldungen verweisen auf „Deine Firmendaten“ statt auf Rechnungen → Firmendaten
//   [3] Wartungsvertrag.tsx: Abschnitt mit Eingabefeldern vor „4. Zusammenfassung und Druck“, kein Link aus dem Vertrag
//       heraus, Druck/„Vertrag ist unterschrieben“ sichern die nachgetragenen Felder in den Rechnungsdaten
//   Aufruf:  node tests/wartungsvertrag-firmendaten.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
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
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + extra}`);
};
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const V = await web('src/installateurdex/vertrag/vertragLogik.ts');

console.log('[1] Felder zum Nachtragen');
check('nur Telefon + E-Mail fehlen', gleich(V.fehlendeFirmenfelder({ name: 'X', street: 'S', zip: '1010', city: 'O' }), ['phone', 'email']));
check('leeres Profil → alle Felder', gleich(V.fehlendeFirmenfelder({ name: '' }), ['name', 'street', 'zip', 'city', 'phone', 'email']));
check('PLZ nur bei unvollständiger Anschrift', gleich(V.fehlendeFirmenfelder({ name: 'X', street: 'S', city: 'O', phone: '1', email: 'a@b.at' }), []));
check('Leerzeichen zählen als leer', gleich(V.fehlendeFirmenfelder({ name: ' ', street: 'S', zip: '1', city: 'O', phone: ' ', email: 'a@b.at' }), ['name', 'phone']));
check('Firmenname → Profil-Schlüssel legalName', V.FIRMA_FELD_PROFIL.name === 'legalName');
check('Beschriftung je Feld vorhanden', ['name', 'street', 'zip', 'city', 'phone', 'email'].every((k) => !!V.FIRMA_FELD_LABEL[k]));
check('vollständige Firma → fehlendeFirmendaten leer', V.fehlendeFirmendaten({ name: 'X', street: 'S', zip: '1', city: 'O', phone: '1', email: 'a@b.at' }).length === 0);

console.log('[2] Meldungen');
const base = { anlagen: 1, ohnePreis: 0, kundeName: 'K', kundeAnschrift: 'A', kunde: 'verbraucher', widerruf: true };
const mit = V.pruefeVertrag({ ...base, firma: { name: 'X', street: 'S', city: 'O' } });
check('Widerruf ohne Telefon/E-Mail → Fehler', mit.ok === false);
check('Fehler verweist auf „Deine Firmendaten“', /Deine Firmendaten/.test(mit.fehler.join(' ')), mit.fehler.join(' '));
check('kein Verweis mehr auf „Rechnungen → Firmendaten“', !/Rechnungen → Firmendaten/.test(lies('src/installateurdex/vertrag/vertragLogik.ts')));
check('ohne Widerruf nur Hinweis', V.pruefeVertrag({ ...base, widerruf: false, firma: { name: 'X', street: 'S', city: 'O' } }).ok === true);

console.log('[3] Bildschirm Wartungsvertrag');
const s = lies('src/installateurdex/vertrag/Wartungsvertrag.tsx');
const iFirma = s.indexOf('id="wv-firma"');
const iDruck = s.indexOf('4. Zusammenfassung und Druck');
check('Abschnitt „Deine Firmendaten“ vorhanden', iFirma > 0);
check('… und zwar VOR „4. Zusammenfassung und Druck“', iFirma > 0 && iDruck > iFirma);
check('Eingabefelder je fehlendem Feld (luecken.map → input)', /luecken\.map\(\(k\) => \(\s*<label[\s\S]{0,200}<input/.test(s));
check('kein Link aus dem Vertrag zu den Firmendaten', !/rechnungen\/firmendaten/.test(s));
check('Druck sichert nachgetragene Firmendaten (nach der Prüfung)', /function print\(\) \{[\s\S]*?setShowErrors\(true\);[\s\S]*?firmaSichern\(\);/.test(s));
check('„Vertrag ist unterschrieben“ sichert ebenfalls', /async function markSigned\(\) \{\s*firmaSichern\(\);/.test(s));
check('gesichert werden nur die nachgetragenen Felder, gegen den Stand vom Server', /\(frisch\) => firmaNachtrag\(luecken, firma, vorher, frisch\)/.test(s));

console.log('[4] Nachtragen überschreibt nichts, was inzwischen am Server steht (25.12.2026)');
const { firmaNachtrag } = await web('src/installateurdex/geld/firmendatenAendern.ts');
const firma = { name: 'X', street: 'Weg 1', zip: '8010', city: 'Graz', phone: '0316 1', email: 'a@b.at' };
check('Telefon und Mail fehlen auch am Server → beide gehen hinaus', gleich(firmaNachtrag(['phone', 'email'], firma, [], { legalName: 'X' }), { phone: '0316 1', email: 'a@b.at' }));
check('Telefon inzwischen in der App eingetragen → bleibt', gleich(firmaNachtrag(['phone', 'email'], firma, [], { phone: '0664 9' }), { email: 'a@b.at' }));
check('eigener Tippfehler, danach berichtigt → geht hinaus', gleich(firmaNachtrag(['phone'], firma, [{ ...firma, phone: '0316 2' }], { phone: '0316 2' }), { phone: '0316 1' }));
check('Straße inzwischen in der App eingetragen → keine gemischte Anschrift', gleich(firmaNachtrag(['street', 'zip', 'city'], firma, [], { street: 'Ring 9' }), {}));
check('nur die PLZ fehlt → geht hinaus', gleich(firmaNachtrag(['zip'], firma, [], { street: 'Weg 1', city: 'Graz' }), { zip: '8010' }));
check('alles schon so gespeichert → nichts zu senden', gleich(firmaNachtrag(['phone'], firma, [], { phone: '0316 1' }), {}));

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
