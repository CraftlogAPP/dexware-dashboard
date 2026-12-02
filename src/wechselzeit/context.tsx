// Wechselzeit Web — gemeinsamer Zustand des Bereichs: Familie (alle Tabellen), ich, Eltern, Kinder, Familie Pro, Schalter
// (Gratis-Ausgaben) und — nur für Bezugspersonen — ihre Lese-Daten.
import { createContext, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import type { Child, DB, Member, Slot } from './types';
import type { Parent, ProStand } from './lib/web';
import type { BezugDaten, Grenzen } from './lib/proGrenzen';

export interface WzValue {
  app: AppConfig;
  client: SupabaseClient;
  userId: string;
  db: DB;
  me: Member;
  parents: Record<Slot, Parent>;
  kids: Child[];
  alone: boolean;
  /** Familie Pro laut Server (null = gerade nicht prüfbar → gesperrt anzeigen) */
  pro: ProStand;
  /** Basis-Adresse des Bereichs (/app/wechselzeit) */
  base: string;
  /** still neu laden (nach eigener Änderung oder Realtime) */
  refresh: () => void;
  /** Pro neu fragen (z. B. nach dem Kauf in der App) */
  refreshPro: () => void;
  /** Schalter vom Server (pro_grenzen, Familie Pro neu) — ohne Server-Nachtrag GRENZEN_AUS (wie bisher) */
  grenzen: Grenzen;
  /** Nur Bezugspersonen (Lesezugang): ihre Daten — dann gibt es nur Plan und Termine, nichts zu ändern. Eltern: null */
  bezug: BezugDaten | null;
}

const Ctx = createContext<WzValue | null>(null);
export const WzProvider = Ctx.Provider;

export function useWz(): WzValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWz außerhalb des Wechselzeit-Bereichs');
  return v;
}
