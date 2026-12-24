// Mietzeuge — Server-Zugriff der Web-Ansicht: NUR LESEN, über dieselben Tabellen wie der Abgleich der App
// (Mietzeuge/mobile/src/data/store.ts → pull: select * eq org_id; household.ts → membership/org). RLS lässt nur die eigene
// Mietakte durch. Keine Schreibwege, kein Kauf: Protokolle, Fotos (SHA-256), Unterschriften und Prüfcode entstehen in der
// App — die Beweiskette (Prüfsumme beim Aufnehmen, Server-Zeitstempel beim Prüfcode) bleibt so unangetastet.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '../lib/fetchAll';
import type { Akte } from './lib/akte';
import type { Land } from './types';

export const BUCKET = 'mietakte';

async function all<T>(sb: SupabaseClient, table: string, orgId: string, withDeleted = false): Promise<T[]> {
  const { data, error } = await fetchAllRows<T>((from, to) => {
    let q = sb.from(table).select('*').eq('org_id', orgId);
    if (!withDeleted) q = q.eq('deleted', false);
    return q.order('id').range(from, to);
  });
  if (error) throw new Error(error.message);
  return data;
}

/** Mietakte des angemeldeten Kontos; null = (noch) keine. */
export async function loadAkte(sb: SupabaseClient, userId: string): Promise<Akte | null> {
  const { data: mem, error: mErr } = await sb.from('membership').select('org_id, role').eq('user_id', userId).limit(1).maybeSingle();
  if (mErr) throw new Error(mErr.message);
  const m = mem as { org_id: string; role: 'owner' | 'member' } | null;
  if (!m?.org_id) return null;
  const { data: org, error: oErr } = await sb.from('org').select('id, name, land').eq('id', m.org_id).maybeSingle();
  if (oErr) throw new Error(oErr.message);
  if (!org) return null;
  const o = org as { id: string; name: string; land: Land | null };
  const [flats, rooms, protocols, items, readings, defects] = await Promise.all([
    all<Akte['flats'][number]>(sb, 'flat', o.id),
    all<Akte['rooms'][number]>(sb, 'room', o.id, true),
    all<Akte['protocols'][number]>(sb, 'protocol', o.id),
    all<Akte['items'][number]>(sb, 'item', o.id),
    all<Akte['readings'][number]>(sb, 'reading', o.id),
    all<Akte['defects'][number]>(sb, 'defect', o.id),
  ]);
  return {
    org: { id: o.id, name: o.name || 'Meine Mietakte', land: (o.land ?? 'DE') as Land },
    role: m.role === 'member' ? 'member' : 'owner',
    flats,
    rooms,
    protocols,
    items,
    readings,
    defects,
  };
}

/** Signierte Links (1 Stunde) für Fotos und Unterlagen der eigenen Mietakte (privater Bucket, Storage-RLS je Mietakte). */
export async function signedUrls(sb: SupabaseClient, paths: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const list = [...new Set(paths.filter(Boolean))];
  for (let i = 0; i < list.length; i += 100) {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(list.slice(i, i + 100), 3600);
    if (error) throw new Error('Die Fotos konnten nicht geladen werden. Bitte noch einmal versuchen.');
    for (const r of data ?? []) if (r.signedUrl && r.path) out[r.path] = r.signedUrl;
  }
  return out;
}
