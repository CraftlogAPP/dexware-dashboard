// „Fehler melden“ für die Apps ohne eigenen Rückmeldungs-Nachtrag (KfzDex, SchutzDex, CraftDex, DokuDex, TourDex) über
// die gemeinsame Funktion app-feedback des Suite-Servers — derselbe Weg wie in diesen Apps (KfzDex lib/feedbackZentral.ts,
// erzeugt von dexware-suite/scripts/feedback-zentral-rollout.js). Die Funktion prüft das Anmelde-Token beim Server der
// jeweiligen App; ohne Anmeldung geht nichts.
//
// VORBEREITET, NICHT FREIGESCHALTET (Entscheid Team-Lead 01.12.2026): Freigabe erst nach einem Test gegen die Funktion
// mit einem Beispielkonto. Bis dahin steht der Menüpunkt nicht in der Navigation; im Dev-Server ist die Seite unter
// /app/<app>/rueckmeldung erreichbar, damit der Test ohne Umbau geht. Freischalten = ZENTRAL_FEEDBACK_FREI auf true.
// Getestet in tests/feedback-zentral.test.mjs (Aufruf, Fehlertexte, Schalter) — ohne echten Server.
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUITE_ANON, SUITE_URL } from './abo';

export const ZENTRAL_FEEDBACK_FREI = false;
export const ZENTRAL_FEEDBACK_APPS = new Set(['kfzdex', 'schutzdex', 'craftdex', 'dokudex', 'tourdex']);

/** Menüpunkt zeigen? Nur freigeschaltet und nur für die fünf Apps. */
export function zentralImMenue(appId: string, frei: boolean = ZENTRAL_FEEDBACK_FREI): boolean {
  return frei && ZENTRAL_FEEDBACK_APPS.has(appId);
}

export interface ZentralZeile {
  id: string;
  kind: 'fehler' | 'idee';
  body: string;
  created_at: string;
  thanked_at: string | null;
  reward_days: null;
  reward_until: null;
  reply: string | null;
  resolved_at: string | null;
  resolved_note: string | null;
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;

async function tokenVon(sb: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/** Ein Aufruf wie in den Apps (ruf): 404 → „feedback unavailable“, sonst die Fehlerkennung der Funktion */
export async function zentralRuf(
  sb: SupabaseClient,
  appId: string,
  action: 'send' | 'mine',
  mehr: Record<string, unknown> = {},
  fetchFn: FetchFn = (u, i) => fetch(u, i),
): Promise<Record<string, unknown>> {
  const token = await tokenVon(sb);
  if (!token) throw new Error('not authenticated');
  const r = await fetchFn(`${SUITE_URL}/app-feedback`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: SUITE_ANON, Authorization: `Bearer ${SUITE_ANON}` },
    body: JSON.stringify({ action, app: appId, token, ...mehr }),
  });
  const j = (await r.json().catch(() => null)) as Record<string, unknown> | null;
  if (r.status === 404) throw new Error('feedback unavailable');
  if (!r.ok) throw new Error(String(j?.error ?? 'server'));
  return j ?? {};
}

export async function zentralSenden(sb: SupabaseClient, appId: string, kind: 'fehler' | 'idee', text: string, fetchFn?: FetchFn): Promise<void> {
  await zentralRuf(sb, appId, 'send', { kind, text: text.trim(), meta: { version: 'Browser', platform: 'web', device: navigator.userAgent.slice(0, 120) } }, fetchFn);
}

/** Eigene Meldungen; Funktion/Konto nicht da → 'fehlt' (dann bleibt der Weg per E-Mail) */
export async function zentralMeine(sb: SupabaseClient, appId: string, fetchFn?: FetchFn): Promise<ZentralZeile[] | 'fehlt'> {
  try {
    const j = await zentralRuf(sb, appId, 'mine', {}, fetchFn);
    const rows = Array.isArray(j.rows) ? (j.rows as Record<string, unknown>[]) : [];
    return rows.map((r) => ({
      id: String(r.id),
      kind: r.kind === 'fehler' ? 'fehler' : 'idee',
      body: String(r.body ?? ''),
      created_at: String(r.created_at ?? ''),
      thanked_at: (r.thanked_at as string | null) ?? null,
      reward_days: null,
      reward_until: null,
      reply: (r.reply as string | null) ?? null,
      resolved_at: (r.resolved_at as string | null) ?? null,
      resolved_note: (r.resolved_note as string | null) ?? null,
    }));
  } catch (e) {
    if (zentralNichtDa(e)) return 'fehlt';
    throw e;
  }
}

/** Wie feedbackUnavailable der Apps: Funktion fehlt, App unbekannt oder keine Anmeldung → Weg per E-Mail */
export function zentralNichtDa(e: unknown): boolean {
  return /feedback unavailable|app unknown|not authenticated/i.test(String((e as Error)?.message ?? e ?? ''));
}
