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
import { fleetHealth, licenseDue, offeneTeile, SOON_DAYS, uvvDue, alleMonate } from '../due';
import type { Driver, LicenseCheck, UvvInspection, Vehicle } from '../types';
import { VEHICLE_TYPE_LABEL } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

interface OverviewData {
  vehicles: Vehicle[];
  drivers: Driver[];
  inspections: UvvInspection[];
  checks: LicenseCheck[];
}

/** „Erste Schritte“ für neue Betriebe: Fuhrpark einlesen, App, Team, erste Prüfung */
const START: ErsteSchritteAdapter = {
  stock: { get what() { return $t('kd.pages.Overview.fahrzeugeUndFahrer'); }, importTo: 'fahrzeuge/import', listTo: 'fahrzeuge', get hint() { return $t('kd.pages.Overview.dieFahrerHabenUnter'); } },
  first: {
    get title() { return $t('kd.pages.Overview.erstePruefung'); },
    get text() { return $t('kd.pages.Overview.uvvPruefungOderFuehrerscheinkont'); },
    fieldTo: VOR_ORT_PATH,
    get fieldLabel() { return $t('kd.pages.Overview.vorOrt'); },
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
      <h1>{$t('kd.pages.Overview.uebersicht')}</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {$tj('kd.pages.Overview.uvvUndKontrollFristen', { name: orgCtx.org.name })}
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
                    <div className="kpi-label">{$t('kd.pages.Overview.fahrzeuge')}</div>
                    <div className="kpi-value">{vehicles.length}</div>
                    <div className="kpi-sub">{$t('kd.pages.Overview.imFuhrpark')}</div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">{$t('kd.pages.Overview.aktiveFahrer')}</div>
                    <div className="kpi-value">{activeDrivers.length}</div>
                    <div className="kpi-sub">
                      {drivers.length - activeDrivers.length > 0
                        ? $t('kd.pages.Overview.inaktiv', { n: drivers.length - activeDrivers.length })
                        : $t('kd.pages.Overview.alleAktiv')}
                    </div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">{$t('kd.pages.Overview.ueberfaellig')}</div>
                    <div className="kpi-value" style={health.overdue > 0 ? { color: 'var(--red)' } : undefined}>
                      {health.overdue}
                    </div>
                    <div className="kpi-sub">
                      {offen.length > 0 && <div style={{ color: 'var(--red)' }}>{offen.join(' · ')}</div>}
                      {health.soon > 0 ? (
                        <span style={{ color: 'var(--amber)' }}>{$tj('kd.pages.Overview.baldFaellig', { soon: health.soon })}</span>
                      ) : (
                        offen.length === 0 && $t('kd.pages.Overview.uvvKontrollen')
                      )}
                    </div>
                  </div>
                  <div className="kpi">
                    <div className="kpi-label">{$t('kd.pages.Overview.fuhrparkGesundheit')}</div>
                    <div className="kpi-value">
                      {health.score == null ? '—' : `${ganzeProzent(health.score)} %`}
                    </div>
                    <div className="kpi-sub">
                      {$tj('kd.pages.Overview.pflichtenUvvKontrollen', { total: health.total })}
                    </div>
                  </div>
                </div>
              )}

              {allesGut && (
                <div className="card" role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '14px 18px' }}>
                  <CheckCircle2 className="i" aria-hidden style={{ color: 'var(--green)', flex: 'none' }} />
                  <span>
                    {$tj('kd.pages.Overview.allesImGruenenBereich', { SOON_DAYS })}
                  </span>
                </div>
              )}

              {dueVehicles.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>{$t('kd.pages.Overview.faelligeUvvPruefungen')}</h2>
                    <Link to="fahrzeuge" className="small">
                      {$t('kd.pages.Overview.alleFahrzeuge')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('kd.pages.Overview.kennzeichen')}</th>
                          <th>{$t('kd.pages.Overview.fahrzeug')}</th>
                          <th>{$t('kd.pages.Overview.letzteUvv')}</th>
                          <th>{$t('kd.pages.Overview.faellig')}</th>
                          <th className="st">{$t('kd.pages.Overview.status')}</th>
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
                    <h2>{$t('kd.pages.Overview.faelligeFuehrerscheinkontrollen')}</h2>
                    <Link to="fahrer" className="small">
                      {$t('kd.pages.Overview.alleFahrer')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('kd.pages.Overview.fahrer')}</th>
                          <th>{$t('kd.pages.Overview.intervall')}</th>
                          <th>{$t('kd.pages.Overview.letzteKontrolle')}</th>
                          <th>{$t('kd.pages.Overview.faellig')}</th>
                          <th className="st">{$t('kd.pages.Overview.status')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dueDrivers.slice(0, 10).map(({ d, due }) => (
                          <tr key={d.id}>
                            <td>
                              <Link to={`fahrer/${d.id}`}>{d.name}</Link>
                            </td>
                            <td className="muted">{alleMonate(d.check_interval_months)}</td>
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
                <h2>{$t('kd.pages.Overview.letzteUvvPruefungen')}</h2>
              </div>
              {inspections.length === 0 ? (
                <div className="card empty">
                  {$t('kd.pages.Overview.nochKeineUvvPruefungen')}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('kd.pages.Overview.datum')}</th>
                        <th>{$t('kd.pages.Overview.fahrzeug')}</th>
                        <th>{$t('kd.pages.Overview.pruefer')}</th>
                        <th className="st">{$t('kd.pages.Overview.ergebnis')}</th>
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
                    <h2>{$t('kd.pages.Overview.letzteFuehrerscheinkontrollen')}</h2>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('kd.pages.Overview.datum')}</th>
                          <th>{$t('kd.pages.Overview.fahrer')}</th>
                          <th>{$t('kd.pages.Overview.kontrolliertVon')}</th>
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
