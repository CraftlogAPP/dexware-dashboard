import type { SupabaseClient } from '@supabase/supabase-js';
import { fmtDate } from '../lib/format';
import { dueStatusText, licenseDue, mitLetzterUvv, uvvDue, UVV_STAND_COLS, type DueInfo, type UvvStand } from '../kfzdex/due';
import type { Driver, Vehicle } from '../kfzdex/types';
import { loadAll } from './shared';
import type { DueItem, DueResult } from './types';

const STATE_LABEL: Record<DueInfo['status'], string> = {
  ok: '',
  soon: 'bald fällig',
  overdue: 'überfällig',
  missing: 'noch nie geprüft',
  befund: '', // steht mit Datum in der Zeile selbst
};

function sortKey(due: DueInfo): number {
  if (due.status === 'befund') return Infinity; // durchgefallene Fahrzeuge ganz oben
  if (due.status === 'missing') return Number.MAX_SAFE_INTEGER;
  return -(due.days ?? 0); // je überfälliger (days negativ), desto höher
}

// KfzDex: UVV-Prüfung je Fahrzeug (12 Monate) + Führerscheinkontrolle je aktivem
// Fahrer (Intervall am Fahrer). Fällig = überfällig / bald fällig / noch nie / bei der letzten UVV-Prüfung durchgefallen.
export async function kfzdexDue(sb: SupabaseClient): Promise<DueResult> {
  // Vollständig (auch über 1.000 Fahrzeuge/Fahrer).
  const [fahrzeuge, pruefungen, drivers] = await Promise.all([
    loadAll<Vehicle>(sb, 'vehicle', 'id, plate, name, type, last_uvv'),
    loadAll<UvvStand>(sb, 'uvv_inspection', UVV_STAND_COLS),
    loadAll<Driver>(sb, 'driver', 'id, name, active, last_check, check_interval_months'),
  ]);

  const scored: (DueItem & { sort: number })[] = [];

  for (const v of mitLetzterUvv(fahrzeuge, pruefungen)) {
    const due = uvvDue(v);
    if (due.status === 'ok') continue;
    scored.push({
      id: `veh:${v.id}`,
      label: v.plate,
      sublabel: due.befund
        ? `UVV: ${dueStatusText(due)} · ${fmtDate(due.befund.date)}`
        : `UVV ${STATE_LABEL[due.status]}${due.dueDate ? ` (fällig ${fmtDate(due.dueDate.toISOString())})` : ''}`,
      route: '/app/kfzdex',
      sort: sortKey(due),
    });
  }

  for (const d of drivers) {
    if (!d.active) continue;
    const due = licenseDue(d);
    if (due.status === 'ok') continue;
    scored.push({
      id: `drv:${d.id}`,
      label: d.name,
      sublabel: `Führerscheinkontrolle ${STATE_LABEL[due.status]}${due.dueDate ? ` (fällig ${fmtDate(due.dueDate.toISOString())})` : ''}`,
      route: '/app/kfzdex',
      sort: sortKey(due),
    });
  }

  scored.sort((a, b) => (a.sort === b.sort ? 0 : b.sort - a.sort)); // Infinity − Infinity wäre NaN
  const items = scored.map(({ sort: _sort, ...item }) => item);
  return { count: items.length, items };
}
