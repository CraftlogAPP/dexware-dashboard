// WinterDex „Strecke löschen“ im Dashboard (11.12.2026, wie „Objekt löschen“) — ohne Browser und ohne Netz.
// Gleiche Sätze wie die App (WinterDex mobile/src/lib/streckeLoeschen.ts); Server-Funktion strecke_loeschen
// (WinterDex supabase/NACHTRAG-OBJEKT-LOESCHEN-2026-12-11.sql).
//   [1] Antwort lesen + RPC (Name/Parameter, fehlt/netz/server, wirft nie)
//   [2] Ablauf: prüfen → Rückfrage → löschen; mit Fahrten „bleibt erhalten“ + Pausieren; Abbrechen; schon weg
//   [3] Quelltext: Knopf nur für den Inhaber, nach dem Löschen zur Streckenliste, kein direktes delete auf route/route_run
//   [4] Sprachen: „… bleiben als Nachweis erhalten – du kannst sie pausieren / sie ist schon pausiert“ nennt in jeder Sprache
//       „diese Strecke“ statt eines Fürworts in der Einzahl nach „Strecken“ (wie die App, WinterDex bbbb49e); Speicher gleich
//
//   Aufruf:  node tests/strecke-loeschen.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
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
const L = await import(pathToFileURL(path.join(here, '..', 'src/winterdex/streckeLoeschen.ts')).href);
const SATZ = 'Strecken mit Fahrten bleiben als Nachweis erhalten – du kannst sie pausieren.';

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};
const J = (x) => JSON.stringify(x);

console.log('\n[1] Antwort und Server');
{
  check('prüfen ok / löschen ok', J(L.leseStreckeLoeschen({ v: 1, ok: true, darf: true, name: 'A' }, true)) === J({ ok: true, name: 'A', geloescht: false }) &&
    J(L.leseStreckeLoeschen({ v: 1, ok: true, geloescht: true, name: 'A' }, false)) === J({ ok: true, name: 'A', geloescht: true }));
  check('nie raten: ok ohne passendes Merkmal, fremde Version, Unsinn, Absagen des Objekts → server',
    [[{ v: 1, ok: true, darf: true }, false], [{ v: 2, ok: true, geloescht: true }, false], [null, false], [{ v: 1, fehler: 'neu' }, false], [{ v: 1, fehler: 'kein_objekt' }, false]]
      .every(([d, n]) => L.leseStreckeLoeschen(d, n).fehler === 'server'));
  check('hat_nachweise mit Anzahl Fahrten', J(L.leseStreckeLoeschen({ v: 1, fehler: 'hat_nachweise', fahrten: 4 }, true)) === J({ ok: false, fehler: 'hat_nachweise', fahrten: 4 }));
  const rufe = [];
  const sb = (antwort) => ({ rpc: async (n, a) => (rufe.push([n, a]), typeof antwort === 'function' ? antwort() : antwort) });
  const r = await L.streckeLoeschenRpc(sb({ data: { v: 1, ok: true, darf: true, name: 'X' }, error: null, status: 200 }), 'r1', true);
  check('RPC strecke_loeschen mit p_route / p_nur_pruefen', r.ok && J(rufe[0]) === J(['strecke_loeschen', { p_route: 'r1', p_nur_pruefen: true }]), rufe);
  check('Server kennt die Funktion noch nicht (PGRST202 / 404) → fehlt',
    (await L.streckeLoeschenRpc(sb({ data: null, error: { code: 'PGRST202', message: 'x' }, status: 404 }), 'r', false)).fehler === 'fehlt' &&
      (await L.streckeLoeschenRpc(sb({ data: null, error: { message: 'Could not find the function public.strecke_loeschen' }, status: 400 }), 'r', false)).fehler === 'fehlt');
  check('Netz weg → netz; anderer Fehler → server; wirft nie',
    (await L.streckeLoeschenRpc(sb({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }), 'r', false)).fehler === 'netz' &&
      (await L.streckeLoeschenRpc(sb({ data: null, error: { code: '42501', message: 'permission denied' }, status: 403 }), 'r', false)).fehler === 'server' &&
      (await L.streckeLoeschenRpc(sb(() => Promise.reject(new Error('Failed to fetch'))), 'r', false)).fehler === 'netz');
}

console.log('\n[2] Ablauf');
{
  const bau = (a) => {
    const log = [];
    const w = {
      pruefen: async () => (log.push('pruefen'), a.pruefen),
      loeschen: async () => (log.push('loeschen'), a.loeschen),
      pausieren: async () => (log.push('pausieren'), a.pausieren ?? true),
      bestaetigen: (t) => (log.push(['frage', t]), a.ja ?? true),
      melden: (t) => log.push(['meldung', t]),
      fertig: (art) => log.push(['fertig', art]),
    };
    return { w, log };
  };
  const S = { id: 'r1', name: 'Gehweg', active: true };
  let T = bau({ pruefen: { ok: true, name: 'Gehweg', geloescht: false }, loeschen: { ok: true, name: 'Gehweg', geloescht: true } });
  await L.streckeEntfernenWeb(S, T.w);
  check('ohne Fahrten: prüfen → Rückfrage „„Gehweg“ löschen? …“ → löschen → fertig(geloescht)',
    J(T.log.map((x) => (Array.isArray(x) ? x[0] : x))) === J(['pruefen', 'frage', 'loeschen', 'fertig']) &&
      T.log[1][1] === '„Gehweg“ löschen?\n\nDie Strecke wird endgültig gelöscht. Sie hat noch keine Fahrten – es geht also kein Nachweis verloren.' && T.log[3][1] === 'geloescht', T.log);
  T = bau({ pruefen: { ok: true, name: 'X', geloescht: false }, ja: false });
  await L.streckeEntfernenWeb(S, T.w);
  check('Rückfrage abgebrochen: nichts gelöscht', !T.log.includes('loeschen') && !T.log.some((x) => x[0] === 'fertig'));
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', fahrten: 1 } });
  await L.streckeEntfernenWeb(S, T.w);
  check(`mit Fahrt: „Strecke bleibt erhalten … ${SATZ} Jetzt pausieren?“ → pausiert`,
    T.log[1][1] === `Strecke bleibt erhalten\n\nAuf dieser Strecke gibt es schon eine Fahrt. ${SATZ}\n\nJetzt pausieren?` &&
      T.log.includes('pausieren') && J(T.log.at(-1)) === J(['fertig', 'pausiert']) && !T.log.includes('loeschen'), T.log);
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', fahrten: 3 }, ja: false });
  await L.streckeEntfernenWeb(S, T.w);
  check('… „Jetzt pausieren?“ abgelehnt: nichts geändert', !T.log.includes('pausieren') && !T.log.some((x) => x[0] === 'fertig'));
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', fahrten: 2 }, pausieren: false });
  await L.streckeEntfernenWeb(S, T.w);
  check('… Pausieren scheitert: kein fertig', T.log.includes('pausieren') && !T.log.some((x) => x[0] === 'fertig'));
  T = bau({ pruefen: { ok: false, fehler: 'hat_nachweise', fahrten: 2 } });
  await L.streckeEntfernenWeb({ ...S, active: false }, T.w);
  check('schon pausiert: nur Meldung („sie ist schon pausiert.“)', T.log[1][0] === 'meldung' && /2 Fahrten.*sie ist schon pausiert\.$/s.test(T.log[1][1]) && !T.log.includes('pausieren'), T.log);
  T = bau({ pruefen: { ok: true, name: 'X', geloescht: false }, loeschen: { ok: false, fehler: 'hat_nachweise', fahrten: 1 }, ja: true });
  await L.streckeEntfernenWeb(S, T.w);
  check('Fahrt kam zwischen Rückfrage und Löschen: „bleibt erhalten“ statt gelöscht', T.log.some((x) => x[0] === 'frage' && /^Strecke bleibt erhalten/.test(x[1])) && !T.log.some((x) => x[0] === 'fertig' && x[1] === 'geloescht'));
  T = bau({ pruefen: { ok: false, fehler: 'keine_strecke' } });
  await L.streckeEntfernenWeb(S, T.w);
  check('schon gelöscht: Meldung + zur Liste', J(T.log.slice(1)) === J([['meldung', 'Diese Strecke gibt es nicht mehr.'], ['fertig', 'weg']]));
  for (const [f, satz] of [['keine_rechte', /Nur der Inhaber kann Strecken löschen/], ['netz', /Internetverbindung/], ['server', /nicht geklappt/]]) {
    T = bau({ pruefen: { ok: false, fehler: f } });
    await L.streckeEntfernenWeb(S, T.w);
    check(`${f}: nur Meldung, nichts geändert`, T.log[1][0] === 'meldung' && satz.test(T.log[1][1]) && T.log.length === 2);
  }
  T = bau({ pruefen: { ok: false, fehler: 'fehlt' } });
  await L.streckeEntfernenWeb(S, T.w);
  check('Server noch ohne Funktion: Hinweis + Pausieren anbieten', /freigeschaltet[\s\S]*Jetzt pausieren\?$/.test(T.log[1][1]) && T.log.includes('pausieren'));
  check('alle Sätze ohne Fachwörter (RPC, SQL, Server, Funktion)',
    ['keine_rechte', 'keine_strecke', 'fehlt', 'netz', 'server'].every((f) => !/RPC|SQL|PGRST|Server|Funktion/.test(L.streckeAbsageText(f))) &&
      !/RPC|SQL|Server/.test(L.streckeBleibtText(0, true) + L.streckeFrageText('X')));
}

console.log('\n[3] Quelltext');
{
  const rd = lies('src/winterdex/pages/RouteDetail.tsx');
  check('Streckenseite: Knopf „Strecke löschen“ nur für den Inhaber, Ablauf über streckeEntfernenWeb mit Prüfen + Löschen über den Server',
    /const owner = org\?\.role === 'owner';/.test(rd) && /\{owner && \(\s*<p style=\{\{ marginTop: 24 \}\}>/.test(rd) &&
      /streckeLoeschenRpc\(client, rid, true\)/.test(rd) && /streckeLoeschenRpc\(client, rid, false\)/.test(rd) && /STRECKE_LOESCHEN_KNOPF/.test(rd));
  check('Pausieren nur über das Ändern von active (Regel route_update), nach dem Löschen zur Streckenliste, nach dem Pausieren neu laden',
    /client\.from\('route'\)\.update\(\{ active: false \}\)\.eq\('id', rid\)\.select\('id'\)/.test(rd) &&
      /fertig: \(art\) => \(art === 'pausiert' \? state\.reload\(\) : navigate\('\.\.\/strecken'\)\)/.test(rd));
  const alle = ['src/winterdex/pages/RouteDetail.tsx', 'src/winterdex/routes.ts', 'src/winterdex/streckeLoeschen.ts', 'src/winterdex/pages/Routes.tsx'].map(lies).join('\n');
  check('nirgends ein direktes delete auf route/route_run', !/from\('route(_run)?'\)\s*\.delete\(/.test(alle));
}

console.log('\n[4] Sprachen');
{
  const { readdirSync } = await import('node:fs');
  const I = path.join(here, '..', 'src/i18n');
  const teile = readdirSync(path.join(I, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
  const wb = (s) => Object.assign({}, ...teile.map((t) => { try { return JSON.parse(readFileSync(path.join(I, s, `${t}.json`), 'utf8')); } catch { return {}; } }));
  // Wortstamm „Strecke“ je Sprache wie wd.streckeLoeschen.strecke / dieseStreckeGibtEs
  const STRECKE = { en: 'route', cs: 'tras', da: 'rute', fr: 'parcours', it: 'percorso', hu: 'útvonal', nl: 'traject', nb: 'rute', pl: 'tras', ro: 'traseu', fi: 'reit', sv: 'sträckan', bg: 'маршрут' };
  const K = ['wd.streckeLoeschen.duKannstSiePausieren', 'wd.streckeLoeschen.sieIstSchonPausiert'];
  const ohne = [];
  const speicher = [];
  for (const [s, stamm] of Object.entries(STRECKE)) {
    const w = wb(s);
    for (const k of K) if (!String(w[k]).toLowerCase().includes(stamm)) ohne.push(`${s}: ${w[k]}`);
    if (s === 'en') continue;
    const sp = JSON.parse(readFileSync(path.join(here, '..', 'tools/i18n/uebersetzt', `${s}.json`), 'utf8'));
    for (const k of K) if (sp[k]?.t !== w[k]) speicher.push(`${s} ${k}`);
  }
  check('13 Sprachen: beide Sätze nennen die Strecke (kein „you can pause it“ nach „Routes …“)', ohne.length === 0, ohne);
  check('Übersetzungs-Speicher (12 Sprachen) gleich dem Wörterbuch', speicher.length === 0, speicher);
  const de = lies('src/i18n/de/wd.ts');
  check('Deutsch unverändert', de.includes("  'wd.streckeLoeschen.duKannstSiePausieren': 'du kannst sie pausieren.',\n") && de.includes("  'wd.streckeLoeschen.sieIstSchonPausiert': 'sie ist schon pausiert.',\n"));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
