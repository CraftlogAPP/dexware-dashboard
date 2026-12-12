// WinterDex „Objekt löschen“ im Dashboard (11.12.2026, Rückmeldung einer Gemeinde) — ohne Browser und ohne Netz.
// Gleiche Sätze wie die App (WinterDex mobile/src/lib/objektLoeschen.ts); Server-Funktion objekt_loeschen
// (WinterDex supabase/NACHTRAG-OBJEKT-LOESCHEN-2026-12-11.sql).
//   [1] Antwort lesen + RPC (Name/Parameter, fehlt/netz/server, wirft nie)
//   [2] Ablauf: prüfen → Rückfrage → löschen; mit Einsätzen „bleibt erhalten“ + Deaktivieren; Abbrechen; schon weg
//   [3] Quelltext: Knopf nur für Inhaber und Verwalter, nach dem Löschen zur Objektliste, kein direktes delete auf property
//
//   Aufruf:  node tests/objekt-loeschen.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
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
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const L = await import(pathToFileURL(path.join(here, '..', 'src/winterdex/objektLoeschen.ts')).href);

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};
const J = (x) => JSON.stringify(x);

console.log('\n[1] Antwort und Server');
{
  check('prüfen ok / löschen ok', J(L.leseObjektLoeschen({ v: 1, ok: true, darf: true, name: 'A' }, true)) === J({ ok: true, name: 'A', geloescht: false }) &&
    J(L.leseObjektLoeschen({ v: 1, ok: true, geloescht: true, name: 'A' }, false)) === J({ ok: true, name: 'A', geloescht: true }));
  check('nie raten: ok ohne passendes Merkmal, fremde Version, Unsinn → server',
    [[{ v: 1, ok: true, darf: true }, false], [{ v: 2, ok: true, geloescht: true }, false], [null, false], [{ v: 1, fehler: 'neu' }, false]].every(([d, n]) => L.leseObjektLoeschen(d, n).fehler === 'server'));
  check('hat_nachweise mit Anzahl', J(L.leseObjektLoeschen({ v: 1, fehler: 'hat_nachweise', einsaetze: 4 }, true)) === J({ ok: false, fehler: 'hat_nachweise', einsaetze: 4 }));
  const rufe = [];
  const sb = (antwort) => ({ rpc: async (n, a) => (rufe.push([n, a]), typeof antwort === 'function' ? antwort() : antwort) });
  const r = await L.objektLoeschenRpc(sb({ data: { v: 1, ok: true, darf: true, name: 'X' }, error: null, status: 200 }), 'p1', true);
  check('RPC objekt_loeschen mit p_property / p_nur_pruefen', r.ok && J(rufe[0]) === J(['objekt_loeschen', { p_property: 'p1', p_nur_pruefen: true }]), rufe);
  check('Server kennt die Funktion noch nicht (PGRST202 / 404) → fehlt',
    (await L.objektLoeschenRpc(sb({ data: null, error: { code: 'PGRST202', message: 'x' }, status: 404 }), 'p', false)).fehler === 'fehlt' &&
      (await L.objektLoeschenRpc(sb({ data: null, error: { message: 'Could not find the function public.objekt_loeschen' }, status: 400 }), 'p', false)).fehler === 'fehlt');
  check('Netz weg → netz; anderer Fehler → server; wirft nie',
    (await L.objektLoeschenRpc(sb({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }), 'p', false)).fehler === 'netz' &&
      (await L.objektLoeschenRpc(sb({ data: null, error: { code: '42501', message: 'permission denied' }, status: 403 }), 'p', false)).fehler === 'server' &&
      (await L.objektLoeschenRpc(sb(() => Promise.reject(new Error('Failed to fetch'))), 'p', false)).fehler === 'netz');
}

console.log('\n[2] Ablauf');
{
  const bau = (a) => {
    const log = [];
    const w = {
      pruefen: async () => (log.push('pruefen'), a.pruefen),
      loeschen: async () => (log.push('loeschen'), a.loeschen),
      deaktivieren: async () => (log.push('deaktivieren'), a.deaktivieren ?? true),
      bestaetigen: (t) => (log.push(['frage', t]), a.ja ?? true),
      melden: (t) => log.push(['meldung', t]),
      fertig: (art) => log.push(['fertig', art]),
    };
    return { w, log };
  };
  const O = { id: 'p1', name: 'Hauptplatz', active: true };
  let T = bau({ pruefen: { ok: true, name: 'Hauptplatz', geloescht: false }, loeschen: { ok: true, name: 'Hauptplatz', geloescht: true } });
  await L.objektEntfernenWeb(O, T.w);
  check('ohne Einsätze: prüfen → Rückfrage „„Hauptplatz“ löschen? …“ → löschen → fertig(geloescht)',
    J(T.log.map((x) => (Array.isArray(x) ? x[0] : x))) === J(['pruefen', 'frage', 'loeschen', 'fertig']) && /^„Hauptplatz“ löschen\?\n\nDas Objekt wird endgültig gelöscht\. Es hat noch keine Einsätze – es geht also kein Nachweis verloren\.$/.test(T.log[1][1]) && T.log[3][1] === 'geloescht', T.log);
  T = bau({ pruefen: { ok: true, name: 'X', geloescht: false }, ja: false });
  await L.objektEntfernenWeb(O, T.w);
  check('Rückfrage abgebrochen: nichts gelöscht', !T.log.includes('loeschen') && !T.log.some((x) => x[0] === 'fertig'));
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', einsaetze: 1 } });
  await L.objektEntfernenWeb(O, T.w);
  check('mit Einsatz: „Objekt bleibt erhalten … Objekte mit Einsätzen bleiben als Nachweis erhalten – du kannst es deaktivieren. Jetzt deaktivieren?“ → deaktiviert',
    T.log[1][1] === 'Objekt bleibt erhalten\n\nFür dieses Objekt gibt es schon einen Einsatz. Objekte mit Einsätzen bleiben als Nachweis erhalten – du kannst es deaktivieren.\n\nJetzt deaktivieren?' &&
      T.log.includes('deaktivieren') && J(T.log.at(-1)) === J(['fertig', 'deaktiviert']) && !T.log.includes('loeschen'), T.log);
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', einsaetze: 3 }, ja: false });
  await L.objektEntfernenWeb(O, T.w);
  check('… „Jetzt deaktivieren?“ abgelehnt: nichts geändert', !T.log.includes('deaktivieren') && !T.log.some((x) => x[0] === 'fertig'));
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', einsaetze: 2 } });
  await L.objektEntfernenWeb({ ...O, active: false }, T.w);
  check('schon deaktiviert: nur Meldung („es ist schon deaktiviert.“)', T.log[1][0] === 'meldung' && /2 Einsätze.*es ist schon deaktiviert\.$/s.test(T.log[1][1]) && !T.log.includes('deaktivieren'), T.log);
  T = bau({ pruefen: { ok: true, name: 'X', geloescht: false }, loeschen: { ok: false, fehler: 'hat_nachweise', einsaetze: 1 }, ja: true });
  await L.objektEntfernenWeb(O, T.w);
  check('Einsatz kam zwischen Rückfrage und Löschen: „bleibt erhalten“ statt gelöscht', T.log.some((x) => x[0] === 'frage' && /^Objekt bleibt erhalten/.test(x[1])) && !T.log.some((x) => x[0] === 'fertig' && x[1] === 'geloescht'));
  T = bau({ pruefen: { ok: false, fehler: 'kein_objekt' } });
  await L.objektEntfernenWeb(O, T.w);
  check('schon gelöscht: Meldung + zur Liste', J(T.log.slice(1)) === J([['meldung', 'Dieses Objekt gibt es nicht mehr.'], ['fertig', 'weg']]));
  for (const [f, satz] of [['gerade_dort', /gerade bei diesem Objekt angemeldet/], ['keine_rechte', /nur Inhaber und Verwalter/], ['netz', /Internetverbindung/], ['server', /nicht geklappt/]]) {
    T = bau({ pruefen: { ok: false, fehler: f } });
    await L.objektEntfernenWeb(O, T.w);
    check(`${f}: nur Meldung, nichts geändert`, T.log[1][0] === 'meldung' && satz.test(T.log[1][1]) && T.log.length === 2);
  }
  T = bau({ pruefen: { ok: false, fehler: 'fehlt' } });
  await L.objektEntfernenWeb(O, T.w);
  check('Server noch ohne Funktion: Hinweis + Deaktivieren anbieten', /freigeschaltet[\s\S]*Jetzt deaktivieren\?$/.test(T.log[1][1]) && T.log.includes('deaktivieren'));
  check('alle Sätze ohne Fachwörter (RPC, SQL, Server, Funktion)',
    ['gerade_dort', 'keine_rechte', 'kein_objekt', 'fehlt', 'netz', 'server'].every((f) => !/RPC|SQL|PGRST|Server|Funktion/.test(L.absageText(f))) && !/RPC|SQL|Server/.test(L.bleibtText(0, true) + L.frageText('X')));
}

console.log('\n[3] Quelltext');
{
  const pd = lies('src/winterdex/pages/PropertyDetail.tsx');
  check('Objektseite: Knopf „Objekt löschen“ nur für Inhaber und Verwalter, Ablauf über objektEntfernenWeb mit Prüfen + Löschen über den Server',
    /const verwaltet = isOwnerOrAdmin\(org\?\.role\);/.test(pd) && /\{verwaltet && \(\s*<p style=\{\{ marginTop: 24 \}\}>/.test(pd) && /objektLoeschenRpc\(client, pid, true\)/.test(pd) && /objektLoeschenRpc\(client, pid, false\)/.test(pd) && /LOESCHEN_KNOPF/.test(pd));
  check('nach dem Löschen zur Objektliste, nach dem Deaktivieren neu laden', /fertig: \(art\) => \(art === 'deaktiviert' \? state\.reload\(\) : navigate\('\.\.\/objekte'\)\)/.test(pd));
  const alle = ['src/winterdex/pages/PropertyDetail.tsx', 'src/winterdex/api.ts', 'src/winterdex/objektLoeschen.ts', 'src/winterdex/dialogs.tsx'].map(lies).join('\n');
  check('nirgends ein direktes delete auf property', !/from\('property'\)\s*\.delete\(/.test(alle));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
