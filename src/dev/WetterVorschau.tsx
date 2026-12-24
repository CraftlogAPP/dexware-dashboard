// Nur Entwicklung: /vorschau?app=winterdex&seite=wetter[&zustand=…][&rolle=owner|admin|worker][&breit=1]
// Wetter-Guide mit Beispieldaten (echte Antworten der WinterDex-Proben, src/winterdex/wetterDemo.ts): Karte „Heute Nacht“
// in allen Zuständen, Wetterverlauf im Einsatz-/Fahrt-Detail, Team-Karte „Wetter-Guide“. Kein Server, kein Login.
//   zustand = eisregen (Standard, Pro, Frühwarnung voraussichtlich ja) | gruen | free | de | neu | gestoert | offline |
//             ohne-standort | gesendet | tag (Vormittag, „noch 2 von 3 offen“) | alt (Fr 10:30: amtliche Warnung vom Vortag
//             abgelaufen → steht nicht mehr da, nur der laufende Schneefall und „Alle Mitteilungen ›“; Alex 27.11.) |
//             reif (Alex' Bildschirmfoto 30.11.) | unbekannt (Stufe unbekannt, halbe Werte) | leer (Stand da, keine
//             Stundenwerte) | fehler (Abruf gescheitert); &hell=1 = helle Tokens (01.12.) | frost (Wetter-Detail 01.12.:
//             echte Vorhersage einer AT-Zelle heute Abend, −12 °C, klar — Glätte-Art, Verlauf, Streumittel) | frost-vorher
//             (derselbe Lauf ohne Glätte-Art, wie bisher) | Stufe 2 (02.12., Lage-Art, Kontroll-Status, Szenen-Streifen; auf
//             Grundlage derselben echten Vorhersage, Zeiten verschoben): bestand (06:40, Dauerfrost, Altschnee, 3 von 4
//             kontrolliert) | tauen (15:32, Schmelzwasser) | neuschnee (21:32, Schnee + Altschnee) | reif-klar (19:32, nur
//             Reif, klare Nacht) | plus (11:00, Plusgrade, ruhig); &streu=salz (Standard: nur Salz/Sole) | splitt | unbekannt
//   &land=DE: Team-Karte mit den Datenquellen eines Betriebs in Deutschland (Deutscher Wetterdienst zuerst)
import { APPS } from '../apps/registry';
import { useState } from 'react';
import { WifiOff } from 'lucide-react';
import { HeuteNachtKarte, KarteOhneWerte } from '../winterdex/HeuteNacht';
import { heuteNachtLesen, kontrollStand, uhrzeit, type HeuteNacht, type HnKontrollStand, type HnLageArt, type HnOp } from '../winterdex/heuteNachtDaten';
import { WetterVerlauf } from '../winterdex/WetterZeitleiste';
import { WeckWahl, WetterGuideTeil } from '../winterdex/GlaetteFruehwarnung';
import { WECK_STUFEN, type WeckStufe } from '../winterdex/weckEmpfindlichkeit';
import { belegLesen, type WetterBeleg } from '../winterdex/wetterBeleg';
import { BELEGE_PROBE, HN_PROBE, HN_PROBE_DE, HN_PROBE_FROST, HN_PROBE_FROST_VORHER } from '../winterdex/wetterDemo';
import type { GuideStand } from '../winterdex/wetterGuide';

const TZ = 'Europe/Vienna';
/** 25.11.2026 22:32 Ortszeit — 5 Minuten nach dem Stand der Probe */
const ABEND = Date.parse('2026-11-25T21:32:00Z');
/** 26.11.2026 09:40 Ortszeit */
const VORMITTAG = Date.parse('2026-11-26T08:40:00Z');

const H = 3_600_000;
const VOR_ORT = 'Ob dort noch Eis liegt, kann keine App aus der Ferne wissen – das zeigt nur die Kontrolle vor Ort.';
/** Alle Zeitpunkte der Probe um `ms` verschieben (dieselbe echte Vorhersage zu einer anderen Uhrzeit ansehen). */
function verschoben(d: HeuteNacht, ms: number): HeuteNacht {
  const s = (iso: string) => new Date(Date.parse(iso) + ms).toISOString();
  return {
    ...d,
    stand_at: d.stand_at ? s(d.stand_at) : null,
    stunden: d.stunden.map((x) => ({ ...x, ts: s(x.ts) })),
    glaette: d.glaette ? { ...d.glaette, phasen: d.glaette.phasen.map((p) => ({ ...p, von: s(p.von), bis: s(p.bis) })) } : null,
  };
}
/** Lage-Satz wie der Server („Kein Niederschlag, Tiefstwert ca. −12 °C gegen 05:00.“) aus den ersten 12 Stunden. */
function trockenSatz(d: HeuteNacht, zusatz = ''): string {
  const z = d.stunden.slice(0, 12).filter((x) => x.t !== null);
  const m = z.reduce((a, b) => ((b.t as number) < (a.t as number) ? b : a), z[0]);
  const t = Math.round(m.t as number);
  return `Kein Niederschlag, Tiefstwert ca. ${t < 0 ? '−' : ''}${Math.abs(t)} °C gegen ${uhrzeit(Date.parse(m.ts), TZ)}${zusatz}.`;
}
/** Stufe 2: Probe + Lage-Art + Änderungen je Zustand (bestand, tauen, neuschnee, reif-klar, plus) */
function stufe2(zustand: string): { d: HeuteNacht; jetzt: number; ops: HnOp[] | null } {
  const basis = heuteNachtLesen(HN_PROBE_FROST)!;
  const ids = basis.je_ort.map((o) => o.ref_id);
  const phase = (von: string, bis: string, g: string, titel: string, umfang: 'stellenweise' | 'verbreitet' | null, werte: string) => ({ von, bis, g, titel, umfang, werte });
  if (zustand === 'bestand') {
    // 06:40 Ortszeit: Dauerfrost seit 4 Tagen, Altschnee vom 26.11., trocken — 3 von 4 betroffenen heute schon kontrolliert/gestreut.
    // Dieselbe echte Vorhersage ab 06:00 (die Stunden davor sind dann vorbei)
    const d = structuredClone(basis);
    d.stand_at = '2026-12-02T05:27:24+00:00';
    d.stunden = d.stunden.slice(11).map((x) => ({ ...x, grund: 'f' }));
    d.glaette = {
      ...d.glaette!,
      g: 'f',
      titel: 'Frost ohne Niederschlag',
      umfang: 'stellenweise',
      satz: 'Glatt vor allem an nassen Stellen wie Rinnen, Schatten, Brücken und Tropfstellen.',
      phasen: [phase(d.stunden[0].ts, d.stunden[12].ts, 'f', 'Frost ohne Niederschlag', 'stellenweise', '−12 bis −8 °C · Luft trocken (Taupunkt-Abstand ca. 4 K) · klar · windstill')],
    };
    d.lage = { ...d.lage, satz: trockenSatz(d) };
    d.morgen = { ...d.morgen, erwartet: null, grund: null, gesendet_at: '2026-12-02T01:45:00Z' };
    const la: HnLageArt = {
      k: 'b',
      titel: 'Bestehende Glätte',
      satz: 'Kein Neuschnee erwartet, Dauerfrost seit 4 Tagen – wo noch Eis oder Altschnee vom 26.11. liegt, bleibt es glatt. Kontrollieren und gezielt nachstreuen.',
      grundlage: 'Grundlage: Schneefall am 26.11. (ca. 3–10 cm) · seither tagsüber höchstens +3 °C · Dauerfrost seit 4 Tagen · Messstation ca. 5 km entfernt: 5 cm Schnee.',
      vor_ort: VOR_ORT,
      f: 4,
    };
    d.lage_art = la;
    const op = (i: number, at: string, action: string, grit_material: string | null): HnOp => ({ property_id: ids[i], started_at: at, canceled: false, action, grit_material });
    return {
      d,
      jetzt: Date.parse('2026-12-02T05:40:00Z'),
      ops: [op(0, '2026-12-02T05:10:00Z', 'checked_no_action', null), op(1, '2026-12-02T04:40:00Z', 'gritted', 'Salz'), op(2, '2026-12-02T05:25:00Z', 'cleared_gritted', 'Splitt')],
    };
  }
  if (zustand === 'tauen') {
    // 15:32: nachmittags noch +2 °C, ab ca. 19:00 Frost — Schmelzwasser von Altschnee kann überfrieren
    const d = verschoben(basis, 20 * H);
    const temps = [2.4, 2.0, 1.3, 0.6, 0.1, -0.4, -0.9, -1.3, -1.8, -2.2, -2.5, -2.8];
    d.stunden = d.stunden.map((x, i) => ({ ...x, t: temps[i] ?? -3, ampel: i < 4 ? 0 : 1, grund: i < 4 ? 'b' : 'f' }));
    d.ampel_gesamt = 1;
    d.glaette = {
      ...d.glaette!,
      g: 'f',
      titel: 'Frost ohne Niederschlag',
      umfang: 'stellenweise',
      satz: 'Ab ca. 19:00 – glatt vor allem an nassen Stellen wie Rinnen, Schatten, Brücken und Tropfstellen.',
      streu: null,
      phasen: [
        phase(d.stunden[0].ts, d.stunden[4].ts, 'b', 'Plusgrade', null, '+1 bis +2 °C · Luft feucht (Taupunkt-Abstand ca. 2 K) · teils bewölkt · windstill'),
        phase(d.stunden[4].ts, d.stunden[12].ts, 'f', 'Frost ohne Niederschlag', 'stellenweise', '−3 bis 0 °C · Luft feucht (Taupunkt-Abstand ca. 2 K) · klar · windstill'),
      ],
    };
    d.lage = { ...d.lage, satz: trockenSatz(d) };
    d.morgen = { ...d.morgen, erwartet: 'nein', grund: null };
    d.lage_art = {
      k: 't',
      titel: 'Schmelzwasser kann überfrieren',
      satz: 'Tagsüber Tauwetter, danach wieder Frost – Schmelzwasser von Eis und Altschnee vom 26.11. kann überfrieren. Kontrollieren und gezielt nachstreuen.',
      grundlage: 'Grundlage: Schneefall am 26.11. (ca. 8–17 cm) · seither tagsüber höchstens +2 °C.',
      vor_ort: VOR_ORT,
      f: null,
    };
    return { d, jetzt: Date.parse('2026-12-02T14:32:00Z'), ops: null };
  }
  if (zustand === 'neuschnee') {
    // 21:32: Schneefall ab ca. 23:00, dazu Altschnee vom 26.11.
    const d = verschoben(basis, 26 * H);
    d.stunden = d.stunden.map((x, i) => {
      const schnee = i >= 2 && i <= 9;
      return {
        ...x,
        t: schnee ? -2.4 - (i % 3) * 0.3 : (x.t ?? -3) / 3,
        mm: schnee ? 0.6 + (i % 2) * 0.3 : 0,
        art: schnee ? 'schnee' : 'trocken',
        schnee_cm: schnee ? [0.4 + (i % 2) * 0.2, 0.8 + (i % 2) * 0.3] : null,
        ampel: schnee ? 2 : 1,
        grund: schnee ? 's' : 'f',
      };
    });
    d.ampel_gesamt = 2;
    d.glaette = {
      ...d.glaette!,
      g: 's',
      titel: 'Schneeglätte',
      umfang: 'verbreitet',
      satz: 'Ab ca. 23:00 – glatt auf allen ungeräumten Flächen.',
      streu: null,
      phasen: [
        phase(d.stunden[0].ts, d.stunden[2].ts, 'f', 'Frost ohne Niederschlag', 'stellenweise', 'ca. −1 °C · Luft feucht (Taupunkt-Abstand ca. 1 K) · bewölkt · windstill'),
        phase(d.stunden[2].ts, d.stunden[10].ts, 's', 'Schneeglätte', 'verbreitet', '−3 bis −2 °C · Luft sehr feucht (Taupunkt-Abstand unter 1 K) · bewölkt · Wind bis ca. 15 km/h'),
        phase(d.stunden[10].ts, d.stunden[12].ts, 'f', 'Frost ohne Niederschlag', 'stellenweise', 'ca. −1 °C · Luft feucht (Taupunkt-Abstand ca. 2 K) · bewölkt · windstill'),
      ],
    };
    d.lage = { ...d.lage, satz: `Schneefall ab ca. ${uhrzeit(Date.parse(d.stunden[2].ts), TZ)}, bis ${uhrzeit(Date.parse(d.stunden[10].ts), TZ)} ca. 3–6 cm.` };
    d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: 2 }));
    d.morgen = { ...d.morgen, erwartet: 'ja', grund: 'Neuschnee ca. 3–6 cm bis 08:00' };
    d.lage_art = {
      k: 'bn',
      titel: 'Bestehende und neue Glätte',
      satz: 'Dazu: wo noch Eis oder Altschnee vom 26.11. liegt, bleibt es glatt.',
      grundlage: 'Grundlage: Schneefall am 26.11. (ca. 3–10 cm) · seither tagsüber höchstens +2 °C.',
      vor_ort: VOR_ORT,
      f: null,
    };
    return { d, jetzt: Date.parse('2026-12-02T20:32:00Z'), ops: null };
  }
  if (zustand === 'plus') {
    // 11:00: Plusgrade, trocken — keine Glätte-Art, keine Lage-Art, Streifen ruhig (nur Temperaturverlauf)
    const d = verschoben(basis, 16 * H);
    d.stunden = d.stunden.map((x, i) => ({ ...x, t: 6 - i * 0.25, ampel: 0, art: 'trocken', mm: 0, grund: 'b' }));
    d.ampel_gesamt = 0;
    d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: 0 }));
    d.glaette = { ...d.glaette!, g: null, titel: null, umfang: null, satz: null, streu: null, phasen: [phase(d.stunden[0].ts, d.stunden[12].ts, 'b', 'Plusgrade', null, '+3 bis +6 °C · Luft trocken (Taupunkt-Abstand ca. 5 K) · teils bewölkt · Wind bis ca. 10 km/h')] };
    d.lage = { satz: trockenSatz(d), betroffen_orte: '0 von 4' };
    d.morgen = { ...d.morgen, erwartet: 'nein', grund: null };
    d.lage_art = null;
    return { d, jetzt: Date.parse('2026-12-02T10:00:00Z'), ops: null };
  }
  // reif-klar: die echte Vorhersage 19:32 — Reif bei klarer Nacht, kein Niederschlag, keine Altschnee-Grundlage
  const d = structuredClone(basis);
  d.glaette = { ...d.glaette!, g: 'k', titel: 'Reif bei klarer Nacht', satz: 'Ab ca. 20:00 – Flächen kühlen stärker aus als die Luft, glatt vor allem auf Brücken und freien Flächen.' };
  d.lage_art = { k: 'n', titel: 'Neue Glätte', satz: 'Nur Reif möglich, kein Niederschlag erwartet – kontrollieren und gezielt streuen.', grundlage: null, vor_ort: VOR_ORT, f: null };
  return { d, jetzt: Date.parse('2026-12-01T18:32:00Z'), ops: null };
}

function hnFuer(zustand: string): { d: HeuteNacht; jetzt: number; offline: number | null; erledigt: Set<string> | null; kontrolle?: HnKontrollStand | null } {
  if (['bestand', 'tauen', 'neuschnee', 'reif-klar', 'plus'].includes(zustand)) {
    const s = stufe2(zustand);
    return { d: s.d, jetzt: s.jetzt, offline: null, erledigt: null, kontrolle: kontrollStand(s.d, s.ops, s.jetzt, TZ, { offen: new Set(), sicher: new Set(s.d.je_ort.map((o) => o.ref_id)) }) };
  }
  if (zustand === 'frost' || zustand === 'frost-vorher') {
    // Wetter-Detail: echte Vorhersage 01.12.2026 (Lauf 18:27 UTC), 5 Minuten danach angesehen
    const d = heuteNachtLesen(zustand === 'frost' ? HN_PROBE_FROST : HN_PROBE_FROST_VORHER)!;
    return { d, jetzt: Date.parse('2026-12-01T18:32:00Z'), offline: null, erledigt: null };
  }
  const basis = heuteNachtLesen(zustand === 'de' ? HN_PROBE_DE : HN_PROBE)!;
  const d: HeuteNacht = structuredClone(basis);
  d.karte_live = true;
  d.morgen = { ...d.morgen, pro: true, erwartet: 'ja', grund: 'gefrierender Regen seit ca. 21:30, Glatteis möglich' };
  d.ereignisse = [
    {
      art: 'eisregen',
      status: 'laeuft',
      beginn: '2026-11-25T20:30:00Z',
      ende: '2026-11-26T02:00:00Z',
      menge_klasse: null,
      objekte: 1,
      strecken: 0,
      gemeinde: 'Musterhausen',
      mitteilung: {
        art: 'K5',
        at: '2026-11-25T20:42:00Z',
        titel: 'Achtung Glatteis',
        text: 'Gefrierender Regen ab ca. 21:30 erwartet – 1 Objekt (Musterhausen). Vorbeugend streuen.',
      },
    },
  ];
  let jetzt = ABEND;
  let offline: number | null = null;
  let erledigt: Set<string> | null = null;
  switch (zustand) {
    case 'gruen':
      d.stunden = d.stunden.map((s) => ({ ...s, ampel: 0, art: 'trocken', mm: 0, schnee_cm: null, t: (s.t ?? 0) + 4 }));
      d.ampel_gesamt = 0;
      d.lage = { satz: 'Kein Niederschlag, Tiefstwert ca. 2 °C gegen 06:00.', betroffen_orte: '0 von 3' };
      d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: 0 }));
      d.amtlich = [];
      d.morgen = { ...d.morgen, erwartet: 'nein', grund: null };
      d.ereignisse = [];
      break;
    case 'free':
      d.morgen = { ...d.morgen, pro: false };
      d.ereignisse = null; // Paywall: der Server schickt ohne Pro keine Ereignisse
      break;
    case 'de':
      d.morgen = { ...d.morgen, erwartet: 'knapp', grund: 'Reif möglich (Tiefstwert ca. −4 °C)' };
      d.ereignisse = [];
      break;
    case 'neu':
      d.stand_at = null;
      d.stunden = d.stunden.map((s) => ({ ...s, ampel: null, t: null, mm: null, art: null, schnee_cm: null }));
      d.ampel_gesamt = null;
      d.lage = { satz: null, betroffen_orte: null };
      d.morgen = { ...d.morgen, erwartet: null, grund: null };
      d.ereignisse = [];
      break;
    case 'gestoert':
      d.guide_gestoert_seit = '2026-11-25T20:15:00Z';
      jetzt = ABEND + 5 * 3_600_000;
      break;
    case 'offline':
      offline = ABEND - 50 * 60_000;
      break;
    case 'ohne-standort':
      d.gebiet = { ...d.gebiet, zellen: 0, objekte: 0 };
      d.ohne_standort_n = 4;
      break;
    case 'gesendet':
      d.morgen = { ...d.morgen, gesendet_at: '2026-11-26T01:45:00Z' };
      jetzt = Date.parse('2026-11-26T02:10:00Z');
      break;
    case 'abend-gruen':
      // 17:00: die nächsten 12 Std. trocken (grün), Frühwarnung bis 10:00 erwartet „ja“ (Schnee ab 06:00) → nie „✓“, gelb + offen
      jetzt = Date.parse('2026-11-26T16:00:00Z');
      d.stand_at = '2026-11-26T15:57:00Z';
      d.stunden = d.stunden.map((s, i) => (i < 12 ? { ...s, ampel: 0, art: 'trocken', mm: 0, schnee_cm: null } : s));
      d.ampel_gesamt = 0;
      d.lage = { satz: 'Kein Niederschlag, Tiefstwert ca. −1 °C gegen 04:00.', betroffen_orte: '0 von 3' };
      d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: 0 }));
      d.amtlich = [];
      d.morgen = { ...d.morgen, erwartet: 'ja', grund: 'Schneefall ab ca. 06:00, bis 10:00 ca. 1–3 cm' };
      d.ereignisse = [];
      break;
    case 'alt':
      // Alex' Fall 27.11.: amtliches Ereignis lief bis Fr 08:00 (Wortlaut der Mitteilung von Do 07:12) — Fr 10:30 nicht mehr da
      jetzt = Date.parse('2026-11-27T09:30:00Z');
      d.stand_at = '2026-11-27T09:27:00Z';
      d.amtlich = [{ typ: 3, stufe: 1, von: '2026-11-25T23:00:00Z', bis: '2026-11-27T07:00:00Z', text: null, gemeinde: 'Musterhausen' }];
      d.ereignisse = [
        {
          art: 'amtlich',
          status: 'laeuft',
          beginn: '2026-11-25T23:00:00Z',
          ende: '2026-11-27T07:00:00Z',
          menge_klasse: null,
          objekte: 1,
          strecken: 0,
          gemeinde: 'Musterhausen',
          mitteilung: {
            art: 'K9',
            at: '2026-11-26T06:12:00Z',
            titel: 'Amtliche Warnung',
            text: 'Gelbe Schneewarnung von Do, 26.11.2026 00:00 bis Do, 26.11.2026 14:00 – Musterhausen (GeoSphere Austria). 1 Objekt betroffen.',
          },
        },
        { art: 'schnee', status: 'laeuft', beginn: '2026-11-27T09:15:00Z', ende: null, menge_klasse: 1, objekte: 3, strecken: 0, gemeinde: 'Musterhausen', mitteilung: null },
      ];
      break;
    case 'tag':
      jetzt = VORMITTAG;
      d.stand_at = '2026-11-26T08:27:00Z';
      d.ohne_standort_n = 1;
      erledigt = new Set([d.je_ort[0]?.ref_id ?? '']);
      break;
    case 'unbekannt':
      // Stufe unbekannt (Server ohne Bewertung): erste 6 Std. Temperaturen ohne Stufe, danach gar nichts
      d.stunden = d.stunden.map((s, i) => (i < 6 ? { ...s, ampel: null } : { ...s, ampel: null, t: null, mm: null, art: null, schnee_cm: null }));
      d.ampel_gesamt = null;
      d.lage = { satz: null, betroffen_orte: null };
      d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: null }));
      d.amtlich = [];
      d.morgen = { ...d.morgen, erwartet: null, grund: null };
      d.ereignisse = [];
      break;
    case 'leer':
      // Stand da, aber keine einzige Stundenzahl → keine Zeitleiste, nie „? ? ? ?“
      d.stunden = d.stunden.map((s) => ({ ...s, ampel: null, t: null, mm: null, art: null, schnee_cm: null }));
      d.ampel_gesamt = null;
      d.lage = { satz: null, betroffen_orte: null };
      d.je_ort = d.je_ort.map((o) => ({ ...o, ampel: null }));
      d.amtlich = [];
      d.morgen = { ...d.morgen, erwartet: null, grund: null };
      d.ereignisse = [];
      break;
    case 'reif': {
      // Alex' Bildschirmfoto 30.11.2026 16:29: trockene Frostnacht, 16 Uhr noch keine Gefahr, ab 17 Uhr „Glätte möglich“
      // (Reif), Wetter-Guide gestört seit 08:27, 4 Objekte betroffen, Wetter-Guide auf 0 von 1 Handys
      jetzt = Date.parse('2026-11-30T15:29:00Z');
      d.stand_at = '2026-11-30T13:12:00Z';
      d.guide_gestoert_seit = '2026-11-30T07:27:00Z';
      const temps = [0, -1, -2, -2, -3, -3, -3, -4, -4, -4, -4, -5];
      d.stunden = temps.map((t, i) => ({
        ts: new Date(Date.parse('2026-11-30T15:00:00Z') + i * 3_600_000).toISOString(),
        t: t - 0.2,
        mm: 0,
        schnee_cm: null,
        art: 'trocken',
        ampel: i === 0 ? 0 : 1,
        grund: null,
      }));
      d.ampel_gesamt = 1;
      d.lage = { satz: 'Kein Niederschlag, Tiefstwert ca. −2 °C gegen 21:00 – Reif möglich.', betroffen_orte: null };
      d.gebiet = { ...d.gebiet, spanne_km: 4 };
      d.je_ort = [1, 2, 3, 4].map((n) => ({ art: 'objekt', ref_id: `d0000000-0000-4000-8000-00000000000${n}`, ampel: 1, grund: null }));
      d.amtlich = [];
      d.morgen = { ...d.morgen, erwartet: null, grund: null };
      d.ereignisse = [];
      break;
    }
  }
  return { d, jetzt, offline, erledigt };
}

const GUIDE_DEMO: GuideStand = {
  live: true,
  geraete: {
    pro: true,
    aktiv: 3,
    gesamt: 5,
    mitglieder: [
      { name: 'inhaber@musterbetrieb.example', rolle: 'owner', status: 'aktiv', nachts: true },
      { name: 'verwaltung@musterbetrieb.example', rolle: 'admin', status: 'aktiv', nachts: true },
      { name: 'fahrer1@musterbetrieb.example', rolle: 'worker', status: 'aktiv', nachts: false },
      { name: 'fahrer2@musterbetrieb.example', rolle: 'worker', status: 'bekommt_keine', nachts: null },
      { name: 'fahrer3@musterbetrieb.example', rolle: 'worker', status: 'zustellung_fehlgeschlagen', nachts: true },
    ],
  },
  mitteilungen: [
    {
      id: 3,
      kart: 'K5',
      titel: 'Achtung Glatteis',
      text: 'Gefrierender Regen ab ca. 21:30 erwartet – 1 Objekt (Musterhausen). Vorbeugend streuen.',
      geraete: 3,
      status: 'gesendet',
      erstellt_at: '2026-11-25T20:42:00Z',
      gesendet_at: '2026-11-25T20:42:05Z',
    },
    {
      id: 2,
      kart: 'K9',
      titel: 'Amtliche Warnung',
      text: 'Gelbe Glatteiswarnung von Do, 26.11.2026 00:00 bis Do, 26.11.2026 09:00 – Musterhausen (GeoSphere Austria). 1 Objekt betroffen.',
      geraete: 3,
      status: 'gesendet',
      erstellt_at: '2026-11-25T17:12:00Z',
      gesendet_at: '2026-11-25T17:12:03Z',
    },
    {
      id: 1,
      kart: 'TEST',
      titel: 'Glätte-Frühwarnung (Test)',
      text: 'So kommt deine Warnung an. Echte Warnungen kommen nur bei Gefahr.',
      geraete: 1,
      status: 'gesendet',
      erstellt_at: '2026-11-25T16:02:00Z',
      gesendet_at: '2026-11-25T16:02:01Z',
    },
  ],
};

export function WetterVorschau({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as React.CSSProperties;
  const zustand = params.get('zustand') ?? 'eisregen';
  const rolle = params.get('rolle') ?? 'owner';
  const { d, jetzt, offline, erledigt, kontrolle } = hnFuer(zustand);
  // Streumittel des Betriebs für den Vorschlag (Stufe 2): Standard „nur Salz und Sole“, splitt = alle an, unbekannt = Spalte fehlt
  const streu = params.get('streu') ?? 'salz';
  const streumittelAus = streu === 'unbekannt' ? null : streu === 'splitt' ? [] : ['Splitt', 'Granulat'];
  const belege = BELEGE_PROBE.map(belegLesen).filter((b): b is WetterBeleg => !!b);
  const einsatz = belege.find((b) => b.id === 101)!;
  const fahrt = belege.find((b) => b.run_id)!;
  const nachtrag = belege.find((b) => b.stufe === 'nachtrag')!;
  const links = {
    objekte: '/vorschau?app=winterdex&seite=wetter',
    team: '/vorschau?app=winterdex&seite=wetter#team',
    abo: '/vorschau?app=winterdex&seite=wetter',
    mitteilungen: '/vorschau?app=winterdex&seite=mitteilungen',
  };
  const teil = params.get('teil');
  // hell=1: helle Tokens wie im PinnDex-Bereich ([data-theme='light'] .app-scope) — der WinterDex-Bereich ist live dunkel
  const hell = params.get('hell') === '1';
  return (
    <div data-theme={hell ? 'light' : undefined} style={hell ? { background: '#f3f4f7', minHeight: '100vh' } : undefined}>
    <div className="app-scope" style={style}>
      <div className="page">
        {(!teil || teil === 'karte') && (
          <>
            <h1>Übersicht</h1>
            <p className="muted" style={{ marginTop: -6 }}>
              Vorschau Wetter-Guide · Zustand „{zustand}“ · Rolle {rolle}
            </p>
            {/* eingeklappt=1: wie im Außendienst (Karte startet immer eingeklappt); fehler = Abruf gescheitert, nichts gemerkt */}
            {zustand === 'fehler' ? (
              <KarteOhneWerte titel="Heute Nacht" icon={WifiOff} text="Wetter gerade nicht abrufbar – erneut beim nächsten Öffnen." />
            ) : (
            <HeuteNachtKarte
              d={d}
              jetzt={jetzt}
              tz={TZ}
              land={zustand === 'de' ? 'DE' : 'AT'}
              rolle={rolle}
              erledigt={erledigt}
              kontrolle={kontrolle ?? null}
              streumittelAus={streumittelAus}
              offlineSeit={offline}
              geraete={zustand === 'reif' && GUIDE_DEMO.geraete ? { ...GUIDE_DEMO.geraete, aktiv: 0, gesamt: 1 } : GUIDE_DEMO.geraete}
              links={links}
              eingeklappt={params.get('eingeklappt') === '1'}
              aufklappen={params.get('auf') === '1' ? 'vorschau' : null}
            />
            )}
            <div className="kpi-grid">
              <div className="kpi">
                <div className="kpi-label">Aktive Objekte</div>
                <div className="kpi-value">3</div>
                <div className="kpi-sub">3 insgesamt</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Einsätze 24 h</div>
                <div className="kpi-value">1</div>
                <div className="kpi-sub">ohne Stornos</div>
              </div>
            </div>
          </>
        )}
        {(!teil || teil === 'verlauf') && (
          <>
            <h1>Einsatz · 26.11.2026, 05:50 Uhr</h1>
            <WetterVerlauf info={{ stand: 'da', beleg: einsatz }} bezug="operation" tz={TZ} pruefen={false} />
            <WetterVerlauf info={{ stand: 'da', beleg: fahrt }} bezug="run" tz={TZ} pruefen={false} />
            <WetterVerlauf info={{ stand: 'da', beleg: nachtrag }} bezug="operation" tz="Europe/Berlin" pruefen={false} />
            <WetterVerlauf info={{ stand: 'nur_pro', beleg: null }} bezug="operation" tz={TZ} />
            <WetterVerlauf info={{ stand: 'wird_ermittelt', beleg: null }} bezug="run" tz={TZ} />
          </>
        )}
        {(!teil || teil === 'team') && (
          <div id="team" className="card wg" style={{ marginTop: 24 }}>
            <div className="section-head" style={{ margin: 0 }}>
              <h2>Wetter-Guide</h2>
            </div>
            <p style={{ marginBottom: 6 }}>
              Glätte-Frühwarnung morgens um <b>02:45 Uhr</b> (Standard)
            </p>
            {/* „Wecken bei“ (&weck=auto|jede|eis_schnee): Inhaber/Verwalter wählen, Mitarbeiter sehen die Wahl */}
            <WeckVorschau start={params.get('weck')} darf={rolle !== 'worker'} />
            <WetterGuideTeil
              g={rolle === 'worker' ? { ...GUIDE_DEMO, geraete: null } : GUIDE_DEMO}
              darf={rolle !== 'worker'}
              inhaber={rolle === 'owner'}
              tz={TZ}
              betrieb="Musterbetrieb Winterdienst"
              anschrift="Hauptplatz 1, 8010 Graz"
              land={params.get('land')}
            />
          </div>
        )}
      </div>
    </div>
    </div>
  );
}

/** „Wecken bei“ ohne Server: die Wahl bleibt nur auf der Seite */
function WeckVorschau({ start, darf }: { start: string | null; darf: boolean }) {
  const [wert, setWert] = useState<WeckStufe>(WECK_STUFEN.find((s) => s === start) ?? 'auto');
  return <WeckWahl wert={wert} darf={darf} busy={false} aendern={setWert} />;
}
