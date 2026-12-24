import type { SupabaseClient } from '@supabase/supabase-js';
import { fmtDate } from '../lib/format';
import { dueStatus } from '../pruefdex/labels';
import { fetchAllOf } from '../lib/completeQueries';
import { throwOnError } from './shared';
import type { DueItem, DueResult } from './types';

// PrüfDex: je Gerät ein gespeichertes next_due_date. Fällig = überfällig
// (Datum < heute), noch nie geprüft (kein Datum, also jetzt fällig) oder bald fällig (≤ 1 Monat) — wie die Geräteliste
// unter „Vor Ort“, auch in dieser Reihenfolge. Nie geprüfte Geräte fehlten bis 24.12.2026, die Startseite sagte dann „Alles erledigt“.
// Ausgesonderte Geräte zählen nicht (Spalte retired seit DB-Update 2026-10-29;
// fehlt sie noch, wird ohne Filter gelesen).
// Vollständig (auch über 1.000 Geräte/Kunden), seitenweise mit id-Sortierung.
export async function pruefdexDue(sb: SupabaseClient): Promise<DueResult> {
  const base = 'id, name, next_due_date, customer_id';
  const allDevices = (cols: string) => fetchAllOf<Record<string, any>>(() => sb.from('device').select(cols));
  const [withRetired, customers] = await Promise.all([
    allDevices(`${base}, retired`),
    fetchAllOf<{ id: string; name: string }>(() => sb.from('customer').select('id, name')),
  ]);
  const devices = withRetired.error ? await allDevices(base) : withRetired;
  throwOnError(devices.error, customers.error);

  const custName = new Map((customers.data ?? []).map((c) => [c.id, c.name as string]));

  const scored: (DueItem & { sort: number })[] = [];
  for (const d of (devices.data ?? []) as Array<Record<string, any>>) {
    if (d.retired === true) continue;
    const status = dueStatus(d.next_due_date);
    if (status === 'ok') continue;
    const cust = d.customer_id ? custName.get(d.customer_id) : null;
    const text = status === 'none' ? 'noch nie geprüft' : `Prüfung ${status === 'overdue' ? 'überfällig' : 'bald fällig'} (${fmtDate(d.next_due_date)})`;
    scored.push({
      id: d.id,
      label: d.name,
      sublabel: `${cust ? `${cust} — ` : ''}${text}`,
      route: '/app/pruefdex',
      // überfällig vor nie geprüft vor bald fällig, innerhalb dessen frühestes Datum zuerst
      sort: status === 'none' ? 1.5e13 : (status === 'overdue' ? 3e13 : 1e13) - new Date(d.next_due_date + 'T00:00:00').getTime(),
    });
  }
  scored.sort((a, b) => b.sort - a.sort);
  const items = scored.map(({ sort: _sort, ...item }) => item);
  return { count: items.length, items };
}
