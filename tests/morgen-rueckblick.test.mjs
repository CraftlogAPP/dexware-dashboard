// WinterDex Morgen-Übersicht + Monatsrückblick im Dashboard (02.12.2026). Ohne Browser und ohne Netz; Gerät absichtlich auf
// UTC — Tageszeit, „heute“ und Monatsgrenzen müssen trotzdem in Wiener Zeit stimmen. Wetter = echte Probe (wetterDemo.ts).
//   [1] Tageszeit + Datum (Wien)            [2] Lage aus heute_nacht (Wörter wie die Karte, unbekannt → keine)
//   [3] team_stand lesen/laden (kaputt → Rückfall)   [4] Bilanz: Server-Stand bzw. Einsätze seit Wiener Mitternacht
//   [5] Texte je Rolle, der eine Knopf      [6] ein heute_nacht-Abruf für Kopf + Karte (20 s)
//   [7] Monatsrückblick: Laden (eigener Betrieb, Grenzen, Seiten, Strecken fehlen), Adresse ?monat=, Bild nur Zahlen
//   [8] Quelltext-Wächter (Reihenfolge der Übersicht, Route, kein toISOString-Datum, Bild ohne HTML-Einsetzen)
//
//   Aufruf:  node tests/morgen-rueckblick.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'UTC';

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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const speicher = new Map();
globalThis.localStorage = {
  getItem: (k) => (speicher.has(k) ? speicher.get(k) : null),
  setItem: (k, v) => speicher.set(k, String(v)),
  removeItem: (k) => speicher.delete(k),
};
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const ohneKommentar = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500)}`);
};
const Z = (s) => Date.parse(s);
const iso = (ms) => new Date(ms).toISOString();
const TZ = 'Europe/Vienna';

const M = await web('src/winterdex/morgenDaten.ts');
const HN = await web('src/winterdex/heuteNachtDaten.ts');
const R = await web('src/winterdex/monatsRueckblick.ts');
const RD = await web('src/winterdex/rueckblickDaten.ts');
const { HN_PROBE_FROST } = await web('src/winterdex/wetterDemo.ts');

// ---------------------------------------------------------------- [1]
console.log('\n[1] Tageszeit + Datum in Wiener Zeit (Gerät auf UTC)');
for (const [t, p] of [
  ['2026-12-02T02:59:00Z', 'nacht'],
  ['2026-12-02T03:00:00Z', 'morgen'],
  ['2026-12-02T10:00:00Z', 'tag'],
  ['2026-12-02T16:00:00Z', 'abend'],
  ['2026-12-02T21:00:00Z', 'nacht'],
  ['2026-06-15T02:00:00Z', 'morgen'],
])
  check(`${t} → ${p}`, M.tagesPhase(Z(t), TZ) === p, M.tagesPhase(Z(t), TZ));
check('Datum „Mittwoch, 2. Dez.“', M.datumText(Z('2026-12-02T07:00:00Z'), TZ) === 'Mittwoch, 2. Dez.');
check('nach Wiener Mitternacht schon der 3. (Gerät: noch der 2.)', M.datumText(Z('2026-12-02T23:30:00Z'), TZ) === 'Donnerstag, 3. Dez.', M.datumText(Z('2026-12-02T23:30:00Z'), TZ));
check('Temperatur: −11 °C, nie „−0“', M.gradText(-11.4) === '−11 °C' && M.gradText(-0.3) === '0 °C' && M.gradText(null) === null);

// ---------------------------------------------------------------- [2]
console.log('\n[2] Lage aus heute_nacht');
{
  const d = HN.heuteNachtLesen(HN_PROBE_FROST);
  const jetzt = Date.parse(d.stand_at) + 5 * 60_000; // 01.12. 19:32 Wien
  const L = M.kopfLage(d, jetzt, TZ);
  const erste = d.stunden.find((s) => Date.parse(s.ts) >= Math.floor(jetzt / 3_600_000) * 3_600_000);
  check('Temperatur der laufenden Stunde', L.temp === M.gradText(erste.t), `${L.temp} / ${erste.t}`);
  const k = HN.kartenKopf(d, jetzt, TZ);
  check('Wort und Stufe = Kopf der Karte', L.wort === k.amp.wort && L.klasse === k.amp.klasse, `${L.wort} ${L.klasse}`);
  check('Glätte-Art ab Stufe 1 (Server-Titel)', !k.gefahr || L.art === (HN.artZeile(d)?.titel ?? null));
  const unb = M.kopfLage({ ...d, ampel_gesamt: null, morgen: { ...d.morgen, erwartet: null, gesendet_at: null } }, jetzt, TZ);
  check('Stufe unbekannt: keine Wörter (nie grün raten)', unb.wort === null && unb.klasse === null);
  check('ohne Daten: leer', M.kopfLage(null, jetzt, TZ).wort === null && M.kopfLage(null, jetzt, TZ).temp === null);
  check('Stand weit weg (keine laufende Stunde): keine Temperatur', M.kopfLage(d, jetzt + 3 * 86_400_000, TZ).temp === null);
}

// ---------------------------------------------------------------- [3]
console.log('\n[3] team_stand');
const tagAb = '2026-12-01T23:00:00Z';
const roh = (o, x = {}) => ({ v: 1, jetzt: '2026-12-02T07:00:00Z', tag_ab: tagAb, etag: 'e', gleich: false, mitglieder: 5, runde: null, wetter: 'aus', o, ...x });
{
  const s = M.leseTeamStand(
    roh([
      { id: 'A', offen: false, ab: tagAb, g: 'tag', l: { s: '2026-12-02T06:50:00Z', t: '2026-12-02T06:50:00Z', n: 'Max Huber', ich: false }, d: [], w: false },
      { id: 'B', offen: true, ab: '2026-12-02T06:00:00Z', g: 'neuschnee', l: { s: '2026-12-02T05:00:00Z', t: '2026-12-02T05:00:00Z', n: 'Ich', ich: true }, d: [{ n: 'Eva Berger', ich: false, seit: '2026-12-02T06:58:00Z' }, { n: 'Ich', ich: true, seit: '2026-12-02T06:59:00Z' }], w: true },
    ])
  );
  check('gelesen: 2 Objekte, 5 Mitglieder', s && s.o.length === 2 && s.mitglieder === 5);
  check('wieder fällig erkannt (Neuschnee nach Einsatz heute)', s.o[1].wieder === true && s.o[0].wieder === false);
  check('„dort“: nur andere', s.o[1].d.length === 1 && s.o[1].d[0].n === 'Eva Berger');
  check('kaputt → null', M.leseTeamStand({ v: 2 }) === null && M.leseTeamStand(roh([{ id: 1 }])) === null && M.leseTeamStand({ ...roh([]), gleich: true }) === null && M.leseTeamStand(null) === null);
  const lade = async (antwort) => (await M.ladeTeamStand({ rpc: async () => antwort }, 'org1')).art;
  check('laden: Funktion fehlt am Server → aus (Rückfall auf die Einsätze)', (await lade({ data: null, error: { code: 'PGRST202' } })) === 'aus' && (await lade({ data: null, error: { message: 'x' }, status: 404 })) === 'aus');
  check('laden: jeder andere Fehler → fehler, kein Rückfall', (await lade({ data: null, error: { code: '57014', message: 'timeout' }, status: 500 })) === 'fehler' && (await lade({ data: null, error: { message: 'JWT expired' }, status: 401 })) === 'fehler' && (await lade({ data: { v: 2 }, error: null })) === 'fehler' && (await lade({ data: null, error: null })) === 'fehler');
  check('laden: wirft → fehler', (await M.ladeTeamStand({ rpc: async () => { throw new Error('Netz'); } }, 'org1')).art === 'fehler');
  let args = null;
  const g = await M.ladeTeamStand({ rpc: async (n, a) => ((args = [n, a]), { data: roh([]), error: null }) }, 'org1');
  // Nach einem Fehler gilt der letzte Stand mit Hinweis weiter: höchstens 12 Std., nie über Mitternacht des Betriebs
  const um = (iso) => M.ladeTeamStand({ rpc: async () => ({ data: roh([]), error: null }) }, 'org1', () => Z(iso));
  const frueh = await um('2026-12-02T04:00:00Z');
  const fehler = { art: 'fehler' };
  const nach = M.standDanach(frueh, fehler, Z('2026-12-02T09:00:00Z'));
  check('Fehler nach gutem Stand: Stand bleibt, ist aber alt', nach.art === 'ok' && nach.alt === true && nach.stand === frueh.stand && nach.geladen === frueh.geladen && !frueh.alt);
  check('… auch beim nächsten Fehler, der nächste gute Stand ersetzt ihn', M.standDanach(nach, fehler, Z('2026-12-02T09:01:00Z')).alt === true && M.standDanach(nach, frueh, Z('2026-12-02T09:02:00Z')) === frueh);
  check('nach 12 Std. unbekannt', M.standDanach(frueh, fehler, Z('2026-12-02T16:01:00Z')).art === 'fehler');
  const abends = await um('2026-12-02T22:00:00Z');
  check('ab Mitternacht des Betriebs unbekannt', M.standDanach(abends, fehler, Z('2026-12-02T22:59:00Z')).art === 'ok' && M.standDanach(abends, fehler, Z('2026-12-02T23:00:00Z')).art === 'fehler');
  check('erster Abruf scheitert → unbekannt; Server ohne Team-Stand bleibt „aus“', M.standDanach(null, fehler, 0) === fehler && M.standDanach({ art: 'aus' }, fehler, 0).art === 'aus');
  check('laden: RPC team_stand mit p_org', g.art === 'ok' && g.stand.mitglieder === 5 && args[0] === 'team_stand' && args[1].p_org === 'org1');
}

// ---------------------------------------------------------------- [4]
console.log('\n[4] Bilanz');
{
  const jetzt = Z('2026-12-02T07:00:00Z'); // 08:00 Wien
  const stand = M.leseTeamStand(
    roh([
      { id: 'A', offen: false, ab: tagAb, g: 'tag', l: { s: '2026-12-02T06:50:00Z', t: '2026-12-02T06:50:00Z', n: 'Max Huber', ich: false }, d: [], w: false },
      { id: 'B', offen: false, ab: tagAb, g: 'tag', l: { s: '2026-12-02T06:10:00Z', t: '2026-12-02T06:10:00Z', n: 'Ich Selbst', ich: true }, d: [], w: false },
      { id: 'C', offen: false, ab: tagAb, g: 'tag', l: { s: '2026-12-02T03:00:00Z', t: '2026-12-02T03:00:00Z', n: 'Karl Maier', ich: false }, d: [], w: false },
      { id: 'D', offen: true, ab: tagAb, g: 'tag', l: null, d: [{ n: 'Eva Berger', ich: false, seit: '2026-12-02T06:58:00Z' }], w: false },
      { id: 'E', offen: true, ab: '2026-12-02T06:00:00Z', g: 'neuschnee', l: { s: '2026-12-02T05:00:00Z', t: '2026-12-02T05:00:00Z', n: 'Max Huber', ich: false }, d: [], w: false },
    ])
  );
  const b = M.tagesBilanz(['A', 'B', 'C', 'D', 'E', 'F'], stand, null, jetzt, TZ);
  check('Server: 3 von 6 erledigt, 1 wieder fällig, 1 von mir', b.erledigt === 3 && b.offen === 3 && b.wiederFaellig === 1 && b.vonMir === 1 && b.quelle === 'server', JSON.stringify(b));
  check('unterwegs: E. Berger (dort), M. Huber (vor 10 Min.) — nicht K. Maier (vor 4 Std.), nicht ich', JSON.stringify(b.unterwegs) === '["E. Berger","M. Huber"]', JSON.stringify(b.unterwegs));
  check('offene in Reihenfolge der Objekte', JSON.stringify(b.offeneIds) === '["D","E","F"]');
  // Rückfall ohne Server: Einsätze seit Wiener Mitternacht
  const ops = [
    { property_id: 'A', started_at: '2026-12-01T23:30:00Z', canceled: false }, // 02.12. 00:30 Wien → heute (UTC-Datum: 1.12.!)
    { property_id: 'B', started_at: '2026-12-01T22:30:00Z', canceled: false }, // 01.12. 23:30 Wien → gestern
    { property_id: 'C', started_at: '2026-12-02T06:00:00Z', canceled: true }, // Storno
    { property_id: 'D', started_at: '2026-12-02T09:00:00Z', canceled: false }, // in der Zukunft
    { property_id: 'E', started_at: '2026-12-02T06:30:00Z', canceled: false },
  ];
  const r = M.tagesBilanz(['A', 'B', 'C', 'D', 'E'], null, ops, jetzt, TZ);
  check('Rückfall: A (00:30 Wien) + E = 2 erledigt; gestern/Storno/Zukunft nicht', r.erledigt === 2 && r.quelle === 'einsaetze' && JSON.stringify(r.offeneIds) === '["B","C","D"]', JSON.stringify(r));
  const spaet = M.tagesBilanz(['A', 'E'], null, ops, Z('2026-12-02T23:30:00Z'), TZ); // 03.12. 00:30 Wien
  check('nach Wiener Mitternacht: neuer Tag, nichts erledigt (UTC-Datum wäre noch der 2.)', spaet.erledigt === 0, JSON.stringify(spaet));
  check('Rückfall: keine Namen', r.unterwegs.length === 0 && M.teamZeile(r, 'owner', 5) === null);
  check('leer', M.tagesBilanz([], null, [], jetzt, TZ).gesamt === 0 && M.fortschrittText(M.tagesBilanz([], null, [], jetzt, TZ)) === null);
  // ---------------------------------------------------------------- [5]
  console.log('\n[5] Texte je Rolle + Knopf');
  check('„3 von 6 Objekten erledigt“', M.fortschrittText(b) === '3 von 6 Objekten erledigt');
  check('Mitarbeiter: „1 davon von dir“; Inhaber/Verwalter: keine Zeile', M.eigeneZeile(b, 'worker') === '1 davon von dir' && M.eigeneZeile(b, 'owner') === null && M.eigeneZeile(b, 'admin') === null);
  check('Team-Zeile nur Inhaber/Verwalter', M.teamZeile(b, 'owner', 5) === 'Unterwegs: E. Berger, M. Huber' && M.teamZeile(b, 'admin', 5) !== null && M.teamZeile(b, 'worker', 5) === null);
  check('Einzelbetrieb: keine Team-Zeile; Team ohne Leute: „Gerade niemand unterwegs“', M.teamZeile(b, 'owner', 1) === null && M.teamZeile({ ...b, unterwegs: [] }, 'owner', 4) === 'Gerade niemand unterwegs');
  check('alter Stand: „6 von 6 …“ ohne „Alle“ und ohne Häkchen', M.fortschrittText({ ...b, erledigt: 6, offen: 0 }, true) === '6 von 6 Objekten erledigt' && M.fortschrittText(b, true) === '3 von 6 Objekten erledigt');
  check('alles erledigt / nichts erledigt', M.fortschrittText({ ...b, erledigt: 6, offen: 0 }) === 'Alle 6 Objekte erledigt ✓' && M.fortschrittText({ ...b, erledigt: 0 }) === '6 Objekte offen');
  check('Knopf: Mitarbeiter → Außendienst, Chef → offene Objekte, fertig → keiner', M.knopfArt(b, 'worker') === 'aussendienst' && M.knopfArt(b, 'owner') === 'offene' && M.knopfArt({ ...b, offen: 0 }, 'owner') === null);
  check('Knopf ohne Stand: Mitarbeiter kommen trotzdem in den Außendienst, Chef ohne Knopf', M.knopfArt(null, 'worker') === 'aussendienst' && M.knopfArt(null, 'owner') === null && M.knopfArt(null, 'admin') === null);
  // „davon n nur kontrolliert“ (team-lead 02.12.): letzter Einsatz heute (Wien) = checked_no_action, nur erledigte aktive Objekte
  const kops = [
    { property_id: 'A', started_at: '2026-12-02T05:00:00Z', canceled: false, action: 'gritted' },
    { property_id: 'A', started_at: '2026-12-02T06:00:00Z', canceled: false, action: 'checked_no_action' }, // letzter → zählt
    { property_id: 'B', started_at: '2026-12-02T06:10:00Z', canceled: false, action: 'checked_no_action' },
    { property_id: 'B', started_at: '2026-12-02T06:20:00Z', canceled: false, action: 'cleared' }, // letzter = geräumt → nicht
    { property_id: 'C', started_at: '2026-12-02T06:30:00Z', canceled: true, action: 'checked_no_action' }, // Storno
    { property_id: 'C', started_at: '2026-12-01T22:30:00Z', canceled: false, action: 'checked_no_action' }, // gestern (Wien)
    { property_id: 'D', started_at: '2026-12-02T06:40:00Z', canceled: false, action: 'checked_no_action' }, // D ist offen
    { property_id: 'X', started_at: '2026-12-02T06:40:00Z', canceled: false, action: 'checked_no_action' }, // nicht aktiv
  ];
  const nk = M.nurKontrolliert(b, ['A', 'B', 'C', 'D', 'E', 'F'], kops, jetzt, TZ);
  check('nur kontrolliert: A zählt (letzter Einsatz), B nicht (danach geräumt), Storno/gestern/offen/fremd nicht → 1', nk === 1, nk);
  check('Zeile „davon 1 nur kontrolliert“; 0 → keine Zeile; ohne Einsätze → 0', M.kontrolliertZeile(nk) === 'davon 1 nur kontrolliert' && M.kontrolliertZeile(0) === null && M.nurKontrolliert(b, ['A'], null, jetzt, TZ) === 0);
  const nk2 = M.nurKontrolliert(b, ['A', 'B', 'C'], [...kops, { property_id: 'C', started_at: '2026-12-01T23:10:00Z', canceled: false, action: 'checked_no_action' }], jetzt, TZ);
  check('00:10 Wien (UTC noch 1.12.) zählt als heute → 2', nk2 === 2, nk2);
  check('Kopf zeigt die Zeile (kontrolliert über nurKontrolliert/kontrolliertZeile)', /nurKontrolliert\(bilanz/.test(lies('src/winterdex/MorgenKopf.tsx')) && /wd-morgen-kontrolliert/.test(lies('src/winterdex/MorgenKopf.tsx')));
}

// ---------------------------------------------------------------- [6]
console.log('\n[6] ein heute_nacht-Abruf für Kopf und Karte');
{
  let n = 0;
  const sb = { rpc: async () => (n++, { data: HN_PROBE_FROST, error: null, status: 200 }) };
  let t = 1_000_000;
  const a = HN.ladeHeuteNachtGeteilt(sb, 'org1', () => t);
  const b = HN.ladeHeuteNachtGeteilt(sb, 'org1', () => t + 5000);
  await a;
  check('zweite Stelle innerhalb 20 s: derselbe Abruf', a === b && n === 1);
  t += 21_000;
  await HN.ladeHeuteNachtGeteilt(sb, 'org1', () => t);
  check('nach 20 s: neuer Abruf', n === 2);
  await HN.ladeHeuteNachtGeteilt({ rpc: sb.rpc }, 'org1', () => t);
  await HN.ladeHeuteNachtGeteilt(sb, 'org2', () => t);
  check('anderer Client bzw. anderer Betrieb: eigener Abruf', n === 4);
}

// ---------------------------------------------------------------- [7]
console.log('\n[7] Monatsrückblick (Dashboard)');
{
  const abfragen = [];
  const tabellen = {
    operation: [
      { id: 'a', org_id: 'org1', property_id: 'P1', started_at: '2026-10-31T23:10:00Z', action: 'cleared', canceled: false },
      { id: 'b', org_id: 'org1', property_id: 'P2', started_at: '2026-11-30T23:30:00Z', action: 'cleared', canceled: false },
      { id: 'c', org_id: 'org1', property_id: 'P1', started_at: '2026-10-05T08:00:00Z', action: 'cleared', canceled: false },
      { id: 'x', org_id: 'org2', property_id: 'P9', started_at: '2026-11-05T08:00:00Z', action: 'cleared', canceled: false },
      ...Array.from({ length: 4 }, (_, i) => ({ id: `s${i}`, org_id: 'org1', property_id: 'P3', started_at: iso(Z('2026-11-10T08:00:00Z') + i * 60_000), action: 'gritted', grit_material: 'Splitt', canceled: false })),
    ],
  };
  let fehltRuns = true;
  const sb = {
    from(t) {
      const q = { t, f: [], range: null, sp: null };
      const b = {
        select: (s) => ((q.sp = s), b),
        eq: (k, v) => (q.f.push(['eq', k, v]), b),
        gte: (k, v) => (q.f.push(['gte', k, v]), b),
        lt: (k, v) => (q.f.push(['lt', k, v]), b),
        order: () => b,
        range: (a, z) => ((q.range = [a, z]), b),
        then(res, rej) {
          abfragen.push(q);
          if (t === 'route_run' && fehltRuns) return Promise.resolve({ data: null, error: { code: '42P01', message: 'relation "route_run" does not exist' } }).then(res, rej);
          const rows = (tabellen[t] ?? [])
            .filter((r) => q.f.every(([o, k, v]) => (o === 'eq' ? r[k] === v : o === 'gte' ? Z(r[k]) >= Z(v) : Z(r[k]) < Z(v))))
            .sort((x, y) => Z(x.started_at) - Z(y.started_at));
          return Promise.resolve({ data: rows.slice(q.range[0], Math.min(q.range[1] + 1, q.range[0] + 2)), error: null }).then(res, rej);
        },
      };
      return b;
    },
  };
  const r = await RD.ladeRueckblick(sb, 'org1', { j: 2026, m: 11 }, Z('2026-12-02T08:00:00Z'));
  check('November: 1 (00:10 Wien am 1.) + 4 = 5 Einsätze; Dezember, Oktober, fremder Betrieb nicht', r.einsaetze === 5 && r.objekte === 2 && r.vormonat === 1, JSON.stringify(r));
  const op = abfragen.filter((q) => q.t === 'operation');
  check('eigener Betrieb + Wiener Grenzen (Vormonat bis Monatsende)', op.every((q) => q.f.some(([o, k, v]) => o === 'eq' && k === 'org_id' && v === 'org1')) && op[0].f.some(([o, , v]) => o === 'gte' && v === '2026-09-30T22:00:00.000Z') && op[0].f.some(([o, , v]) => o === 'lt' && v === '2026-11-30T23:00:00.000Z'), JSON.stringify(op[0].f));
  check('Seiten bis zur leeren Seite (Server liefert nur 2 je Abfrage)', op.length === 4, String(op.length));
  check('schmale Spalten (keine Namen, Fotos, Orte)', !/performer|photo|lat|lng|notes/.test(op[0].sp));
  check('Strecken-Tabelle fehlt → ohne Fahrten', r.fahrten === 0 && r.km === 0);
  fehltRuns = false;
  let wirft = false;
  try {
    await RD.ladeRueckblick({ from: () => ({ select: () => ({ eq: () => ({ gte: () => ({ lt: () => ({ order: () => ({ order: () => ({ range: () => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) }) }) }) }) }) }) }) }, 'org1', { j: 2026, m: 11 });
  } catch {
    wirft = true;
  }
  check('Netzfehler → wirft (Seite zeigt den Fehler)', wirft);
  const { monatAusAdresse } = RD;
  {
    const j = { j: 2026, m: 12 };
    check('?monat=2026-11 gültig', JSON.stringify(monatAusAdresse('2026-11', j)) === '{"j":2026,"m":11}');
    check('?monat: Zukunft, > 12 Monate, Unsinn → null', monatAusAdresse('2027-01', j) === null && monatAusAdresse('2025-11', j) === null && monatAusAdresse('2026-13', j) === null && monatAusAdresse('abc', j) === null && monatAusAdresse(null, j) === null);
  }
  const svg = R.rueckblickSvg(r);
  check('Bild: nur Zahlen (keine Objekt-Kennungen), Adresse da', !/P1|P2|P3|org1/.test(svg) && svg.includes('winterdex.dexware.app'));
}

// ---------------------------------------------------------------- [8]
console.log('\n[8] Quelltext-Wächter');
{
  const ov = lies('src/winterdex/pages/Overview.tsx');
  check('Übersicht: Kopf vor Monatsrückblick vor Karte „Heute Nacht“', ov.indexOf('<MorgenKopf') > 0 && ov.indexOf('<MorgenKopf') < ov.indexOf('<RueckblickHinweis') && ov.indexOf('<RueckblickHinweis') < ov.indexOf('<HeuteNacht'));
  check('Karte „Heute Nacht“ lädt geteilt (ein Abruf je Seite)', /ladeHeuteNachtGeteilt\(client, orgId\)/.test(lies('src/winterdex/HeuteNacht.tsx')) && /ladeHeuteNachtGeteilt/.test(lies('src/winterdex/MorgenKopf.tsx')));
  // Alex 02.12.: Karte am Monatsanfang und Link „Monatsrückblick“ nur für Inhaber/Verwalter (App: gar nicht mehr für Mitarbeiter)
  check('Übersicht: chef = Inhaber/Verwalter', /const chef = orgCtx\?\.role === 'owner' \|\| orgCtx\?\.role === 'admin';/.test(ov));
  check('Übersicht: Karte „Dein <Monat>“ nur für chef', /\{orgCtx && \(\s*<MorgenKopf[\s\S]*\{chef && <RueckblickHinweis /.test(ov) && (ov.match(/<RueckblickHinweis /g) ?? []).length === 1);
  check('Übersicht: dauerhafter Link „Monatsrückblick“ nur für chef', /\{chef && <> <Link to="rueckblick">Monatsrückblick<\/Link><\/>\}/.test(ov) && (ov.match(/to="rueckblick"/g) ?? []).length === 1);
  check('Route „rueckblick“ im WinterDex-Bereich',/<Route path="rueckblick" element=\{<Rueckblick \/>\} \/>/.test(lies('src/winterdex/WinterdexArea.tsx')));
  for (const f of ['src/winterdex/morgenDaten.ts', 'src/winterdex/MorgenKopf.tsx', 'src/winterdex/monatsRueckblick.ts', 'src/winterdex/rueckblickDaten.ts', 'src/winterdex/RueckblickHinweis.tsx', 'src/winterdex/pages/Rueckblick.tsx'])
    check(`${f}: kein toISOString().slice(0, 10)`, !/toISOString\(\)\s*\.slice\(\s*0\s*,\s*10\s*\)/.test(ohneKommentar(lies(f))));
  const rb = lies('src/winterdex/pages/Rueckblick.tsx');
  check('Bild als <img> mit kodierter SVG-Adresse, kein dangerouslySetInnerHTML', /encodeURIComponent\(rueckblickSvg/.test(rb) && !/dangerouslySetInnerHTML/.test(rb + lies('src/winterdex/MorgenKopf.tsx') + lies('src/winterdex/RueckblickHinweis.tsx')));
  const mk = lies('src/winterdex/MorgenKopf.tsx');
  const knopfTeil = mk.slice(mk.lastIndexOf("{knopf === 'aussendienst'"), mk.indexOf('</details>'));
  check('nur EINE Wetteraussage: Knöpfe ohne Wetter (kein Lage-Satz, keine Glätte-Wörter)', knopfTeil.length > 200 && !/lage\.|satz|Glätte|°C/.test(knopfTeil));
  const r = R.rueckblickRechnen({ j: 2026, m: 11 }, [], []);
  check('Rückblick: Nächte = Einsatztage → frühester Start statt Einsatztage', (() => {
    const t = R.kacheln({ ...r, objekte: 3, naechte: 5, tage: 5, fruehester: '03:10' }).map((k) => k.text);
    return !t.includes('Einsatztage') && t.includes('frühester Start');
  })());
  check('Kopf: kein eigener Takt unter 60 s', !/useLiveRefresh\(\[[^\]]*\],\s*(\d{1,4}|[1-5]\d_?000)\)/.test(lies('src/winterdex/MorgenKopf.tsx')));
}

// ---------------------------------------------------------------- [9]
console.log('\n[9] Streumenge im Rückblick (gleiche Lese-Regeln wie streumenge.ts)');
{
  const SM = await web('src/winterdex/streumenge.ts');
  // dieselben Beispiele für beide Leser (Kopie in monatsRueckblick.ts muss genau wie streumenge.ts lesen)
  const beispiele = [
    '12,5 kg', '1500 kg', '1.500 kg', '1.500,5 kg', '12.5 kg', 'ca. 10 kg', 'Ca 10 kg', 'circa 3 kg', '~ 4 kg', 'rund 7 kg', 'ungefähr 2 kg',
    '10kg', '  10   KG ', '10 Kilo', '3 Kilogramm', '0,5 t', '1 Tonne', '2 to', '250 g', '250 Gramm', '30 l', '20 Liter', '15 ltr', '500 ml',
    '20 g/m²', '15 g/m2', '12 g/qm', '10 gr/m²', '0.125 kg', '12 kg.', '0 kg', '1.000.000 kg',
    'eine Schaufel', '120', '10-15 kg', '10–15 kg', '2 Eimer', '10 kg Salz', '1,500,5 kg', '1.50.0 kg', '', '   ', null, undefined, '-5 kg', 'kg',
  ];
  const abweichend = beispiele.filter((b) => JSON.stringify(R.rbLeseStreumenge(b)) !== JSON.stringify(SM.leseStreumenge(b)));
  check(`beide Leser gleich (${beispiele.length} Beispiele)`, abweichend.length === 0, abweichend);
  const zahlen = ['12,5', '1.500', '1.500,5', '12.5', '0.125', '1,500,5', '1.50.0', '007', ' 3 ', 'x'];
  check('beide Zahl-Leser gleich', zahlen.every((z) => R.rbLeseZahl(z) === SM.leseZahl(z)), zahlen.map((z) => [z, R.rbLeseZahl(z), SM.leseZahl(z)]));
  // Quelltext: gleiche Einheiten-Tabelle (Kopie vollständig)
  const tabelle = (t, name) => t.slice(t.indexOf(`const ${name}`), t.indexOf('};', t.indexOf(`const ${name}`)));
  const e1 = tabelle(lies('src/winterdex/streumenge.ts'), 'EINHEITEN').replace(/^.*?\{/s, '');
  const e2 = tabelle(lies('src/winterdex/monatsRueckblick.ts'), 'RB_EINHEITEN').replace(/^.*?\{/s, '');
  check('Einheiten-Tabelle Zeichen für Zeichen gleich', e1.length > 200 && e1 === e2);
  check('monatsRueckblick.ts weiter ohne Importe', !/^\s*import\s/m.test(lies('src/winterdex/monatsRueckblick.ts')));

  const NOV = { j: 2026, m: 11 };
  const e = (t, action, grit_amount, x = {}) => ({ started_at: t, action, grit_material: 'Salz', grit_amount, property_id: 'A', ...x });
  const ops = [
    e('2026-11-03T05:00:00Z', 'gritted', '1.200 kg'),
    e('2026-11-04T05:00:00Z', 'cleared_gritted', '600,5 kg'),
    e('2026-11-05T05:00:00Z', 'cleared_gritted', '0,1 t'),
    e('2026-11-06T05:00:00Z', 'gritted', '30 g/m²'), // je Fläche → nie summiert
    e('2026-11-07T05:00:00Z', 'gritted', 'eine Schaufel'), // nicht lesbar → gezählt
    e('2026-11-08T05:00:00Z', 'gritted', '500 kg', { canceled: true }), // Storno
    e('2026-11-09T05:00:00Z', 'cleared', '99 kg'), // nur geräumt → keine Streumenge
    e('2026-11-10T05:00:00Z', 'checked_no_action', '99 kg'),
    e('2026-11-30T23:30:00Z', 'gritted', '400 kg'), // 1.12. Wien → Dezember
    e('2026-11-11T05:00:00Z', 'gritted', '   '), // leer → weder Menge noch „nicht lesbar“
  ];
  const fahrten = [
    { started_at: '2026-11-12T03:00:00Z', action: 'cleared_gritted', grit_material: 'Sole', grit_amount: '240 l', track_length_m: 5000 },
    { started_at: '2026-11-13T03:00:00Z', action: 'gritted', grit_material: 'Salz', grit_amount: '50 kg', canceled: true, track_length_m: 5000 },
  ];
  const r = R.rueckblickRechnen(NOV, ops, fahrten);
  check('kg: 1.200 + 600,5 + 100 = 1.900,5 (Storno, nur geräumt, kontrolliert, Dezember, g/m² nicht)', r.streumenge && r.streumenge.kg === 1900.5, r.streumenge);
  check('Liter getrennt: 240 (Fahrt), Storno-Fahrt nicht', r.streumenge && r.streumenge.l === 240, r.streumenge);
  check('nicht lesbar gezählt: 1 (leer zählt nicht)', r.streumenge && r.streumenge.nichtLesbar === 1, r.streumenge);
  check('Text: „1,9 t + 240 l“', R.streumengeText(r) === '1,9 t + 240 l', R.streumengeText(r));
  check('kg-Text: 640 kg · 12,5 kg · 999 kg · ab gerundet 1.000 kg in t (1 t · 1,8 t · 12,5 t · 150 t)', [640, 12.5, 999.4, 999.6, 1849, 12500, 150000].map(R.kgText).join(' | ') === '640 kg | 12,5 kg | 999 kg | 1 t | 1,8 t | 12,5 t | 150 t', [640, 12.5, 999.4, 999.6, 1849, 12500, 150000].map(R.kgText));
  const nurG = R.rueckblickRechnen(NOV, [e('2026-11-03T05:00:00Z', 'gritted', '20 g/m²'), e('2026-11-04T05:00:00Z', 'gritted', 'viel')], []);
  check('nur g/m² und nicht Lesbares → keine Menge (keine Zeile, nie „0 kg“)', nurG.streumenge === null && R.streumengeText(nurG) === null);
  const nullKg = R.rueckblickRechnen(NOV, [e('2026-11-03T05:00:00Z', 'gritted', '0 kg'), e('2026-11-03T06:00:00Z', 'gritted', '10 g')], []);
  check('0 kg bzw. 10 g (0,01 kg) → keine Zeile', nullKg.streumenge === null, nullKg.streumenge);
  const nurL = R.rueckblickRechnen(NOV, [e('2026-11-03T05:00:00Z', 'gritted', '1500 l')], []);
  check('nur Liter: „1.500 l“ (kein „0 kg“)', R.streumengeText(nurL) === '1.500 l', R.streumengeText(nurL));
  check('alter Zwischenspeicher ohne Feld: kein Fehler, keine Zeile', R.streumengeText({}) === null && !R.rueckblickSvg({ ...r, streumenge: undefined }).includes('Gestreut · meist'));

  const svg = R.rueckblickSvg(r);
  check('Bild: rechte Spalte „Gestreut · meist Salz“ über der Menge', svg.includes('text-anchor="end">Gestreut · meist Salz<') && svg.includes('font-weight="700" text-anchor="end">1,9 t + 240 l<'));
  check('Bild ohne Menge: wie bisher „meist …“ unten rechts', (() => {
    const s = R.rueckblickSvg({ ...r, streumenge: null });
    return s.includes('>meist Salz<') && !s.includes('Gestreut · meist');
  })());
  check('Bild: keine Objekt-Kennungen, kein NaN/undefined', !/>A<|NaN|undefined/.test(svg));
  // Platz: Mengen-Schrift wird kleiner, wenn Maßnahme und Menge sonst zusammenstoßen
  const lang = R.rueckblickSvg({ ...r, massnahme: { action: 'cleared_gritted', prozent: 100 }, streumenge: { kg: 999.4, l: 123456, nichtLesbar: 0 } });
  const gr = Number(/font-size="(\d+)" fill="#FFFFFF" font-weight="700" text-anchor="end">999 kg \+ 123\.456 l</.exec(lang)?.[1]);
  check('lange Menge neben langer Maßnahme: kleinere Schrift (22–35)', gr >= 22 && gr < 36, String(gr));
  const kurz = Number(/font-size="(\d+)" fill="#FFFFFF" font-weight="700" text-anchor="end">1,9 t \+ 240 l</.exec(svg)?.[1]);
  check('übliche Menge: volle Größe 36', kurz === 36, String(kurz));
  check('Satz nennt die Menge', R.rueckblickSatz(r).includes('1,9 t + 240 l gestreut, meist Salz'), R.rueckblickSatz(r));
  check('Laden: grit_amount in beiden Abfragen (Dashboard)', /'id, property_id, started_at, action, grit_material, grit_amount, canceled'/.test(lies('src/winterdex/rueckblickDaten.ts')) && /'id, started_at, action, grit_material, grit_amount, canceled, track_length_m'/.test(lies('src/winterdex/rueckblickDaten.ts')));
}

console.log(`\n${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
