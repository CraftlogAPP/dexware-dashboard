// Mietzeuge-Beispieldaten für den Beispiel-Zugang (NUR Dev-Server: /app/mietzeuge?beispiel, docs/beispiel-zugang.md).
// Erfundene Mieterin „Lena Hoffmann“ mit zwei Wohnungen (beide mit Wohnungs-Paket): die aktuelle in der Lindenstraße
// (Einzugsprotokoll mit Prüfcode, ein Zwischenstand mit Prüfsumme, drei Mängel während der Mietzeit) und die frühere im
// Gartenweg (Einzug + Auszug mit Prüfcode → Vergleich; Kaution noch offen → „Jetzt nachfragen“). Fotos sind gemalte
// Beispielbilder (bilder.ts) mit erfundener Prüfsumme. Adressen erfunden (PLZ 123xx). Alles hängt an „heute“.
// Schema wie Mietzeuge/supabase/schema.sql (org, membership, flat, room, protocol, item, reading, defect).
import { bsp } from './typen.ts';
import type { BeispielDaten, Zeile } from './typen.ts';
import { bild, type Muster, type Schaden } from './bilder.ts';
import { ROOM_KINDS, type RoomKind } from '../../mietzeuge/types.ts';

const NUTZER = bsp(41, 1);
const ORG = bsp(42, 1);
const F1 = bsp(43, 1);
const F2 = bsp(43, 2);

const pad = (n: number) => String(n).padStart(2, '0');
/** Kalendertag (Ortszeit) relativ zu heute — nie über toISOString (UTC). */
function tag(delta: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Zeitpunkt an einem Kalendertag (relativ zu heute) um hh:mm Ortszeit */
function um(delta: number, hh: number, mm: number): string {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  d.setDate(d.getDate() + delta);
  return d.toISOString();
}
/** feste Pseudo-Prüfsumme (64 Hex-Zeichen) je Saat — nur Beispiel, keine echte Datei dahinter */
function hex(saat: number): string {
  let s = '';
  let x = (saat * 2654435761) >>> 0;
  while (s.length < 64) {
    x = (Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    s += x.toString(16).padStart(8, '0');
  }
  return s.slice(0, 64);
}

// ---------------------------------------------------------------------------- Fotos
const fotos: Record<string, string> = {};
let fotoNr = 0;
function foto(muster: Muster, schaden: Schaden, tagDelta: number, opt: { galerie?: boolean; marks?: Zeile } = {}): Zeile {
  fotoNr += 1;
  const path = `${ORG}/${bsp(49, fotoNr)}.jpg`;
  fotos[`mietakte/${path}`] = bild(muster, schaden, fotoNr);
  return {
    path,
    name: `Foto ${fotoNr}.jpg`,
    mime: 'image/jpeg',
    sha256: hex(1000 + fotoNr),
    taken_at: um(tagDelta, 10, 5 + (fotoNr % 50)),
    ...(opt.galerie ? { from_library: true } : {}),
    ...(opt.marks ? { marks: opt.marks } : {}),
  };
}

// ---------------------------------------------------------------------------- Mietakte, Wohnungen, Räume
const org = [{ id: ORG, name: 'Lena Hoffmann', land: 'DE', created_at: um(-430, 18, 0) }];
const membership = [{ id: bsp(42, 900), org_id: ORG, user_id: NUTZER, role: 'owner', created_at: um(-430, 18, 0) }];

const einzug1 = -425;
const einzug2 = -1520;
const auszug2 = -150;

const flats = [
  {
    id: F1, org_id: ORG, name: 'Lindenstraße 12', address: 'Lindenstraße 12, 12345 Musterstadt', floor: '2. OG links', land: 'DE',
    landlord_name: 'Fam. Winkler', landlord_email: 'verwaltung@kramer-beispiel.example', landlord_address: 'Marktplatz 3, 12345 Musterstadt',
    manager_name: 'Hausverwaltung Kramer', move_in: tag(einzug1), move_out: null, rent_cold: 780, deposit_amount: 2340, deposit_kind: 'account',
    deposit_paid_on: tag(einzug1 - 10), deposit_returned_amount: null, deposit_returned_on: null,
    files: [] as Zeile[], notes: 'Hausmeister: Herr Albers, Tel. im Treppenhaus. Müllabfuhr Dienstag.', unlocked_at: um(einzug1, 9, 40),
    unlock_ref: 'GPA.0000-1111-2222-33333', is_demo: false, created_at: um(einzug1 - 3, 20, 0), updated_at: um(-12, 19, 0), deleted: false,
  },
  {
    id: F2, org_id: ORG, name: 'Gartenweg 5', address: 'Gartenweg 5, 12347 Musterstadt', floor: 'EG', land: 'DE',
    landlord_name: 'Herr Petersen', landlord_email: null, landlord_address: 'Gartenweg 7, 12347 Musterstadt', manager_name: null,
    move_in: tag(einzug2), move_out: tag(auszug2), rent_cold: 650, deposit_amount: 1950, deposit_kind: 'cash', deposit_paid_on: tag(einzug2 - 5),
    deposit_returned_amount: null, deposit_returned_on: null, files: [] as Zeile[], notes: null, unlocked_at: um(einzug2, 9, 0),
    unlock_ref: 'GPA.0000-4444-5555-66666', is_demo: false, created_at: um(einzug2, 19, 0), updated_at: um(auszug2, 18, 0), deleted: false,
  },
];
flats[0].files = [
  { ...foto('dokument', null, einzug1 - 12), name: 'Mietvertrag Seite 1.jpg' },
  { ...foto('dokument', null, einzug1 - 10), name: 'Kautionsbeleg.jpg' },
];

const rooms: Zeile[] = [];
const raumIds: Record<string, Record<RoomKind, string>> = { [F1]: {} as Record<RoomKind, string>, [F2]: {} as Record<RoomKind, string> };
const raumNamen: Record<RoomKind, string> = {
  hall: 'Flur', living: 'Wohnzimmer', bedroom: 'Schlafzimmer', kids: 'Kinderzimmer', kitchen: 'Küche', bath: 'Bad', wc: 'WC', office: 'Arbeitszimmer',
  storage: 'Abstellraum', balcony: 'Balkon', cellar: 'Kellerabteil', garage: 'Garage', garden: 'Garten', other: 'Sonstiges',
};
let raumNr = 0;
for (const [flat, kinds] of [
  [F1, ['hall', 'living', 'bedroom', 'kitchen', 'bath', 'balcony']],
  [F2, ['hall', 'living', 'bedroom', 'kitchen', 'bath']],
] as [string, RoomKind[]][]) {
  kinds.forEach((k, i) => {
    raumNr += 1;
    const id = bsp(44, raumNr);
    raumIds[flat][k] = id;
    rooms.push({ id, org_id: ORG, flat_id: flat, kind: k, name: raumNamen[k], sort: i, is_demo: false, created_at: um(-1600, 9, 0), updated_at: um(-1600, 9, 0), deleted: false });
  });
}

// ---------------------------------------------------------------------------- Protokolle, Befunde, Zähler
const SIGN_MIETERIN = 'M20 82 Q 34 30 52 70 Q 66 102 82 62 Q 96 26 112 74 L 126 68 Q 140 44 156 78 Q 170 96 188 60 L 226 58 Q 246 54 270 64';
const SIGN_VERWALTUNG = 'M24 70 L 52 40 L 66 84 Q 80 30 104 70 Q 122 96 140 56 L 168 60 Q 190 64 214 52 Q 236 44 262 70';

const protocols: Zeile[] = [];
const items: Zeile[] = [];
const readings: Zeile[] = [];
let itemNr = 0;
let readNr = 0;

type Befund = { state: 'defect' | 'na' | 'ok'; note?: string; fotos?: Zeile[]; pre?: boolean };
function protokoll(o: {
  n: number; flat: string; kind: 'move_in' | 'interim' | 'move_out'; delta: number; other: 'manager' | 'landlord' | 'none'; otherName: string | null;
  sealed: boolean; befunde: Partial<Record<RoomKind, Partial<Record<string, Befund>>>>; okFotos?: Partial<Record<RoomKind, Muster>>; keys: Zeile[]; notes?: string;
  zaehler?: { kind: string; number: string; value: string; muster?: Muster }[];
}) {
  const id = bsp(45, o.n);
  const flat = flats.find((f) => f.id === o.flat)!;
  const kinds = Object.keys(raumIds[o.flat]) as RoomKind[];
  const snapRooms: Record<string, string> = {};
  for (const k of kinds) snapRooms[raumIds[o.flat][k]] = raumNamen[k];
  for (const k of kinds) {
    for (const point of ROOM_KINDS[k].points) {
      itemNr += 1;
      const b = o.befunde[k]?.[point];
      const okFoto = !b && o.okFotos?.[k] && point === ROOM_KINDS[k].points[0] ? [foto(o.okFotos[k]!, null, o.delta)] : [];
      items.push({
        id: bsp(46, itemNr), org_id: ORG, protocol_id: id, room_id: raumIds[o.flat][k], point, state: b?.state ?? 'ok', note: b?.note ?? null,
        files: b?.fotos ?? okFoto, preexisting: b?.pre ?? null, is_demo: false, created_at: um(o.delta, 10, 0), updated_at: um(o.delta, 11, 30), deleted: false,
      });
    }
  }
  for (const z of o.zaehler ?? []) {
    readNr += 1;
    readings.push({
      id: bsp(47, readNr), org_id: ORG, protocol_id: id, kind: z.kind, number: z.number, value: z.value, files: z.muster ? [foto(z.muster, null, o.delta)] : [],
      is_demo: false, created_at: um(o.delta, 10, 0), updated_at: um(o.delta, 11, 40), deleted: false,
    });
  }
  const code = o.sealed ? ['K7Q2-M9XA-4TPC', 'R3DV-8HNW-2QKE', 'T6LB-Q4ZM-9XRA', 'P2WF-7CJN-5KUS'][o.n - 1] : null;
  protocols.push({
    id, org_id: ORG, flat_id: o.flat, kind: o.kind, status: o.sealed ? 'sealed' : 'signed', date: tag(o.delta), started_at: um(o.delta, 9, 50),
    tenant_name: 'Lena Hoffmann', other_role: o.other, other_name: o.otherName, sign_tenant_svg: SIGN_MIETERIN, sign_other_svg: o.other === 'none' ? null : SIGN_VERWALTUNG,
    signed_at: um(o.delta, 11, 52), keys: o.keys, notes: o.notes ?? null, chain_hash: hex(o.n), seal_code: code, sealed_at: o.sealed ? um(o.delta, 11, 54) : null,
    snap: { address: flat.address, rooms: snapRooms }, is_demo: false, created_at: um(o.delta, 9, 50), updated_at: um(o.delta, 11, 54), deleted: false,
  });
}

const SCHLUESSEL = [
  { label: 'Wohnungsschlüssel', count: 2 },
  { label: 'Haustür', count: 2 },
  { label: 'Briefkasten', count: 1 },
];
const kratzerMarke = { aspect: 4 / 3, strokes: [[0.25, 0.62, 0.32, 0.55, 0.42, 0.5, 0.55, 0.48, 0.64, 0.52, 0.66, 0.62, 0.58, 0.7, 0.42, 0.72, 0.3, 0.7, 0.25, 0.62]] };

// Lindenstraße: Einzug mit Prüfcode
protokoll({
  n: 1, flat: F1, kind: 'move_in', delta: einzug1, other: 'manager', otherName: 'Hausverwaltung Kramer', sealed: true, keys: SCHLUESSEL,
  notes: 'Wohnung frisch gestrichen übergeben. Vereinbart: Riss im Bad wird bis Monatsende von der Verwaltung beseitigt.',
  befunde: {
    living: { walls: { state: 'defect', note: 'Haarriss neben der Fensterlaibung, ca. 30 cm.', fotos: [foto('wand', 'riss', einzug1)] } },
    bedroom: { floor: { state: 'defect', note: 'Drei Kratzer im Parkett vor dem Einbauschrank.', fotos: [foto('boden', 'kratzer', einzug1, { marks: kratzerMarke })] } },
    kitchen: { kitchen: { state: 'defect', note: 'Brandfleck auf der Arbeitsplatte rechts neben dem Herd.', fotos: [foto('kueche', 'fleck', einzug1), foto('kueche', 'fleck', einzug1, { galerie: true })] } },
    bath: { tiles: { state: 'defect', note: 'Fliese über dem Waschbecken gesprungen.', fotos: [foto('fliesen', 'riss', einzug1)] }, shower: { state: 'ok', fotos: [foto('fliesen', null, einzug1)] } },
    balcony: { drain: { state: 'na' } },
  },
  okFotos: { hall: 'wand', living: 'wand', bedroom: 'wand', balcony: 'boden' },
  zaehler: [
    { kind: 'power', number: 'Z-1A 4471 0932', value: '18342,6', muster: 'zaehler' },
    { kind: 'water_cold', number: 'W 22 81 07', value: '341,234', muster: 'zaehler' },
  ],
});
// Lindenstraße: Zwischenstand (nur Prüfsumme, kein Prüfcode geholt)
protokoll({
  n: 2, flat: F1, kind: 'interim', delta: -62, other: 'none', otherName: null, sealed: false, keys: [],
  notes: 'Zwischenstand vor der Heizperiode.',
  befunde: {
    bath: { mould: { state: 'defect', note: 'Leichter Schimmel in der Duschecke — Mängelanzeige folgt.', fotos: [foto('fliesen', 'fleck', -62)] } },
    bedroom: { heating: { state: 'defect', note: 'Heizkörper bleibt kalt, Ventil gängig.', fotos: [] } },
  },
});
// Gartenweg: Einzug + Auszug mit Prüfcode
protokoll({
  n: 3, flat: F2, kind: 'move_in', delta: einzug2, other: 'landlord', otherName: 'Herr Petersen', sealed: true, keys: SCHLUESSEL,
  befunde: {
    hall: { doors: { state: 'defect', note: 'Kratzer an der Wohnungstür innen.', fotos: [foto('wand', 'kratzer', einzug2)] } },
    kitchen: { appliances: { state: 'defect', note: 'Dichtung am Kühlschrank eingerissen.', fotos: [] } },
  },
  okFotos: { living: 'boden' },
  zaehler: [{ kind: 'power', number: 'Z-77 1203', value: '9921,0', muster: 'zaehler' }],
});
protokoll({
  n: 4, flat: F2, kind: 'move_out', delta: auszug2, other: 'landlord', otherName: 'Herr Petersen', sealed: true, keys: SCHLUESSEL,
  notes: 'Übergabe ohne Beanstandung bis auf die genannten Punkte. Kaution: Abrechnung nach der Nebenkostenabrechnung angekündigt.',
  befunde: {
    hall: { doors: { state: 'defect', note: 'Kratzer an der Wohnungstür innen (wie beim Einzug).', fotos: [foto('wand', 'kratzer', auszug2)], pre: true } },
    living: { floor: { state: 'defect', note: 'Druckstelle im Laminat vor dem Fenster.', fotos: [foto('boden', 'kratzer', auszug2)] } },
    kitchen: { appliances: { state: 'ok', note: 'Dichtung inzwischen vom Vermieter getauscht.' } },
  },
  okFotos: { living: 'wand', bath: 'fliesen' },
  zaehler: [{ kind: 'power', number: 'Z-77 1203', value: '14388,4', muster: 'zaehler' }],
});

// ---------------------------------------------------------------------------- Mängel während der Mietzeit (Lindenstraße)
const defects = [
  {
    id: bsp(48, 1), org_id: ORG, flat_id: F1, room_id: raumIds[F1].bedroom, title: 'Heizkörper Schlafzimmer wird nicht warm',
    description: 'Seit Beginn der Heizperiode bleibt der Heizkörper kalt, auch auf Stufe 5. Entlüften hat nicht geholfen.',
    found_on: tag(-16), reported_on: tag(-9), deadline: tag(5), status: 'reported', files: [foto('wand', null, -16)], letter: null, fixed_on: null,
    is_demo: false, created_at: um(-16, 20, 0), updated_at: um(-9, 18, 0), deleted: false,
  },
  {
    id: bsp(48, 2), org_id: ORG, flat_id: F1, room_id: raumIds[F1].bath, title: 'Schimmel in der Duschecke',
    description: 'Dunkle Flecken in der Silikonfuge und an der Wand dahinter, trotz regelmäßigem Lüften.',
    found_on: tag(-3), reported_on: null, deadline: null, status: 'open', files: [foto('fliesen', 'fleck', -3)], letter: null, fixed_on: null,
    is_demo: false, created_at: um(-3, 19, 0), updated_at: um(-3, 19, 0), deleted: false,
  },
  {
    id: bsp(48, 3), org_id: ORG, flat_id: F1, room_id: raumIds[F1].kitchen, title: 'Fenster Küche klemmt',
    description: 'Fenster ließ sich nur mit Kraft kippen.', found_on: tag(-60), reported_on: tag(-58), deadline: tag(-44), status: 'fixed', files: [],
    letter: null, fixed_on: tag(-38), is_demo: false, created_at: um(-60, 19, 0), updated_at: um(-38, 12, 0), deleted: false,
  },
];

export const daten: BeispielDaten = {
  app: 'mietzeuge',
  nutzer: { id: NUTZER, email: 'lena.hoffmann@beispiel.example' },
  tabellen: { org, membership, flat: flats, room: rooms, protocol: protocols, item: items, reading: readings, defect: defects },
  fotos,
};
