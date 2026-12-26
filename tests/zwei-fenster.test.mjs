// Zwei oder drei Fenster offen, die Anmeldung läuft in allen zugleich ab: Jedes bleibt angemeldet (src/lib/anmeldeNetz.ts).
// Läuft mit der ECHTEN Anmelde-Bibliothek: je Fenster eine eigene, dazu ein gemeinsamer Browser-Speicher und die Nachrichten
// zwischen den Fenstern (BroadcastChannel). Nie gegen einen Server.
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { check, ende, WURZEL } from './q-helfer.mjs';

// Je Fenster eigene Module: „?fenster=2“ geht auf alles über, was aus src/ geladen wird.
registerHooks({
  resolve(spec, ctx, next) {
    const r = next(spec, ctx);
    const f = /\?fenster=\d+/.exec(ctx.parentURL ?? '')?.[0];
    return f && r.url.includes('/src/') && !r.url.includes('?') ? { ...r, url: r.url + f } : r;
  },
});

const setze = (name, wert) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: wert });
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Browser ---
const speicher = new Map();
setze('localStorage', {
  getItem: (k) => speicher.get(k) ?? null,
  setItem: (k, v) => void speicher.set(k, String(v)),
  removeItem: (k) => void speicher.delete(k),
});
let laedt = 0; // welches Fenster gerade geladen wird
const hoerer = [];
const hoert = (n, f) => void hoerer.push([laedt, n, f]);
setze('location', { href: 'http://localhost/app/probe', pathname: '/app/probe', search: '', hash: '' });
setze('document', { visibilityState: 'visible', addEventListener: hoert, removeEventListener() {} });
setze('window', globalThis);
globalThis.addEventListener = hoert;
globalThis.removeEventListener = () => {};
console.error = () => {};
console.warn = () => {};

// --- Server ---
const OFFEN = 'oeffentlich';
const json = (status, o) => new Response(o === undefined ? null : JSON.stringify(o), { status, headers: { 'content-type': 'application/json' } });
let nr = 0;
let zweiter = 'gut'; // gut | 400: Der Server lehnt ein schon benutztes Zeichen ab
let benutzt = new Set();
let anfragen = [];
const sitzung = (konto, gueltigS = 3600) => ({
  access_token: `zugriff-${konto}-${++nr}`,
  refresh_token: `erneuern-${konto}-${nr}`,
  token_type: 'bearer',
  expires_in: gueltigS,
  expires_at: Math.floor(Date.now() / 1000) + gueltigS,
  user: { id: `konto-${konto}`, aud: 'authenticated', email: `${konto}@example.com` },
});
setze('fetch', async (input, init) => {
  const url = String(input?.url ?? input);
  const wer = new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? '';
  const teil = /\/v1\/([a-z_]+)/.exec(url)?.[1];
  anfragen.push({ teil, wer, art: init?.method ?? 'GET' });
  if (teil === 'health') return json(200, {});
  if (teil === 'user') return json(200, { id: `konto-${wer.split('-')[1]}`, aud: 'authenticated', email: 'x@example.com' });
  if (teil === 'token') {
    const { refresh_token: alt } = JSON.parse(init.body);
    const schon = benutzt.has(alt);
    benutzt.add(alt);
    await warte(schon ? 90 : 30); // das zweite Fenster bekommt seine Antwort später
    return schon && zweiter === '400' ? json(400, { code: 'refresh_token_already_used', message: 'x' }) : json(200, sitzung(alt.split('-')[1]));
  }
  if (url.includes('/membership')) return json(200, wer === OFFEN ? [] : [{ org_id: 'b', role: 'owner' }]);
  if (url.includes('/org')) return wer === OFFEN ? json(406, { code: 'PGRST116', message: 'x' }) : json(200, { id: 'b', name: 'Beispielbetrieb' });
  if (init?.method === 'POST') return json(201);
  return json(200, wer === OFFEN ? [] : [{ id: 1 }, { id: 2 }]);
});
const erneuert = () => anfragen.filter((a) => a.teil === 'token').length;
const ohneAnmeldung = () => anfragen.filter((a) => a.teil === 'rest' && a.wer === OFFEN).length;

const appId = 'probe';
const KEY = `dexware-dash-${appId}`;
let fensterNr = 0;
/** Ein neues Fenster öffnen. Es meldet, was der App-Bereich zeigt: das Konto oder null (Anmeldeseite). */
async function fenster() {
  laedt = ++fensterNr;
  const hole = (rel) => import(`${pathToFileURL(path.join(WURZEL, rel)).href}?fenster=${laedt}`);
  const ich = laedt;
  const { getClient } = await hole('src/lib/supabaseClients.ts');
  const { beobachteSitzung } = await hole('src/auth/sitzungStart.ts');
  const { fetchOrgContext } = await hole('src/lib/orgApi.ts');
  const { pruefeApp } = await hole('src/duechecks/stand.ts');
  const f = { nr: ich, zeigt: [], client: null, org: null, frist: null, liste: null };
  f.auf = () => {
    laedt = ich;
    f.client = getClient({ id: appId, supabase: { url: 'http://127.0.0.1:9', anonKey: OFFEN } });
    return new Promise((fertig) => {
      beobachteSitzung(f.client, appId, { melde: (s) => fertig(f.zeigt.push(s?.user.id ?? null)), adresseGelesen() {}, rueckkehr: false });
    });
  };
  f.betrieb = () => fetchOrgContext(f.client).then((o) => o?.org.name ?? 'kein Betrieb', (e) => e.message);
  // Alles auf einmal, damit jede Art von Frage in den Augenblick fällt, in dem beide Fenster erneuern
  f.lade = async () => {
    await Promise.all([
      f.client.from('property').select('*').then((r) => void (f.liste = r.data?.length ?? r.error.message)),
      f.betrieb().then((org) => void (f.org = org)),
      pruefeApp(f.client, async () => ({ count: 0, items: [] }), () => {}).then((r) => void (f.frist = r.stand)),
    ]);
  };
  f.gut = () => f.zeigt.length > 0 && f.zeigt.every((x) => x === 'konto-a') && f.liste === 2 && f.org === 'Beispielbetrieb' && f.frist === 'geprueft';
  f.stand = () => JSON.stringify([f.zeigt, f.liste, f.org, f.frist]);
  f.weck = (was, sicht) => {
    document.visibilityState = sicht;
    for (const [n, name, tu] of hoerer) if (n === ich && name === was) tu({});
    document.visibilityState = 'visible';
  };
  return f;
}
const ablaufen = (konto = 'a') => speicher.set(KEY, JSON.stringify(sitzung(konto, -60)));
const gespeichert = () => JSON.parse(speicher.get(KEY) ?? 'null');

for (const wie of ['gut', '400']) {
  zweiter = wie;
  const satz = wie === 'gut' ? 'der Server nimmt beide an' : 'der Server lehnt das zweite ab';
  for (const zahl of [2, 3]) {
    console.log(`\n${zahl} Fenster, ${satz}`);
    benutzt = new Set();
    ablaufen();
    const alle = [];
    for (let i = 0; i < zahl; i++) alle.push(await fenster());

    anfragen = [];
    await Promise.all(alle.map((f) => Promise.all([f.auf(), f.lade()])));
    await warte(120);
    check('beim Laden der Seite: jedes angemeldet, Betrieb, Liste und Fristen da', alle.every((f) => f.gut()), alle.map((f) => f.stand()).join(' | '));
    check('die Fenster erneuerten wirklich zugleich', erneuert() === zahl, erneuert());
    check('keine Datenanfrage ohne Anmeldung', ohneAnmeldung() === 0);

    for (const f of alle) f.zeigt = ['konto-a'];
    ablaufen();
    anfragen = [];
    await Promise.all(alle.map((f) => f.lade()));
    await warte(120);
    check('mitten in der Arbeit abgelaufen: dasselbe', alle.every((f) => f.gut()) && erneuert() === zahl && ohneAnmeldung() === 0, alle.map((f) => f.stand()).join(' | '));

    // Im selben Augenblick in beiden Fenstern einen anderen Bereich öffnen
    for (const f of alle) f.zeigt = [];
    ablaufen();
    await Promise.all(alle.map((f) => f.auf()));
    await warte(120);
    check('Bereich zugleich geöffnet: nirgends die Anmeldeseite', alle.every((f) => f.zeigt.length > 0 && f.zeigt.every((x) => x === 'konto-a')), alle.map((f) => f.stand()).join(' | '));

    // Nach einem Funkloch meldet der Browser allen Fenstern zugleich „wieder online“. Eines liegt im Hintergrund.
    for (const f of alle) {
      f.zeigt = ['konto-a'];
      f.client.auth.lastRefreshFailure = { refreshToken: 'x', result: { data: null, error: new Error('weg') }, expiresAt: Date.now() + 60_000 };
    }
    ablaufen();
    anfragen = [];
    alle.forEach((f, i) => f.weck('online', i === zahl - 1 ? 'hidden' : 'visible'));
    await warte(150);
    check('Netz zurück: das Fenster im Hintergrund erneuert nicht mit', erneuert() === zahl - 1, erneuert());
    alle.at(-1).weck('visibilitychange', 'visible');
    await Promise.all(alle.map((f) => f.lade()));
    await warte(50);
    check('danach alle in Ordnung, auch das aus dem Hintergrund', alle.every((f) => f.gut()) && ohneAnmeldung() === 0, alle.map((f) => f.stand()).join(' | '));
    for (const f of alle) await f.client.auth.dispose?.();
  }
}

console.log('\nWirklich abgemeldet, während das andere Fenster erneuert');
{
  zweiter = 'gut';
  benutzt = new Set();
  ablaufen();
  const [a, b] = [await fenster(), await fenster()];
  await Promise.all([a.auf(), b.auf()]);
  ablaufen();
  b.zeigt = [];
  anfragen = [];
  const laden = b.lade();
  await warte(10);
  speicher.delete(KEY); // „Trotzdem abmelden“ (src/auth/abmelden.ts)
  await a.client.auth.signOut({ scope: 'local' });
  await laden;
  await warte(100);
  check('beide zeigen die Anmeldeseite', a.zeigt.at(-1) === null && b.zeigt.at(-1) === null && gespeichert() === null, `${a.stand()} ${b.stand()}`);
  check('keine Datenanfrage ohne Anmeldung', ohneAnmeldung() === 0);
  for (const f of [a, b]) await f.client.auth.dispose?.();
}

console.log('\nInzwischen ein anderes Konto');
{
  benutzt = new Set();
  ablaufen();
  const f = await fenster();
  await f.auf();
  ablaufen();
  anfragen = [];
  const senden = f.client.from('operation').insert({ id: 'von-a' }).then((r) => r);
  const wer = f.client.auth.getUser();
  const betrieb = f.betrieb();
  await warte(10);
  speicher.set(KEY, JSON.stringify(sitzung('b'))); // ein anderes Fenster hat sich mit Konto b angemeldet
  const { error } = await senden;
  check('die alte Anfrage geht nicht unter dem neuen Namen hinaus', /network request failed/i.test(error?.message) && !anfragen.some((x) => x.art === 'POST' && x.teil === 'rest'), error?.message);
  check('auch „Welches Konto?“ antwortet nicht mit dem neuen', (await wer).data.user === null);
  check('und statt „kein Betrieb“ steht dort ein Ladefehler', /Verbindung/.test(await betrieb), await betrieb);
  await f.lade();
  check('danach lädt das Fenster ganz normal für das neue Konto', f.liste === 2 && anfragen.at(-1).wer.startsWith('zugriff-b-'), f.stand());
  await f.client.auth.dispose?.();
}

ende();
