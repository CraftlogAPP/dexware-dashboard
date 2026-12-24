// Filter und Auswahl, die eine Seite aus der Adresse übernimmt (?faellig=failed, ?standort=…).
// Anlass 24.12.2026: Kachel „Nicht bestanden“ → danach Menü „Geräte“ → die Liste blieb gefiltert. Und der Knopf
// „Bericht“ am ToreDex-Standort schickte ?objekt=, die Berichtsseite las ?standort= → Bericht über alle Standorte.
// Dazu: PrüfDex „Vor Ort“ nennt ein zuletzt nicht bestandenes Gerät überall so, unabhängig von seiner Frist.
import { registerHooks } from 'node:module';
import { readdirSync } from 'node:fs';
import path from 'node:path';

// kleiner Ersatz für React.useState: eine Komponente, die sich nach setState sofort neu zeichnet
globalThis.__mini = { zellen: [], i: 0, neu: false };
const MINI = `export function useState(start){const m=globalThis.__mini;const i=m.i++;if(!(i in m.zellen))m.zellen[i]=typeof start==='function'?start():start;return[m.zellen[i],(v)=>{m.zellen[i]=typeof v==='function'?v(m.zellen[i]):v;m.neu=true}]}`;
registerHooks({
  resolve: (spec, ctx, next) => (spec === 'react' ? { url: `data:text/javascript,${encodeURIComponent(MINI)}`, shortCircuit: true } : next(spec, ctx)),
});
const { check, ende, lade, quelle, WURZEL } = await import('./q-helfer.mjs');
const { useAusAdresse } = await lade('src/lib/ausAdresse.ts');

console.log('\n[1] Auswahl aus der Adresse');
const m = globalThis.__mini;
let runden = 0;
const zeichne = (adresse) => {
  let r;
  runden = 0;
  do {
    m.i = 0;
    m.neu = false;
    r = useAusAdresse(adresse);
    runden += 1;
  } while (m.neu && runden < 10);
  return r;
};
let [wert, setze] = zeichne('failed');
check('Kachel: Filter kommt aus der Adresse', wert === 'failed');
[wert, setze] = zeichne('');
check('danach Menü „Geräte“: Filter ist weg, ohne Endlosschleife', wert === '' && runden === 2, { wert, runden });
setze('soon');
[wert, setze] = zeichne('');
check('von Hand gewählt: bleibt, solange die Adresse gleich bleibt', wert === 'soon' && runden === 1, { wert, runden });
[wert, setze] = zeichne('overdue');
check('andere Kachel: Adresse gilt wieder', wert === 'overdue');
setze('');
[wert, setze] = zeichne('overdue');
check('von Hand auf „Alle“ gestellt: bleibt „Alle“', wert === '');

console.log('\n[2] Jede Seite nimmt den gemeinsamen Baustein');
const dateien = readdirSync(path.join(WURZEL, 'src'), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && /\.tsx$/.test(d.name))
  .map((d) => path.relative(WURZEL, path.join(d.parentPath, d.name)).replace(/\\/g, '/'))
  .filter((f) => !f.startsWith('src/dev/') && !/[Dd]emo/.test(f));
const starr = dateien.filter((f) => /useState(<[^>]*>)?\(\s*(\(\) =>\s*)?(\{\s*const \w+ = )?params\.get\(/.test(quelle(f)));
check('keine Seite liest ihren Filter nur beim ersten Öffnen aus der Adresse', starr.length === 0, starr);

console.log('\n[3] Knopf „Bericht“: Die Seite liest genau das Feld, das der Knopf schickt');
let knoepfe = 0;
for (const f of dateien) {
  const treffer = [...quelle(f).matchAll(/\.\.\/bericht\?([a-z]+)=/g)];
  if (treffer.length === 0) continue;
  const app = f.split('/')[1];
  const seite = quelle(`src/${app}/pages/Report.tsx`);
  for (const [, feld] of treffer) {
    knoepfe += 1;
    check(`${app}: ?${feld}=`, seite.includes(`params.get('${feld}')`));
  }
}
check('alle neun Apps mit diesem Knopf gefunden', knoepfe === 9, knoepfe);

console.log('\n[4] PrüfDex „Vor Ort“: nicht bestanden geht vor der Frist');
const liste = quelle('src/pruefdex/vorOrt/Listen.tsx');
check('jede Liste und jede Zahl nimmt denselben Stand', (liste.match(/dueStatus\(/g) ?? []).length === 1 && /failed\.has\(d\.id\) \? 'failed' : dueStatus\(d\.next_due_date\)/.test(liste));
check('eigener Abschnitt unter „Fristen“, ganz oben', /const SECTIONS[^\n]*\n\s*\{ status: 'failed', title: 'Nicht bestanden'/.test(liste));
check('kein zweites Schild „Mangel“ neben „Bald fällig“', !liste.includes('>Mangel</span>'));
check('„alle Fristen gültig“ nie neben einem nicht bestandenen Gerät', (liste.match(/alle Fristen gültig/g) ?? []).length === 2 && (liste.match(/!mangel[^\n]*alle Fristen gültig/g) ?? []).length === 2);
ende();
