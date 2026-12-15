// Abmelde-Seite der Nachweis-Mails (Auftraggeber-Bericht, 15.12.2026): dashboard.dexware.app/abmelden#<Schlüssel>.
// Der Auftraggeber eines Betriebs bekommt automatisch einen Nachweis per Mail; unten in jeder Mail steht „Keine
// Nachweis-Mails mehr? Hier abmelden“ → diese Seite. Abgemeldet wird erst mit dem Knopf (Link-Prüfer in Mail-Programmen
// öffnen Links, sollen aber nichts abbestellen). Abruf NUR über die Edge Function „auftraggeber-bericht“ des jeweiligen
// App-Projekts; der Schlüssel steht hinter „#“ und geht nur im Rumpf der POST-Anfrage raus.
// App-Kennung im Anhang (16.12.2026): „#<32 Zeichen>“ = WinterDex (wie bisher), „#o=<32 Zeichen>“ = ObjektDex
// (gleiches Format wie WinterDex: A–Z, a–z, 0–9, „-“, „_“; Groß-/Kleinschreibung zählt).
// Getestet in tests/auftraggeber-abmelden.test.mjs.
import { tokenAusHash } from './nachweisDaten';

export type AbmeldenAntwort =
  | { status: 'abgemeldet' | 'aktiv' | 'gesperrt'; betrieb: string; email: string }
  | { status: 'ungueltig' }
  | { status: 'fehler' };

export type AbmeldenApp = 'winterdex' | 'objektdex';

const OBJEKTDEX_RE = /^[A-Za-z0-9_-]{32}$/;

/** App + Schlüssel aus dem #-Anhang; null = unvollständig/kaputt. */
export function abmeldenZiel(hash: string): { app: AbmeldenApp; token: string } | null {
  let roh: string;
  try {
    roh = decodeURIComponent((hash ?? '').replace(/^#/, '').trim());
  } catch {
    return null; // kaputtes „%“ (abgeschnittener Link) → „Link unvollständig“
  }
  if (roh.startsWith('o=')) {
    const t = roh.slice(2);
    return OBJEKTDEX_RE.test(t) ? { app: 'objektdex', token: t } : null;
  }
  const t = tokenAusHash(hash);
  return t ? { app: 'winterdex', token: t } : null;
}

/** Texte je App (Sie-Form, ohne Werbung). */
export const ABMELDEN_TEXT: Record<AbmeldenApp, { frage: string; wieder: string; marke: string; datenschutz: string; impressum: string }> = {
  winterdex: {
    frage: 'Sie bekommen nach Tagen mit Winterdienst-Einsatz automatisch einen Nachweis per Mail. Möchten Sie diese Mails nicht mehr bekommen?',
    wieder: ' – nach jedem Tag mit Einsatz eine Mail.',
    marke: 'Nachweis erstellt mit WinterDex',
    datenschutz: 'https://winterdex.dexware.app/datenschutz.html#auftraggeber-bericht',
    impressum: 'https://winterdex.dexware.app/impressum.html',
  },
  objektdex: {
    frage: 'Sie bekommen den Leistungsnachweis für ein Objekt automatisch per Mail. Möchten Sie diese Mails nicht mehr bekommen?',
    wieder: '.',
    marke: 'Nachweis erstellt mit ObjektDex',
    datenschutz: 'https://objektdex.dexware.app/datenschutz.html#auftraggeber-bericht',
    impressum: 'https://objektdex.dexware.app/impressum.html',
  },
};

/** Adresse der Edge Function aus der Supabase-Adresse des App-Projekts. */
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
