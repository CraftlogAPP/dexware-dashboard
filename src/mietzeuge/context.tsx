// Mietzeuge Web — gemeinsamer Zustand des Bereichs: geladene Mietakte, gewählte Wohnung.
import { createContext, useContext } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import type { Akte } from './lib/akte';
import type { Flat, Land } from './types';

export interface MzValue {
  app: AppConfig;
  client: SupabaseClient;
  akte: Akte;
  /** Wohnungen, sortiert wie die App (aktuelle zuerst, Beispiel zuletzt) */
  flats: Flat[];
  /** gewählte Wohnung (null = noch keine angelegt) */
  flat: Flat | null;
  setFlatId: (id: string) => void;
  /** Land der Wohnung (Fristen/Texte), sonst der Mietakte */
  land: Land;
  base: string;
  refresh: () => void;
}

const Ctx = createContext<MzValue | null>(null);
export const MzProvider = Ctx.Provider;

export function useMz(): MzValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMz außerhalb des Mietzeuge-Bereichs');
  return v;
}
