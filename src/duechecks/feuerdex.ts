import type { SupabaseClient } from '@supabase/supabase-js';
import {
  expertIntervalDays,
  INSPECTION_INTERVAL_DAYS,
  INSPECTION_SHORT,
} from '../feuerdex/types';
import { buildIntervalDue, loadAll, loadDueMeta, mitNeuZuPruefen, neuZuPruefen, throwOnError, type DueUnit } from './shared';
import { FEUERDEX_VOR_ORT } from '../feuerdex/vorOrt';
import type { DueResult } from './types';

// FeuerDex: Prüfung hängt am einzelnen Feuerlöscher (Sichtkontrolle 90 T /
// Sachkundigen-Prüfung 730 T, in der Schweiz vorsichtshalber ebenso).
// Nur nicht-ausgesonderte Löscher an aktiven Standorten.
// Alles vollständig (auch über 1.000 Zeilen): Standorte, Löscher und die nötigen Prüfungen.
export async function feuerdexDue(sb: SupabaseClient): Promise<DueResult> {
  const [sites, extinguishers, org] = await Promise.all([
    loadAll(sb, 'site', 'id, name, active'),
    loadAll(sb, 'extinguisher', 'id, site_id, name, retired'),
    sb.from('org').select('land').limit(1).maybeSingle(),
  ]);
  throwOnError(org.error);
  const intervals = {
    ...INSPECTION_INTERVAL_DAYS,
    expert: expertIntervalDays(org.data?.land),
  };

  const activeSiteIds = new Set(sites.filter((s) => s.active).map((s) => s.id));
  const siteName = new Map(sites.map((s) => [s.id, s.name as string]));

  const units: DueUnit[] = extinguishers
    .filter((e) => !e.retired && activeSiteIds.has(e.site_id))
    .map((e) => ({ id: e.id, label: e.name, context: siteName.get(e.site_id) }));

  const meta = await loadDueMeta(sb, 'extinguisher_id', units.map((u) => u.id), intervals);

  const route = '/app/feuerdex';
  return mitNeuZuPruefen(
    await neuZuPruefen(sb, FEUERDEX_VOR_ORT, units, meta),
    buildIntervalDue(units, meta, intervals, INSPECTION_SHORT, route),
    FEUERDEX_VOR_ORT.dueKind,
    route,
  );
}
