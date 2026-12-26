// Abmelden, wenn der Server nicht erreichbar ist (src/auth/abmelden.ts, src/lib/anmeldeNetz.ts).
// Läuft mit der ECHTEN Anmelde-Bibliothek gegen ein nachgestelltes Netz, nie gegen einen Server.
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { readdirSync } from 'node:fs';
import path from 'node:path';

// --- Browser nachstellen: Die Bibliothek nimmt localStorage nur, wenn es window und document gibt ---
const speicher = new Map();
const setze = (name, wert) => Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: wert });
setze('localStorage', {
  getItem: (k) => speicher.get(k) ?? null,
  setItem: (k, v) => void speicher.set(k, String(v)),
  removeItem: (k) => void speicher.delete(k),
});
setze('location', { href: 'http://localhost/app/probe', pathname: '/app/probe', search: '', hash: '' });
setze('document', { visibilityState: 'visible', addEventListener() {} });
setze('window', globalThis);
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
console.error = () => {}; // die Bibliothek schreibt jeden Netzfehler hin

// --- Netz nachstellen ---
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const antwort = (status, koerper) =>
  new Response(koerper === undefined ? null : JSON.stringify(koerper), { status, headers: { 'content-type': 'application/json' } });
let netz = async () => antwort(204);
let anfragen = [];
setze('fetch', async (input, init) => {
  const url = String(input?.url ?? input);
  anfragen.push(url);
  if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  return netz(url, init);
});
const abmeldungen = () => anfragen.filter((u) => u.includes('/logout')).length;
const weg = async () => {
  throw new TypeError('Failed to fetch');
};
const nie = (_url, init) =>
  new Promise((_, nein) => init?.signal?.addEventListener('abort', () => nein(new DOMException('Aborted', 'AbortError'))));

const { getClient } = await lade('src/lib/supabaseClients.ts');
const { abmelden, amServerAbmelden, nurHierAbmelden, ABMELDE_FRIST_MS } = await lade('src/auth/abmelden.ts');
const { sitzungsSchluessel } = await lade('src/lib/anmeldeNetz.ts');
const { createClient } = await import('@supabase/supabase-js');

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const sitzung = (gueltigS, name = 'r1') => {
  const jetzt = Math.floor(Date.now() / 1000);
  return {
    access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'konto-1', exp: jetzt + gueltigS })}.x`,
    refresh_token: name,
    token_type: 'bearer',
    expires_in: gueltigS,
    expires_at: jetzt + gueltigS,
    user: { id: 'konto-1', aud: 'authenticated', email: 'probe@example.com' },
  };
};

let nr = 0;
/** Frische App mit eigener Anmeldung. gueltigS < 0 = abgelaufen */
async function neu(gueltigS = 3000) {
  const appId = `probe${++nr}`;
  const key = sitzungsSchluessel(appId);
  speicher.set(key, JSON.stringify(sitzung(3000)));
  netz = async () => antwort(204);
  const client = getClient({ id: appId, supabase: { url: 'http://127.0.0.1:9', anonKey: 'oeffentlich' } });
  await client.auth.stopAutoRefresh();
  const ereignisse = [];
  let da = null;
  client.auth.onAuthStateChange((e, s) => {
    ereignisse.push(e);
    da = s;
  });
  await client.auth.getSession();
  await warte(20);
  if (gueltigS !== 3000) speicher.set(key, JSON.stringify(sitzung(gueltigS)));
  anfragen = [];
  const a = { fragen: 0, stand: [], neuGeladen: 0 };
  const ablauf = (sagt, mehr = {}) => ({
    client,
    appId,
    angemeldet: () => da !== null,
    nochDa: () => true,
    wartendesOk: async () => true,
    zeigen: (s) => void a.stand.push(s),
    frage: async () => {
      a.fragen++;
      return typeof sagt === 'function' ? sagt() : sagt;
    },
    neuLaden: () => void a.neuGeladen++,
    fristMs: 250,
    ...mehr,
  });
  return { appId, key, client, ereignisse, a, ablauf, angemeldet: () => speicher.has(key), ende: () => ereignisse.filter((e) => e === 'SIGNED_OUT').length };
}

console.log('\n[1] Mit Netz wie bisher');
{
  const p = await neu();
  await abmelden(p.ablauf(false));
  check('abgemeldet, ohne Frage', !p.angemeldet() && p.a.fragen === 0 && p.ende() === 1);
  check('genau eine Abmeldung am Server, nur dieses Gerät', abmeldungen() === 1 && anfragen.some((u) => /\/logout\?scope=local$/.test(u)));
  check('Anzeige danach zu', p.a.stand.at(-1) === null && !p.a.stand.includes('frage'));
}

console.log('\n[2] Netz weg, Server-Fehler, zu viele Anfragen');
for (const [name, wie] of [
  ['Netz weg', weg],
  ['Server 500', async () => antwort(500, { message: 'x' })],
  ['Server 503', async () => antwort(503, { message: 'x' })],
  ['zu viele Anfragen (429)', async () => antwort(429, { code: 'over_request_rate_limit', message: 'x' })],
]) {
  const bleibt = await neu();
  const vorher = speicher.get(bleibt.key);
  speicher.set('dexware-winterdex-objekte:konto-1:b', '[1]');
  netz = wie;
  await abmelden(bleibt.ablauf(false));
  check(`${name}: es wird gefragt`, bleibt.a.fragen === 1 && bleibt.a.stand.join() === 'laeuft,frage,');
  check(`${name}: „Angemeldet bleiben“ ändert nichts`, speicher.get(bleibt.key) === vorher && bleibt.ende() === 0);
  check(`${name}: danach geht Abmelden mit Netz ganz normal`, await (async () => {
    netz = async () => antwort(204);
    await abmelden(bleibt.ablauf(false));
    return !bleibt.angemeldet() && bleibt.a.fragen === 1;
  })());

  const geht = await neu();
  netz = wie;
  await abmelden(geht.ablauf(true));
  check(`${name}: „Trotzdem abmelden“ entfernt die Anmeldung und meldet SIGNED_OUT`, !geht.angemeldet() && geht.ende() === 1);
  check(`${name}: nach dem Neuladen ist niemand angemeldet`, await (async () => {
    const frisch = createClient('http://127.0.0.1:9', 'oeffentlich', { auth: { storageKey: geht.key, autoRefreshToken: false } });
    return (await frisch.auth.getSession()).data.session === null;
  })());
  check(`${name}: andere Daten im Browser bleiben`, speicher.get('dexware-winterdex-objekte:konto-1:b') === '[1]');
}

console.log('\n[3] Der Server antwortet nie');
{
  const p = await neu();
  netz = nie;
  const t = Date.now();
  await abmelden(p.ablauf(false));
  check('nach der Frist wird gefragt', p.a.fragen === 1 && Date.now() - t < 2000, `${Date.now() - t} ms`);
  netz = async () => antwort(204);
  await warte(300);
  check('„Angemeldet bleiben“: auch später nicht doch noch abgemeldet', p.angemeldet() && p.ende() === 0);
  check('die Frist ist höchstens 10 Sekunden', ABMELDE_FRIST_MS <= 10000);
  const q = await neu();
  netz = nie;
  await abmelden(q.ablauf(true));
  check('„Trotzdem abmelden“ geht auch dann', !q.angemeldet() && q.ende() === 1);
}

console.log('\n[4] Die Anmeldung ist abgelaufen, die Bibliothek versucht gerade, sie zu erneuern');
{
  const erneuert = async (url) => (url.includes('/token') ? antwort(200, sitzung(3600, 'r2')) : antwort(204));
  const p = await neu(-60);
  netz = weg;
  await abmelden(p.ablauf(false));
  check('es wird gefragt', p.a.fragen === 1);
  netz = erneuert;
  await warte(2500);
  check('„Angemeldet bleiben“, das Netz kommt zurück: Die Anmeldung wird erneuert und bleibt', p.angemeldet() && JSON.parse(speicher.get(p.key)).refresh_token === 'r2' && p.ende() === 0);
  check('keine verspätete Abmeldung am Server', abmeldungen() === 0);

  const q = await neu(-60);
  netz = weg;
  await abmelden(q.ablauf(true));
  check('„Trotzdem abmelden“ wirkt sofort', !q.angemeldet() && q.ende() >= 1);
  netz = erneuert;
  await warte(2500);
  check('das späte Erneuern schreibt die Anmeldung nicht wieder hin', !q.angemeldet());

  const r = await neu(-60);
  netz = async (url) => (url.includes('/token') ? antwort(400, { code: 'refresh_token_not_found', message: 'x' }) : antwort(204));
  await abmelden(r.ablauf(false));
  check('lehnt der Server das Erneuern ab, ist man abgemeldet, ohne Frage', !r.angemeldet() && r.a.fragen === 0);
}

console.log('\n[4b] Der Server hat schon abgemeldet, nur seine Antwort ging verloren');
{
  const p = await neu();
  const wartet = {
    'dexware-winterdex-objekte:konto-1:b': '[1]',
    'dexware-kfzdex-uvv:konto-1:f': '{"schritt":3}',
    'dex-feedback-draft:winterdex': 'angefangen',
  };
  for (const [k, v] of Object.entries(wartet)) speicher.set(k, v);
  netz = weg; // die Anfrage kam an, die Antwort nicht
  await abmelden(p.ablauf(false));
  check('„Angemeldet bleiben“: vorerst weiter angemeldet', p.angemeldet() && p.a.fragen === 1);
  // Nach höchstens einer Stunde läuft die Anmeldung ab, und der Server lehnt das Erneuern ab.
  speicher.set(p.key, JSON.stringify(sitzung(-60)));
  netz = async (url) => (url.includes('/token') ? antwort(400, { code: 'refresh_token_not_found', message: 'x' }) : antwort(204));
  check('dann muss man sich neu anmelden', (await p.client.auth.getSession()).data.session === null && p.ende() === 1);
  check('und nichts Wartendes oder Angefangenes geht verloren', Object.entries(wartet).every(([k, v]) => speicher.get(k) === v));
}

console.log('\n[5] Zweimal schnell getippt, Rückfrage, zweiter Reiter');
{
  const p = await neu();
  netz = weg;
  let sag;
  const eins = abmelden(p.ablauf(() => new Promise((r) => (sag = r))));
  const zwei = abmelden(p.ablauf(true));
  await zwei;
  while (!sag) await warte(5);
  await abmelden(p.ablauf(true));
  check('das zweite und dritte Tippen tun nichts', p.a.fragen === 1 && p.angemeldet());
  sag(false);
  await eins;
  check('danach geht es wieder', await (async () => {
    await abmelden(p.ablauf(true));
    return !p.angemeldet();
  })());

  const q = await neu();
  netz = weg;
  await abmelden(q.ablauf(true, { wartendesOk: async () => false }));
  check('Rückfrage wegen Wartendem mit „Abbrechen“: nichts passiert', q.angemeldet() && q.a.fragen === 0 && anfragen.length === 0);

  const r = await neu();
  const reiter = createClient('http://127.0.0.1:9', 'oeffentlich', { auth: { storageKey: r.key, autoRefreshToken: false } });
  const dort = [];
  reiter.auth.onAuthStateChange((e) => void dort.push(e));
  await reiter.auth.getSession();
  netz = weg;
  await abmelden(r.ablauf(true));
  await warte(100);
  check('der zweite Reiter erfährt es und ist auch abgemeldet', dort.includes('SIGNED_OUT') && (await reiter.auth.getSession()).data.session === null);

  const s = await neu();
  netz = weg;
  await abmelden(s.ablauf(false, {
    angemeldet: () => false, // ein anderer Reiter war schneller
  }));
  check('schon anderswo abgemeldet: keine Frage', s.a.fragen === 0);
}

console.log('\n[6] Browser-Speicher gesperrt');
{
  const nurHier = new Map([['mem', JSON.stringify(sitzung(3000))]]);
  const c = createClient('http://127.0.0.1:9', 'oeffentlich', {
    auth: { storageKey: 'mem', autoRefreshToken: false, storage: { getItem: (k) => nurHier.get(k) ?? null, setItem: (k, v) => void nurHier.set(k, v), removeItem: (k) => void nurHier.delete(k) } },
  });
  await c.auth.getSession();
  netz = weg;
  check('ohne Netz nicht zu entfernen, das wird gemeldet (dann lädt die Seite neu)', (await nurHierAbmelden(c, 'mem-probe')) === false);
  netz = async () => antwort(204);
  check('mit Netz ganz normal', await amServerAbmelden(c, 'mem-probe', 500));
}

console.log('\n[6b] Der Bereich wird verlassen, während etwas offen ist');
{
  const wartend = 'pending:probe-1';
  speicher.set(wartend, 'Einsatz');
  // Bereich öffnen/verlassen wie AppAuthContext: Verlassen beantwortet eine offene Frage mit „Angemeldet bleiben“.
  const oeffne = (p, mehr = {}) => {
    const b = { offen: true, fragen: 0, stand: [], antwort: null };
    b.ablauf = p.ablauf(false, {
      nochDa: () => b.offen,
      zeigen: (s) => void b.stand.push(s),
      frage: () => new Promise((r) => {
        b.fragen++;
        b.antwort = r;
      }),
      ...mehr,
    });
    b.verlasse = () => {
      b.offen = false;
      b.antwort?.(false);
    };
    return b;
  };
  const bis = async (f) => {
    for (let i = 0; i < 200 && !f(); i++) await warte(5);
    return f();
  };

  // 1. verlassen, während auf den Server gewartet wird
  for (const gleich of [true, false]) {
    const p = await neu();
    netz = nie;
    const alt = oeffne(p);
    const eins = abmelden(alt.ablauf);
    await warte(40);
    alt.verlasse();
    if (!gleich) await eins;
    const neuer = oeffne(p);
    const zwei = abmelden(neuer.ablauf);
    const wann = gleich ? 'noch während des Wartens zurück' : 'später zurück';
    check(`${wann}: Tippen wirkt sofort, die Frage kommt normal`, (await bis(() => neuer.antwort)) && neuer.stand.join() === 'laeuft,frage' && neuer.fragen === 1);
    await eins;
    check(`${wann}: der verlassene Bereich fragt nie`, alt.fragen === 0 && p.angemeldet());
    neuer.antwort(true);
    await zwei;
    check(`${wann}: „Trotzdem abmelden“ wirkt`, !p.angemeldet() && p.ende() === 1);
  }

  // 2. verlassen, während die Frage offen ist
  {
    const p = await neu();
    const vorher = speicher.get(p.key);
    netz = weg;
    const alt = oeffne(p);
    const eins = abmelden(alt.ablauf);
    await bis(() => alt.antwort);
    alt.verlasse();
    await eins;
    check('verlassen mit offener Frage: angemeldet geblieben', speicher.get(p.key) === vorher && p.ende() === 0);
    netz = async () => antwort(204);
    await warte(50);
    check('und es geht nichts Verspätetes hinaus', abmeldungen() === 1 && p.angemeldet());
    await abmelden(oeffne(p).ablauf);
    check('danach geht der Knopf wieder', !p.angemeldet());
  }

  // 3. verlassen, und der Server bestätigt kurz darauf doch noch
  {
    const p = await neu();
    let bestaetige;
    netz = () => new Promise((r) => (bestaetige = () => r(antwort(204))));
    const alt = oeffne(p);
    const eins = abmelden(alt.ablauf);
    await bis(() => bestaetige);
    alt.verlasse();
    bestaetige();
    await eins;
    check('Bestätigung nach dem Verlassen: abgemeldet, ohne Frage', !p.angemeldet() && p.ende() === 1 && alt.fragen === 0);
  }

  // 4. verlassen, während die Rückfrage wegen Wartendem offen ist
  {
    const p = await neu();
    let ok;
    const alt = oeffne(p, { wartendesOk: () => new Promise((r) => (ok = r)) });
    const eins = abmelden(alt.ablauf);
    alt.verlasse();
    const neuer = oeffne(p);
    netz = weg;
    const zwei = abmelden(neuer.ablauf);
    check('Rückfrage noch offen, zurück und getippt: die Frage kommt normal', await bis(() => neuer.antwort));
    ok(false);
    await eins;
    await abmelden(p.ablauf(true));
    check('das Ende des alten Ablaufs gibt den laufenden neuen nicht frei', p.a.fragen === 0 && p.angemeldet());
    neuer.antwort(false);
    await zwei;
    check('angemeldet geblieben', p.angemeldet() && p.ende() === 0);

    // Das Zählen von vorhin wird erst fertig, während der neue Ablauf schon auf den Server wartet: Es darf ihn nicht stören.
    for (const darf of [true, false]) {
      const s = await neu();
      let gezaehlt, bestaetige;
      netz = (_u, init) => new Promise((r, nein) => {
        bestaetige = () => r(antwort(204));
        init?.signal?.addEventListener('abort', () => nein(new DOMException('Aborted', 'AbortError')));
      });
      const frueher = oeffne(s, { wartendesOk: () => new Promise((r) => (gezaehlt = r)) });
      const fuenf = abmelden(frueher.ablauf);
      frueher.verlasse();
      const jetzt = oeffne(s);
      const sechs = abmelden(jetzt.ablauf);
      await bis(() => bestaetige);
      gezaehlt(darf);
      await fuenf;
      await warte(20);
      bestaetige();
      await Promise.race([sechs, warte(600)]);
      check(`altes Zählen endet spät mit ${darf ? 'Ja' : 'Nein'}: keine falsche Frage, normal abgemeldet`, jetzt.fragen === 0 && !s.angemeldet() && abmeldungen() === 1);
      jetzt.antwort?.(false);
    }

    // „Abbrechen“ beim zweiten Mal gilt auch für den ersten Versuch
    const q = await neu();
    let spaet;
    netz = (_u, init) => new Promise((r, nein) => {
      spaet = () => r(antwort(204));
      init?.signal?.addEventListener('abort', () => nein(new DOMException('Aborted', 'AbortError')));
    });
    const vorhin = oeffne(q);
    const drei = abmelden(vorhin.ablauf);
    await bis(() => spaet);
    vorhin.verlasse();
    await abmelden(oeffne(q, { wartendesOk: async () => false }).ablauf);
    spaet();
    await drei;
    check('zurück, getippt und „Abbrechen“: auch der Versuch von vorhin meldet nicht mehr ab', q.angemeldet() && q.ende() === 0);
  }
  check('Wartendes ist in allen Fällen unverändert da', speicher.get(wartend) === 'Einsatz');

  // Rückfrage in logoutGuard.ts: nie auf einer fremden Seite
  const { confirmLogout, registerLogoutCount } = await lade('src/lib/logoutGuard.ts');
  let gefragt = 0;
  setze('confirm', () => (gefragt++, true));
  registerLogoutCount('probe', 'probe-app', async () => 1);
  check('Bereich offen: gefragt wie bisher', (await confirmLogout('probe-app', 'konto-1', () => true)) && (await confirmLogout('probe-app', 'konto-1')) && gefragt === 2);
  check('beim Zählen verlassen: keine Rückfrage, nicht abgemeldet', (await confirmLogout('probe-app', 'konto-1', () => false)) === false && gefragt === 2);
}

console.log('\n[7] Einbau');
{
  const alle = readdirSync(path.join(WURZEL, 'src'), { recursive: true })
    .map((f) => String(f).replaceAll('\\', '/'))
    .filter((f) => /\.tsx?$/.test(f));
  const direkt = alle.filter((f) => /auth\s*\.signOut\(/.test(quelle(`src/${f}`)));
  check('nur abmelden.ts ruft die Abmeldung der Bibliothek auf', direkt.join() === 'auth/abmelden.ts', direkt.join());
  const ctx = quelle('src/auth/AppAuthContext.tsx');
  check('der Knopf nimmt den ganzen Ablauf', /const signOut = useCallback\(\(\) => \{\s*const dieser = bereich\.current;\s*return abmelden\(\{/.test(ctx) && ctx.includes('confirmLogout(app.id, sitzung.current?.user.id, () => dieser.offen)'));
  check('der Ablauf erfährt, dass der Bereich verlassen wurde, je Öffnen einzeln', ctx.includes('const dieser = { offen: true };\n    bereich.current = dieser;') && ctx.includes('dieser.offen = false;\n      abmeldeAntwort.current?.(false);') && ctx.includes('nochDa: () => dieser.offen,'));
  check('die Frage erledigt sich, wenn die Sitzung anderswo endet', ctx.includes('if (!s) abmeldeAntwort.current?.(false);'));
  const hoert = alle.filter((f) => !f.startsWith('dev/') && /SIGNED_OUT|onAuthStateChange/.test(quelle(`src/${f}`).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
  check('kein anderer Teil hört auf das Ende der Anmeldung (und könnte dabei Wartendes löschen)', hoert.join() === 'auth/sitzungStart.ts', hoert.join());
  check('und der löscht selbst nichts', !/removeItem|\.clear\(|delete/i.test(quelle('src/auth/sitzungStart.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
  const dlg = quelle('src/auth/AbmeldeDialog.tsx');
  check('Schließen heißt „Angemeldet bleiben“', dlg.includes('onClose={() => frage && onAntwort(false)}'));
}

ende();
process.exit(process.exitCode ?? 0);
