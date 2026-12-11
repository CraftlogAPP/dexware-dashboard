// Domain-Typen des WinterDex-Supabase-Schemas (Spiegel von mobile/src/types.ts)
// Org/Role/Member sind suite-weit identisch und leben in src/lib/orgApi.ts.

import type { Org } from '../lib/orgApi';

export interface DutyTimes {
  mo_fr?: string;
  sa?: string;
  so?: string;
}

export type Land = Org['land'];

/** Vorbelegung der Pflichtzeiten je Land — wie DUTY_DEFAULTS in der App (nur ein Startwert je Objekt). */
export const DUTY_DEFAULTS: Record<Land, Required<DutyTimes>> = {
  DE: { mo_fr: '07:00-20:00', sa: '07:00-20:00', so: '08:00-20:00' },
  AT: { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' },
  CH: { mo_fr: '07:00-21:00', sa: '07:00-21:00', so: '08:00-20:00' },
};

/** Hinweis zur Vorbelegung — wie DUTY_HINTS in der App. */
export const DUTY_HINTS: Record<Land, string> = {
  DE: 'Richtwert — die genauen Zeiten stehen in der Ortssatzung der Gemeinde.',
  AT: '§ 93 StVO: Gehsteige im Ortsgebiet 6–22 Uhr; andere Flächen laut Vertrag.',
  CH: 'Kantonal bzw. kommunal geregelt — Zeiten mit der Gemeinde abgleichen.',
};

export interface Property {
  id: string;
  org_id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  customer_name: string | null;
  customer_contact: string | null;
  areas: string | null;
  duty_times: DutyTimes;
  notes: string | null;
  active: boolean;
  created_at: string;
  /** Tour-Reihenfolge (teamweit); fehlt, solange NACHTRAG-GRATIS-NACH-ABLAUF nicht eingespielt ist */
  tour_pos?: number | null;
  /** Einsatz-Steuerung: zuständige Mitglieder (nur über RPC zustaendig_setzen änderbar; fehlt ohne Nachtrag) */
  zustaendig?: string[] | null;
}

export type OperationAction =
  | 'cleared'
  | 'gritted'
  | 'cleared_gritted'
  | 'checked_no_action';

export interface WeatherSnapshot {
  temp_c?: number;
  apparent_c?: number;
  precip_mm?: number;
  rain_mm?: number;
  snowfall_cm?: number;
  wind_kmh?: number;
  code?: number;
  today_min_c?: number;
  today_snowfall_cm?: number;
  today_precip_mm?: number;
  /** Herkunft: 'open-meteo' (alle bisherigen Datensätze) bzw. 'geosphere', 'dwd', 'meteoschweiz' oder Kombination mit '+' (wetterQuelle.ts) */
  source?: string;
  /** optional (Server ab Snapshot staatlich): fertiger Quellenvermerk für genau diesen Wert */
  quelle_text?: string | null;
  fetched_at?: string;
}

/** Einsatz OHNE photo_urls — die Spalte enthält Base64-Fotos und wird nur im Detail geladen. */
export interface Operation {
  id: string;
  org_id: string;
  property_id: string;
  started_at: string;
  ended_at: string | null;
  lat: number | null;
  lng: number | null;
  gps_accuracy_m: number | null;
  // Prüffester GPS-Nachweis (seit 04.11.2026; fehlt in älteren Datenbanken)
  gps_at?: string | null;
  gps_mocked?: boolean | null;
  end_lat?: number | null;
  end_lng?: number | null;
  end_accuracy_m?: number | null;
  end_gps_at?: string | null;
  end_mocked?: boolean | null;
  distance_m?: number | null;
  end_distance_m?: number | null;
  received_at?: string | null;
  entry_hash?: string | null;
  /** vom Server gesetzt (seit 21.11.2026): kein GPS-Beginn und Eingang mehr als 15 Min. nach dem Ende; fehlt in älteren Datenbanken */
  nachgetragen?: boolean | null;
  /** Hand, Gerät oder Fahrzeug (NACHTRAG-AUSFUEHRUNG-2026-12-03, seit 03.12.2026); null = nicht angegeben; fehlt in älteren Datenbanken */
  ausfuehrung?: Ausfuehrung | null;
  /** Zustand vor Ort (NACHTRAG-BEWEISKRAFT-2026-12-11): ein Tipp in der App, optional; null = nicht angegeben; fehlt in älteren Datenbanken */
  zustand?: Zustand | null;
  action: OperationAction;
  grit_material: string | null;
  grit_amount: string | null;
  weather: WeatherSnapshot | null;
  notes: string | null;
  performed_by: string | null;
  performer_name: string | null;
  canceled: boolean;
  cancel_reason: string | null;
  canceled_at: string | null;
  created_at: string;
}

export interface OperationWithPhotos extends Operation {
  photo_urls: string[];
  /** Zahl der gespeicherten Fotos (vor dem Signieren) — im Bericht wird die WIRKLICHE Zahl genannt, auch wenn ein Foto fehlt */
  photo_total?: number;
}

/**
 * Ausführung eines Objekt-Einsatzes — von Hand, mit einem Gerät (z. B. Schneefräse) oder einem Fahrzeug (z. B. Räumschild),
 * für die Abrechnung mit Zuschlag je Arbeitsmittel (eine Auswahl je Einsatz, optional). Werte wie in der App
 * (mobile/src/types.ts) und in der Prüfregel operation_ausfuehrung_check.
 */
export type Ausfuehrung = 'hand' | 'geraet' | 'fahrzeug';
export const AUSFUEHRUNGEN: Ausfuehrung[] = ['hand', 'geraet', 'fahrzeug'];
export const AUSFUEHRUNG_LABELS: Record<Ausfuehrung, string> = { hand: 'Hand', geraet: 'Gerät', fahrzeug: 'Fahrzeug' };
/** Hilfszeile unter der Auswahl (gleicher Text wie in der App) */
export const AUSFUEHRUNG_HILFE = 'Gerät = z. B. Schneefräse · Fahrzeug = z. B. Räumschild. Nacheinander Verschiedenes gemacht? Dann je einen Einsatz anlegen.';
/** Nur die drei bekannten Werte — alles andere = nicht angegeben. */
export const leseAusfuehrung = (v: unknown): Ausfuehrung | null =>
  typeof v === 'string' && (AUSFUEHRUNGEN as string[]).includes(v) ? (v as Ausfuehrung) : null;
/** „Hand“ / „Gerät“ / „Fahrzeug“ / '' */
export const ausfuehrungText = (v: unknown): string => {
  const a = leseAusfuehrung(v);
  return a ? AUSFUEHRUNG_LABELS[a] : '';
};
/** Kennt die Datenbank die Spalte nicht, geht die Angabe in die Notiz (wie die App). */
export const ausfuehrungNotiz = (a: Ausfuehrung) => `[Ausführung: ${AUSFUEHRUNG_LABELS[a]}]`;

/**
 * Zustand vor Ort (operation.zustand / route_run.zustand, NACHTRAG-BEWEISKRAFT-2026-12-11): Beobachtung der ausführenden
 * Person auf der Fläche, ein Tipp in der App, optional. Werte wie in der App (mobile/src/types.ts) und der Prüfregel
 * operation_beweis_check; ab Prüfcode-Schema 2 Teil des Prüfcodes.
 */
export type Zustand = 'trocken' | 'nass' | 'glaette' | 'schnee' | 'eisregen';
export const ZUSTAENDE: Zustand[] = ['trocken', 'nass', 'glaette', 'schnee', 'eisregen'];
export const ZUSTAND_LABELS: Record<Zustand, string> = { trocken: 'Trocken', nass: 'Nass', glaette: 'Reif/Glätte', schnee: 'Schnee', eisregen: 'Eisregen' };
export const leseZustand = (v: unknown): Zustand | null =>
  typeof v === 'string' && (ZUSTAENDE as string[]).includes(v) ? (v as Zustand) : null;
/** „Schnee“ / … / '' (nicht angegeben) */
export const zustandText = (v: unknown): string => {
  const z = leseZustand(v);
  return z ? ZUSTAND_LABELS[z] : '';
};
/** Öffentliche Prüfseite (ohne Anmeldung, nur Ja/Nein + Eckdaten, ohne Namen und Adresse) */
export const PRUEF_SEITE = 'winterdex.dexware.app/pruefen';

export const ACTION_LABELS: Record<OperationAction, string> = {
  cleared: 'Geräumt',
  gritted: 'Gestreut',
  cleared_gritted: 'Geräumt + gestreut',
  checked_no_action: 'Kontrolliert — keine Maßnahme nötig',
};

export const LAND_LABELS: Record<Org['land'], string> = {
  DE: 'Deutschland',
  AT: 'Österreich',
  CH: 'Schweiz',
};

// Rechtlicher Rahmen je Land (Rechts-Check 09.12.2026 H3/H4) — wortgleich mit der App (mobile/src/pdf/report.ts LEGAL_BASIS,
// Zweig fix/recht-2026-12-09). Nachweis, Schadenfall-Akte und Winterdienst-Plan nehmen immer das Land des Betriebs.
// Allgemeiner Hinweis, passt auf jede Fläche; keine Aussage zur Beweislast.
export const LEGAL_BASIS: Record<Org['land'], string> = {
  DE: 'Rechtlicher Rahmen (allgemeiner Hinweis, keine Rechtsauskunft): Verkehrssicherungspflicht (§ 823 BGB); Einzelheiten regeln Landesrecht, Satzung der Gemeinde und Verträge. Maßgeblich ist der Einzelfall.',
  AT: 'Rechtlicher Rahmen (allgemeiner Hinweis, keine Rechtsauskunft): Für Gehsteige und Gehwege im Ortsgebiet gilt § 93 StVO (6–22 Uhr, Einschränkung durch Verordnung möglich); für andere Flächen Vertrag bzw. § 1319a ABGB. Maßgeblich ist der Einzelfall.',
  CH: 'Rechtlicher Rahmen (allgemeiner Hinweis, keine Rechtsauskunft): Werkeigentümerhaftung (Art. 58 OR) bzw. Art. 41 OR, kantonale und kommunale Vorschriften, Verträge. Maßgeblich ist der Einzelfall.',
};
