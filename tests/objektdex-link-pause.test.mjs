// ObjektDex: Der Inhaber erfährt, dass seine Auftraggeber-Links pausieren (src/objektdex/linkPause.ts, 24.12.2026)
//   [1] Antwort des Servers: nur, was ganz passt   [2] ein Satz für alle Links   [3] Abruf wirft nie
//   [4] Die Seiten: nur für den Inhaber, die Liste wartet nicht darauf   [5] Texte in allen Sprachen
//   node tests/objektdex-link-pause.test.mjs
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';

globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const P = await lade('src/objektdex/linkPause.ts');
const { supabaseData } = await lade('src/objektdex/data.ts');
const gleich = (name, ist, soll) => check(name, JSON.stringify(ist) === JSON.stringify(soll), `ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`);
const p = (id, ab, pausiert) => ({ id, ab, pausiert });
const A = p('a', '2027-01-02T22:59:59.123456+00:00', true);

console.log('[1] Antwort des Servers');
{
  gleich('ganze Antwort', P.lesePausen([A]), [A]);
  gleich('mehr Felder als erwartet: nur die drei bekannten', P.lesePausen([{ ...A, name: 'X' }]), [A]);
  for (const [n, x] of [['null', null], ['Text', 'x'], ['Objekt', { id: 'a' }], ['leere Liste', []], ['ohne Zeitpunkt', [{ id: 'a', pausiert: true }]], ['Zeitpunkt unlesbar', [p('a', 'bald', true)]],
    ['Zeitpunkt null (nie Pro bestätigt, kein Anlegedatum)', [p('a', null, true)]], ['pausiert fehlt', [{ id: 'a', ab: A.ab }]], ['leerer Eintrag', [null]]]) gleich(`${n}: kein Hinweis`, P.lesePausen(x), []);
}

console.log('[2] Ein Satz für alle Links');
{
  const spaet = p('b', '2027-01-05T10:00:00+00:00', true);
  const laeuft = p('c', '2026-12-31T10:00:00+01:00', false);
  gleich('keiner', P.pauseHinweis([]), null);
  gleich('mehrere pausiert: der früheste', P.pauseHinweis([spaet, A])?.id, 'a');
  gleich('einer pausiert, einer läuft noch: der pausierte, auch wenn er später liegt', P.pauseHinweis([laeuft, spaet])?.id, 'b');
  gleich('alle laufen noch: der früheste', P.pauseHinweis([p('d', '2027-01-01T00:00:00+02:00', false), p('e', '2026-12-31T23:00:00+00:00', false)])?.id, 'd');
  const liste = [spaet, A];
  P.pauseHinweis(liste);
  gleich('die Liste bleibt unverändert', liste.map((x) => x.id), ['b', 'a']);
}

console.log('[3] Abruf');
{
  const mit = (rpc) => supabaseData({ rpc }, 'org').linkPausen();
  let gefragt = '';
  gleich('Antwort kommt an', await mit(async (n) => ((gefragt = n), { data: [A], error: null })), [A]);
  gleich('… mit der richtigen Funktion', gefragt, 'auftraggeber_link_pause');
  gleich('Datenbank kennt die Funktion noch nicht: kein Hinweis', await mit(async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } })), []);
  gleich('Netz weg: kein Hinweis, kein Fehler', await mit(async () => { throw new Error('Failed to fetch'); }), []);
  gleich('Fehler schon beim Aufruf: kein Hinweis', await mit(() => { throw new Error('x'); }), []);
}

console.log('[4] Die Seiten');
{
  const L = quelle('src/objektdex/pages/Links.tsx');
  const U = quelle('src/objektdex/pages/Overview.tsx');
  check('Links: fragt nur beim Inhaber, getrennt von der Liste', /role === 'owner' \? data\.linkPausen\(\) : Promise\.resolve\(\[\]\)/.test(L) && !/Promise\.all\(\[[^\]]*linkPausen/.test(L));
  check('Links: Satz zu den Mails nur, wenn es den Link aus den Mails gibt', /active\.some\(\(l\) => istMailLink\(l\)\) &&/.test(L));
  check('Links: nur Links, die in der Liste stehen (gerade widerrufene nicht)', /pausen\.filter\(\(p\) => active\.some\(\(l\) => l\.id === p\.id\)\)/.test(L));
  check('Übersicht: nur beim Inhaber, höchstens alle 5 Minuten, nicht bei jeder Aktualisierung', /if \(role !== 'owner'\) return null;/.test(U) && /PAUSE_MS = 5 \* 60_000/.test(U) && !/useLiveRefresh\(\[[^\]]*pause/.test(U));
  check('Übersicht: führt zu den Links', /linksPausierenSeit[\s\S]{0,300}\$\{base\}\/links/.test(U));
}

console.log('[5] Texte');
{
  const NEU = ['Links.pauseJetzt', 'Links.pauseBald', 'Links.pauseMails', 'Links.pausiertSeit', 'Links.pausiertAb', 'Overview.linksPausierenSeit', 'Overview.linksPausierenAb'].map((x) => 'od.pages.' + x);
  const de = quelle('src/i18n/de/od-pages.ts');
  check('deutsch alle da', NEU.every((k) => de.includes(`'${k}'`)));
  const sprachen = readdirSync(path.join(WURZEL, 'src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de').map((d) => d.name).filter((l) => { try { readFileSync(path.join(WURZEL, 'src/i18n', l, 'od-pages.json')); return true; } catch { return false; } });
  check('13 Sprachen', sprachen.length === 13, String(sprachen));
  for (const l of sprachen) {
    const t = JSON.parse(readFileSync(path.join(WURZEL, 'src/i18n', l, 'od-pages.json'), 'utf8'));
    const fehlt = NEU.filter((k) => !t[k] || (k.endsWith('Mails') ? /\{\{/.test(t[k]) : (t[k].match(/\{\{datum\}\}/g) ?? []).length !== 1 || /\{\{(?!datum)/.test(t[k])));
    check(`${l}: alle da, das Datum genau einmal`, fehlt.length === 0, fehlt.join(', '));
  }
}
ende();
