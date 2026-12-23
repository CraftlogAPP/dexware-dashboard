import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { fetchTripSummaries, fetchVehicles } from '../api';
import { fahrtKennzahlen } from '../kennzahlen';
import { CategoryBadge, ConfirmedBadge } from '../badges';
import type { TripSummary, Vehicle } from '../types';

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
      <h1>Übersicht</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Dein Fahrtenbuch — live aus der TourDex-App.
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
                  <div className="kpi-label">Fahrten</div>
                  <div className="kpi-value">{trips.length}</div>
                  <div className="kpi-sub">
                    {vehicles.length} Fahrzeug{vehicles.length === 1 ? '' : 'e'}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Gefahrene km</div>
                  <div className="kpi-value">{fmtNum(totalKm)}</div>
                  <div className="kpi-sub">über alle Fahrten · diesen Monat {fmtNum(k.monatTotalKm)}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Geschäftlich</div>
                  <div className="kpi-value">{fmtNum(businessKm)}</div>
                  <div className="kpi-sub">
                    km
                    {totalKm > 0
                      ? ` · ${fmtNum((businessKm / totalKm) * 100)} % Anteil`
                      : ''}
                    {k.arbeitswegKm > 0 ? ` · dazu ${fmtNum(k.arbeitswegKm)} km Arbeitsweg` : ''}
                    {` · diesen Monat ${fmtNum(k.monatGeschaeftlichKm)}`}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Unbestätigt</div>
                  <div className="kpi-value">{unconfirmed.length}</div>
                  <div className="kpi-sub">Fahrten warten auf Bestätigung</div>
                </div>
              </div>

              {unconfirmed.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Unbestätigte Fahrten</h2>
                    <Link to="fahrten" className="small">
                      Alle Fahrten →
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Datum</th>
                          <th>Strecke</th>
                          <th>Kategorie</th>
                          <th>km</th>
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
                    Bestätigen läuft in der TourDex-App — dort prüfst du auch den
                    KI-Kategorie-Vorschlag.
                  </p>
                </>
              )}

              <div className="section-head">
                <h2>Letzte Fahrten</h2>
                <Link to="fahrten" className="small">
                  Alle Fahrten →
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  Noch keine Fahrten. Melde dich in der TourDex-App mit diesem Konto an —
                  aufgezeichnete Fahrten erscheinen dann hier live. Vergessene Fahrten trägst du unter „Fahrten“ nach.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Datum</th>
                        <th>Strecke</th>
                        <th>Fahrzeug</th>
                        <th>Kategorie</th>
                        <th>km</th>
                        <th className="st">Status</th>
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
