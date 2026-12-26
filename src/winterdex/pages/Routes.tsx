// Strecken/Touren: „Läuft gerade“ (Touren 12.12.2026, tour_lauf_stand), Tagesstand je Tour (Straßen gefahren/gesamt) +
// alle Fahrten mit Abdeckung (Server-Werte).
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { Plus } from 'lucide-react';
import { ExcelButton } from '../../components/ExcelButton';
import { ExportNotice } from '../../lib/xlsx';
import { ActionBadge, LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { checkPeriod, requirePro, saveSheets } from '../exportActions';
import { periodLabel, runSheets, exportZone } from '../exportLists';
import { ladeWetterMitFrist, wetterFuerBericht } from '../wetterBeleg';
import { fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { CoverageBadge } from '../RouteSketch';
import { fetchRecentRuns, fetchRoutes, fetchRuns, fetchTourLaeufe, fmtDistance, mitHeutigenStrassen, RUNS_LIST_LIMIT, fmtPct, localDay, ROUTES_MISSING, type Route, type RunMeta } from '../routes';
import { laufText, strassenWort, tourenFehlenText, tourenHeute, tourHeuteGefahrenText } from '../strassenTour';
import { StrassenHinweis, useHeute } from '../StrassenHinweis';
import { betriebsZone } from '../nachweisZeit';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

const FREE = '__free';

export function Routes() {
  const { client } = useAppAuth();
  const [routeId, setRouteId] = useState('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));

  // Strecken + jüngste Fahrten (für „heute gefahren" / „letzte Fahrt") einmal laden.
  const base = useAsync<{ routes: Route[]; recent: RunMeta[] }>(async () => {
    // Vollständig: Fahrten der letzten 7 Tage + letzte Fahrt je Strecke (auch über 1.000 Fahrten).
    const routes = await fetchRoutes(client);
    const recent = await fetchRecentRuns(client, routes.map((r) => r.id));
    // Straßenliste nur der heutigen Tour-Fahrten (für „heute g/n“) — klein, auch beim 30-s-Nachladen
    const heute = localDay(new Date());
    return { routes, recent: await mitHeutigenStrassen(client, recent, (r) => localDay(r.started_at) === heute) };
  }, [client]);

  const runsState = useAsync<RunMeta[]>(
    () =>
      fetchRuns(client, {
        routeId: routeId && routeId !== FREE ? routeId : undefined,
        free: routeId === FREE,
        from: from ? parseLocalDate(from) : undefined,
        to: to ? parseLocalDate(to) : undefined,
      }),
    [client, routeId, from, to],
  );

  const { data: org } = useOrg();
  // „Läuft gerade“: winzige Antwort ohne Orte; leer ohne Nachtrag/Netz (nie ein Fehler)
  const laeufe = useAsync(() => fetchTourLaeufe(client, org?.org?.id), [client, org?.org?.id]);
  // Live: neue Fahrten erscheinen ohne Neuladen (alle 30 s + beim Zurückwechseln in den Tab).
  useLiveRefresh([base.refresh, runsState.refresh, laeufe.refresh]);
  useHeute();
  const tz = betriebsZone(org?.org);
  /** Excel-Liste der Fahrten im Filter — vollständig (auch über 500), Summen je Strecke, Stornos getrennt. */
  async function exportExcel(routes: Route[]) {
    if (!org) throw new Error($t('wd.pages.Routes.betriebNichtGeladen'));
    const period = checkPeriod(from, to);
    await requirePro(client);
    const runs = await fetchRuns(client, {
      all: true,
      routeId: routeId && routeId !== FREE ? routeId : undefined,
      free: routeId === FREE,
      from: parseLocalDate(from),
      to: parseLocalDate(to),
    });
    if (runs.length === 0) throw new ExportNotice($t('wd.pages.Routes.imGewaehltenZeitraumGibt'));
    const one = routeId && routeId !== FREE ? routes.find((r) => r.id === routeId)?.name : undefined;
    const filterLabel = routeId === FREE ? $t('wd.pages.Routes.nurFreieFahrten') : (one ?? $t('wd.pages.Routes.alleFahrten'));
    const wetter = wetterFuerBericht(await ladeWetterMitFrist(client, 'run', runs.map((r) => r.id), org.org.id, 20000));
    await saveSheets(
      $t('wd.pages.Routes.winterdexFahrtenBis', { w: one ? `${one}_` : routeId === FREE ? $t('wd.pages.Routes.frei') : '', from: period.from, to: period.to }),
      $t('wd.pages.Routes.winterdexFahrtenliste', { periodLabel: periodLabel(period) }),
      runSheets({ org: org.org, runs, period, filterLabel, wetter }),
      exportZone(org.org),
    );
  }

  if (base.error === ROUTES_MISSING || runsState.error === ROUTES_MISSING) {
    return (
      <>
        <h1>{$t('wd.pages.Routes.fahrten')}</h1>
        <div className="info-box">
          {$t('wd.pages.Routes.derFahrtenNachweisIst')}
        </div>
      </>
    );
  }

  return (
    <>
      <h1>{$t('wd.pages.Routes.fahrten')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.Routes.gehwegeStrassenUndRadwege')}
      </p>

      <LoadGuard state={base}>
        {({ routes, recent }) => {
          const today = localDay(new Date());
          const valid = recent.filter((r) => !r.canceled);
          const lastByRoute = new Map<string, RunMeta>();
          for (const r of valid) if (r.route_id && !lastByRoute.has(r.route_id)) lastByRoute.set(r.route_id, r);
          const active = routes.filter((r) => r.active);
          const heute = tourenHeute(routes, recent, (iso) => localDay(iso) === today);
          const doneToday = active.filter((r) => heute.has(r.id));
          const teilHeute = active.filter((r) => heute.get(r.id)?.art === 'teil').length;
          const week = valid.filter((r) => Date.now() - Date.parse(r.started_at) <= 7 * 864e5);
          const withCov = week.filter((r) => r.coverage_pct != null);
          const avgCov = withCov.length ? withCov.reduce((a, r) => a + (r.coverage_pct ?? 0), 0) / withCov.length : null;
          const incomplete = withCov.filter((r) => (r.coverage_pct ?? 0) < 95).length;
          // Läuft gerade / unterbrochen / automatisch beendet, aber noch nicht gespeichert (Touren und freie Fahrten) —
          // fertige stehen in der Tabelle unter „Heute“
          const laufend = (laeufe.data ?? []).filter((l) => l.status === 'laeuft' || l.status === 'unterbrochen' || l.status === 'beendet_offen');
          const tourName = (id: string | null) => (id ? routes.find((r) => r.id === id)?.name : null);

          return (
            <>
              {laufend.length > 0 && (
                <div className="card" style={{ marginBottom: 16 }} aria-live="polite">
                  <h2 style={{ marginTop: 0 }}>{$t('wd.pages.Routes.laeuftGerade')}</h2>
                  {laufend.map((l) => (
                    <div key={l.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <span>
                        <b>{l.art === 'frei' ? $t('wd.pages.Routes.freieFahrt') : (tourName(l.routeId) ?? $t('wd.pages.Routes.strassenTour'))}</b> · {laufText(l, tz)}
                      </span>
                      {l.status === 'unterbrochen' ? (
                        <span className="badge amber">{$t('wd.pages.Routes.unterbrochen')}</span>
                      ) : l.status === 'beendet_offen' ? (
                        <span className="badge amber">{$t('wd.pages.Routes.nichtGespeichert')}</span>
                      ) : (
                        <span className="badge green">{$t('wd.pages.Routes.laeuft')}</span>
                      )}
                    </div>
                  ))}
                  <div className="small muted">{$t('wd.pages.Routes.unterbrochenSeit45Min')}</div>
                </div>
              )}
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.Routes.heuteGefahren')}</div>
                  <div className="kpi-value">
                    {doneToday.length} / {active.length}
                  </div>
                  <div className="kpi-sub">{teilHeute ? tourenFehlenText(teilHeute) : $t('wd.pages.Routes.aktiveStrassenTouren')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.Routes.fahrten7Tage')}</div>
                  <div className="kpi-value">{week.length}</div>
                  <div className="kpi-sub">{$t('wd.pages.Routes.ohneStornosInklFreier')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.Routes.abdeckung7Tage')}</div>
                  <div className="kpi-value">{fmtPct(avgCov)}</div>
                  <div className="kpi-sub">{withCov.length}{$t('wd.pages.Routes.fahrtenAufStrassenTouren')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('wd.pages.Routes.unvollstaendig7Tage')}</div>
                  <div className="kpi-value">{incomplete}</div>
                  <div className="kpi-sub">{$t('wd.pages.Routes.unter95Abgedeckt')}</div>
                </div>
              </div>

              <div className="section-head">
                <h2>{$tj('wd.pages.Routes.strassenTouren', { length: routes.length })}</h2>
                {/* im Büro auf der Karte anlegen (14.12.2026) — nur Inhaber/Verwalter (Server-Regel route_insert) */}
                {isOwnerOrAdmin(org?.role) && (
                  <Link className="btn small" to="neu">
                    <Plus className="i" aria-hidden />{$t('wd.pages.Routes.neueStrassenTour')}
                  </Link>
                )}
              </div>
              {active.some((r) => heute.get(r.id)?.art === 'unbekannt') && <StrassenHinweis onNeu={base.refresh} />}
              {routes.length === 0 ? (
                <div className="card empty">
                  {$tj('wd.pages.Routes.nochKeineStrassenTouren', { w: ' ' })}
                  {isOwnerOrAdmin(org?.role) ? (
                    <>
                      {$t('wd.pages.Routes.hierImBueroAuf')}<Link to="neu">{$t('wd.pages.Routes.neueStrassenTour2')}</Link>{$t('wd.pages.Routes.jeStrasseAnfangUnd')}
                    </>
                  ) : (
                    $t('wd.pages.Routes.inhaberUndVerwalterLegen')
                  )}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('wd.pages.Routes.strassenTour')}</th>
                        <th>{$t('wd.pages.Routes.laenge')}</th>
                        <th>{$t('wd.pages.Routes.heute')}</th>
                        <th>{$t('wd.pages.Routes.letzteFahrt')}</th>
                        <th>{$t('wd.pages.Routes.abdeckung')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routes.map((r) => {
                        const last = lastByRoute.get(r.id);
                        // Tour: Straßen der heutigen Fahrt (g/n) — nicht alle gefahren → gelb, Liste nicht geladen → grau, nur sonst grün
                        const stand = heute.get(r.id);
                        const strassen = r.abschnitte?.length ?? 0;
                        return (
                          <tr key={r.id}>
                            <td className="wrap">
                              <Link to={r.id}>{r.name}</Link>
                              <div className="small muted">
                                {strassen > 1 ? $t('wd.pages.Routes.strassenTour2', { strassenWort: strassenWort(strassen), '#': strassen }) : r.source === 'objects' ? $t('wd.pages.Routes.ausObjektenVerbunden') : $t('wd.pages.Routes.t1Strasse')}
                              </div>
                            </td>
                            <td>{fmtDistance(r.length_m)}</td>
                            <td>
                              {!r.active ? (
                                <span className="badge">{$t('wd.pages.Routes.pausiert')}</span>
                              ) : stand?.art === 'teil' ? (
                                <span className="badge amber">
                                  {$tj('wd.pages.Routes.von', { gefahren: stand.g, strassenWort: strassenWort(stand.n) })}
                                </span>
                              ) : stand?.art === 'unbekannt' ? (
                                <span className="badge">{tourHeuteGefahrenText()}</span>
                              ) : stand ? (
                                <span className="badge green">{$t('wd.pages.Routes.gefahren')}</span>
                              ) : (
                                <span className="badge amber">{$t('wd.pages.Routes.offen')}</span>
                              )}
                            </td>
                            <td className="muted">{last ? fmtDateTime(last.started_at) : $t('wd.pages.Routes.nochNie')}</td>
                            <td>{last ? <CoverageBadge pct={last.coverage_pct} /> : <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="section-head">
                <h2>{$t('wd.pages.Routes.fahrten')}</h2>
              </div>
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="row" style={{ alignItems: 'flex-end' }}>
                  <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
                    {$t('wd.pages.Routes.strassenTour')}
                    <select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                      <option value="">{$t('wd.pages.Routes.alleFahrten')}</option>
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                      <option value={FREE}>{$t('wd.pages.Routes.nurFreieFahrten')}</option>
                    </select>
                  </label>
                  <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                    {$t('wd.pages.Routes.von2')}
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                    {$t('wd.pages.Routes.bis')}
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                  <ExcelButton
                    onExport={() => exportExcel(routes)}
                    title={$t('wd.pages.Routes.alleFahrtenDerAuswahl')}
                  />
                </div>
              </div>
              <LoadGuard state={runsState}>{(runs) => <RunTable runs={runs} linkPrefix="fahrten/" limit={RUNS_LIST_LIMIT} />}</LoadGuard>
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}

/** Fahrten-Tabelle (auch auf der Strecken-Detailseite). */
/** `limit`: Liste ist auf so viele (neueste) Fahrten begrenzt — dann ein Hinweis statt still gekürzt. */
export function RunTable({ runs, linkPrefix, showRoute = true, limit }: { runs: RunMeta[]; linkPrefix: string; showRoute?: boolean; limit?: number }) {
  if (runs.length === 0) return <div className="card empty">{$t('wd.pages.Routes.keineFahrtenImGewaehlten')}</div>;
  return (
    <>
      <p className="muted small">
        {$tj('wd.pages.Routes.fahrten2', { length: runs.length })}
        {limit && runs.length >= limit ? $t('wd.pages.Routes.nurDieNeuestenAngezeigt', { limit }) : ''}
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{$t('wd.pages.Routes.zeitpunkt')}</th>
              {showRoute && <th>{$t('wd.pages.Routes.strassenTour')}</th>}
              <th>{$t('wd.pages.Routes.gefahren2')}</th>
              <th>{$t('wd.pages.Routes.abdeckung')}</th>
              <th>{$t('wd.pages.Routes.massnahme')}</th>
              <th>{$t('wd.pages.Routes.dokumentiertVon')}</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link to={`${linkPrefix}${r.id}`}>{fmtDateTime(r.started_at)}</Link>
                  {(r.gaps?.length > 0 || r.gps_mocked) && (
                    <div className="small gps-warn" style={{ color: '#B91C1C', fontWeight: 700 }}>
                      {r.gps_mocked ? $t('wd.pages.Routes.fakeGpsGemeldet') : $t('wd.pages.Routes.unterbrechung', { length: r.gaps.length })}
                    </div>
                  )}
                </td>
                {showRoute && <td className="wrap">{r.route_name ?? <span className="muted">{$t('wd.pages.Routes.freieFahrt')}</span>}</td>}
                <td>{fmtDistance(r.track_length_m)}</td>
                <td>
                  <CoverageBadge pct={r.coverage_pct} canceled={r.canceled} />
                  {!r.canceled && r.missed_m ? <div className="small muted">{fmtDistance(r.missed_m)}{$t('wd.pages.Routes.nichtBefahren')}</div> : null}
                </td>
                <td>
                  <ActionBadge action={r.action} />
                </td>
                <td className="muted">{r.performer_name ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
