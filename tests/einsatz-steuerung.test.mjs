// WinterDex Einsatz-Steuerung im Dashboard (06.12.2026). Ohne Browser und ohne Netz; Gerät absichtlich auf UTC — Uhrzeiten,
// „heute/morgen“ und die Zeitwahl müssen trotzdem in Wiener Zeit stimmen.
//   [1] team_stand: fm/ea/r/wetter lesen (ältere Server: aus)   [2] Tagesbilanz ohne angeordneten Einsatz, Zeile wie die App
//   [3] einsatz_lage lesen, Abrufe mit Attrappe (fehlt/Fehlercodes/Argumente)   [4] Zeit in Ortszeit (Sommer/Winter), Zeitwahl
//   [5] Texte wie die App   [6] Quelltext-Wächter
//
//   Aufruf:  node tests/einsatz-steuerung.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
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

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + extra}`);
};

const M = await web('src/winterdex/morgenDaten.ts');
const E = await web('src/winterdex/einsatzDaten.ts');
const TZ = 'Europe/Vienna';
// Sonntag, 06.12.2026, 18:00 Wien (= 17:00 UTC)
const JETZT = Date.UTC(2026, 11, 6, 17, 0);
const wien = (t, h, mi = 0) => Date.UTC(2026, 11, t, h - 1, mi); // Winterzeit: UTC+1
const iso = (ms) => new Date(ms).toISOString();

console.log('\n[1] team_stand: Einsatz-Felder');
const roh = (o, x = {}) => ({ v: 1, gleich: false, tag_ab: iso(wien(6, 0)), mitglieder: 4, o, ...x });
const ob = (id, x = {}) => ({ id, offen: true, g: 'tag', l: null, d: [], ...x });
const s1 = M.leseTeamStand(
  roh([ob('A', { a: 3 }), ob('B', { offen: true, r: true }), ob('C', { offen: false, l: { s: iso(wien(6, 7)), t: iso(wien(6, 7)), n: 'Max Huber' } })], {
    fm: true,
    wetter: 'an',
    ea: [{ id: 3, ab: iso(wien(6, 17)) }, { id: -1, ab: iso(wien(6, 17)) }, { id: 4 }],
  }),
);
check('fm, ea (nur gültige), Neuschnee-Erkennung, r → ruhig', s1.fm === true && s1.ea.length === 1 && s1.ea[0].id === 3 && s1.neuschnee === true && s1.o[1].ruhig === true && s1.o[0].ruhig === false);
const s0 = M.leseTeamStand(roh([ob('A')]));
check('älterer Server: Schalter aus, keine Anweisungen, kein Neuschnee', s0.fm === false && s0.ea.length === 0 && s0.neuschnee === false && s0.o[0].ruhig === false);

console.log('\n[2] Tagesbilanz ohne angeordneten Einsatz');
const b = M.tagesBilanz(['A', 'B', 'C'], s1, null, JETZT, TZ);
check('B (ohne Anweisung) zählt weder offen noch erledigt', b.gesamt === 2 && b.erledigt === 1 && b.offen === 1 && b.ruhig === 1 && b.offeneIds.join() === 'A', JSON.stringify(b));
check('Zeile „1 weiteres Objekt ohne angeordneten Einsatz“', M.ruhigZeile(b) === '1 weiteres Objekt ohne angeordneten Einsatz');
const alleRuhig = M.tagesBilanz(['B'], s1, null, JETZT, TZ);
check('alles ohne Anweisung: „Kein Einsatz angeordnet – …“, kein Knopf', M.ruhigZeile(alleRuhig) === 'Kein Einsatz angeordnet – die Betriebsleitung gibt die Objekte frei.' && M.knopfArt(alleRuhig, 'owner') === null);
check('ohne Schalter: keine Zeile', M.ruhigZeile(M.tagesBilanz(['A'], s0, null, JETZT, TZ)) === null);

console.log('\n[3] einsatz_lage lesen, Abrufe');
const anw = (x = {}) => ({ id: 7, ab: iso(wien(7, 2, 30)), erstellt_at: iso(JETZT), von: 'Eva Gruber', text: ' Eingänge zuerst ', alle: false, objekte: ['A', 'B'], an: 'zustaendig', empfaenger: 2, ich_empf: true, ich_ok: null, push: 'gesendet', geraete: 3, ...x });
const l = E.leseEinsatzLage({ v: 1, jetzt: iso(JETZT), verw: true, a: [anw({ q: [{ u: 'u2', n: 'Max Huber', at: iso(wien(6, 18, 4)) }, { u: 'u3', at: null }] }), { id: 'x' }] });
check('Lage gelesen, kaputte Anweisung verworfen, Notiz getrimmt', l.a.length === 1 && l.a[0].text === 'Eingänge zuerst' && l.a[0].q.length === 2);
check('falscher Vertrag → null', E.leseEinsatzLage({ v: 2, jetzt: iso(JETZT), a: [] }) === null && E.leseEinsatzLage(null) === null);
const aufrufe = [];
const sb = (antworten) => ({
  rpc: async (name, args) => {
    aufrufe.push([name, args]);
    const r = antworten[name];
    if (r instanceof Error) throw r;
    return r ?? { data: null, error: null };
  },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => antworten.org ?? { data: null, error: null } }) }) }),
});
check('Nachtrag fehlt → „fehlt“', (await E.ladeEinsatzLage(sb({ einsatz_lage: { data: null, error: { code: 'PGRST202', message: 'Could not find the function' }, status: 404 } }), 'o1')) === 'fehlt');
const r1 = await E.einsatzAnordnen(sb({ einsatz_anordnen: { data: { ok: true, id: 9, empfaenger: 2, ohne_zustaendige: 1 }, error: null } }), 'o1', { objekte: ['A'], ab: wien(7, 2, 30), text: ' x'.repeat(200), an: 'zustaendig' });
const a1 = aufrufe.at(-1)[1];
check('anordnen: Beginn ISO, Notiz ≤ 300, p_org', r1.ok && r1.wert.empfaenger === 2 && a1.p_ab === iso(wien(7, 2, 30)) && a1.p_text.length <= 300 && a1.p_org === 'o1' && a1.p_objekte.join() === 'A');
const r2 = await E.einsatzAnordnen(sb({ einsatz_anordnen: { data: { fehler: 'zeit' }, error: null } }), 'o1', { objekte: null, ab: null, text: '', an: 'alle' });
check('Server-Fehler „zeit“ → Satz wie die App', !r2.ok && E.fehlerText(r2.fehler) === 'Der Beginn darf höchstens 24 Stunden in der Zukunft liegen.' && aufrufe.at(-1)[1].p_text === null);
const r3 = await E.einsatzBeenden(sb({ einsatz_beenden: new Error('Failed to fetch') }), 7);
check('Netz weg → „netz“ (wirft nie)', !r3.ok && r3.fehler === 'netz');
check('Schalter lesen / ohne Spalte null', (await E.ladeFreigabe(sb({ org: { data: { einsatz_freigabe: true }, error: null } }), 'o1')) === true && (await E.ladeFreigabe(sb({ org: { data: {}, error: null } }), 'o1')) === null);
const z1 = await E.zustaendigSetzen(sb({ zustaendig_setzen: { data: { ok: true, zustaendig: ['u2'] }, error: null } }), 'A', ['u2', 'u9']);
check('Zuständig setzen: Server-Liste gewinnt (Ausgetretene fallen weg)', z1.ok && z1.wert.join() === 'u2' && aufrufe.at(-1)[1].p_property === 'A');
const mg = E.mitgliederAus([{ u: 'u1', n: 'Eva Gruber', rolle: 'owner' }, { u: 'u2', n: null, rolle: 'worker' }, { u: 'u3', n: null, rolle: 'admin' }, { n: 'ohne u' }], new Map([['u2', 'max@betrieb.at']]));
check('Mitglieder: Name → „E. Gruber“, sonst E-Mail, sonst „Verwalter 3“', mg.map((m) => m.name).join('|') === 'E. Gruber|max@betrieb.at|Verwalter 3');

console.log('\n[4] Zeit in Ortszeit (Gerät auf UTC)');
check('uhr: 17:00 UTC → 18:00 Wien', E.uhr(JETZT, TZ) === '18:00');
check('ortsZeit Winter: 07.12. 02:30 Wien = 01:30 UTC', E.ortsZeit(2026, 12, 7, 2, 30, TZ) === Date.UTC(2026, 11, 7, 1, 30));
check('ortsZeit Sommer: 01.07. 02:30 Wien = 00:30 UTC', E.ortsZeit(2026, 7, 1, 2, 30, TZ) === Date.UTC(2026, 6, 1, 0, 30));
check('Beginn: „ab sofort“ / „ab 21:00 Uhr“ / „morgen ab 02:30 Uhr“ / „seit 17:30 Uhr“',
  E.beginnText(iso(JETZT), JETZT, TZ) === 'ab sofort' && E.beginnText(iso(wien(6, 21)), JETZT, TZ) === 'ab 21:00 Uhr' && E.beginnText(iso(wien(7, 2, 30)), JETZT, TZ) === 'morgen ab 02:30 Uhr' && E.beginnText(iso(wien(6, 17, 30)), JETZT, TZ) === 'seit 17:30 Uhr');
const v = E.beginnVorschlaege(JETZT, TZ);
check('Zeitwahl 18:00: Jetzt, 19:00, 20:00, 21:00, morgen 02:30 …', v[0].ab === null && v.slice(1, 5).map((x) => x.label).join('|') === '19:00|20:00|21:00|morgen 02:30', v.map((x) => x.label).join('|'));
check('Zeitwahl: alles in der Zukunft, < 24 Std., aufsteigend', v.slice(1).every((x, i, a) => x.ab > JETZT && x.ab - JETZT < 24 * 3_600_000 && (i === 0 || a[i - 1].ab < x.ab)));
const v2 = E.beginnVorschlaege(wien(7, 2), TZ);
check('Zeitwahl 02:00: heute 02:30', v2[1].label === '02:30' && v2[1].ab === wien(7, 2, 30), v2.map((x) => x.label).join('|'));

console.log('\n[5] Texte wie die App');
check('Objekte: „2 Objekte · alle deine“ / „Alle Objekte“', E.objekteText({ alle: false, objekte: ['A', 'B'] }, new Set(['A', 'B'])) === '2 Objekte · alle deine' && E.objekteText({ alle: true, objekte: ['A'] }) === 'Alle Objekte');
check('Bestätigungen: „1 von 2 haben bestätigt“', E.quittungZeile(l.a[0]) === '1 von 2 haben bestätigt');
check('Quittung: „✓ 18:04“ in Wiener Zeit', E.quittungStand(l.a[0].q[0], TZ) === '✓ 18:04' && E.quittungName(l.a[0].q[1]) === 'Mitarbeiter');
check('Benachrichtigung: „an 3 Geräte gesendet“ / fehler → Warnung', E.pushZeile(l.a[0]) === 'Benachrichtigung an 3 Geräte gesendet' && E.pushWarnung({ push: 'fehler', empfaenger: 2 }) && !E.pushWarnung({ push: 'gesendet', empfaenger: 2 }));
check('„So entsteht offen“: gleiche Sätze wie die App', E.offenErklaerung({ freigabe: false, neuschnee: false })[0] === 'Jeden Tag um 0:00 Uhr gelten alle aktiven Objekte als offen – bis jemand im Team dort einen Einsatz dokumentiert.' && E.offenErklaerung({ freigabe: false, neuschnee: true }).some((z) => /Neuschnee/.test(z)) && /24 Stunden/.test(E.offenErklaerung({ freigabe: true, neuschnee: false })[0]));

console.log('\n[6] Quelltext-Wächter');
const st = lies('src/winterdex/EinsatzSteuerung.tsx');
const ed = lies('src/winterdex/einsatzDaten.ts');
const mk = lies('src/winterdex/MorgenKopf.tsx');
check('Lage nur bei laufender Anweisung (eaKey) laden', /eaKey \? ladeEinsatzLage\(client, orgId\) : Promise\.resolve\(null\)/.test(st));
check('ein Team-Stand-Abruf für Kopf und Steuerung', /stand=\{stand\.data\}/.test(mk) && !/ladeTeamStand/.test(st));
check('Zuständigkeit nur über RPC (kein direktes Schreiben)', !/from\('property'\)/.test(st + ed));
check('kein Kalendertag per toISOString().slice(0, 10)', ![st, ed].some((t) => /toISOString\(\)\s*\.\s*(slice|substring)\(\s*0\s*,\s*10\s*\)/.test(t)));
check('Notiz begrenzt (300)', /maxLength=\{300\}/.test(st) && /slice\(0, 300\)/.test(ed));
check('Übersicht lädt die Objekte nach Zuständigkeits-Änderung neu', /onObjekteNeu=\{state\.refresh\}/.test(lies('src/winterdex/pages/Overview.tsx')));

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
