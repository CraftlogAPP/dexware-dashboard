import type { SupabaseClient } from '@supabase/supabase-js';
import { fmtDate } from '../lib/format';
import { geraeteStand, lastInspectionByDevice } from '../pruefdex/labels';
import { fetchAllOf, fetchLatestWindow } from '../lib/completeQueries';
import { throwOnError } from './shared';
import type { DueItem, DueResult } from './types';

// PrüfDex: je Gerät ein gespeichertes next_due_date. Fällig = zuletzt nicht bestanden (sofort, die Nachprüfung steht aus),
// überfällig (Datum < heute), noch nie geprüft (kein Datum, also jetzt fällig) oder bald fällig (≤ 1 Monat) — wie die Geräteliste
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

  // jüngste gültige Prüfung je Gerät, gleiche Abfrage wie die PrüfDex-Übersicht (api.ts fetchInspectionMeta)
  const aktiv = (devices.data ?? []).filter((d) => d.retired !== true);
  const meta = await fetchLatestWindow<{ device_id: string; result: 'passed' | 'failed'; canceled: boolean }>({
    sb,
    table: 'inspection',
    cols: 'id, device_id, inspected_at, result, created_at, canceled',
    dateCol: 'inspected_at',
    dateOnly: true,
    tieCols: ['created_at'],
    unitCol: 'device_id',
    units: aktiv.map((d) => d.id as string),
    windowDays: 2 * 365 + 31,
    canceled: true,
  });
  throwOnError(meta.error);
  const letzte = lastInspectionByDevice(meta.data.filter((i) => !i.canceled));

  const custName = new Map((customers.data ?? []).map((c) => [c.id, c.name as string]));

  const scored: (DueItem & { sort: number })[] = [];
  for (const d of aktiv) {
    const status = geraeteStand(d.next_due_date, letzte.get(d.id)?.result);
    if (status === 'ok') continue;
    const cust = d.customer_id ? custName.get(d.customer_id) : null;
    const text =
      status === 'failed' ? 'nicht bestanden, Nachprüfung nötig' : status === 'none' ? 'noch nie geprüft' : `Prüfung ${status === 'overdue' ? 'überfällig' : 'bald fällig'} (${fmtDate(d.next_due_date)})`;
    scored.push({
      id: d.id,
      label: d.name,
      sublabel: `${cust ? `${cust} — ` : ''}${text}`,
      route: '/app/pruefdex',
      // nicht bestanden vor überfällig vor nie geprüft vor bald fällig, innerhalb dessen frühestes Datum zuerst
      sort: status === 'failed' ? 4e13 : status === 'none' ? 1.5e13 : (status === 'overdue' ? 3e13 : 1e13) - new Date(d.next_due_date + 'T00:00:00').getTime(),
    });
  }
  scored.sort((a, b) => b.sort - a.sort);
  const items = scored.map(({ sort: _sort, ...item }) => item);
  return { count: items.length, items };
}
