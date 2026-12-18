// Abnahme der Übersetzungen (Volltext 17.12.2026): 12 Sprachen vollständig und ohne Befund nach tools/i18n/abnahme.mjs,
// eigene Übersetzungen (tools/i18n/uebersetzt/<sprache>.json) wirken, Prüfregeln selbst geprüft.
//   [1] Prüfregeln: erkennen Platzhalter-/Markup-Schäden, deutsche Reste, stärkere Zusagen — ohne Fehlalarm bei Namen
//   [2] jede Sprache: alle Texte + Mehrzahl-Formen, 0 Befunde
//   [4] Zeichen: keine Datei der Wörterbücher/des Speichers mit U+FFFD oder Steuerzeichen (Zeile für Zeile, Datei:Zeile)
//   [3] Speicher der eigenen Übersetzungen: jeder Eintrag gehört zu einem heutigen deutschen Text; „vorrang“ wirkt
//   node tests/i18n-abnahme.test.mjs
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pruefeText, pruefeSprache, deutschUndMehrzahl, SPRACHEN, KAPUTTE_ZEICHEN } from '../tools/i18n/abnahme.mjs';

const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 1200)}`);
};

console.log('\n[1] Prüfregeln');
{
  const de = 'Einsatz für {{name}} am {{tag0}}Montag{{tag1}} gespeichert.';
  check('in Ordnung: richtige Übersetzung', pruefeText('fr', de, 'Intervention pour {{name}} enregistrée le {{tag0}}lundi{{tag1}}.').length === 0);
  check('Platzhalter fehlt / umbenannt', pruefeText('fr', de, 'Intervention pour {{nom}} enregistrée le {{tag0}}lundi{{tag1}}.').some((b) => b.startsWith('Platzhalter')));
  check('Markup-Platzhalter fehlt', pruefeText('fr', de, 'Intervention pour {{name}} enregistrée le lundi.').some((b) => b.startsWith('Platzhalter')));
  check('HTML-Tag anders', pruefeText('it', 'Bitte <b>jetzt</b> prüfen', 'Controlla <i>ora</i>').some((b) => b.startsWith('HTML')));
  check('Leerraum am Rand anders', pruefeText('pl', ' — heute', '— dziś').some((b) => b.startsWith('Leerraum')));
  check('Teil ohne führendes Leerzeichen (Satzvorlage setzt den Abstand): ohne = ok, mit = Befund, auch Mehrzahl-Form',
    pruefeText('fr', ' Einträge', 'entrées annulées', 'wd.schadenfallAkte.eintraege').length === 0 &&
    pruefeText('fr', ' Einträge', ' entrées annulées', 'wd.schadenfallAkte.eintraege').some((b) => b.startsWith('Leerraum')) &&
    pruefeText('pl', ' Einträge', ' anulowane wpisy', 'wd.schadenfallAkte.eintraege#few').some((b) => b.startsWith('Leerraum')));
  check('deutsches Wort übrig', pruefeText('sv', 'Einsatz gespeichert', 'Insats gespeichert und klar').some((b) => b.startsWith('deutsche Wörter')));
  check('Umlaut/ß aus dem Deutschen (Wort nicht im deutschen Text)', pruefeText('it', 'Straße speichern', 'Salva Straße').length === 0 && pruefeText('it', 'Weg speichern', 'Salva Größe').some((b) => b.startsWith('ß/Umlaut')));
  check('Name aus dem deutschen Text erlaubt (Beispiel-Adresse)', pruefeText('fr', 'z. B. Hauptstraße 1, Gleisdorf', 'p. ex. Hauptstraße 1, Gleisdorf').length === 0);
  check('Wort der Sprache mit deutscher Schreibweise kein Fehlalarm (sv „kunde“, da „alle“)', pruefeText('sv', 'konnte nicht', 'kunde inte').length === 0 && pruefeText('da', 'Alle Objekte', 'Alle ejendomme').length === 0);
  check('stärkere Zusage als das Deutsche', pruefeText('fr', 'Nachweis als PDF', 'Preuve garantie en PDF').some((b) => b.startsWith('Zusage')) && pruefeText('it', 'Verkehrssicherungspflicht sichern', 'garantire la sicurezza').length === 0);
  check('Ersatzzeichen U+FFFD (wie „■◆“ im Dänischen der App) und Steuerzeichen', pruefeText('da', '■ Straße fertig', '■\uFFFD Vej færdig').some((b) => b.startsWith('Ersatz')) && pruefeText('fr', 'Fertig', 'Termin\u0007é').some((b) => b.startsWith('Ersatz')) && pruefeText('fr', 'Zeile 1\nZeile 2', 'Ligne 1\nLigne 2').length === 0);
  check('unverändert deutsch', pruefeText('nl', 'Bitte speichern', 'Bitte speichern').some((b) => b === 'unverändert deutsch'));
}

console.log('\n[2] Jede Sprache vollständig, ohne Befund');
const basis = deutschUndMehrzahl();
for (const s of SPRACHEN) {
  const r = pruefeSprache(s, basis);
  check(`${s}: ${r.gesamt} Texte + Mehrzahl-Formen vollständig, 0 Befunde`, r.fehlt.length === 0 && r.befunde.length === 0, { fehlt: r.fehlt.slice(0, 10), befunde: r.befunde.slice(0, 10) });
}

console.log('\n[3] Eigene Übersetzungen (tools/i18n/uebersetzt)');
{
  const { DE } = basis;
  const teile = readdirSync(path.join(W, 'src/i18n/de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const alt = [];
  const ohneWirkung = [];
  let vorrang = 0;
  for (const s of SPRACHEN) {
    const st = JSON.parse(readFileSync(path.join(W, 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'));
    const L = Object.assign({}, ...teile.map((t) => JSON.parse(readFileSync(path.join(W, 'src/i18n', s, `${t}.json`), 'utf8'))));
    for (const [k, e] of Object.entries(st)) {
      const b = k.replace(/#\w+$/, '');
      if (DE[b] !== e.de) alt.push(`${s} ${k}`);
      if (e.vorrang) {
        vorrang++;
        if (L[k] !== e.t) ohneWirkung.push(`${s} ${k}`);
      }
    }
  }
  check('jeder Eintrag gehört zu einem heutigen deutschen Text (geänderte Texte gehen neu durch die Übersetzung)', alt.length === 0, alt.slice(0, 20));
  check(`${vorrang} Einträge mit „vorrang“ (Durchsicht: Wörter nach Zahlen, Satzteile) stehen so im Wörterbuch`, vorrang > 0 && ohneWirkung.length === 0, ohneWirkung.slice(0, 20));
}

console.log('\n[4] Ersatz- und Steuerzeichen in den Dateien');
{
  const dateien = [];
  for (const d of readdirSync(path.join(W, 'src/i18n'), { withFileTypes: true })) {
    if (d.isDirectory()) for (const f of readdirSync(path.join(W, 'src/i18n', d.name))) dateien.push(path.join('src/i18n', d.name, f));
    else dateien.push(path.join('src/i18n', d.name));
  }
  for (const f of readdirSync(path.join(W, 'tools/i18n/uebersetzt'))) dateien.push(path.join('tools/i18n/uebersetzt', f));
  const treffer = [];
  for (const f of dateien) {
    readFileSync(path.join(W, f), 'utf8').split(/\r?\n/).forEach((z, i) => {
      if (KAPUTTE_ZEICHEN.test(z)) treffer.push(`${f.replace(/\\/g, '/')}:${i + 1}`);
    });
  }
  check(`${dateien.length} Dateien Zeile für Zeile ohne U+FFFD/Steuerzeichen`, treffer.length === 0, treffer.slice(0, 20));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
