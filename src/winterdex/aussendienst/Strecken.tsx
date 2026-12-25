// Fahrten im Außendienst — aufgebaut wie der Reiter „Fahrten“ der App (mobile/src/screens/RoutesScreen.tsx seit vc70,
// Rundgang 15.12.2026): große Kachel „Tour starten“ mit Auswahl, wegklickbare Hilfe „Was passt für dich?“, je eine farbige
// Karte für Straßen-Tour (blau) und Freie Fahrt (orange), darunter „Meine Straßen-Touren“ mit Fortschritt und „▶ Jetzt fahren“.
// Objekt-Tour: eigene Seite ./ObjektTour.tsx (19.12.2026) — der Hinweis führt direkt dorthin.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Car, Check, ChevronRight, CloudOff, FastForward, FileText, HelpCircle, Map as MapIcon, Play, Plus, Route as RouteIcon, X } from 'lucide-react';
import { fahrerUrl } from '../hilfeLinks';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDateTime, fmtTime, fmtUhrzeit } from '../../lib/format';
import { fmtDistance, RoutesMissingError, type LatLng, type Route, type RunMeta } from '../routes';
import { heuteTeilText, strassenWort, tourenFehlenText, tourenHeute, tourHeuteGefahrenText } from '../strassenTour';
import { StrassenHinweis, useHeute } from '../StrassenHinweis';
import type { Property } from '../types';
import { isToday } from '../einsatz/amount';
import { isNetworkError } from '../einsatz/backend';
import { useEinsatz, usePendingSync } from '../einsatz/context';
import { newId } from '../einsatz/data';
import { emitPendingChanged, onPendingChanged } from '../einsatz/store';
import { pathLengthM, round6 } from './geo';
import { nextTryLabel as nextLabel } from '../../lib/retryLater';
import { FREE_ROUTES, PRO_HOW, PRO_UNKLAR, ProUnklarError, istGratisGrenze } from '../pro';
import { deleteActiveRun, deletePendingRun, listPendingRuns, offeneAufzeichnung, type ActiveRun, type PendingRun } from './runStore';
import { GratisFehler } from '../GratisHinweise';
import { aufGratisAenderung, gratisArt } from '../gratisLage';
import { $t, $tj, $gebiet, $modulText } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

export { FREE_ROUTES };
const $FREE_ROUTES_TEXT = () => $t('wd.aussendienst.Strecken.imGratisPaketIst', { PRO_HOW });
export let FREE_ROUTES_TEXT = $FREE_ROUTES_TEXT();
$modulText(() => (FREE_ROUTES_TEXT = $FREE_ROUTES_TEXT()));

/** „Was passt für dich?“ ausgeblendet (je Gerät/Browser, wie in der App) */
const HILFE_KEY = 'wd-fahrten-hilfe-zu';
const hilfeGelesen = () => {
  try {
    return localStorage.getItem(HILFE_KEY) === '1';
  } catch {
    return false;
  }
};

/** Sätze wie in der App (lib/startAuswahl.ts) — eine Sprache in App und Browser */
const $STRASSEN_TOUR_SATZ = () => $t('wd.aussendienst.Strecken.deineFestenStrassenWinterdex');
let STRASSEN_TOUR_SATZ = $STRASSEN_TOUR_SATZ();
$modulText(() => (STRASSEN_TOUR_SATZ = $STRASSEN_TOUR_SATZ()));
const $FREIE_FAHRT_SATZ = () => $t('wd.aussendienst.Strecken.einfachLosfahrenFuerEinmalige');
let FREIE_FAHRT_SATZ = $FREIE_FAHRT_SATZ();
$modulText(() => (FREIE_FAHRT_SATZ = $FREIE_FAHRT_SATZ()));

/** Art einer Straßen-Tour wie in der App-Liste: „7 Straßen“ · „aus 4 Objekten“ · alte Aufzeichnung „eigene Strecke“ */
const tourArt = (r: Route) =>
  r.source === 'objects' ? $t('wd.aussendienst.Strecken.ausObjekten', { w: r.property_ids?.length ?? 0 }) : (r.abschnitte?.length ?? 0) > 0 ? strassenWort(r.abschnitte!.length) : $t('wd.aussendienst.Strecken.eigeneStrecke');

interface StartWahl {
  key: string;
  art: 'strassen' | 'neu' | 'frei';
  titel: string;
  satz: string;
  los: () => void;
}

export function Strecken() {
  const { be, userId, base, owner } = useEinsatz();
  const navigate = useNavigate();
  const list = `${base}/strecken`;
  const state = useAsync(async () => {
    try {
      const [routes, runs] = await Promise.all([be.listRoutes(), be.listTodayRuns()]);
      return { routes, runs, missing: false };
    } catch (e) {
      if (e instanceof RoutesMissingError) return { routes: [] as Route[], runs: [] as RunMeta[], missing: true };
      if (isNetworkError(e)) throw new Error($t('wd.aussendienst.Strecken.keineVerbindungZumServer'));
      throw e;
    }
  }, [be]);
  useLiveRefresh([state.refresh]);
  useHeute();
  // Nach „Strecke wählen“ (Gratis nach Ablauf von Pro) sind Strecken stillgelegt → Liste auffrischen
  useEffect(() => aufGratisAenderung(state.refresh), [state.refresh]);
  // wartende Einsätze und Fahrten im Hintergrund nachsenden; „Jetzt senden“ versucht auch abgelehnte sofort
  const { sending, sendNow } = usePendingSync();

  const [active, setActive] = useState<ActiveRun | null>(null);
  const [pending, setPending] = useState<PendingRun[]>([]);
  const [creating, setCreating] = useState(false);
  const [gate, setGate] = useState<false | 'grenze' | 'unklar'>(false);
  const [discard, setDiscard] = useState<'active' | PendingRun | null>(null);
  const [query, setQuery] = useState('');
  const [hilfeZu, setHilfeZu] = useState(hilfeGelesen);
  const [wahl, setWahl] = useState<StartWahl[] | null>(null);
  const hilfeUmschalten = (zu: boolean) => {
    setHilfeZu(zu);
    try {
      if (zu) localStorage.setItem(HILFE_KEY, '1');
      else localStorage.removeItem(HILFE_KEY);
    } catch {
      /* privates Fenster: nur für diesen Besuch */
    }
  };
  const aktivName = active ? (active.mode === 'plan' ? $t('wd.aussendienst.Strecken.neueStrassenTour', { w: active.planName ?? '' }) : (active.routeName ?? $t('wd.aussendienst.Strecken.freieFahrt'))) : '';

  useEffect(() => {
    let alive = true;
    const read = () => {
      void offeneAufzeichnung(be, userId).then((a) => alive && setActive(a));
      void listPendingRuns(userId).then((p) => {
        if (!alive) return;
        setPending((prev) => {
          if (p.length < prev.length) state.refresh();
          return p;
        });
      });
    };
    read();
    const off = onPendingChanged(read);
    return () => {
      alive = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const newRoute = async (routes: Route[]) => {
    if (routes.filter((r) => r.active).length >= FREE_ROUTES) {
      // Pro unklar (Abo-Dienst gestört, kein letzter sicherer Stand) → Hinweis „gleich nochmal“ statt still erlauben
      const pro = await be.isPro().catch((e: unknown) => (e instanceof ProUnklarError ? null : Promise.reject(e)));
      if (pro === null) return setGate('unklar');
      if (!pro) return setGate('grenze');
    }
    setCreating(true);
  };

  return (
    <div className="ez">
      <h1>{$t('wd.aussendienst.Strecken.fahrten')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.aussendienst.Strecken.fuerGehwegeStrassenUnd')}
      </p>

      {active && (
        <div className="ez-pending" role="status">
          <div className="ez-pending-head">
            <RouteIcon className="i" aria-hidden />
            <b>{active.stoppedAt ? $t('wd.aussendienst.Strecken.fahrtNochNichtGespeichert') : $t('wd.aussendienst.Strecken.unterbrocheneAufzeichnung')}</b>
          </div>
          <p className="small">
            {active.mode === 'plan' ? $t('wd.aussendienst.Strecken.neueStrassenTour2', { w: active.planName ?? '' }) : (active.routeName ?? $t('wd.aussendienst.Strecken.freieFahrt'))}{$tj('wd.aussendienst.Strecken.beginn', { w: ' ', fmtDateTime: fmtDateTime(active.startedAt), fmtDistance: fmtDistance(active.lengthM) })}
          </p>
          <div className="ez-actions" style={{ marginTop: 8 }}>
            <Link to={`${list}/frei?weiter=1`} className="btn ez-big">
              <Play className="i" aria-hidden /> {active.stoppedAt ? $t('wd.aussendienst.Strecken.jetztAbschliessen') : $t('wd.aussendienst.Strecken.fortsetzen')}
            </Link>
            {!active.stoppedAt && active.mode === 'run' && (
              <Link to={`${list}/frei?weiter=ende`} className="btn ghost ez-big">
                {$tj('wd.aussendienst.Strecken.abschliessenEnde', { fmtTime: fmtTime(active.savedAt) })}
              </Link>
            )}
            <button type="button" className="btn ghost small" onClick={() => setDiscard('active')}>
              {$t('wd.aussendienst.Strecken.verwerfen')}
            </button>
          </div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="ez-pending" role="status">
          <div className="ez-pending-head">
            <CloudOff className="i" aria-hidden />
            <b>{pending.length === 1 ? $t('wd.aussendienst.Strecken.t1FahrtWartet') : $t('wd.aussendienst.Strecken.fahrtenWarten', { length: pending.length, '#': pending.length })}{$t('wd.aussendienst.Strecken.aufDieUebertragung')}</b>
          </div>
          <p className="small">{$t('wd.aussendienst.Strecken.sicherAufDiesemGeraet')}</p>
          <ul>
            {pending.map((p) => (
              <li key={p.key}>
                <span>
                  {p.routeName ?? $t('wd.aussendienst.Strecken.freieFahrt')} · {fmtDateTime(p.row.started_at)}
                  {p.lastError && (
                    <span className="ez-pending-err">
                      {$tj('wd.aussendienst.Strecken.vomServerNichtAngenommen', { lastError: p.lastError, nextLabel: nextLabel(p) })}
                    </span>
                  )}
                </span>
                {p.lastError && (
                  <button type="button" className="btn ghost small" onClick={() => setDiscard(p)}>
                    {$t('wd.aussendienst.Strecken.verwerfen')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="btn small" onClick={sendNow} disabled={sending}>
            {sending ? $t('wd.aussendienst.Strecken.sendet') : $t('wd.aussendienst.Strecken.jetztSenden')}
          </button>
          {/* Gratis nach Ablauf von Pro: statt nur „nicht angenommen“ gleich wählen/tauschen bzw. Pro holen */}
          {(() => {
            const g = pending.find((p) => p.lastError && gratisArt(p.lastError));
            const art = g ? gratisArt(g.lastError) : null;
            return g && art ? (
              <GratisFehler
                art={art}
                zielId={g.row.route_id}
                aboUrl={`${base}/abo`}
                zusatz={$t('wd.aussendienst.Strecken.dieWartendenFahrtenBleiben')}
                onGewaehlt={sendNow}
              />
            ) : null;
          })()}
        </div>
      )}

      <LoadGuard state={state}>
        {({ routes, runs, missing }) => {
          if (missing) {
            return (
              <div className="info-box">
                {$t('wd.aussendienst.Strecken.dieseFunktionWirdFuer')}
              </div>
            );
          }
          const today = runs.filter((r) => !r.canceled && isToday(r.started_at));
          // auch Fahrten, die noch auf diesem Gerät warten; ohne Straßenliste ist offen, ob alle Straßen gefahren sind
          const wartend = pending.map(({ row }) => ({ ...row, strassenFehlen: row.abschnitte?.length ? undefined : (true as const) }));
          const heute = tourenHeute(routes, [...wartend, ...runs], isToday);
          // offene zuerst, dann erst zum Teil gefahrene (oder Straßen nicht geladen), fertige zuletzt
          const rang = (r: Route) => {
            const s = heute.get(r.id);
            return !s ? 0 : s.art === 'alle' ? 2 : 1;
          };
          const offeneZuerst = (a: Route, b: Route) => rang(a) - rang(b) || a.name.localeCompare(b.name, $gebiet('de'));
          const freeToday = today.filter((r) => !r.route_id && !r.route_name).length;
          const act = routes.filter((r) => r.active);
          const paused = routes.filter((r) => !r.active);
          const q = query.trim().toLowerCase();
          const shown = act
            .filter((r) => !q || `${r.name} ${r.notes ?? ''}`.toLowerCase().includes(q))
            .sort(offeneZuerst);
          const doneCount = act.filter((r) => heute.has(r.id)).length;
          const teilCount = act.filter((r) => heute.get(r.id)?.art === 'teil').length;
          // „Alle gefahren“ nur, wenn von jeder Tour alle Straßen gefahren sind
          const alleFertig = act.every((r) => heute.get(r.id)?.art === 'alle');
          // Auswahl hinter „Tour starten“ (wie der Start-Dialog der App): offene Straßen-Touren zuerst, dann neue, Freie Fahrt
          const startWahl: StartWahl[] = [
            ...[...act]
              .sort(offeneZuerst)
              .map((r): StartWahl => {
                const s = heute.get(r.id);
                return {
                  key: r.id,
                  art: 'strassen',
                  titel: r.name,
                  satz: $t('wd.aussendienst.Strecken.strassenTour', { tourArt: tourArt(r), w: !s ? '' : s.art === 'teil' ? ` · ${heuteTeilText(s)}` : $t('wd.aussendienst.Strecken.heuteSchonGefahrenUhr', { fmtTime: fmtUhrzeit(s.at) }) }),
                  los: () => navigate(`${list}/${r.id}/fahren`),
                };
              }),
            ...(owner
              ? [{ key: 'neu', art: 'neu' as const, titel: act.length ? $t('wd.aussendienst.Strecken.neueStrassenTourAnlegen') : $t('wd.aussendienst.Strecken.ersteStrassenTourAnlegen'), satz: $t('wd.aussendienst.Strecken.einmalAbfahrenDanachStartest'), los: () => void newRoute(routes) }]
              : []),
            { key: 'frei', art: 'frei', titel: $t('wd.aussendienst.Strecken.freieFahrt'), satz: FREIE_FAHRT_SATZ, los: () => navigate(`${list}/frei`) },
          ];
          const arten = [...(act.length || owner ? [$t('wd.aussendienst.Strecken.strassenTour2')] : []), $t('wd.aussendienst.Strecken.freieFahrt')];
          const starten = () => {
            if (active) return navigate(`${list}/frei?weiter=1`);
            if (startWahl.length === 1) return startWahl[0].los();
            setWahl(startWahl);
          };
          const pct = act.length ? Math.round((doneCount / act.length) * 100) : 0;
          return (
            <>
              {/* Große Kachel wie in der App (TourStartKnopf): läuft etwas → grün „Weiter: …“ */}
              <button
                type="button"
                className={`fa-start${active ? ' weiter' : ''}`}
                onClick={starten}
                aria-label={active ? $t('wd.aussendienst.Strecken.weiter', { aktivName }) : $t('wd.aussendienst.Strecken.tourStartenWaehleWas', { join: arten.join(', ') })}
              >
                <svg className="fa-start-zier" viewBox="0 0 112 56" aria-hidden>
                  <path d="M6 50 C 24 26, 40 50, 58 28 S 92 8, 106 8" />
                  <circle cx="6" cy="50" r="4" />
                  <circle cx="58" cy="28" r="4" />
                  <circle cx="106" cy="8" r="5" />
                </svg>
                <span className="fa-start-scheibe" aria-hidden>
                  {active ? <FastForward /> : <Play />}
                </span>
                <span className="fa-start-text">
                  <b>{active ? $t('wd.aussendienst.Strecken.weiter', { aktivName }) : $t('wd.aussendienst.Strecken.tourStarten')}</b>
                  <span>{active ? $t('wd.aussendienst.Strecken.weitermachenOderAbschliessen') : $t('wd.aussendienst.Strecken.waehleWasDuFahren')}</span>
                  {!active && (
                    <span className="fa-start-arten" aria-hidden>
                      {arten.map((a, i) => (
                        <span key={a}>
                          {i === arten.length - 1 ? <Car /> : <MapIcon />} {a}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="fa-start-pfeil" aria-hidden>
                  <ChevronRight />
                </span>
              </button>

              {!hilfeZu && (
                <div className="card fa-karte">
                  <div className="fa-hilfe-kopf">
                    <b>{$t('wd.aussendienst.Strecken.wasPasstFuerDich')}</b>
                    <button type="button" className="fa-zu" onClick={() => hilfeUmschalten(true)} aria-label={$t('wd.aussendienst.Strecken.hilfeWasPasstFuer')}>
                      <X aria-hidden />
                    </button>
                  </div>
                  <p className="fa-faust">
                    {$t('wd.aussendienst.Strecken.jedenTagDieselbenStrassen')}
                    <br />
                    {$t('wd.aussendienst.Strecken.gehwegeUndObjekteDer')}
                    <br />
                    {$t('wd.aussendienst.Strecken.einmaligOderSpontanFreie')}
                  </p>
                  <details className="fa-klapp">
                    <summary>{$t('wd.aussendienst.Strecken.wannNehmeIchWas')}</summary>
                    <p>
                      <b>{$t('wd.aussendienst.Strecken.strassenTour3')}</b>{$t('wd.aussendienst.Strecken.duRaeumstRegelmaessigDieselben')}
                    </p>
                    <p>
                      <b>{$t('wd.aussendienst.Strecken.freieFahrt2')}</b>{$t('wd.aussendienst.Strecken.einmaligerAuftragNotfallOder')}
                    </p>
                  </details>
                  <details className="fa-klapp">
                    <summary>{$t('wd.aussendienst.Strecken.wasStehtImNachweis')}</summary>
                    <p>
                      <b>{$t('wd.aussendienst.Strecken.strassenTour3')}</b>{$t('wd.aussendienst.Strecken.einNachweisFuerDie')}
                    </p>
                    <p>
                      <b>{$t('wd.aussendienst.Strecken.freieFahrt2')}</b>{$t('wd.aussendienst.Strecken.karteDerFahrtUhrzeit')}
                    </p>
                    <p>{$t('wd.aussendienst.Strecken.beideMitPruefcodeNachtraeglich')}</p>
                  </details>
                  <details className="fa-klapp">
                    <summary>{$t('wd.aussendienst.Strecken.pauseOderSeiteVerlassen')}</summary>
                    <p>
                      {$t('wd.aussendienst.Strecken.wirdDieSeiteVerlassen')}
                    </p>
                  </details>
                  <a className="fa-link" href={fahrerUrl()} target="_blank" rel="noreferrer">
                    <FileText aria-hidden />{$t('wd.aussendienst.Strecken.anleitungFuerFahrerPdf')}<ChevronRight aria-hidden />
                  </a>
                </div>
              )}

              <div className="card fa-karte fa-blau">
                <div className="fa-kopf">
                  <span className="fa-kachel" aria-hidden>
                    <MapIcon />
                  </span>
                  <span>
                    <b>{$t('wd.aussendienst.Strecken.strassenTour2')}</b>
                    <span>{STRASSEN_TOUR_SATZ}</span>
                  </span>
                </div>
                {act.length > 0 && <p className="muted small">{$t('wd.aussendienst.Strecken.deineStrassenTourenStehen')}</p>}
                {owner ? (
                  <button type="button" className="btn ez-big" onClick={() => void newRoute(routes)}>
                    <Plus className="i" aria-hidden />{$t('wd.aussendienst.Strecken.neueStrassenTourAnlegen2')}
                  </button>
                ) : (
                  <p className="muted small">{$t('wd.aussendienst.Strecken.strassenTourenLegtBei')}</p>
                )}
                <details className="fa-klapp">
                  <summary>{$t('wd.aussendienst.Strecken.wieGehtDas')}</summary>
                  <ol>
                    <li>{$t('wd.aussendienst.Strecken.neueStrassenTourAnlegen3')}</li>
                    <li>
                      {$t('wd.aussendienst.Strecken.amAnfangStartenDie')}
                    </li>
                    <li>{$t('wd.aussendienst.Strecken.abJetztBeiDer')}</li>
                  </ol>
                </details>
              </div>

              <div className="card fa-karte fa-orange">
                <div className="fa-kopf">
                  <span className="fa-kachel" aria-hidden>
                    <Car />
                  </span>
                  <span>
                    <b>{$t('wd.aussendienst.Strecken.freieFahrt')}</b>
                    <span>{FREIE_FAHRT_SATZ}</span>
                  </span>
                </div>
                {!active && (
                  <Link to={`${list}/frei`} className="btn ez-big fa-los">
                    <Play className="i" aria-hidden />{$t('wd.aussendienst.Strecken.freieFahrtStarten')}
                  </Link>
                )}
                <details className="fa-klapp">
                  <summary>{$t('wd.aussendienst.Strecken.wieGehtDas')}</summary>
                  <ol>
                    <li>{$t('wd.aussendienst.Strecken.freieFahrtStartenWinterdex')}</li>
                    <li>{$t('wd.aussendienst.Strecken.fahrenRaeumenStreuen')}</li>
                    <li>{$t('wd.aussendienst.Strecken.beendenMassnahmeWaehlenSpeichern')}</li>
                  </ol>
                </details>
                {freeToday > 0 && (
                  <p className="muted small">{$t('wd.aussendienst.Strecken.heute')}{freeToday === 1 ? $t('wd.aussendienst.Strecken.t1FreieFahrt') : $t('wd.aussendienst.Strecken.freieFahrten', { freeToday, '#': freeToday })}{$t('wd.aussendienst.Strecken.zuFindenUnterEinsaetze')}</p>
                )}
              </div>

              <Link to={`${base}/objekt-tour`} className="fa-hinweis">
                <Building2 aria-hidden />{$t('wd.aussendienst.Strecken.gehwegeUndObjekteAbarbeiten')}
              </Link>
              {hilfeZu && (
                <button type="button" className="fa-link" onClick={() => hilfeUmschalten(false)}>
                  <HelpCircle aria-hidden />{$t('wd.aussendienst.Strecken.welcheFahrtPasstHilfe')}
                </button>
              )}

              <h2 className="fa-titel">{$t('wd.aussendienst.Strecken.meineStrassenTouren')}</h2>
              {act.some((r) => heute.get(r.id)?.art === 'unbekannt') && <StrassenHinweis onNeu={state.refresh} />}
              {act.length > 0 ? (
                <div className="card fa-fortschritt">
                  <div>
                    <span>{alleFertig ? $t('wd.aussendienst.Strecken.alleStrassenTourenGefahren') : $t('wd.aussendienst.Strecken.heuteGefahren')}</span>
                    <b>
                      {alleFertig ? <Check className="i" aria-hidden /> : null}
                      {doneCount} <small>{$t('wd.aussendienst.Strecken.von')}{act.length}</small>
                    </b>
                  </div>
                  <div className="fa-balken" role="progressbar" aria-valuemin={0} aria-valuemax={act.length} aria-valuenow={doneCount} aria-label={$t('wd.aussendienst.Strecken.heuteGefahreneStrassenTouren')}>
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  {teilCount > 0 && <p className="small" style={{ margin: '8px 0 0' }}>{tourenFehlenText(teilCount)}</p>}
                </div>
              ) : (
                <div className="card empty">
                  {$tj('wd.aussendienst.Strecken.nochKeineStrassenTour', { w: ' ' })}
                  {owner
                    ? $t('wd.aussendienst.Strecken.legeObenEineAn')
                    : $t('wd.aussendienst.Strecken.sobaldDeinBetriebStrassen')}
                </div>
              )}

              {act.length >= 6 && (
                <label className="ez-search">
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={$t('wd.aussendienst.Strecken.strassenTourSuchen')} aria-label={$t('wd.aussendienst.Strecken.strassenTourSuchen')} style={{ paddingLeft: 14 }} />
                </label>
              )}
              <ul className="fa-liste">
                {shown.map((r) => {
                  const s = heute.get(r.id);
                  return (
                    <li key={r.id} className="card fa-tour">
                      <Link to={`${list}/${r.id}`} className="fa-tour-kopf">
                        <span className="fa-kachel" aria-hidden>
                          {r.source === 'objects' ? <Building2 /> : <MapIcon />}
                        </span>
                        <span className="fa-tour-text">
                          <b>{r.name}</b>
                          <span className="muted">
                            {tourArt(r)} · {fmtDistance(r.length_m)}
                          </span>
                        </span>
                        {s?.art === 'teil' ? (
                          <span className="badge amber">{heuteTeilText(s)}</span>
                        ) : s?.art === 'unbekannt' ? (
                          <span className="badge">{tourHeuteGefahrenText()}</span>
                        ) : s ? (
                          <span className="badge green">
                            <Check className="i" aria-hidden />{$t('wd.aussendienst.Strecken.heute2')}
                          </span>
                        ) : (
                          <span className="badge">{$t('wd.aussendienst.Strecken.heuteOffen')}</span>
                        )}
                      </Link>
                      <p className="muted small fa-status">
                        {s ? $t('wd.aussendienst.Strecken.heuteGefahrenUmUhr', { fmtTime: fmtUhrzeit(s.at) }) : $t('wd.aussendienst.Strecken.heuteNochNichtGefahren')}
                      </p>
                      {!s && !active && (
                        <Link to={`${list}/${r.id}/fahren`} className="btn ez-big fa-los">
                          <Play className="i" aria-hidden />{$t('wd.aussendienst.Strecken.jetztFahren')}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              {q && shown.length === 0 && <div className="card empty">{$tj('wd.aussendienst.Strecken.keineStrassenTourGefunden', { trim: query.trim() })}</div>}

              {owner && paused.length > 0 && (
                <details className="ez-home">
                  <summary>{$tj('wd.aussendienst.Strecken.pausierteStrassenTouren', { length: paused.length })}</summary>
                  <ul className="ez-list" style={{ marginTop: 10 }}>
                    {paused.map((r) => (
                      <li key={r.id}>
                        <Link to={`${list}/${r.id}`} className="sr-route off">
                          <span className="ez-prop-text">
                            <b>{r.name}</b>
                            <span className="muted">{$t('wd.aussendienst.Strecken.pausiertAntippenUmSie')}</span>
                          </span>
                          <ChevronRight className="i" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {creating && <NeueStrecke onClose={() => setCreating(false)} onSaved={(id) => navigate(`${list}/${id}`)} />}
            </>
          );
        }}
      </LoadGuard>

      {wahl && (
        <Modal title={$t('wd.aussendienst.Strecken.wasMoechtestDuStarten')} onClose={() => setWahl(null)} dirty={false}>
          <ul className="fa-wahl">
            {wahl.map((w) => (
              <li key={w.key}>
                <button
                  type="button"
                  className={`fa-wahl-zeile fa-${w.art}`}
                  onClick={() => {
                    setWahl(null);
                    w.los();
                  }}
                >
                  <span className="fa-kachel" aria-hidden>
                    {w.art === 'frei' ? <Car /> : w.art === 'neu' ? <Plus /> : <MapIcon />}
                  </span>
                  <span className="fa-tour-text">
                    <b>{w.titel}</b>
                    <span className="muted">{w.satz}</span>
                  </span>
                  <ChevronRight className="i" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {gate && (
        <Modal title={gate === 'unklar' ? $t('wd.aussendienst.Strecken.proStatusWirdGeprueft') : $t('wd.aussendienst.Strecken.mehrStrassenTourenMit')} onClose={() => setGate(false)} dirty={false}>
          <p>{gate === 'unklar' ? PRO_UNKLAR : FREE_ROUTES_TEXT}</p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => setGate(false)}>
              {$t('wd.aussendienst.Strecken.verstanden')}
            </button>
          </div>
        </Modal>
      )}
      {discard && (
        <Modal title={discard === 'active' ? $t('wd.aussendienst.Strecken.aufzeichnungVerwerfen') : $t('wd.aussendienst.Strecken.fahrtVerwerfen')} onClose={() => setDiscard(null)} dirty={false}>
          <p>
            {discard === 'active'
              ? $t('wd.aussendienst.Strecken.dieBisherGefahreneStrecke')
              : $t('wd.aussendienst.Strecken.derServerHatDiese')}
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ghost ez-big" onClick={() => setDiscard(null)}>
              {$t('wd.aussendienst.Strecken.abbrechen')}
            </button>
            <button
              type="button"
              className="btn ez-big ez-danger"
              onClick={() => {
                const d = discard;
                setDiscard(null);
                void (d === 'active' ? deleteActiveRun(userId) : deletePendingRun(d.row.id)).then(emitPendingChanged);
              }}
            >
              {$t('wd.aussendienst.Strecken.verwerfen')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Neue Strecke: Name + Hinweis, dann „Einmal abfahren“ (empfohlen) oder „Aus Objekten verbinden“. */
function NeueStrecke({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { be, userId, orgId, base } = useEinsatz();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [how, setHow] = useState<'drive' | 'objects'>('drive');
  const [props, setProps] = useState<Property[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [id] = useState(newId);

  useEffect(() => {
    if (how !== 'objects' || props) return;
    be.listProperties().then(
      (p) => setProps(p.filter((x) => x.active && x.lat != null && x.lng != null)),
      () => setError($t('wd.aussendienst.Strecken.objekteKonntenNichtGeladen')),
    );
  }, [how, props, be, userId]);

  const pickedProps = picked.map((pid) => props?.find((p) => p.id === pid)).filter((p): p is Property => !!p);
  const path: LatLng[] = pickedProps.map((p) => [round6(p.lat!), round6(p.lng!)]);

  const go = async () => {
    setError(null);
    if (!name.trim()) return setError($t('wd.aussendienst.Strecken.bitteDerStrassenTour'));
    if (how === 'drive') {
      const q = new URLSearchParams({ plan: '1', name: name.trim() });
      if (notes.trim()) q.set('notes', notes.trim());
      return navigate(`${base}/strecken/frei?${q.toString()}`);
    }
    if (picked.length < 2) return setError($t('wd.aussendienst.Strecken.bitteMindestensZweiObjekte'));
    setBusy(true);
    try {
      await be.saveRoute({ id, org_id: orgId, name: name.trim(), notes: notes.trim() || null, path, source: 'objects', property_ids: picked, active: true });
      onSaved(id);
    } catch (e) {
      setError(
        isNetworkError(e)
          ? $t('wd.aussendienst.Strecken.zumSpeichernEinerStrassen')
          : istGratisGrenze(e) // Server-Grenze (zweites Gerät hat inzwischen eine Strecke aktiv)
            ? FREE_ROUTES_TEXT
            : $t('wd.aussendienst.Strecken.nichtGespeichert', { w: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) }),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={$t('wd.aussendienst.Strecken.neueStrassenTour3')} onClose={onClose}>
      <div className="ez">
        <label className="field">
          {$t('wd.aussendienst.Strecken.nameDerStrassenTour')}
          <input value={name} maxLength={120} placeholder={$t('wd.aussendienst.Strecken.zBGehwegHauptstrasse')} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          {$t('wd.aussendienst.Strecken.hinweisOptional')}
          <input value={notes} maxLength={300} placeholder={$t('wd.aussendienst.Strecken.zBBeidseitigInkl')} onChange={(e) => setNotes(e.target.value)} />
        </label>
        <h2 className="ez-section" style={{ marginTop: 6 }}>{$t('wd.aussendienst.Strecken.wieSollDieStrassen')}</h2>
        <div className="ez-chips" role="group" aria-label={$t('wd.aussendienst.Strecken.art')}>
          <button type="button" className={`ez-chip${how === 'drive' ? ' on' : ''}`} aria-pressed={how === 'drive'} onClick={() => setHow('drive')}>
            {$t('wd.aussendienst.Strecken.einmalAbfahrenEmpfohlen')}
          </button>
          <button type="button" className={`ez-chip${how === 'objects' ? ' on' : ''}`} aria-pressed={how === 'objects'} onClick={() => setHow('objects')}>
            {$t('wd.aussendienst.Strecken.ausObjektenVerbinden')}
          </button>
        </div>
        {how === 'drive' ? (
          <p className="muted small">{$t('wd.aussendienst.Strecken.duFaehrstDieTour')}</p>
        ) : (
          <>
            <p className="muted small">{$t('wd.aussendienst.Strecken.objekteInFahrreihenfolgeAntippen')}</p>
            {props === null ? (
              <span className="spinner" />
            ) : props.length < 2 ? (
              <div className="info-box">{$t('wd.aussendienst.Strecken.dafuerBrauchtEsMindestens')}</div>
            ) : (
              <div className="ez-chips">
                {props.map((p) => {
                  const n = picked.indexOf(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`ez-chip${n >= 0 ? ' on' : ''}`}
                      aria-pressed={n >= 0}
                      onClick={() => setPicked((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                    >
                      {n >= 0 ? `${n + 1}. ` : ''}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
            {picked.length >= 2 && (
              <p className="muted small">
                {$tj('wd.aussendienst.Strecken.objekteCaLuftlinie', { length: picked.length, fmtDistance: fmtDistance(pathLengthM(path)) })}
              </p>
            )}
          </>
        )}
        {error && <div className="error-box">{error}</div>}
        <div className="ez-actions">
          <button type="button" className="btn ez-big" onClick={() => void go()} disabled={busy}>
            {how === 'drive' ? $t('wd.aussendienst.Strecken.weiterZurAufzeichnung') : busy ? $t('wd.aussendienst.Strecken.speichern') : $t('wd.aussendienst.Strecken.strassenTourSpeichern')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
