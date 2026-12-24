// Gemeinsame Helfer für die Tests der Qualitätsrunde 01.12.2026 (tests/q-*.test.mjs und Verwandte):
//   • Lader-Haken: relative Importe ohne Endung bekommen „.ts“ (wie in tests/abo.test.mjs)
//   • check()/ende(): Ausgabe „ok/FEHL“ und Rückgabewert für den Prozess
//   • fakeClient(): kleiner Nachbau des supabase-js-Abfrage-Bausteins im Speicher (NIE ein echter Server) — kann
//     from().select().eq()/neq()/in()/is()/gte()/gt()/lte()/lt()/order()/limit()/single()/maybeSingle(), insert/update/upsert/delete (auch mit
//     .select() danach, dann kommen die betroffenen Zeilen zurück) und rpc(). Spalten mit „->“ (JSON-Pfade) werden beim
//     Filtern aufgelöst (data->>x, data->x). Mit `darfSchreiben(tabelle, zeile)` lässt sich eine RLS-Regel nachbauen:
//     verbotene Zeilen werden wie bei PostgREST still übergangen (0 Zeilen, kein Fehler).
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { readFileSync } from 'node:fs';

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

export const WURZEL = path.resolve(import.meta.dirname, '..');
export const lade = (rel) => import(pathToFileURL(path.join(WURZEL, rel)).href);
export const quelle = (rel) => readFileSync(path.join(WURZEL, rel), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let bad = 0;
export function check(name, cond, detail) {
  if (cond) ok += 1;
  else bad += 1;
  console.log(`  ${cond ? 'ok  ' : 'FEHL'}  ${name}${cond || detail === undefined ? '' : `\n        → ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
}
export function ende() {
  console.log(`\n${ok} ok, ${bad} Fehler`);
  process.exit(bad ? 1 : 0);
}

function wert(zeile, spalte) {
  const m = /^([a-z_]+)(->>?|$)(.*)$/i.exec(spalte);
  if (!m || !m[2]) return zeile[spalte];
  let v = zeile[m[1]];
  for (const teil of m[3].split(/->>?/)) v = v == null ? undefined : v[teil];
  return v;
}

function vergleich(a, b) {
  if (a == null) return NaN; // null erfüllt keinen Vergleich (wie SQL)
  const ta = typeof a === 'string' ? Date.parse(a) : NaN;
  const tb = typeof b === 'string' ? Date.parse(b) : NaN;
  if (!Number.isNaN(ta) && !Number.isNaN(tb) && /\d{4}-\d\d-\d\dT/.test(a)) return ta - tb;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function fakeClient(tabellen, { darfSchreiben = () => true, rpc = {} } = {}) {
  const calls = [];
  function builder(tabelle) {
    const filter = [];
    let aktion = 'select';
    let nutzlast = null;
    let opts = {};
    let einzeln = null;
    let mitRueckgabe = false;
    let zaehlen = null;
    let bereich = null;
    const rows = () => (tabellen[tabelle] ??= []);
    const passt = (z) => filter.every((f) => f(z));
    const b = {
      select(_cols, optionen) {
        if (aktion !== 'select') mitRueckgabe = true;
        if (optionen?.count) zaehlen = optionen;
        return b;
      },
      eq(c, v) { filter.push((z) => wert(z, c) === v); return b; },
      neq(c, v) { filter.push((z) => wert(z, c) !== v); return b; },
      // Vergleiche für Zeitstempel/Zahlen (ISO-Zeitstempel als Zeitpunkt, sonst wie gespeichert)
      gte(c, v) { filter.push((z) => vergleich(wert(z, c), v) >= 0); return b; },
      gt(c, v) { filter.push((z) => vergleich(wert(z, c), v) > 0); return b; },
      lte(c, v) { filter.push((z) => vergleich(wert(z, c), v) <= 0); return b; },
      lt(c, v) { filter.push((z) => vergleich(wert(z, c), v) < 0); return b; },
      in(c, l) { filter.push((z) => l.includes(wert(z, c))); return b; },
      is(c, v) { filter.push((z) => (wert(z, c) ?? null) === v); return b; },
      // ilike ohne Platzhalter (maskierte \% \_ \\) = exakter Vergleich ohne Groß/klein — mehr braucht kein Test
      ilike(c, muster) {
        const roh = String(muster).replace(/\\(.)/g, '$1').toLowerCase();
        filter.push((z) => String(wert(z, c) ?? '').toLowerCase() === roh);
        return b;
      },
      order() { return b; },
      limit() { return b; },
      range(von, bis) { bereich = [von, bis + 1]; return b; },
      single() { einzeln = 'single'; return b; },
      maybeSingle() { einzeln = 'maybe'; return b; },
      insert(o) { aktion = 'insert'; nutzlast = o; return b; },
      update(o) { aktion = 'update'; nutzlast = o; return b; },
      upsert(o, op = {}) { aktion = 'upsert'; nutzlast = o; opts = op; return b; },
      delete() { aktion = 'delete'; return b; },
      then(res, rej) {
        try {
          res(ausfuehren());
        } catch (e) {
          rej(e);
        }
      },
    };
    function ausfuehren() {
      calls.push({ tabelle, aktion, nutzlast, opts });
      let data;
      if (aktion === 'select') data = rows().filter(passt).slice(...(bereich ?? [0])).map((z) => structuredClone(z));
      else if (aktion === 'insert') {
        const neu = [].concat(nutzlast).map((z) => structuredClone(z));
        rows().push(...neu);
        data = neu;
      } else if (aktion === 'update') {
        data = [];
        for (const z of rows().filter(passt)) {
          if (!darfSchreiben(tabelle, z, 'update')) continue;
          Object.assign(z, structuredClone(nutzlast));
          data.push(structuredClone(z));
        }
      } else if (aktion === 'upsert') {
        const keys = (opts.onConflict ?? 'id').split(',');
        data = [];
        for (const n of [].concat(nutzlast)) {
          const alt = rows().find((z) => keys.every((k) => z[k] === n[k]));
          if (alt) {
            if (!darfSchreiben(tabelle, alt, 'update')) continue;
            Object.assign(alt, structuredClone(n));
          } else rows().push(structuredClone(n));
          data.push(structuredClone(n));
        }
      } else if (aktion === 'delete') {
        data = [];
        tabellen[tabelle] = rows().filter((z) => {
          if (!passt(z) || !darfSchreiben(tabelle, z, 'delete')) return true;
          data.push(structuredClone(z));
          return false;
        });
      }
      if (aktion === 'select' && zaehlen) return { data: zaehlen.head ? null : data, count: data.length, error: null };
      if (aktion !== 'select' && !mitRueckgabe) return { data: null, error: null };
      if (einzeln === 'single') return data.length === 1 ? { data: data[0], error: null } : { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };
      if (einzeln === 'maybe') return { data: data[0] ?? null, error: null };
      return { data, error: null };
    }
    return b;
  }
  return {
    calls,
    tabellen,
    from: (t) => builder(t),
    rpc: async (name, args) => {
      calls.push({ rpc: name, args });
      const f = rpc[name];
      return f ? f(args) : { data: null, error: { message: `function ${name} does not exist`, code: 'PGRST202' } };
    },
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  };
}
