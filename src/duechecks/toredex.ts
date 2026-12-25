import type { SupabaseClient } from '@supabase/supabase-js';
import { INSPECTION_INTERVAL_DAYS, INSPECTION_SHORT } from '../toredex/types';
import { buildIntervalDue, loadAll, loadDueMeta, mitNeuZuPruefen, neuZuPruefen, type DueUnit, ladeLand, landTermin } from './shared';
import { TOREDEX_VOR_ORT } from '../toredex/vorOrt';
import { RECHT } from '../toredex/recht';
import type { DueResult } from './types';

// ToreDex: Prüfung hängt am einzelnen Tor (Sichtkontrolle 30 T /
// Sachkundigen-Prüfung 365 T, ASR A1.7). In Frankreich kraftbetätigte Tore
// alle 6 Monate (Land des Betriebs und Antrieb des Tors, toredex/recht.ts).
// Nur nicht-stillgelegte Tore an aktiven Objekten.
export async function toredexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Zeilen): Standorte, Objekte und die nötigen Prüfungen.
  const [sites, gates, land] = await Promise.all([
    loadAll(sb, 'site', 'id, name, active'),
    loadAll(sb, 'gate', 'id, site_id, name, drive_type, retired'),
    ladeLand(sb),
  ]);

  const activeSiteIds = new Set(
    sites.filter((s) => s.active).map((s) => s.id),
  );
  const siteName = new Map(sites.map((s) => [s.id, s.name as string]));

  const units: DueUnit[] = gates
    .filter((g) => !g.retired && activeSiteIds.has(g.site_id))
    .map((g) => ({ id: g.id, label: g.name, context: siteName.get(g.site_id), art: g.drive_type }));

  const meta = await loadDueMeta(sb, 'gate_id', units.map((u) => u.id), INSPECTION_INTERVAL_DAYS);

  const route = '/app/toredex';
  return mitNeuZuPruefen(
    await neuZuPruefen(sb, TOREDEX_VOR_ORT, units, meta),
    buildIntervalDue(units, meta, INSPECTION_INTERVAL_DAYS, INSPECTION_SHORT, route, landTermin(RECHT, land)),
    TOREDEX_VOR_ORT.dueKind,
    route,
  );
}
