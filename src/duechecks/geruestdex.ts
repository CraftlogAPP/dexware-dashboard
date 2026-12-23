import type { SupabaseClient } from '@supabase/supabase-js';
import {
  INSPECTION_INTERVAL_DAYS,
  INSPECTION_SHORT,
} from '../geruestdex/types';
import { RECHT } from '../geruestdex/recht';
import { buildIntervalDue, ladeLand, landTermin, loadAll, loadDueMeta, type DueUnit } from './shared';
import type { DueResult } from './types';

// GerüstDex: Prüfung hängt an der Baustelle (Inaugenscheinnahme arbeitstäglich
// 1 T / Prüfung durch befähigte Person 30 T, in Großbritannien, Irland und
// Finnland alle 7 Tage — geruestdex/recht.ts). Nur aktive Baustellen.
export async function geruestdexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Zeilen): alle Objekte und die nötigen Prüfungen.
  const [sites, land] = await Promise.all([loadAll(sb, 'site', 'id, name, active'), ladeLand(sb)]);

  const units: DueUnit[] = sites
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, label: s.name }));

  const meta = await loadDueMeta(sb, 'site_id', units.map((u) => u.id), INSPECTION_INTERVAL_DAYS);

  return buildIntervalDue(
    units,
    meta,
    INSPECTION_INTERVAL_DAYS,
    INSPECTION_SHORT,
    '/app/geruestdex',
    landTermin(RECHT, land),
  );
}
