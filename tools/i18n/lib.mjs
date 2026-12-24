// Mehrsprachigkeit Dashboard (16.12.2026) — Umbau und Rückbau der Texte, gemeinsam für das Werkzeug (tools/i18n/umbau.mjs)
// und die Tests (tests/i18n-deutsch-unveraendert.test.mjs, tests/i18n-quelle.mjs).
//
// UMBAU: deutsche Texte im Quelltext → t('schlüssel'), der deutsche Wortlaut wandert unverändert nach src/i18n/de/<teil>.ts.
//   Formen (nur diese, damit der Rückbau eindeutig ist):
//    A  'Text' / "Text" / `Text`             → t('k')
//    B  JSX-Text  >Text<                      → {t('k')}             (Wert = Text, wie React ihn zeigt: Leerraum-Regel + Entities)
//    C  `Text ${x} mehr`                       → t('k', { x })        (Platzhalter {{x}}; Ausdruck unverändert)
//    D  JSX  Text {x} mehr  (x: string/number) → {t('k', { x })}     (nur wenn der Typ-Prüfer string/number sagt)
//    E  attr="Text"                            → attr={t('k')}
//    F  'de-DE' als Gebietsschema               → gebiet('de-DE')
//    M  Markup (HTML/SVG/XML) mit Text          → `<p class="x">${$t('k', { tag1: '<b>' })}</p>` — Tags bleiben im Code
//       (Literale), ins Wörterbuch kommt nur der Text; Inline-Tags mitten im Satz als Platzhalter {{tagN}};
//       lang="de" → lang="${$sprache()}" (Sprache des Dokuments = Sprache, in der es gebaut wird)
//   Gespeicherte Werte (insert/update/upsert/rpc) und technische Zeichenketten bleiben, wie sie sind.
//   Auf Modulebene: Objekt-Eigenschaft = Text → Getter (get x() { return $t('k'); }) — wird erst beim Lesen übersetzt, so
//   folgen auch Tabellen wie STATUS_TEXT einer vorübergehend anderen Sprache (inSprache: Nachweise in der Berichtssprache,
//   $deutsch: gespeicherte Werte immer Deutsch).
//   Modulebene: const X = <reiner Text mit $t> → const $X = () => …; let X = $X(); $modulText(() => (X = $X())) — der Kern
//   berechnet solche Konstanten bei jedem Sprachwechsel neu (Importe sehen den neuen Wert).
//   „speichern“ (Ausnahmen-Datei): ohne Platzhalter $tDe('k'), mit Platzhaltern $deutsch(() => $t('k', {…})) — so sind
//   auch Teile in den Platzhaltern (Getter, verschachtelte Texte) Deutsch.
// RÜCKBAU: jeden Aufruf t/tDe('k', …) und gebiet('…') wieder durch den deutschen Text ersetzen; das Ergebnis muss
//   semantisch (Syntaxbaum: Knotenarten, Namen, Werte) GLEICH dem Stand vor dem Umbau sein → Deutsch zur Laufzeit gleich.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));
export const WURZEL = path.join(hier, '..', '..');
export const ts = createRequire(path.join(WURZEL, 'package.json'))('typescript');
const WOERTER = new Set(JSON.parse(readFileSync(path.join(hier, 'woerter.json'), 'utf8')));

// ------------------------------------------------------------------------------------------------ JSX-Text wie React
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', shy: '­', middot: '·', copy: '©', euro: '€', deg: '°', times: '×', rarr: '→', larr: '←', thinsp: ' ', zwj: '‍' };
/** null = unbekannte Entity (dann nicht umbauen) */
export function entitiesAufloesen(s) {
  let unbekannt = false;
  const out = s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    if (Object.prototype.hasOwnProperty.call(ENTITIES, e)) return ENTITIES[e];
    unbekannt = true;
    return m;
  });
  return unbekannt ? null : out;
}
const zeilenumbruch = (c) => c === 10 || c === 13 || c === 0x2028 || c === 0x2029;
const leerInZeile = (c) => c === 32 || c === 9 || c === 11 || c === 12 || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff || c === 0x85;
/** JSX-Text wie TypeScript/Babel/esbuild ihn ausgeben (fixupWhitespaceAndDecodeEntities); undefined = nichts */
export function jsxTextWert(text) {
  let acc;
  let erst = 0;
  let letzt = -1;
  const zeile = (z) => {
    const d = entitiesAufloesen(z);
    if (d === null) throw new Error('unbekannte Entity');
    acc = acc === undefined ? d : `${acc} ${d}`;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (zeilenumbruch(c)) {
      if (erst !== -1 && letzt !== -1) zeile(text.substr(erst, letzt - erst + 1));
      erst = -1;
    } else if (!leerInZeile(c)) {
      letzt = i;
      if (erst === -1) erst = i;
    }
  }
  if (erst !== -1) zeile(text.substr(erst));
  return acc;
}

// ------------------------------------------------------------------------------------------------ Erkennung „deutscher Text“
const BUCHSTABE = /[A-Za-zÄÖÜäöüß]/;
const UMLAUT = /[ÄÖÜäöüß]/;
/** Angezeigte deutsche Abkürzungen in Großbuchstaben, die sonst wie Kennungen aussehen (Objekt-Import: Spalte „PLZ“ —
 *  englische Vorlage zeigte „PLZ“, 16.12.) */
const KURZWORT_TEXT = new Set(['PLZ']);
/** Sieht die Zeichenkette nach angezeigtem Text aus (nicht nach Schlüssel, Klasse, Pfad, Format)? */
/** Technische Zeichenketten, die nach Text aussehen können (16.12.: Prüfung der Übersetzer) */
export function technischesMuster(s) {
  const roh = s.trim();
  const ph = roh.replace(/\{\{\w+\}\}/g, 'x');
  if (/<[a-zA-Z!?/][^>]*>/.test(roh)) {
    // Markup: nur Text, wenn außerhalb der Tags (und ohne CSS-Blöcke) noch sichtbare Wörter stehen
    const sichtbar = roh
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\{\{\w+\}\}/g, ' ')
      .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, ' ')
      .replace(/[^\s{}]*\{[^}]*\}/g, ' ');
    if (!/[A-Za-zÄÖÜäöüß]{2,}/.test(sichtbar)) return true;
  }
  if (/^Bearer\b/.test(roh)) return true; // Authorization-Kopf
  if (/^url\(/.test(roh)) return true; // SVG/CSS-Verweis
  if (/^(\d{3} )?\d+(\.\d+)?px [A-Za-z]/.test(roh)) return true; // Canvas-Schrift „700 12px Arial, sans-serif“
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(roh)) return true; // Domain
  if (/^[\w{}]+$/.test(roh) && /_/.test(ph) && !roh.replace(/\{\{\w+\}\}/g, '_').split('_').some((w) => WOERTER.has(w.toLowerCase()) || /^[A-ZÄÖÜ][a-zäöüß]+$/.test(w))) return true; // Kennung web_{{k}}_live (nicht: Dateiname WinterDex_Fahrten_…)
  // Spaltenliste für select(): „id, org_id, name“ / „, zustand“ / „{{COLS}}, abschnitte“
  if (/,/.test(ph) && /^\s*,?\s*[a-z_][a-z0-9_]*(\([^)]*\))?(\s*,\s*[a-z_][a-z0-9_]*(\([^)]*\))?)*\s*,?\s*$/.test(ph)) return true;
  return false;
}

/** Einzelwort in einem Platzhalter-Wert eines umgebauten Texts („wird“/„werden“, „jetzt“, „minus “) */
export function deutschesWortImWert(s) {
  if (!BUCHSTABE.test(s) || technischesMuster(s)) return false;
  const teile = s.trim().split(/\s+/).map((w) => w.replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '')).filter(Boolean);
  return teile.length > 0 && teile.some((w) => WOERTER.has(w.toLowerCase()) || UMLAUT.test(w) || /^[A-ZÄÖÜ][a-zäöüß]+$/.test(w));
}

export function siehtNachTextAus(s, jsx = false, mitMuster = true) {
  if (!BUCHSTABE.test(s)) return false;
  const roh = s.trim();
  if (!roh) return false;
  if (jsx) return true;
  if (mitMuster && technischesMuster(s)) return false;
  if (/^(https?:|mailto:|tel:|data:|blob:|\/|\.\/|\.\.\/|#|\?|&)/.test(roh)) return false;
  if (/\{\{|\}\}/.test(s)) return false;
  const teile = roh.split(/\s+/);
  if (teile.length === 1) {
    const w = teile[0];
    if (/^[A-ZÄÖÜ][a-zäöüß]+(-[A-ZÄÖÜa-zäöüß][a-zäöüß]+)*[.!?:…]?$/.test(w)) return true; // „Speichern“, „Glätte:“
    if (UMLAUT.test(w) && /^[A-Za-zÄÖÜäöüß-]+[.!?:…]?$/.test(w) && /^[A-ZÄÖÜ]/.test(w)) return true;
    if (KURZWORT_TEXT.has(w)) return true; // „PLZ“ als Spaltenkopf (Vorlage, Zuordnung)
    return false;
  }
  // mehrere Wörter: mindestens ein deutsches Wort (Wortliste), großgeschriebenes Wort oder Umlaut; keine Klassenliste/CSS
  if (teile.every((w) => /^[a-z0-9_:[\]./%#()-]+$/.test(w)) && !teile.some((w) => WOERTER.has(w.replace(/[^a-zäöüß]/g, '')))) return false;
  if (/^[a-z-]+\s*:\s*[^:]+;?$/.test(roh) && !UMLAUT.test(roh)) return false; // „color: red“
  return teile.some((w) => {
    const rein = w.replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g, '');
    return rein.length >= 2 && (WOERTER.has(rein.toLowerCase()) || UMLAUT.test(rein) || /^[A-ZÄÖÜ][a-zäöüß]+$/.test(rein));
  });
}

// ------------------------------------------------------------------------------------------------ Markup zerlegen (Form M)
/** Tags, die mitten im Satz stehen dürfen — im Text als Platzhalter {{tagN}}; alle anderen (auch <br>) trennen Abschnitte. */
const INLINE_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'small', 'sup', 'sub', 'span', 'a', 'code', 'mark', 'abbr', 'q', 'kbd', 'var', 'wbr']);
/** Enthält der Text Markup (Tags)? */
export const hatMarkup = (s) => /<[a-zA-Z!/][^<>]*>/.test(s);
/**
 * Markup-Text (mit {{platzhaltern}}) in Literal-Teile und Text-Teile zerlegen. Ergebnis: [{ literal }] | [{ text, tags }]
 * — text mit {{tagN}} für Inline-Tags mitten im Satz, tags = [[name, '<b>'], …]. Leerraum am Rand eines Texts bleibt im
 * Literal (Übersetzer müssen ihn nicht mitführen). Wird auch auf vorhandene Übersetzungen angewandt (gleiche Zerlegung →
 * gleiche Teile), deshalb rein und ohne Typ-Prüfer. Excel-Kopf/Fußzeile (<headerFooter>): &amp;P, &amp;N … sind Codes.
 */
export function markupZerlegen(de) {
  const excel = /<(headerFooter|oddFooter|oddHeader)>/.test(de);
  const re = excel
    ? /<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style\s*>|<script\b[\s\S]*?<\/script\s*>|<![^<>]*>|<\/?[a-zA-Z][^<>]*>|\{\{\w+\}\}|&amp;[A-Z]/g
    : /<!--[\s\S]*?-->|<style\b[\s\S]*?<\/style\s*>|<script\b[\s\S]*?<\/script\s*>|<![^<>]*>|<\/?[a-zA-Z][^<>]*>|\{\{\w+\}\}/g;
  const tok = [];
  let pos = 0;
  let m;
  while ((m = re.exec(de))) {
    if (m.index > pos) tok.push({ art: 'text', s: de.slice(pos, m.index) });
    const s = m[0];
    if (s.startsWith('{{')) tok.push({ art: 'ph', s });
    else if (s.startsWith('&amp;')) tok.push({ art: 'tag', s, inline: true });
    else {
      const n = /^<\/?([a-zA-Z][\w:-]*)/.exec(s)?.[1]?.toLowerCase();
      tok.push({ art: 'tag', s, inline: !!n && INLINE_TAGS.has(n) });
    }
    pos = m.index + s.length;
  }
  if (pos < de.length) tok.push({ art: 'text', s: de.slice(pos) });
  const out = [];
  const lit = (s) => {
    if (!s) return;
    const l = out[out.length - 1];
    if (l && l.literal !== undefined) l.literal += s;
    else out.push({ literal: s });
  };
  // Abschnitte: getrennt durch Block-Tags (alles außer INLINE_TAGS)
  let lauf = [];
  const abschnitt = () => {
    const r = lauf;
    lauf = [];
    const textig = (t) => t.art === 'text' && BUCHSTABE.test(t.s.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, ' '));
    let a = r.findIndex(textig);
    let b = r.length - 1 - [...r].reverse().findIndex(textig);
    if (a < 0) return r.forEach((t) => lit(t.s));
    while (a > 0 && r[a - 1].art !== 'tag') a--;
    while (b < r.length - 1 && r[b + 1].art !== 'tag') b++;
    const teil = r.slice(a, b + 1);
    let text = '';
    const tags = [];
    for (const t of teil) {
      if (t.art === 'tag') {
        const n = `tag${tags.length + 1}`;
        tags.push([n, t.s]);
        text += `{{${n}}}`;
      } else text += t.s;
    }
    const vorne = /^\s*/.exec(text)[0];
    const hinten = /\s*$/.exec(text.slice(vorne.length))[0];
    const kern = text.slice(vorne.length, text.length - hinten.length);
    const nurText = kern.replace(/\{\{\w+\}\}/g, ' ');
    r.slice(0, a).forEach((t) => lit(t.s));
    // zwischen Tags ist Text mit einem Wort (≥ 4 Buchstaben oder großgeschrieben) sichtbarer Text; „km“, „GPS“ bleiben stehen
    if (siehtNachTextAus(nurText, false, false) || deutschesWortImWert(nurText) || /[A-Za-zÄÖÜäöüß]{4,}|(^|[^A-Za-zÄÖÜäöüß])[A-ZÄÖÜ][a-zäöüß]/.test(nurText)) {
      lit(vorne);
      out.push({ text: kern, tags });
      lit(hinten);
    } else teil.forEach((t) => lit(t.s));
    r.slice(b + 1).forEach((t) => lit(t.s));
  };
  for (const t of tok) {
    if (t.art === 'tag' && !t.inline) {
      abschnitt();
      lit(t.s);
    } else lauf.push(t);
  }
  abschnitt();
  return out;
}

// ------------------------------------------------------------------------------------------------ Zusammenhang (technisch?)
const TECH_METHODEN = new Set([
  // Supabase / Speicher / Netz
  'from', 'select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'is', 'like', 'ilike', 'contains', 'containedBy', 'order', 'range',
  'filter', 'match', 'not', 'or', 'textSearch', 'channel', 'on', 'off', 'rpc', 'insert', 'update', 'upsert', 'delete', 'storage', 'upload',
  'download', 'createSignedUrl', 'createSignedUrls', 'getPublicUrl', 'remove', 'invoke', 'getItem', 'setItem', 'removeItem',
  'querySelector', 'querySelectorAll', 'getElementById', 'addEventListener', 'removeEventListener', 'createElement', 'setAttribute',
  'getAttribute', 'removeAttribute', 'hasAttribute', 'closest', 'matches', 'postMessage', 'matchMedia', 'dispatchEvent', 'setProperty',
  'getPropertyValue', 'append', 'set', 'get', 'has', 'getAll', 'navigate', 'replaceState', 'pushState', 'open', 'mark', 'measure',
  'register', 'json',
  // Zeichenketten
  'includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'split', 'replace', 'replaceAll', 'search', 'padStart', 'padEnd',
  'localeCompare', 'test', 'exec', 'join', 'normalize', 'charAt', 'at', 'toFixed', 'endsWithAny', 'getContext', 'toDataURL', 'toBlob',
]);
const TECH_FUNKTIONEN = new Set(['$t', '$tj', '$tDe', '$gebiet', 'fetch', 'require', 'import', 'RegExp', 'Date', 'URL', 'URLSearchParams', 'Headers', 'Request', 'Response', 'Blob', 'File', 'CustomEvent', 'Event', 'BroadcastChannel', 'Worker', 'useNavigate', 'navigate', 'structuredClone', 'encodeURIComponent', 'decodeURIComponent', 'atob', 'btoa', 'parseInt', 'parseFloat', 'Number', 'Symbol', 't', 'tDe', 'gebiet', 'clsx', 'cx', 'classNames', 'lazy']);
const TECH_EIGENSCHAFTEN = new Set(['id', 'key', 'type', 'typ', 'kind', 'art', 'status', 'rolle', 'role', 'className', 'class', 'href', 'to', 'path', 'pfad', 'url', 'src', 'icon', 'tone', 'variant', 'field', 'feld', 'spalte', 'column', 'table', 'tabelle', 'format', 'mime', 'mimeType', 'accept', 'lang', 'timeZone', 'zone', 'locale', 'method', 'mode', 'modus', 'event', 'bucket', 'schluessel', 'code', 'color', 'farbe', 'background', 'border', 'font', 'fontFamily', 'fontWeight', 'display', 'position', 'cursor', 'width', 'height', 'margin', 'padding', 'gap', 'align', 'justify', 'stroke', 'fill', 'd', 'viewBox', 'transform', 'transition', 'animation', 'opacity', 'zIndex', 'dateStyle', 'timeStyle', 'weekday', 'month', 'day', 'year', 'hour', 'minute', 'second', 'hourCycle', 'style', 'unit', 'currency', 'currencyDisplay', 'unitDisplay', 'notation', 'compactDisplay', 'signDisplay', 'useGrouping', 'numberingSystem', 'calendar', 'era', 'timeZoneName', 'dayPeriod', 'fractionalSecondDigits', 'formatMatcher', 'localeMatcher', 'cacheKey', 'storageKey', 'queryKey', 'rpc', 'funktion', 'aktion', 'action', 'target', 'rel', 'download', 'name', 'value', 'wert', 'testId', 'dataset', 'slug', 'route', 'anchor', 'filename', 'dateiname', 'datei', 'endung', 'extension', 'prefix', 'praefix', 'suffix', 'pattern', 'regex', 'muster', 'quelle', 'source', 'sprache', 'land', 'country', 'region', 'emoji', 'symbol']);
const TECH_ATTRIBUTE = new Set(['className', 'class', 'style', 'key', 'id', 'href', 'to', 'src', 'srcSet', 'type', 'name', 'value', 'defaultValue', 'role', 'htmlFor', 'target', 'rel', 'method', 'action', 'autoComplete', 'inputMode', 'pattern', 'accept', 'form', 'lang', 'dir', 'd', 'viewBox', 'fill', 'stroke', 'ref', 'as', 'mode', 'variant', 'size', 'tone', 'icon', 'color', 'align', 'width', 'height', 'xmlns', 'points', 'transform', 'strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'fillRule', 'clipRule', 'preserveAspectRatio', 'sandbox', 'referrerPolicy', 'loading', 'decoding', 'crossOrigin', 'download', 'enterKeyHint', 'autoCapitalize', 'spellCheck', 'min', 'max', 'step', 'list', 'scope', 'headers', 'colSpan', 'rowSpan', 'wrap', 'cols', 'rows', 'media', 'sizes', 'integrity', 'charSet', 'httpEquiv', 'content', 'property', 'tabIndex', 'accessKey', 'slot', 'is', 'part', 'kind', 'art', 'status', 'rolle', 'field', 'feld', 'path', 'pfad', 'url', 'zone', 'timeZone', 'locale', 'format', 'testId', 'cacheKey', 'storageKey', 'anchor', 'route', 'base', 'end', 'replace']);
const technischerAttributName = (n) =>
  TECH_ATTRIBUTE.has(n) || /^data-/.test(n) || /^aria-(?!label|description|valuetext|placeholder|roledescription)/.test(n) || /^on[A-Z]/.test(n);
const KONSOLE = new Set(['log', 'warn', 'error', 'info', 'debug', 'trace', 'group', 'groupEnd', 'time', 'timeEnd']);

function aufrufName(call) {
  const e = call.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return '';
}
/** Steht der Ausdruck in einem Zusammenhang, in dem eine Zeichenkette technisch ist (Vergleich, Schlüssel, Speichern …)? */
export function technischerZusammenhang(node) {
  let kind = node;
  let p = node.parent;
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isSatisfiesExpression?.(p) || ts.isNonNullExpression(p) || ts.isTypeAssertionExpression(p))) {
    kind = p;
    p = p.parent;
  }
  if (!p) return true;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p) || ts.isLiteralTypeNode(p) || ts.isImportTypeNode?.(p)) return true;
  if ((ts.isPropertyAssignment(p) || ts.isPropertySignature(p) || ts.isEnumMember(p) || ts.isMethodDeclaration(p) || ts.isPropertyDeclaration(p)) && p.name === kind) return true;
  if (ts.isComputedPropertyName(p)) return true;
  if (ts.isElementAccessExpression(p) && p.argumentExpression === kind) return true;
  if (ts.isBinaryExpression(p)) {
    const op = p.operatorToken.kind;
    const S = ts.SyntaxKind;
    if ([S.EqualsEqualsEqualsToken, S.ExclamationEqualsEqualsToken, S.EqualsEqualsToken, S.ExclamationEqualsToken, S.InKeyword, S.InstanceOfKeyword].includes(op)) return true;
  }
  if (ts.isCaseClause(p)) return true;
  if (ts.isPropertyAssignment(p) && p.initializer === kind) {
    const n = p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : '';
    if (TECH_EIGENSCHAFTEN.has(n)) return true;
  }
  if (ts.isTaggedTemplateExpression(p)) return true;
  // Wert in {…} eines technischen Attributs (className={…}, key={…}, to={…} …)
  for (let a = node; a && !ts.isSourceFile(a); a = a.parent) {
    if (ts.isJsxAttribute(a)) {
      if (technischerAttributName(a.name.getText())) return true;
      break;
    }
    if (ts.isFunctionLike(a) || ts.isJsxElement(a) || ts.isJsxSelfClosingElement(a)) break;
  }
  // Argument eines technischen Aufrufs — auch tiefer (Objekt im insert/update, Teil eines Pfads …)
  for (let a = node; a && !ts.isSourceFile(a); a = a.parent) {
    const q = a.parent;
    if (!q) break;
    if ((ts.isCallExpression(q) || ts.isNewExpression(q)) && q.arguments && q.arguments.includes(a)) {
      const n = ts.isCallExpression(q) ? aufrufName(q) : ts.isIdentifier(q.expression) ? q.expression.text : '';
      if (ts.isCallExpression(q) && q.expression.kind === ts.SyntaxKind.ImportKeyword) return true;
      const konsole = ts.isCallExpression(q) && ts.isPropertyAccessExpression(q.expression) && ts.isIdentifier(q.expression.expression) && q.expression.expression.text === 'console' && KONSOLE.has(n);
      if (TECH_METHODEN.has(n) || TECH_FUNKTIONEN.has(n) || konsole) {
        // insert/update/upsert/rpc: alles darin wird gespeichert → Deutsch bleibt
        return true;
      }
    }
    if (ts.isFunctionLike(a) || ts.isJsxElement(a) || ts.isJsxSelfClosingElement(a) || ts.isJsxFragment(a)) break;
  }
  return false;
}

// ------------------------------------------------------------------------------------------------ Schlüssel
const ASCII = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ß/g, 'ss');
export function schluesselStueck(text) {
  const w = ASCII(text.replace(/\{\{\w+\}\}/g, ' ')).match(/[A-Za-z0-9]+/g) ?? [];
  const s = w.slice(0, 4).map((x, i) => (i === 0 ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1).toLowerCase())).join('').slice(0, 32);
  return s && /^[a-z]/.test(s) ? s : `t${s}`;
}
/** Namensraum einer Datei: src/winterdex/aussendienst/Karte.tsx → wd.aussendienst.Karte */
export function namensraum(rel) {
  const r = rel.replace(/\\/g, '/').replace(/\.(tsx?|mts)$/, '');
  if (r.startsWith('src/winterdex/')) return `wd.${r.slice('src/winterdex/'.length).replace(/\//g, '.')}`;
  // ObjektDex-Bereich (21.12.2026, tools/i18n/umbau-od.mjs)
  if (r.startsWith('src/objektdex/')) return `od.${r.slice('src/objektdex/'.length).replace(/\//g, '.')}`;
  // TourDex-Bereich (24.12.2026, tools/i18n/umbau-td.mjs)
  if (r.startsWith('src/tourdex/')) return `td.${r.slice('src/tourdex/'.length).replace(/\//g, '.')}`;
  // CraftDex-Bereich (24.12.2026)
  if (r.startsWith('src/craftdex/')) return `cd.${r.slice('src/craftdex/'.length).replace(/\//g, '.')}`;
  // DokuDex-Bereich (24.12.2026)
  if (r.startsWith('src/dokudex/')) return `dk.${r.slice('src/dokudex/'.length).replace(/\//g, '.')}`;
  // KfzDex-Bereich (24.12.2026)
  if (r.startsWith('src/kfzdex/')) return `kd.${r.slice('src/kfzdex/'.length).replace(/\//g, '.')}`;
  return `rahmen.${r.replace(/^src\//, '').replace(/\//g, '.')}`;
}
const rahmenListen = {};
/** „rahmen“ aus umbau-od.json bzw. umbau-td.json */
function RAHMEN(app) {
  if (!rahmenListen[app]) {
    try {
      rahmenListen[app] = new Set(JSON.parse(readFileSync(path.join(WURZEL, 'tools', 'i18n', `umbau-${app}.json`), 'utf8')).rahmen ?? []);
    } catch {
      rahmenListen[app] = new Set();
    }
  }
  return rahmenListen[app];
}
/** Wörterbuch-Teil einer Datei (eine Datei src/i18n/de/<teil>.ts je Ordner) */
export function teilVon(rel) {
  const r = rel.replace(/\\/g, '/');
  if (r.startsWith('src/objektdex/')) {
    const o = r.slice('src/objektdex/'.length).split('/');
    return o.length === 1 ? 'od' : `od-${o[0]}`;
  }
  if (r.startsWith('src/tourdex/')) {
    const o = r.slice('src/tourdex/'.length).split('/');
    return o.length === 1 ? 'td' : `td-${o[0]}`;
  }
  if (r.startsWith('src/craftdex/')) return 'cd';
  if (r.startsWith('src/dokudex/')) return 'dk';
  if (r.startsWith('src/kfzdex/')) return 'kd';
  if (RAHMEN('td').has(r)) return 'td-rahmen';
  if (RAHMEN('kd').has(r)) return 'kd-rahmen';
  // Rahmen-Dateien, die erst der ObjektDex-Umbau erfasst (umbau-od.json „rahmen“) → eigener Teil (rahmen.ts gehört dem WinterDex-Umbau)
  if (RAHMEN('od').has(r)) return 'od-rahmen';
  if (!r.startsWith('src/winterdex/')) return 'rahmen';
  const ordner = r.slice('src/winterdex/'.length).split('/');
  return ordner.length === 1 ? 'wd' : `wd-${ordner[0]}`;
}

// ------------------------------------------------------------------------------------------------ Typ: string/number?
function nurTextOderZahl(checker, expr) {
  if (!checker) return false;
  let ty;
  try {
    ty = checker.getTypeAtLocation(expr);
  } catch {
    return false;
  }
  const F = ts.TypeFlags;
  const ok = (x) => (x.flags & (F.String | F.Number | F.StringLiteral | F.NumberLiteral | F.TemplateLiteral | F.StringMapping)) !== 0;
  if (ty.isUnion()) return ty.types.every(ok);
  return ok(ty);
}
const enthaeltJsx = (n) => {
  let ja = false;
  const lauf = (x) => {
    if (ja) return;
    if (ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x)) ja = true;
    else ts.forEachChild(x, lauf);
  };
  lauf(n);
  return ja;
};
const enthaeltText = (n) => {
  let ja = false;
  const lauf = (x) => {
    if (ja) return;
    if ((ts.isStringLiteral(x) || ts.isNoSubstitutionTemplateLiteral(x)) && siehtNachTextAus(x.text)) ja = true;
    else if (ts.isTemplateExpression(x)) ja = true;
    else ts.forEachChild(x, lauf);
  };
  lauf(n);
  return ja;
};
function platzhalterName(expr, belegt) {
  let n = '';
  let e = expr;
  while (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e)) e = e.expression;
  if (ts.isIdentifier(e)) n = e.text;
  else if (ts.isPropertyAccessExpression(e)) n = e.name.text;
  else if (ts.isCallExpression(e)) n = ts.isIdentifier(e.expression) ? e.expression.text : ts.isPropertyAccessExpression(e.expression) ? e.expression.name.text : '';
  n = ASCII(n).replace(/[^A-Za-z0-9_]/g, '');
  if (!/^[A-Za-z_]\w*$/.test(n) || n === 'count') n = 'w';
  let k = n;
  for (let i = 2; belegt.has(k); i++) k = `${n}${i}`;
  belegt.add(k);
  return k;
}
const jsStr = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')}'`;

// ================================================================================================ UMBAU
/**
 * @param sf ts.SourceFile (mit setParentNodes)
 * @param opt { rel, checker, ausnahmen:Set<text>, speichern:Set<text>, schluessel: Map<text,key> (geteilt je Datei) }
 * @returns { text, neu: [{key, de}], benutzt: Set<'t'|'tDe'|'gebiet'>, faelle: [{art, text, zeile}] }
 */
export function umbauen(sf, opt) {
  const quelle = sf.text;
  const ns = namensraum(opt.rel);
  const textZuKey = opt.schluessel ?? new Map();
  const belegt = new Set([...textZuKey.values()]);
  const neu = [];
  const benutzt = new Set();
  const faelle = [];
  const edits = []; // {start, end, bauen: () => string}
  const zeileVon = (n) => sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;

  // Schlüssel für JEDEN Kandidaten reservieren (auch Ausnahmen) — so bleiben sie stabil, wenn Ausnahmen dazukommen
  const verwendet = new Set();
  const zeichenVon = [];
  const locker = new Set();
  const ergebnisLiterale = (e) => {
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) || ts.isTemplateExpression(e)) return [e];
    if (ts.isParenthesizedExpression(e)) return ergebnisLiterale(e.expression);
    if (ts.isConditionalExpression(e)) return [...ergebnisLiterale(e.whenTrue), ...ergebnisLiterale(e.whenFalse)];
    if (ts.isBinaryExpression(e) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(e.operatorToken.kind)) return [...ergebnisLiterale(e.left), ...ergebnisLiterale(e.right)];
    if (ts.isBinaryExpression(e) && e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) return ergebnisLiterale(e.right);
    return [];
  };
  /** Platzhalter-Wert in einem Tag (<td class="${x}">) ist technisch */
  const imTag = (vorher) => vorher.lastIndexOf('<') > vorher.lastIndexOf('>');
  const lockerMerken = (werte, vorTexte) => werte.forEach(([, e], i) => {
    if (vorTexte && imTag(vorTexte[i])) return;
    for (const l of ergebnisLiterale(e)) locker.add(l);
  });
  const keyFuer = (de) => {
    if (textZuKey.has(de)) return textZuKey.get(de);
    const basis = `${ns}.${schluesselStueck(de)}`;
    let k = basis;
    for (let i = 2; belegt.has(k); i++) k = `${basis}${i}`;
    belegt.add(k);
    textZuKey.set(de, k);
    neu.push({ key: k, de });
    return k;
  };
  const ausgenommen = (de) => {
    keyFuer(de);
    return opt.ausnahmen?.has(de) || opt.ausnahmen?.has(de.trim());
  };
  // Literal-Typ verlangt (z. B. Streumittel = 'Splitt' | 'Salz' …, `as const`) → gespeicherter/technischer Wert
  const literalVerlangt = (node) => {
    let a = node;
    while (a.parent && (ts.isParenthesizedExpression(a.parent) || ts.isConditionalExpression(a.parent) || (ts.isBinaryExpression(a.parent) && [ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.AmpersandAmpersandToken].includes(a.parent.operatorToken.kind)))) a = a.parent;
    const p = a.parent;
    if (p && ts.isArrayLiteralExpression(p)) {
      let q = p.parent;
      while (q && ts.isParenthesizedExpression(q)) q = q.parent;
      if (q && (ts.isAsExpression(q) || ts.isSatisfiesExpression?.(q)) && q.type && q.type.getText(sf) === 'const') return true;
    }
    if (p && (ts.isAsExpression(p) || ts.isSatisfiesExpression?.(p)) && p.type && p.type.getText(sf) === 'const') return true;
    if (!opt.checker) return false;
    let ty;
    try {
      ty = opt.checker.getContextualType(node);
    } catch {
      return false;
    }
    if (!ty) return false;
    const F = ts.TypeFlags;
    const teile = ty.isUnion() ? ty.types : [ty];
    const literal = teile.some((x) => x.flags & F.StringLiteral);
    const frei = teile.some((x) => x.flags & (F.String | F.Any | F.Unknown | F.TemplateLiteral | F.StringMapping));
    return literal && !frei;
  };

  // Text eines Knotens mit allen inneren Änderungen
  const textMit = (node) => {
    const a = node.getStart(sf);
    const b = node.getEnd();
    const innen = edits.filter((e) => e.start >= a && e.end <= b && !(e.start === a && e.end === b)).sort((x, y) => x.start - y.start);
    let out = '';
    let pos = a;
    for (const e of innen) {
      if (e.start < pos) continue; // verschachtelt (schon im äußeren)
      out += quelle.slice(pos, e.start) + e.bauen();
      pos = e.end;
    }
    return out + quelle.slice(pos, b);
  };
  /** werte: [[name, Ausdruck]] oder [[name, { code }]] (fester Code, z. B. ein Tag als Literal) */
  const aufruf = (de, werte, jsxGruppe = false) => {
    const k = keyFuer(de);
    verwendet.add(k);
    // gespeichert → Deutsch: ohne Platzhalter $tDe, mit Platzhaltern $deutsch(() => $t(…)) (auch die Platzhalter-Teile)
    const deutsch = !!(opt.speichern?.has(de) || opt.speichern?.has(de.trim()));
    let f = deutsch && !werte.length ? '$tDe' : '$t';
    benutzt.add(f);
    // JSX-Text mit Platzhaltern (Form D) heißt $tj — der Rückbau macht daraus wieder Text {Ausdruck} Text
    if (jsxGruppe && werte.length) {
      f = '$tj';
      benutzt.add(f);
    }
    const wert = (n, ex) => (ex && ex.code !== undefined ? `${n}: ${ex.code}` : ts.isIdentifier(ex) && ex.text === n ? n : `${n}: ${textMit(ex)}`);
    const call = !werte.length ? `${f}('${k}')` : `${f}('${k}', { ${werte.map(([n, ex]) => wert(n, ex)).join(', ')} })`;
    if (deutsch && werte.length) {
      benutzt.add('$deutsch');
      return `$deutsch(() => ${call})`;
    }
    return call;
  };

  // „uebersetzen“: Text (oder {text, in: Name der umgebenden Deklaration}) — erzwingen nur dort
  const erzwingenHier = (node, text) => {
    if (!opt.erzwingen?.has(text)) return false;
    const nur = opt.erzwingen.get(text);
    if (!nur) return true;
    for (let a = node.parent; a && !ts.isSourceFile(a); a = a.parent) if (ts.isVariableDeclaration(a) && ts.isIdentifier(a.name) && nur.has(a.name.text)) return true;
    return false;
  };

  // Modulebene: Objekt-Eigenschaft = Text → Getter (übersetzt erst beim Lesen; folgt inSprache/$deutsch)
  const modulEigenschaft = (node) => {
    const p = node.parent;
    if (!p || !ts.isPropertyAssignment(p) || p.initializer !== node || !ts.isObjectLiteralExpression(p.parent)) return null;
    for (let a = p.parent; a && !ts.isSourceFile(a); a = a.parent) if (ts.isFunctionLike(a) || ts.isClassLike(a)) return null;
    return p;
  };
  const einsetzen = (node, bauen) => {
    const p = modulEigenschaft(node);
    if (p) edits.push({ start: p.getStart(sf), end: p.getEnd(), bauen: () => `get ${p.name.getText(sf)}() { return ${bauen()}; }` });
    else edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen });
  };

  // Form M: Markup (HTML/SVG/XML) — Tags bleiben Literale im Code, nur der Text geht ins Wörterbuch
  const tplRoh = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\r/g, '\\r').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const imTagNamen = (de) => new Set([...de.matchAll(/<[^<>]*>/g)].flatMap((m) => [...m[0].matchAll(/\{\{(\w+)\}\}/g)].map((x) => x[1])));
  const markupBauen = (de, werte) => {
    const teile = markupZerlegen(de);
    const frei = (x) => x.text !== undefined && !(opt.ausnahmen?.has(x.text) || opt.ausnahmen?.has(x.text.trim()));
    if (!teile.some(frei)) return null;
    const ex = new Map(werte);
    const mitTags = (x) => x.tags.reduce((s, [n, tag]) => s.split(`{{${n}}}`).join(tag), x.text);
    const literal = (s) =>
      s
        .split(/(\{\{\w+\}\}|\blang="de")/)
        .map((teil) => {
          const m = /^\{\{(\w+)\}\}$/.exec(teil);
          if (m && ex.has(m[1])) return `\${${textMit(ex.get(m[1]))}}`;
          if (teil === 'lang="de"') {
            benutzt.add('$sprache');
            return 'lang="${$sprache()}"';
          }
          return tplRoh(teil);
        })
        .join('');
    const tagCode = (tag) => (/\{\{\w+\}\}/.test(tag) ? `\`${literal(tag)}\`` : jsStr(tag));
    return () =>
      '`' +
      teile
        .map((x) => {
          if (x.literal !== undefined) return literal(x.literal);
          if (!frei(x)) return literal(mitTags(x));
          const tags = new Map(x.tags);
          const w = [];
          for (const m of x.text.matchAll(/\{\{(\w+)\}\}/g)) {
            if (w.some(([n]) => n === m[1])) continue;
            if (tags.has(m[1])) w.push([m[1], { code: tagCode(tags.get(m[1])) }]);
            else if (ex.has(m[1])) w.push([m[1], ex.get(m[1])]);
          }
          return `\${${aufruf(x.text, w)}}`;
        })
        .join('') +
      '`';
  };

  // --- B/D: JSX-Kinder in Gruppen
  const jsxGruppen = (el) => {
    const kinder = el.children;
    let i = 0;
    while (i < kinder.length) {
      const c = kinder[i];
      if (!ts.isJsxText(c)) {
        i++;
        continue;
      }
      // Gruppe: Text (Ausdruck Text)* — Ausdruck nur string/number ohne JSX/Text darin
      let j = i;
      let ende = i;
      while (j + 2 < kinder.length) {
        const ex = kinder[j + 1];
        const nach = kinder[j + 2];
        if (!ts.isJsxExpression(ex) || !ex.expression || ex.dotDotDotToken || !ts.isJsxText(nach)) break;
        if (enthaeltJsx(ex.expression) || enthaeltText(ex.expression) || !nurTextOderZahl(opt.checker, ex.expression)) break;
        j += 2;
        ende = j;
      }
      const teile = kinder.slice(i, ende + 1);
      let de = '';
      const werte = [];
      const namen = new Set();
      let kaputt = false;
      for (const t of teile) {
        if (ts.isJsxText(t)) {
          let w;
          try {
            w = jsxTextWert(t.getFullText(sf));
          } catch {
            kaputt = true;
            break;
          }
          de += w ?? '';
        } else {
          const n = platzhalterName(t.expression, namen);
          werte.push([n, t.expression]);
          de += `{{${n}}}`;
        }
      }
      const nurText = de.replace(/\{\{\w+\}\}/g, '');
      if (!kaputt && siehtNachTextAus(nurText, true) && !ausgenommen(de) && !/\{\{(?!\w+\}\})|\}\}/.test(nurText)) {
        const erstes = teile[0];
        const letztes = teile[teile.length - 1];
        const rohA = erstes.getFullText(sf);
        const rohB = letztes.getFullText(sf);
        // Leerraum mit Zeilenumbruch am Rand bleibt stehen (wirkt nicht), Leerzeichen in der Zeile stecken im Wert
        const vorne = /^\s*\n\s*/.exec(rohA)?.[0] ?? '';
        const hinten = /\s*\n\s*$/.exec(rohB)?.[0] ?? '';
        const start = erstes.getFullStart() + vorne.length;
        const end = letztes.getEnd() - hinten.length;
        const wertefix = werte;
        lockerMerken(werte, null);
        // Zeichen, die im Quelltext als Entity standen (&amp; &nbsp; …) — nur für den „natürlichen“ Rückbau der Quelltext-Tests
        const paare = new Map();
        for (const t of teile) if (ts.isJsxText(t)) for (const m of t.getFullText(sf).matchAll(/&(#\d+|#x[\da-f]+|[a-z]+);/gi)) paare.set(entitiesAufloesen(m[0]), m[0]);
        if (paare.size) zeichenVon.push([de, [...paare]]);
        edits.push({ start, end, bauen: () => `{${aufruf(de, wertefix, true)}}` });
        faelle.push({ art: teile.length > 1 ? 'D' : 'B', text: de, zeile: zeileVon(erstes) });
      }
      i = ende + 1;
    }
  };

  const lauf = (node) => {
    // JSX-Kinder
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) jsxGruppen(node);

    // E: Attribut="Text"
    if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const name = node.name.getText(sf);
      const roh = node.initializer.text;
      const wert = entitiesAufloesen(roh);
      if (wert !== null && !technischerAttributName(name) && siehtNachTextAus(wert) && !ausgenommen(wert)) {
        const ini = node.initializer;
        edits.push({ start: ini.getStart(sf), end: ini.getEnd(), bauen: () => `{${aufruf(wert, [])}}` });
        faelle.push({ art: 'E', text: wert, zeile: zeileVon(node) });
      }
      return;
    }

    // F: Gebietsschema
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && /^de(-(DE|AT|CH|LI))?$/.test(node.text) && !(node.parent && ts.isJsxAttribute(node.parent))) {
      const p = node.parent;
      const alsArgument = p && (ts.isCallExpression(p) || ts.isNewExpression(p)) && p.arguments?.includes(node);
      const n = alsArgument ? (ts.isCallExpression(p) ? aufrufName(p) : ts.isPropertyAccessExpression(p.expression) ? p.expression.name.text : '') : '';
      const gebietsAufruf = /^(toLocaleString|toLocaleDateString|toLocaleTimeString|DateTimeFormat|NumberFormat|Collator|PluralRules|RelativeTimeFormat|ListFormat|DisplayNames|Segmenter|localeCompare)$/.test(n);
      const konstante = p && ts.isVariableDeclaration(p) && p.initializer === node;
      if (gebietsAufruf || konstante) {
        benutzt.add('$gebiet');
        const txt = node.getText(sf);
        edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen: () => `$gebiet(${txt})` });
        faelle.push({ art: 'F', text: node.text, zeile: zeileVon(node) });
        return;
      }
    }

    // A: 'Text'
    if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !(node.parent && (ts.isJsxAttribute(node.parent) || ts.isImportDeclaration(node.parent)))) {
      // Markup: Text ist, was markupZerlegen als Text erkennt (Wörter zwischen Tags), nicht der ganze String mit Tags
      // „uebersetzen“ (Ausnahmen-Datei): Text, den die Erkennung nicht als Text sieht (ein Wort wie „Strecken-Nachweis“)
      const erzwungen = erzwingenHier(node, node.text);
      const textig = erzwungen || (hatMarkup(node.text) ? markupZerlegen(node.text).some((x) => x.text !== undefined) : locker.has(node) ? deutschesWortImWert(node.text) : siehtNachTextAus(node.text));
      if (textig && !technischerZusammenhang(node) && !/\{\{|\}\}/.test(node.text) && !literalVerlangt(node) && !ausgenommen(node.text)) {
        const de = node.text;
        if (hatMarkup(de)) {
          const bau = markupBauen(de, []);
          if (bau) {
            einsetzen(node, bau);
            faelle.push({ art: 'M', text: de, zeile: zeileVon(node) });
          }
        } else {
          einsetzen(node, () => aufruf(de, []));
          faelle.push({ art: 'A', text: de, zeile: zeileVon(node) });
        }
      }
      return;
    }

    // C: `Text ${x}`
    if (ts.isTemplateExpression(node) && !(node.parent && ts.isTaggedTemplateExpression(node.parent))) {
      const statisch = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)];
      const nurText = statisch.join(' ');
      // technische Muster am ganzen Text mit Platzhaltern prüfen („{{COLS}}, abschnitte“), nicht an den Bruchstücken
      const mitPh = node.head.text + node.templateSpans.map((s) => '{{x}}' + s.literal.text).join('');
      // „uebersetzen“: auch Templates, geschrieben mit {{x}} je Platzhalter („{{x}} von {{x}}“)
      const erzwungen = erzwingenHier(node, mitPh);
      const textig = erzwungen || (hatMarkup(mitPh) ? markupZerlegen(mitPh).some((x) => x.text !== undefined) : locker.has(node) ? deutschesWortImWert(nurText) : siehtNachTextAus(nurText, false, false));
      if (textig && (erzwungen || !technischesMuster(mitPh)) && !technischerZusammenhang(node) && !/\{\{|\}\}/.test(nurText)) {
        const namen = new Set();
        const werte = [];
        let de = node.head.text;
        for (const s of node.templateSpans) {
          const n = platzhalterName(s.expression, namen);
          werte.push([n, s.expression]);
          de += `{{${n}}}${s.literal.text}`;
        }
        if (!literalVerlangt(node) && !ausgenommen(de)) {
          if (hatMarkup(de)) {
            const bau = markupBauen(de, werte);
            if (bau) {
              const imTag = imTagNamen(de);
              lockerMerken(werte.filter(([n]) => !imTag.has(n)), null);
              einsetzen(node, bau);
              faelle.push({ art: 'M', text: de, zeile: zeileVon(node) });
            }
          } else {
            const vorTexte = [];
            let bisher = node.head.text;
            for (const s of node.templateSpans) {
              vorTexte.push(bisher);
              bisher += 'x' + s.literal.text;
            }
            lockerMerken(werte, vorTexte);
            einsetzen(node, () => aufruf(de, werte));
            faelle.push({ art: 'C', text: de, zeile: zeileVon(node) });
          }
        }
      }
      // Ausdrücke darin weiter durchsuchen (innere Texte)
    }
    ts.forEachChild(node, lauf);
  };
  lauf(sf);
  // nur tatsächlich ersetzte Texte ins Wörterbuch (Aufrufe werden erst beim Zusammensetzen gebaut)
  const fertig = () => neu.filter((e) => verwendet.has(e.key));
  const jsxZeichen = () => Object.fromEntries(zeichenVon.map(([de, p]) => [textZuKey.get(de), p]));
  if (!edits.length) return { text: quelle, neu: [], benutzt, faelle, jsxZeichen: {} };

  // äußere Änderungen anwenden (innere stecken über textMit in ihnen)
  const aussen = edits
    .slice()
    .sort((x, y) => x.start - y.start || y.end - x.end)
    .filter((e, i, arr) => !arr.some((o, j) => j !== i && o.start <= e.start && o.end >= e.end && (o.start !== e.start || o.end !== e.end)));
  let out = '';
  let pos = 0;
  for (const e of aussen) {
    if (e.start < pos) continue;
    out += quelle.slice(pos, e.start) + e.bauen();
    pos = e.end;
  }
  out += quelle.slice(pos);
  const m = modulTexteBauen(out, opt.rel);
  if (m.n) benutzt.add('$modulText');
  return { text: m.text, neu: fertig(), benutzt, faelle, jsxZeichen: jsxZeichen() };
}

// ------------------------------------------------------------------------------------------------ Modul-Texte
const I18N_TEXT_AUFRUF = new Set(['$t', '$tj', '$gebiet']);
const REINE_METHODE = new Set(['join', 'trim', 'replace', 'toLowerCase', 'toUpperCase', 'slice', 'concat', 'toFixed', 'toString']);
/** Reiner Text-Ausdruck mit Übersetzung (ohne Funktionen, new, JSX, fremde Aufrufe) — gefahrlos neu zu berechnen */
function nurTextAusdruck(init) {
  let uebersetzt = false;
  let rein = true;
  const lauf = (x) => {
    if (!rein) return;
    if (ts.isFunctionLike(x) || ts.isNewExpression(x) || ts.isJsxElement(x) || ts.isJsxSelfClosingElement(x) || ts.isJsxFragment(x) || ts.isClassLike(x)) {
      rein = false;
      return;
    }
    if (ts.isCallExpression(x)) {
      if (ts.isIdentifier(x.expression) && I18N_TEXT_AUFRUF.has(x.expression.text)) uebersetzt = true;
      else if (!(ts.isIdentifier(x.expression) && x.expression.text === '$tDe') && !(ts.isPropertyAccessExpression(x.expression) && REINE_METHODE.has(x.expression.name.text))) {
        rein = false;
        return;
      }
    }
    ts.forEachChild(x, lauf);
  };
  lauf(init);
  return rein && uebersetzt;
}
/**
 * Modulebene: `const X = <Text mit $t>` wird beim Laden EINMAL berechnet — Nachweise in der Berichtssprache (inSprache)
 * und gespeicherte Werte ($deutsch) brauchen ihn aber in einer anderen Sprache. Daraus wird
 *   const $X = (): T => <Text>;  export let X: T = $X();  $modulText(() => (X = $X()));
 * — der Kern berechnet X bei jedem Sprachwechsel neu (Importe sehen den neuen Wert: ESM-Bindungen sind lebendig).
 */
function modulTexteBauen(text, rel) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const edits = [];
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st) || !(st.declarationList.flags & ts.NodeFlags.Const) || st.declarationList.declarations.length !== 1) continue;
    const d = st.declarationList.declarations[0];
    if (!ts.isIdentifier(d.name) || !d.initializer || !nurTextAusdruck(d.initializer)) continue;
    const mods = (st.modifiers ?? []).map((m) => m.getText(sf));
    if (mods.some((m) => m !== 'export')) continue;
    const x = d.name.text;
    const typ = d.type ? `: ${d.type.getText(sf)}` : '';
    const init = d.initializer.getText(sf);
    const body = ts.isObjectLiteralExpression(d.initializer) ? `(${init})` : init;
    const exp = mods.length ? 'export ' : '';
    edits.push({ start: st.getStart(sf), end: st.getEnd(), neu: `const $${x} = ()${typ} => ${body};${nl}${exp}let ${x}${typ} = $${x}();${nl}$modulText(() => (${x} = $${x}()));` });
  }
  let out = text;
  for (const e of edits.reverse()) out = out.slice(0, e.start) + e.neu + out.slice(e.end);
  return { text: out, n: edits.length };
}
/** Rückbau von modulTexteBauen: die drei Anweisungen wieder zu `const X: T = <Text>;` */
function modulTexteZurueck(text, rel) {
  if (!text.includes('$modulText(')) return text;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const st = sf.statements;
  const edits = [];
  for (let i = 0; i + 2 < st.length; i++) {
    const [a, b, c] = [st[i], st[i + 1], st[i + 2]];
    if (!ts.isVariableStatement(a) || !ts.isVariableStatement(b) || !ts.isExpressionStatement(c)) continue;
    const da = a.declarationList.declarations[0];
    const db = b.declarationList.declarations[0];
    if (!da || !db || !ts.isIdentifier(da.name) || !ts.isIdentifier(db.name) || da.name.text !== '$' + db.name.text) continue;
    if (!da.initializer || !ts.isArrowFunction(da.initializer) || ts.isBlock(da.initializer.body)) continue;
    if (!ts.isCallExpression(c.expression) || !ts.isIdentifier(c.expression.expression) || c.expression.expression.text !== '$modulText') continue;
    let body = da.initializer.body;
    if (ts.isParenthesizedExpression(body) && ts.isObjectLiteralExpression(body.expression)) body = body.expression;
    const typ = db.type ? `: ${db.type.getText(sf)}` : '';
    const exp = (b.modifiers ?? []).some((m) => m.getText(sf) === 'export') ? 'export ' : '';
    edits.push({ start: a.getStart(sf), end: c.getEnd(), neu: `${exp}const ${db.name.text}${typ} = ${body.getText(sf)};` });
    i += 2;
  }
  let out = text;
  for (const e of edits.reverse()) out = out.slice(0, e.start) + e.neu + out.slice(e.end);
  return out;
}

/** Import-Zeilen für den Kern und den deutschen Teil nach dem letzten Import einfügen */
export function importeEinfuegen(text, rel, benutzt) {
  const tiefe = rel.replace(/\\/g, '/').split('/').length - 2; // src/x.ts → 0, src/winterdex/x.ts → 1
  const zu = tiefe === 0 ? './i18n/' : '../'.repeat(tiefe) + 'i18n/';
  const namen = ['$t', '$tj', '$tDe', '$gebiet', '$deutsch', '$sprache', '$modulText'].filter((n) => benutzt.has(n));
  const zeilen = [];
  if (namen.length) zeilen.push(`import { ${namen.join(', ')} } from '${zu}index.ts';`);
  if (benutzt.has('$t') || benutzt.has('$tj') || benutzt.has('$tDe')) zeilen.push(`import '${zu}de/${teilVon(rel)}.ts';`);
  if (!zeilen.length) return text;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const imps = sf.statements.filter((s) => ts.isImportDeclaration(s));
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  if (!imps.length) {
    // nach Kopf-Kommentaren
    const erste = sf.statements[0];
    const pos = erste ? erste.getStart(sf) : text.length;
    return text.slice(0, pos) + zeilen.join(nl) + nl + (erste ? nl : '') + text.slice(pos);
  }
  const pos = imps[imps.length - 1].getEnd();
  return text.slice(0, pos) + nl + zeilen.join(nl) + text.slice(pos);
}

// ================================================================================================ MEHRZAHL
// Deutsch kennt eins/sonst; Polnisch, Tschechisch, Rumänisch (2–4, 5+, 0) und Französisch (0 = eins) mehr. Die Zähl-Ternäre
// im Quelltext (n === 1 ? 'Objekt' : 'Objekte') bleiben, wie sie sind; der Mehrzahl-Zweig bekommt den Zählwert als '#' mit —
// t() nimmt dann in einer anderen Sprache die Form „<schlüssel>#few|many|one“ nach Intl.PluralRules (wie die App), sonst den
// Schlüssel selbst. Auf Deutsch ohne jede Wirkung (kein {{#}} im Text; der Rückbau lässt ungenutzte Werte weg).
const MEHRZAHL_AUFRUF = new Set(['$t', '$tj']);
/** Zählwert ohne Nebenwirkung: Name, Eigenschaft (auch ?.), .length, x! — keine Aufrufe */
function einfacherZaehler(n) {
  if (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n)) return einfacherZaehler(n.expression);
  if (ts.isIdentifier(n)) return true;
  if (ts.isPropertyAccessExpression(n)) return einfacherZaehler(n.expression);
  if (ts.isElementAccessExpression(n)) return einfacherZaehler(n.expression) && (ts.isStringLiteral(n.argumentExpression) || ts.isNumericLiteral(n.argumentExpression));
  return false;
}
const ohneKlammern = (n) => (ts.isParenthesizedExpression(n) ? ohneKlammern(n.expression) : n);
/** Bedingung „x === 1“ (Mehrzahl im Sonst-Zweig) bzw. „x !== 1“, „x > 1“, „x >= 2“ (Mehrzahl im Dann-Zweig) */
function zaehlBedingung(cond) {
  const c = ohneKlammern(cond);
  if (!ts.isBinaryExpression(c) || !ts.isNumericLiteral(c.right) || !einfacherZaehler(c.left)) return null;
  const k = ts.SyntaxKind;
  const op = c.operatorToken.kind;
  const v = c.right.text;
  if (v === '1' && (op === k.EqualsEqualsEqualsToken || op === k.EqualsEqualsToken || op === k.LessThanEqualsToken)) return { x: c.left, mehr: 'sonst' };
  if (v === '1' && (op === k.ExclamationEqualsEqualsToken || op === k.ExclamationEqualsToken || op === k.GreaterThanToken)) return { x: c.left, mehr: 'dann' };
  if (v === '2' && op === k.GreaterThanEqualsToken) return { x: c.left, mehr: 'dann' };
  if (v === '2' && op === k.LessThanToken) return { x: c.left, mehr: 'sonst' };
  return null;
}

/**
 * Zählwert '#' an die Mehrzahl-Zweige der Zähl-Ternäre setzen (nach dem Umbau, vor dem Schreiben). Liefert den Text und die
 * Schlüssel samt Zählausdruck (für umbau.json „mehrzahl“ — die Übersetzer brauchen dort die Formen few/many/one).
 */
export function mehrzahlMarkieren(text, rel) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const schluessel = [];
  const markieren = (zweig, x, xText) => {
    const n = ohneKlammern(zweig);
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && MEHRZAHL_AUFRUF.has(n.expression.text) && n.arguments.length >= 1 && ts.isStringLiteral(n.arguments[0])) {
      const obj = n.arguments[1];
      if (obj && !ts.isObjectLiteralExpression(obj)) return;
      if (obj && obj.properties.some((p) => p.name && p.name.getText(sf) === "'#'")) return;
      if (obj) {
        const letzte = obj.properties[obj.properties.length - 1];
        if (letzte) edits.push({ pos: letzte.getEnd(), neu: `, '#': ${xText}` });
        else edits.push({ pos: obj.getStart(sf) + 1, neu: ` '#': ${xText} ` });
      } else edits.push({ pos: n.arguments[0].getEnd(), neu: `, { '#': ${xText} }` });
      schluessel.push({ key: n.arguments[0].text, zaehler: xText });
      return;
    }
    // Markup-Zweig `<div …>${$t(…)}</div>` → die Texte darin
    if (ts.isTemplateExpression(n)) {
      for (const sp of n.templateSpans) markieren(sp.expression, x, xText);
      return;
    }
    // verschachtelt über denselben Zähler (n === 1 ? A : n === 12 ? B : C) → beide Zweige
    if (ts.isConditionalExpression(n) && new RegExp(`(^|[^\\w$.])${xText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`).test(n.condition.getText(sf)) && !zaehlBedingung(n.condition)) {
      markieren(n.whenTrue, x, xText);
      markieren(n.whenFalse, x, xText);
    }
  };
  const lauf = (node) => {
    if (ts.isConditionalExpression(node)) {
      const b = zaehlBedingung(node.condition);
      if (b) markieren(b.mehr === 'sonst' ? node.whenFalse : node.whenTrue, b.x, b.x.getText(sf));
    }
    ts.forEachChild(node, lauf);
  };
  lauf(sf);
  let out = text;
  for (const e of edits.sort((a, b) => b.pos - a.pos)) out = out.slice(0, e.pos) + e.neu + out.slice(e.pos);
  return { text: out, schluessel };
}

// ================================================================================================ RÜCKBAU
const I18N_IMPORT = /(^|\/)i18n\/(index|SprachWahl|SprachWaechter|de\/[\w-]+)\.tsx?$/;
/** Zusätze aus tools/i18n/zusaetze.json — der Rückbau nimmt diese Elemente wieder heraus */
const I18N_ZUSATZ = new Set(['SprachWahl', 'SprachWaechter']);
/**
 * t/tDe('k', {…}) und gebiet('x') durch den deutschen Text ersetzen. jsxNatuerlich: JSX-Kinder als Text statt {"…"} (für die
 * Quelltext-Tests, die nach Wortlaut suchen).
 */
/** Zeichenkette wie Prettier (singleQuote): einfache Anführungszeichen, außer der Text enthält mehr ' als " */
function zeichenkette(s) {
  const q = (s.match(/'/g) ?? []).length > (s.match(/"/g) ?? []).length ? '"' : "'";
  const esc = s
    .replace(/\\/g, '\\\\')
    .replace(new RegExp(q, 'g'), '\\' + q)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return q + esc + q;
}

const tplRohR = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${').replace(/\r/g, '\\r').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const I18N_AUFRUF = new Set(['$t', '$tj', '$tDe', '$deutsch', '$sprache']);
/** Steckt ein Aufruf des Kerns im Ausdruck (erkennt die vom Umbau gebauten Getter)? */
function enthaeltI18n(n) {
  let ja = false;
  const lauf = (x) => {
    if (ja) return;
    if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && I18N_AUFRUF.has(x.expression.text)) ja = true;
    else ts.forEachChild(x, lauf);
  };
  lauf(n);
  return ja;
}

export function rueckbauen(text, rel, de, { jsxNatuerlich = false, importeWeg = true, jsxZeichen = {} } = {}) {
  text = modulTexteZurueck(text, rel);
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const edits = [];
  const fehlt = [];
  const lauf = (node) => {
    if (importeWeg && ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && I18N_IMPORT.test(node.moduleSpecifier.text)) {
      let end = node.getEnd();
      if (text[end] === '\r') end++;
      if (text[end] === '\n') end++;
      edits.push({ start: node.getFullStart() === 0 ? 0 : node.getStart(sf), end, bauen: () => '' });
      return;
    }
    if (ts.isJsxSelfClosingElement(node) && ts.isIdentifier(node.tagName) && I18N_ZUSATZ.has(node.tagName.text) && node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
      // eigene Zeile samt Einrückung weg
      let a = node.getStart(sf);
      let b = node.getEnd();
      while (a > 0 && (text[a - 1] === ' ' || text[a - 1] === '\t')) a--;
      if (text[b] === '\r') b++;
      if (text[b] === '\n') b++;
      edits.push({ start: a, end: b, bauen: () => '' });
      return;
    }
    // $deutsch(() => X) → X (gespeicherte Werte immer Deutsch — auf Deutsch ohne Wirkung)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === '$deutsch' && node.arguments.length === 1 && ts.isArrowFunction(node.arguments[0]) && !ts.isBlock(node.arguments[0].body)) {
      const body = node.arguments[0].body;
      lauf(body);
      edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen: () => innenText(body) });
      return;
    }
    // $sprache() → 'de' (lang="${$sprache()}" im Markup)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === '$sprache' && node.arguments.length === 0) {
      if (imSpan(node)) edits.push({ start: node.getStart(sf) - 2, end: node.getEnd() + 1, bauen: () => 'de' });
      else edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen: () => "'de'" });
      return;
    }
    // get x() { return $t('k'); } (Modulebene) → x: 'Text'
    if (ts.isGetAccessorDeclaration(node) && ts.isObjectLiteralExpression(node.parent) && node.body && node.body.statements.length === 1 && ts.isReturnStatement(node.body.statements[0]) && node.body.statements[0].expression && enthaeltI18n(node.body.statements[0].expression)) {
      const ex = node.body.statements[0].expression;
      lauf(ex);
      edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen: () => `${node.name.getText(sf)}: ${innenText(ex)}` });
      return;
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && ['$t', '$tj', '$tDe', '$gebiet'].includes(node.expression.text) && node.arguments.length >= 1 && ts.isStringLiteral(node.arguments[0])) {
      const f = node.expression.text;
      if (f === '$gebiet') {
        edits.push({ start: node.getStart(sf), end: node.getEnd(), bauen: () => node.arguments[0].getText(sf) });
        return;
      }
      const k = node.arguments[0].text;
      const wert = de[k];
      // Aufrufe IN den Platzhalter-Ausdrücken zuerst (innenText setzt sie ein)
      for (const a of node.arguments.slice(1)) ts.forEachChild(a, lauf);
      if (wert === undefined) fehlt.push(k);
      const werte = new Map();
      const obj = node.arguments[1];
      if (obj && ts.isObjectLiteralExpression(obj)) {
        for (const p of obj.properties) {
          if (ts.isShorthandPropertyAssignment(p)) werte.set(p.name.text, p.name);
          else if (ts.isPropertyAssignment(p)) werte.set(p.name.getText(sf), p.initializer);
        }
      }
      const stuecke = []; // [{text}|{expr}]
      const re = /\{\{(\w+)\}\}/g;
      let m;
      let pos = 0;
      const w = wert ?? k;
      while ((m = re.exec(w))) {
        if (!werte.has(m[1])) continue;
        stuecke.push({ text: w.slice(pos, m.index) });
        stuecke.push({ expr: werte.get(m[1]) });
        pos = m.index + m[0].length;
      }
      stuecke.push({ text: w.slice(pos) });
      const kindVonJsx = node.parent && ts.isJsxExpression(node.parent) && node.parent.parent && (ts.isJsxElement(node.parent.parent) || ts.isJsxFragment(node.parent.parent));
      if (kindVonJsx && (f === '$tj' || (jsxNatuerlich && !stuecke.some((s) => s.expr)))) {
        // {t(…)} als Kind → Folge aus Text und {Ausdruck}; natürlich: Text direkt, wo JSX ihn gleich liest
        const jsx = node.parent;
        const a = jsx.getStart(sf);
        const b = jsx.getEnd();
        const vorKnapp = !/\s/.test(text[a - 1] ?? '\n');
        const nachKnapp = !/\s/.test(text[b] ?? '\n');
        const paare = jsxZeichen[k] ?? [];
        const alsJsx = (x) => paare.reduce((acc, [z, ent]) => acc.split(z).join(ent), x);
        const roh = (s, i, alle) =>
          jsxNatuerlich &&
          /^[^{}<>\n\r]*$/.test(s.text) &&
          !/&(#\d+|#x[\da-f]+|[a-z]+);/i.test(s.text) &&
          (!/^\s/.test(s.text) || (i === 0 ? vorKnapp : true)) &&
          (!/\s$/.test(s.text) || (i === alle.length - 1 ? nachKnapp : true));
        edits.push({
          start: a,
          end: b,
          bauen: () =>
            stuecke
              .map((s, i, alle) => (s.expr ? `{${innenText(s.expr)}}` : s.text === '' ? '' : roh(s, i, alle) ? alsJsx(s.text) : `{${JSON.stringify(s.text)}}`))
              .join(''),
        });
        return;
      }
      // in einem Template-Literal (Form M): `…${$t('k', { tag1: '<b>' })}…` → Text direkt ins Template (wie vor dem Umbau)
      if (imSpan(node)) {
        edits.push({
          start: node.getStart(sf) - 2,
          end: node.getEnd() + 1,
          bauen: () =>
            stuecke
              .map((s) => {
                if (!s.expr) return tplRohR(s.text);
                if (ts.isStringLiteral(s.expr) || ts.isNoSubstitutionTemplateLiteral(s.expr)) return tplRohR(s.expr.text);
                if (ts.isTemplateExpression(s.expr)) return innenText(s.expr).slice(1, -1);
                return `\${${innenText(s.expr)}}`;
              })
              .join(''),
        });
        return;
      }
      // Attribut ohne Platzhalter: attr={$t('k')} → attr="Text" (natürlich, für Quelltext-Tests)
      const attrJsx = node.parent && ts.isJsxExpression(node.parent) && node.parent.parent && ts.isJsxAttribute(node.parent.parent);
      const reinText = stuecke.map((s) => s.text ?? '').join('');
      if (jsxNatuerlich && attrJsx && !stuecke.some((s) => s.expr) && !/["&\n{}<>]/.test(reinText)) {
        edits.push({ start: node.parent.getStart(sf), end: node.parent.getEnd(), bauen: () => `"${reinText}"` });
        return;
      }
      edits.push({
        start: node.getStart(sf),
        end: node.getEnd(),
        bauen: () => {
          if (!stuecke.some((s) => s.expr)) return jsxNatuerlich ? zeichenkette(stuecke.map((s) => s.text).join('')) : JSON.stringify(stuecke.map((s) => s.text).join(''));
          return '`' + stuecke.map((s) => (s.expr ? `\${${innenText(s.expr)}}` : s.text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${'))).join('') + '`';
        },
      });
      return;
    }
    ts.forEachChild(node, lauf);
  };
  /** Ausdruck steht allein in ${…} eines Template-Literals (so schreibt der Umbau Form M) */
  const imSpan = (node) => {
    const p = node.parent;
    if (!p || !ts.isTemplateSpan(p) || p.expression !== node) return false;
    return text.slice(node.getStart(sf) - 2, node.getStart(sf)) === '${' && text[node.getEnd()] === '}';
  };
  const innenText = (node) => {
    const a = node.getStart(sf);
    const b = node.getEnd();
    const innen = edits.filter((e) => e.start >= a && e.end <= b).sort((x, y) => x.start - y.start);
    let out = '';
    let pos = a;
    for (const e of innen) {
      if (e.start < pos) continue;
      out += text.slice(pos, e.start) + e.bauen();
      pos = e.end;
    }
    return out + text.slice(pos, b);
  };
  lauf(sf);
  const aussen = edits.slice().sort((x, y) => x.start - y.start || y.end - x.end);
  let out = '';
  let pos = 0;
  for (const e of aussen) {
    if (e.start < pos) continue;
    out += text.slice(pos, e.start) + e.bauen();
    pos = e.end;
  }
  out += text.slice(pos);
  return { text: out, fehlt };
}

// ================================================================================================ VERGLEICH (Syntaxbaum)
/** Semantische Form einer Datei: Knotenarten, Namen, Werte — ohne Kommentare/Formatierung, Zeichenketten nach Wert. */
export function semantik(text, rel) {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, /x$/.test(rel) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out = [];
  const K = ts.SyntaxKind;
  const s = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && I18N_IMPORT.test(node.moduleSpecifier.text)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const wert = node.parent && ts.isJsxAttribute(node.parent) ? entitiesAufloesen(node.text) ?? node.text : node.text;
      out.push(`S${JSON.stringify(wert)}`);
      return;
    }
    if (ts.isJsxAttribute(node)) {
      out.push(`ATTR ${node.name.getText(sf)}`);
      const ini = node.initializer;
      if (ini && ts.isJsxExpression(ini) && ini.expression && (ts.isStringLiteral(ini.expression) || ts.isNoSubstitutionTemplateLiteral(ini.expression))) s(ini.expression);
      else if (ini) s(ini);
      out.push('/ATTR');
      return;
    }
    if (ts.isTemplateExpression(node)) {
      // flach: ${'x'} und ${`a${y}b`} gehören zum Text (Form M setzt Text als ${…} ins Template)
      const teile = [{ text: '' }];
      const text = (t) => (teile[teile.length - 1].text !== undefined ? (teile[teile.length - 1].text += t) : teile.push({ text: t }));
      const flach = (tpl) => {
        text(tpl.head.text);
        for (const sp of tpl.templateSpans) {
          const e = sp.expression;
          if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) text(e.text);
          else if (ts.isTemplateExpression(e)) flach(e);
          else teile.push({ expr: e });
          text(sp.literal.text);
        }
      };
      flach(node);
      if (!teile.some((t) => t.expr)) {
        out.push(`S${JSON.stringify(teile.map((t) => t.text).join(''))}`);
        return;
      }
      for (const t of teile) if (t.expr) s(t.expr);
      else out.push(`TPL${JSON.stringify(t.text)}`);
      out.push('/TPL');
      return;
    }
    if (ts.isJsxElement(node) || ts.isJsxFragment(node)) {
      out.push(K[node.kind]);
      if (ts.isJsxElement(node)) s(node.openingElement);
      let puffer = null;
      const flush = () => {
        if (puffer !== null) out.push(`X${JSON.stringify(puffer)}`);
        puffer = null;
      };
      for (const c of node.children) {
        if (ts.isJsxText(c)) {
          const w = jsxTextWert(c.getFullText(sf));
          if (w !== undefined) puffer = (puffer ?? '') + w;
          continue;
        }
        if (ts.isJsxExpression(c) && !c.expression) continue; // {/* Kommentar */}
        if (ts.isJsxExpression(c) && c.expression && (ts.isStringLiteral(c.expression) || ts.isNoSubstitutionTemplateLiteral(c.expression)) && !c.dotDotDotToken) {
          puffer = (puffer ?? '') + c.expression.text;
          continue;
        }
        flush();
        s(c);
      }
      flush();
      if (ts.isJsxElement(node)) s(node.closingElement);
      out.push(`/${K[node.kind]}`);
      return;
    }
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
      out.push(`I${node.text}`);
      return;
    }
    if (ts.isNumericLiteral(node) || ts.isBigIntLiteral(node)) {
      out.push(`N${node.text}`);
      return;
    }
    if (ts.isRegularExpressionLiteral(node)) {
      out.push(`R${node.text}`);
      return;
    }
    if (ts.isJsxText(node)) {
      const w = jsxTextWert(node.getFullText(sf));
      if (w !== undefined) out.push(`X${JSON.stringify(w)}`);
      return;
    }
    out.push(K[node.kind]);
    let kinder = 0;
    ts.forEachChild(node, (c) => {
      kinder++;
      s(c);
    });
    if (kinder) out.push(`/${K[node.kind]}`);
  };
  s(sf);
  return out;
}

/** Erste Abweichung zweier semantischer Formen (null = gleich) */
export function abweichung(a, b) {
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++)
    if (a[i] !== b[i]) return { i, vorher: a.slice(Math.max(0, i - 6), i + 6).join(' '), nachher: b.slice(Math.max(0, i - 6), i + 6).join(' ') };
  return null;
}

/** Deutsche Wörterbuch-Teile laden (src/i18n/de/*.ts) — ohne den Kern auszuführen */
export function deutschLaden(dateien) {
  const de = {};
  for (const f of dateien) {
    const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
    const lauf = (n) => {
      if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isIdentifier(n.name)) && (ts.isStringLiteral(n.initializer) || ts.isNoSubstitutionTemplateLiteral(n.initializer))) {
        const k = n.name.text;
        if (Object.prototype.hasOwnProperty.call(de, k) && de[k] !== n.initializer.text) throw new Error(`Schlüssel doppelt mit anderem Text: ${k}`);
        de[k] = n.initializer.text;
      }
      ts.forEachChild(n, lauf);
    };
    lauf(sf);
  }
  return de;
}
