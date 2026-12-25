// Objekt-Tour im Außendienst (Browser, iPhone-Übergang) — 19.12.2026, Kundenanruf: „in Safari finde ich die Objekt-Tour
// nicht“. Gleicher Ablauf wie der Tour-Modus der App (mobile/src/lib/tour.ts, TourModusScreen/TourListeScreen), schlanker:
// Reihenfolge (kürzeste Strecke ab dem Standort = routeOptimiert wie in der App, oder die gespeicherte Reihenfolge des
// Betriebs), aktuelles Ziel groß, Navigieren, Dokumentieren, Überspringen (kommt am Ende noch einmal), Fortschritt.
//
// Der Stand liegt je Nutzer im Browser (localStorage), übersteht Neuladen/Funkloch. „Erledigt“ = heute dokumentiert
// (auch von Kollegen, auch noch wartend auf die Übertragung); bei einer neuen Runde am selben Tag erst ab dem Rundenstart.
// Bewusst ohne Laufzeit-Imports außer der Reihenfolge-Kopie: Node-Tests laden die Datei direkt
// (tests/objekt-tour-browser.test.mjs).
import { routeOptimiert, type LatLng } from './tour/routenPlan.ts';

export type OtReihenfolge = 'auto' | 'gespeichert';

export interface OtStand {
  v: 1;
  /** Start dieser Objekt-Tour (ISO) */
  startedAt: string;
  /** neue Runde am selben Tag: erledigt zählt erst ab hier (ISO), sonst null = ganzer Tag */
  rundeAb: string | null;
  reihenfolge: OtReihenfolge;
  /** Objekte der Tour in Fahrreihenfolge (beim Start festgelegt) */
  ids: string[];
  /** übersprungen — stehen hinten an, in der Reihenfolge des Überspringens */
  uebersprungen: string[];
  /** zuletzt als erledigt bekannte Objekte dieser Tour (Beginn des Einsatzes) — für die Zeit ohne Netz */
  erledigt?: Record<string, string>;
}

export interface OtObjekt {
  id: string;
  name: string;
  active: boolean;
  lat: number | null;
  lng: number | null;
  tour_pos?: number | null;
}

/** Dokumentierter Einsatz (Server oder noch wartend): Objekt + Beginn */
export interface OtEinsatz {
  property_id: string;
  started_at: string;
  canceled?: boolean;
}

const schluessel = (userId: string) => `wd-objekt-tour.${userId}`;

type Speicher = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const speicher = (): Speicher | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};

const gleicherTag = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Gespeicherte Tour — nur von heute (eine Tour von gestern ist vorbei). */
export function tourLesen(userId: string, jetzt = new Date(), s: Speicher | null = speicher()): OtStand | null {
  try {
    const raw = s?.getItem(schluessel(userId));
    if (!raw) return null;
    const t = JSON.parse(raw) as OtStand;
    if (t?.v !== 1 || !Array.isArray(t.ids) || !Array.isArray(t.uebersprungen) || typeof t.startedAt !== 'string') return null;
    if (!gleicherTag(new Date(t.startedAt), jetzt)) {
      s?.removeItem(schluessel(userId));
      return null;
    }
    return t;
  } catch {
    return null;
  }
}

export function tourSpeichern(userId: string, t: OtStand, s: Speicher | null = speicher()): void {
  try {
    s?.setItem(schluessel(userId), JSON.stringify(t));
  } catch {
    /* privater Modus o. Ä.: Tour gilt dann nur, solange die Seite offen ist */
  }
}

export function tourLoeschen(userId: string, s: Speicher | null = speicher()): void {
  try {
    s?.removeItem(schluessel(userId));
  } catch {
    /* egal */
  }
}

/** Läuft heute eine Objekt-Tour? (für „Weiter zur Objekt-Tour“ nach dem Speichern und „fortsetzen“ auf der Objektliste) */
export const tourAktiv = (userId: string, jetzt = new Date(), s: Speicher | null = speicher()): boolean => tourLesen(userId, jetzt, s) !== null;

const pos = (p: OtObjekt): number | null => (typeof p.tour_pos === 'number' && Number.isFinite(p.tour_pos) ? p.tour_pos : null);

/** Gibt es eine gespeicherte Reihenfolge des Betriebs (mindestens ein Objekt mit Platz)? */
export const hatGespeicherteReihenfolge = (objekte: readonly OtObjekt[]): boolean => objekte.some((p) => pos(p) !== null);

/** Gespeicherte Reihenfolge wie überall: tour_pos aufsteigend, leere zuletzt, dann Name */
export function nachGespeichert(a: OtObjekt, b: OtObjekt): number {
  const pa = pos(a);
  const pb = pos(b);
  if (pa !== pb) {
    if (pa === null) return 1;
    if (pb === null) return -1;
    return pa - pb;
  }
  return a.name.localeCompare(b.name, 'de');
}

/** Erledigt-Menge: heute (bzw. seit Rundenstart) dokumentiert, nicht storniert. */
export function erledigtSeit(einsaetze: readonly OtEinsatz[], rundeAb: string | null, jetzt = new Date()): Map<string, string> {
  const ab = rundeAb ? Date.parse(rundeAb) : null;
  const m = new Map<string, string>();
  for (const e of einsaetze) {
    if (e.canceled) continue;
    const t = new Date(e.started_at);
    if (Number.isNaN(t.getTime()) || !gleicherTag(t, jetzt)) continue;
    if (ab !== null && t.getTime() < ab) continue;
    const alt = m.get(e.property_id);
    if (!alt || alt < e.started_at) m.set(e.property_id, e.started_at);
  }
  return m;
}

/** Reihenfolge beim Start: offene, aktive Objekte — kürzeste Strecke ab dem Standort (wie die App) oder gespeichert. */
export function tourPlanen(objekte: readonly OtObjekt[], erledigt: ReadonlySet<string> | Map<string, string>, reihenfolge: OtReihenfolge, start: LatLng | null): string[] {
  const offen = objekte.filter((p) => p.active && !erledigt.has(p.id)).sort(nachGespeichert);
  return (reihenfolge === 'auto' ? routeOptimiert(offen, start) : offen).map((p) => p.id);
}

export function tourNeu(ids: string[], reihenfolge: OtReihenfolge, rundeAb: string | null, jetzt = new Date()): OtStand {
  return { v: 1, startedAt: jetzt.toISOString(), rundeAb, reihenfolge, ids: [...ids], uebersprungen: [] };
}

export interface OtLage {
  /** noch offen in Fahrreihenfolge — das erste ist das aktuelle Ziel */
  offen: string[];
  /** in dieser Tour schon erledigt (heute bzw. seit Rundenstart dokumentiert) */
  erledigt: string[];
  /** Objekte der Tour, die es nicht mehr gibt bzw. die pausiert sind */
  weg: string[];
  gesamt: number;
}

/**
 * Was in dieser Tour erledigt ist. Ohne Netz kennt die Seite nur, was auf diesem Gerät noch wartet: Dann gilt dazu, was zuletzt
 * bekannt war. Sonst spränge die Tour an ein schon dokumentiertes Objekt zurück. Mit Netz entscheidet allein der aktuelle Stand,
 * auch wenn er ein Objekt wieder öffnet (Neuschnee, neue Runde).
 */
export function tourErledigt(t: OtStand, bekannt: ReadonlyMap<string, string>, lueckenhaft: boolean): Map<string, string> {
  return new Map([...(lueckenhaft ? Object.entries(t.erledigt ?? {}) : []), ...bekannt]);
}

/** Erledigtes in der Tour merken. null = nichts Neues */
export function tourMerken(t: OtStand, erledigt: ReadonlyMap<string, string>): OtStand | null {
  const neu = Object.fromEntries(t.ids.filter((id) => erledigt.has(id)).map((id) => [id, erledigt.get(id)!]));
  return JSON.stringify(neu) === JSON.stringify(t.erledigt ?? {}) ? null : { ...t, erledigt: neu };
}

/** Einsatz ist am Server: gleich merken, falls das Netz weg ist, bevor die Tour ihn von dort lädt */
export function tourDokumentiert(userId: string, objektId: string, at: string, jetzt = new Date(), s: Speicher | null = speicher()): void {
  const t = tourLesen(userId, jetzt, s);
  const neu = t && tourMerken(t, new Map([...Object.entries(t.erledigt ?? {}), [objektId, at]]));
  if (neu) tourSpeichern(userId, neu, s);
}

/** Aktueller Stand der Tour aus gespeicherter Reihenfolge + Erledigt-Menge + vorhandenen Objekten. */
export function tourLage(t: OtStand, objekte: readonly OtObjekt[], erledigt: ReadonlySet<string> | Map<string, string>): OtLage {
  const aktiv = new Set(objekte.filter((p) => p.active).map((p) => p.id));
  const weg = t.ids.filter((id) => !aktiv.has(id));
  const imSpiel = t.ids.filter((id) => aktiv.has(id));
  const fertig = imSpiel.filter((id) => erledigt.has(id));
  const rest = imSpiel.filter((id) => !erledigt.has(id));
  const hinten = t.uebersprungen.filter((id) => rest.includes(id));
  const offen = [...rest.filter((id) => !hinten.includes(id)), ...hinten];
  return { offen, erledigt: fertig, weg, gesamt: imSpiel.length };
}

/** Überspringen: Ziel ans Ende (ein zweites Überspringen stellt es wieder ans Ende). */
export function tourUeberspringen(t: OtStand, id: string): OtStand {
  return { ...t, uebersprungen: [...t.uebersprungen.filter((x) => x !== id), id] };
}

/** Navigation zu einem Ziel: iPhone/iPad → Apple Karten, sonst Google Maps (ein Ziel, keine Zwischenstopps). */
export function naviUrl(p: { lat: number | null; lng: number | null; address?: string | null }, ios: boolean): string {
  const ziel = p.lat != null && p.lng != null ? `${p.lat},${p.lng}` : (p.address ?? '').trim();
  const z = encodeURIComponent(ziel);
  return ios ? `https://maps.apple.com/?daddr=${z}&dirflg=d` : `https://www.google.com/maps/dir/?api=1&destination=${z}&travelmode=driving`;
}

/** Luftlinie in Metern (für „1,2 km Luftlinie“) */
export function luftlinieM(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
