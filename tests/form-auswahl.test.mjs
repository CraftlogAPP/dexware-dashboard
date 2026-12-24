// Auswahlfelder in Formularen (24.12.2026): Eine freiwillige Angabe lässt sich immer wieder entfernen, und es stehen nie zwei
// leere Einträge untereinander („—“ und „— kein Status —“).
//   Aufruf:  node tests/form-auswahl.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

const { brauchtLeerEintrag: leer } = await lade('src/lib/formWerte.ts');
const w = (...v) => v.map((value) => ({ value, label: value }));
check('freiwillig ohne eigenen leeren Eintrag: „—“ ist da', leer({ options: w('a', 'b') }) && leer({}) && leer({ options: [] }));
check('freiwillig mit eigenem leeren Eintrag (vorn oder hinten): kein zweiter', !leer({ options: w('', 'a') }) && !leer({ options: w('a', 'b', '') }));
check('Pflichtfeld: kein „—“', !leer({ required: true, options: w('a') }));
check('Formular benutzt die Regel', quelle('src/components/form.tsx').includes('{brauchtLeerEintrag(def) && <option value="">—</option>}'));

// Einträge wie „— unbekannt —“ müssen wirklich leer speichern, sonst ließe sich die Angabe nicht mehr entfernen
const dateien = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const falsch = [];
let eigene = 0;
for (const f of dateien(path.join(WURZEL, 'src'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/\{ value: '([^']*)', label: '(?:— [^']* —|nicht erfasst)' \}/g)) {
    eigene += 1;
    if (m[1] !== '') falsch.push(`${path.relative(WURZEL, f)}: ${m[0]}`);
  }
}
check(`eigene leere Einträge speichern „leer“ (${eigene})`, eigene >= 4 && falsch.length === 0, falsch);
ende();
