// Abmelde-Seite der Nachweis-Mails (WinterDex Auftraggeber-Bericht, 15.12.2026): dashboard.dexware.app/abmelden#<Schlüssel>.
// Der Auftraggeber eines WinterDex-Betriebs bekommt nach Tagen mit Einsatz automatisch einen Nachweis per Mail; unten in
// jeder Mail steht „Keine Nachweis-Mails mehr? Hier abmelden“ → diese Seite. Abgemeldet wird erst mit dem Knopf (Link-
// Prüfer in Mail-Programmen öffnen Links, sollen aber nichts abbestellen). Abruf NUR über die Edge Function
// „auftraggeber-bericht“ des WinterDex-Projekts; der Schlüssel steht hinter „#“ und geht nur im Rumpf der POST-Anfrage raus.
// Getestet in tests/auftraggeber-abmelden.test.mjs.

export type AbmeldenAntwort =
  | { status: 'abgemeldet' | 'aktiv' | 'gesperrt'; betrieb: string; email: string }
  | { status: 'ungueltig' }
  | { status: 'fehler' };

/** Adresse der Edge Function aus der Supabase-Adresse des WinterDex-Projekts. */
export function abmeldeAdresse(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/auftraggeber-bericht`;
}

/** Antwort lesen — alles Unbekannte ist „fehler“. */
export function abmeldenLesen(httpStatus: number, body: unknown): AbmeldenAntwort {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const s = b.status;
  if (s === 'ungueltig' || httpStatus === 404) return { status: 'ungueltig' };
  if (httpStatus === 200 && (s === 'abgemeldet' || s === 'aktiv' || s === 'gesperrt')) {
    return {
      status: s,
      betrieb: typeof b.betrieb === 'string' ? b.betrieb.slice(0, 120) : '',
      email: typeof b.email === 'string' ? b.email.slice(0, 120) : '',
    };
  }
  return { status: 'fehler' };
}

/** Abmelden (wieder = false) bzw. wieder anmelden (wieder = true). fetchFn für Tests. */
export async function abmeldenSenden(
  opts: { supabaseUrl: string; anonKey: string; token: string; wieder: boolean },
  fetchFn: typeof fetch = fetch,
): Promise<AbmeldenAntwort> {
  try {
    const r = await fetchFn(abmeldeAdresse(opts.supabaseUrl), {
      method: 'POST',
      // anon-Schlüssel nur, damit die Anfrage auch mit eingeschaltetem „Verify JWT“ durchgeht — Zugang ist der Schlüssel
      headers: { 'Content-Type': 'application/json', apikey: opts.anonKey, Authorization: `Bearer ${opts.anonKey}` },
      body: JSON.stringify(opts.wieder ? { anmelden: opts.token } : { abmelden: opts.token }),
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      cache: 'no-store',
    });
    let body: unknown = null;
    try {
      body = await r.json();
    } catch {
      /* kein JSON */
    }
    return abmeldenLesen(r.status, body);
  } catch {
    return { status: 'fehler' };
  }
}
