import type { SupabaseClient } from '@supabase/supabase-js';
import {
  INSPECTION_INTERVAL_DAYS,
  INSPECTION_SHORT,
} from '../geruestdex/types';
import { buildIntervalDue, loadAll, loadDueMeta, mitNeuZuPruefen, neuZuPruefen, type DueUnit, type NeuGrund, ladeLand, landTermin } from './shared';
import { GERUESTDEX_VOR_ORT } from '../geruestdex/vorOrt';
import { neuSeitPruefung } from '../pruefen/due';
import { RECHT } from '../geruestdex/recht';
import type { DueResult } from './types';

// GerüstDex: Prüfung hängt an der Baustelle (Inaugenscheinnahme arbeitstäglich
// 1 T / Prüfung durch befähigte Person 30 T, in Großbritannien, Irland und
// Finnland alle 7 Tage — geruestdex/recht.ts). Nur aktive Baustellen.
export async function geruestdexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Zeilen): alle Objekte und die nötigen Prüfungen.
  const [sites, scaffolds, land] = await Promise.all([
    loadAll(sb, 'site', 'id, name, active'),
    loadAll(sb, 'scaffold', 'id, site_id, retired, created_at'),
    ladeLand(sb),
  ]);

  const units: DueUnit[] = sites
    .filter((s) => s.active)
    .map((s) => ({ id: s.id, label: s.name }));

  const meta = await loadDueMeta(sb, 'site_id', units.map((u) => u.id), INSPECTION_INTERVAL_DAYS);

  const route = '/app/geruestdex';
  // Gerüste, die erst nach der letzten Fachprüfung angelegt wurden, waren noch nicht dabei (wie „Neu zu prüfen“ in der Übersicht)
  const fachpruefung = new Map<string, string>();
  for (const i of meta) {
    if (i.canceled || i.type !== GERUESTDEX_VOR_ORT.dueKind) continue;
    if (Date.parse(i.startedAt) > Date.parse(fachpruefung.get(i.unitId) ?? '1970-01-01')) fachpruefung.set(i.unitId, i.startedAt);
  }
  const neue = neuSeitPruefung(
    scaffolds.map((s) => ({ id: s.id, siteId: s.site_id, retired: s.retired === true, createdAt: s.created_at })),
    fachpruefung,
  ).orte;
  return mitNeuZuPruefen(
    [
      ...(await neuZuPruefen(sb, GERUESTDEX_VOR_ORT, units, meta)),
      ...units.filter((u) => neue.has(u.id)).map((teil): NeuGrund => ({ teil, art: 'neues-geruest', grund: GERUESTDEX_VOR_ORT.neuSeit!.ort })),
    ],
    buildIntervalDue(units, meta, INSPECTION_INTERVAL_DAYS, INSPECTION_SHORT, route, landTermin(RECHT, land)),
    GERUESTDEX_VOR_ORT.dueKind,
    route,
  );
}
