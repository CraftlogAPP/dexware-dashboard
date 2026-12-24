// Domain-Typen des TourDex-Cloud-Syncs. Modell wie CraftDex: EIN User = EIN
// Konto (kein Betrieb/Team). Alle Entities liegen in EINER Tabelle
// `sync_items` (user_id, collection, item_id, data jsonb, deleted) mit den
// Collections trips / vehicles / places. Trips enthalten im Blob optional
// `path` (GPS-Breadcrumbs, potenziell groß) — Listen selektieren deshalb nur
// skalare JSON-Felder, nie den ganzen Blob (siehe api.ts).

import { $t } from '../i18n/index.ts';
import '../i18n/de/td.ts';

export type TripCategory = 'business' | 'private' | 'commute';

// Labels wie in der App (mobile i18n)
export const CATEGORY_LABELS: Record<TripCategory, string> = {
  get business() { return $t('td.types.geschaeftlich'); },
  get private() { return $t('td.types.privat'); },
  get commute() { return $t('td.types.arbeitsweg'); },
};

export type VehicleType = 'car' | 'van' | 'motorcycle' | 'truck';

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  get car() { return $t('td.types.pkw'); },
  get van() { return $t('td.types.transporter'); },
  get motorcycle() { return $t('td.types.motorrad'); },
  get truck() { return $t('td.types.lkw'); },
};

export type PlaceType = 'home' | 'office' | 'client' | 'other';

export const PLACE_TYPE_LABELS: Record<PlaceType, string> = {
  get home() { return $t('td.types.zuhause'); },
  get office() { return $t('td.types.buero'); },
  get client() { return $t('td.types.kunde'); },
  get other() { return $t('td.types.sonstiges'); },
};

/** Schmale Fahrten-Zeile — nur skalare Felder aus dem data-jsonb. */
export interface TripSummary {
  id: string;
  updated_at: string;
  vehicle_id: string | null;
  start_time: string | null;
  end_time: string | null;
  start_address: string | null;
  end_address: string | null;
  distance_km: number | null;
  category: TripCategory | null;
  purpose: string | null;
  confirmed: boolean | null;
  manual: boolean | null;
  /** Bestätigte Fahrten werden nie gelöscht, sondern storniert (wie in der App). */
  canceled: boolean | null;
  cancel_reason: string | null;
  canceled_at: string | null;
  /** Echter Tachostand am Fahrtende, falls in der App eingetragen. */
  odometer_end_km: number | null;
  /** Nur im Fahrtenbuch-PDF geladen (fetchTripsForReport): Änderungsprotokoll wie in der App */
  edits?: TripEditEntry[] | null;
  /** Nur im Fahrtenbuch-PDF geladen: Pausen verbundener Fahrten (ISO-Zeiten) */
  pauses?: { from: string; to: string }[] | null;
}

/** Ein Eintrag im Änderungsprotokoll einer Fahrt (App: types TripEdit) */
export interface TripEditEntry {
  at: string;
  changes: { field: string; from?: string; to?: string }[];
}

// --- Volle Blobs (Shape wie mobile src/types) ---

export interface GeoPoint {
  latitude: number;
  longitude: number;
  address?: string;
  /** Unix epoch ms */
  timestamp?: number;
}

export interface AiSuggestion {
  category: TripCategory;
  /** 0..1 Modell-Konfidenz */
  confidence: number;
  reason: string;
  purpose?: string;
}

/** Voller Fahrt-Blob — nur im Detail laden (path kann groß sein). */
export interface TripData {
  id: string;
  vehicleId: string;
  startTime: string;
  endTime: string;
  start: GeoPoint;
  end: GeoPoint;
  distanceKm: number;
  category: TripCategory;
  purpose?: string;
  confirmed: boolean;
  aiSuggestion?: AiSuggestion;
  path?: GeoPoint[];
  manual: boolean;
  createdAt: string;
  canceled?: boolean;
  cancelReason?: string;
  canceledAt?: string;
}

export interface Vehicle {
  id: string;
  name: string;
  make?: string;
  model?: string;
  licensePlate?: string;
  type: VehicleType;
  initialOdometerKm?: number;
  isDefault: boolean;
  createdAt: string;
}

export interface SavedPlace {
  id: string;
  label: string;
  type: PlaceType;
  latitude: number;
  longitude: number;
  address?: string;
  defaultCategory?: TripCategory;
  createdAt: string;
}
