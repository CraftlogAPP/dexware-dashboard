import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import { netzFuer, sitzungsSchluessel, wiederDa, type Verbindung } from './anmeldeNetz';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

// Ein Client pro App, gecacht — jede App ist ein eigenes Supabase-Projekt.
// storageKey ist pro App namespaced, damit Sessions sich nicht überschreiben.
const clients = new Map<string, SupabaseClient>();
const verbindungen: Verbindung[] = [];

if (typeof window !== 'undefined') {
  const nachsehen = () => verbindungen.forEach(wiederDa);
  window.addEventListener('online', nachsehen);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && nachsehen());
}

export function getClient(app: AppConfig): SupabaseClient {
  if (!app.supabase) {
    throw new Error($t('rahmen.lib.supabaseClients.appHatKeinSupabase', { id: app.id }));
  }
  let client = clients.get(app.id);
  if (!client) {
    const v: Verbindung = { appId: app.id, url: app.supabase.url, anonKey: app.supabase.anonKey, client: () => clients.get(app.id) };
    client = createClient(v.url, v.anonKey, {
      auth: {
        storageKey: sitzungsSchluessel(app.id),
        persistSession: true,
        autoRefreshToken: true,
        // OAuth-Rückkehr (Google): ?code=… wird beim Laden des App-Bereichs
        // gegen eine Session getauscht. PKCE, Verifier liegt im storageKey-Namespace.
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
      global: { fetch: netzFuer(v) },
    });
    clients.set(app.id, client);
    verbindungen.push(v);
  }
  return client;
}
