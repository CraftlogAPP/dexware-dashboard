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
import { periodLabel, runSheets } from '../exportLists';
import { ladeWetterMitFrist, wetterMap } from '../wetterBeleg';
import { fmtDateTime, parseLocalDate, toInputDate } from '../../lib/format';
import { CoverageBadge } from '../RouteSketch';
import { fetchRecentRuns, fetchRoutes, fetchRunAbschnitte, fetchRuns, fetchTourLaeufe, fmtDistance, mitStrassenliste, RUNS_LIST_LIMIT, fmtPct, localDay, ROUTES_MISSING, type Route, type RunMeta } from '../routes';
import { laufText, nachweisZahlen, strassenWort } from '../strassenTour';
import { nachweisZone } from '../nachweisZeit';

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
    const heuteIds = recent.filter((r) => !r.canceled && r.route_id && localDay(r.started_at) === heute).map((r) => r.id);
    return { routes, recent: mitStrassenliste(recent, await fetchRunAbschnitte(client, heuteIds)) };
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
  const tz = nachweisZone(org?.org?.land);
  /** Excel-Liste der Fahrten im Filter — vollständig (auch über 500), Summen je Strecke, Stornos getrennt. */
  async function exportExcel(routes: Route[]) {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const period = checkPeriod(from, to);
    await requirePro(client);
    const runs = await fetchRuns(client, {
      all: true,
      routeId: routeId && routeId !== FREE ? routeId : undefined,
      free: routeId === FREE,
      from: parseLocalDate(from),
      to: parseLocalDate(to),
    });
    if (runs.length === 0) throw new ExportNotice('Im gewählten Zeitraum gibt es keine Fahrten.');
    const one = routeId && routeId !== FREE ? routes.find((r) => r.id === routeId)?.name : undefined;
    const filterLabel = routeId === FREE ? 'Nur freie Fahrten (ohne Vorlage)' : (one ?? 'Alle Fahrten');
    const wetter = wetterMap(await ladeWetterMitFrist(client, 'run', runs.map((r) => r.id), 20000));
    await saveSheets(
      `WinterDex_Fahrten_${one ? `${one}_` : routeId === FREE ? 'frei_' : ''}${period.from}_bis_${period.to}`,
      `WinterDex Fahrtenliste ${periodLabel(period)}`,
      runSheets({ org: org.org, runs, period, filterLabel, wetter }),
    );
  }

  if (base.error === ROUTES_MISSING || runsState.error === ROUTES_MISSING) {
    return (
      <>
        <h1>Fahrten</h1>
        <div className="info-box">
          Der Fahrten-Nachweis ist in deinem WinterDex noch nicht eingerichtet. Sobald die App aktualisiert ist und die erste
          Straßen-Tour angelegt wurde, erscheint hier alles live.
        </div>
      </>
    );
  }

  return (
    <>
      <h1>Fahrten</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Gehwege, Straßen und Radwege, die per GPS abgefahren werden. Länge und Abdeckung berechnet WinterDex selbst — unveränderlich
        mit Prüfcode, Stornos sind gekennzeichnet.
      </p>

      <LoadGuard state={base}>
        {({ routes, recent }) => {
          const today = localDay(new Date());
          const valid = recent.filter((r) => !r.canceled);
          const lastByRoute = new Map<string, RunMeta>();
          for (const r of valid) if (r.route_id && !lastByRoute.has(r.route_id)) lastByRoute.set(r.route_id, r);
          const active = routes.filter((r) => r.active);
          const doneToday = active.filter((r) => {
            const last = lastByRoute.get(r.id);
            return last && localDay(last.started_at) === today;
          });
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
                  <h2 style={{ marginTop: 0 }}>Läuft gerade</h2>
                  {laufend.map((l) => (
                    <div key={l.id} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                      <span>
                        <b>{l.art === 'frei' ? 'Freie Fahrt' : (tourName(l.routeId) ?? 'Straßen-Tour')}</b> · {laufText(l, tz)}
                      </span>
                      {l.status === 'unterbrochen' ? (
                        <span className="badge amber">unterbrochen</span>
                      ) : l.status === 'beendet_offen' ? (
                        <span className="badge amber">nicht gespeichert</span>
                      ) : (
                        <span className="badge green">läuft</span>
                      )}
                    </div>
                  ))}
                  <div className="small muted">„Unterbrochen“ = seit 45 Min. keine Meldung (Funkloch, Handy aus oder Fahrt ohne Netz beendet).</div>
                </div>
              )}
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">Heute gefahren</div>
                  <div className="kpi-value">
                    {doneToday.length} / {active.length}
                  </div>
                  <div className="kpi-sub">aktive Straßen-Touren</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Fahrten 7 Tage</div>
                  <div className="kpi-value">{week.length}</div>
                  <div className="kpi-sub">ohne Stornos, inkl. freier Fahrten</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Ø Abdeckung 7 Tage</div>
                  <div className="kpi-value">{fmtPct(avgCov == null ? null : Math.round(avgCov * 10) / 10)}</div>
                  <div className="kpi-sub">{withCov.length} Fahrten mit Vorlage</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Unvollständig 7 Tage</div>
                  <div className="kpi-value">{incomplete}</div>
                  <div className="kpi-sub">unter 95 % abgedeckt</div>
                </div>
              </div>

              <div className="section-head">
                <h2>Straßen-Touren ({routes.length})</h2>
                {/* im Büro auf der Karte anlegen (14.12.2026) — nur Inhaber/Verwalter (Server-Regel route_insert) */}
                {isOwnerOrAdmin(org?.role) && (
                  <Link className="btn small" to="neu">
                    <Plus className="i" aria-hidden /> Neue Straßen-Tour
                  </Link>
                )}
              </div>
              {routes.length === 0 ? (
                <div className="card empty">
                  Noch keine Straßen-Touren.{' '}
                  {isOwnerOrAdmin(org?.role) ? (
                    <>
                      Hier im Büro auf der Karte anlegen: <Link to="neu">Neue Straßen-Tour</Link> — je Straße Anfang und Ende anklicken. Oder in
                      der App unter „Fahrten“ → „Neue Straßen-Tour anlegen“ einmal abfahren.
                    </>
                  ) : (
                    'Inhaber und Verwalter legen sie hier im Büro auf der Karte oder in der App unter „Fahrten“ an.'
                  )}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Straßen-Tour</th>
                        <th>Länge</th>
                        <th>Heute</th>
                        <th>Letzte Fahrt</th>
                        <th>Abdeckung</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routes.map((r) => {
                        const last = lastByRoute.get(r.id);
                        const done = last && localDay(last.started_at) === today;
                        // Tour: Straßen der heutigen Fahrt (g/n) — nicht alle gefahren → gelb statt grün
                        const zahl = done ? nachweisZahlen(last.abschnitte) : null;
                        const teil = !!zahl && zahl.gefahren < zahl.gesamt;
                        const strassen = r.abschnitte?.length ?? 0;
                        return (
                          <tr key={r.id}>
                            <td className="wrap">
                              <Link to={r.id}>{r.name}</Link>
                              <div className="small muted">
                                {strassen > 1 ? `Straßen-Tour · ${strassenWort(strassen)}` : r.source === 'objects' ? 'aus Objekten verbunden' : '1 Straße'}
                              </div>
                            </td>
                            <td>{fmtDistance(r.length_m)}</td>
                            <td>
                              {!r.active ? (
                                <span className="badge">pausiert</span>
                              ) : done && teil ? (
                                <span className="badge amber">
                                  {zahl!.gefahren} von {strassenWort(zahl!.gesamt)}
                                </span>
                              ) : done ? (
                                <span className="badge green">gefahren ✓</span>
                              ) : (
                                <span className="badge amber">offen</span>
                              )}
                            </td>
                            <td className="muted">{last ? fmtDateTime(last.started_at) : 'noch nie'}</td>
                            <td>{last ? <CoverageBadge pct={last.coverage_pct} /> : <span className="muted">—</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="section-head">
                <h2>Fahrten</h2>
              </div>
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="row" style={{ alignItems: 'flex-end' }}>
                  <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
                    Straßen-Tour
                    <select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                      <option value="">Alle Fahrten</option>
                      {routes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                      <option value={FREE}>Nur freie Fahrten (ohne Vorlage)</option>
                    </select>
                  </label>
                  <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                    Von
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  </label>
                  <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
                    Bis
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
                  </label>
                  <ExcelButton
                    onExport={() => exportExcel(routes)}
                    title="Alle Fahrten der Auswahl als Excel-Datei: Kilometer, Stunden und Abdeckung, mit Summen je Straßen-Tour (Pro)"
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
  if (runs.length === 0) return <div className="card empty">Keine Fahrten im gewählten Zeitraum.</div>;
  return (
    <>
      <p className="muted small">
        {runs.length} Fahrten
        {limit && runs.length >= limit ? ` — nur die neuesten ${limit} angezeigt, bitte den Zeitraum eingrenzen` : ''}
      </p>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Zeitpunkt</th>
              {showRoute && <th>Straßen-Tour</th>}
              <th>Gefahren</th>
              <th>Abdeckung</th>
              <th>Maßnahme</th>
              <th>Dokumentiert von</th>
            </tr>
          </thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link to={`${linkPrefix}${r.id}`}>{fmtDateTime(r.started_at)}</Link>
                  {(r.gaps?.length > 0 || r.gps_mocked) && (
                    <div className="small gps-warn" style={{ color: '#B91C1C', fontWeight: 700 }}>
                      {r.gps_mocked ? 'Fake-GPS gemeldet' : `${r.gaps.length}× Unterbrechung`}
                    </div>
                  )}
                </td>
                {showRoute && <td className="wrap">{r.route_name ?? <span className="muted">Freie Fahrt</span>}</td>}
                <td>{fmtDistance(r.track_length_m)}</td>
                <td>
                  <CoverageBadge pct={r.coverage_pct} canceled={r.canceled} />
                  {!r.canceled && r.missed_m ? <div className="small muted">{fmtDistance(r.missed_m)} nicht befahren</div> : null}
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
