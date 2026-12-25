// Namen und Orte von Kunden im ganzen Stand: Quelltext, Texte, Beispieldaten, Tests und Dateinamen. Suchregel: tests/kunden-orte.mjs
//   [1] Gegenprobe mit erfundenen Namen (findet die Schreibweisen, die vorkommen, und nichts daneben)
//   [2] ohne brauchbare Liste: „NICHT GEPRÜFT“ statt grün
//   [3] Ausnahmen gelten je Stelle, nie je Wort
//   [4] der ganze Stand mit der echten Liste von diesem PC
//
//   Aufruf:  node tests/kunden-orte.test.mjs             Ende 0 = sauber · 1 = Treffer · 2 = NICHT GEPRÜFT, das ist kein Ja
//            node tests/kunden-orte.test.mjs --stellen   dazu die Kennung jeder Stelle, für die Ausnahmen am PC
import path from 'node:path';
import { check, ende, WURZEL } from './q-helfer.mjs';
import { ausnahmenAus, kennung, ladeAusnahmen, ladeRegel, NichtGeprueft, ORTE, regelAus, standVon, sucheIn, trifft } from './kunden-orte.mjs';

// Fehler ohne den Text von Node zeigen
const ungeprueft = (e) => {
  console.log(`\nNICHT GEPRÜFT: ${e instanceof NichtGeprueft ? e.message : 'unerwarteter Fehler im Wächter'}`);
  process.exit(2);
};
process.on('uncaughtException', ungeprueft);
const wirft = (tu, text) => {
  try {
    tu();
  } catch (e) {
    return e instanceof NichtGeprueft && e.message.includes(text);
  }
  return false;
};

console.log('[1] Gegenprobe, alle Namen erfunden');
const ERFUNDEN = ['# erfunden', '\\bZwirbelau\\b', 'Bad Quörzelmoos', 'Knüspelstraß', 'Flunkerhube?', 'Trollbach', '\\bÖdelsipp\\b'];
const klein = { mindestens: 1, proben: 1 };
const probe = regelAus(ERFUNDEN, ['grumpel-gartenbau', 'moppelheim'], klein);
const o = '\u00f6'; // ö, damit die Schreibweisen unten lesbar bleiben
for (const [was, zeile, soll] of [
  ['einfach', 'Fahrt nach Zwirbelau, Ortsteil', true],
  ['klein und groß', 'ZWIRBELAU / zwirbelau', true],
  ['mitten im Wort zählt nur ohne Wortgrenze', 'Zwirbelauer Weg', false],
  ['… und mit Umlaut davor auch nicht', 'xÖdelsippe', false],
  ['Umlaut am Wortanfang', 'in Ödelsipp geräumt', true],
  ['zusammengeschrieben und mit Bindestrich', `bad-qu${o}rzelmoos`, true],
  ['… mit Unterstrich', `bad_qu${o}rzelmoos.png`, true],
  ['&ouml;', 'Bad Qu&ouml;rzelmoos', true],
  ['&#246;', 'Bad Qu&#246;rzelmoos', true],
  ['\\u00f6', 'Bad Qu\\u00f6rzelmoos', true],
  ['%C3%B6', 'ort=Bad%20Qu%C3%B6rzelmoos', true],
  ['o mit angehängten Punkten', 'Bad Quo\u0308rzelmoos', true],
  ['weiches Trennzeichen', 'Troll\u00adbach', true],
  ['ss statt ß', 'KNÜSPELSTRASSE 4', true],
  ['Kundenordner', 'Grumpel Gartenbau GmbH', true],
  ['erfundene Beispielorte sind erlaubt', 'Musterdorf, Musterhausen, Bad Beispielbach, Beispielstadt, Musterstadt', false],
]) check(was, trifft(zeile, probe) === soll);
const datei = (name, text, art = 'utf8') => [name, Buffer.from(text, art)];
const fund = sucheIn([datei('src/a.ts', 'eins\r\nzwei Trollbach\r\ndrei'), datei('src/trollbach.ts', 'leer'), datei('src/alt.txt', `f\u00fcr Bad Qu${o}rzelmoos`, 'latin1'), datei('bild.png', '\0Trollbach')], probe);
check('nennt Datei und Zeile, den Namen nie', fund.offen.map((s) => s.wo).join(' | ') === 'src/a.ts:2 | src/[Name].ts: der Dateiname selbst | src/alt.txt:1', fund.offen.length);
check('Bilder werden gezählt, nicht als sauber gemeldet', fund.unlesbar === 1);

console.log('[2] Ohne brauchbare Liste');
const nirgends = path.join(WURZEL, 'gibt-es-nicht');
check('Liste fehlt: nicht geprüft', wirft(() => ladeRegel({ ...ORTE, liste: nirgends }), 'fehlt'));
check('Liste zu kurz: nicht geprüft', wirft(() => regelAus(ERFUNDEN), 'unvollständig'));
check('Muster kaputt: nicht geprüft, und die Meldung verrät nichts', wirft(() => regelAus([...ERFUNDEN, 'Troll('], [], klein), 'Ein Muster in der Namensliste ist fehlerhaft'));
check('Liste ohne einfache Namen: nicht geprüft', wirft(() => regelAus(ERFUNDEN, [], { mindestens: 1, proben: 20 }), 'Selbstprobe'));
check('Ordner ohne git: nicht geprüft', wirft(() => [...standVon(path.join(nirgends, 'x'))], 'git'));

console.log('[3] Ausnahmen je Stelle');
const zwei = [datei('src/a.ts', 'Trollbach im Tal\nTrollbach im Tal\nam Trollbach')];
const eine = `${kennung('src/a.ts', 'Trollbach im Tal')} | src/a.ts | gewöhnliches Wort`;
const mit = (text) => sucheIn(zwei, probe, ausnahmenAus(text));
check('eine Ausnahme deckt eine Stelle, nicht die gleiche Zeile darunter und nicht das Wort', mit(eine).offen.map((s) => s.wo).join() === 'src/a.ts:2,src/a.ts:3' && mit(eine).ausgenommen === 1);
check('zwei gleiche Zeilen brauchen zwei Ausnahmen', mit(`${eine}\n${eine}`).offen.map((s) => s.wo).join() === 'src/a.ts:3');
check('in einer anderen Datei gilt sie nicht', sucheIn([datei('src/b.ts', 'Trollbach im Tal')], probe, ausnahmenAus(eine)).offen.length === 1);
check('geänderte Zeile: die Ausnahme passt nicht mehr und wird als ungenutzt gezählt', (() => { const r = sucheIn([datei('src/a.ts', 'Trollbach im Tal!')], probe, ausnahmenAus(eine)); return r.offen.length === 1 && r.ungenutzt === 1; })());
check('ohne Grund gilt sie nicht', wirft(() => ausnahmenAus(eine.replace('gewöhnliches Wort', ' ')), 'Ausnahme'));

console.log('[4] Der ganze Stand');
const e = sucheIn(standVon(WURZEL), ladeRegel(), ladeAusnahmen());
console.log(`  ${e.dateien} Dateien, ${e.zeilen} Zeilen gelesen, ${e.ausgenommen} Ausnahmen, ${e.unlesbar} Bilder und Schriften nicht lesbar (vor dem Hochladen selbst ansehen)`);
if (e.ungenutzt) console.log(`  Hinweis: ${e.ungenutzt} Ausnahmen passen zu keiner Stelle mehr`);
check('gelesen wurde wirklich etwas', e.dateien > 1000 && e.zeilen > 50000, `${e.dateien} Dateien, ${e.zeilen} Zeilen`);
check('keine echten Namen und Orte von Kunden', e.offen.length === 0, `${e.offen.length} Stellen (den Namen zeigt der Test nie):${e.offen.slice(0, 40).map((s) => `\n          ${s.wo}${process.argv.includes('--stellen') ? `   ${s.kennung}` : ''}`).join('')}${e.offen.length > 40 ? `\n          … und ${e.offen.length - 40} weitere` : ''}`);
ende();
