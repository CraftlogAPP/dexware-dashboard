// Kleiner Nachbau von React für Tests ohne Browser: eine echte Seite (.tsx) zeichnen, Bauteile finden, antippen, neu zeichnen.
// Dieselbe Bühne wie in den Apps (mobile/scripts/lib/buehne.js), hier mit eigenem Lader für die Module des Dashboards.
//   const { lade } = buehne({ echt: /^src\/…/, ersatz: { 'src/pruefen/context.tsx': {…}, 'react-router-dom': {…} } });
//   const s = oeffne(lade('src/…/Seite.tsx').Seite);  s.eins((x) => x.type === 'button').props.onClick()
// echt = Module, die wirklich laufen; ersatz = eigene Attrappen; alles andere wird eine leere Attrappe.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const hole = createRequire(import.meta.url);
const ts = hole('typescript');
export const WURZEL = path.resolve(import.meta.dirname, '..');

let haken = null; // { liste, i } der Komponente, die gerade gezeichnet wird
let unruhig = false;
let effekte = [];
const platz = (anlegen) => {
  const n = haken.i++;
  if (haken.liste.length <= n) haken.liste.push(anlegen());
  return haken.liste[n];
};
const gleich = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
const jsx = (type, props, key) => ({ type, props: { ...(props ?? {}) }, key });
export const React = {
  Fragment: 'Fragment',
  useState: (start) => {
    const z = platz(() => {
      const s = { v: typeof start === 'function' ? start() : start };
      s.setze = (n) => {
        const w = typeof n === 'function' ? n(s.v) : n;
        if (!Object.is(w, s.v)) unruhig = true;
        s.v = w;
      };
      return s;
    });
    return [z.v, z.setze];
  },
  useRef: (v) => platz(() => ({ current: v })),
  useMemo: (f, deps) => {
    const z = platz(() => ({}));
    if (!gleich(z.deps, deps)) Object.assign(z, { v: f(), deps });
    return z.v;
  },
  useCallback: (f, deps) => React.useMemo(() => f, deps),
  useEffect: (f, deps) => {
    const z = platz(() => ({}));
    // wie in React: vor dem nächsten Lauf erst aufräumen
    if (!deps || !gleich(z.deps, deps)) effekte.push(() => { z.weg?.(); const weg = f(); z.weg = typeof weg === 'function' ? weg : undefined; });
    z.deps = deps;
  },
};
React.useLayoutEffect = React.useEffect;

/** Seite öffnen. finde(p) liefert die Bauteile, so wie sie gerade auf dem Schirm stehen. */
export function oeffne(Seite, props = {}) {
  const speicher = new Map();
  let bauteile = [];
  let da = new Set();
  const gehe = (el, ort) => {
    if (Array.isArray(el)) return el.forEach((k, i) => gehe(k, `${ort}/${k?.key ?? i}`));
    if (!el || typeof el !== 'object') return;
    if (typeof el.type === 'function') {
      // Der Schlüssel (key) gehört zum Ort: Ein anderer Schlüssel heißt neue Komponente mit leerem Zustand, wie in React
      const hier = `${ort}<${el.type.name}#${el.key ?? ''}`;
      if (!speicher.has(hier)) speicher.set(hier, []);
      da.add(hier);
      const vorher = haken;
      haken = { liste: speicher.get(hier), i: 0 };
      const raus = el.type(el.props);
      haken = vorher;
      return gehe(raus, hier);
    }
    bauteile.push(el);
    gehe(el.props.children, `${ort}<${el.type}`);
  };
  const zeichne = () => {
    for (let n = 0; n < 50; n++) {
      unruhig = false;
      bauteile = [];
      effekte = [];
      da = new Set();
      gehe(jsx(Seite, props), '');
      for (const [ort, liste] of [...speicher]) if (!da.has(ort)) { speicher.delete(ort); liste.forEach((z) => z?.weg?.()); }
      effekte.forEach((f) => f());
      if (!unruhig) return;
    }
    throw new Error('zeichnet endlos');
  };
  zeichne();
  const finde = (p) => { zeichne(); return bauteile.filter(p); };
  return { finde, eins: (p) => finde(p)[0] ?? (() => { throw new Error('Bauteil nicht gefunden: ' + p); })() };
}
/** Alle Texte unter einem Bauteil */
export const text = (el) => (Array.isArray(el) ? el.map(text).join('') : el === null || el === undefined || typeof el === 'boolean' ? '' : typeof el === 'object' ? text(el.props?.children) : String(el));

const nichts = () => undefined;
/** Attrappe eines Moduls: Namen mit großem Anfang sind Bauteile, alle anderen Funktionen ohne Ergebnis. */
export const attrappe = (extra = {}) =>
  new Proxy({ __esModule: true, ...extra }, { get: (o, k) => (k in o ? o[k] : typeof k !== 'string' ? undefined : /^[A-Z][a-z]/.test(k) ? k : nichts) });

/** Lädt Module aus src/ als CommonJS. wurzel: anderer Ordner mit denselben Dateien (Gegenprobe am alten Stand). */
export function buehne({ echt, ersatz = {}, wurzel = WURZEL }) {
  const module_ = new Map();
  const suche = (basis) => [basis, `${basis}.ts`, `${basis}.tsx`, `${basis}/index.ts`, `${basis}/index.tsx`].find((k) => /\.(tsx?|json)$/.test(k) && existsSync(path.join(wurzel, k)));
  const fest = { react: { __esModule: true, ...React, default: React }, 'react/jsx-runtime': { __esModule: true, jsx, jsxs: jsx, Fragment: 'Fragment' } };
  const lade = (datei) => {
    if (module_.has(datei)) return module_.get(datei).exports;
    const m = { exports: {} };
    module_.set(datei, m);
    const inhalt = readFileSync(path.join(wurzel, datei), 'utf8');
    if (datei.endsWith('.json')) return (m.exports = JSON.parse(inhalt));
    const js = ts.transpileModule(inhalt, { fileName: 'x.tsx', compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
    const braucht = (wunsch) => {
      if (!wunsch.startsWith('.')) return fest[wunsch] ?? ersatz[wunsch] ?? attrappe();
      const ziel = suche(path.posix.join(path.posix.dirname(datei), wunsch));
      if (!ziel) return attrappe(); // Bilder, Stile
      return ersatz[ziel] ?? (echt.test(ziel) ? lade(ziel) : attrappe());
    };
    new Function('require', 'exports', 'module', js)(braucht, m.exports, m);
    return m.exports;
  };
  return { lade };
}
