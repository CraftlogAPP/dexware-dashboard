// Netz-Zugriff der Server-Verbindungen (supabaseClients.ts). Mit Anmeldung geht alles unverändert hinaus. Drei Ausnahmen:
//
// 1. ABMELDEN: Die Anmelde-Bibliothek schickt die Abmeldung ohne Zeitgrenze, und bei abgelaufener Anmeldung versucht sie
//    vorher bis zu 25 Sekunden lang, sie zu erneuern. Hat der Nutzer sich inzwischen für „Angemeldet bleiben“ entschieden,
//    darf eine verspätete Abmeldung nicht doch noch hinausgehen (Funkloch in der Nacht: Ohne Netz käme er nicht mehr hinein).
//
// 2. DATEN NIE OHNE ANMELDUNG: Läuft die Anmeldung im Funkloch ab, schickt die Bibliothek danach alles mit dem öffentlichen
//    Schlüssel, nach der Rückkehr des Netzes noch bis zu einer Minute lang. Der Server antwortet darauf mit einer leeren
//    Liste statt mit einem Fehler: Die Seite zeigte „0 Objekte“ und merkte sich das auch noch für unterwegs. Solche Anfragen
//    gehen hier nicht hinaus. Zuerst wird die Anmeldung erneuert; geht das nicht, gilt es als „kein Netz“. Dann bleibt die
//    gemerkte Liste stehen, und Wartendes wird später gesendet. (Seiten ohne Anmeldung nutzen diese Verbindungen nicht.)
//
// 3. ANMELDE-SERVER ANTWORTET NICHT: nach 20 Sekunden aufgeben, sonst warten alle Anfragen für immer mit.
//
// Dazu nochmalNachsehen(): zwei offene Fenster, die im selben Moment erneuern.
import type { Session, SupabaseClient } from '@supabase/supabase-js';

/** Je App der letzte Versuch, sich am Server abzumelden. Abgebrochen = es darf keine Abmeldung mehr hinaus. */
const versuche = new Map<string, AbortController>();

/** Schlüssel, unter dem die Anmeldung einer App im Browser liegt. */
export const sitzungsSchluessel = (appId: string): string => `dexware-dash-${appId}`;

/** Neuer Versuch: Ab jetzt darf eine Abmeldung hinaus, bis `abort()` gerufen wird. Ein älterer Versuch ist damit beendet. */
export function abmeldeVersuch(appId: string): AbortController {
  versuche.get(appId)?.abort();
  const v = new AbortController();
  versuche.set(appId, v);
  return v;
}

/** So lange wartet eine Anfrage an den Anmelde-Server. */
export const ANMELDE_FRIST_MS = 20_000;
/** So lange dauert höchstens die Nachfrage, ob der Anmelde-Server wieder da ist. */
export const NACHFRAGE_FRIST_MS = 5_000;
/**
 * Der Server antwortet, kann die Anmeldung aber gerade nicht erneuern (5xx): so lange nicht noch einmal versuchen, wie die
 * Bibliothek selbst. Öfter hieße nur: noch mehr Anfragen an einen Server, der schon nicht nachkommt.
 */
export const PAUSE_MS = 60_000;
/**
 * Der Server ist da, auf das Erneuern kommt aber keine Antwort. Die Daten-Bibliothek wiederholt eine lesende Anfrage nach 1, 2
 * und 4 Sekunden, und jedes Mal dauerte das Erneuern wieder bis zu 40 Sekunden: Das Rad drehte sich vier Minuten. So lange nach
 * dem Ende des Versuchs wird deshalb nicht noch einmal erneuert, dann steht „keine Verbindung“ da.
 */
export const KURZE_PAUSE_MS = 10_000;

/** Was der Netz-Zugriff über seine Verbindung wissen muss. */
export interface Verbindung {
  appId: string;
  url: string;
  anonKey: string;
  /** Erst nach dem Anlegen da, darum als Funktion */
  client: () => SupabaseClient | undefined;
  /** Konto, für das dieses Fenster zuletzt eine gültige Anmeldung bekam */
  konto?: string;
}

const DATEN = /\/(rest|storage|functions)\/v1\//;

const adresse = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** Wie ein Netzfehler benannt, damit alle Bereiche ihn so behandeln (isNetworkError, dbFehlerArt: „keine Verbindung“). */
const keineAnmeldung = () => new TypeError('Network request failed (keine gültige Anmeldung)');

/** fetch mit Zeitgrenze; ein eigenes Abbruch-Zeichen des Aufrufers geht vor. */
async function mitFrist(input: RequestInfo | URL, init: RequestInit | undefined, ms: number): Promise<Response> {
  if (init?.signal) return fetch(input, init);
  const ab = new AbortController();
  const uhr = setTimeout(() => ab.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: ab.signal });
  } finally {
    clearTimeout(uhr);
  }
}

/**
 * Nach einem gescheiterten Erneuern merkt sich die Bibliothek das eine Minute lang und versucht es nicht noch einmal.
 * Ist der Server nachweislich wieder da, wird dieser Merker gelöscht. Fehlt er in einer späteren Fassung der Bibliothek,
 * bleibt es bei der einen Minute (tests/schutz-leere-listen.test.mjs wird dann rot).
 */
const merker = (client: SupabaseClient) => client.auth as unknown as { lastRefreshFailure?: unknown };

/** Alle Verbindungen dieser Seite */
const alle: Verbindung[] = [];
const laufend = new Map<string, Promise<string | null>>();
const pauseBis = new Map<string, number>();
const kurzePauseBis = new Map<string, number>();

/** Die im Browser gespeicherte Anmeldung, auch eine abgelaufene. Alle Fenster teilen sie sich. */
export function gespeichert(appId: string): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(sitzungsSchluessel(appId)) ?? 'null') as Session | null;
    return s?.access_token && s.refresh_token && s.user?.id ? s : null;
  } catch {
    return null; // Browser-Speicher gesperrt oder unlesbar
  }
}

/**
 * Zwei Fenster erneuern im selben Moment: Das schnellere speichert die neue Anmeldung. Im anderen verwirft die Bibliothek
 * ihr Ergebnis und sagt „niemand angemeldet“ (AuthRefreshDiscardedError), oder der Server lehnt das schon benutzte Zeichen
 * ab. Dort käme die Anmeldeseite oder „Betrieb anlegen“, obwohl eine gültige Anmeldung im Browser liegt. Darum nach so
 * einem Fehler noch einmal nachsehen. Ist wirklich abgemeldet, ist der Speicher leer, und das kostet keine Anfrage.
 * Hat sich inzwischen ein anderes Konto angemeldet, bleibt es beim Fehler.
 */
export function nochmalNachsehen(v: Verbindung, client: SupabaseClient): void {
  const { auth } = client;
  const einmal = { sitzung: auth.getSession.bind(auth), konto: auth.getUser.bind(auth) };
  const lohnt = (error: { name?: string; status?: number } | null, vorher: string | undefined): boolean =>
    !!error && error.name !== 'AuthRetryableFetchError' && vorher !== undefined && gespeichert(v.appId)?.user?.id === vorher;
  auth.getSession = async () => {
    const vorher = gespeichert(v.appId)?.user?.id;
    let antwort = await einmal.sitzung();
    if (!antwort.data.session && lohnt(antwort.error, vorher)) antwort = await einmal.sitzung();
    if (antwort.data.session) v.konto = antwort.data.session.user.id;
    return antwort;
  };
  auth.getUser = async (jwt) => {
    const vorher = gespeichert(v.appId)?.user?.id;
    const antwort = await einmal.konto(jwt);
    // 401 und 403: Der Server kennt die Anmeldung nicht mehr, nochmal fragen ändert daran nichts.
    const abgelehnt = antwort.error?.status === 401 || antwort.error?.status === 403;
    return !jwt && !abgelehnt && lohnt(antwort.error, vorher) ? einmal.konto() : antwort;
  };
}

/** Gültiges Zugriffszeichen holen, wenn eine Anmeldung gespeichert ist. null = gerade nicht möglich. Höchstens einmal gleichzeitig. */
function anmeldungHolen(v: Verbindung): Promise<string | null> {
  const schon = laufend.get(v.appId);
  if (schon) return schon;
  const neu = (async () => {
    const client = v.client();
    if (!client) return null;
    const konto = gespeichert(v.appId)?.user?.id;
    // Ein anderes Konto als das, mit dem dieses Fenster gerade noch arbeitete: nicht unter dessen Namen senden.
    if (!konto || (v.konto !== undefined && v.konto !== konto)) return null;
    if (Date.now() < Math.max(pauseBis.get(v.appId) ?? 0, kurzePauseBis.get(v.appId) ?? 0)) return null;
    try {
      // Erst kurz nachfragen: Ohne Netz dauerte das Erneuern sonst bei jeder Anfrage 25 Sekunden.
      const da = await mitFrist(`${v.url}/auth/v1/health`, { headers: { apikey: v.anonKey }, cache: 'no-store' }, NACHFRAGE_FRIST_MS);
      if (da.status >= 500) return null;
      if (merker(client).lastRefreshFailure) merker(client).lastRefreshFailure = null;
      const { data, error } = await client.auth.getSession();
      if (!data.session && error?.status) pauseBis.set(v.appId, Date.now() + PAUSE_MS);
      else if (!data.session && error) kurzePauseBis.set(v.appId, Date.now() + KURZE_PAUSE_MS); // ohne Status = keine Antwort
      // Inzwischen hat sich jemand anderes angemeldet: Die alte Anfrage darf nicht unter dessen Namen hinausgehen.
      return data.session?.user.id === konto ? data.session.access_token : null;
    } catch {
      return null;
    }
  })();
  laufend.set(v.appId, neu);
  void neu.finally(() => laufend.delete(v.appId));
  return neu;
}

/** Das Netz ist zurück oder die Seite wieder vorne: gescheiterte Erneuerungen gleich nachholen. Sonst passiert nichts. */
export function wiederDa(): void {
  for (const v of alle) {
    const client = v.client();
    kurzePauseBis.delete(v.appId); // „antwortet nicht“ gilt jetzt nicht mehr, „kann gerade nicht“ (5xx) schon
    if (client && merker(client).lastRefreshFailure) void anmeldungHolen(v);
  }
}

/** Der Anmelde-Server war gerade nicht erreichbar: noch einmal nachsehen. true = wieder angemeldet, ein neuer Versuch lohnt. */
export async function anmeldungNachholen(client: SupabaseClient): Promise<boolean> {
  const v = alle.find((x) => x.client() === client);
  return v !== undefined && (await anmeldungHolen(v)) !== null;
}

export function netzFuer(v: Verbindung): typeof fetch {
  alle.push(v);
  return async (input, init) => {
    const ziel = adresse(input);
    if (ziel.includes('/auth/v1/')) {
      const versuch = versuche.get(v.appId);
      if (!versuch || !ziel.includes('/auth/v1/logout')) {
        const antwort = await mitFrist(input, init, ANMELDE_FRIST_MS);
        // „Zu viele Anfragen“ beim Erneuern ist keine Ablehnung. Die Bibliothek meldete den Nutzer sonst ab; bei 503 wartet sie.
        return antwort.status === 429 && ziel.includes('grant_type=refresh_token') ? new Response(null, { status: 503 }) : antwort;
      }
      if (versuch.signal.aborted) throw new TypeError('Failed to fetch (Abmelden abgebrochen)');
      return fetch(input, { ...init, signal: versuch.signal });
    }
    if (DATEN.test(ziel)) {
      const kopf = new Headers(init?.headers);
      const zeichen = kopf.get('Authorization');
      if (!zeichen || zeichen === `Bearer ${v.anonKey}`) {
        const frisch = await anmeldungHolen(v);
        if (!frisch) throw keineAnmeldung();
        kopf.set('Authorization', `Bearer ${frisch}`);
        return fetch(input, { ...init, headers: kopf });
      }
    }
    return fetch(input, init);
  };
}
