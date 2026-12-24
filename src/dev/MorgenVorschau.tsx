// Nur Entwicklung: Morgen-Übersicht und Monatsrückblick mit Beispieldaten (kein Server, kein Login, keine Kundendaten).
//   /vorschau?app=winterdex&seite=morgen[&zeit=morgen|mittag|abend|nacht][&daten=voll|fertig|start|leer|ohne-wetter]
//            [&rolle=owner|admin|worker][&hell=1][&rb=1 (Karte „Dein November“ darunter)][&karte=1 (Karte „Heute Nacht“ darunter)]
//            [&einsatz=1|leer|fm (Einsatz-Steuerung darunter: laufende Anweisung | ohne Anweisung | „nur auf Anweisung“)]
//            [&glaette=morgen|vorbei (mit &karte=1: Schneeglätte erst in der kommenden Nacht | nur im Rückblick)]
//            [&neu=1 (Hinweis „Neu: Einsatz-Wecker und „Wecken bei““ unter der Einsatz-Steuerung)]
//   /vorschau?app=winterdex&seite=rueckblick[&daten=voll|wenig|leer|laufend|gross][&rolle=owner|worker][&hell=1]
// Wetter = echte Vorhersage einer AT-Zelle (src/winterdex/wetterDemo.ts HN_PROBE_FROST, −12 °C, klar), auf die gewählte
// Uhrzeit verschoben. Namen sind erfunden.
import { APPS } from '../apps/registry';
import { HeuteNachtKarte } from '../winterdex/HeuteNacht';
import { heuteNachtLesen, type HeuteNacht } from '../winterdex/heuteNachtDaten';
import { HN_PROBE_FROST } from '../winterdex/wetterDemo';
import { MorgenKopfKarte } from '../winterdex/MorgenKopf';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EinsatzSteuerung } from '../winterdex/EinsatzSteuerung';
import { KeinEinsatzKarte } from '../winterdex/KeinEinsatzKnopf';
import { WetterLageZeile } from '../winterdex/WetterLageHinweis';
import { GlaetteVorschlagZeile } from '../winterdex/GlaetteVorschlag';
import { kontrolliertZeile, kopfLage, tagesBilanz, teamZeile, type TeamStand } from '../winterdex/morgenDaten';
import { RueckblickHinweisKarte } from '../winterdex/RueckblickHinweis';
import { NeuWeckerHinweisKarte } from '../winterdex/NeuWeckerHinweis';
import { RueckblickAnsicht } from '../winterdex/pages/Rueckblick';
import { rueckblickRechnen, type RbEinsatz, type RbFahrt, type Rueckblick } from '../winterdex/monatsRueckblick';
import { rueckblickHerunterladen } from '../winterdex/rueckblickDaten';

const TZ = 'Europe/Vienna';
/** Uhrzeiten (Ortszeit Wien, Mi 2.12.2026) */
const ZEITEN: Record<string, string> = {
  morgen: '2026-12-02T05:40:00Z', // 06:40
  mittag: '2026-12-02T11:30:00Z', // 12:30
  abend: '2026-12-02T17:30:00Z', // 18:30
  nacht: '2026-12-02T22:15:00Z', // 23:15
};
const OBJEKTE = ['Rathaus', 'Volksschule Nord', 'Wohnanlage Lindenhof', 'Ärztezentrum', 'Bauhof', 'Sportplatz', 'Kindergarten Süd', 'Friedhof', 'Pfarrheim', 'Bahnhofplatz', 'Feuerwehrhaus', 'Gemeindeamt Parkplatz'].map((name, i) => ({ id: `o${i + 1}`, name }));

/** Probe auf die gewählte Uhrzeit verschieben (Stunden, Stand, Phasen) */
function wetterUm(jetzt: number): HeuteNacht {
  const d = structuredClone(heuteNachtLesen(HN_PROBE_FROST)!);
  const basis = Date.parse(d.stunden[0].ts);
  const ziel = Math.floor(jetzt / 3_600_000) * 3_600_000;
  const plus = (iso: string) => new Date(Date.parse(iso) + (ziel - basis)).toISOString();
  d.stunden = d.stunden.map((s) => ({ ...s, ts: plus(s.ts) }));
  if (d.stand_at) d.stand_at = plus(d.stand_at);
  if (d.glaette) d.glaette.phasen = d.glaette.phasen.map((p) => ({ ...p, von: plus(p.von), bis: plus(p.bis) }));
  return d;
}

function standFuer(daten: string, jetzt: number): TeamStand | null {
  if (daten === 'leer' || daten === 'ohne-server') return null;
  const vor = (min: number) => new Date(jetzt - min * 60_000).toISOString();
  const erledigtBis = daten === 'fertig' ? 12 : daten === 'start' ? 0 : 7;
  return {
    mitglieder: 4,
    o: OBJEKTE.map((o, i) => ({
      id: o.id,
      offen: i >= erledigtBis,
      wieder: daten === 'voll' && i === 9,
      l: i < erledigtBis ? { s: vor(15 + i * 9), n: ['Max Huber', 'Karin Maier', 'Ich'][i % 3], ich: i % 3 === 2 } : daten === 'voll' && i === 9 ? { s: vor(180), n: 'Max Huber', ich: false } : null,
      d: daten === 'voll' && i === 8 ? [{ n: 'Eva Berger', seit: vor(4) }] : [],
      ruhig: false,
      wetter: true,
    })),
    fm: false,
    ea: [],
    neuschnee: false,
  };
}

function Huelle({ hell, children }: { hell: boolean; children: React.ReactNode }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as React.CSSProperties;
  return (
    <div data-theme={hell ? 'light' : undefined} style={hell ? { background: '#f3f4f7', minHeight: '100vh' } : undefined}>
      <div className="app-scope" style={style}>
        <div className="page">{children}</div>
      </div>
    </div>
  );
}

/** Beispiel-Monat: November 2026 (Einsätze verteilt, Nächte, Strecken) */
export function rueckblickBeispiel(daten: string): Rueckblick {
  const mo = { j: 2026, m: 11 };
  if (daten === 'leer') return rueckblickRechnen(mo, [], []);
  const ops: RbEinsatz[] = [];
  const fahrten: RbFahrt[] = [];
  const tage = daten === 'wenig' ? [18] : [3, 4, 9, 10, 11, 17, 18, 19, 22, 23, 24, 26, 29, 30];
  let n = 0;
  for (const t of tage) {
    const anzahl = daten === 'wenig' ? 2 : daten === 'gross' ? 90 : 3 + (t % 4) * 2;
    for (let i = 0; i < anzahl; i++) {
      n++;
      const h = (2 + i) % 24;
      ops.push({
        started_at: new Date(Date.UTC(2026, 10, t, h - 1, (n * 7) % 60)).toISOString(),
        action: n % 5 === 0 ? 'checked_no_action' : n % 3 === 0 ? 'cleared' : 'cleared_gritted',
        grit_material: n % 4 === 0 ? 'Salz' : 'Splitt',
        // Mengen wie in der App („12,5 kg“), dazu ein Freitext und eine g/m²-Angabe (nie summiert)
        grit_amount: n % 11 === 0 ? 'eine Schaufel' : n % 7 === 0 ? '20 g/m²' : `${10 + (n % 6) * 2},5 kg`,
        property_id: `o${(n % 12) + 1}`,
        canceled: n % 29 === 0,
      });
    }
    if (daten !== 'wenig' && t % 2 === 0) fahrten.push({ started_at: new Date(Date.UTC(2026, 10, t, 3, 10)).toISOString(), action: 'cleared_gritted', grit_material: 'Splitt', track_length_m: 7400 + t * 130 });
  }
  const stand = daten === 'laufend' ? Date.parse('2026-11-19T10:00:00Z') : Date.parse('2026-12-02T08:00:00Z');
  return rueckblickRechnen(mo, ops, fahrten, { vormonat: daten === 'wenig' ? null : 41, stand });
}

export function MorgenVorschau({ params }: { params: URLSearchParams }) {
  const hell = params.get('hell') === '1';
  const rolle = params.get('rolle') ?? 'owner';
  if (params.get('seite') === 'rueckblick') {
    const r = rueckblickBeispiel(params.get('daten') ?? 'voll');
    const chef = rolle === 'owner' || rolle === 'admin';
    return (
      <Huelle hell={hell}>
        <h1>Monatsrückblick</h1>
        <p className="muted" style={{ marginTop: -6 }}>
          Einsätze, Objekte und Strecken eines Monats auf einen Blick – als Bild zum Teilen.
        </p>
        <div className="wd-rb-monate">
          <button type="button" className="btn ghost small" aria-label="Vorheriger Monat">
            ‹
          </button>
          <h2>November 2026</h2>
          <button type="button" className="btn ghost small" aria-label="Nächster Monat">
            ›
          </button>
        </div>
        <RueckblickAnsicht r={r} chef={chef} beimLaden={() => rueckblickHerunterladen(r, { wir: !chef })} />
      </Huelle>
    );
  }
  const zeit = params.get('zeit') ?? 'morgen';
  const daten = params.get('daten') ?? 'voll';
  const jetzt = Date.parse(ZEITEN[zeit] ?? ZEITEN.morgen);
  const d = daten === 'ohne-wetter' ? null : wetterUm(jetzt);
  // &glaette=morgen (08.12.2026): mittags Regen bei Plusgraden, die Schneeglätte erst am nächsten Morgen (Frühwarnungs-Fenster)
  // → Karte mit Abschnitten „Heute bis … Uhr“ / „Nacht auf …“; &glaette=vorbei: Art nur im Rückblick → keine Art-Zeile
  const gl = params.get('glaette');
  if (d?.glaette && (gl === 'morgen' || gl === 'vorbei')) {
    const h0 = Math.floor(jetzt / 3_600_000) * 3_600_000;
    d.glaette = {
      ...d.glaette,
      g: 's',
      titel: 'Schneeglätte',
      umfang: 'verbreitet',
      satz: gl === 'morgen' ? 'Ab ca. Do 05:00 – glatt auf allen ungeräumten Flächen.' : 'Seit ca. Di 22:00 – glatt auf allen ungeräumten Flächen.',
      phasen: [{ von: new Date(h0).toISOString(), bis: new Date(h0 + 12 * 3_600_000).toISOString(), g: 'c', titel: 'Regen bei Plusgraden', umfang: null, werte: 'ca. 2 bis 3 °C · Regen' }],
    };
    d.stunden = d.stunden.map((s, i) => (i < 12 ? { ...s, t: 2.5, art: i >= 2 ? 'regen' : 'trocken', mm: i >= 2 ? 0.4 : 0, ampel: 0 } : s));
    d.ampel_gesamt = 0;
    d.lage = { ...d.lage, satz: 'Regen ab ca. 14:00, Tiefstwert ca. 2 °C.' };
    d.morgen = { ...d.morgen, erwartet: 'ja', grund: 'Schnee ab ca. 04:00, 2–4 cm' };
  }
  const lage = kopfLage(d, jetzt, TZ);
  const objekte = daten === 'leer' ? [] : OBJEKTE;
  const einsatz = params.get('einsatz');
  const stand0 = standFuer(daten, jetzt);
  const stand =
    stand0 && einsatz
      ? {
          ...stand0,
          fm: einsatz === 'fm',
          ea: einsatz === '1' ? [{ id: 7, ab: new Date(jetzt + 8 * 3_600_000).toISOString() }] : [],
          o: einsatz === 'fm' ? stand0.o.map((o, i) => (i >= 4 ? { ...o, ruhig: true } : o)) : stand0.o,
        }
      : stand0;
  const bilanz = daten === 'leer' ? null : tagesBilanz(objekte.map((o) => o.id), stand, [], jetzt, TZ);
  const team = bilanz ? teamZeile(bilanz, rolle, stand?.mitglieder ?? 0) : null;
  const rb = rueckblickBeispiel('voll');
  return (
    <Huelle hell={hell}>
      <h1>Übersicht</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Musterbetrieb · Saison im Blick — live aus der WinterDex-App. <a href="#">Monatsrückblick</a>
      </p>
      <MorgenKopfKarte
        jetzt={jetzt}
        tz={TZ}
        lage={lage}
        bilanz={bilanz}
        kontrolliert={daten === 'voll' && bilanz?.erledigt ? kontrolliertZeile(Math.min(2, bilanz.erledigt)) : null}
        team={team}
        rolle={rolle}
        namen={new Map(objekte.map((o) => [o.id, o.name]))}
        links={{ aussendienst: '#', objekt: () => '#' }}
      />
      {einsatz && (
        <EinsatzSteuerung
          client={einsatzClient(jetzt, rolle)}
          orgId="vorschau"
          tz={TZ}
          rolle={rolle}
          stand={stand}
          neuschnee
          objekte={objekte.map((o, i) => ({ ...o, zustaendig: i < 5 ? ['u2'] : i < 8 ? ['u3', 'u4'] : [] }))}
          onStandNeu={() => {}}
          onObjekteNeu={() => {}}
        />
      )}
      {/* „Heute kein Einsatz nötig“ mit dem Knopf „Einsatz anordnen“ daneben (19.12.2026) — nur ohne laufende Anweisung */}
      {einsatz && einsatz !== '1' && rolle !== 'worker' && <KeinEinsatzKarte zeile={null} meldung={null} laeuft={false} onFesthalten={async () => true} zusatz={params.get('ruhig') === '1' || lage.klasse === 'hn-a0' ? <WetterLageZeile /> : null} />}
      {/* Glätte-Vorschlag (19.12.2026): &vorschlag=1 — Glätte ab in 3 Std., Knopf füllt das Formular oben vor */}
      {params.get('vorschlag') === '1' && <GlaetteVorschlagZeile wort="Glätte wahrscheinlich" ab={Date.now() + 3 * 3_600_000} jetzt={Date.now()} tz={TZ} />}
      {params.get('neu') === '1' && <NeuWeckerHinweisKarte team="/vorschau?app=winterdex&seite=wetter&teil=team" onZu={() => {}} />}
      {params.get('rb') === '1' && <RueckblickHinweisKarte r={rb} wir={rolle === 'worker'} ziel="/vorschau?app=winterdex&seite=rueckblick" weg={() => {}} />}
      {params.get('karte') === '1' && d && (
        <HeuteNachtKarte
          d={d}
          jetzt={jetzt}
          tz={TZ}
          land="AT"
          rolle={rolle}
          erledigt={null}
          offlineSeit={null}
          geraete={null}
          links={{ objekte: '#', team: '#', abo: '#', mitteilungen: null }}
        />
      )}
    </Huelle>
  );
}

/** Attrappe für die Einsatz-Steuerung (erfundene Namen, kein Server) */
function einsatzClient(jetzt: number, rolle: string): SupabaseClient {
  const chef = rolle === 'owner' || rolle === 'admin';
  const iso = (ms: number) => new Date(ms).toISOString();
  const antwort: Record<string, unknown> = {
    einsatz_lage: {
      v: 1,
      jetzt: iso(jetzt),
      verw: chef,
      a: [
        {
          id: 7,
          ab: iso(jetzt + 8 * 3_600_000),
          erstellt_at: iso(jetzt - 12 * 60_000),
          von: 'Eva Gruber',
          ich_von: chef,
          text: 'Eingänge und Rampen zuerst, Salz statt Splitt.',
          alle: false,
          objekte: OBJEKTE.slice(0, 8).map((o) => o.id),
          an: 'zustaendig',
          empfaenger: 3,
          ich_empf: !chef,
          ich_ok: null,
          push: 'gesendet',
          geraete: 4,
          // Einsatz-Wecker (10.12.2026): jetzt still, zur Einsatzzeit klingelt das Handy
          wecken: 'einsatzzeit',
          wecker: 'offen',
          wecker_geraete: null,
          q: chef
            ? [
                { u: 'u2', n: 'Max Huber', at: iso(jetzt - 9 * 60_000) },
                { u: 'u3', n: 'Karin Maier', at: iso(jetzt - 4 * 60_000) },
                { u: 'u4', n: null, at: null },
              ]
            : null,
        },
      ],
    },
    team_namen: {
      ok: true,
      m: [
        { u: 'u1', n: 'Eva Gruber', rolle: 'owner' },
        { u: 'u2', n: 'Max Huber', rolle: 'worker' },
        { u: 'u3', n: 'Karin Maier', rolle: 'worker' },
        { u: 'u4', n: null, rolle: 'worker' },
      ],
    },
    list_members: [{ user_id: 'u4', email: 'neu@musterbetrieb.at' }],
  };
  return {
    rpc: async (name: string) => ({ data: antwort[name] ?? { ok: true }, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { einsatz_freigabe: false }, error: null }) }) }) }),
  } as unknown as SupabaseClient;
}
