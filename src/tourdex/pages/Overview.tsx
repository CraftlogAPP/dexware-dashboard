import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { fetchTripSummaries, fetchVehicles } from '../api';
import { fahrtKennzahlen } from '../kennzahlen';
import { CategoryBadge, ConfirmedBadge } from '../badges';
import type { TripSummary, Vehicle } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

export function Overview() {
  const { client } = useAppAuth();

  const state = useAsync<{ trips: TripSummary[]; vehicles: Vehicle[] }>(
    async () => {
      const [trips, vehicles] = await Promise.all([
        fetchTripSummaries(client),
        fetchVehicles(client),
      ]);
      return { trips, vehicles };
    },
    [client],
  );

  return (
    <>
      <h1>{$t('td.pages.Overview.uebersicht')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('td.pages.Overview.deinFahrtenbuchLiveAus')}
      </p>

      <LoadGuard state={state}>
        {({ trips, vehicles }) => {
          const vehicleName = (id: string | null) =>
            vehicles.find((v) => v.id === id)?.name ?? '—';
          // Zählung wie die App: „geschäftlich“ ohne Arbeitsweg (steht daneben), stornierte Fahrten zählen nirgends
          const k = fahrtKennzahlen(trips);
          const totalKm = k.totalKm;
          const businessKm = k.geschaeftlichKm;
          const unconfirmed = k.unbestaetigt;
          const recent = trips.slice(0, 8);

          return (
            <>
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">{$t('td.pages.Overview.fahrten')}</div>
                  <div className="kpi-value">{trips.length}</div>
                  <div className="kpi-sub">
                    {$tj('td.pages.Overview.fahrzeug', { length: vehicles.length, w: vehicles.length === 1 ? '' : 'e' })}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('td.pages.Overview.gefahreneKm')}</div>
                  <div className="kpi-value">{fmtNum(totalKm)}</div>
                  <div className="kpi-sub">{$t('td.pages.Overview.ueberAlleFahrtenDiesen')}{fmtNum(k.monatTotalKm)}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('td.pages.Overview.geschaeftlich')}</div>
                  <div className="kpi-value">{fmtNum(businessKm)}</div>
                  <div className="kpi-sub">
                    {$t('td.pages.Overview.km')}
                    {totalKm > 0
                      ? $t('td.pages.Overview.anteil', { fmtNum: fmtNum((businessKm / totalKm) * 100) })
                      : ''}
                    {k.arbeitswegKm > 0 ? $t('td.pages.Overview.dazuKmArbeitsweg', { fmtNum: fmtNum(k.arbeitswegKm) }) : ''}
                    {$t('td.pages.Overview.diesenMonat', { fmtNum: fmtNum(k.monatGeschaeftlichKm) })}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('td.pages.Overview.unbestaetigt')}</div>
                  <div className="kpi-value">{unconfirmed.length}</div>
                  <div className="kpi-sub">{$t('td.pages.Overview.fahrtenWartenAufBestaetigung')}</div>
                </div>
              </div>

              {unconfirmed.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>{$t('td.pages.Overview.unbestaetigteFahrten')}</h2>
                    <Link to="fahrten" className="small">
                      {$t('td.pages.Overview.alleFahrten')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('td.pages.Overview.datum')}</th>
                          <th>{$t('td.pages.Overview.strecke')}</th>
                          <th>{$t('td.pages.Overview.kategorie')}</th>
                          <th>{$t('td.pages.Overview.km')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {unconfirmed.slice(0, 8).map((t) => (
                          <tr key={t.id}>
                            <td>
                              <Link to={`fahrten/${t.id}`}>
                                {fmtDate(t.start_time)}, {fmtTime(t.start_time)}
                              </Link>
                            </td>
                            <td className="wrap muted">
                              {t.start_address ?? '—'} → {t.end_address ?? '—'}
                            </td>
                            <td>
                              <CategoryBadge category={t.category} />
                            </td>
                            <td className="muted">{fmtNum(t.distance_km)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="muted small">
                    {$t('td.pages.Overview.bestaetigenLaeuftInDer')}
                  </p>
                </>
              )}

              <div className="section-head">
                <h2>{$t('td.pages.Overview.letzteFahrten')}</h2>
                <Link to="fahrten" className="small">
                  {$t('td.pages.Overview.alleFahrten')}
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  {$t('td.pages.Overview.nochKeineFahrtenMelde')}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('td.pages.Overview.datum')}</th>
                        <th>{$t('td.pages.Overview.strecke')}</th>
                        <th>{$t('td.pages.Overview.fahrzeug2')}</th>
                        <th>{$t('td.pages.Overview.kategorie')}</th>
                        <th>{$t('td.pages.Overview.km')}</th>
                        <th className="st">{$t('td.pages.Overview.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((t) => (
                        <tr key={t.id}>
                          <td>
                            <Link to={`fahrten/${t.id}`}>
                              {fmtDate(t.start_time)}, {fmtTime(t.start_time)}
                            </Link>
                          </td>
                          <td className="wrap muted">
                            {t.start_address ?? '—'} → {t.end_address ?? '—'}
                          </td>
                          <td className="muted">{vehicleName(t.vehicle_id)}</td>
                          <td>
                            <CategoryBadge category={t.category} />
                          </td>
                          <td className="muted">{fmtNum(t.distance_km)}</td>
                          <td>
                            <ConfirmedBadge confirmed={t.confirmed} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
