// Neu laden im Funkloch: Die gespeicherte Anmeldung gilt weiter, bis der Server sie ablehnt (src/auth/sitzungStart.ts).
// Läuft mit der ECHTEN Anmelde-Bibliothek gegen ein nachgestelltes Netz, nie gegen einen Server.
import { check, ende, lade, quelle } from './q-helfer.mjs';

const setze = (name, wert) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: wert });

// --- Uhr: Wartezeiten laufen hundertmal so schnell und stellen die Uhr dabei richtig weiter ---
const echt = { setTimeout: globalThis.setTimeout, now: Date.now };
let versatz = 0;
Date.now = () => echt.now() + versatz;
globalThis.setTimeout = (f, ms = 0, ...a) => {
  const faellig = Date.now() + ms;
  return echt.setTimeout(() => {
    versatz += Math.max(0, faellig - Date.now());
    f(...a);
  }, ms / 100);
};
const warte = (ms) => new Promise((r) => echt.setTimeout(r, ms));

// --- Browser ---
const speicher = new Map();
setze('localStorage', {
  getItem: (k) => speicher.get(k) ?? null,
  setItem: (k, v) => void speicher.set(k, String(v)),
  removeItem: (k) => void speicher.delete(k),
});
setze('location', { href: 'http://localhost/app/probe', pathname: '/app/probe', search: '', hash: '' });
setze('document', { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} });
setze('window', globalThis);
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
console.error = () => {};
console.warn = () => {};

// --- Server ---
const json = (status, o) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
let netz = 'da';
let token = 'gut'; // gut | 400 | 429 | langsam (3 Sekunden)
let daten = [];
let nr = 0;
const sitzung = (gueltigS) => ({
  access_token: `zugriff-${++nr}`,
  refresh_token: `erneuern-${nr}`,
  token_type: 'bearer',
  expires_in: gueltigS,
  expires_at: Math.floor(Date.now() / 1000) + gueltigS,
  user: { id: 'konto-1', aud: 'authenticated', email: 'probe@example.com' },
});
setze('fetch', async (input, init) => {
  const url = String(input?.url ?? input);
  if (netz === 'weg') throw new TypeError('Failed to fetch');
  if (url.includes('/health')) return json(200, {});
  if (url.includes('/token')) {
    if (token === 'langsam') await new Promise((r) => setTimeout(r, 3000));
    if (token === '400') return json(400, { code: 'refresh_token_not_found', message: 'x' });
    if (token === '429') return json(429, { code: 'over_request_rate_limit', message: 'x' });
    return json(200, sitzung(3600));
  }
  daten.push(new Headers(init?.headers).get('Authorization'));
  return json(200, [{ id: 1 }]);
});

const { getClient } = await lade('src/lib/supabaseClients.ts');
const { sitzungsSchluessel } = await lade('src/lib/anmeldeNetz.ts');
const { beobachteSitzung, gespeicherteSitzung, FRUEH_MS } = await lade('src/auth/sitzungStart.ts');

/** Seite öffnen. gueltigS = null: niemand angemeldet; negativ: Anmeldung abgelaufen */
function oeffne(gueltigS, wie = {}) {
  netz = wie.netz ?? 'da';
  token = wie.token ?? 'gut';
  daten = [];
  const appId = `probe${++nr}`;
  const key = sitzungsSchluessel(appId);
  if (wie.roh) speicher.set(key, wie.roh);
  else if (gueltigS !== null) speicher.set(key, JSON.stringify(sitzung(gueltigS)));
  speicher.set('dexware-winterdex-objekte:konto-1', 'Liste');
  speicher.set('pending:probe-1', 'Einsatz');
  const start = Date.now();
  const p = { key, gemeldet: [], gelesen: 0, client: getClient({ id: appId, supabase: { url: 'http://127.0.0.1:9', anonKey: 'oeffentlich' } }) };
  p.zu = beobachteSitzung(p.client, appId, {
    melde: (s) => void p.gemeldet.push({ wer: s?.user.id ?? null, nach: Date.now() - start }),
    adresseGelesen: () => void p.gelesen++,
    rueckkehr: wie.rueckkehr ?? false,
  });
  p.erste = async () => {
    for (let i = 0; i < 400 && !p.gemeldet.length; i++) await warte(5);
    return p.gemeldet[0];
  };
  p.letzte = () => p.gemeldet.at(-1)?.wer;
  return p;
}
const unversehrt = () => speicher.get('dexware-winterdex-objekte:konto-1') === 'Liste' && speicher.get('pending:probe-1') === 'Einsatz';

console.log('\n[1] Wie bisher');
{
  const a = oeffne(3000);
  check('gültige Anmeldung: sofort angemeldet', (await a.erste()).wer === 'konto-1' && a.gemeldet[0].nach < 500);
  const b = oeffne(null);
  check('niemand angemeldet: sofort Anmeldeseite', (await b.erste()).wer === null && b.gemeldet[0].nach < 500);
  const c = oeffne(-60);
  check('abgelaufen, mit Netz: erneuert und angemeldet', (await c.erste()).wer === 'konto-1' && JSON.parse(speicher.get(c.key)).expires_at * 1000 > Date.now());
  const d = oeffne(-60, { token: '400' });
  check('abgelaufen, der Server lehnt ab: Anmeldeseite, nichts blitzt auf', (await d.erste()).wer === null && d.gemeldet.every((x) => x.wer === null) && !speicher.has(d.key));
  check('die Adresse wird jedes Mal aufgeräumt', [a, b, c, d].every((p) => p.gelesen === 1));
  for (const p of [a, b, c, d]) p.zu();
}

console.log('\n[2] Neu laden im Funkloch, Anmeldung abgelaufen');
{
  const p = oeffne(-7200, { netz: 'weg' });
  const vorher = speicher.get(p.key);
  const erste = await p.erste();
  check('angemeldet, nach höchstens drei Sekunden', erste.wer === 'konto-1' && erste.nach <= FRUEH_MS + 500, JSON.stringify(erste));
  await warte(900); // die Bibliothek gibt nach 25 Sekunden auf und meldet „niemand“
  check('das bleibt so, auch wenn die Bibliothek aufgibt', p.gelesen === 1 && p.gemeldet.every((x) => x.wer === 'konto-1'), JSON.stringify(p.gemeldet));
  check('die gespeicherte Anmeldung ist unverändert', speicher.get(p.key) === vorher);
  const { error } = await p.client.from('property').select('*');
  check('Daten gibt es ohne gültige Anmeldung nicht', !!error && daten.length === 0);
  netz = 'da';
  const r = await p.client.from('property').select('*');
  check('Netz zurück: ohne neue Anmeldung geht es weiter', r.data?.length === 1 && daten.every((x) => x.startsWith('Bearer zugriff-')) && p.letzte() === 'konto-1');
  p.zu();
}

console.log('\n[3] Netz zurück, der Server lehnt die Anmeldung ab');
{
  const p = oeffne(-7200, { netz: 'weg' });
  await p.erste();
  await warte(900);
  netz = 'da';
  token = '400';
  const { error } = await p.client.from('property').select('*');
  check('jetzt kommt die Anmeldeseite', p.letzte() === null && !speicher.has(p.key));
  check('ohne leere Liste, Gemerktes und Wartendes ist unverändert da', !!error && daten.length === 0 && unversehrt());
  p.zu();
}

console.log('\n[4] Sonderfälle');
{
  const a = oeffne(-60, { token: 'langsam' });
  const erste = await a.erste();
  await warte(60);
  check('langsames Netz: schon vor der Antwort angemeldet, danach mit neuer Anmeldung', erste.nach <= FRUEH_MS + 500 && a.letzte() === 'konto-1' && JSON.parse(speicher.get(a.key)).expires_at * 1000 > Date.now());
  a.zu();

  const b = oeffne(-60, { netz: 'weg', rueckkehr: true });
  await warte(60);
  check('Rückkehr von einer Anmeldung: Die alte wird nicht vorher gezeigt', b.gemeldet.length === 0);
  b.zu();

  const c = oeffne(-60, { netz: 'weg' });
  c.zu();
  await warte(400);
  check('Bereich verlassen: keine Meldung mehr', c.gemeldet.length === 0);
  check('die Adresse wird trotzdem aufgeräumt', c.gelesen === 1);

  const d = oeffne(-60, { token: '429' });
  await d.erste();
  await warte(900);
  check('„zu viele Anfragen“ meldet niemanden ab', d.letzte() === 'konto-1' && speicher.has(d.key));
  d.zu();

  const e = oeffne(null, { netz: 'weg', roh: '{kaputt' });
  check('unlesbarer Speicher: Anmeldeseite, kein Absturz', (await e.erste()).wer === null);
  e.zu();
  const f = oeffne(null, { netz: 'weg', roh: JSON.stringify({ access_token: 'x' }) });
  check('unvollständige Anmeldung zählt nicht', gespeicherteSitzung(f.key.replace('dexware-dash-', '')) === null && (await f.erste()).wer === null);
  f.zu();

  // Nur „nicht erreichbar“ hält die alte Anmeldung, kein anderer Fehler
  const andere = [];
  speicher.set(sitzungsSchluessel('anders'), JSON.stringify(sitzung(-60)));
  const halt = beobachteSitzung(
    { auth: { getSession: async () => ({ data: { session: null }, error: { name: 'AuthApiError', status: 400 } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } },
    'anders',
    { melde: (s) => void andere.push(s), adresseGelesen() {}, rueckkehr: false },
  );
  await warte(60);
  halt();
  check('ein anderer Fehler: Anmeldeseite', andere.length === 1 && andere[0] === null);

  const g = oeffne(-7200, { netz: 'weg' });
  await g.erste();
  const { nurHierAbmelden } = await lade('src/auth/abmelden.ts');
  await nurHierAbmelden(g.client, g.key.replace('dexware-dash-', ''));
  await warte(900);
  check('im Funkloch „Trotzdem abmelden“: Anmeldeseite, und sie bleibt', g.letzte() === null && !speicher.has(g.key));
  g.zu();
}

console.log('\n[5] Einbau');
{
  const ctx = quelle('src/auth/AppAuthContext.tsx');
  check('der App-Bereich nimmt genau diesen Weg', ctx.includes('beobachteSitzung(client, app.id, {') && !/client\.auth\.(getSession|onAuthStateChange)/.test(ctx));
}

ende();
process.exit(process.exitCode ?? 0);
