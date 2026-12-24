// Domain-Typen des FeuerDex-Supabase-Schemas (Spiegel von mobile/src/types.ts,
// aber in DB-Schreibweise snake_case). Org/Role/Member leben in src/lib/orgApi.ts.
// Rechtsgrundlage: ASR A2.2 (Maßnahmen gegen Brände — Ausstattung & Kontrolle)
// + DIN 14406-4 (Instandhaltung tragbarer Feuerlöscher durch Sachkundige,
// spätestens alle 2 Jahre) + BetrSichV (Druckbehälter: innere Prüfung 5 J,
// Festigkeitsprüfung 10 J) + DGUV Information 205-001.

import type { Org } from '../lib/orgApi';
import type { NeutraleTexte } from '../pruefen/landTexte.ts';

// ---------------------------------------------------------------------------
// Prüfarten nach ASR A2.2 / DIN 14406-4 / BetrSichV
// ---------------------------------------------------------------------------
export type InspectionType = 'visual' | 'expert';

export const INSPECTION_LABELS: Record<InspectionType, string> = {
  visual: 'Sichtkontrolle',
  expert: 'Sachkundigen-Prüfung (DIN 14406-4)',
};

export const INSPECTION_SHORT: Record<InspectionType, string> = {
  visual: 'Sichtkontrolle',
  expert: 'Sachkundigen-Prüfung',
};

/** Erklärung je Prüfart — wortgleich zur App (mobile/src/types.ts), erscheint beim Erfassen „Vor Ort“. */
export const INSPECTION_HINTS: Record<InspectionType, string> = {
  visual: 'Sicht- und Zustandskontrolle durch den Betreiber bzw. eine beauftragte Person: Standort, Zugänglichkeit, Plombe, Druckanzeige, äußerer Zustand. Eine eigene Sichtkontrolle ist empfohlen, eine feste Vorgabe dafür gibt es nicht — FeuerDex rechnet mit einem Vierteljahr, die Erinnerung (wöchentlich, montags) ist nur ein Anstoß.',
  expert: 'Instandhaltung durch einen Sachkundigen — die Frist legt der Arbeitgeber in der Gefährdungsbeurteilung fest; DIN 14406-4 nennt spätestens alle 2 Jahre (AT: § 13 AStV mindestens jedes zweite Kalenderjahr, längstens nach 27 Monaten; CH: nach Herstellerangaben). Zusätzlich gelten in Deutschland die Druckbehälter-Prüfungen der BetrSichV (innere Prüfung und Festigkeitsprüfung, Anhang 2 Abschnitt 4 Nr. 7.10): Die Fristen legt der Arbeitgeber fest, sie hängen von Prüfzuständigkeit und Bauart ab (mit Ausnahmen, z. B. für Aufladelöscher). FeuerDex dokumentiert Termin und Ergebnis.',
};

/** Empfohlenes Intervall in Tagen je Prüfart (Fälligkeits-Anzeige). */
export const INSPECTION_INTERVAL_DAYS: Record<InspectionType, number> = {
  visual: 90,
  expert: 730,
};

/** Außerhalb von Deutschland, Österreich und der Schweiz — wortgleich zu den neutralen Texten der App (pruefen/landTexte.ts). */
export const NEUTRAL: NeutraleTexte = {
  arten: {
    visual: {
      hint: 'Eigene Kontrolle durch den Betrieb oder eine beauftragte Person: Standort, Zugänglichkeit, Plombe, Druckanzeige, äußerer Zustand. Abstand in der App: {{abstand}}. Maßgeblich sind die örtlichen Vorschriften und die Angaben des Herstellers. Die Erinnerung (wöchentlich, montags) ist nur ein Anstoß.',
      tage: INSPECTION_INTERVAL_DAYS.visual,
    },
    expert: {
      label: 'Prüfung durch eine fachkundige Person',
      short: 'Fachprüfung',
      hint: 'Prüfung oder Wartung durch eine fachkundige Person oder eine Fachfirma. Wer sie machen darf und wie oft sie nötig ist, regeln die örtlichen Vorschriften und die Angaben des Herstellers. Abstand in der App: {{abstand}}. FeuerDex dokumentiert Termin und Ergebnis.',
      tage: INSPECTION_INTERVAL_DAYS.expert,
    },
  },
  punkte: {
    location: { hint: 'Löscher am vorgesehenen, gekennzeichneten Platz? Frei zugänglich, nicht zugestellt oder verhängt? Griff gut erreichbar?' },
    body: { hint: 'Korrosion, Dellen, Risse oder großflächige Lackschäden am Behälter? Beschädigte Druckbehälter nicht weiterverwenden — fachkundige Person hinzuziehen.' },
    badge: { label: 'Prüfaufkleber / Wartungsnachweis', hint: 'Aufkleber oder Nachweis der letzten Wartung vorhanden und lesbar? Nächster Termin nicht überschritten?' },
    pressure_dates: { label: 'Druckprüfung des Behälters', hint: 'Druckprüfung laut Aufkleber oder Nachweis nicht überfällig? Es gelten die örtlichen Vorschriften und die Angaben des Herstellers.' },
  },
  stufen: {
    amber: 'Einsatzbereitschaft nicht sichergestellt — Löscher der Benutzung entziehen, von einer fachkundigen Person instand setzen lassen und für die Übergangszeit gleichwertigen Ersatz bereitstellen.',
  },
  qualifikation: 'z. B. fachkundige Person oder Fachfirma',
};

/**
 * Sachkundigen-Intervall je Land (wie in der Mobile-App): DE/AT 2 Jahre
 * (DIN 14406-4 bzw. § 13 AStV), CH nach Herstellerangaben — gerechnet wird vorsichtshalber ebenfalls mit 2 Jahren.
 */
export function expertIntervalDays(_land: string | null | undefined): number {
  return 730;
}

// ---------------------------------------------------------------------------
// Checkliste der Feuerlöscher-Kontrolle (ASR A2.2 / DIN 14406-4 orientiert) —
// identisch zur App, damit die gespeicherten checklist-Keys aufgelöst werden.
// ---------------------------------------------------------------------------
export type CheckResult = 'ok' | 'defect' | 'na';

export interface ChecklistItem {
  id: string;
  label: string;
  /** Prüfhinweis wie in der App (beim Erfassen „Vor Ort“) */
  hint: string;
}

export const CHECKLIST: ChecklistItem[] = [
  { id: 'location', label: 'Standort & Zugänglichkeit', hint: 'Löscher am vorgesehenen, gekennzeichneten Platz? Frei zugänglich, nicht zugestellt oder verhängt? Griffhöhe 0,80–1,20 m?' },
  { id: 'mounting', label: 'Halterung / Befestigung', hint: 'Wandhalterung fest, Löscher sicher eingehängt und dennoch leicht zu entnehmen? Fahrbare Löscher standsicher?' },
  { id: 'signage', label: 'Beschilderung', hint: 'Brandschutzzeichen F001 „Feuerlöscher" vorhanden, sichtbar und ggf. langnachleuchtend? Standort auch aus der Entfernung erkennbar?' },
  { id: 'seal', label: 'Plombe / Sicherungsstift', hint: 'Plombe unversehrt, Sicherungsstift vorhanden? Fehlende Plombe deutet auf (Teil-)Entleerung hin — Löscher gilt als nicht einsatzbereit.' },
  { id: 'gauge', label: 'Druckanzeige', hint: 'Bei Dauerdrucklöschern mit Manometer: Zeiger im grünen Bereich? Zeiger im roten Bereich = Druckverlust, sofort instand setzen lassen.' },
  { id: 'body', label: 'Behälter / Gehäuse', hint: 'Korrosion, Dellen, Risse oder großflächige Lackschäden am Behälter? Beschädigte Druckbehälter nicht weiterverwenden — Sachkundigen hinzuziehen.' },
  { id: 'hose', label: 'Schlauch / Düse', hint: 'Schlauch rissfrei und nicht versprödet? Düse/Pistole frei, unbeschädigt, nicht verstopft?' },
  { id: 'valve', label: 'Armatur / Auslösehebel', hint: 'Ventil, Schlagknopf bzw. Auslösehebel unbeschädigt und nicht verbogen? Hebel nicht bereits betätigt?' },
  { id: 'label', label: 'Etikett / Bedienanleitung', hint: 'Typenschild und Bedienaufdruck vollständig lesbar? Brandklassen (A/B/C/D/F) und Löschmittelmenge erkennbar?' },
  { id: 'badge', label: 'Prüfplakette / Instandhaltungsnachweis', hint: 'Plakette des Sachkundigen vorhanden und lesbar? Letzte Instandhaltung nicht länger als 2 Jahre her (DIN 14406-4)?' },
  { id: 'pressure_dates', label: 'Druckprüffristen (BetrSichV)', hint: 'Innere Prüfung und Festigkeitsprüfung laut Plakette/Nachweis nicht überfällig (Fristen nach BetrSichV Anhang 2 Abschnitt 4 Nr. 7.10, je nach Prüfzuständigkeit und Bauart)?' },
  { id: 'cleanliness', label: 'Verschmutzung / Umgebung', hint: 'Löscher sauber und ablesbar? Keine aggressive Umgebung (Nässe, Chemikalien)? Bei Frostgefahr: frostsicheres Löschmittel bzw. geschützter Standort?' },
];

// ---------------------------------------------------------------------------
// Löschmittel-Arten und Bauarten (Inventar-Stammdaten)
// ---------------------------------------------------------------------------
export const EXTINGUISHER_CATEGORIES = [
  'Pulver (ABC)',
  'Pulver (BC)',
  'Metallbrand-Pulver (D)',
  'Schaum',
  'Wasser',
  'CO₂ (Kohlendioxid)',
  'Fettbrand (F)',
  'Sonstige',
] as const;

export const EXTINGUISHER_BUILD_TYPES = [
  'Aufladelöscher',
  'Dauerdrucklöscher',
  'Unbekannt',
] as const;

// ---------------------------------------------------------------------------
// Standort (Betriebsstätte, Gebäude, Etage, Fahrzeug …)
// ---------------------------------------------------------------------------
export interface Site {
  id: string;
  org_id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  operator_name: string | null;
  operator_contact: string | null;
  notes: string | null;
  active: boolean;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Feuerlöscher — Inventar je Standort.
// photo_url (Base64-Referenzfoto) wird im Dashboard bewusst nie geladen.
// ---------------------------------------------------------------------------
export interface Extinguisher {
  id: string;
  org_id: string;
  site_id: string;
  name: string;
  category: string;
  build_type: string;
  manufacturer: string | null;
  purchase_year: string | null;
  filling_kg: string | null;
  rating_le: string | null;
  notes: string | null;
  retired: boolean;
  created_at: string;
}

// ---------------------------------------------------------------------------
// Prüfung — je Feuerlöscher, APPEND-ONLY (rechtliches Kernversprechen).
// photo_urls (Base64-Beweisfotos) nur im Detail/Bericht laden!
// ---------------------------------------------------------------------------
export interface Inspection {
  id: string;
  org_id: string;
  site_id: string;
  extinguisher_id: string;
  type: InspectionType;
  started_at: string;
  lat: number | null;
  lng: number | null;
  gps_accuracy_m: number | null;
  checklist: Record<string, CheckResult>;
  notes: string | null;
  performed_by: string | null;
  inspector_name: string | null;
  canceled: boolean;
  cancel_reason: string | null;
  canceled_at: string | null;
  created_at: string;
}

export interface InspectionWithPhotos extends Inspection {
  photo_urls: string[];
  /** Ein Punkt stand auf „Mangel“, erfasst wurde er nie, und keine neuere Prüfung hat es überholt (pruefen/ohneEintrag.ts) */
  ohneEintrag?: true;
  /** Unterschrift der prüfenden Person (ab Datenbank-Update 2026-10-29), nur im Bericht geladen. */
  signature?: string | null;
}

// ---------------------------------------------------------------------------
// Mangel — Ampelverfahren (Betreiberpflichten ASR A2.2 sinngemäß), je Löscher,
// lebt bis zur Instandsetzung/Aussonderung (additiv).
// photo_urls/resolution_photo_urls nur für den Bericht!
// ---------------------------------------------------------------------------
export type DefectSeverity = 'green' | 'amber' | 'red';

export const SEVERITY_LABELS: Record<DefectSeverity, string> = {
  green: 'Grün — beobachten',
  amber: 'Orange — außer Betrieb & instand setzen',
  red: 'Rot — aussondern & ersetzen',
};

/** Erklärung je Ampel-Stufe — wortgleich zur App, erscheint beim Erfassen eines Mangels „Vor Ort“. */
export const SEVERITY_HINTS: Record<DefectSeverity, string> = {
  green: 'Geringfügiger Mangel ohne Einfluss auf die Einsatzbereitschaft (z. B. Beschilderung) — kennzeichnen, beheben, bei der nächsten Kontrolle erneut bewerten.',
  amber: 'Einsatzbereitschaft nicht sichergestellt — Löscher der Benutzung entziehen, Sachkundigen mit der Instandsetzung beauftragen und für die Übergangszeit gleichwertigen Ersatz bereitstellen (Löschmittel-Abdeckung nach ASR A2.2 muss erhalten bleiben).',
  red: 'Nicht instandsetzbar (z. B. beschädigter Druckbehälter, Lebensdauer überschritten) — Löscher unverzüglich aussondern, fachgerecht entsorgen lassen und gleichwertigen Ersatz beschaffen.',
};

export const SEVERITY_SHORT: Record<DefectSeverity, string> = {
  green: 'Grün',
  amber: 'Orange',
  red: 'Rot',
};

export type DefectStatus = 'open' | 'resolved';

export interface Defect {
  id: string;
  org_id: string;
  site_id: string;
  inspection_id: string | null;
  extinguisher_id: string;
  title: string;
  description: string | null;
  severity: DefectSeverity;
  extinguisher_blocked: boolean;
  status: DefectStatus;
  reported_by: string | null;
  reporter_name: string | null;
  resolved_at: string | null;
  resolved_by: string | null;
  resolver_name: string | null;
  resolution_note: string | null;
  created_at: string;
}

export interface DefectWithPhotos extends Defect {
  photo_urls: string[];
  resolution_photo_urls: string[];
}

// Rechtsgrundlage je Land — erscheint im Berichtskopf (wie mobile pdf/report.ts).
export const LEGAL_BASIS: Record<Org['land'], string> = {
  DE: 'Grundlage: Bereitstellungs- und Kontrollpflichten des Arbeitgebers (ArbSchG; ASR A2.2 „Maßnahmen gegen Brände"). Die Prüffristen legt der Arbeitgeber in der Gefährdungsbeurteilung fest; DIN 14406-4 nennt für die Instandhaltung tragbarer Feuerlöscher durch Sachkundige spätestens alle 2\u00a0Jahre. Für die Druckbehälter gelten die Prüfungen nach BetrSichV Anhang 2 Abschnitt 4 Nr. 7.10 (innere Prüfung und Festigkeitsprüfung; Fristen je nach Prüfzuständigkeit und Bauart, mit Ausnahmen).',
  AT: 'Grundlage: ArbeitnehmerInnenschutzgesetz (ASchG) und § 13 Arbeitsstättenverordnung (AStV) — Überprüfung von Löschgeräten mindestens jedes zweite Kalenderjahr, längstens nach 27\u00a0Monaten, durch geeignete, fachkundige und berechtigte Personen — i. V. m. TRVB 124 F bzw. ÖNORM F 1053. Aufzeichnungen mindestens drei Jahre in der Arbeitsstätte aufbewahren; bei Löschgeräten genügt ein Aufkleber mit Prüfdatum und Mängelfreiheit (§ 13 Abs. 5 AStV).',
  CH: 'Grundlage: Brandschutzvorschriften der VKF und Arbeitsmittel-Pflichten nach VUV; die periodische Wartung richtet sich nach den Herstellerangaben.',
};
