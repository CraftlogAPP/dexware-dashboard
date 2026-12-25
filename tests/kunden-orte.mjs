// Wächter: Namen und Orte von Kunden gehören nicht in Quelltext, Beispieldaten, Kommentare, Tests und Dateinamen.
// Die Namensliste liegt nur am PC. Gezeigt werden nur Datei und Zeile.
// Benutzt von tests/kunden-orte.test.mjs. Dieselbe Suchregel wie die Namenssuche vor dem Hochladen, die nur den
// Unterschied zweier Stände liest: Wer hier etwas ändert, ändert es dort mit.
// Erfundene Orte für Beispiele: Musterdorf, Musterhausen, Bad Beispielbach, Beispielstadt, Musterstadt.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Es wurde nicht gesucht (Liste fehlt oder ist unbrauchbar). Das ist kein „sauber“. */
export class NichtGeprueft extends Error {}
const nicht = (warum) => { throw new NichtGeprueft(warum); };

const PC = path.join(os.homedir(), 'Desktop');
export const ORTE = {
  liste: path.join(PC, 'Dexware-Backups', 'archiv', 'betriebe-namen.txt'),
  ordner: path.join(PC, 'dexware-suite', 'vertrieb', 'kunden'),
  ausnahmen: path.join(PC, 'Dexware-Backups', 'archiv', 'betriebe-namen-ausnahmen.txt'),
};

// \w und \b meinen in JavaScript nur a–z: „Müller\b“ fände sonst andere Stellen als die Namenssuche. ß und ss gelten als gleich.
const BUCHSTABE = '[\\p{Alphabetic}\\p{M}\\p{Nd}\\p{Pc}\\u200c\\u200d]';
const GRENZE = `(?:(?<=${BUCHSTABE})(?!${BUCHSTABE})|(?<!${BUCHSTABE})(?=${BUCHSTABE}))`;
const alsMuster = (m) => m.replace(/[ -]/g, '[\\s_.\\-]*').replace(/\\b/g, () => GRENZE).replace(/\\w/g, () => BUCHSTABE).replace(/ß|ẞ|ss/gi, '(?:ß|ss)');
const woertlich = (s) => s.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** Suchregel aus den Zeilen der Liste (reguläre Ausdrücke) und den Namen der Kundenordner („bad-beispielbach“). */
export function regelAus(zeilen, ordner = [], { mindestens = 20, proben = 5 } = {}) {
  const liste = zeilen.map((z) => z.replace(/^\uFEFF/, '').trim()).filter((z) => z && !z.startsWith('#'));
  if (liste.length < mindestens) nicht('Die Namensliste ist unvollständig');
  const alle = [...liste, ...ordner.map(woertlich)];
  let rx;
  try {
    rx = new RegExp(alle.map((m) => `(?:${alsMuster(m)})`).join('|'), 'iu');
  } catch {
    nicht('Ein Muster in der Namensliste ist fehlerhaft'); // ohne die Meldung von Node: darin stünde die ganze Liste
  }
  const nurWort = new RegExp(`^${BUCHSTABE}+$`, 'u');
  const einfach = alle.filter((m) => nurWort.test(m));
  if (einfach.length < proben || einfach.some((m) => !rx.test(`x ${m} y`))) nicht('Die Selbstprobe schlägt fehl');
  return rx;
}

/** Suchregel von diesem PC. */
export function ladeRegel(orte = ORTE) {
  let zeilen, ordner;
  try {
    zeilen = readFileSync(orte.liste, 'utf8').split(/\r?\n/);
  } catch {
    nicht('Die Namensliste fehlt, sie liegt nur am Haupt-PC');
  }
  try {
    ordner = readdirSync(orte.ordner, { withFileTypes: true }).filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name);
  } catch {
    nicht('Der Ordner mit den Kunden fehlt');
  }
  return regelAus(zeilen, ordner);
}

const BENANNT = { auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', nbsp: ' ', amp: '&' };
const PUNKTE = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' };
const zeichen = (n, sonst) => (n <= 0x10ffff ? String.fromCodePoint(n) : sonst);
/** Umlaute in anderer Schreibweise: %C3%B6, &ouml;, &#246;, \u00f6, o mit angehängten Punkten; dazu unsichtbare Trennzeichen. */
function entschluesselt(zeile) {
  let t = zeile;
  if (/%C3%/i.test(t)) {
    t = t.replace(/%([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    if (!/[^\u0000-\u00ff]/.test(t)) {
      try {
        t = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Buffer.from(t, 'latin1'));
      } catch { /* war doch kein UTF-8 */ }
    }
  }
  return t
    .replace(/&(\w+);/g, (g, n) => (Object.hasOwn(BENANNT, n) ? BENANNT[n] : g))
    .replace(/&#x([0-9a-f]+);/gi, (g, h) => zeichen(parseInt(h, 16), g))
    .replace(/&#(\d+);/g, (g, n) => zeichen(Number(n), g))
    .replace(/\\u\{?([0-9a-fA-F]{4})\}?/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/[\u00ad\u200b]/g, '')
    .replace(/([aouAOU])\u0308/g, (_, b) => PUNKTE[b]);
}

/** Steht in dieser Zeile ein Name? */
export function trifft(zeile, regel) {
  if (regel.test(zeile)) return true;
  if (!/[&\\%\u00ad\u200b\u0308]/.test(zeile)) return false;
  const t = entschluesselt(zeile);
  return t !== zeile && regel.test(t);
}

/** Zeilen einer Datei; null = nicht lesbar (Bild, Schrift, …), erkannt wie bei git an einem Null-Zeichen am Anfang. */
export function zeilenAus(inhalt) {
  if (inhalt.subarray(0, 8000).includes(0)) return null;
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  try {
    return utf8.decode(inhalt).split('\n');
  } catch { /* irgendwo steht kein UTF-8: dann Zeile für Zeile */ }
  return inhalt.toString('latin1').split('\n').map((z) => {
    try {
      return utf8.decode(Buffer.from(z, 'latin1'));
    } catch {
      return z;
    }
  });
}

/** Kennung einer Stelle für die Ausnahmen: hängt an Datei und Zeileninhalt, nicht an der Zeilennummer. */
export const kennung = (datei, zeile) => createHash('sha256').update(`${datei}\0${zeile.trim()}`).digest('hex').slice(0, 16);

/**
 * Ausnahmen für gewöhnliche Wörter, je STELLE, nie je Wort. Auch sie liegen nur am PC.
 * Je Zeile „Kennung | Datei | Grund“, ohne Grund gilt sie nicht.
 * Steht dieselbe Zeile zweimal in der Datei, braucht es zwei Ausnahmen.
 */
export function ausnahmenAus(text) {
  const m = new Map();
  for (const z of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!z.trim() || z.trim().startsWith('#')) continue;
    const [k, datei, grund] = z.split('|').map((s) => s.trim());
    if (!/^[0-9a-f]{16}$/.test(k) || !datei || !grund) nicht('Eine Ausnahme ist unvollständig, richtig ist: Kennung | Datei | Grund');
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}
export function ladeAusnahmen(orte = ORTE) {
  let text;
  try {
    text = readFileSync(orte.ausnahmen, 'utf8');
  } catch (e) {
    if (e?.code === 'ENOENT') return new Map(); // keine Datei = keine Ausnahme, das ist die strengere Seite
    nicht('Die Ausnahmen sind nicht lesbar');
  }
  return ausnahmenAus(text);
}

/** Sucht in allen Dateien ([Pfad, Buffer]) samt Dateinamen. `offen` = Stellen ohne Ausnahme. */
export function sucheIn(dateien, regel, ausnahmen = new Map()) {
  const uebrig = new Map(ausnahmen);
  const alleNamen = new RegExp(regel.source, 'giu');
  const e = { offen: [], ausgenommen: 0, dateien: 0, zeilen: 0, unlesbar: 0, ungenutzt: 0 };
  const melde = (datei, wo, inhalt) => {
    const k = kennung(datei, inhalt);
    const n = uebrig.get(k) ?? 0;
    if (n > 0) {
      uebrig.set(k, n - 1);
      e.ausgenommen += 1;
    } else e.offen.push({ wo: `${datei.replace(alleNamen, '[Name]')}${wo}`, kennung: k });
  };
  for (const [datei, inhalt] of dateien) {
    e.dateien += 1;
    if (trifft(datei, regel)) melde(datei, ': der Dateiname selbst', 'Dateiname');
    const zeilen = zeilenAus(inhalt);
    if (!zeilen) {
      e.unlesbar += 1;
      continue;
    }
    zeilen.forEach((z, i) => {
      e.zeilen += 1;
      if (trifft(z, regel)) melde(datei, `:${i + 1}`, z);
    });
  }
  for (const n of uebrig.values()) e.ungenutzt += n;
  return e;
}

/** Der ganze Stand: alles, was git kennt oder beim nächsten Einchecken aufnähme (nicht node_modules, dist, .env). */
export function* standVon(wurzel) {
  let namen;
  try {
    namen = execFileSync('git', ['-C', wurzel, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).split('\0').filter(Boolean);
  } catch {
    nicht('git nennt die Dateien nicht');
  }
  if (!namen.length) nicht('git nennt keine Dateien');
  for (const n of new Set(namen)) {
    let inhalt;
    try {
      inhalt = readFileSync(path.join(wurzel, n));
    } catch (e) {
      if (e?.code === 'ENOENT') continue; // gerade gelöscht, noch nicht eingecheckt
      nicht('Eine Datei ist nicht lesbar');
    }
    yield [n, inhalt];
  }
}
