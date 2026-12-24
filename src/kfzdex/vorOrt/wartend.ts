// „Vor Ort“ (KfzDex): der geladene Fuhrpark, ergänzt um das, was auf diesem Gerät noch auf die Übertragung wartet.
import { spaeter } from '../due';
import type { Driver, LetzteUvv, Vehicle } from '../types';
import type { Fleet } from './backend';
import type { Proof } from './queue';
import { dueBump, newerDay, type UvvRow } from './rows';

/**
 * Wartende Nachweise zählen für die Fristen schon mit (wie in der App): eine bestandene UVV bzw. eine Kontrolle zieht
 * das Datum am Fahrzeug bzw. Fahrer vor, bis der Server so weit ist; eine durchgefallene UVV macht das Fahrzeug sofort rot.
 */
export function withWaiting(fleet: Fleet, waiting: Proof[]): Fleet {
  if (waiting.length === 0) return fleet;
  const bumps = waiting.map((p) => dueBump(p.kind, p.row)).filter((b) => b !== null);
  const day = (table: 'vehicle' | 'driver', id: string, cur: string | null) =>
    bumps.filter((b) => b.table === table && b.id === id).reduce<string | null>((acc, b) => newerDay(acc, b.date), cur);
  const letzte = (v: Vehicle) =>
    waiting.reduce<LetzteUvv | undefined>((acc, p) => {
      const r = p.row as UvvRow;
      if (p.kind !== 'uvv' || r.vehicle_id !== v.id) return acc;
      const i: LetzteUvv = { date: r.date, result: r.result, created_at: p.createdAt, pending: true };
      return !acc || spaeter(i, acc) ? i : acc;
    }, v.uvv_letzte);
  return {
    vehicles: fleet.vehicles.map((v): Vehicle => ({ ...v, last_uvv: day('vehicle', v.id, v.last_uvv), uvv_letzte: letzte(v) })),
    drivers: fleet.drivers.map((d): Driver => ({ ...d, last_check: day('driver', d.id, d.last_check) })),
  };
}
