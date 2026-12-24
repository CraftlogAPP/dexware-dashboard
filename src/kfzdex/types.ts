// KfzDex-Zeilentypen (PostgREST liefert snake_case) + Labels.
// Quelle: KfzDex/supabase/migrations/0001_init.sql und src/lib/labels.ts der App.

import { $t } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

export type VehicleType =
  | 'pkw'
  | 'transporter'
  | 'lkw'
  | 'anhaenger'
  | 'stapler'
  | 'sonstig';

export interface Vehicle {
  id: string;
  org_id: string;
  plate: string;
  name: string | null;
  type: VehicleType;
  first_registration: string | null;
  /** Letzte bestandene UVV-Prüfung (YYYY-MM-DD); UVV gilt 12 Monate. */
  last_uvv: string | null;
  /** Keine Spalte: die jüngste UVV-Prüfung, egal mit welchem Ergebnis (mitLetzterUvv in due.ts). Fehlt = noch keine. */
  uvv_letzte?: LetzteUvv;
  created_at: string;
  updated_at: string;
}

export interface Driver {
  id: string;
  org_id: string;
  name: string;
  license_classes: string | null;
  /** Kontroll-Intervall in Monaten (üblich: 6). */
  check_interval_months: number;
  last_check: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type UvvResult = 'bestanden' | 'maengel' | 'nicht_bestanden';

export interface LetzteUvv {
  date: string;
  result: UvvResult;
  created_at: string;
  /** Vor Ort erfasst, wartet noch auf die Übertragung */
  pending?: boolean;
}

export interface UvvInspection {
  id: string;
  org_id: string;
  vehicle_id: string;
  date: string;
  inspector: string;
  result: UvvResult;
  defects: string | null;
  /** Checklisten-Stand: Punkt-ID -> ok? */
  checklist: Record<string, boolean>;
  created_at: string;
}

export interface LicenseCheck {
  id: string;
  org_id: string;
  driver_id: string;
  date: string;
  checked_by: string;
  /** Foto-Nachweis liegt nur lokal auf dem kontrollierenden Gerät. */
  photo_uri: string | null;
  created_at: string;
}

/** UVV-Prüfung, wie sie die Excel-Liste lädt (ohne org_id). */
export type UvvExportRow = Pick<UvvInspection, 'id' | 'vehicle_id' | 'date' | 'inspector' | 'result' | 'defects' | 'checklist' | 'created_at'>;

/** Führerscheinkontrolle, wie sie die Excel-Liste lädt — bewusst OHNE photo_uri (Foto bleibt auf dem Gerät). */
export type LicenseExportRow = Pick<LicenseCheck, 'id' | 'driver_id' | 'date' | 'checked_by' | 'created_at'>;

export interface OrgMember {
  id: string;
  org_id: string;
  user_id: string;
  role: 'owner' | 'member';
  /** Verwalter (KfzDex-Nachtrag 13.11.2026) — fehlt ohne Nachtrag. */
  is_admin?: boolean;
  created_at: string;
}

export const VEHICLE_TYPE_LABEL: Record<VehicleType, string> = {
  get pkw() { return $t('kd.types.pkw'); },
  get transporter() { return $t('kd.types.transporter'); },
  get lkw() { return $t('kd.types.lkw'); },
  get anhaenger() { return $t('kd.types.anhaenger'); },
  get stapler() { return $t('kd.types.stapler'); },
  get sonstig() { return $t('kd.types.sonstiges'); },
};

export const UVV_RESULT_LABEL: Record<UvvResult, string> = {
  get bestanden() { return $t('kd.types.bestanden'); },
  get maengel() { return $t('kd.types.maengelFestgestellt'); },
  get nicht_bestanden() { return $t('kd.types.nichtBestanden'); },
};

/** Prüfpunkte der UVV-Sicht- und Funktionsprüfung (identisch zur App). */
export const CHECK_ITEMS: { id: string; label: string }[] = [
  { id: 'bremsen', get label() { return $t('kd.types.bremsenBetriebsFeststellbremse'); } },
  { id: 'beleuchtung', get label() { return $t('kd.types.beleuchtungBlinker'); } },
  { id: 'reifen', get label() { return $t('kd.types.reifenRaederProfilSchaeden'); } },
  { id: 'lenkung', get label() { return $t('kd.types.lenkung'); } },
  { id: 'sicht', get label() { return $t('kd.types.spiegelScheibenScheibenwischer'); } },
  { id: 'warn', get label() { return $t('kd.types.hupeWarneinrichtungen'); } },
  { id: 'gurte', get label() { return $t('kd.types.sicherheitsgurte'); } },
  { id: 'fluessigkeiten', get label() { return $t('kd.types.fluessigkeitsstaendeLeckagen'); } },
  { id: 'aufbau', get label() { return $t('kd.types.aufbauLadungssicherungAnhaengerk'); } },
  { id: 'ausruestung', get label() { return $t('kd.types.verbandkastenWarndreieckWarnwest'); } },
];

/** Checklisten-Kurzfassung: "10/10 i. O." bzw. Liste der beanstandeten Punkte (UVV-Historie + Excel-Liste). */
export function checklistSummary(checklist: Record<string, boolean> | null | undefined): string {
  const entries = Object.entries(checklist ?? {});
  if (entries.length === 0) return '—';
  const failed = entries.filter(([, ok]) => !ok).map(([id]) => id);
  const okCount = entries.length - failed.length;
  if (failed.length === 0) return $t('kd.types.iO', { ok: okCount, alle: entries.length });
  const labels = failed.map(
    (id) => CHECK_ITEMS.find((c) => c.id === id)?.label ?? id,
  );
  return $t('kd.types.iOBeanstandet', { ok: okCount, alle: entries.length, punkte: labels.join(', ') });
}
