// Beispieldaten (erfunden) für Schadenfall-Akte und Winterdienst-Plan — Vorschau (/vorschau?app=winterdex&seite=schadenfall-akte),
// Tests (tests/schadenfall-akte.test.mjs) und die Bildschirmfotos. Fall: Sturz-Meldung Do 03.12.2026, 07:40 Uhr am Objekt
// „WEG Lindenweg 4“ — Schnee am Vorabend, gefrierender Niesel am Morgen, amtliche Glatteis-Warnung, Einsatz um 05:52 Uhr.
import { ortsZeit } from '../winterdex/einsatzDaten';
import { ortsTeile } from '../winterdex/heuteNachtDaten';
import { lageZeilen, type KeinEinsatz, type KeLage } from '../winterdex/keinEinsatz';
import type { AkteEingabe, AkteFahrt, AkteServer, AkteStunde } from '../winterdex/schadenfallAkte';
import type { PlanEingabe } from '../winterdex/winterdienstPlan';
import type { OperationWithPhotos, Property } from '../winterdex/types';

const TZ = 'Europe/Vienna';
/** Ortszeit Wien → ms */
const um = (t: number, h: number, mi = 0, mo = 12) => ortsZeit(2026, mo, t, h, mi, TZ);
const iso = (ms: number) => new Date(ms).toISOString();

export const BEISPIEL_ZEITPUNKT = um(3, 7, 40);

const FOTO_A =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAaklEQVR42mOYtmDNgCCGUYtHLR61eNRisi2OSsoZEDRwFr/58BUNVeSlYApSXQED3WxCE2Ggm03YLaa/pxnoGbzYLaazpxnonKawW0xPTzPQPyNht5hunmYYkNIDe1CPFpmjReZokUmeAgCdVtbAvlPE7wAAAABJRU5ErkJggg==';
const FOTO_B =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAYklEQVR42mOo6FkwIIhh1OJRi0ctpprFHz5/Jx6dOHsJjvJSopC5EES8UeRYjNVKiCCtLMZjJT18jCe0aW4xLq/T0GL8oU2noMZ0Bz0sHs1Oo9lpNDuNZqfR7DSanYZddgIAQQJEeuZliLcAAAAASUVORK5CYII=';

export const BEISPIEL_ORG = { id: 'o1', name: 'Winterdienst Muster GmbH', land: 'AT' as const, address: 'Hauptplatz 1, 1234 Musterhausen', created_at: '2026-10-01T08:00:00Z' };

const objekt = (id: string, name: string, address: string, extra: Partial<Property> = {}): Property => ({
  id,
  org_id: 'o1',
  name,
  address,
  lat: 48.64,
  lng: 15.82,
  customer_name: null,
  customer_contact: null,
  areas: null,
  duty_times: {},
  notes: null,
  active: true,
  created_at: '2026-10-01T08:00:00Z',
  tour_pos: null,
  zustaendig: [],
  ...extra,
});

export const BEISPIEL_OBJEKT = objekt('p1', 'WEG Lindenweg 4', 'Lindenweg 4, 1234 Musterhausen', {
  customer_name: 'Hausverwaltung Beispiel',
  areas: 'Gehsteig 40 m, Hauszugang, Zufahrt',
  duty_times: { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' },
  tour_pos: 2,
  zustaendig: ['u2'],
});

function einsatz(id: string, beginn: number, minuten: number, x: Partial<OperationWithPhotos>): OperationWithPhotos {
  return {
    id,
    org_id: 'o1',
    property_id: 'p1',
    started_at: iso(beginn),
    ended_at: iso(beginn + minuten * 60_000),
    lat: 48.64003,
    lng: 15.82004,
    gps_accuracy_m: 6,
    gps_at: iso(beginn),
    gps_mocked: false,
    end_lat: 48.64001,
    end_lng: 15.82006,
    end_accuracy_m: 8,
    end_gps_at: iso(beginn + minuten * 60_000),
    end_mocked: false,
    distance_m: 4,
    end_distance_m: 6,
    received_at: iso(beginn + (minuten + 1) * 60_000),
    entry_hash: `${id}7c2e9a41b5d08f3e6a1c4b7d9e2f5a8c1b4d7e0f3a6c9b2e5d8f1a4c7b0e3d6`,
    nachgetragen: false,
    ausfuehrung: 'hand',
    action: 'gritted',
    grit_material: 'Splitt',
    grit_amount: '15 kg',
    weather: { temp_c: -2.4, source: 'geosphere', fetched_at: iso(beginn) },
    notes: null,
    performed_by: 'u2',
    performer_name: 'M. Berger',
    canceled: false,
    cancel_reason: null,
    canceled_at: null,
    created_at: iso(beginn),
    photo_urls: [FOTO_A, FOTO_B],
    photo_total: 2,
    ...x,
  };
}

export const BEISPIEL_EINSAETZE: OperationWithPhotos[] = [
  einsatz('a1', um(2, 16, 5), 25, { action: 'cleared', grit_material: null, grit_amount: null, weather: { temp_c: 0.6, source: 'geosphere' }, photo_urls: [FOTO_B], photo_total: 1 }),
  einsatz('b2', um(3, 5, 52), 23, {}),
  einsatz('c3', um(3, 9, 20), 15, { action: 'gritted', grit_material: 'Salz', grit_amount: '5 kg', performer_name: 'S. Huber', performed_by: 'u3', weather: { temp_c: -1.1, source: 'geosphere' }, photo_urls: [FOTO_A], photo_total: 1 }),
];

export const BEISPIEL_FAHRTEN: AkteFahrt[] = [
  {
    id: 'r1',
    route_name: 'Tour Nord',
    started_at: iso(um(3, 5, 30)),
    ended_at: iso(um(3, 6, 45)),
    action: 'cleared_gritted',
    grit_material: 'Salz',
    grit_amount: '20 kg',
    performer_name: 'S. Huber',
    canceled: false,
    coverage_pct: 96,
    entry_hash: 'f1e2d3c4b5a69788796a5b4c3d2e1f00112233445566778899aabbccddeeff00',
    geplant: true,
    naehe: { m: 8, at: iso(um(3, 5, 49)) },
  },
];

/** 49 Stundenwerte um den Zeitpunkt: Regen → Schneeregen → Schnee am Vorabend, Frost, gefrierender Niesel am Morgen */
function stunden(): AkteStunde[] {
  const out: AkteStunde[] = [];
  const start = Math.floor((BEISPIEL_ZEITPUNKT - 24 * 3_600_000) / 3_600_000) * 3_600_000;
  // Temperaturverlauf je Ortsstunde (Index = Stunden ab 02.12. 07:00)
  const temp = [1.2, 1.5, 1.8, 2.1, 2.3, 2.4, 2.2, 1.9, 1.4, 1.0, 0.7, 0.5, 0.4, 0.3, 0.1, -0.2, -0.5, -0.8, -1.1, -1.4, -1.8, -2.1, -2.4, -2.6, -2.5, -2.2, -1.8, -1.2, -0.6, -0.1, 0.4, 0.8, 0.9, 0.6, 0.2, -0.3, -0.7, -1.0, -1.3, -1.5, -1.7, -1.9, -2.0, -2.2, -2.3, -2.4, -2.5, -2.5, -2.3, -2.0];
  // Niederschlag (mm, GeoSphere-Code) je Ortsstunde
  const nass: Record<number, [number, number]> = { 17: [0.4, 1], 18: [0.6, 1], 19: [0.3, 1], 20: [0.3, 7], 21: [0.5, 5], 22: [0.8, 5], 23: [0.6, 5], 0: [0.4, 5], 1: [0.2, 5], 4: [0.1, 12], 5: [0.1, 12] };
  for (let k = 0; k <= 48; k++) {
    const ms = start + k * 3_600_000;
    const h = ortsTeile(ms, TZ).h;
    const t = temp[k] ?? -2;
    const tagVor = ms < um(3, 12, 0);
    const n = tagVor ? nass[h] : undefined;
    out.push({
      ts: ms / 1000,
      t,
      td: Math.round((t - 0.9 - (k % 3) * 0.2) * 10) / 10,
      rh: 88 + (k % 9),
      mm: n ? n[0] : 0,
      sf: n && (n[1] === 5 || n[1] === 7) ? n[0] : 0,
      pt: n ? n[1] : 0,
      ww: null,
      q: k === 30 || k === 31 ? 'n' : 'a',
    });
  }
  return out;
}

export function beispielServer(zustand: 'voll' | 'gratis' | 'fehlt' = 'voll'): AkteEingabe['server'] {
  if (zustand === 'fehlt') return { art: 'fehlt' };
  if (zustand === 'gratis') return { art: 'ok', d: { pro: false, mitteilungen: [], wetter: null } };
  const d: AkteServer = {
    pro: true,
    mitteilungen: [
      { id: 101, kart: 'K1', titel: 'Vorabend-Lage: Schnee, danach Glättegefahr', text: 'Heute Abend Regen, später Schnee (ca. 1–2 cm). Ab etwa 03 Uhr Glättegefahr durch gefrierenden Niesel.', zeit: iso(um(2, 18, 0)), kritisch: false },
      { id: 102, kart: 'K2', titel: 'Glätte-Frühwarnung', text: 'Glatteisgefahr am Morgen: Temperaturen um −2 °C, Nässe von der Nacht.', zeit: iso(um(3, 2, 45)), kritisch: true },
      { id: 103, kart: 'K5', titel: 'Achtung Glatteis', text: 'Glätte gemessen: Station ca. 4 km entfernt, Luft −2,3 °C, Boden −2,9 °C.', zeit: iso(um(3, 6, 20)), kritisch: true },
    ],
    wetter: {
      zelle: 'z4864_1054',
      ort: 'warn_ort',
      land: 'AT',
      gemeinde: 'Musterhausen',
      ortName: null,
      stunden: stunden(),
      episoden: [
        { art: 'regen', beginn: iso(um(2, 17, 0)), ende: iso(um(2, 20, 15)), ende_bestaetigt: true, menge_mm: 1.3, schnee_cm_lo: 0, schnee_cm_hi: 0, quelle: 'geosphere-nowcast' },
        { art: 'schnee', beginn: iso(um(2, 20, 15)), ende: iso(um(3, 1, 45)), ende_bestaetigt: true, menge_mm: 2.8, schnee_cm_lo: 1, schnee_cm_hi: 2, quelle: 'geosphere-nowcast' },
        { art: 'eisregen', beginn: iso(um(3, 4, 0)), ende: iso(um(3, 5, 45)), ende_bestaetigt: true, menge_mm: 0.2, schnee_cm_lo: 0, schnee_cm_hi: 0, quelle: 'geosphere-nowcast' },
      ],
      tage: [
        { tag: '2026-12-02', tmin: -0.9, tmax: 2.4, rr_summe: 4.1, schnee_cm_lo: 1, schnee_cm_hi: 2, abdeckung_pct: 100 },
        { tag: '2026-12-03', tmin: -2.6, tmax: 0.9, rr_summe: 0.8, schnee_cm_lo: 0.2, schnee_cm_hi: 0.5, abdeckung_pct: 100 },
        { tag: '2026-12-04', tmin: -2.5, tmax: 1.2, rr_summe: 0, schnee_cm_lo: 0, schnee_cm_hi: 0, abdeckung_pct: 100 },
      ],
      amtlich: [
        { quelle: 'geosphere', typ: 4, stufe: 1, beginn: iso(um(3, 0, 0)), ende: iso(um(3, 11, 0)), text: 'Gefahr durch Glatteis. Gehwege und Straßen können spiegelglatt sein.', erstmals_at: iso(um(2, 15, 12)) },
      ],
    },
  };
  return { art: 'ok', d };
}

/**
 * „Heute kein Einsatz nötig“ der Leitung (Schnappschuss wie vom Server): 01.12. früh trocken für alle Objekte (Übersicht),
 * 02.12. vormittags vor dem Regen nur für p1 (Objekt-Seite) — dann stehen im Schnappschuss nur dieses Objekt + seine Zelle.
 */
function lage(pro: boolean, t: number, gemessenUm: number, q: string, art12: number, mm12: number, nurP1 = false): KeLage {
  const alle: Record<string, string | null> = { p0: 'z4864_1054', p1: 'z4864_1054', p2: 'z4864_1055', p3: null };
  const objekte = nurP1 ? { p1: alle.p1 } : alle;
  return {
    pro,
    objekte: pro ? objekte : Object.fromEntries(Object.keys(objekte).map((k) => [k, null])),
    zellen: pro
      ? [
          { z: 'z4864_1054', land: 'AT', gemeinde: 'Musterhausen', prognose: { stand: iso(gemessenUm + 5 * 60_000), q: 'geosphere', t, a12: 0, u12: 0, art12, mm12 }, gemessen: { ts: gemessenUm / 1000, t, mm: 0, q } },
          ...(nurP1 ? [] : [{ z: 'z4864_1055', land: 'AT', gemeinde: 'Musterhausen', prognose: null, gemessen: { ts: gemessenUm / 1000, t: t - 0.3, mm: 0, q } }]),
        ]
      : [],
    warnungen: [],
  };
}
export function beispielKeinEinsatz(pro = true): KeinEinsatz[] {
  return [
    { id: 'k1', at: iso(um(1, 6, 20)), user_id: 'u1', name: 'Anna Muster', rolle: 'owner', objekt_id: null, notiz: 'Straßen trocken, Plusgrade.', entry_hash: '5e1f0c9a7b2d4e6f8a0b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f', lage: lage(pro, 3.4, um(1, 6, 0), 'a', 0, 0) },
    { id: 'k2', at: iso(um(2, 8, 10)), user_id: 'u2', name: 'Markus Berger', rolle: 'admin', objekt_id: 'p1', notiz: 'Trocken, Plusgrade. Abends neu prüfen — Regen angesagt.', entry_hash: 'a3c9e81f04d2b7c6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2', lage: lage(pro, 1.5, um(2, 8, 0), 'a', 1, 1.3, true) },
  ];
}

/** Akte-Eingabe: voll (Einsätze, Fahrt, Wetter), leer (Tag ohne Einsatz), gratis (ohne Wetter), fehlt (Server ohne Funktion) */
export function akteBeispiel(zustand: 'voll' | 'leer' | 'gratis' | 'fehlt' = 'voll'): AkteEingabe {
  return {
    org: BEISPIEL_ORG,
    objekt: BEISPIEL_OBJEKT,
    zeitpunkt: BEISPIEL_ZEITPUNKT,
    ops: zustand === 'leer' ? [] : BEISPIEL_EINSAETZE,
    fahrten: zustand === 'leer' ? [] : BEISPIEL_FAHRTEN,
    wetterJe: null,
    server: beispielServer(zustand === 'leer' ? 'voll' : zustand),
    // graue Zeile „kein Einsatz nötig“ (nur die im Zeitraum ± 24 Std.); Server ohne Teil 2 → null
    lagen: zustand === 'fehlt' ? null : lageZeilen(beispielKeinEinsatz(zustand !== 'gratis').filter((k) => Math.abs(Date.parse(k.at) - BEISPIEL_ZEITPUNKT) <= 86_400_000), 'p1', TZ),
    erstellt: um(11, 9, 15),
  };
}

export const BEISPIEL_OBJEKTE: Property[] = [
  objekt('p0', 'Gemeindeamt Hauptplatz', 'Hauptplatz 1, 1234 Musterhausen', { customer_name: 'Gemeinde Musterhausen', areas: 'Vorplatz, Stiegen', duty_times: { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' }, tour_pos: 1, zustaendig: ['u2', 'u3'] }),
  BEISPIEL_OBJEKT,
  objekt('p2', 'Billa-Parkplatz Wiener Straße', 'Wiener Straße 12, 1234 Musterhausen', { customer_name: 'Handelsfiliale', duty_times: { mo_fr: '05:30-21:00', sa: '05:30-18:00' }, tour_pos: 3 }),
  objekt('p3', 'Kindergarten Am Bach', 'Am Bach 3, 1234 Musterhausen', { lat: null, lng: null, tour_pos: 4, zustaendig: ['u3'] }),
  objekt('p4', 'Lagerhalle Süd (Vertrag beendet)', 'Industriestraße 9, 1234 Musterhausen', { active: false }),
];

export function planBeispiel(): PlanEingabe {
  return {
    org: BEISPIEL_ORG,
    objekte: BEISPIEL_OBJEKTE,
    strecken: [
      { id: 'r1', org_id: 'o1', name: 'Tour Nord', notes: null, length_m: 4200, source: 'objects', property_ids: ['p0', 'p1', 'p2'], active: true, created_at: '2026-10-05T08:00:00Z' },
      { id: 'r2', org_id: 'o1', name: 'Gehsteig Bahnhofstraße', notes: null, length_m: 850, source: 'recorded', property_ids: [], active: true, created_at: '2026-10-05T08:00:00Z' },
    ],
    team: [
      { u: 'u1', name: 'A. Muster', rolle: 'owner' },
      { u: 'u2', name: 'M. Berger', rolle: 'worker' },
      { u: 'u3', name: 'S. Huber', rolle: 'admin' },
    ],
    geraete: {
      pro: true,
      aktiv: 2,
      gesamt: 3,
      mitglieder: [
        { name: 'A. Muster', rolle: 'owner', status: 'aktiv', nachts: true },
        { name: 'S. Huber', rolle: 'admin', status: 'aktiv', nachts: true },
        { name: 'M. Berger', rolle: 'worker', status: 'bekommt_keine', nachts: null },
      ],
    },
    glaetteZeit: 165,
    weckStufe: 'auto',
    streumittelAus: ['Sole'],
    stand: um(11, 9, 15),
  };
}
