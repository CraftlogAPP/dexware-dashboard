import type { SupabaseClient } from '@supabase/supabase-js';
import {
  INSPECTION_INTERVAL_DAYS,
  INSPECTION_SHORT,
} from '../regaldex/types';
import { buildIntervalDue, loadAll, loadDueMeta, mitNeuZuPruefen, neuZuPruefen, type DueUnit, ladeLand, landTermin } from './shared';
import { REGALDEX_VOR_ORT } from '../regaldex/vorOrt';
import { RECHT } from '../regaldex/recht';
import type { DueResult } from './types';

// RegalDex: Inspektion je Lager (Sichtkontrolle 7 T / Experteninspektion 365 T).
// In Bulgarien alle 6 Monate (Land des Betriebs, regaldex/recht.ts). Nur aktive Lager.
export async function regaldexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Zeilen): alle Objekte und die nötigen Prüfungen.
  const [warehouses, land] = await Promise.all([loadAll(sb, 'warehouse', 'id, name, active'), ladeLand(sb)]);

  const units: DueUnit[] = warehouses
    .filter((w) => w.active)
    .map((w) => ({ id: w.id, label: w.name }));

  const meta = await loadDueMeta(sb, 'warehouse_id', units.map((u) => u.id), INSPECTION_INTERVAL_DAYS);

  const route = '/app/regaldex';
  return mitNeuZuPruefen(
    await neuZuPruefen(sb, REGALDEX_VOR_ORT, units, meta),
    buildIntervalDue(units, meta, INSPECTION_INTERVAL_DAYS, INSPECTION_SHORT, route, landTermin(RECHT, land)),
    REGALDEX_VOR_ORT.dueKind,
    route,
  );
}
