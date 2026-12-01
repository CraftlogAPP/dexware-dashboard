// Nur Entwicklung: /vorschau?app=winterdex&seite=wetter[&zustand=…][&rolle=owner|admin|worker][&breit=1]
// Wetter-Guide mit Beispieldaten (echte Antworten der WinterDex-Proben, src/winterdex/wetterDemo.ts): Karte „Heute Nacht“
// in allen Zuständen, Wetterverlauf im Einsatz-/Fahrt-Detail, Team-Karte „Wetter-Guide“. Kein Server, kein Login.
//   zustand = eisregen (Standard, Pro, Frühwarnung voraussichtlich ja) | gruen | free | de | neu | gestoert | offline |
//             ohne-standort | gesendet | tag (Vormittag, „noch 2 von 3 offen“) | alt (Fr 10:30: amtliche Warnung vom Vortag
//             abgelaufen → steht nicht mehr da, nur der laufende Schneefall und „Alle Mitteilungen ›“; Alex 27.11.) |
//             reif (Alex' Bildschirmfoto 30.11.) | unbekannt (Stufe unbekannt, halbe Werte) | leer (Stand da, keine
//             Stundenwerte) | fehler (Abruf gescheitert); &hell=1 = helle Tokens (01.12.) | frost (Wetter-Detail 01.12.:
//             echte Vorhersage einer AT-Zelle heute Abend, −12 °C, klar — Glätte-Art, Verlauf, Streumittel) | frost-vorher
//             (derselbe Lauf ohne Glätte-Art, wie bisher)
import { APPS } from '../apps/registry';
import { WifiOff } from 'lucide-react';
import { HeuteNachtKarte, KarteOhneWerte } from '../winterdex/HeuteNacht';
import { heuteNachtLesen, type HeuteNacht } from '../winterdex/heuteNachtDaten';
import { WetterVerlauf } from '../winterdex/WetterZeitleiste';
import { WetterGuideTeil } from '../winterdex/GlaetteFruehwarnung';
import { belegLesen, type WetterBeleg } from '../winterdex/wetterBeleg';
import { BELEGE_PROBE, HN_PROBE, HN_PROBE_DE, HN_PROBE_FROST, HN_PROBE_FROST_VORHER } from '../winterdex/wetterDemo';
import type { GuideStand } from '../winterdex/wetterGuide';

const TZ = 'Europe/Vienna';
/** 25.11.2026 22:32 Ortszeit — 5 Minuten nach dem Stand der Probe */
const ABEND = Date.parse('2026-11-25T21:32:00Z');
/** 26.11.2026 09:40 Ortszeit */
const VORMITTAG = Date.parse('2026-11-26T08:40:00Z');

function hnFuer(zustand: string): { d: HeuteNacht; jetzt: number; offline: number | null; erledigt: Set<string> | null } {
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
      d.lage = { satz: 'Trocken, Tiefstwert ca. 2 °C gegen 06:00.', betroffen_orte: '0 von 3' };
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
      d.lage = { satz: 'Trocken, Tiefstwert ca. −1 °C gegen 04:00.', betroffen_orte: '0 von 3' };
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
      d.lage = { satz: 'Trocken, Tiefstwert ca. −2 °C gegen 21:00 – Reif möglich.', betroffen_orte: null };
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
      { name: 'inhaber@musterbetrieb.example', rolle: 'owner', status: 'aktiv' },
      { name: 'verwaltung@musterbetrieb.example', rolle: 'admin', status: 'aktiv' },
      { name: 'fahrer1@musterbetrieb.example', rolle: 'worker', status: 'aktiv' },
      { name: 'fahrer2@musterbetrieb.example', rolle: 'worker', status: 'bekommt_keine' },
      { name: 'fahrer3@musterbetrieb.example', rolle: 'worker', status: 'zustellung_fehlgeschlagen' },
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
  const { d, jetzt, offline, erledigt } = hnFuer(zustand);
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
            <WetterGuideTeil
              g={rolle === 'worker' ? { ...GUIDE_DEMO, geraete: null } : GUIDE_DEMO}
              darf={rolle !== 'worker'}
              inhaber={rolle === 'owner'}
              tz={TZ}
              betrieb="Musterbetrieb Winterdienst"
              anschrift="Hauptplatz 1, 8010 Graz"
            />
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
