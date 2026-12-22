// WinterDex-Beispieldaten für den Beispiel-Zugang (NUR Dev-Server: /app/winterdex?beispiel, docs/beispiel-zugang.md).
// Erfundener Betrieb „Musterdienst Winterberg GmbH“ (AT) mit 15 Objekten, 4 Leuten, 2 Straßen-Touren und sechs Wochen
// Verlauf. Alles hängt an „jetzt“: In der letzten Nacht hat es geschneit, ein Teil der Objekte ist heute erledigt, einige
// sind noch offen, eins ist gerade in Arbeit. Personen und Orte erfunden, E-Mails unter .example, Vorwahl 0123.
import { HN_PROBE_FROST } from '../../winterdex/wetterDemo.ts';
import { betrieb, bsp, plus, type BeispielDaten, type Zeile } from './typen.ts';

const MIN = 60_000;
const STD = 60 * MIN;
const TAG = 24 * STD;
const JETZT = Date.now();
const iso = (ms: number) => new Date(ms).toISOString();
/** heute (bzw. vor n Tagen) um hh:mm Ortszeit */
const um = (tage: number, hh: number, mm: number): number => {
  const d = new Date(JETZT);
  d.setHours(hh, mm, 0, 0);
  d.setDate(d.getDate() - tage);
  return d.getTime();
};

const ORG = bsp(1, 40);
const SEIT = iso(um(78, 9, 20));
const TEAM = [
  { id: bsp(2, 401), email: 'buero@musterdienst.example', name: 'Eva Berger', role: 'owner' as const },
  { id: bsp(2, 402), email: 'm.huber@musterdienst.example', name: 'Max Huber', role: 'admin' as const },
  { id: bsp(2, 403), email: 'k.maier@musterdienst.example', name: 'Karin Maier', role: 'worker' as const },
  { id: bsp(2, 404), email: 'j.steiner@musterdienst.example', name: 'Jonas Steiner', role: 'worker' as const },
];

const B = betrieb({
  orgId: ORG,
  name: 'Musterdienst Winterberg GmbH',
  land: 'AT',
  address: 'Bauhofstraße 3, 1234 Musterhausen',
  seit: SEIT,
  extra: { is_pro: false, logo_url: null, brand_color: null, zeitzone: 'Europe/Vienna', berichtssprache: 'de', wiederhol_std: null, einsatz_freigabe: false, streumittel_aus: [], glaette_morgen_zeit: '02:45', weck_empfindlichkeit: 'normal', region: null, ausfuehrung_abfragen: true },
  team: TEAM.map((t, i) => ({ id: t.id, email: t.email, role: t.role, seit: iso(um(78 - i * 3, 9, 30)) })),
});

// ---------------------------------------------------------------------------------------------------- Objekte
type O = [name: string, adresse: string, kunde: string | null, flaechen: string | null, notiz?: string, aktiv?: boolean];
const OBJEKTE: O[] = [
  ['Rathaus', 'Hauptplatz 1, 1234 Musterhausen', 'Gemeinde Musterhausen', 'Vorplatz 420 m², Rampe, 2 Eingänge', 'Rampe zuerst, ab 06:30 Parteienverkehr.'],
  ['Volksschule Nord', 'Schulgasse 12, 1234 Musterhausen', 'Gemeinde Musterhausen', 'Zugang 180 m², Stiegen, Parkplatz', 'Muss vor 06:45 fertig sein.'],
  ['Wohnanlage Lindenhof', 'Lindenweg 4–8, 1234 Musterhausen', 'WEG Lindenhof, Hausverwaltung Beispiel', 'Gehsteig 95 m, 3 Zugänge, Tiefgarage'],
  ['Ärztezentrum Mitte', 'Bahnhofstraße 21, 1234 Musterhausen', 'Ärztezentrum Mitte GmbH', 'Eingang, 14 Stellplätze', 'Rollstuhlrampe rechts vom Eingang nur streuen, nicht fräsen.'],
  ['Kindergarten Süd', 'Gartenweg 6, 1234 Musterhausen', 'Gemeinde Musterhausen', 'Zugang 60 m²'],
  ['Pfarrheim', 'Kirchengasse 2, 1234 Musterhausen', 'Pfarre Musterhausen', 'Gehsteig 40 m, Stiege'],
  ['Supermarkt Industriestraße', 'Industriestraße 77a, 1234 Musterhausen', 'Beispielmarkt GmbH', 'Parkplatz 2.300 m², Einkaufswagen-Bereich', 'Schnee an die Nordseite schieben.'],
  ['Feuerwehrhaus', 'Florianiweg 1, 1234 Musterhausen', 'Gemeinde Musterhausen', 'Ausfahrt 300 m²', 'Ausfahrt immer zuerst.'],
  ['Wohnhaus Kirchengasse 9', 'Kirchengasse 9, 1234 Musterhausen', 'Fam. Beispiel', 'Gehsteig 22 m'],
  ['Bürohaus Technologiepark', 'Technologiepark 5, 1234 Musterhausen', 'Immo Muster KG', 'Zufahrt, 40 Stellplätze, Stiege'],
  ['Wohnanlage Sonnenhang', 'Sonnenhang 11–15, 1234 Musterhausen', 'WEG Sonnenhang', 'Steile Zufahrt 110 m, Gehsteig 60 m', 'Steil: Splitt statt Salz.'],
  ['Bahnhofplatz', 'Bahnhofplatz 1, 1234 Musterhausen', 'Gemeinde Musterhausen', 'Vorplatz 600 m², Bushaltestelle'],
  ['Seniorenheim Abendfrieden', 'Parkstraße 30, 1234 Musterhausen', 'Seniorenheim Abendfrieden', 'Rundweg 210 m, 2 Eingänge'],
  ['Autohaus Beispiel', 'Industriestraße 40, 1234 Musterhausen', 'Autohaus Beispiel GmbH', 'Verkaufsplatz 900 m²'],
  ['Sportplatz Tribüne', 'Sportplatzweg 3, 1234 Musterhausen', 'SV Musterhausen', 'Zugang 120 m²'],
  ['Altes Lager', 'Hafenstraße 3, 1234 Musterhausen', null, null, 'Vertrag im November beendet.', false],
];
const pid = (n: number) => bsp(3, 400 + n);
const lage = (n: number): [number, number] => [47.0705 + ((n * 37) % 11) * 0.0017, 15.4412 + ((n * 53) % 13) * 0.0021];
const property: Zeile[] = OBJEKTE.map(([name, address, kunde, flaechen, notiz, aktiv], i) => ({
  id: pid(i + 1),
  org_id: ORG,
  name,
  address,
  lat: lage(i + 1)[0],
  lng: lage(i + 1)[1],
  customer_name: kunde,
  customer_contact: kunde ? '0123 4567-10' : null,
  areas: flaechen,
  duty_times: { mo_fr: '06:00-22:00', sa: '06:00-22:00', so: '06:00-22:00' },
  notes: notiz ?? null,
  active: aktiv ?? true,
  created_at: plus(SEIT, 30 + i * 4),
  tour_pos: i + 1,
  zustaendig: null,
}));

// ---------------------------------------------------------------------------------------------------- Einsätze
const wetter = (t: number, schnee: number, code: number, at: string): Zeile => ({
  temp_c: t, apparent_c: t - 3, precip_mm: schnee ? schnee * 0.9 : 0, rain_mm: 0, snowfall_cm: schnee, wind_kmh: 9, code,
  today_min_c: t - 2, today_snowfall_cm: schnee * 4, today_precip_mm: schnee * 3, source: 'geosphere', fetched_at: at,
});
const operation: Zeile[] = [];
let opNr = 0;
function einsatz(objekt: number, start: number, dauerMin: number, wer: number, action: string, extra: Zeile = {}): void {
  opNr++;
  const at = iso(start);
  const [lat, lng] = lage(objekt);
  const streut = action === 'gritted' || action === 'cleared_gritted';
  operation.push({
    id: bsp(4, opNr), org_id: ORG, property_id: pid(objekt), started_at: at, ended_at: iso(start + dauerMin * MIN),
    lat, lng, gps_accuracy_m: 6, gps_at: at, gps_mocked: false, end_lat: lat, end_lng: lng, end_accuracy_m: 7, end_gps_at: iso(start + dauerMin * MIN), end_mocked: false,
    distance_m: 8, end_distance_m: 11, received_at: iso(start + (dauerMin + 1) * MIN), entry_hash: `${'3f9c1d7ab2e4'.repeat(5)}${String(opNr).padStart(4, '0')}`,
    nachgetragen: false, ausfuehrung: objekt === 7 || objekt === 14 ? 'fahrzeug' : objekt % 4 === 0 ? 'geraet' : 'hand',
    zustand: action === 'checked_no_action' ? 'trocken' : action === 'gritted' ? 'glaette' : 'schnee',
    action, grit_material: streut ? (objekt === 11 ? 'Splitt' : 'Salz') : null, grit_amount: streut ? `${8 + ((objekt * 5) % 9)} kg` : null,
    weather: wetter(action === 'checked_no_action' ? 1 : -4, action.startsWith('cleared') ? 1.4 : 0, action.startsWith('cleared') ? 73 : 3, at),
    notes: null, performed_by: TEAM[wer].id, performer_name: TEAM[wer].name, photo_urls: [],
    canceled: false, cancel_reason: null, canceled_at: null, created_at: at, ...extra,
  });
}
// Frühere Einsatznächte (Tage zurück): je Nacht der Großteil der Objekte
for (const t of [2, 3, 6, 9, 10, 14, 17, 18, 22, 27, 31, 36, 40]) {
  for (let o = 1; o <= 15; o++) {
    if ((o * 7 + t) % 5 === 0) continue;
    const start = um(t, 4, 5) + o * 13 * MIN;
    const art = (o + t) % 9 === 0 ? 'checked_no_action' : (o + t) % 4 === 0 ? 'gritted' : 'cleared_gritted';
    einsatz(o, start, 9 + (o % 5) * 3, 1 + ((o + t) % 3), art, t === 9 && o === 5 ? { canceled: true, cancel_reason: 'Falsches Objekt gewählt, richtig: Volksschule Nord', canceled_at: iso(start + 40 * MIN) } : {});
  }
}
// Heute früh: 9 Objekte erledigt (nur, was vor „jetzt“ liegt)
const HEUTE: [objekt: number, hh: number, mm: number, dauer: number, wer: number, art: string, notiz?: string][] = [
  [8, 3, 52, 14, 1, 'cleared_gritted', 'Ausfahrt frei, Randbereich nachgeräumt.'],
  [2, 4, 20, 22, 2, 'cleared_gritted'],
  [1, 4, 31, 19, 1, 'cleared_gritted'],
  [13, 4, 48, 26, 3, 'cleared_gritted', 'Rundweg hinten vereist, doppelt gestreut.'],
  [3, 5, 6, 24, 2, 'cleared'],
  [4, 5, 15, 12, 1, 'cleared_gritted'],
  [11, 5, 34, 28, 3, 'cleared_gritted'],
  [12, 5, 52, 17, 1, 'cleared_gritted'],
  [5, 6, 8, 10, 2, 'cleared_gritted'],
];
for (const [o, h, m, d, w, a, n] of HEUTE) if (um(0, h, m) < JETZT - d * MIN) einsatz(o, um(0, h, m), d, w, a, n ? { notes: n } : {});
operation.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));

// ---------------------------------------------------------------------------------------------------- Touren und Fahrten
const linie = (n: number, lat0: number, lng0: number): [number, number][] =>
  Array.from({ length: n }, (_, i) => [lat0 + Math.sin(i / 6) * 0.0016 + i * 0.00021, lng0 + i * 0.00034 + Math.cos(i / 5) * 0.0007] as [number, number]);
const TOUREN = [
  { nr: 1, name: 'Tour Ortsmitte', path: linie(70, 47.069, 15.438), strassen: ['Hauptplatz', 'Schulgasse', 'Bahnhofstraße', 'Kirchengasse', 'Lindenweg'], laenge: 6400 },
  { nr: 2, name: 'Tour Industriegebiet', path: linie(60, 47.078, 15.452), strassen: ['Industriestraße', 'Technologiepark', 'Hafenstraße'], laenge: 9100 },
];
const rid = (n: number) => bsp(5, 400 + n);
const teile = (t: (typeof TOUREN)[number]) => {
  const je = Math.floor((t.path.length - 1) / t.strassen.length);
  return t.strassen.map((name, i) => ({ name, von: i * je + (i ? 1 : 0), bis: (i + 1) * je }));
};
const route: Zeile[] = TOUREN.map((t) => ({
  id: rid(t.nr), org_id: ORG, name: t.name, notes: null, path: t.path, length_m: t.laenge, source: 'recorded', property_ids: [], active: true, created_at: plus(SEIT, 600 + t.nr * 20), abschnitte: teile(t),
}));
const route_run: Zeile[] = [];
let runNr = 0;
function fahrt(t: (typeof TOUREN)[number], start: number, wer: number, pct = 100): void {
  runNr++;
  const dauer = Math.round(t.laenge / 160);
  const spur = t.path.map(([a, b], i) => [a, b, Math.round((i / t.path.length) * dauer * 60), 6]);
  const st = teile(t);
  route_run.push({
    id: bsp(6, runNr), org_id: ORG, route_id: rid(t.nr), route_name: t.name, started_at: iso(start), ended_at: iso(start + dauer * MIN), gaps: [], gps_mocked: false,
    action: 'cleared_gritted', grit_material: 'Salz', grit_amount: `${Math.round(t.laenge / 25)} kg`, weather: wetter(-4, 1.2, 73, iso(start)), notes: null,
    performed_by: TEAM[wer].id, performer_name: TEAM[wer].name, canceled: false, cancel_reason: null, canceled_at: null, created_at: iso(start), received_at: iso(start + (dauer + 1) * MIN),
    track_length_m: Math.round(t.laenge * (pct / 100) * 1.06), coverage_pct: pct, missed_m: Math.round(t.laenge * (1 - pct / 100)), entry_hash: `${'a71e5c09d3b8'.repeat(5)}${String(runNr).padStart(4, '0')}`,
    nachgetragen: false, zustand: 'schnee', track: [spur], planned_path: t.path, missed: [], photo_urls: [],
    abschnitte: st.map((s, i) => ({ art: 'strasse', nr: i + 1, name: s.name, status: pct < 100 && i === st.length - 1 ? 'offen' : 'gefahren', von: s.von, bis: s.bis, pct: pct < 100 && i === st.length - 1 ? 0 : 100, m: Math.round(t.laenge / st.length), um: iso(start + ((i + 1) / st.length) * dauer * MIN) })),
  });
}
for (const t of [2, 3, 6, 9, 10, 14, 17, 18, 22, 27]) {
  fahrt(TOUREN[0], um(t, 3, 40), 1);
  fahrt(TOUREN[1], um(t, 4, 50), 3, t === 6 ? 84 : 100);
}
if (um(0, 3, 5) + 60 * MIN < JETZT) fahrt(TOUREN[0], um(0, 3, 5), 1);
route_run.sort((a, b) => String(b.started_at).localeCompare(String(a.started_at)));

// ---------------------------------------------------------------------------------------------------- Antworten des Servers
/** Echte Vorhersage der Wetter-Probe auf die laufende Stunde verschoben, Ampel je Objekt des Beispiel-Betriebs */
function heuteNacht(): unknown {
  const d = JSON.parse(JSON.stringify(HN_PROBE_FROST)) as { stand_at: string; stunden: { ts: string }[]; glaette?: { phasen?: { von: string; bis: string }[] }; je_ort: unknown[]; gebiet: Record<string, unknown> };
  const schieb = Math.floor(JETZT / STD) * STD - Date.parse(d.stunden[0].ts);
  const s = (x: string) => iso(Date.parse(x) + schieb);
  d.stand_at = iso(JETZT - 6 * MIN);
  d.stunden = d.stunden.map((x) => ({ ...x, ts: s(x.ts) }));
  if (d.glaette?.phasen) d.glaette.phasen = d.glaette.phasen.map((p) => ({ ...p, von: s(p.von), bis: s(p.bis) }));
  d.je_ort = OBJEKTE.slice(0, 15).map((_, i) => ({ art: 'objekt', ampel: 1, grund: null, ref_id: pid(i + 1) }));
  d.gebiet = { ...d.gebiet, objekte: 15, strecken: 2, spanne_km: 3 };
  return d;
}
function teamStand(t: Record<string, Zeile[]>): unknown {
  const tagAb = um(0, 0, 0);
  const ops = t.operation ?? [];
  return {
    v: 1, gleich: false, tag_ab: iso(tagAb), mitglieder: 4, fm: false, ea: [], wetter: 'an',
    o: (t.property ?? []).filter((p) => p.active).map((p) => {
      const l = ops.find((o) => o.property_id === p.id && !o.canceled);
      const heute = !!l && Date.parse(String(l.started_at)) >= tagAb;
      return {
        id: p.id, offen: !heute, g: 'tag', r: false,
        l: l ? { s: l.started_at, t: l.ended_at, n: l.performer_name, ich: l.performed_by === TEAM[0].id } : null,
        d: p.id === pid(7) && !heute ? [{ n: 'Jonas Steiner', ich: false, seit: iso(JETZT - 12 * MIN) }] : [],
      };
    }),
  };
}
const mitteilung = (id: number, kart: string, art_name: string, titel: string, text: string, vorStd: number) => ({ id, kart, art_name, titel, text, kurz: text, zeit: iso(JETZT - vorStd * STD), kritisch: false });
const LINKS: [objekt: number, token: string, abrufe: number, vorTagen: number | null][] = [
  [3, 'BeispielLindenhof000000000000001', 14, 1],
  [4, 'BeispielAerztezentrum00000000002', 3, 6],
  [13, 'BeispielSeniorenheim000000000003', 0, null],
];
const linkZeile = ([o, token, abrufe, tage]: (typeof LINKS)[number]) => ({
  property_id: pid(o), token, namen: 'kuerzel', gueltig_bis: null, erstellt_at: iso(um(30, 10, 0)), abrufe, zuletzt_abgerufen_at: tage === null ? null : iso(um(tage, 16, 12)), abgelaufen: false,
  objekt: OBJEKTE[o - 1][0], adresse: OBJEKTE[o - 1][1], objekt_aktiv: true,
});

export const daten: BeispielDaten = {
  app: 'winterdex',
  nutzer: { id: TEAM[0].id, email: TEAM[0].email },
  tabellen: { org: B.org, membership: B.membership, property, operation, route, route_run, route_run_strassen: [], wetter_push: [], wetter_beleg: [], kein_einsatz: [] },
  rpc: {
    list_members: () => B.mitglieder,
    team_code: () => [{ code: 'WINTER-4821', expires_at: iso(JETZT + 21 * TAG), use_count: 3 }],
    team_namen: () => ({ m: TEAM.map((m) => ({ u: m.id, n: m.name, rolle: m.role })) }),
    sync_seat_limit: () => [{ seat_limit: 20, members: 3 }],
    gratis_lage: () => ({ pro: true, aktive_objekte: 15, aktive_strecken: 2, limit_objekte: 2, limit_strecken: 1, frist_bis: null, bestandsschutz: false, gesperrt_objekte: false, gesperrt_strecken: false }),
    heute_nacht: () => heuteNacht(),
    team_stand: (_a, t) => teamStand(t),
    tour_lauf_stand: () => [{ id: bsp(7, 1), route_id: rid(2), ich: false, name: 'Jonas Steiner', art: 'tour', gestartet: iso(JETZT - 34 * MIN), herzschlag: iso(JETZT - 1 * MIN), fertig: 1, gesamt: 3, status: 'laeuft', beendet: null }],
    wetter_guide_geraete: () => ({ pro: true, aktiv: 3, gesamt: 4, mitglieder: TEAM.map((m, i) => ({ name: m.name, rolle: m.role, status: i === 3 ? 'bekommt_keine' : 'aktiv', nachts: i !== 2 })) }),
    kunden_link_liste: () => LINKS.map(linkZeile),
    kunden_link_stand: (a) => LINKS.map(linkZeile).find((l) => l.property_id === a.p_property) ?? null,
    meine_mitteilungen: () => ({
      v: 1,
      mitteilungen: [
        mitteilung(83, 'K10', 'Schnee-Wecker', 'Schnee-Wecker', 'Schneefall setzt ein: ca. 3–5 cm bis 05:00 bei 15 Objekten.', 4.4),
        mitteilung(82, 'K1', 'Vorabend-Lage', 'Heute Nacht Schnee erwartet', 'Heute Nacht Schnee ab ca. 02:00, bis zu 5 cm. Frühwarnung um 02:45, falls es glatt wird.', 13),
        mitteilung(79, 'K2', 'Glätte-Frühwarnung', 'Glätte-Frühwarnung', 'Glätte bis ca. 09:00 möglich, 15 Objekte betroffen.', 53),
      ],
    }),
  },
};

// Ganz neuer Betrieb (noch kein Objekt, kein Einsatz, niemand im Team): vor dem Laden `__beispielNeu = true` setzen;
// `__beispielNeu = 'konto'` = frisches Google-Konto ganz ohne Betrieb (Erststart)
const beispielNeu = (globalThis as { __beispielNeu?: boolean | 'konto' }).__beispielNeu;
if (beispielNeu === 'konto') {
  daten.tabellen.org = [];
  daten.tabellen.membership = [];
  daten.nutzer = { ...daten.nutzer, name: 'Max Huber' };
}
if (beispielNeu) {
  for (const t of ['property', 'operation', 'route', 'route_run']) daten.tabellen[t] = [];
  Object.assign(daten.rpc!, {
    kunden_link_liste: () => [],
    kunden_link_stand: () => null,
    tour_lauf_stand: () => [],
    list_members: () => [(B.mitglieder as unknown[])[0]],
    team_namen: () => ({ m: [{ u: TEAM[0].id, n: TEAM[0].name, rolle: 'owner' }] }),
    team_stand: () => ({ mitglieder: 1 }),
    meine_mitteilungen: () => ({ v: 1, mitteilungen: [] }),
  });
}
