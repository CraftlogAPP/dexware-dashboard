// Domain-Typen des WinterDex-Supabase-Schemas (Spiegel von mobile/src/types.ts)
// Org/Role/Member sind suite-weit identisch und leben in src/lib/orgApi.ts.

import type { Org } from '../lib/orgApi';
import { gebiet, sprachTag } from '../i18n/index.ts';
import { rechtsGebietFuer, rechtTextFuer, type RechtOrt } from './rechtBetrieb';
import { $t, $deutsch, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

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
  get DE() { return $t('wd.types.richtwertDieGenauenZeiten'); },
  get AT() { return $t('wd.types.t93StvoGehsteigeIm'); },
  get CH() { return $t('wd.types.kantonalBzwKommunalGeregelt'); },
};

/** Vorschlag für Länder ohne eigene Räumzeiten — wie DUTY_NEUTRAL in der App (kein Rechtsanspruch, nur ein Startwert). */
export const DUTY_NEUTRAL: Required<DutyTimes> = { mo_fr: '07:00-20:00', sa: '07:00-20:00', so: '08:00-20:00' };

const dachLand = (land: unknown): land is Land => land === 'DE' || land === 'AT' || land === 'CH';

/** Räumzeiten-Vorschlag je Land wie die App (dutyDefaults): DE/AT/CH wie bisher, alle anderen der neutrale Vorschlag. */
export function dutyVorgabe(land: string | null | undefined): Required<DutyTimes> {
  return dachLand(land) ? DUTY_DEFAULTS[land] : DUTY_NEUTRAL;
}

/** Hinweis zur Vorbelegung wie die App (dutyHinweis): DE/AT/CH wie bisher, sonst neutral ohne Paragrafen. */
export function dutyHinweis(land: string | null | undefined): string {
  return dachLand(land) ? DUTY_HINTS[land] : $t('wd.types.vorschlagBitteDieZeiten');
}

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
  /** Verfahren des DWD: in Deutschland 'ICON-D2', außerhalb von DE/AT/CH 'ICON-EU', 'ICON' …; nennungen nur dort (wetterQuelle.ts) */
  modell?: string | null;
  nennungen?: string[] | null;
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
export const AUSFUEHRUNG_LABELS: Record<Ausfuehrung, string> = { get hand() { return $t('wd.types.hand'); }, get geraet() { return $t('wd.types.geraet'); }, get fahrzeug() { return $t('wd.types.fahrzeug'); } };
/** Hilfszeile unter der Auswahl (gleicher Text wie in der App) */
const $AUSFUEHRUNG_HILFE = () => $t('wd.types.geraetZBSchneefraese');
export let AUSFUEHRUNG_HILFE = $AUSFUEHRUNG_HILFE();
$modulText(() => (AUSFUEHRUNG_HILFE = $AUSFUEHRUNG_HILFE()));
/** Nur die drei bekannten Werte — alles andere = nicht angegeben. */
export const leseAusfuehrung = (v: unknown): Ausfuehrung | null =>
  typeof v === 'string' && (AUSFUEHRUNGEN as string[]).includes(v) ? (v as Ausfuehrung) : null;
/** „Hand“ / „Gerät“ / „Fahrzeug“ / '' */
export const ausfuehrungText = (v: unknown): string => {
  const a = leseAusfuehrung(v);
  return a ? AUSFUEHRUNG_LABELS[a] : '';
};
/** Kennt die Datenbank die Spalte nicht, geht die Angabe in die Notiz (wie die App). */
export const ausfuehrungNotiz = (a: Ausfuehrung) => $deutsch(() => $t('wd.types.ausfuehrung', { w: AUSFUEHRUNG_LABELS[a] }));

/**
 * Zustand vor Ort (operation.zustand / route_run.zustand, NACHTRAG-BEWEISKRAFT-2026-12-11): Beobachtung der ausführenden
 * Person auf der Fläche, ein Tipp in der App, optional. Werte wie in der App (mobile/src/types.ts) und der Prüfregel
 * operation_beweis_check; ab Prüfcode-Schema 2 Teil des Prüfcodes.
 */
export type Zustand = 'trocken' | 'nass' | 'glaette' | 'schnee' | 'eisregen';
export const ZUSTAENDE: Zustand[] = ['trocken', 'nass', 'glaette', 'schnee', 'eisregen'];
export const ZUSTAND_LABELS: Record<Zustand, string> = { get trocken() { return $t('wd.types.trocken'); }, get nass() { return $t('wd.types.nass'); }, get glaette() { return $t('wd.types.reifGlaette'); }, get schnee() { return $t('wd.types.schnee'); }, get eisregen() { return $t('wd.types.eisregen'); } };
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
  get cleared() { return $t('wd.types.geraeumt'); },
  get gritted() { return $t('wd.types.gestreut'); },
  get cleared_gritted() { return $t('wd.types.geraeumtGestreut'); },
  get checked_no_action() { return $t('wd.types.kontrolliertKeineMassnahmeNoetig'); },
};

export const LAND_LABELS: Record<Org['land'], string> = {
  get DE() { return $t('wd.types.deutschland'); },
  get AT() { return $t('wd.types.oesterreich'); },
  get CH() { return $t('wd.types.schweiz'); },
};

/** Name eines Landes: DE/AT/CH wie bisher (LAND_LABELS), andere über Intl in der Sprache der Oberfläche (sonst der Code). */
export function landLabel(land: string): string {
  if (dachLand(land)) return LAND_LABELS[land];
  try {
    return new Intl.DisplayNames([gebiet('de-DE')], { type: 'region' }).of(land) ?? land;
  } catch {
    return land;
  }
}

// Rechtlicher Rahmen je Land (Rechts-Check 09.12.2026 H3/H4) — wortgleich mit der App (mobile/src/pdf/report.ts LEGAL_BASIS,
// Zweig fix/recht-2026-12-09). Nachweis, Schadenfall-Akte und Winterdienst-Plan nehmen immer das Land des Betriebs.
// Allgemeiner Hinweis, passt auf jede Fläche; keine Aussage zur Beweislast.
export const LEGAL_BASIS: Record<Org['land'], string> = {
  get DE() { return $t('wd.types.rechtlicherRahmenAllgemeinerHinw'); },
  get AT() { return $t('wd.types.rechtlicherRahmenAllgemeinerHinw2'); },
  get CH() { return $t('wd.types.rechtlicherRahmenAllgemeinerHinw3'); },
};

/**
 * Rechtlicher Rahmen im Nachweis (wie die App, pdf/report.ts rechtsBasis): Gebiet = Land des Betriebs (DE/AT/CH, wie
 * bisher) bzw. Land/Region des Orts (Objekt, erster Punkt der Fahrt). DE/AT/CH ohne eigenen Text in der Sprache →
 * LEGAL_BASIS, genau wie bisher; sonst „Rechtlicher Rahmen (…):“ + der Text der Recherche (Kopie der App in
 * rechtBetrieb.ts/appRecht) bzw. der neutrale Satz. Nie erfundenes Recht.
 */
export function rechtsBasis(land: string | null | undefined, ort?: RechtOrt): string {
  const gebiet = rechtsGebietFuer(String(land ?? '').toUpperCase(), ort);
  const text = rechtTextFuer(gebiet, sprachTag());
  if (text === null && (gebiet === 'DE' || gebiet === 'AT' || gebiet === 'CH')) return LEGAL_BASIS[gebiet];
  return [$t('wd.types.rechtlicherRahmenAllgemeinerHinw4'), text ?? ''].join(' ');
}
