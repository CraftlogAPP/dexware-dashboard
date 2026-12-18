import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAppAuth } from '../auth/AppAuthContext';
import { useAsync, type AsyncState } from './ui';
import { fetchOrgContext, type OrgContextData } from '../lib/orgApi';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

type OrgState = AsyncState<OrgContextData | null>;

const Ctx = createContext<OrgState | null>(null);

/**
 * Lädt Betrieb + Rolle des eingeloggten Users. Standard ist das
 * membership-Modell (fetchOrgContext); Apps mit anderem Mandanten-Modell
 * (z. B. SchutzDex mit owner_user_id) geben ihren eigenen Fetcher mit.
 */
export function OrgProvider({
  children,
  fetch = fetchOrgContext,
}: {
  children: ReactNode;
  fetch?: (sb: SupabaseClient) => Promise<OrgContextData | null>;
}) {
  const { client, session } = useAppAuth();
  const { data, loading, error, reload, refresh } = useAsync(
    () => fetch(client),
    [client, session?.user.id, fetch],
  );

  // Stabile Context-Identität, damit useOrg-Consumer nicht bei jedem
  // Provider-Render (z. B. Auth-Events) neu rendern.
  const value = useMemo<OrgState>(
    () => ({ data, loading, error, reload, refresh }),
    [data, loading, error, reload, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOrg(): OrgState {
  const v = useContext(Ctx);
  if (!v) throw new Error($t('rahmen.components.OrgContext.useorgAusserhalbVonOrgprovider'));
  return v;
}

/** Wie useOrg, aber null außerhalb eines OrgProvider (Bereiche ohne Betrieb/Team, z. B. CraftDex). */
export function useOrgOptional(): OrgState | null {
  return useContext(Ctx);
}

/**
 * Lade-/Fehler-/„kein Betrieb"-Gate um die App-Routen.
 * children rendern erst, wenn der Org-Kontext steht.
 */
export function OrgGate({
  children,
  noOrg,
}: {
  children: ReactNode;
  /** Eigene Seite, wenn das Konto noch zu keinem Betrieb gehört (z. B. WinterDex: Betrieb anlegen / Team beitreten) */
  noOrg?: ReactNode;
}) {
  const { app } = useAppAuth();
  const { data, loading, error, reload } = useOrg();

  if (loading) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="page">
        <div className="error-box">{error}</div>
        <button className="btn ghost" onClick={reload}>
          {$t('rahmen.components.OrgContext.erneutVersuchen')}
        </button>
      </div>
    );
  }
  if (!data && noOrg) return <>{noOrg}</>;
  if (!data) {
    return (
      <div className="page">
        <div className="info-box">
          {$tj('rahmen.components.OrgContext.diesesKontoGehoertNoch', { w: ' ', name: app.name })}
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
