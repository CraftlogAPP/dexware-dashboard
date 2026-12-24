// Abnahme der Übersetzungen des Büro-Dashboards (Mehrsprachigkeit, Volltext 16.12.2026). Prüft je Sprache jeden deutschen
// Text gegen seine Übersetzung (src/i18n/<sprache>/*.json):
//   - vollständig: jeder Schlüssel übersetzt, Mehrzahl-Schlüssel (umbau.json „mehrzahl“) mit allen Formen der Sprache
//   - Platzhalter {{…}} (auch {{tagN}} für Markup) genau wie im Deutschen, HTML-Tags gleich, Leerraum am Rand gleich
//   - keine deutschen Reste: deutsche Funktions-/Kernwörter, ß, Umlaute in Sprachen ohne sie (Wörter, die schon im deutschen
//     Text stehen — Namen, Beispiel-Adressen, Gesetzesnamen —, sind erlaubt), unveränderter deutscher Satz
//   - keine Ersatz- oder Steuerzeichen (U+FFFD, U+0000–U+0008, U+000B, U+000C, U+000E–U+001F; Muster wie WinterDex
//     mobile/scripts/test-sprachen-alle.js — Anlass: „■◆“ mit U+FFFD im Dänischen der App)
//   - keine stärkeren Zusagen als im Deutschen („garantiert“, „rechtssicher“ … nur, wenn das Deutsche es auch sagt)
//   node tools/i18n/abnahme.mjs [sprache …]          → Bericht; Ausgang 1 bei Lücken oder Befunden
//   node tools/i18n/abnahme.mjs --nur-befunde […]    → nur Befunde, Lücken zählen nicht (während der Übersetzung)
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deutschLaden } from './lib.mjs';
import { noetigeFormen } from './mehrzahl.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(HIER, '..', '..');

export const SPRACHEN = ['bg', 'cs', 'da', 'fi', 'fr', 'hu', 'it', 'nb', 'nl', 'pl', 'ro', 'sv'];

/** deutsche Wörter, die in einer Übersetzung nicht stehen dürfen (klein, ganze Wörter) */
const DEUTSCH = [
  'und', 'oder', 'nicht', 'mit', 'für', 'ist', 'sind', 'wird', 'werden', 'bei', 'auf', 'nach', 'ein', 'eine', 'einen', 'auch',
  'noch', 'schon', 'bitte', 'über', 'zum', 'zur', 'vom', 'beim', 'sie', 'wir', 'du', 'ihr', 'dein', 'deine', 'kein', 'keine',
  'alle', 'hier', 'jetzt', 'heute', 'morgen', 'gestern', 'oben', 'unten', 'wie', 'was', 'wann', 'sowie', 'dass', 'weil', 'wenn',
  'aber', 'nur', 'mehr', 'neu', 'neue', 'seit', 'einsatz', 'einsätze', 'nachweis', 'räumung', 'streuung', 'fahrten',
  'mitarbeiter', 'auftraggeber', 'glätte', 'speichern', 'abbrechen', 'löschen', 'zurück', 'fehler', 'hinweis', 'betrieb', 'uhr',
  'woche', 'stunden', 'minuten', 'datei', 'liste', 'kunde', 'kunden', 'monat', 'jahr', 'objekt', 'objekte', 'gestreut', 'geräumt',
];
/** gleiche Schreibweise, aber ein Wort der Sprache */
const AUCH_DORT = {
  da: ['du', 'alle', 'liste', 'kunde', 'kunden', 'objekt', 'objekte', 'der', 'morgen'],
  nb: ['du', 'alle', 'liste', 'kunde', 'kunden', 'objekt', 'ein', 'der', 'morgen'],
  sv: ['du', 'objekt', 'kunde', 'kunden'],
  nl: ['wie', 'was', 'hier', 'morgen', 'alle', 'werden', 'minuten'],
  fr: ['du', 'hier', 'liste'],
  it: ['alle'],
  cs: ['objekt'],
  pl: ['sie'],
  fi: ['alle'],
  hu: ['mit'],
  ro: [],
  bg: [],
};
/** Umlaute, die es in der Sprache nicht gibt (in Wörtern, die nicht schon im deutschen Text stehen) */
const FREMDE_UMLAUTE = { bg: /[äöüÄÖÜ]/, cs: /[äöüÄÖÜ]/, da: /[äöüÄÖÜ]/, nb: /[äöüÄÖÜ]/, fr: /[äöÄÖ]/, it: /[äöüÄÖÜ]/, pl: /[äöüÄÖÜ]/, ro: /[äöüÄÖÜ]/, sv: /[üÜ]/, fi: /[üÜ]/, hu: /[äÄ]/, nl: /[ßẞ]/ };
/** Zusagen, die nur stehen dürfen, wenn das Deutsche sie auch macht */
/** deutsche Begriffe, die in Übersetzungen als Name stehen dürfen (Länder = deutsche Bundesländer, z. B. im französischen Recht) */
const NAMEN = new Set(['länder']);
/** Zusagen (ganze Wörter), die nur stehen dürfen, wenn das Deutsche sie auch macht — „garantire la sicurezza“ (sichern) ist keine */
const ZUSAGE = new RegExp(
  '(?<!\\p{L})(?:' +
    [
      'guaranteed', 'court-proof', 'legally secure', 'garanterad', 'garanterat', 'rättssäker', 'rättssäkert', 'garanteret',
      'retssikker', 'garantert', 'rettssikker', 'taattu', 'taatusti', 'oikeusvarma', 'gegarandeerd', 'rechtszeker', 'garanti',
      'garantie', 'garantis', 'garanties', 'juridiquement sûr', 'garantito', 'garantita', 'garantiti', 'garantite', 'garanzia',
      'garantat', 'garantată', 'garanție', 'gwarantowany', 'gwarantowane', 'gwarancja', 'gwarantuje', 'zaručeně', 'zaručený',
      'záruka', 'garantováno', 'garantált', 'garancia', 'jogbiztos', 'гарантирано', 'гарантиран', 'гаранция', 'garantiert',
      'gerichtsfest', 'rechtssicher',
    ].join('|') +
    ')(?!\\p{L})',
  'iu',
);
const ZUSAGE_DE = /garant|gewähr|rechtssicher|gerichtsfest/i;

/** Ersatz-/Steuerzeichen (Zeilenumbruch und Tab sind erlaubt) */
export const KAPUTTE_ZEICHEN = /[\uFFFD\u0000-\u0008\u000B\u000C\u000E-\u001F]/;
const woerter = (t) => t.toLowerCase().match(/\p{L}+/gu) ?? [];
const platzhalter = (t) => [...t.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
const tags = (t) => [...t.matchAll(/<\/?([a-zA-Z][\w-]*)/g)].map((m) => m[1].toLowerCase()).sort().join(',');
const rand = (t) => [/^\s*/.exec(t)[0], /\s*$/.exec(t)[0]].join('|');
/** Teile, deren Übersetzung OHNE das führende Leerzeichen des Deutschen stehen muss: Das Deutsche klebt sie an ein Wort
 *  („stornierte“ + „ Einträge“), die Satzvorlage der anderen Sprachen setzt den Abstand selbst („{{storno}} {{w}}“) —
 *  mit Leerzeichen gäbe das „3  entrées annulées“ (Gesamtprüfung 17.12.). Gilt für alle Mehrzahl-Formen des Schlüssels. */
export const OHNE_FUEHRENDES_LEERZEICHEN = new Set(['wd.schadenfallAkte.eintraege']);

/** Befunde für eine Übersetzung (leer = in Ordnung) */
export function pruefeText(s, de, t, k = '') {
  const b = [];
  if (typeof t !== 'string' || !t.trim()) return de.trim() ? ['leer'] : [];
  if (KAPUTTE_ZEICHEN.test(t) && !KAPUTTE_ZEICHEN.test(de)) b.push(`Ersatz-/Steuerzeichen U+${t.codePointAt(t.search(KAPUTTE_ZEICHEN)).toString(16).toUpperCase().padStart(4, '0')}`);
  if (platzhalter(de) !== platzhalter(t)) b.push(`Platzhalter: deutsch {${platzhalter(de)}} — hier {${platzhalter(t)}}`);
  if (tags(de) !== tags(t)) b.push(`HTML-Tags: deutsch [${tags(de)}] — hier [${tags(t)}]`);
  if (OHNE_FUEHRENDES_LEERZEICHEN.has(k.replace(/#\w+$/, ''))) {
    if (/^\s/.test(t) || /\s$/.test(t) !== /\s$/.test(de)) b.push(`Leerraum am Rand: ohne führendes Leerzeichen (Satzvorlage setzt den Abstand), hier ${JSON.stringify(rand(t))}`);
  } else if (rand(de) !== rand(t)) b.push(`Leerraum am Rand anders (deutsch ${JSON.stringify(rand(de))}, hier ${JSON.stringify(rand(t))})`);
  const deW = new Set(woerter(de));
  const ohnePh = t.replace(/\{\{\w+\}\}/g, ' ');
  const erlaubt = new Set(AUCH_DORT[s] ?? []);
  const reste = [...new Set(woerter(ohnePh).filter((w) => DEUTSCH.includes(w) && !erlaubt.has(w)))];
  if (reste.length) b.push(`deutsche Wörter: ${reste.join(', ')}`);
  const fremd = [...new Set((ohnePh.match(/\p{L}+/gu) ?? []).filter((w) => (/[ßẞ]/.test(w) || FREMDE_UMLAUTE[s]?.test(w)) && !deW.has(w.toLowerCase()) && !NAMEN.has(w.toLowerCase())))];
  if (fremd.length) b.push(`ß/Umlaut aus dem Deutschen: ${fremd.join(', ')}`);
  if (t === de && woerter(de.replace(/\{\{\w+\}\}/g, ' ')).some((w) => (DEUTSCH.includes(w) && !erlaubt.has(w)) || (/[äöüß]/.test(w) && !NAMEN.has(w)))) b.push('unverändert deutsch');
  if (ZUSAGE.test(t) && !ZUSAGE_DE.test(de)) b.push(`Zusage, die das Deutsche nicht macht: ${ZUSAGE.exec(t)[0]}`);
  return b;
}

/** deutsche Texte (alle Teile) und Mehrzahl-Schlüssel */
export function deutschUndMehrzahl() {
  const teile = readdirSync(path.join(W, 'src/i18n/de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const DE = deutschLaden(teile.map((t) => path.join(W, 'src/i18n/de', `${t}.ts`)));
  const MEHRZAHL = new Set(['umbau.json', 'umbau-od.json', 'umbau-td.json', 'umbau-cd.json', 'umbau-dk.json', 'umbau-kd.json'].flatMap((d) => JSON.parse(readFileSync(path.join(HIER, d), 'utf8')).mehrzahl ?? []));
  return { DE, MEHRZAHL, teile };
}

/** Prüfung einer Sprache: { gesamt, fehlt: [schlüssel], befunde: [[schlüssel, befund]] } */
export function pruefeSprache(s, { DE, MEHRZAHL, teile } = deutschUndMehrzahl()) {
  const L = Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(W, 'src/i18n', s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  const formen = noetigeFormen(s);
  const fehlt = [];
  const befunde = [];
  for (const [k, de] of Object.entries(DE)) {
    if (L[k] === undefined) fehlt.push(k);
    else for (const x of pruefeText(s, de, L[k], k)) befunde.push([k, x]);
    if (!MEHRZAHL.has(k)) continue;
    for (const c of formen) {
      const f = L[`${k}#${c}`];
      if (f === undefined) fehlt.push(`${k}#${c}`);
      else for (const x of pruefeText(s, de, f, k)) befunde.push([`${k}#${c}`, x]);
    }
  }
  const unbekannt = Object.keys(L).filter((k) => DE[k.replace(/#\w+$/, '')] === undefined);
  for (const k of unbekannt) befunde.push([k, 'Schlüssel gibt es im Deutschen nicht']);
  return { gesamt: Object.keys(DE).length, fehlt, befunde };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const nurBefunde = process.argv.includes('--nur-befunde');
  const wahl = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const basis = deutschUndMehrzahl();
  let schlecht = false;
  for (const s of wahl.length ? wahl : SPRACHEN) {
    const r = pruefeSprache(s, basis);
    const voll = r.fehlt.length === 0;
    console.log(`${s}: ${r.gesamt - r.fehlt.filter((k) => !k.includes('#')).length}/${r.gesamt} Texte${voll ? ' (vollständig)' : `, fehlen ${r.fehlt.length} (inkl. Mehrzahl-Formen)`}, ${r.befunde.length} Befunde`);
    for (const [k, x] of r.befunde.slice(0, 40)) console.log(`   ${k}: ${x}`);
    if (r.befunde.length > 40) console.log(`   … und ${r.befunde.length - 40} weitere`);
    if (r.befunde.length || (!voll && !nurBefunde)) schlecht = true;
  }
  process.exit(schlecht ? 1 : 0);
}
