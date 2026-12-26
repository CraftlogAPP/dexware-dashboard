// Netz-Zugriff der Server-Verbindungen (supabaseClients.ts). Fast alles geht unverändert hinaus. Ausnahme:
//
// ABMELDEN: Die Anmelde-Bibliothek schickt die Abmeldung ohne Zeitgrenze, und bei abgelaufener Anmeldung versucht sie
// vorher bis zu 25 Sekunden lang, sie zu erneuern. Hat der Nutzer sich inzwischen für „Angemeldet bleiben“ entschieden,
// darf eine verspätete Abmeldung nicht doch noch hinausgehen (Funkloch in der Nacht: Ohne Netz käme er nicht mehr hinein).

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

const adresse = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

export function netzFuer(appId: string): typeof fetch {
  return async (input, init) => {
    const versuch = versuche.get(appId);
    if (versuch && adresse(input).includes('/auth/v1/logout')) {
      if (versuch.signal.aborted) throw new TypeError('Failed to fetch (Abmelden abgebrochen)');
      return fetch(input, { ...init, signal: versuch.signal });
    }
    return fetch(input, init);
  };
}
