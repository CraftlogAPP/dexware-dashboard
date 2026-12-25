// Domain-Typen des PrüfDex-Supabase-Schemas (Spiegel von mobile/src/types.ts +
// mobile/src/lib/dguv.ts, aber in DB-Schreibweise snake_case).
// Achtung: PrüfDex hat KEIN Invite-/Team-System. Das Land des Betriebs (org.land) gibt es erst seit dem 23.12.2026, bei älteren Betrieben ist es leer.

export type ProtectionClass = 'I' | 'II' | 'III';
export type InspectionResult = 'passed' | 'failed';

export interface Customer {
  id: string;
  org_id: string;
  name: string;
  address: string | null;
  contact: string | null;
  created_at: string;
}

// photo_url (Base64-Typenschild-Foto) wird im Dashboard bewusst nie geladen.
export interface Device {
  id: string;
  org_id: string;
  customer_id: string | null;
  qr_code: string | null;
  name: string;
  device_type: string | null;
  manufacturer: string | null;
  serial_number: string | null;
  protection_class: ProtectionClass | null;
  location_note: string | null;
  interval_months: number;
  next_due_date: string | null; // ISO 'YYYY-MM-DD'
  /** Ausgesondert statt gelöscht (ab Datenbank-Update 2026-10-29). */
  retired?: boolean | null;
  retired_at?: string | null;
  created_at: string;
}

export type VisualChecks = Record<string, boolean>;
export type Measurements = Record<string, string>;

// photo_urls (Base64-Beweisfotos) nur im Detail laden!
export interface Inspection {
  id: string;
  org_id: string;
  device_id: string;
  inspected_at: string; // ISO date
  inspector_name: string | null;
  visual_checks: VisualChecks;
  measurements: Measurements;
  result: InspectionResult;
  next_due_date: string | null;
  notes: string | null;
  /** Storno statt Löschen (ab Datenbank-Update 2026-10-29). */
  canceled?: boolean | null;
  cancel_reason?: string | null;
  canceled_at?: string | null;
  created_at: string;
}

export interface InspectionWithPhotos extends Inspection {
  photo_urls: string[];
}

export const RESULT_LABELS: Record<InspectionResult, string> = {
  passed: 'Bestanden',
  failed: 'Nicht bestanden',
};

// ---------------------------------------------------------------------------
// DGUV-V3 / DIN EN 50699 (VDE 0702) + DIN EN 50678 (VDE 0701) Prüfinhalte — identisch zur App (mobile lib/dguv.ts),
// damit die gespeicherten visual_checks/measurements-Keys aufgelöst werden.
// ---------------------------------------------------------------------------
export interface VisualCheckDef {
  key: string;
  label: string;
}

export const VISUAL_CHECKS: VisualCheckDef[] = [
  { key: 'gehaeuse', label: 'Gehäuse unbeschädigt' },
  { key: 'leitung', label: 'Anschlussleitung/Kabel unbeschädigt' },
  { key: 'stecker', label: 'Stecker unbeschädigt' },
  { key: 'zugentlastung', label: 'Zugentlastung wirksam' },
  { key: 'knickschutz', label: 'Knickschutz vorhanden' },
  { key: 'schalter', label: 'Schalter/Bedienelemente funktionsfähig' },
  { key: 'lueftung', label: 'Lüftungsöffnungen frei' },
  { key: 'ueberhitzung', label: 'Keine Überhitzungs-/Brandspuren' },
  { key: 'kennzeichnung', label: 'Kennzeichnung/Aufschriften lesbar' },
];

// Funktionsprüfung (Prüfrunde 21.12.2026, A6) — wortgleich zur App (mobile lib/dguv.ts): letzter Prüfschritt nach Sichtprüfung
// und Messungen, gespeichert im selben JSON-Feld visual_checks unter eigenem Schlüssel (kein SQL). Fehlt der Schlüssel
// (ältere Prüfungen), wird dazu nichts angezeigt. Bewusst NICHT in VISUAL_CHECKS (Zähler „9/9 i. O.“ bleibt).
export const FUNKTIONSPRUEFUNG: VisualCheckDef = {
  key: 'funktionspruefung',
  label: 'Gerät im Betrieb geprüft: arbeitet bestimmungsgemäß',
};

export interface MeasurementDef {
  key: string;
  label: string;
  unit: string;
  hint: string;
}

export const MEASUREMENTS: MeasurementDef[] = [
  {
    key: 'leitungslaenge',
    label: 'Leitungslänge',
    unit: 'm',
    hint: 'Optional — bei Leitungen über 5 m steigt der Grenzwert für den Schutzleiterwiderstand',
  },
  {
    key: 'schutzleiterwiderstand',
    label: 'Schutzleiterwiderstand',
    unit: 'Ω',
    hint: '≤ 0,3 Ω bis 5 m Leitung, je weitere 7,5 m + 0,1 Ω (max. 1 Ω) — nur Schutzklasse I; bei Leitungsquerschnitt über 1,5 mm² gelten strengere Werte (Bewertung durch die Elektrofachkraft)',
  },
  {
    key: 'isolationswiderstand',
    label: 'Isolationswiderstand',
    unit: 'MΩ',
    // Heizelemente: DGUV Information 203-070 (Ausgabe April 2026), Tabelle 2
    hint: '≥ 1,0 MΩ (SK I, mit Heizelementen ≥ 0,3 MΩ) · ≥ 2,0 MΩ (SK II) · ≥ 0,25 MΩ (SK III)',
  },
  {
    key: 'ableitstrom',
    label: 'Schutzleiter-/Ersatzableitstrom',
    unit: 'mA',
    hint: '≤ 3,5 mA (SK I) · Berührstrom ≤ 0,5 mA (SK II)',
  },
];

export const LEGAL_BASIS =
  'Grundlage: Prüfpflicht des Arbeitgebers (DGUV Vorschrift 3, BetrSichV) — Wiederholungsprüfung ortsveränderlicher elektrischer Betriebsmittel nach DIN EN 50699 (VDE 0702) / DIN EN 50678 (VDE 0701), Nachfolger der zurückgezogenen DIN VDE 0701-0702 — wie im PDF der App. Für Prüfungen nach deutschem Regelwerk (DGUV Vorschrift 3). In Österreich und der Schweiz gelten eigene Vorschriften (AT: ESV 2012; CH: VUV Art. 32b).';
