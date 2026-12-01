// TourDex-Übersicht: Kilometer wie die App zählen (AppContext.tsx monthlyStats): „geschäftlich“ = Geschäftlich + Arbeitsweg
// (absetzbar, so steht es auf dem App-Start: „… gesamt · … geschäftlich“), stornierte Fahrten zählen nirgends mit, auch
// nicht bei „unbestätigt“. Vorher zählte das Dashboard nur „Geschäftlich“ und stornierte Fahrten als unbestätigt — die
// Zahl passte nie zur App. Dazu der laufende Monat (Monat wie die App: lokale Zeit des Fahrtbeginns). Getestet in
// tests/tourdex-kennzahlen.test.mjs.
import type { TripSummary } from './types';

export interface FahrtKennzahlen {
  totalKm: number;
  /** Geschäftlich + Arbeitsweg — wie „geschäftlich“ in der App */
  geschaeftlichKm: number;
  arbeitswegKm: number;
  monatTotalKm: number;
  monatGeschaeftlichKm: number;
  unbestaetigt: TripSummary[];
}

/** Monat wie die App (utils/format.ts monthKey): lokale Zeit */
export function monatVon(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function fahrtKennzahlen(trips: TripSummary[], now: Date = new Date()): FahrtKennzahlen {
  const monat = monatVon(now.toISOString());
  const k: FahrtKennzahlen = { totalKm: 0, geschaeftlichKm: 0, arbeitswegKm: 0, monatTotalKm: 0, monatGeschaeftlichKm: 0, unbestaetigt: [] };
  for (const t of trips) {
    if (t.canceled) continue;
    if (!t.confirmed) k.unbestaetigt.push(t);
    const km = t.distance_km ?? 0;
    const absetzbar = t.category === 'business' || t.category === 'commute';
    const imMonat = monatVon(t.start_time) === monat;
    k.totalKm += km;
    if (imMonat) k.monatTotalKm += km;
    if (absetzbar) {
      k.geschaeftlichKm += km;
      if (imMonat) k.monatGeschaeftlichKm += km;
    }
    if (t.category === 'commute') k.arbeitswegKm += km;
  }
  return k;
}
