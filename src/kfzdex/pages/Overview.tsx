import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { ErsteSchritte } from '../../components/ErsteSchritte';
import type { ErsteSchritteAdapter } from '../../lib/ersteSchritte';
import { VOR_ORT_PATH } from '../../pruefen/Scope';
import { fmtDate, ganzeProzent } from '../../lib/format';
import {
  fetchDrivers,
  fetchLicenseChecks,
  fetchOrgMembers,
  fetchUvvInspections,
  fetchVehicles,
} from '../api';
import { DueBadge, dueLabel, ResultBadge } from '../badges';
import { CheckCircle2 } from 'lucide-react';
import { fleetHealth, licenseDue, offeneTeile, SOON_DAYS, uvvDue } from '../due';
import type { Driver, LicenseCheck, UvvInspection, Vehicle } from '../types';
import { VEHICLE_TYPE_LABEL } from '../types';

interface OverviewData {
  vehicles: Vehicle[];
  drivers: Driver[];
  inspections: UvvInspection[];
  checks: LicenseCheck[];
}

/** „Erste Schritte“ für neue Betriebe: Fuhrpark einlesen, App, Team, erste Prüfung */
const START: ErsteSchritteAdapter = {
  stock: { what: 'Fahrzeuge und Fahrer', importTo: 'fahrzeuge/import', listTo: 'fahrzeuge', hint: 'die Fahrer haben unter „Fahrer“ eine eigene Liste' },
  first: {
    title: 'Erste Prüfung',
    text: 'UVV-Prüfung oder Führerscheinkontrolle in der App oder unter „Vor Ort“ im Browser.',
    fieldTo: VOR_ORT_PATH,
    fieldLabel: 'Vor Ort',
  },
  teamTo: 'team',
  countMembers: async (sb) => (await fetchOrgMembers(sb)).length,
};

export function Overview() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();

  const state = useAsync<OverviewData>(async () => {
    const [vehicles, drivers, inspections, checks] = await Promise.all([
      fetchVehicles(client),
      fetchDrivers(client),
      fetchUvvInspections(client, { limit: 10 }),
      fetchLicenseChecks(client, { limit: 10 }),
    ]);
    return { vehicles, drivers, inspections, checks };
  }, [client]);

  return (
    <>
      <h1>Übersicht</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {orgCtx.org.name} · UVV- und Kontroll-Fristen — live aus der KfzDex-App.
        </p>
      )}

      <LoadGuard state={state}>
        {({ vehicles, drivers, inspections, checks }) => {
          const activeDrivers = drivers.filter((d) => d.active);
          const health = fleetHealth(vehicles, activeDrivers);
          const offen = offeneTeile(health);

          const dueVehicles = vehicles
            .map((v) => ({ v, due: uvvDue(v) }))
            .filter(({ due }) => due.status !== 'ok')
            .sort(
              (a, b) =>
                // Durchgefallene ganz oben: Die Liste zeigt nur die ersten zehn
                Number(b.due.status === 'befund') - Number(a.due.status === 'befund') ||
                (a.due.dueDate?.getTime() ?? 0) - (b.due.dueDate?.getTime() ?? 0),
            );
          const dueDrivers = activeDrivers
            .map((d) => ({ d, due: licenseDue(d) }))
            .filter(({ due }) => due.status !== 'ok')
            .sort(
              (a, b) =>
                (a.due.dueDate?.getTime() ?? 0) - (b.due.dueDate?.getTime() ?? 0),
            );

          const vehicleName = (id: string) => {
            const v = vehicles.find((x) => x.id === id);
            return v ? v.plate : '—';
          };
          const driverName = (id: string) =>
            drivers.find((x) => x.id === id)?.name ?? '—';
          // Abendrunde 22.12.2026: Leerer Fuhrpark → keine Kacheln 0 / 0 / 0 / — (sagen nichts, „Erste Schritte“ führt);
          // alles erledigt → ausdrücklich sagen statt nur nichts zu zeigen
          const leer = vehicles.length === 0 && drivers.length === 0;
          const allesGut = !leer && dueVehicles.length === 0 && dueDrivers.length === 0;

          return (
            <>
              <ErsteSchritte adapter={START} stock={vehicles.length + drivers.length} first={inspections.length + checks.length > 0} />
              {!leer && (
                <div className="kpi-grid">
                  <div className="kpi">
                    <div className="kpi-label">Fahrzeuge</div>
                    <div className="kpi-value">{vehicles.length}</div>
                    <div className="kpi-sub">im Fuhrpark</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Aktive Fahrer</div>
                    <div className="kpi-value">{activeDrivers.length}</div>
                    <div className="kpi-sub">
                      {drivers.length - activeDrivers.length > 0
                        ? `+ ${drivers.length - activeDrivers.length} inaktiv`
                        : 'alle aktiv'}
                    </div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Überfällig</div>
                    <div className="kpi-value" style={health.overdue > 0 ? { color: 'var(--red)' } : undefined}>
                      {health.overdue}
                    </div>
                    <div className="kpi-sub">
                      {offen.length > 0 && <div style={{ color: 'var(--red)' }}>{offen.join(' · ')}</div>}
                      {health.soon > 0 ? (
                        <span style={{ color: 'var(--amber)' }}>+ {health.soon} bald fällig</span>
                      ) : (
                        offen.length === 0 && 'UVV + Kontrollen'
                      )}
                    </div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">Fuhrpark-Gesundheit</div>
                    <div className="kpi-value">
                      {health.score == null ? '—' : `${ganzeProzent(health.score)} %`}
                    </div>
                    <div className="kpi-sub">
                      {health.total} Pflichten (UVV + Kontrollen)
                    </div>
                  </div>
                </div>
              )}

              {allesGut && (
                <div className="card" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '14px 18px' }}>
                  <CheckCircle2 className="i" aria-hidden style={{ color: 'var(--green)', flex: 'none' }} />
                  <span>
                    Alles im grünen Bereich: keine UVV-Prüfung und keine Führerscheinkontrolle überfällig oder in den nächsten {SOON_DAYS} Tagen fällig.
                  </span>
                </div>
              )}

              {dueVehicles.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Fällige UVV-Prüfungen</h2>
                    <Link to="fahrzeuge" className="small">
                      Alle Fahrzeuge →
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Kennzeichen</th>
                          <th>Fahrzeug</th>
                          <th>Letzte UVV</th>
                          <th>Fällig</th>
                          <th className="st">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dueVehicles.slice(0, 10).map(({ v, due }) => (
                          <tr key={v.id}>
                            <td>
                              <Link to={`fahrzeuge/${v.id}`}>{v.plate}</Link>
                            </td>
                            <td className="wrap muted">
                              {v.name ?? VEHICLE_TYPE_LABEL[v.type]}
                            </td>
                            <td className="muted">{fmtDate(v.last_uvv)}</td>
                            <td className="muted">{dueLabel(due)}</td>
                            <td>
                              <DueBadge due={due} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {dueDrivers.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Fällige Führerscheinkontrollen</h2>
                    <Link to="fahrer" className="small">
                      Alle Fahrer →
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Fahrer</th>
                          <th>Intervall</th>
                          <th>Letzte Kontrolle</th>
                          <th>Fällig</th>
                          <th className="st">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dueDrivers.slice(0, 10).map(({ d, due }) => (
                          <tr key={d.id}>
                            <td>
                              <Link to={`fahrer/${d.id}`}>{d.name}</Link>
                            </td>
                            <td className="muted">alle {d.check_interval_months} Monate</td>
                            <td className="muted">{fmtDate(d.last_check)}</td>
                            <td className="muted">{dueLabel(due)}</td>
                            <td>
                              <DueBadge due={due} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>Letzte UVV-Prüfungen</h2>
              </div>
              {inspections.length === 0 ? (
                <div className="card empty">
                  Noch keine UVV-Prüfungen erfasst. Prüfungen aus der KfzDex-App und von „Vor Ort“
                  erscheinen hier live — nachtragen geht unter „Fahrzeuge“ (UVV erfassen).
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Datum</th>
                        <th>Fahrzeug</th>
                        <th>Prüfer</th>
                        <th className="st">Ergebnis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inspections.map((i) => (
                        <tr key={i.id}>
                          <td className="muted">{fmtDate(i.date)}</td>
                          <td>
                            <Link to={`fahrzeuge/${i.vehicle_id}`}>
                              {vehicleName(i.vehicle_id)}
                            </Link>
                          </td>
                          <td className="wrap">{i.inspector}</td>
                          <td>
                            <ResultBadge result={i.result} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {checks.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Letzte Führerscheinkontrollen</h2>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Datum</th>
                          <th>Fahrer</th>
                          <th>Kontrolliert von</th>
                        </tr>
                      </thead>
                      <tbody>
                        {checks.map((c) => (
                          <tr key={c.id}>
                            <td className="muted">{fmtDate(c.date)}</td>
                            <td>
                              <Link to={`fahrer/${c.driver_id}`}>
                                {driverName(c.driver_id)}
                              </Link>
                            </td>
                            <td className="wrap">{c.checked_by}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
