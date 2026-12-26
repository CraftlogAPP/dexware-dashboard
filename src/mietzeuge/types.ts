// KOPIE aus Mietzeuge/mobile/src/types.ts (Stand 02.12.2026, Mietzeuge e10a499) — Symbolnamen nur als Text (keine Ionicons im Browser). Bei Schema-Änderungen dort mitziehen.
// Mietzeuge — Datentypen + Kataloge (Räume, Prüfpunkte, Zähler, Kautionsarten, Länderregeln).
// Grundidee: Jede Wohnung hat Protokolle (Einzug, Zwischenstand, Auszug). Ein Protokoll besteht aus
// Befunden je Raum und Prüfpunkt (Zustand + Fotos), Zählerständen und Schlüsseln. Jedes Foto bekommt
// beim Aufnehmen seinen SHA-256-Fingerabdruck; beim Abschließen wird das Protokoll versiegelt.
// (Ionicons nur in der App)

export type IconName = string;
/** Land als ISO-Kürzel. Eigene Regeln gibt es für DE, AT und CH, jedes andere Land bekommt neutrale Sätze (lib/landRegeln.ts). */
export type Land = string;

/** Gemeinsame Felder aller abgeglichenen Datensätze. */
export interface SyncRow {
  id: string;
  org_id: string;
  updated_at?: string;
  created_at?: string;
  deleted?: boolean;
  is_demo?: boolean;
}

export interface PhotoMarks {
  aspect: number;
  strokes: number[][];
}

export interface FileRef {
  /** Storage-Pfad (<org>/<datei>) — lokal liegt die Datei im Dokumente-Ordner, bis sie hochgeladen ist. */
  path: string;
  name: string;
  mime: string;
  /** SHA-256 (hex) der gespeicherten Datei — direkt nach der Aufnahme berechnet. */
  sha256?: string | null;
  /** Aufnahmezeit laut Gerät (ISO). Die verlässliche Zeit ist der Server-Eingangsstempel beim Versiegeln. */
  taken_at?: string | null;
  /** aus der Galerie gewählt (nicht live aufgenommen) — wird im Bericht ehrlich so gekennzeichnet */
  from_library?: boolean | null;
  /** Markierungen (rote Kreise/Pfeile per Finger) als Vektor über dem Foto — das Originalfoto bleibt unverändert,
   *  sein Fingerabdruck stimmt weiter. aspect = Breite/Höhe des Fotos, strokes = Punktfolgen x,y,x,y … (0–1). */
  marks?: PhotoMarks | null;
}

export type DepositKind = 'cash' | 'account' | 'savings' | 'guarantee' | 'insurance' | 'none';

export interface Flat extends SyncRow {
  name: string;
  address?: string | null;
  floor?: string | null;
  land?: Land | null;
  landlord_name?: string | null;
  landlord_email?: string | null;
  landlord_address?: string | null;
  manager_name?: string | null;
  move_in?: string | null; // YYYY-MM-DD
  move_out?: string | null;
  rent_cold?: number | null;
  deposit_amount?: number | null;
  deposit_kind?: DepositKind | null;
  deposit_paid_on?: string | null;
  deposit_returned_amount?: number | null;
  deposit_returned_on?: string | null;
  /** Fotos/PDFs: Mietvertrag, Kautionsbeleg */
  files?: FileRef[];
  notes?: string | null;
  /** Wohnungs-Paket gekauft (Kauf-ID bzw. „local“) */
  unlocked_at?: string | null;
  unlock_ref?: string | null;
}

export type RoomKind =
  | 'hall'
  | 'living'
  | 'bedroom'
  | 'kids'
  | 'kitchen'
  | 'bath'
  | 'wc'
  | 'office'
  | 'storage'
  | 'balcony'
  | 'cellar'
  | 'garage'
  | 'garden'
  | 'other';

export interface Room extends SyncRow {
  flat_id: string;
  kind: RoomKind;
  name: string;
  sort?: number;
}

export type ProtocolKind = 'move_in' | 'interim' | 'move_out';
export type ProtocolStatus = 'draft' | 'signed' | 'sealed';
export type OtherRole = 'landlord' | 'manager' | 'witness' | 'none';

export interface KeyEntry {
  label: string;
  count: number;
}

export interface Protocol extends SyncRow {
  flat_id: string;
  kind: ProtocolKind;
  status: ProtocolStatus;
  date: string; // YYYY-MM-DD
  started_at?: string | null;
  tenant_name?: string | null;
  other_role?: OtherRole | null;
  other_name?: string | null;
  /** Unterschriften als SVG-Pfaddaten (Breite 300 × Höhe 120) */
  sign_tenant_svg?: string | null;
  sign_other_svg?: string | null;
  signed_at?: string | null;
  keys?: KeyEntry[];
  notes?: string | null;
  /** Fingerabdruck über alles (Hash-Kette), gesetzt beim Abschließen */
  chain_hash?: string | null;
  /** Server-Eingangsstempel (nur mit Wohnungs-Paket + Konto) */
  seal_code?: string | null;
  sealed_at?: string | null;
  /** Momentaufnahme beim Abschließen (Adresse + Raumnamen) — Grundlage des Fingerabdrucks */
  snap?: { address: string; rooms: Record<string, string> } | null;
}

export type ItemState = 'open' | 'ok' | 'defect' | 'na';

export interface Item extends SyncRow {
  protocol_id: string;
  room_id: string;
  point: PointId;
  state: ItemState;
  note?: string | null;
  files?: FileRef[];
  /** beim Auszug: Mangel war laut Einzugsprotokoll schon vorhanden */
  preexisting?: boolean | null;
}

export type MeterKind = 'power' | 'gas' | 'water_cold' | 'water_hot' | 'heat' | 'oil' | 'other';

export interface Reading extends SyncRow {
  protocol_id: string;
  kind: MeterKind;
  number?: string | null; // Zählernummer
  value?: string | null;
  files?: FileRef[];
}

export type DefectStatus = 'open' | 'reported' | 'fixed';

export interface Defect extends SyncRow {
  flat_id: string;
  room_id?: string | null;
  title: string;
  description?: string | null;
  found_on: string;
  reported_on?: string | null;
  deadline?: string | null;
  status: DefectStatus;
  files?: FileRef[];
  letter?: string | null;
  fixed_on?: string | null;
}

export interface TableMap {
  flat: Flat;
  room: Room;
  protocol: Protocol;
  item: Item;
  reading: Reading;
  defect: Defect;
}
export type TableName = keyof TableMap;
export const TABLES: TableName[] = ['flat', 'room', 'protocol', 'item', 'reading', 'defect'];

// ---------------------------------------------------------------------------
// Kataloge
// ---------------------------------------------------------------------------
export const ROOM_KINDS: Record<RoomKind, { label: string; icon: IconName; points: PointId[] }> = {
  hall: { label: 'Flur / Diele', icon: 'enter-outline', points: ['walls', 'floor', 'ceiling', 'doors', 'switches', 'entrance'] },
  living: { label: 'Wohnzimmer', icon: 'tv-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'doors', 'heating', 'switches'] },
  bedroom: { label: 'Schlafzimmer', icon: 'bed-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'doors', 'heating', 'switches'] },
  kids: { label: 'Kinderzimmer', icon: 'happy-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'doors', 'heating', 'switches'] },
  kitchen: { label: 'Küche', icon: 'restaurant-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'kitchen', 'appliances', 'sink', 'switches', 'heating'] },
  bath: { label: 'Bad', icon: 'water-outline', points: ['walls', 'tiles', 'floor', 'ceiling', 'sink', 'shower', 'toilet', 'fittings', 'windows', 'heating', 'mould'] },
  wc: { label: 'WC', icon: 'man-outline', points: ['walls', 'tiles', 'floor', 'toilet', 'sink', 'fittings'] },
  office: { label: 'Arbeitszimmer', icon: 'desktop-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'doors', 'heating', 'switches'] },
  storage: { label: 'Abstellraum', icon: 'file-tray-stacked-outline', points: ['walls', 'floor', 'doors', 'switches'] },
  balcony: { label: 'Balkon / Terrasse', icon: 'sunny-outline', points: ['floor', 'railing', 'walls', 'drain', 'doors'] },
  cellar: { label: 'Keller / Abteil', icon: 'cube-outline', points: ['walls', 'floor', 'doors', 'mould'] },
  garage: { label: 'Garage / Stellplatz', icon: 'car-outline', points: ['floor', 'walls', 'doors'] },
  garden: { label: 'Garten', icon: 'leaf-outline', points: ['garden', 'fence', 'drain'] },
  other: { label: 'Sonstiger Raum', icon: 'ellipsis-horizontal-circle-outline', points: ['walls', 'floor', 'ceiling', 'windows', 'doors'] },
};

export type PointId =
  | 'walls'
  | 'floor'
  | 'ceiling'
  | 'windows'
  | 'doors'
  | 'heating'
  | 'switches'
  | 'entrance'
  | 'kitchen'
  | 'appliances'
  | 'sink'
  | 'shower'
  | 'toilet'
  | 'fittings'
  | 'tiles'
  | 'mould'
  | 'railing'
  | 'drain'
  | 'garden'
  | 'fence'
  | 'other';

export const POINTS: Record<PointId, { label: string; icon: IconName; hint: string }> = {
  walls: { label: 'Wände', icon: 'square-outline', hint: 'Löcher, Dübel, Flecken, Risse, Farbe' },
  floor: { label: 'Boden', icon: 'grid-outline', hint: 'Kratzer, Dellen, Flecken, lose Leisten' },
  ceiling: { label: 'Decke', icon: 'arrow-up-circle-outline', hint: 'Flecken, Risse, Wasserränder' },
  windows: { label: 'Fenster', icon: 'browsers-outline', hint: 'Glas, Dichtungen, Griffe, Rollläden' },
  doors: { label: 'Türen', icon: 'exit-outline', hint: 'Kratzer, Schloss, Klinke, Zarge' },
  heating: { label: 'Heizkörper', icon: 'thermometer-outline', hint: 'Ventil, Thermostat, Lack, dicht?' },
  switches: { label: 'Schalter & Steckdosen', icon: 'flash-outline', hint: 'funktionieren, fest, unbeschädigt' },
  entrance: { label: 'Wohnungstür & Klingel', icon: 'key-outline', hint: 'Schloss, Spion, Klingel, Gegensprechanlage' },
  kitchen: { label: 'Küchenzeile', icon: 'restaurant-outline', hint: 'Fronten, Arbeitsplatte, Kanten' },
  appliances: { label: 'Geräte', icon: 'flame-outline', hint: 'Herd, Backofen, Kühlschrank, Spülmaschine, Dunstabzug' },
  sink: { label: 'Waschbecken / Spüle', icon: 'water-outline', hint: 'Sprünge, Abfluss, Silikon' },
  shower: { label: 'Dusche / Wanne', icon: 'rainy-outline', hint: 'Emaille, Fugen, Silikon, Abfluss' },
  toilet: { label: 'WC', icon: 'ellipse-outline', hint: 'Sitz, Spülung, Sprünge' },
  fittings: { label: 'Armaturen', icon: 'construct-outline', hint: 'tropft? Kalk? fest?' },
  tiles: { label: 'Fliesen & Fugen', icon: 'apps-outline', hint: 'Sprünge, Bohrlöcher, Fugen' },
  mould: { label: 'Feuchtigkeit / Schimmel', icon: 'cloud-outline', hint: 'Ecken, Fensterlaibung, hinter Möbeln' },
  railing: { label: 'Geländer', icon: 'reorder-four-outline', hint: 'fest, Rost' },
  drain: { label: 'Abläufe', icon: 'funnel-outline', hint: 'frei, dicht' },
  garden: { label: 'Rasen & Beete', icon: 'flower-outline', hint: 'Zustand, Bepflanzung' },
  fence: { label: 'Zaun / Tor', icon: 'git-commit-outline', hint: 'Zustand, Schloss' },
  other: { label: 'Sonstiges', icon: 'ellipsis-horizontal', hint: 'alles, was sonst auffällt' },
};

export const STATES: Record<ItemState, { label: string; icon: IconName; tone: 'green' | 'red' | 'muted' }> = {
  open: { label: 'Noch offen', icon: 'ellipse-outline', tone: 'muted' },
  ok: { label: 'In Ordnung', icon: 'checkmark-circle', tone: 'green' },
  defect: { label: 'Mangel', icon: 'alert-circle', tone: 'red' },
  na: { label: 'Nicht vorhanden', icon: 'remove-circle-outline', tone: 'muted' },
};

export const PROTOCOL_KINDS: Record<ProtocolKind, { label: string; short: string; icon: IconName }> = {
  move_in: { label: 'Einzugsprotokoll', short: 'Einzug', icon: 'enter-outline' },
  interim: { label: 'Zwischenstand', short: 'Zwischenstand', icon: 'time-outline' },
  move_out: { label: 'Auszugsprotokoll', short: 'Auszug', icon: 'exit-outline' },
};

export const OTHER_ROLES: Record<OtherRole, string> = {
  landlord: 'Vermieter/in',
  manager: 'Hausverwaltung',
  witness: 'Zeuge/Zeugin',
  none: 'niemand (allein)',
};

export const METER_KINDS: Record<MeterKind, { label: string; unit: string; icon: IconName }> = {
  power: { label: 'Strom', unit: 'kWh', icon: 'flash' },
  gas: { label: 'Gas', unit: 'm³', icon: 'flame' },
  water_cold: { label: 'Kaltwasser', unit: 'm³', icon: 'water' },
  water_hot: { label: 'Warmwasser', unit: 'm³', icon: 'water-outline' },
  heat: { label: 'Heizung / Wärme', unit: 'Einheiten', icon: 'thermometer' },
  oil: { label: 'Öl / Tank', unit: 'l', icon: 'beaker' },
  other: { label: 'Sonstiger Zähler', unit: '', icon: 'speedometer' },
};

export const DEPOSIT_KINDS: Record<DepositKind, { label: string; hint: string }> = {
  cash: { label: 'Bar / Überweisung', hint: 'Geld an Vermieter gezahlt' },
  account: { label: 'Kautionskonto', hint: 'Mietkautionskonto auf deinen Namen' },
  savings: { label: 'Sparbuch', hint: 'verpfändetes Sparbuch' },
  guarantee: { label: 'Bankbürgschaft', hint: 'Bürgschaft deiner Bank' },
  insurance: { label: 'Kautionsversicherung', hint: 'Bürgschaft einer Versicherung' },
  none: { label: 'Keine Kaution', hint: '' },
};

export const DEFECT_STATUS: Record<DefectStatus, { label: string; tone: 'red' | 'amber' | 'green' }> = {
  open: { label: 'Offen', tone: 'red' },
  reported: { label: 'Gemeldet', tone: 'amber' },
  fixed: { label: 'Behoben', tone: 'green' },
};

/** Vorschlag beim Anlegen (Wohnung mit 3 Zimmern) */
export const DEFAULT_ROOMS: RoomKind[] = ['hall', 'living', 'bedroom', 'kitchen', 'bath', 'balcony', 'cellar'];
