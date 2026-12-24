// Karte „Heute Nacht“ auf der WinterDex-Startseite (Bauplan P2/5.3) — über den Kennzahl-Kacheln. Einfach, kurz,
// feldtauglich: Ampel als Zeichen + Wort, ein Lage-Satz, ein Streifen „jetzt + 12 Std.“, der Morgen-Satz, wer betroffen
// ist, Fußzeile mit Quelle. Grün/unbekannt eingeklappt (2 Zeilen), ab gelb aufgeklappt. Nie eine Bewertung, nie Namen.
// Optik 01.12.2026 (Alex 30.11.: „schöner, auf einen Blick“) — gleiche Formensprache wie die App: Plakette + Wort + Pegel
// im Kopf, Zustand als kleine Zeile, Zeitleiste mit Temperaturkurve um 0 °C und Glätte-Band (Farbe + Höhe je Stunde),
// Info-Zeilen mit Symbol; breit (Container ≥ 1000 px) Text links, Zeitleiste rechts.
// Nur Web (Alex 01.12.): Überschrift „Glättegefahr je Stunde“ + Kernsatz über dem Band, Tooltip je Spalte (Maus/Tippen)
// und unten die volle Legende (alle Stufen, Temperaturkurve, 0-°C-Linie; schmal kompakt wie die App). Keine Prozente —
// heute_nacht liefert keine Wahrscheinlichkeit, nur die Stufe je Stunde (Regeln im Worker risiko.ts ampelStunde).
// Daten und Regeln: heuteNachtDaten.ts (Sichtbarkeit entscheidet der Server über karte_live; Pro-Teile nur, wenn der Server sie
// schickt). HeuteNachtKarte ist rein (Beispieldaten-Vorschau /vorschau?app=winterdex&seite=wetter).
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  Bell,
  BellRing,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  CloudHail,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Hourglass,
  Info as InfoKreis,
  Layers,
  MapPin,
  Megaphone,
  MessagesSquare,
  Smartphone,
  Snowflake,
  Sparkles,
  Thermometer,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import { useAsync, useLiveRefresh } from '../components/ui';
import {
  aktuelleEreignisse,
  alleTrocken,
  ampelAnzeige,
  amtlichAktuell,
  amtlichArt,
  amtlichHinweis,
  amtlichZeile,
  abschnitte,
  artZeile,
  balkenHoehe,
  bandKernsatz,
  betroffenAllesErledigt,
  betroffenZeile,
  ereignisQuelle,
  ereignisZeile,
  frost,
  frostZeile,
  fussZeile,
  hoehenHinweis,
  gradText,
  hnSichtbar,
  hnTitelText,
  hnZustand,
  istJetzt,
  kartenKopf,
  ladeHeuteNachtGeteilt,
  ladungFuerLand,
  kontrollStand,
  kontrollZeile,
  lageArtZeile,
  ohneWochentag,
  LEGENDE_STUFEN,
  mengeText,
  mitGefahr,
  mitMenge,
  morgenHandyHinweis,
  spalteNachts,
  standText,
  stundenSpanne,
  streifen,
  streifenLeer,
  streuVorschlag,
  STUFE_WORT_ANZEIGE,
  stundenTipp,
  szeneArt,
  szeneLaeuft,
  temperaturKurve,
  tiefsterPunkt,
  umfangErklaerung,
  umfangWort,
  verlauf,
  vorleseSatz,
  type Ampel,
  type HeuteNacht as HnDaten,
  type HnArt,
  type HnGlaette,
  type HnKontrollStand,
  type HnLaCode,
  type HnOp,
  type HnSpalte,
  type HnStunde,
  type HnSzene,
} from './heuteNachtDaten';
import { ladeGeraete, type GuideGeraete } from './wetterGuide';
import { faelligAus } from './morgenDaten';
import type { TeamStandLage } from './useTeamStand';
import { KARTE_ANKER } from './mitteilungenDaten';
import { useStreumittelAus } from './einsatz/useStreumittel';
import { useAppAuthOptional } from '../auth/AppAuthContext';
import {
  browserUmgebung,
  ladeStandortWetter,
  standortAnzeige,
  standortErsatz,
  STANDORT_FEHLER,
  STANDORT_FRAGE,
  STANDORT_KEINE_POSITION,
  STANDORT_KNOPF,
  STANDORT_NICHT_DA,
  STANDORT_TITEL,
  STANDORT_VERWEIGERT,
  type StandortWetterStand,
} from './standortWetterDaten';
import { faehigFuer, guideImAusland, guideMitteilungen, serverSaetzeZeigen } from './wetterFaehig';
import { $t, $tj, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export interface HnLinks {
  objekte: string;
  team: string;
  abo: string;
  /** Seite „Alle Mitteilungen“ (voller Verlauf, 30 Tage) — nur auf der Übersicht und nur, wenn es sie gibt */
  mitteilungen?: string | null;
}

/**
 * Karte „Heute Nacht“ (Wetter-Guide) nur, wo es den Wetter-Guide gibt (wetterFaehig.ts, wie die App lib/heuteNacht.ts): DE/AT/CH
 * wie bisher, seit 18.12.2026 auch in den übrigen Ländern der App als Vorhersage (Daten über ladungFuerLand bereinigt: ohne
 * Frühwarnung und amtliche Warnungen). Sonst kein Abruf und keine Karte, auch kein Hinweis „Neu“ davor.
 */
export function HeuteNacht(p: Parameters<typeof HeuteNachtLaden>[0]) {
  if (!faehigFuer(p.land).wetterGuide) return null;
  return <HeuteNachtLaden {...p} />;
}

/** Lädt heute_nacht für den Betrieb und zeigt die Karte — oder nichts (nicht freigegeben, Nachtrag fehlt, kein Warn-Ort). */
function HeuteNachtLaden({
  client,
  orgId,
  land,
  rolle,
  tz,
  ops,
  team = null,
  links,
  eingeklappt = false,
  aufklappen = null,
  davor = null,
}: {
  client: SupabaseClient;
  orgId: string;
  land: string | null | undefined;
  rolle: string | null | undefined;
  tz: string;
  /** Einsätze (Metadaten, mit Maßnahme/Streumittel) für „7 von 12 betroffenen Objekten heute erledigt …“ — optional */
  ops?: ReadonlyArray<HnOp> | null;
  /** Team-Stand der Übersicht: was wieder fällig ist, zählt nicht als erledigt; ohne ihn nie „Alle … erledigt ✓“ */
  team?: TeamStandLage | null;
  links: HnLinks;
  /** immer eingeklappt starten (Außendienst) */
  eingeklappt?: boolean;
  /** „Zur Karte“ aus der Box einer Mitteilung: Kennung des Sprungs (location.key) — Karte aufgeklappt und ins Bild geholt */
  aufklappen?: string | null;
  /** steht direkt über der Karte, aber nur, wenn die Karte selbst zu sehen ist (Hinweis „Neu“) — bekommt deren Daten */
  davor?: ((d: HnDaten) => ReactNode) | null;
}) {
  // geteilt mit dem Kopf der Übersicht (Morgen-Übersicht): EIN Abruf je Seite
  const state = useAsync(() => ladeHeuteNachtGeteilt(client, orgId), [client, orgId]);
  // alle 10 Minuten still neu (der Wetter-Lauf rechnet alle 15 Minuten) und beim Zurückkehren in den Tab
  useLiveRefresh([state.refresh], 10 * 60_000);
  const ladung = state.data ? ladungFuerLand(state.data, land) : state.data;
  const darf = rolle === 'owner' || rolle === 'admin';
  const d = ladung?.art === 'ok' ? ladung.d : ladung?.art === 'fehler' ? (ladung.alt?.d ?? null) : null;
  // Geräte-Zeile nur für Inhaber/Verwalter eines Pro-Betriebs (Server prüft Rolle und Pro selbst)
  // — im Ausland erst, wenn der Server dort Guide-Mitteilungen freigibt
  const mitGeraeten = !!d && d.karte_live && d.morgen.pro && darf && guideMitteilungen(land, d.guide_live_arten);
  const geraete = useAsync(async () => (mitGeraeten ? ladeGeraete(client, orgId) : null), [client, orgId, mitGeraeten]);
  // Streumittel des Betriebs (Team-Einstellung „Streumittel ausblenden“) für den Vorschlag unter dem Streumittel-Hinweis
  const streumittelAus = useStreumittelAus();
  if (!ladung || ladung.art === 'aus') return null;
  const jetzt = Date.now();
  if (ladung.art === 'fehler' && !ladung.alt) {
    if (!ladung.warLive) return null;
    return <KarteOhneWerte titel={hnTitelText(jetzt, tz)} icon={WifiOff} text={$t('wd.HeuteNacht.wetterGeradeNichtAbrufbar')} />;
  }
  if (!d) return null;
  const offline = ladung.art === 'fehler' && ladung.alt ? ladung.alt.abgerufen : null;
  if (!hnSichtbar(d, jetzt, tz, darf, offline ?? jetzt))
    // Wetter ohne Objekt (Alex 11.12.2026): kennt der Server noch keinen Ort, das Wetter am Standort dieses Geräts statt nichts
    return standortErsatz(d, jetzt, tz, darf) ? <StandortWetterKarte tz={tz} land={land} /> : null;
  return (
    <>
      {davor?.(d)}
      <HeuteNachtKarte
        // jeder Sprung „Zur Karte“ baut die Karte neu auf: wieder aufgeklappt, wieder im Bild (Daten bleiben geladen)
        key={aufklappen ?? 'karte'}
        d={d}
        jetzt={jetzt}
        tz={tz}
        land={land}
        rolle={rolle}
        // solange der Team-Stand lädt, nur „Betroffen: …“ (sonst stünde kurz eine zu hohe Zahl da)
        kontrolle={team?.laedt ? null : kontrollStand(d, ops, jetzt, tz, faelligAus(team?.stand ?? null, !!team && team.altSeit !== null))}
        streumittelAus={streumittelAus}
        offlineSeit={offline}
        geraete={geraete.data ?? null}
        links={links}
        eingeklappt={eingeklappt}
        aufklappen={aufklappen}
      />
    </>
  );
}

const ART_ICON: Record<Exclude<HnArt, 'trocken'>, typeof Snowflake> = {
  regen: CloudRain,
  schneeregen: CloudSnow,
  schnee: Snowflake,
  gefrierend: CloudHail,
};
/**
 * Symbol der Spalte: trocken = freundliches Wetter-Symbol statt Strich (tags Sonne, nachts Mond, je hinter einer Wolke —
 * sagt nichts über Bewölkung; Mitte der Spalte in der Ortszeit des Betriebs, wie die App). Unbekannt = null („?“).
 */
function spaltenSymbol(s: Pick<HnSpalte, 'art' | 'von' | 'dauer'>, tz: string): typeof Snowflake | null {
  if (!s.art) return null;
  if (s.art === 'trocken') return spalteNachts(s, tz) ? CloudMoon : CloudSun;
  return ART_ICON[s.art];
}

/**
 * Wetter-Detail: Symbol je Glätte-Art (Code vom Server, wie App HeuteNachtKarte ART_SYMBOL) — Frost Thermometer, Reif/Schnee
 * Flocke, Nässe Tropfen, gefrierend Warndreieck. Ruhig in Textfarbe (die Stufe zeigt der Kopf).
 */
const ART_SYMBOL: Record<string, typeof Snowflake> = {
  f: Thermometer,
  k: Snowflake,
  m: Snowflake,
  n: Snowflake,
  s: Snowflake,
  p: Droplets,
  r: Droplets,
  q: TriangleAlert,
  u: TriangleAlert,
  w: TriangleAlert,
};
function ArtSymbol({ g }: { g: string | null }) {
  const I = (g && ART_SYMBOL[g]) || Snowflake;
  return <I className="i hn-art-i" aria-hidden />;
}
function Info16() {
  return <InfoKreis className="i" aria-hidden />;
}

/** Stufe unbekannt und kein Lage-Satz vom Server (gleicher Wortlaut wie App heuteNacht.ts OHNE_EINSCHAETZUNG) */
const $OHNE_EINSCHAETZUNG = () => $t('wd.HeuteNacht.nochKeineGlaetteEinschaetzung');
let OHNE_EINSCHAETZUNG = $OHNE_EINSCHAETZUNG();
$modulText(() => (OHNE_EINSCHAETZUNG = $OHNE_EINSCHAETZUNG()));

/**
 * Karte ohne Werte (Abruf gescheitert, erster Wetter-Lauf steht aus, nur Objekte ohne Standort): gleicher Kopf wie sonst
 * („?“ + „Glätte unbekannt“, Pegel gestrichelt), darunter eine ruhige Zeile mit Symbol — nie eine leere oder halbe Karte.
 */
/**
 * „Wetter an deinem Standort“ (11.12.2026) — an Stelle der Karte, solange der Server noch keinen Ort des Betriebs kennt.
 * Fragt die Ortung nur nach Klick; mit schon erteilter Erlaubnis lädt sie selbst (beim Öffnen, alle 10 Min. und beim
 * Zurückkehren in den Tab; Ergebnis 30 Min. gemerkt). Ohne Wetter-Dienst (Beispieldaten): nichts.
 */
function StandortWetterKarte({ tz, land }: { tz: string; land: string | null | undefined }) {
  const cfg = useAppAuthOptional()?.app.backend;
  const [stand, setStand] = useState<StandortWetterStand | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const lauf = useRef(0);
  const laden = useCallback(
    (opts: { fragen?: boolean; frisch?: boolean } = {}) => {
      const nr = ++lauf.current;
      setLaeuft(true);
      void ladeStandortWetter(browserUmgebung(cfg), opts)
        .catch((): StandortWetterStand => ({ art: 'fehler' }))
        .then((s) => {
          if (nr !== lauf.current) return; // ein späterer Klick hat schon neu geladen
          setStand(s);
          setLaeuft(false);
        });
    },
    [cfg],
  );
  const still = useCallback(() => laden(), [laden]);
  useEffect(still, [still]);
  useLiveRefresh([still], 10 * 60_000);
  if (!stand || stand.art === 'aus') return null;
  if (stand.art === 'daten') {
    const a = standortAnzeige(stand.d, stand.alt, tz, serverSaetzeZeigen(land));
    const amp = ampelAnzeige(a.ampel);
    return (
      <section id={KARTE_ANKER} className={`card hn ${amp.klasse}`} aria-label={`${STANDORT_TITEL}: ${a.wort}`}>
        <div className="hn-kopf">
          <Plakette klasse={amp.klasse} />
          <div className="hn-kopf-text">
            <h2>{STANDORT_TITEL}</h2>
            <p className={`hn-stufe ${amp.klasse}`}>
              <span>{a.wort}</span>
              <Pegel klasse={amp.klasse} />
            </p>
          </div>
        </div>
        {a.zustand && (
          <p className="hn-zustand" role="status">
            <WifiOff className="i" aria-hidden />
            <span>{a.zustand}</span>
          </p>
        )}
        {a.grund && <p className="hn-lage">{a.grund}</p>}
        {a.werte && (
          <ul className="hn-infos">
            <Info icon={Thermometer}>{a.werte}</Info>
          </ul>
        )}
        <p className="hn-fuss">{a.fuss}</p>
      </section>
    );
  }
  const satz = {
    frage: STANDORT_FRAGE,
    verweigert: STANDORT_VERWEIGERT,
    nicht_da: STANDORT_NICHT_DA,
    keine_position: STANDORT_KEINE_POSITION,
    fehler: STANDORT_FEHLER,
  }[stand.art];
  const knopf =
    stand.art === 'frage'
      ? { text: STANDORT_KNOPF, opts: { fragen: true } }
      : stand.art === 'keine_position' || stand.art === 'fehler'
        ? { text: $t('wd.HeuteNacht.erneutVersuchen'), opts: { frisch: true } }
        : null;
  return (
    <KarteOhneWerte
      titel={STANDORT_TITEL}
      icon={MapPin}
      text={satz}
      kinder={
        knopf && (
          <p style={{ margin: '10px 0 0' }}>
            <button type="button" className="btn small" disabled={laeuft} onClick={() => laden(knopf.opts)}>
              <MapPin className="i" aria-hidden />
              {laeuft ? $t('wd.HeuteNacht.wirdGeladen') : knopf.text}
            </button>
          </p>
        )
      }
    />
  );
}

export function KarteOhneWerte({
  titel,
  icon: I,
  text,
  kinder = null,
  innerRef,
}: {
  titel: string;
  icon: typeof Snowflake;
  text: ReactNode;
  kinder?: ReactNode;
  innerRef?: Ref<HTMLElement>;
}) {
  return (
    <section ref={innerRef} id={KARTE_ANKER} className="card hn hn-au" aria-label={$t('wd.HeuteNacht.wetter', { titel })}>
      <div className="hn-kopf">
        <Plakette klasse="hn-au" />
        <div className="hn-kopf-text">
          <h2>{titel}</h2>
          <p className="hn-stufe hn-au">
            <span>{ampelAnzeige(null).wort}</span>
            <Pegel klasse="hn-au" />
          </p>
        </div>
      </div>
      <p className="hn-zustand" role="status">
        <I className="i" aria-hidden />
        <span>{text}</span>
      </p>
      {kinder}
    </section>
  );
}

/** Pegel im Kopf: drei steigende Balken, gefüllt bis zur Stufe (Höhe wie im Band) — Stufe nie nur als Farbe. */
function Pegel({ klasse }: { klasse: string }) {
  const a = /^hn-a([0-3])$/.exec(klasse);
  const stufe = a ? Number(a[1]) : null;
  return (
    <span className="hn-pegel" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <i key={n} className={stufe !== null && n <= stufe ? `hn-a${stufe}` : ''} style={{ height: balkenHoehe(n as 1 | 2 | 3) }} />
      ))}
    </span>
  );
}

/** Kopf-Plakette: Haken (keine Glätte), Warndreieck (ab „möglich“), Fragezeichen (unbekannt) — runde, ruhige Fläche. */
function Plakette({ klasse }: { klasse: string }) {
  return (
    <span className={`hn-plakette ${klasse}`} aria-hidden="true">
      {klasse === 'hn-a0' ? <Check className="i" /> : klasse === 'hn-au' ? <b>?</b> : <TriangleAlert className="i" />}
    </span>
  );
}

/** Temperaturkurve (SVG, Breite gestreckt — Striche bleiben gleich dick): Frost unter der 0-°C-Linie eisblau. */
const KURVE_B = 1200;
const KURVE_H = 56;
function TempKurve({ werte }: { werte: (number | null)[] }) {
  const k = useMemo(() => temperaturKurve(werte, KURVE_B, KURVE_H), [werte]);
  // eigene Kennung je Karte (mehrere Karten auf einer Seite: Vorschau)
  const id = useId().replace(/:/g, '');
  if (!k) return null;
  return (
    <div className="hn-kurve">
      <svg viewBox={`0 0 ${KURVE_B} ${KURVE_H}`} preserveAspectRatio="none" focusable="false">
        <defs>
          <clipPath id={`${id}o`}>
            <rect x="0" y="0" width={KURVE_B} height={k.nullY} />
          </clipPath>
          <clipPath id={`${id}u`}>
            <rect x="0" y={k.nullY} width={KURVE_B} height={KURVE_H - k.nullY} />
          </clipPath>
        </defs>
        {k.flaechen.map((d, i) => (
          <g key={i}>
            <path d={d} className="hn-kurve-plus" clipPath={`url(#${id}o)`} />
            <path d={d} className="hn-kurve-frost" clipPath={`url(#${id}u)`} />
          </g>
        ))}
        <line x1="0" x2={KURVE_B} y1={k.nullY} y2={k.nullY} className="hn-kurve-null" vectorEffect="non-scaling-stroke" />
        {k.linien.map((d, i) => (
          <g key={i}>
            <path d={d} className="hn-kurve-linie-plus" clipPath={`url(#${id}o)`} vectorEffect="non-scaling-stroke" />
            <path d={d} className="hn-kurve-linie" clipPath={`url(#${id}u)`} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/** Muster einer Stufe für die Legende: feste Fläche (so hoch wie der höchste Balken), Balken unten in Bandhöhe — alle
 * Muster gleich groß und mittig zur Schrift (Alex 01.12.: „möglich“ saß zu tief und wirkte zu kurz). */
function StufenMuster({ ampel }: { ampel: Ampel | null }) {
  return (
    <span className="hn-lg-muster" aria-hidden="true">
      <i className={ampel === null ? 'hn-au' : `hn-a${ampel}`} style={{ height: balkenHoehe(ampel) }} />
    </span>
  );
}

/**
 * Volle Legende (Web, breit — Alex 01.12.): alle Glätte-Stufen wie im Band, darunter Temperaturkurve (über 0 °C grau,
 * Frost eisblau unter der Linie) und die 0-°C-Linie. Schmal (Handy) bleibt sie kompakt: nur die Stufen, die vorkommen.
 */
function Legende({ spalten, mitKurve, voll, glaette }: { spalten: HnSpalte[]; mitKurve: boolean; voll: boolean; glaette: HnGlaette | null }) {
  // Wetter-Detail: was „stellenweise“/„verbreitet“ heißt (Wortlaut vom Server) — nur mit Server-Detail
  const umfang = glaette ? (['stellenweise', 'verbreitet'] as const).filter((u) => !!glaette.umfang_text[u]) : [];
  if (voll)
    return (
      <div className="hn-legende hn-legende-voll">
        <span className="hn-lg-titel">{$t('wd.HeuteNacht.glaette')}</span>
        <span className="hn-lg-reihe">
          {LEGENDE_STUFEN.map((x) => (
            <span key={String(x.ampel)} className="hn-lg">
              <StufenMuster ampel={x.ampel} />
              {x.wort}
            </span>
          ))}
        </span>
        {mitKurve && (
          <>
            <span className="hn-lg-titel">{$t('wd.HeuteNacht.temperatur')}</span>
            <span className="hn-lg-reihe">
              <span className="hn-lg">
                <i className="hn-lg-temp hn-lg-plus" aria-hidden="true" />
                {$t('wd.HeuteNacht.ueber0C')}
              </span>
              <span className="hn-lg">
                <i className="hn-lg-temp hn-lg-frost" aria-hidden="true" />
                {$t('wd.HeuteNacht.frost')}
              </span>
              <span className="hn-lg">
                <i className="hn-lg-null" aria-hidden="true" />
                {$t('wd.HeuteNacht.t0CLinie')}
              </span>
            </span>
          </>
        )}
        {umfang.length > 0 && (
          <>
            <span className="hn-lg-titel">{$t('wd.HeuteNacht.glaetteArt')}</span>
            <span className="hn-lg-reihe">
              {umfang.map((u) => (
                <span key={u} className="hn-lg">
                  <span className={`hn-umfang hn-umfang-${u}`}>{umfangWort(u)}</span>
                  {glaette?.umfang_text[u]}
                </span>
              ))}
            </span>
          </>
        )}
      </div>
    );
  const stufen = ([1, 2, 3] as const).filter((a) => spalten.some((s) => s.ampel === a));
  if (!stufen.length && !mitKurve) return null;
  return (
    <p className="hn-legende">
      {mitGefahr(spalten) && $t('wd.HeuteNacht.glaette2')}
      {/* nur die Stufen, die vorkommen — kurz, kein Lexikon (wie App) */}
      {stufen.map((a) => (
        <span key={a} className="hn-lg">
          <StufenMuster ampel={a} />
          {STUFE_WORT_ANZEIGE[a]}
        </span>
      ))}
      {/* 0-°C-Linie in der Legende statt im Bild — dort läge die Beschriftung je nach Verlauf auf der Kurve */}
      {mitKurve && (
        <span className="hn-lg hn-legende-null">
          <i className="hn-lg-null" aria-hidden="true" />{$t('wd.HeuteNacht.t0C')}
        </span>
      )}
    </p>
  );
}

/** Tooltip einer Spalte: Zeitraum, Stufe (Muster + Wort), Temperatur · Niederschlag — nur Werte vom Server. */
function Tipp({ s, tz, i, n, arten }: { s: HnSpalte; tz: string; i: number; n: number; arten: HnGlaette['arten'] | null }) {
  const t = stundenTipp(s, tz, arten);
  const mitte = ((i + 0.5) / n) * 100;
  // am Rand nicht über die Leiste hinaus: links/rechts bündig, sonst mittig über der Spalte
  const lage = mitte < 22 ? { left: `${(i / n) * 100}%` } : mitte > 78 ? { right: `${((n - 1 - i) / n) * 100}%` } : { left: `${mitte}%`, transform: 'translateX(-50%)' };
  return (
    <div className="hn-tipp" style={lage}>
      <span className="hn-tipp-zeit">{t.zeit}</span>
      <span className={`hn-tipp-stufe ${t.klasse}`}>
        <StufenMuster ampel={s.ampel} />
        {t.stufe}
      </span>
      <span className="hn-tipp-werte">{t.werte}</span>
      {t.art && <span className="hn-tipp-art">{$t('wd.HeuteNacht.glaetteArt2')}{t.art}</span>}
    </div>
  );
}

/**
 * Zeitleiste „jetzt + 12 Std.“ (gleich aufgebaut wie die App): je Spalte Uhrzeit, Symbol (entfällt, wenn alles trocken),
 * Menge (nur wenn etwas fällt), Temperatur (Frost eisblau); darunter die Temperaturkurve um 0 °C, die Überschrift des Bands
 * mit Kernsatz und das Glätte-Band (Farbe + Höhe je Stunde), zuletzt die Legende (breit voll, schmal kompakt). Maus über
 * einer Spalte (bzw. Tippen) zeigt deren Werte; die ganze Spalte ist dabei leicht hinterlegt.
 */
function Spalten({ spalten, stunden, tz, art, jetzt, kern, glaette, unguenstig, hauptort }: { spalten: HnSpalte[]; stunden: HnStunde[]; tz: string; art: 'breit' | 'schmal'; jetzt: number; kern: string | null; glaette: HnGlaette | null; unguenstig: boolean; hauptort: string | null }) {
  const trocken = alleTrocken(spalten);
  const menge = mitMenge(spalten);
  const n = spalten.reduce((a, s) => a + s.dauer, 0);
  const werte = useMemo(() => stunden.slice(0, 12).map((s) => s.t), [stunden]);
  const mitKurve = werte.filter((t) => t !== null && Number.isFinite(t)).length >= 2;
  const [tipp, setTipp] = useState<number | null>(null);
  const raster = { gridTemplateColumns: `repeat(${spalten.length}, minmax(0, 1fr))` };
  return (
    <div className={`hn-zeit hn-${art}`} aria-hidden="true">
      {/* Wie die App (lib/heuteNacht streifenAnsicht): bei mehreren Orten zeigt die Leiste den ungünstigsten (14.12.2026: sonst
          wirkt der Wert neben der Wetter-App am Handy-Standort „falsch“). Die Temperatur kommt aber vom Hauptort (gebiet.name) →
          seit 19.12.2026 „ungünstigster Ort (Temperatur: <Hauptort>)“, wortgleich mit der App */}
      <p className="hn-zeit-titel">{$t('wd.HeuteNacht.naechsteStd', { n, w: trocken ? $t('wd.HeuteNacht.ohneNiederschlag') : '', w2: unguenstig ? $t('wd.HeuteNacht.unguenstigsterOrt') + (hauptort ? $t('wd.HeuteNacht.temperaturOrt', { ort: hauptort }) : $t('wd.HeuteNacht.temperaturHauptort')) : '' })}</p>
      <div className="hn-raster" onPointerLeave={(e) => e.pointerType === 'mouse' && setTipp(null)}>
        <div className="hn-streifen" style={raster}>
          {spalten.map((s, i) => {
            const I = spaltenSymbol(s, tz);
            const stunde = stundenSpanne(s.von, s.dauer === 2 ? s.von + 2 * 3_600_000 : null, tz);
            const erste = i === 0 && istJetzt(s, jetzt);
            return (
              <div key={s.von} className={`hn-sp${erste ? ' hn-jetzt' : ''}`}>
                <span className="hn-uhr">{erste ? $t('wd.HeuteNacht.jetzt') : stunde}</span>
                {!trocken && <span className={`hn-sym${s.art === 'gefrierend' ? ' hn-eis' : s.art === 'trocken' ? ' hn-ruhig' : ''}`}>{I ? <I className="i" /> : '?'}</span>}
                {menge && <Menge text={mengeText(s)} eis={s.art === 'gefrierend'} />}
                <span className={`hn-t${frost(s.t) ? ' hn-frost' : ''}`}>{gradText(s.t)}</span>
              </div>
            );
          })}
        </div>
        <TempKurve werte={werte} />
        <p className="hn-band-kopf">
          <b>{art === 'breit' ? $t('wd.HeuteNacht.glaettegefahrJeStunde') : $t('wd.HeuteNacht.glaettegefahrJe2Std')}</b>
          {kern && <span>{kern}</span>}
        </p>
        <div className="hn-band" style={raster}>
          {spalten.map((s) => (
            <span key={s.von}>
              <i className={s.ampel === null ? 'hn-au' : `hn-a${s.ampel}`} style={{ height: balkenHoehe(s.ampel) }} />
            </span>
          ))}
        </div>
        {/* Fläche für Maus/Tippen je Spalte (liegt hinter Text und Kurve, hebt die Spalte leicht hervor) */}
        <div className="hn-tipp-raster" style={raster}>
          {spalten.map((s, i) => (
            <span
              key={s.von}
              className={tipp === i ? 'hn-tipp-an' : undefined}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setTipp(i)}
              onClick={() => setTipp((x) => (x === i ? null : i))}
            />
          ))}
        </div>
        {tipp !== null && spalten[tipp] && <Tipp s={spalten[tipp]} tz={tz} i={tipp} n={spalten.length} arten={glaette?.arten ?? null} />}
      </div>
      <Legende spalten={spalten} mitKurve={mitKurve} voll={art === 'breit'} glaette={glaette} />
    </div>
  );
}

/** Menge zweizeilig: Zahl oben, Einheit klein darunter — nie abgeschnitten („0,2–0,…“), alle Spalten gleich hoch. */
function Menge({ text, eis }: { text: string; eis: boolean }) {
  const i = text.lastIndexOf(' ');
  return (
    <span className={`hn-m${eis ? ' hn-eis' : ''}`}>
      <span>{i > 0 ? text.slice(0, i) : text || '\u00A0'}</span>
      <small>{i > 0 ? text.slice(i + 1) : '\u00A0'}</small>
    </span>
  );
}

/** Info-Zeile mit Symbol (Betroffen, Frühwarnung, Handys, ohne Standort) — Symbole fluchten, Text immer dabei. */
function Info({ icon: I, ton, children }: { icon: typeof Snowflake; ton?: 'ok' | 'warn' | 'ja' | 'knapp' | null; children: ReactNode }) {
  return (
    <li className={`hn-info${ton ? ` hn-info-${ton}` : ''}`}>
      <I className="i" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

/** Symbol der Lage-Art: bestehend = Schichten (Altschnee/Eis), neu = Funkeln, Schmelzwasser = Tropfen. */
const LA_SYMBOL: Record<HnLaCode, typeof Snowflake> = { b: Layers, bn: Layers, n: Sparkles, t: Droplets };

// ---------------------------------------------------------------------------------------------- Szenen-Streifen (Stufe 2)
// Alex 02.12. („lebendigere Karte, unbedingt“): ein schmaler Streifen oben in der Karte mit dem Temperaturverlauf der nächsten
// 12 Std. (Sparkline, 0-°C-Linie, tiefster Punkt) und einer dezenten Szene je Lage (fallender Schnee, Reif-Glitzern,
// Frost-Kristalle, Sterne, Tropfen, die zu Eis werden). Rein dekorativ (aria-hidden, keine Schrift). Akku/CPU: nur transform/
// opacity, 3 Durchläufe à 4 s, dann Ruhe im Endbild; läuft nur im Bild und bei sichtbarem Tab, nie bei „Bewegung
// reduzieren“ (szeneLaeuft + @media prefers-reduced-motion). Positionen fest (kein Zufall → Bilder und Tests gleich).
const SZ_B = 1000;
const SZ_H = 44;
type Teil = { x: number; y: number; v: number; s?: number };
const TEILE: Record<Exclude<HnSzene, 'ruhig'>, { klasse: string; teile: Teil[] }> = {
  schnee: {
    klasse: 'hn-flocke',
    teile: [6, 17, 28, 39, 51, 62, 73, 84, 94].map((x, i) => ({ x, y: [30, 22, 34, 26, 31, 20, 33, 25, 29][i], v: [0, 1.3, 0.6, 2.1, 0.9, 1.7, 0.3, 2.5, 1.1][i], s: [4, 5, 4, 6, 4, 5, 4, 6, 4][i] })),
  },
  reif: { klasse: 'hn-glanz', teile: [12, 30, 46, 61, 77, 90].map((x, i) => ({ x, y: [10, 22, 6, 20, 12, 25][i], v: i * 0.7 })) },
  sterne: { klasse: 'hn-stern', teile: [8, 19, 33, 44, 58, 69, 81, 92].map((x, i) => ({ x, y: [7, 21, 12, 28, 6, 18, 10, 24][i], v: [0, 1.6, 0.8, 2.4, 0.4, 2, 1.2, 2.8][i] })) },
  frost: { klasse: 'hn-kristall', teile: [{ x: 0, y: 0, v: 0 }, { x: 100, y: 0, v: 1.2 }] },
  naesse: { klasse: 'hn-tropfen', teile: [10, 24, 37, 52, 66, 79, 91].map((x, i) => ({ x, y: [32, 28, 33, 29, 31, 27, 32][i], v: [0, 1.1, 2.2, 0.5, 1.6, 2.7, 0.8][i] })) },
};

/** Eiskristall (Ecke des Streifens): sechs Arme mit kleinen Seitenästen — Striche, keine Fläche. */
function Kristall() {
  const arme = [0, 60, 120, 180, 240, 300];
  return (
    <svg viewBox="-20 -20 40 40" focusable="false">
      {arme.map((w) => (
        <g key={w} transform={`rotate(${w})`}>
          <line x1="0" y1="0" x2="0" y2="-17" />
          <line x1="0" y1="-9" x2="-4" y2="-13" />
          <line x1="0" y1="-9" x2="4" y2="-13" />
        </g>
      ))}
    </svg>
  );
}

function SzenenStreifen({ szene, werte, mitKurve }: { szene: HnSzene; werte: (number | null)[]; mitKurve: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // > 0 = Animation läuft; ein neuer Wert baut die Teilchen neu auf und startet die (endliche) Animation von vorn
  const [lauf, setLauf] = useState(0);
  const zaehler = useRef(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || szene === 'ruhig') return;
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let sichtbar = typeof IntersectionObserver !== 'function';
    let an = false;
    const pruefen = () => {
      const soll = szeneLaeuft({ sichtbar, tabSichtbar: document.visibilityState === 'visible', reduziert: !!mq?.matches });
      if (soll && !an) setLauf(++zaehler.current);
      if (!soll && an) setLauf(0);
      an = soll;
    };
    const io =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((e) => {
            sichtbar = e.some((x) => x.isIntersecting);
            pruefen();
          })
        : null;
    io?.observe(el);
    document.addEventListener('visibilitychange', pruefen);
    mq?.addEventListener?.('change', pruefen);
    pruefen();
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', pruefen);
      mq?.removeEventListener?.('change', pruefen);
    };
  }, [szene]);
  const k = useMemo(() => (mitKurve ? temperaturKurve(werte, SZ_B, SZ_H, 7) : null), [werte, mitKurve]);
  const tief = useMemo(() => (k ? tiefsterPunkt(werte, SZ_B, SZ_H, 7) : null), [werte, k]);
  const id = useId().replace(/:/g, '');
  const def = szene === 'ruhig' ? null : TEILE[szene];
  return (
    <div ref={ref} className={`hn-szene hn-szene-${szene}${lauf > 0 ? ' hn-szene-an' : ''}`} aria-hidden="true">
      {k && (
        <div className="hn-sz-kurve">
          <svg viewBox={`0 0 ${SZ_B} ${SZ_H}`} preserveAspectRatio="none" focusable="false">
            <defs>
              <clipPath id={`${id}o`}>
                <rect x="0" y="0" width={SZ_B} height={k.nullY} />
              </clipPath>
              <clipPath id={`${id}u`}>
                <rect x="0" y={k.nullY} width={SZ_B} height={SZ_H - k.nullY} />
              </clipPath>
            </defs>
            {k.flaechen.map((d, i) => (
              <path key={i} d={d} className="hn-sz-flaeche" clipPath={`url(#${id}u)`} />
            ))}
            <line x1="0" x2={SZ_B} y1={k.nullY} y2={k.nullY} className="hn-sz-null" vectorEffect="non-scaling-stroke" />
            {k.linien.map((d, i) => (
              <g key={i}>
                <path d={d} className="hn-kurve-linie-plus" clipPath={`url(#${id}o)`} vectorEffect="non-scaling-stroke" />
                <path d={d} className="hn-kurve-linie" clipPath={`url(#${id}u)`} vectorEffect="non-scaling-stroke" />
              </g>
            ))}
          </svg>
          {tief && <i className={`hn-sz-tief${tief.t > 0 ? ' hn-sz-tief-plus' : ''}`} style={{ left: `${(tief.x / SZ_B) * 100}%`, top: tief.y }} />}
        </div>
      )}
      {def && (
        <div key={lauf} className="hn-sz-teile">
          {def.teile.map((t, i) => (
            <span
              key={i}
              className={`hn-sz-p ${def.klasse}${szene === 'frost' && i === 1 ? ' hn-rechts' : ''}`}
              style={{ '--x': `${t.x}%`, '--y': `${t.y}px`, '--v': `${t.v}s`, ...(t.s ? { '--s': `${t.s}px` } : null) } as React.CSSProperties}
            >
              {szene === 'frost' ? <Kristall /> : null}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Die Karte selbst — rein, ohne Server (auch für die Vorschau). */
export function HeuteNachtKarte({
  d,
  jetzt,
  tz,
  land,
  rolle,
  erledigt = null,
  kontrolle = null,
  streumittelAus = null,
  offlineSeit = null,
  geraete = null,
  links,
  eingeklappt = false,
  aufklappen = null,
}: {
  d: HnDaten;
  jetzt: number;
  tz: string;
  land: string | null | undefined;
  rolle: string | null | undefined;
  erledigt?: ReadonlySet<string> | null;
  /** Stufe 2: heute erledigt/kontrolliert unter den betroffenen Objekten (kontrollStand) — null = wie bisher „Betroffen: …“ */
  kontrolle?: HnKontrollStand | null;
  /** ausgeblendete Streumittel des Betriebs (org.streumittel_aus); null = unbekannt */
  streumittelAus?: readonly string[] | null;
  /** gezeigter Stand ist der letzte gemerkte (offline), abgerufen um … */
  offlineSeit?: number | null;
  geraete?: GuideGeraete | null;
  links: HnLinks;
  eingeklappt?: boolean;
  /** „Zur Karte“ (Box einer Mitteilung): aufgeklappt starten und ins Bild holen */
  aufklappen?: string | null;
}) {
  const darf = rolle === 'owner' || rolle === 'admin';
  const zustand = hnZustand(d);
  // Ampel + Morgen-Satz aus einer Rechnung: erwartet die Frühwarnung (bis 10:00) „ja“/„knapp“, nie grün und aufgeklappt
  const { m, amp, gefahr, kopf } = kartenKopf(d, jetzt, tz, offlineSeit ?? jetzt);
  // Grün/unbekannt eingeklappt, ab gelb offen; der Knopf merkt sich die Wahl nur bis zum Neuladen.
  // Kommt man über „Zur Karte“, ist sie offen (wie am Handy: Tab Objekte mit aufgeklappter Karte „Heute Nacht“).
  const [offen, setOffen] = useState<boolean | null>(null);
  const auf = offen ?? (aufklappen ? true : gefahr && !eingeklappt);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (aufklappen) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [aufklappen]);
  const breit = useMemo(() => streifen(d.stunden, 12), [d.stunden]);
  const schmal = useMemo(() => streifen(d.stunden, 6), [d.stunden]);
  const leer = streifenLeer(breit);
  // Kernsatz zum Band immer aus den Stunden (auch schmal, wo das Band 2-Std.-Spalten zeigt)
  const kern = useMemo(() => bandKernsatz(breit, jetzt, tz), [breit, jetzt, tz]);
  const titel = hnTitelText(jetzt, tz);
  // „kommt nur über die App aufs Handy“, solange die Geräte-Zeile es nicht schon sagt (eingeklappt, Außendienst, Mitarbeiter)
  const geraeteZeileSichtbar = auf && darf && !!geraete && geraete.gesamt > 0;
  const handyHinweis = geraeteZeileSichtbar ? null : morgenHandyHinweis(d, m);
  const betr = betroffenZeile(d, erledigt);
  const betrErledigt = betroffenAllesErledigt(d, erledigt);
  // Stufe 2: „7 von 12 betroffenen Objekten heute erledigt oder kontrolliert“ + „4 gestreut · …“ statt „noch 5 … offen“
  const kz = kontrolle ? kontrollZeile(kontrolle) : null;
  // Szenen-Streifen: Szene + Temperaturen der nächsten 12 Std. (dieselben Werte wie die Kurve der Zeitleiste)
  const szene = useMemo(() => szeneArt(d, jetzt, tz), [d, jetzt, tz]);
  const szWerte = useMemo(() => d.stunden.slice(0, 12).map((s) => s.t), [d.stunden]);
  const szKurve = szWerte.filter((t) => t !== null && Number.isFinite(t)).length >= 2;
  // Übersicht nur mit Aktuellem (27.11.): abgelaufene amtliche Warnungen und alte Ereignisse stehen nur noch unter
  // „Alle Mitteilungen“ (heuteNachtDaten.ts amtlichAktuell / aktuelleEreignisse)
  const amtlich = amtlichAktuell(d.amtlich, jetzt) ?? [];
  const ev = aktuelleEreignisse(d.ereignisse, jetzt);
  const hinweisAmtlich = amtlichHinweis(d, land);
  const weck = d.morgen.zeit;

  if (zustand === 'ohne_standort') {
    return (
      <KarteOhneWerte
        innerRef={ref}
        titel={titel}
        icon={MapPin}
        text={
          <>
            {$t('wd.HeuteNacht.fuerDeineObjekteIst')}<Link to={links.objekte}>{$t('wd.HeuteNacht.standortImObjektEintragen')}</Link>
          </>
        }
      />
    );
  }

  const gestoert = d.guide_gestoert_seit && Number.isFinite(Date.parse(d.guide_gestoert_seit)) ? Date.parse(d.guide_gestoert_seit) : null;
  const amtlichZeilen = amtlich
    // nennt der Lage-Satz die Warnung schon, steht sie nicht doppelt da (Stufe immer als Wort)
    .filter((a) => !(d.lage.satz ?? '').includes(amtlichArt(a)))
    .slice(0, 3);
  const amtStufe = amtlichZeilen[0]?.stufe ?? amtlich[0]?.stufe ?? 1;
  // Wetter-Detail: Art-Zeile (immer sichtbar), Verlauf/Streumittel/Grenze (aufgeklappt) — nur mit Server-Detail
  const zuAlt = offlineSeit !== null && jetzt - offlineSeit > 12 * 3_600_000;
  // Zeitabschnitte (Alex 08.12.2026): vorbei → keine Art-Zeile; tagsüber für die kommende Nacht → eigener Abschnitt
  const az = zuAlt ? null : artZeile(d, jetzt);
  const ab = abschnitte(az, jetzt, tz);
  // Stufe 2: Lage-Art (bestehende/neue Glätte, Schmelzwasser) — eingeklappt Titel + Satz, aufgeklappt Grundlage + „vor Ort“
  const la = lageArtZeile(d, zuAlt, !!az);
  const LaI = la ? LA_SYMBOL[la.k] : null;
  const vorschlag = streuVorschlag(!!d.glaette && !!d.glaette.streu, streumittelAus);
  const vl = verlauf(d, jetzt, tz);
  const frost = zustand === 'karte' && !zuAlt ? frostZeile(d, jetzt, tz) : null;
  const erkl = az ? umfangErklaerung(d) : null;
  // Art-Zeile: Titel + Umfang, darunter wo es glatt wird; im Abschnitt „Nacht auf …“ ohne Wochentag (steht in der Überschrift)
  // und aufgeklappt mit der Erklärung des Umfangs (der Verlauf gilt nur für die 12 Std.)
  const artBlock = az ? (
    <div className="hn-art">
      <ArtSymbol g={d.glaette?.g ?? null} />
      <div>
        <p className="hn-art-kopf">
          <b>{az.titel}</b>
          {az.umfang && <span className={`hn-umfang hn-umfang-${az.umfang}`}>{umfangWort(az.umfang)}</span>}
        </p>
        {az.satz && <p className="hn-art-satz">{ab ? ohneWochentag(az.satz) : az.satz}</p>}
        {ab && auf && erkl && <p className="hn-la-grund">{erkl}</p>}
      </div>
    </div>
  ) : null;
  const ereignisZeilen = auf && d.ereignisse && d.ereignisse.length > 0 ? ev.zeigen.slice(0, 3) : [];
  // „Alle Mitteilungen ›“ nur aufgeklappt, nur wenn der Server Ereignisse schickt (Pro) und es die Seite gibt (links.mitteilungen)
  const mitMitteilungen = auf && !!d.ereignisse && d.ereignisse.length > 0;

  return (
    <section ref={ref} id={KARTE_ANKER} className={`card hn ${amp.klasse}${auf ? ' hn-offen' : ''}`} aria-labelledby="hn-titel">
      <div className="hn-kopf">
        <Plakette klasse={amp.klasse} />
        <div className="hn-kopf-text">
          <h2 id="hn-titel">{kopf.titel ?? titel}</h2>
          <p className={`hn-stufe ${amp.klasse}`}>
            <span>{amp.wort}</span>
            <Pegel klasse={amp.klasse} />
          </p>
        </div>
        {zustand === 'karte' && (
          <button type="button" className="btn ghost small hn-auf" aria-expanded={auf} onClick={() => setOffen(!auf)}>
            {auf ? <ChevronUp className="i" aria-hidden /> : <ChevronDown className="i" aria-hidden />}
            <span className="hn-auf-wort">{auf ? $t('wd.HeuteNacht.weniger') : leer ? $t('wd.HeuteNacht.mehrAnzeigen') : $t('wd.HeuteNacht.stundenAnzeigen')}</span>
          </button>
        )}
      </div>

      {/* Stufe 2: Szenen-Streifen (Temperaturverlauf + dezente Szene); aufgeklappt ohne Kurve — die steht dann in der Zeitleiste */}
      {zustand === 'karte' && !zuAlt && ((szKurve && !(auf && !leer)) || szene !== 'ruhig') && (
        <SzenenStreifen szene={szene} werte={szWerte} mitKurve={szKurve && !(auf && !leer)} />
      )}

      {/* Zustand klein und freundlich (Alex 30.11.): eine Zeile mit Symbol statt Kasten */}
      {gestoert !== null && (
        <p className="hn-zustand hn-zustand-warn" role="status">
          <CircleAlert className="i" aria-hidden />
          <span>{$tj('wd.HeuteNacht.wetterGuideGestoertSeit', { standText: standText(gestoert, jetzt, tz) })}</span>
        </p>
      )}
      {offlineSeit !== null && (
        <p className="hn-zustand" role="status">
          <WifiOff className="i" aria-hidden />
          {guideImAusland(land) ? (
            <span>{$tj('wd.HeuteNacht.standOfflineAusland', { standText: standText(offlineSeit, jetzt, tz) })}</span>
          ) : (
            <span>
              {$tj('wd.HeuteNacht.standOfflineOhneVerbindung', { standText: standText(offlineSeit, jetzt, tz), weck })}
            </span>
          )}
        </p>
      )}

      {/* Stufe unbekannt ohne Lage-Satz: ein ruhiger Satz statt einer leeren Karte (wie App) */}
      {zustand === 'karte' && amp.klasse === 'hn-au' && !d.lage.satz && gestoert === null && offlineSeit === null && (
        <p className="hn-zustand">
          <CircleHelp className="i" aria-hidden />
          <span>{OHNE_EINSCHAETZUNG}</span>
        </p>
      )}
      {zustand === 'ohne_werte' ? (
        gestoert === null && offlineSeit === null && (
          <p className="hn-zustand hn-zustand-warn" role="status">
            <CircleHelp className="i" aria-hidden />
            <span>{$t('wd.HeuteNacht.wetterGeradeNichtVerfuegbar')}</span>
          </p>
        )
      ) : zustand === 'neu' ? (
        <p className="hn-zustand" role="status">
          <Hourglass className="i" aria-hidden />
          <span>{$t('wd.HeuteNacht.wetterWirdGeladenIn')}</span>
        </p>
      ) : (
        // Reihenfolge schmal: Lage · Amtlich · Zeitleiste · Info-Zeilen (wie App); breit: Text links, Zeitleiste rechts
        <div className={`hn-koerper${auf ? ' hn-mit-zeit' : ''}`}>
          <div className="hn-text">
            {/* Kopf „Nacht auf …“ (heute ruhig): der heutige Teil bekommt die kleine Überschrift „Heute bis 24 Uhr“ */}
            {kopf.heute && d.lage.satz && <h3 className="hn-abschnitt-titel hn-abschnitt-oben">{kopf.heute}</h3>}
            {d.lage.satz && <p className="hn-lage">{d.lage.satz}</p>}
            {frost && (
              <p className="hn-zustand">
                <Thermometer className="i" aria-hidden />
                <span>{frost}</span>
              </p>
            )}
            {la && LaI && (
              <div className={`hn-la hn-la-${la.k}`}>
                <LaI className="i hn-la-i" aria-hidden />
                <div>
                  <p className="hn-la-titel">
                    <b>{la.titel}</b>
                  </p>
                  {la.satz && <p className="hn-la-satz">{la.satz}</p>}
                  {auf && la.grundlage && <p className="hn-la-grund">{la.grundlage}</p>}
                  {auf && la.vor_ort && <p className="hn-la-grund">{la.vor_ort}</p>}
                </div>
              </div>
            )}
            {az && !ab && artBlock}
            {auf && amtlichZeilen.length > 0 && (
              <div className={`hn-amtlich hn-a${Math.min(3, Math.max(1, amtStufe))}`}>
                <Megaphone className="i" aria-hidden />
                <div>
                  {amtlichZeilen.map((a, i) => (
                    <p key={i}>{amtlichZeile(a, tz)}</p>
                  ))}
                </div>
              </div>
            )}
          </div>
          {/* alles unbekannt → keine Zeitleiste (nie „? ? ? ?“), der Rest der Karte bleibt */}
          {auf && !leer && (
            <div className="hn-streifen-rahmen" role="img" aria-label={`${vorleseSatz(d, jetzt, tz, offlineSeit ?? jetzt)}${kern ? ` ${kern}.` : ''}`}>
              <Spalten spalten={breit} stunden={d.stunden} tz={tz} art="breit" jetzt={jetzt} kern={kern} glaette={d.glaette} unguenstig={!!d.lage.betroffen_orte && (d.gebiet.spanne_km ?? 0) >= 10} hauptort={d.gebiet.name ?? null} />
              <Spalten spalten={schmal} stunden={d.stunden} tz={tz} art="schmal" jetzt={jetzt} kern={kern} glaette={d.glaette} unguenstig={!!d.lage.betroffen_orte && (d.gebiet.spanne_km ?? 0) >= 10} hauptort={d.gebiet.name ?? null} />
            </div>
          )}
          <ul className="hn-infos">
              {/* Abschnitt „Nacht auf Mittwoch“: die Glätte-Art, die erst nach den 12 Std. kommt, direkt über der Frühwarnung
                  derselben Nacht — schmal unter der Zeitleiste der 12 Std., breit links unter dem Text */}
              {ab && az && (
                <li className="hn-abschnitt" aria-label={ab.spaeter}>
                  <h3 className="hn-abschnitt-titel">{ab.spaeter}</h3>
                  {artBlock}
                </li>
              )}
              {m && (
                <Info icon={m.ton === 'gesendet' ? CircleCheck : Bell} ton={m.ton === 'gesendet' ? 'ok' : m.ton === 'ja' || m.ton === 'knapp' ? m.ton : null}>
                  <b>{m.satz.replace(/\s*✓\s*$/, '')}</b>
                  {m.grund && auf && <span className="muted"> – {m.grund}</span>}
                  {handyHinweis && <span className="muted"> · {handyHinweis}</span>}
                </Info>
              )}
              {auf && kz ? (
                <Info icon={kz.alle ? CircleCheck : Building2} ton={kz.alle ? 'ok' : null}>
                  {kz.zeile.replace(/\s*✓/, '')}
                  {kz.unter && <span className="hn-info-unter">{kz.unter}</span>}
                </Info>
              ) : (
                auf &&
                betr && (
                  <Info icon={betrErledigt ? CircleCheck : Building2} ton={betrErledigt ? 'ok' : null}>
                    {betr.replace(/\s*✓/, '')}
                  </Info>
                )
              )}
              {auf && d.ohne_standort_n > 0 && (
                <Info icon={MapPin} ton="warn">
                  <Link to={links.objekte}>
                    {d.ohne_standort_n} {d.ohne_standort_n === 1 ? $t('wd.HeuteNacht.objekt') : $t('wd.HeuteNacht.objekte', { '#': d.ohne_standort_n })}{$t('wd.HeuteNacht.ohneStandortNichtUeberwacht')}
                  </Link>
                </Info>
              )}
              {/* Wetter-Guide-Ereignisse: nur wenn der Server sie schickt (Pro/Probe), davon nur die aktuellen; der volle
                  Verlauf über „Alle Mitteilungen“ */}
              {ereignisZeilen.map((e, i) => (
                <Info key={`e${i}`} icon={BellRing}>
                  {ereignisZeile(e, jetzt, tz)}
                  {ereignisQuelle(e, d, land) && <span className="muted"> · {ereignisQuelle(e, d, land)}</span>}
                </Info>
              ))}
              {mitMitteilungen && links.mitteilungen && (
                <Info icon={MessagesSquare}>
                  <Link to={links.mitteilungen}>{$t('wd.HeuteNacht.alleMitteilungen')}</Link>
                </Info>
              )}
              {auf && <GeraeteZeile d={d} land={land} darf={darf} rolle={rolle} geraete={geraete} links={links} />}
          </ul>
          {/* Wetter-Detail (aufgeklappt): Verlauf in Zeiträumen mit Werten, Erklärung des Umfangs, Streumittel, Grenze */}
          {auf && vl.length > 0 && (
            <section className="hn-verlauf" aria-label={$t('wd.HeuteNacht.verlaufDerGlaetteArt')}>
              <h3 className="hn-verlauf-titel">{$t('wd.HeuteNacht.verlauf')}</h3>
              <table>
                <thead>
                  <tr>
                    <th scope="col">{$t('wd.HeuteNacht.zeit')}</th>
                    <th scope="col">{$t('wd.HeuteNacht.glaetteArt')}</th>
                    <th scope="col">{$t('wd.HeuteNacht.werteLuft2M')}</th>
                  </tr>
                </thead>
                <tbody>
                  {vl.map((z) => (
                    <tr key={`${z.zeit}${z.g}`} className={z.ruhig ? 'hn-ruhig' : undefined}>
                      <td className="hn-v-zeit">{z.zeit}</td>
                      <td className="hn-v-art">
                        <b>{z.titel}</b>
                        {z.umfang && <span className={`hn-umfang hn-umfang-${z.umfang}`}>{umfangWort(z.umfang)}</span>}
                      </td>
                      <td className="hn-v-werte">{z.werte}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {erkl && !ab && (
                <p className="hn-zustand hn-erkl">
                  <Info16 />
                  <span>{erkl}</span>
                </p>
              )}
              {d.glaette?.streu && (
                <p className="hn-streu">
                  <CircleAlert className="i" aria-hidden />
                  <span>
                    {d.glaette.streu}
                    {/* Stufe 2: Vorschlag mit Bezug auf die Streumittel des Betriebs */}
                    {vorschlag && <span className="hn-streu-vorschlag">{vorschlag}</span>}
                  </span>
                </p>
              )}
              {d.glaette?.grenze && <p className="hn-grenze">{d.glaette.grenze}</p>}
            </section>
          )}
        </div>
      )}

      <p className="hn-fuss">
        {fussZeile(d, jetzt, tz)}
        {hinweisAmtlich && auf ? ` · ${hinweisAmtlich}` : ''}
        {hoehenHinweis(d, land) && auf ? `. ${hoehenHinweis(d, land)}` : ''}
      </p>
    </section>
  );
}

/** Pro/Geräte (5.3, Paywall 2a): Free-Inhaber → „mit Pro ›“, Free andere → „Pro schließt der Inhaber ab.“, Pro-Inhaber/
 * Verwalter → „Wetter-Guide aktiv auf X von Y Handys ›“. Der Browser selbst ist kein Gerät für Mitteilungen.
 * Im Ausland (18.12.2026): erst, wenn der Server dort Guide-Mitteilungen freigibt (guide_live_arten), und dann „bei Schnee und
 * Eisregen“ statt „Frühwarnung“; die Geräte-Zeile ohne Verweis (die Team-Seite zeigt dort keine Handys). */
function GeraeteZeile({ d, land, darf, rolle, geraete, links }: { d: HnDaten; land: string | null | undefined; darf: boolean; rolle: string | null | undefined; geraete: GuideGeraete | null; links: HnLinks }) {
  if (guideImAusland(land)) {
    if (!guideMitteilungen(land, d.guide_live_arten)) return null;
    if (!d.morgen.pro)
      return (
        <Info icon={Bell}>
          {rolle === 'owner' ? <Link to={links.abo}>{$t('wd.HeuteNacht.schneeEisregenAufsHandyMit')}</Link> : <span className="muted">{$t('wd.HeuteNacht.schneeEisregenAufsHandyPro')}</span>}
        </Info>
      );
    if (!darf || !geraete || geraete.gesamt === 0) return null;
    return (
      <Info icon={Smartphone} ton={geraete.aktiv === 0 ? 'warn' : null}>
        {$tj('wd.HeuteNacht.wetterGuideAktivAusland', { aktiv: geraete.aktiv, gesamt: geraete.gesamt })}
      </Info>
    );
  }
  if (!d.morgen.pro) {
    if (rolle === 'owner')
      return (
        <Info icon={Bell}>
          <Link to={links.abo}>{$tj('wd.HeuteNacht.fruehwarnungAufsHandyMit', { zeit: d.morgen.zeit })}</Link>
        </Info>
      );
    return (
      <Info icon={Bell}>
        <span className="muted">{$t('wd.HeuteNacht.fruehwarnungAufsHandyPro')}</span>
      </Info>
    );
  }
  if (darf && geraete && geraete.gesamt > 0)
    return (
      // auf keinem Handy aktiv → Symbol in Bernstein (Frühwarnung kommt dann nirgends an), Text bleibt gleich
      <Info icon={Smartphone} ton={geraete.aktiv === 0 ? 'warn' : null}>
        <Link to={links.team}>
          {$tj('wd.HeuteNacht.wetterGuideAktivAuf', { aktiv: geraete.aktiv, gesamt: geraete.gesamt })}
        </Link>
      </Info>
    );
  return null;
}
