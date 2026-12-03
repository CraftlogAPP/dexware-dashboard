// „Hand / Gerät / Fahrzeug abfragen“ des Betriebs für die Erfassung (erfassung.ts) — gleiche Bauart wie useStreumittel.ts:
// Grundlage ist die org-Abfrage des Betriebs-Kontexts (select('*') liest ausfuehrung_abfragen mit, sobald die Spalte da ist);
// ohne Betrieb (Beispieldaten) oder ohne Server-Update: null → nicht fragen.
// Neuer als der Betriebs-Kontext ist der Stand hier im Speicher: nach dem Speichern auf der Team-Seite
// (merkeAusfuehrungAbfragen) und nach dem stillen Nachladen beim Zurückkehren in den Außendienst-Tab
// (useAusfuehrungAbfragenNachladen — das Handy-Fenster bleibt oft tagelang offen). Bewusst NICHT über refresh() des
// Betriebs-Kontexts (ohne Netz stünde sonst „Betrieb anlegen“ da).
import { useEffect, useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useOrgOptional } from '../../components/OrgContext';
import { ausfuehrungAbfragenVon } from '../erfassung';

const stand = new Map<string, boolean>();
const hoerer = new Set<() => void>();
let version = 0;

function abonnieren(f: () => void): () => void {
  hoerer.add(f);
  return () => {
    hoerer.delete(f);
  };
}
const lesen = () => version;

/** Neuer Stand eines Betriebs (Antwort von set_ausfuehrung_abfragen bzw. stilles Nachladen) — alle Formulare ziehen mit. */
export function merkeAusfuehrungAbfragen(orgId: string, an: boolean): void {
  stand.set(orgId, an);
  version += 1;
  hoerer.forEach((f) => f());
}

/** Fragt der eigene Betrieb „Hand / Gerät / Fahrzeug“? null = Server-Update fehlt bzw. kein Betrieb (dann nie fragen). */
export function useAusfuehrungAbfragen(): boolean | null {
  const org = useOrgOptional()?.data?.org;
  useSyncExternalStore(abonnieren, lesen, lesen);
  const gemerkt = org?.id ? stand.get(org.id) : undefined;
  return gemerkt ?? ausfuehrungAbfragenVon(org);
}

/**
 * Außendienst: beim Zurückkehren in den Tab still nachladen (nur diese eine Spalte). Spalte fehlt, Netz weg oder Fehler →
 * der bisherige Stand bleibt, nie eine Fehlermeldung.
 */
export function useAusfuehrungAbfragenNachladen(client: SupabaseClient | null, orgId: string): void {
  useEffect(() => {
    if (!client) return;
    const laden = () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
      void Promise.resolve(client.from('org').select('ausfuehrung_abfragen').eq('id', orgId).maybeSingle()).then(
        ({ data, error }) => {
          if (error || !data) return;
          const an = ausfuehrungAbfragenVon(data);
          if (an !== null) merkeAusfuehrungAbfragen(orgId, an);
        },
        () => undefined,
      );
    };
    document.addEventListener('visibilitychange', laden);
    return () => document.removeEventListener('visibilitychange', laden);
  }, [client, orgId]);
}
