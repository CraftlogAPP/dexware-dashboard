import type { SupabaseClient } from '@supabase/supabase-js';
import {
  INSPECTION_INTERVAL_DAYS,
  INSPECTION_SHORT,
} from '../leiterdex/types';
import { LEITERDEX_VOR_ORT, leiterFristTage } from '../leiterdex/vorOrt';
import { buildIntervalDue, loadAll, loadDueMeta, mitNeuZuPruefen, neuZuPruefen, throwOnError, type DueUnit } from './shared';
import type { DueResult } from './types';

// LeiterDex: Prüfung hängt an der einzelnen Leiter (Sichtkontrolle 30 T /
// regelmäßige Prüfung 365 T oder die Frist, die der Betrieb eingestellt hat). Nur nicht-ausgesonderte Leitern an aktiven
// Standorten.
export async function leiterdexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Zeilen): Standorte, Objekte und die nötigen Prüfungen.
  const [sites, ladders, org] = await Promise.all([
    loadAll(sb, 'site', 'id, name, active'),
    loadAll(sb, 'ladder', 'id, site_id, name, retired'),
    sb.from('org').select('expert_interval_days').limit(1).maybeSingle(),
  ]);
  throwOnError(org.error);
  // Bis 23.12.2026 fest 365 Tage: Betriebe mit eigener Frist sahen auf der Startseite andere Fälligkeiten als in der App
  const intervals = { ...INSPECTION_INTERVAL_DAYS, expert: leiterFristTage(org.data) };

  const activeSiteIds = new Set(
    sites.filter((s) => s.active).map((s) => s.id),
  );
  const siteName = new Map(sites.map((s) => [s.id, s.name as string]));

  const units: DueUnit[] = ladders
    .filter((l) => !l.retired && activeSiteIds.has(l.site_id))
    .map((l) => ({ id: l.id, label: l.name, context: siteName.get(l.site_id) }));

  const meta = await loadDueMeta(sb, 'ladder_id', units.map((u) => u.id), intervals);

  const route = '/app/leiterdex';
  return mitNeuZuPruefen(
    await neuZuPruefen(sb, LEITERDEX_VOR_ORT, units, meta),
    buildIntervalDue(units, meta, intervals, INSPECTION_SHORT, route),
    LEITERDEX_VOR_ORT.dueKind,
    route,
  );
}
