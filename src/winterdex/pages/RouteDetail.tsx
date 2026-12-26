// Eine Strecke/Tour: Skizze (Vorlage + letzte Fahrt), Straßen der Tour (12.12.2026), Fahrtenbuch als PDF, Fahrten im Zeitraum.
import { imBericht } from '../../i18n/bericht.ts';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileDown, Pencil } from 'lucide-react';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { ExcelButton } from '../../components/ExcelButton';
import { ExportNotice } from '../../lib/xlsx';
import { checkPeriod, requirePro, saveSheets } from '../exportActions';
import { periodLabel, runSheets, exportZone } from '../exportLists';
import { fmtDate, fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { openReportWindowAfter } from '../../lib/print';
import { FahrtAnsicht } from '../FahrtAnsicht';
import { buildRouteLogHtmlMitDetails, type FahrtenLader } from '../routeReport';
import { fetchOrgPro, withWatermark } from '../pro';
import { fetchRoute, fetchRun, fetchRunAbschnitte, fetchRunTracks, fetchRuns, fmtDistance, mitStrassenliste, type Route, type Run } from '../routes';
import { fetchStrassen, fetchStrassenViele, STRASSEN_PDF_HINWEIS, strassenOffen, type StrassenStand } from '../strassen';
import { useStrassenNachladen } from '../strassenNachladen';
import { betriebsZone } from '../nachweisZeit';
import { ladeWetterMitFrist, wetterFuerBericht } from '../wetterBeleg';
import { RunTable } from './Routes';
import { STRECKE_LOESCHEN_KNOPF, streckeEntfernenWeb, streckeLoeschenRpc } from '../streckeLoeschen';
import { abschnittPfad, strassenWort } from '../strassenTour';
import { pathLengthM } from '../routes';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

export function RouteDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const owner = org?.role === 'owner';
  const navigate = useNavigate();
  const [loescht, setLoescht] = useState(false);
  // Uhrzeiten der Fahrt in der Zone des Betriebs (wie Fahrt-Detail und PDF), nie in der des Geräts
  const tz = betriebsZone(org?.org);
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [printErr, setPrintErr] = useState<string | null>(null);
  // Doppelklick-Sperre: jeder Klick öffnete ein neues Fenster und lud bis zu 100 Spuren + Kartenkacheln neu
  const [druckt, setDruckt] = useState(false);

  const state = useAsync<{ route: Route; last: Run | null; lastStrassen: StrassenStand | null }>(async () => {
    const route = await fetchRoute(client, id!);
    if (!route) throw new Error($t('wd.pages.RouteDetail.dieseStrassenTourWurde'));
    // Letzte gültige Fahrt mit Spur für die Karte (grün über grau) — mit Uhrzeiten und Straßenverlauf wie im Fahrt-Detail.
    const recent = await fetchRuns(client, { routeId: route.id, limit: 20 });
    const lastMeta = recent.find((r) => !r.canceled);
    const [last, lastStrassen] = lastMeta ? await Promise.all([fetchRun(client, lastMeta.id), fetchStrassen(client, lastMeta.id)]) : [null, null];
    return { route, last, lastStrassen };
  }, [client, id]);

  const runsState = useAsync(
    () =>
      // Vollständig: Grundlage des Strecken-Nachweis-PDF (auch über 500/1.000 Fahrten im Zeitraum).
      fetchRuns(client, {
        all: true,
        routeId: id,
        from: from ? parseLocalDate(from) : undefined,
        to: to ? parseLocalDate(to) : undefined,
      }),
    [client, id, from, to],
  );

  // Live: letzte Fahrt in der Skizze + Fahrtenliste aktuell halten.
  useLiveRefresh([state.refresh, runsState.refresh]);
  // Straßenverlauf der letzten Fahrt „wird ermittelt“ → alle 20 s selbst nachfragen (höchstens 10 min)
  const lastStr = useStrassenNachladen(state.data?.last?.id, state.data?.lastStrassen, (rid) => fetchStrassen(client, rid), state.data?.last);

  // Pro vorab laden: das Druckfenster muss direkt beim Klick aufgehen (sonst blockt der Browser das Pop-up)
  const proState = useAsync(() => fetchOrgPro(client), [client]);
  // Fahrtenbuch mit den Fahrten im Einzelnen (Straßenverlauf + kompaktes Kartenbild je Fahrt, seit 25.11.2026):
  // Fenster sofort im Klick öffnen, Details mit Fristen nachladen — das PDF entsteht immer.
  function printLog(route: Route) {
    if (druckt) return;
    setPrintErr(null);
    if (!org) return setPrintErr($t('wd.pages.RouteDetail.betriebNichtGeladen'));
    if (!from || !to) return setPrintErr($t('wd.pages.RouteDetail.bitteVonUndBis'));
    setDruckt(true);
    const runs = [...(runsState.data ?? [])].reverse(); // chronologisch
    const period = imBericht(org.org, () => `${fmtDate(parseLocalDate(from).toISOString())} – ${fmtDate(parseLocalDate(to).toISOString())}`);
    const lader: FahrtenLader = { spuren: (ids) => fetchRunTracks(client, ids), strassen: (ids) => fetchStrassenViele(client, ids) };
    openReportWindowAfter(async () => {
      // Wetterverlauf je Fahrt (Kurzsatz, nur Pro — der Server entscheidet); höchstens 15 s, das PDF entsteht immer
      const wetter = wetterFuerBericht(await ladeWetterMitFrist(client, 'run', runs.map((r) => r.id), org.org.id));
      // Pro noch nicht geladen → jetzt klären (Fenster ist schon offen; 5-Min.-Zwischenspeicher) statt pauschal „Pro“
      // (sonst bekam ein Gratis-Betrieb beim schnellen Klick das Fahrtenbuch ohne Wasserzeichen)
      const pro = proState.data ?? (await fetchOrgPro(client).catch(() => true));
      // Tour: Straßenliste je Fahrt erst jetzt laden (nicht in der Liste, die alle 30 s neu lädt)
      const listen = (route.abschnitte?.length ?? 0) > 0 ? await fetchRunAbschnitte(client, runs.map((r) => r.id)).catch(() => null) : new Map();
      const mitStrassen = listen ? mitStrassenliste(runs, listen) : runs;
      return withWatermark(await buildRouteLogHtmlMitDetails(org.org, route, mitStrassen, period, lader, { wetter, strassenFehlen: !listen }), pro, org.org);
    })
      .then((ok) => {
        if (!ok) setPrintErr($t('wd.pages.RouteDetail.dasDruckfensterWurdeBlockiert'));
      })
      .catch((e) => setPrintErr($t('wd.pages.RouteDetail.fahrtenbuchKonnteNichtErstellt', { String: String((e as Error)?.message ?? e) })))
      .finally(() => setDruckt(false));
  }

  /** Fahrten dieser Strecke im Zeitraum als Excel (frisch geladen, vollständig). */
  async function exportExcel(route: Route) {
    if (!org) throw new Error($t('wd.pages.RouteDetail.betriebNichtGeladen'));
    const period = checkPeriod(from, to);
    await requirePro(client);
    const runs = await fetchRuns(client, { all: true, routeId: route.id, from: parseLocalDate(from), to: parseLocalDate(to) });
    if (runs.length === 0) throw new ExportNotice($t('wd.pages.RouteDetail.imGewaehltenZeitraumGibt'));
    const wetter = wetterFuerBericht(await ladeWetterMitFrist(client, 'run', runs.map((r) => r.id), org.org.id, 20000));
    await saveSheets(
      $t('wd.pages.RouteDetail.winterdexFahrtenBis', { name: route.name, from: period.from, to: period.to }),
      $t('wd.pages.RouteDetail.winterdexFahrtenliste', { name: route.name, periodLabel: periodLabel(period) }),
      runSheets({ org: org.org, runs, period, filterLabel: route.name, wetter }),
      exportZone(org.org),
    );
  }

  return (
    <LoadGuard state={state}>
      {({ route, last }) => (
        <>
          <p className="small" style={{ marginBottom: 4 }}>
            <Link to="../strecken">{$t('wd.pages.RouteDetail.alleFahrten')}</Link>
          </p>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h1 style={{ marginBottom: 0 }}>{route.name}</h1>
            <div className="row" style={{ gap: 8, alignItems: 'center' }}>
              {route.active ? <span className="badge green">{$t('wd.pages.RouteDetail.aktiv')}</span> : <span className="badge">{$t('wd.pages.RouteDetail.pausiert')}</span>}
              {/* im Büro auf der Karte ändern (14.12.2026): Straßen, Namen, Reihenfolge — nur Inhaber/Verwalter */}
              {isOwnerOrAdmin(org?.role) && route.source !== 'objects' && (route.path?.length ?? 0) >= 2 && (
                <Link className="btn small ghost" to={`../strecken/${route.id}/bearbeiten`}>
                  <Pencil className="i" aria-hidden />{$t('wd.pages.RouteDetail.strassenTourBearbeiten')}
                </Link>
              )}
            </div>
          </div>
          <p className="muted">
            {route.abschnitte?.length ? $t('wd.pages.RouteDetail.strassenTour', { strassenWort: strassenWort(route.abschnitte.length) }) : ''}
            {fmtDistance(route.length_m)}
            {route.source === 'objects' ? $t('wd.pages.RouteDetail.ausObjektenVerbunden') : route.abschnitte?.length ? '' : $t('wd.pages.RouteDetail.eigeneStreckeAbgefahren')}
            {route.notes ? ` · ${route.notes}` : ''}
          </p>

          {/* echte Karte: Vorlage + letzte Fahrt (Uhrzeiten je Stelle zeigt die Fahrt selbst); Skizze als Rückfall */}
          <FahrtAnsicht
            plan={route.path}
            track={last?.track}
            missed={last?.missed}
            gaps={last?.gaps}
            startedAt={last?.started_at}
            endedAt={last?.ended_at}
            zeit={!!last}
            strassen={lastStr}
            canceled={last?.canceled}
            timeZone={tz}
            gefahrenM={last?.track_length_m}
            label={$t('wd.pages.RouteDetail.karteDerStrecke', { name: route.name, w: last ? $t('wd.pages.RouteDetail.mitDerLetztenFahrt', { fmtDateTime: fmtDateTime(last.started_at, tz) }) : '' })}
          />
          <p className="small muted" style={{ marginTop: -8 }}>
            {last ? (
              <>
                {$t('wd.pages.RouteDetail.gruenLetzteFahrt')}<Link to={`../strecken/fahrten/${last.id}`}>{fmtDateTime(last.started_at, tz)}</Link>{$t('wd.pages.RouteDetail.rotDabeiNichtBefahren')}
              </>
            ) : (
              $t('wd.pages.RouteDetail.nochKeineFahrtDieser')
            )}
          </p>

          {/* Straßen der Tour in Fahr-Reihenfolge; dazwischen = Anfahrt (zählt nicht). Namen ändern: in der App */}
          {route.abschnitte && route.abschnitte.length > 1 && route.path && (
            <div className="card" style={{ marginBottom: 16 }}>
              <h2 style={{ marginTop: 0 }}>{$t('wd.pages.RouteDetail.strassenDerTour')}</h2>
              <ol style={{ margin: 0, paddingLeft: 22 }}>
                {route.abschnitte.map((a, i) => (
                  <li key={i}>
                    <b>{a.name}</b> <span className="muted">· {fmtDistance(pathLengthM(abschnittPfad(route.path!, a)))}</span>
                  </li>
                ))}
              </ol>
              <div className="small muted" style={{ marginTop: 6 }}>
                {$t('wd.pages.RouteDetail.dieFahrtZwischenDen')}
              </div>
            </div>
          )}
          <div className="section-head">
            <h2>{$t('wd.pages.RouteDetail.fahrtenFahrtenbuch')}</h2>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                {$t('wd.pages.RouteDetail.von')}
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                {$t('wd.pages.RouteDetail.bis')}
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
              <button className="btn" onClick={() => printLog(route)} disabled={druckt || runsState.loading || !!runsState.error}>
                <FileDown className="i" aria-hidden /> {druckt ? $t('wd.pages.RouteDetail.fahrtenbuchWirdErstellt') : $t('wd.pages.RouteDetail.fahrtenbuchAlsPdf')}
              </button>
              {/* jüngste Fahrt noch ohne Straßenverlauf → kurzer Hinweis (das PDF entsteht trotzdem, mit Vermerk je Fahrt) */}
              {last && strassenOffen(lastStr, last) && (last.track?.length ?? 0) >= 2 && (
                <span className="small muted" role="status" style={{ alignSelf: 'center' }}>
                  {STRASSEN_PDF_HINWEIS}
                </span>
              )}
              <ExcelButton
                onExport={() => exportExcel(route)}
                title={$t('wd.pages.RouteDetail.fahrtenDieserStrassenTour')}
              />
            </div>
            {printErr && <div className="error-box" style={{ marginTop: 10 }}>{printErr}</div>}
          </div>
          <LoadGuard state={runsState}>{(runs) => <RunTable runs={runs} linkPrefix="../strecken/fahrten/" showRoute={false} />}</LoadGuard>

          {/* Strecke löschen (nur Inhaber): ohne Fahrten wirklich, mit Fahrten (auch stornierten) nur pausieren — der Server prüft */}
          {owner && (
            <p style={{ marginTop: 24 }}>
              <button
                type="button"
                className="btn ghost small"
                style={{ color: 'var(--red)' }}
                disabled={loescht}
                onClick={async () => {
                  setLoescht(true);
                  try {
                    await streckeEntfernenWeb(
                      { id: route.id, name: route.name, active: route.active },
                      {
                        pruefen: (rid) => streckeLoeschenRpc(client, rid, true),
                        loeschen: (rid) => streckeLoeschenRpc(client, rid, false),
                        pausieren: async (rid) => {
                          const { data, error } = await client.from('route').update({ active: false }).eq('id', rid).select('id');
                          if (error || !data?.length) {
                            window.alert($t('wd.pages.RouteDetail.nichtGespeichertBitteSpaeter'));
                            return false;
                          }
                          return true;
                        },
                        bestaetigen: (t) => window.confirm(t),
                        melden: (t) => window.alert(t),
                        fertig: (art) => (art === 'pausiert' ? state.reload() : navigate('../strecken')),
                      },
                    );
                  } finally {
                    setLoescht(false);
                  }
                }}
              >
                {loescht ? $t('wd.pages.RouteDetail.wirdGeprueft') : STRECKE_LOESCHEN_KNOPF}
              </button>
            </p>
          )}
        </>
      )}
    </LoadGuard>
  );
}
