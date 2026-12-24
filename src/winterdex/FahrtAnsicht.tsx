// Fahrt bzw. Strecke anzeigen (seit 25.11.2026): echte Karte (FahrtKarte, lazy) mit Zeitmarken, darunter der
// Zeit-Regler („wann war er wo“) und die aufklappbare Zeitleiste. Rückfall ist immer die bisherige Skizze
// (RouteSketch, wie im PDF): ohne Netz, Kacheln laden nicht, Karte lässt sich nicht laden, irgendein Fehler —
// nie eine leere Seite. Alle Rechnungen einmal je Fahrt (useMemo), nicht bei jedem Render.
import { Component, lazy, Suspense, useCallback, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { RouteSketch } from './RouteSketch';
import { ROUTE_COLORS, type Gap, type LatLng, type Track } from './routes';
import { ergaenzteWege } from './lueckenWeg';
import {
  fahrtDaten,
  fmtKm,
  fmtSpanne,
  fmtUhr,
  glatteLinie,
  infoZuPunkt,
  infoZuZeit,
  spurStuecke,
  startEndeLabels,
  waehleSchritt,
  zeitleiste,
  zeitMarken,
} from './fahrtZeit';
import { STANDARD_TZ } from './nachweisZeit';
import type { KartenCursor } from './FahrtKarte';
import {
  fmtStrecke,
  ortText,
  STRASSEN_ERMITTELT,
  STRASSEN_QUELLE,
  STRASSEN_QUELLE_URL,
  strassenAnzeige,
  strassenMeterHinweis,
  strassenMethode,
  strasseZu,
  strassenText,
  type StrassenStand,
} from './strassen';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const FahrtKarte = lazy(() => import('./FahrtKarte'));

export interface FahrtAnsichtProps {
  plan?: LatLng[] | null;
  track?: Track | null;
  missed?: LatLng[][] | null;
  gaps?: Gap[] | null;
  startedAt?: string | null;
  endedAt?: string | null;
  label: string;
  /** Zeitmarken, Regler und Zeitleiste (Standard an; aus z. B. für eine Strecken-Vorlage oder „letzte Fahrt“) */
  zeit?: boolean;
  /** Straßenverlauf (route_run_strassen, seit 25.11.2026); null/undefiniert = keiner bzw. noch nicht geladen */
  strassen?: StrassenStand | null;
  /** stornierte Fahrten werden nie ermittelt → kein „wird ermittelt“ */
  canceled?: boolean;
  /**
   * Zeitzone des Betriebs (nachweisZeit.ts nachweisZone(org.land)) — alle Uhrzeiten der Ansicht darin, nie in der des
   * Geräts. Ohne Angabe: Europe/Vienna (gleiche Regeln wie Berlin/Zürich).
   */
  timeZone?: string;
  /** gefahrene Meter laut Server (route_run.track_length_m) — Summe des Straßenverlaufs wird damit verglichen */
  gefahrenM?: number | null;
}

/** Fängt jeden Fehler der Karte/Zeitleiste ab und zeigt stattdessen die Skizze. */
class Rueckfall extends Component<{ fallback: ReactNode; children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch(e: unknown) {
    console.error('Fahrt-Karte → Skizze:', e);
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

export function FahrtAnsicht(props: FahrtAnsichtProps) {
  return (
    <Rueckfall fallback={<RouteSketch plan={props.plan} track={props.track} missed={props.missed} label={props.label} />}>
      <Ansicht {...props} />
    </Rueckfall>
  );
}

/**
 * Gleicher Inhalt = gleiche Referenz: Seiten mit Live-Auffrischung (Strecke alle 30 s) laden die Fahrt neu — ohne das
 * würde die Karte jedes Mal neu aufgebaut (Ausschnitt/Zoom weg). Verglichen wird nur, wenn sich die Referenz ändert.
 */
function useGleich<T>(v: T): T {
  const ref = useRef<{ v: T; s: string } | null>(null);
  return useMemo(() => {
    const s = JSON.stringify(v) ?? '';
    if (ref.current && ref.current.s === s) return ref.current.v;
    ref.current = { v, s };
    return v;
  }, [v]);
}

function Ansicht(props: FahrtAnsichtProps) {
  const { startedAt, endedAt, label, zeit = true } = props;
  const tz = props.timeZone ?? STANDARD_TZ;
  const plan = useGleich(props.plan);
  const track = useGleich(props.track);
  const missed = useGleich(props.missed);
  const gaps = useGleich(props.gaps);
  const F = useMemo(() => fahrtDaten(track, startedAt, endedAt, gaps), [track, startedAt, endedAt, gaps]);
  const zeitAn = zeit && F.mitZeit && F.n >= 2;
  const d = useMemo(() => {
    const schritt = zeitAn ? waehleSchritt(F.t[0], F.t[F.n - 1]) : 0;
    return {
      schritt,
      marken: zeitAn ? zeitMarken(F, { schrittMin: schritt, timeZone: tz }) : [],
      zeilen: zeitAn ? zeitleiste(F, { schrittMin: schritt }) : [],
      // glatt mit runden Ecken wie die Spur (seit 07.12.2026 — nur Zeichnung)
      plan: glatteLinie(plan),
      stuecke: spurStuecke(F),
      missed: (Array.isArray(missed) ? missed : []).map((s) => glatteLinie(s)).filter((s) => s.length >= 2),
      // Unterbrechungen entlang der Vorlage (wahrscheinlicher Weg, ergänzt, nicht gemessen — lueckenWeg.ts)
      wege: Array.isArray(plan) ? ergaenzteWege(F, plan) : F.unterbrechungen.map(() => null),
    };
  }, [F, zeitAn, plan, missed, tz]);

  const str = useMemo(() => {
    try {
      return startedAt ? strassenAnzeige(props.strassen, { started_at: startedAt, canceled: props.canceled }, zeitAn, { F, gefahrenM: props.gefahrenM }) : null;
    } catch (e) {
      console.error('Straßenverlauf ausgelassen:', e);
      return null;
    }
  }, [props.strassen, props.canceled, props.gefahrenM, startedAt, zeitAn, F]);
  const strTab = str?.art === 'tabelle' ? str : null;

  const [ansicht, setAnsicht] = useState<'karte' | 'skizze'>(() =>
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'skizze' : 'karte',
  );
  const [kachelFehler, setKachelFehler] = useState(false);
  /** Uhrzeit des Reglers (ms) — null = noch nicht benutzt */
  const [t, setT] = useState<number | null>(null);
  /** ohne Punkt-Zeiten: angetippter Punkt (nur km) */
  const [punkt, setPunkt] = useState<number | null>(null);
  const kartenBox = useRef<HTMLDivElement>(null);
  const reglerId = useId();

  const lo = zeitAn ? Math.min(Number.isFinite(F.startMs) ? F.startMs : F.t[0], F.t[0]) : 0;
  const hi = zeitAn ? Math.max(Number.isFinite(F.endMs) ? F.endMs : F.t[F.n - 1], F.t[F.n - 1]) : 0;

  const info = useMemo(() => {
    if (zeitAn && t != null) return infoZuZeit(F, t, tz);
    if (punkt != null && punkt < F.n) return { lat: F.glat[punkt], lng: F.glng[punkt], ...infoZuPunkt(F, punkt, false, tz) };
    return null;
  }, [F, zeitAn, t, punkt, tz]);
  const cursor = useMemo<KartenCursor | null>(
    () => (info ? { lat: info.lat, lng: info.lng, titel: info.titel, zusatz: info.zusatz } : null),
    [info],
  );

  const onPick = useCallback(
    (i: number) => {
      if (zeitAn) setT(F.t[i]);
      else setPunkt(i);
    },
    [F, zeitAn],
  );
  const onKachelFehler = useCallback(() => {
    setKachelFehler(true);
    setAnsicht('skizze');
  }, []);

  const hatGeo = F.n > 0 || d.plan.length > 0;
  if (!hatGeo) return <RouteSketch plan={plan} track={track} missed={missed} label={label} />;

  // an den Punkten die Uhrzeit DES PUNKTS — wie im PDF und im Fahrtenbuch (Kopf/Zeitleiste: Beginn/Ende der Aufzeichnung)
  const { startLabel, endeLabel } = startEndeLabels(F, tz, zeit);
  const clamp = (v: number) => Math.min(hi, Math.max(lo, v));

  /** Pfeiltasten: ±1 Min., mit Umschalt bzw. Bild↑/↓: ±10 Min. (Pos1/Ende macht der Browser) */
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const s = e.shiftKey || e.key === 'PageUp' || e.key === 'PageDown' ? 600000 : 60000;
    const vor = e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageUp';
    const zurueck = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageDown';
    if (!vor && !zurueck) return;
    e.preventDefault();
    setT(clamp((t ?? lo) + (vor ? s : -s)));
  };
  const zeigeZeit = (ms: number) => {
    setT(ms);
    kartenBox.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const c = ROUTE_COLORS;
  const umschalten = (
    <button
      type="button"
      className="fk-umschalt"
      onClick={() => {
        setKachelFehler(false);
        setAnsicht(ansicht === 'karte' ? 'skizze' : 'karte');
      }}
    >
      {ansicht === 'karte' ? $t('wd.FahrtAnsicht.alsSkizzeWieIm') : kachelFehler ? $t('wd.FahrtAnsicht.karteErneutLaden') : $t('wd.FahrtAnsicht.alsKarte')}
    </button>
  );

  return (
    <div className="fk">
      {ansicht === 'karte' ? (
        <figure className="fk-figur" ref={kartenBox}>
          <Suspense fallback={<div className="fk-map fk-wartet" aria-busy="true" aria-label={$t('wd.FahrtAnsicht.karteWirdGeladen')} />}>
            <FahrtKarte
              F={F}
              plan={d.plan}
              stuecke={d.stuecke}
              missed={d.missed}
              wege={d.wege}
              marken={d.marken}
              zeitAn={zeitAn}
              startLabel={startLabel}
              endeLabel={endeLabel}
              timeZone={tz}
              cursor={cursor}
              onPick={onPick}
              onKachelFehler={onKachelFehler}
              label={label}
            />
          </Suspense>
          <figcaption className="route-legend small muted">
            {d.plan.length >= 2 && (
              <span>
                <i style={{ background: c.planMap, opacity: 0.6 }} />{$t('wd.FahrtAnsicht.strassenDerTour')}
              </span>
            )}
            {F.n >= 2 && (
              <span>
                <i style={{ background: c.track }} />{$t('wd.FahrtAnsicht.gefahrenGps')}
              </span>
            )}
            {d.missed.length > 0 && (
              <span>
                <i className="fk-leg-strich" style={{ color: c.missed }} />{$t('wd.FahrtAnsicht.nichtBefahren')}
              </span>
            )}
            {F.unterbrechungen.length > 0 && (
              <span>
                <i className="fk-leg-punkte" />{$t('wd.FahrtAnsicht.unterbrechung')}
                {d.wege.some(Boolean) ? $t('wd.FahrtAnsicht.entlangDerVorlageWahrscheinliche') : ''}
              </span>
            )}
            {d.marken.length > 0 && <span>{$t('wd.FahrtAnsicht.t0945UhrzeitDort')}</span>}
            <span>{$t('wd.FahrtAnsicht.startGruenEndeDunkel')}</span>
            {umschalten}
          </figcaption>
        </figure>
      ) : (
        <>
          {kachelFehler && (
            <p className="small muted fk-hinweis">{$t('wd.FahrtAnsicht.dieKarteLiessSich')}</p>
          )}
          <RouteSketch plan={plan} track={track} missed={missed} label={label} marks={d.marken} mapLink={false} extra={umschalten} />
        </>
      )}

      {zeitAn && ansicht === 'karte' && (
        <div className="fk-regler">
          <label htmlFor={reglerId} className="small muted">
            {$t('wd.FahrtAnsicht.wannWarDasFahrzeug')}
          </label>
          <input
            id={reglerId}
            type="range"
            min={0}
            max={Math.max(1, Math.round((hi - lo) / 1000))}
            step={1}
            value={t == null ? 0 : Math.round((t - lo) / 1000)}
            onChange={(e) => setT(clamp(lo + Number(e.target.value) * 1000))}
            onKeyDown={onKey}
            aria-valuetext={info ? `${info.titel}${info.zusatz ? `. ${info.zusatz}` : ''}` : $t('wd.FahrtAnsicht.uhrStart', { fmtUhr: fmtUhr(lo, tz) })}
          />
          <div className="fk-skala small muted" aria-hidden="true">
            <span>{fmtUhr(lo, tz)}</span>
            <span>{fmtUhr(hi, tz)}</span>
          </div>
          <div className="fk-info">
            {info ? (
              <>
                <b>{info.titel}</b>
                {info.zusatz && <span className="muted"> · {info.zusatz}</span>}
              </>
            ) : (
              <span className="muted">{$t('wd.FahrtAnsicht.derBlauePunktZeigt')}</span>
            )}
          </div>
        </div>
      )}
      {!zeitAn && F.n >= 2 && info && ansicht === 'karte' && (
        <div className="fk-info">
          <b>{info.titel}</b>
        </div>
      )}

      {str?.art === 'ermittelt' && (
        <p className="small muted fk-strassen-hinweis" data-testid="strassen-ermittelt">
          {STRASSEN_ERMITTELT}
        </p>
      )}
      {str?.art === 'stoerung' && <p className="small muted fk-strassen-hinweis">{$t('wd.routeReport.strassenverlaufNichtVerfuegbar')}</p>}
      {strTab && (
        <section className="fk-strassen" aria-label={$t('wd.FahrtAnsicht.strassenverlauf')}>
          <h2 className="fk-strassen-titel">{$t('wd.FahrtAnsicht.strassenverlaufWannAufWelcher')}</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{$t('wd.FahrtAnsicht.uhrzeit')}</th>
                  <th>{$t('wd.FahrtAnsicht.strasse')}</th>
                  <th>{$t('wd.FahrtAnsicht.ort')}</th>
                  <th className="fk-r">{$t('wd.FahrtAnsicht.strecke')}</th>
                </tr>
              </thead>
              <tbody>
                {strTab.zeilen.map((z, i) => {
                  const von = fmtUhr(z.von, tz);
                  const bis = fmtUhr(z.bis, tz);
                  const zeitText = von === bis ? von : `${von}–${bis}`;
                  return (
                    <tr key={i}>
                      <td>
                        {ansicht === 'karte' ? (
                          <button type="button" className="fk-zeit-btn" onClick={() => zeigeZeit(clamp(z.von))} title={$t('wd.FahrtAnsicht.aufDerKarteZeigen')}>
                            {zeitText}
                          </button>
                        ) : (
                          zeitText
                        )}
                      </td>
                      <td className="wrap">
                        <b>{z.strasse}</b>
                      </td>
                      <td className="wrap">{ortText(z)}</td>
                      <td className="fk-r">{fmtStrecke(z.m)}</td>
                    </tr>
                  );
                })}
              </tbody>
              {strTab.summeM != null && (
                <tfoot>
                  <tr className="fk-summe">
                    <td colSpan={3}>
                      {$t('wd.FahrtAnsicht.zusammen')}{strTab.gesamtM != null && <span className="muted">{$tj('wd.FahrtAnsicht.gefahrenLautGps', { fmtStrecke: fmtStrecke(strTab.gesamtM) })}</span>}
                    </td>
                    <td className="fk-r">{fmtStrecke(strTab.summeM)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <p className="small muted fk-strassen-quelle">
            {$tj('wd.FahrtAnsicht.strassennamen', { w: ' ' })}
            <a href={STRASSEN_QUELLE_URL} target="_blank" rel="noreferrer">
              {STRASSEN_QUELLE}
            </a>{' '}
            {$tj('wd.FahrtAnsicht.nichtTeilDesPruefcodes', { strassenMethode: strassenMethode(strTab.quelle) })}{strassenMeterHinweis(strTab) ? ` ${strassenMeterHinweis(strTab)}` : ''}
          </p>
        </section>
      )}

      {zeitAn && d.zeilen.length > 0 && (
        <details className="fk-zeitleiste">
          <summary>
            {$tj('wd.FahrtAnsicht.zeitleisteAlleMinMit', { schritt: d.schritt })}
            <span className="small muted">{$t('wd.FahrtAnsicht.uhrzeitKmSeitStart')}</span>
          </summary>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{$t('wd.FahrtAnsicht.uhrzeit')}</th>
                  <th>{$t('wd.FahrtAnsicht.kmSeitStart')}</th>
                  {strTab && <th>{$t('wd.FahrtAnsicht.strasse')}</th>}
                  <th>{$t('wd.FahrtAnsicht.abschnitt')}</th>
                </tr>
              </thead>
              <tbody>
                {d.zeilen.map((z, i) => {
                  const zeitText = z.bis ? fmtSpanne(z.t, z.bis, tz) : fmtUhr(z.t, tz);
                  const s = strTab && z.art !== 'luecke' ? strasseZu(strTab.zeilen, z.t) : undefined;
                  return (
                    <tr key={i} className={`fk-z-${z.art}`}>
                      <td>
                        {ansicht === 'karte' ? (
                          <button type="button" className="fk-zeit-btn" onClick={() => zeigeZeit(z.t)} title={$t('wd.FahrtAnsicht.aufDerKarteZeigen')}>
                            {zeitText}
                          </button>
                        ) : (
                          zeitText
                        )}
                      </td>
                      <td>{fmtKm(z.dM)}</td>
                      {strTab && <td className="wrap">{s ? strassenText(s, strTab.mehrereOrte) : '—'}</td>}
                      <td className="wrap">{z.text}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
