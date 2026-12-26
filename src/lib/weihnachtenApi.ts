// Weihnachtsgeschenk 2026 im Browser — Verbindung zur Funktion „gutschein“ (Suite-Projekt) mit der Anmeldung des Bereichs. Regeln: lib/weihnachten.ts.
// ACHTUNG: { aktion: 'weihnachten' } legt für das Konto den Code an, falls es noch keinen hat (einmal je E-Mail, wie beim Start der App).
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import { SUITE_ANON, SUITE_URL } from './abo';
import { fetchOrgContext, fetchOwnerOrgContext } from './orgApi';
import { warteAufPro } from './paddleKasse';
import { orgProStand } from './proStand';
import { einloesenAuswerten, standAuswerten, type WErgebnis, type WStand } from './weihnachten.ts';

/** Rolle im Betrieb (null = noch kein Betrieb, das Geschenk gehört dann einfach zum Konto) und Land des Betriebs */
export interface GeschenkBetrieb {
  rolle: 'owner' | 'andere' | null;
  land: string | null;
}
export interface GeschenkApi {
  betrieb(): Promise<GeschenkBetrieb>;
  /** frisch = immer am Server fragen; sonst reicht ein Stand der letzten zehn Minuten (Hinweis in der Übersicht) */
  stand(frisch: boolean): Promise<WErgebnis<WStand>>;
  einloesen(code: string, fuer: string): Promise<WErgebnis<{ app: string; proBis: string }>>;
  /** Pro dieses Bereichs, gefragt wie die Grenzen des Bereichs (true/false, null = unklar) */
  pro(): Promise<boolean | null>;
  /** Nach dem Einlösen: warten, bis der Bereich Pro meldet (Server-Speicher „kein Pro“ gilt bis zu 30 Sekunden) */
  warteAufPro(abbrechen: () => boolean): Promise<boolean>;
}

/** Bereiche ohne Betrieb: Pro hängt direkt am Konto */
const OHNE_BETRIEB: readonly string[] = ['craftdex', 'tourdex'];
export const hatTeam = (appId: string): boolean => !OHNE_BETRIEB.includes(appId) && appId !== 'schutzdex';

/** Dieselbe Pro-Prüfung, die der Bereich für seine Grenzen benutzt (die Datei des Bereichs lädt erst, wenn er gefragt ist). */
export async function bereichsPro(app: AppConfig, session: Session, sb: SupabaseClient, frisch: boolean): Promise<boolean | null> {
  if (app.id === 'craftdex') return (await import('../craftdex/pro')).craftProStand(app, session, sb);
  if (app.id === 'tourdex') return (await import('../tourdex/pro')).tourdexProStand(app, session);
  if (app.id === 'schutzdex') return (await import('../schutzdex/pro')).schutzProStand(app, session);
  return orgProStand(sb, app.id, frisch);
}

const MERKER = 'dexware.geschenk.';
const FRISCH_MS = 10 * 60 * 1000;
function gemerkt(k: string): WStand | null {
  try {
    const j = JSON.parse(sessionStorage.getItem(k) ?? 'null') as { at?: unknown; stand?: WStand } | null;
    return j && typeof j.at === 'number' && Date.now() - j.at < FRISCH_MS && j.stand && Array.isArray(j.stand.einloesungen) ? j.stand : null;
  } catch {
    return null;
  }
}
function merken(k: string, stand: WStand | null): void {
  try {
    if (stand) sessionStorage.setItem(k, JSON.stringify({ at: Date.now(), stand }));
    // eingelöst: der Stand gilt für alle Bereiche dieses Kontos nicht mehr
    else for (const s of Object.keys(sessionStorage)) if (s.startsWith(MERKER)) sessionStorage.removeItem(s);
  } catch {
    /* ohne Speicher wird eben neu gefragt */
  }
}

export function geschenkApi(app: AppConfig, session: Session, sb: SupabaseClient, fetchFn: typeof fetch = (...a) => fetch(...a)): GeschenkApi {
  const k = `${MERKER}${app.id}.${session.user.id}`;
  const rufen = async (body: Record<string, unknown>): Promise<{ http: number | null; body: unknown }> => {
    const { data } = await sb.auth.getSession().catch(() => ({ data: { session: null } }));
    const token = data.session?.access_token;
    if (!token) return { http: 401, body: null };
    const abbruch = new AbortController();
    const uhr = setTimeout(() => abbruch.abort(), 15000);
    try {
      const res = await fetchFn(`${SUITE_URL}/gutschein`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: SUITE_ANON, Authorization: `Bearer ${token}`, 'x-dexware-app': app.id },
        body: JSON.stringify(body),
        signal: abbruch.signal,
      });
      return { http: res.status, body: await res.json().catch(() => null) };
    } catch {
      return { http: null, body: null };
    } finally {
      clearTimeout(uhr);
    }
  };
  return {
    async betrieb() {
      if (OHNE_BETRIEB.includes(app.id)) return { rolle: 'owner', land: null };
      const holen = app.id === 'schutzdex' ? fetchOwnerOrgContext : app.id === 'kfzdex' ? (await import('../kfzdex/api')).fetchKfzOrgContext : fetchOrgContext;
      const d = await holen(sb);
      if (!d) return { rolle: null, land: null };
      const land = (d.org as { land?: unknown }).land;
      return { rolle: d.role === 'owner' ? 'owner' : 'andere', land: typeof land === 'string' ? land : null };
    },
    async stand(frisch) {
      const alt = frisch ? null : gemerkt(k);
      if (alt) return { ok: true, wert: alt };
      const a = await rufen({ aktion: 'weihnachten' });
      const r = standAuswerten(a.http, a.body);
      if (r.ok) merken(k, r.wert);
      return r;
    },
    async einloesen(code, fuer) {
      const a = await rufen({ aktion: 'einloesen', code, fuer });
      const r = einloesenAuswerten(a.http, a.body);
      if (r.ok || r.fehler === 'schon_eingeloest') merken(k, null);
      return r;
    },
    pro: () => bereichsPro(app, session, sb, false),
    warteAufPro: (abbrechen) =>
      warteAufPro(
        async () => {
          // frischt den Server-Speicher auf; fehlt die Funktion in einer App, fragt die Prüfung danach trotzdem
          await sb.rpc('pro_status_auffrischen').then(undefined, () => null);
          return bereichsPro(app, session, sb, true);
        },
        { versuche: 9, pauseMs: 5000, abbrechen },
      ),
  };
}
