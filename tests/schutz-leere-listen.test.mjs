// Nach einem langen Funkloch nie leere Listen (src/lib/anmeldeNetz.ts): Datenanfragen gehen nur mit Anmeldung hinaus.
// Läuft mit der ECHTEN Anmelde-Bibliothek gegen ein nachgestelltes Netz, nie gegen einen Server.
// `--alt` prüft dasselbe ohne den Schutz: Dann müssen die Abschnitte 2, 3 und 5 rot sein.
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { readdirSync } from 'node:fs';
import path from 'node:path';

const ALT = process.argv.includes('--alt');
const setze = (name, wert) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: wert });

// --- Uhr: Wartezeiten laufen hundertmal so schnell und stellen die Uhr dabei richtig weiter, `vor(ms)` stellt sie von Hand ---
const echt = { setTimeout: globalThis.setTimeout, now: Date.now };
let versatz = 0;
Date.now = () => echt.now() + versatz;
const vor = (ms) => void (versatz += ms);
globalThis.setTimeout = (f, ms = 0, ...a) => {
  const faellig = Date.now() + ms;
  return echt.setTimeout(() => {
    versatz += Math.max(0, faellig - Date.now());
    f(...a);
  }, ms / 100);
};
const warte = (ms) => new Promise((r) => echt.setTimeout(r, ms));
const STUNDE = 3_600_000;

// --- Browser ---
const speicher = new Map();
setze('localStorage', {
  getItem: (k) => speicher.get(k) ?? null,
  setItem: (k, v) => void speicher.set(k, String(v)),
  removeItem: (k) => void speicher.delete(k),
});
const hoerer = [];
setze('location', { href: 'http://localhost/app/probe', pathname: '/app/probe', search: '', hash: '' });
setze('document', { visibilityState: 'visible', addEventListener: (n, f) => void hoerer.push([n, f]), removeEventListener() {} });
setze('window', globalThis);
globalThis.addEventListener = (n, f) => void hoerer.push([n, f]);
globalThis.removeEventListener = () => {};
console.error = () => {};
console.warn = () => {};

// --- Server ---
const URL_ = 'http://127.0.0.1:9';
const OFFEN = 'oeffentlicher-schluessel';
const json = (status, o) => new Response(o === undefined ? null : JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
let netz = 'da'; // da | weg | haengt
let token = 'gut'; // gut | 400 | 500 | haengt | traege (nach 30 Sekunden) | reisst (Netz weg, nur dort) | spaet (antwortet erst mit `spaeteAntwort()`)
let spaeteAntwort = null;
let nachfrage = 'gut'; // gut | spaet
let zaehler = 0;
let anfragen = [];
const sitzung = (konto) => ({
  access_token: `zugriff-${konto}-${++zaehler}`,
  refresh_token: `erneuern-${konto}-${zaehler}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: `konto-${konto}`, aud: 'authenticated', email: `${konto}@example.com` },
});
const haengen = (init) => new Promise((_, nein) => init?.signal?.addEventListener('abort', () => nein(new DOMException('Aborted', 'AbortError'))));
const LISTE = [{ id: 1 }, { id: 2 }, { id: 3 }];
setze('fetch', async (input, init) => {
  const url = String(input?.url ?? input);
  const wer = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
  const teil = /\/v1\/([a-z_/]+)/.exec(url)?.[1] ?? '';
  const art = url.includes('/auth/v1/') ? 'anmeldung' : 'daten';
  anfragen.push({ url, app: /9\/(\w+)\//.exec(url)?.[1], art, teil, wer, init, rumpf: init?.body });
  if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  if (netz === 'weg') throw new TypeError('Failed to fetch');
  if (netz === 'haengt') return haengen(init);
  if (art === 'anmeldung') {
    if (teil === 'health' && nachfrage === 'spaet') return new Promise((r) => (spaeteAntwort = () => r(json(200, {}))));
    if (teil === 'health') return json(200, { name: 'GoTrue' });
    if (teil === 'logout') return json(204);
    if (teil === 'user') return json(200, sitzung('a').user);
    if (teil !== 'token') return json(200, {});
    if (url.includes('password')) return json(200, sitzung(JSON.parse(init.body).email.split('@')[0]));
    if (token === 'haengt') return haengen(init);
    if (token === 'traege') return Promise.race([haengen(init), new Promise((r) => setTimeout(() => r(json(200, sitzung('a'))), 30_000))]);
    if (token === 'reisst') throw new TypeError('Failed to fetch');
    if (token === 'spaet') return new Promise((r) => (spaeteAntwort = () => r(json(200, sitzung('a')))));
    if (token === '400') return json(400, { code: 'refresh_token_not_found', message: 'x' });
    if (token === '500') return json(500, { message: 'x' });
    return json(200, sitzung(JSON.parse(init.body).refresh_token.split('-')[1]));
  }
  // Wie der echte Server: ohne Anmeldung eine leere Liste, kein Fehler
  if (init?.method === 'POST') return wer === OFFEN ? json(401, { code: '42501', message: 'new row violates row-level security policy' }) : json(201);
  return json(200, wer === OFFEN ? [] : LISTE);
});
const daten = () => anfragen.filter((a) => a.art === 'daten');
const erneuert = () => anfragen.filter((a) => a.teil === 'token' && a.url.includes('refresh_token'));

const { getClient } = await lade('src/lib/supabaseClients.ts');
const { sitzungsSchluessel, PAUSE_MS, KURZE_PAUSE_MS } = await lade('src/lib/anmeldeNetz.ts');
const { isNetworkError } = await lade('src/winterdex/einsatz/backend.ts');
const { dbFehlerArt, kontoId } = await lade('src/lib/orgApi.ts');
const { createClient } = await import('@supabase/supabase-js');

let nr = 0;
async function neu(konto = 'a') {
  const appId = `probe${++nr}`;
  const key = sitzungsSchluessel(appId);
  netz = 'da';
  token = 'gut';
  if (konto) speicher.set(key, JSON.stringify(sitzung(konto)));
  const client = ALT
    ? createClient(`${URL_}/${appId}`, OFFEN, { auth: { storageKey: key, autoRefreshToken: false } })
    : getClient({ id: appId, supabase: { url: `${URL_}/${appId}`, anonKey: OFFEN } });
  await client.auth.stopAutoRefresh();
  const ereignisse = [];
  client.auth.onAuthStateChange((e) => void ereignisse.push(e));
  await client.auth.getSession();
  await warte(10);
  anfragen = [];
  // So laden die Bereiche: Bei einem Fehler bleibt die gemerkte Liste, sonst wird sie ersetzt.
  const merk = `liste-${appId}`;
  const lade = async () => {
    const { data, error } = await client.from('property').select('*');
    if (!error) speicher.set(merk, JSON.stringify(data));
    return { data, error };
  };
  await lade();
  anfragen = [];
  return { appId, key, client, ereignisse, lade, gemerkt: () => JSON.parse(speicher.get(merk) ?? 'null')?.length ?? 0 };
}
const schnell = async (f) => {
  const t = echt.now();
  const r = await Promise.race([f(), warte(4000).then(() => 'HAENGT')]);
  return { r, ms: echt.now() - t };
};

console.log('\n[1] Mit Netz und Anmeldung: nichts ändert sich');
{
  const p = await neu();
  const { data } = await p.lade();
  check('die Liste kommt, mit Anmeldung', data.length === 3 && daten().every((a) => a.wer.startsWith('zugriff-a-')));
  check('genau eine Anfrage, keine Nachfrage beim Anmelde-Server', anfragen.length === 1);
}

console.log('\n[2] Über eine Stunde kein Netz, dann kommt es zurück');
{
  const p = await neu();
  vor(2 * STUNDE);
  netz = 'weg';
  const erste = await p.lade();
  check('im Funkloch: Netzfehler, keine leere Liste', erste.error && dbFehlerArt(erste.error) === 'netz' && isNetworkError(erste.error), JSON.stringify(erste.error));
  check('die gemerkte Liste bleibt', p.gemerkt() === 3);
  const zweite = await schnell(p.lade);
  check('die nächste Anfrage im Funkloch sagt es sofort', zweite.r.error && zweite.ms < 300, `${zweite.ms} ms`);
  netz = 'da';
  anfragen = [];
  const drei = await p.lade();
  check('Netz zurück: sofort die ganze Liste, kein „kein Netz“ und nichts Leeres', !drei.error && drei.data.length === 3, JSON.stringify(drei));
  check('nie eine Datenanfrage ohne Anmeldung', daten().length === 1 && daten().every((a) => a.wer.startsWith('zugriff-a-')));
  check('die gemerkte Liste ist weiter voll', p.gemerkt() === 3);
  check('niemand wurde abgemeldet', !p.ereignisse.includes('SIGNED_OUT') && speicher.has(p.key));
}

console.log('\n[3] Zehn Anfragen gleichzeitig und wartende Einsätze');
{
  const p = await neu();
  vor(2 * STUNDE);
  netz = 'weg';
  const wartend = ['e1', 'e2', 'e3'];
  const senden = async () => {
    for (const id of [...wartend]) {
      const { error } = await p.client.from('operation').insert({ id });
      if (!error) wartend.splice(wartend.indexOf(id), 1);
      else if (isNetworkError(error)) return;
      else throw new Error(`abgelehnt: ${error.message}`);
    }
  };
  await senden();
  check('im Funkloch bleiben alle drei liegen', wartend.length === 3);
  netz = 'da';
  anfragen = [];
  const alle = await Promise.all(Array.from({ length: 10 }, p.lade));
  check('zehn gleichzeitig: alle voll', alle.every((x) => x.data?.length === 3), alle.map((x) => x.data?.length ?? x.error?.message).join());
  const nachfragen = anfragen.filter((a) => a.teil === 'health').length;
  check('dafür nur einmal nachgefragt und einmal erneuert', erneuert().length === 1 && nachfragen === 1, `${nachfragen}, ${erneuert().length}`);
  let fehler = '';
  await senden().catch((e) => (fehler = e.message));
  const gesendet = daten().filter((a) => a.init.method === 'POST').map((a) => JSON.parse(a.rumpf).id);
  check('danach gehen alle drei hinaus, jeder genau einmal', wartend.length === 0 && gesendet.join() === 'e1,e2,e3', `${fehler} ${gesendet.join()}`);
}

console.log('\n[4] Das Netz ist da, aber der Anmelde-Server kann nicht erneuern');
{
  const p = await neu();
  vor(2 * STUNDE);
  token = '500';
  await p.lade();
  const nach = erneuert().length;
  const seit = Date.now();
  for (let i = 0; i < 40; i++) await p.lade();
  const jeMinute = (erneuert().length - nach) / ((Date.now() - seit) / 60_000);
  check('vierzig weitere Anfragen lösen keinen Ansturm aus', jeMinute < 12, `${jeMinute.toFixed(1)} Versuche je Minute`);
  check('keine Datenanfrage ohne Anmeldung, Liste bleibt voll', daten().length === 0 && p.gemerkt() === 3);
  token = 'gut';
  vor(PAUSE_MS + 1);
  check('nach der Pause geht es wieder', (await p.lade()).data?.length === 3);
  const q = await neu();
  vor(2 * STUNDE);
  token = 'haengt';
  const h = await schnell(q.lade);
  check('antwortet er nie, hängt die Anfrage nicht für immer', h.r !== 'HAENGT' && !!h.r.error, h.ms);
  netz = 'haengt';
  const i = await schnell(q.lade);
  check('auch nicht, wenn gar nichts mehr antwortet', i.r !== 'HAENGT' && !!i.r.error, i.ms);
  check('Liste bleibt voll', q.gemerkt() === 3);

  // Wackeliges Netz: Die Nachfrage kommt durch, das Erneuern nicht. Danach ist das Netz ganz da.
  const w = await neu();
  vor(2 * STUNDE);
  token = 'reisst';
  await w.lade();
  token = 'gut';
  const t = Date.now();
  check('wackeliges Netz: danach geht es ohne Pause weiter', (await w.lade()).data?.length === 3 && Date.now() - t < 5000, Date.now() - t);
}

console.log('\n[4b] Der Anmelde-Server ist da, antwortet beim Erneuern aber nicht oder viel zu spät');
{
  const melde = async (name) => {
    for (const [n, f] of hoerer) if (n === name) f();
    await warte(60);
  };
  const gut = (p) => !p.ereignisse.includes('SIGNED_OUT') && speicher.has(p.key) && p.gemerkt() === 3;
  const alt = async (t) => {
    const p = await neu();
    vor(2 * STUNDE);
    token = t;
    return p;
  };
  for (const [t, was] of [['haengt', 'nie'], ['traege', 'erst nach 30 Sekunden']]) {
    const p = await alt(t);
    const seit = Date.now();
    const { r } = await schnell(p.lade);
    const s = Math.round((Date.now() - seit) / 1000);
    check(`antwortet ${was}: Meldung nach höchstens 100 Sekunden, nicht nach vier Minuten`, r.error && isNetworkError(r.error) && s <= 100, `${s} s`);
    check(`antwortet ${was}: niemand abgemeldet, die Liste bleibt voll, nichts ohne Anmeldung`, gut(p) && daten().length === 0, p.ereignisse.join());
    token = 'gut';
    check('gleich danach noch einmal versucht: sofort eine Antwort, kein neues Warten', (await schnell(p.lade)).ms < 300);
    vor(KURZE_PAUSE_MS);
    check('zehn Sekunden später ist die ganze Liste da', (await p.lade()).data?.length === 3 && gut(p));
  }

  for (const name of ['online', 'visibilitychange']) {
    const p = await alt('haengt');
    await p.lade();
    token = 'gut';
    anfragen = [];
    await melde(name);
    check(`„${name}“ während der kurzen Pause: gleich wieder angemeldet`, erneuert().filter((a) => a.app === p.appId).length === 1 && JSON.parse(speicher.get(p.key)).expires_at * 1000 > Date.now());
    check('und die Liste kommt ohne Warten', (await p.lade()).data?.length === 3);
  }

  const q = await alt('500');
  await q.lade();
  token = 'gut';
  anfragen = [];
  await melde('online');
  await melde('visibilitychange');
  check('nach einem Fehler vom Server gilt die ganze Minute, auch bei „online“', erneuert().filter((a) => a.app === q.appId).length === 0 && gut(q));
  vor(PAUSE_MS + 1);
  check('danach geht es weiter', (await q.lade()).data?.length === 3);
}

console.log('\n[5] Der Server lehnt die Anmeldung ab');
{
  const p = await neu();
  vor(2 * STUNDE);
  token = '400';
  const r = await p.lade();
  check('abgemeldet, ohne Datenanfrage und ohne leere Liste', p.ereignisse.includes('SIGNED_OUT') && !!r.error && daten().length === 0);
  check('die gemerkte Liste bleibt voll', p.gemerkt() === 3);
}

console.log('\n[6] Ohne Anmeldung: Anmelden, Registrieren, Passwort vergessen');
{
  const p = await neu(null);
  const { error } = await p.client.auth.signInWithPassword({ email: 'b@example.com', password: 'x' });
  check('Anmelden geht hinaus, mit dem öffentlichen Schlüssel', !error && anfragen.length === 1 && anfragen[0].wer === OFFEN);
  check('frisch angemeldet: die erste Anfrage ist gleich voll', (await p.lade()).data?.length === 3 && daten().at(-1).wer.startsWith('zugriff-b-'));
  anfragen = [];
  await p.client.auth.signUp({ email: 'c@example.com', password: 'xxxxxx' });
  await p.client.auth.resetPasswordForEmail('b@example.com');
  await p.client.auth.resend({ type: 'signup', email: 'c@example.com' });
  check('Registrieren, Passwort vergessen und Bestätigung gehen hinaus', anfragen.map((a) => a.teil).join() === 'signup,recover,resend', anfragen.map((a) => a.teil).join());
}

console.log('\n[7] Abmelden, Kontowechsel, zwei Reiter');
{
  const p = await neu();
  await p.client.auth.signOut({ scope: 'local' });
  anfragen = [];
  const r = await schnell(p.lade);
  check('nach dem Abmelden: gar keine Anfrage, nichts hängt, die gemerkte Liste bleibt', r.r !== 'HAENGT' && anfragen.length === 0 && p.gemerkt() === 3);
  await p.client.auth.signInWithPassword({ email: 'b@example.com', password: 'x' });
  check('anderes Konto: sofort mit dessen Anmeldung', (await p.lade()).data?.length === 3 && daten().at(-1).wer.startsWith('zugriff-b-'));

  // Jemand anderes meldet sich an, während eine Anfrage des ersten Kontos noch auf ihre Anmeldung wartet
  const w = await neu();
  vor(2 * STUNDE);
  netz = 'weg';
  await w.lade();
  netz = 'da';
  nachfrage = 'spaet';
  spaeteAntwort = null;
  anfragen = [];
  const alteAnfrage = w.client.from('operation').insert({ id: 'von-a' });
  const gesendet = alteAnfrage.then((x) => x);
  while (!spaeteAntwort) await warte(2);
  await w.client.auth.signOut({ scope: 'local' });
  await w.client.auth.signInWithPassword({ email: 'b@example.com', password: 'x' });
  nachfrage = 'gut';
  spaeteAntwort();
  check('Kontowechsel währenddessen: Die alte Anfrage geht nicht unter dem neuen Namen hinaus', isNetworkError((await gesendet).error) && daten().length === 0, JSON.stringify(daten().map((a) => a.wer)));
  check('das neue Konto lädt ganz normal', (await w.lade()).data?.length === 3 && daten().at(-1).wer.startsWith('zugriff-b-'));

  const q = await neu();
  const reiter = createClient(`${URL_}/${q.appId}`, OFFEN, { auth: { storageKey: q.key, autoRefreshToken: false } });
  await reiter.auth.getSession();
  vor(2 * STUNDE);
  netz = 'weg';
  await q.lade();
  netz = 'da';
  await reiter.auth.getSession(); // der andere Reiter erneuert zuerst
  anfragen = [];
  const da = await q.lade();
  check('zweiter Reiter hat schon erneuert: dieser nimmt dessen Anmeldung', da.data?.length === 3 && erneuert().length === 0 && speicher.get(q.key).includes(daten()[0].wer));
}

console.log('\n[7b] „Trotzdem abmelden“, während der Server beim Erneuern noch nicht geantwortet hat');
{
  const { nurHierAbmelden } = await lade('src/auth/abmelden.ts');
  const p = await neu();
  vor(2 * STUNDE);
  token = 'spaet';
  spaeteAntwort = null;
  const offen = p.lade();
  while (!spaeteAntwort) await warte(2);
  check('das Entfernen wartet nicht auf den Server', (await schnell(() => nurHierAbmelden(p.client, p.appId))).r !== 'HAENGT' && !speicher.has(p.key) && p.ereignisse.at(-1) === 'SIGNED_OUT');
  spaeteAntwort();
  const r = await offen;
  await warte(50);
  check('kommt danach doch noch eine neue Anmeldung, wird sie verworfen', !speicher.has(p.key) && p.ereignisse.filter((e) => e === 'SIGNED_OUT').length === 1 && p.ereignisse.at(-1) === 'SIGNED_OUT', p.ereignisse.join());
  check('auch im Speicher der Seite ist niemand angemeldet', (await p.client.auth.getSession()).data.session === null);
  check('die wartende Anfrage geht nicht mehr hinaus, die Liste bleibt voll', !!r.error && daten().length === 0 && p.gemerkt() === 3);
}

console.log('\n[8] Das Netz meldet sich zurück');
{
  const p = await neu();
  const melde = async (name) => {
    for (const [n, f] of hoerer) if (n === name) f();
    await warte(60);
  };
  await melde('online');
  await melde('visibilitychange');
  const eigene = () => anfragen.filter((a) => a.app === p.appId); // andere Probe-Konten von oben sind noch gestört
  check('ohne Störung löst das keine Anfrage aus', eigene().length === 0, eigene().length);
  vor(2 * STUNDE);
  netz = 'weg';
  await p.lade();
  netz = 'da';
  anfragen = [];
  await melde('online');
  check('nach einer Störung wird die Anmeldung gleich erneuert', eigene().filter((a) => a.teil === 'token').length === 1 && JSON.parse(speicher.get(p.key)).expires_at * 1000 > Date.now());
}

console.log('\n[8b] Welches Konto? (damit beginnt fast jede Seite)');
{
  const p = await neu();
  vor(2 * STUNDE);
  netz = 'weg';
  const art = await kontoId(p.client).then(String, (e) => e.art);
  check('im Funkloch: „keine Verbindung“, nicht „kein Betrieb“', art === 'netz', art);
  netz = 'da';
  const id = await kontoId(p.client).catch((e) => e.message);
  check('Netz zurück, der Browser hat es nicht gemeldet: sofort wieder da', id === 'konto-a', id);
  const q = await neu();
  vor(2 * STUNDE);
  token = '400';
  check('vom Server abgelehnt: niemand angemeldet', (await kontoId(q.client)) === null);
}

console.log('\n[9] Einbau');
{
  const alle = readdirSync(path.join(WURZEL, 'src'), { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f) && !f.startsWith('dev/'));
  const nutzt = (re) => alle.filter((f) => re.test(quelle(`src/${f}`))).sort().join();
  check('es gibt nur eine Stelle, die Verbindungen anlegt', nutzt(/\bcreateClient\(/) === 'lib/supabaseClients.ts', nutzt(/\bcreateClient\(/));
  check('nur Bereiche mit Anmeldung nutzen sie (Seiten für Kunden fragen selbst an)', nutzt(/\bgetClient\(/) === 'auth/AppAuthContext.tsx,duechecks/useDueChecks.ts,lib/supabaseClients.ts', nutzt(/\bgetClient\(/));
  check('die Anmeldeseite stellt keine Datenanfragen', !/client\s*\.(from|rpc|storage|functions)\b/.test(quelle('src/auth/LoginScreen.tsx')));
}

ende();
