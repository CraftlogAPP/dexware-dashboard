import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtNum, fmtTime } from '../../lib/format';
import { cancelTrip, deleteTrip, fetchTripSummaries, fetchVehicles } from '../api';
import { TripDialog, type TripFormInitial } from '../dialogs';
import { CategoryBadge, ConfirmedBadge } from '../badges';
import {
  CATEGORY_LABELS,
  type TripCategory,
  type TripSummary,
  type Vehicle,
} from '../types';
import { einheit, strecke } from '../land';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

/** TripSummary → Vorbelegung für den Fahrt-Dialog. */
function toInitial(t: TripSummary): TripFormInitial {
  return {
    id: t.id,
    vehicleId: t.vehicle_id ?? '',
    startAddress: t.start_address ?? '',
    endAddress: t.end_address ?? '',
    startTime: t.start_time ?? '',
    endTime: t.end_time ?? '',
    distanceKm: t.distance_km,
    category: t.category ?? 'business',
    purpose: t.purpose ?? '',
    confirmed: t.confirmed === true,
  };
}

export function Trips() {
  const { client, session } = useAppAuth();
  const [category, setCategory] = useState<'' | TripCategory>('');
  const [vehicleId, setVehicleId] = useState('');
  const [status, setStatus] = useState<'' | 'confirmed' | 'unconfirmed'>('');
  const [dialog, setDialog] = useState<TripSummary | 'new' | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  async function onDelete(t: TripSummary) {
    if (!session) return;
    if (t.confirmed) {
      const reason = window.prompt($t('td.pages.Trips.bestaetigteFahrtenWerdenNicht'));
      if (!reason?.trim()) return;
      setDeleting(true);
      try {
        await cancelTrip(client, t.id, reason);
        state.reload();
      } catch (err) {
        alert(err instanceof Error ? err.message : String(err));
      } finally {
        setDeleting(false);
      }
      return;
    }
    if (
      !window.confirm(
        $t('td.pages.Trips.fahrtVomWirklichLoeschen', { fmtDate: fmtDate(t.start_time) }),
      )
    ) {
      return;
    }
    setDeleting(true);
    try {
      await deleteTrip(client, session.user.id, t.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('td.pages.Trips.fahrten')}</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setDialog('new')}>
          {$t('td.pages.Trips.fahrtNachtragen')}
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('td.pages.Trips.alleErfasstenFahrtenMit')}
      </p>

      <LoadGuard state={state}>
        {({ trips: allTrips, vehicles }) => {
          const vehicleName = (id: string | null) =>
            vehicles.find((v) => v.id === id)?.name ?? '—';
          const trips = allTrips.filter(
            (t) =>
              (!category || t.category === category) &&
              (!vehicleId || t.vehicle_id === vehicleId) &&
              (!status ||
                (status === 'confirmed' ? !!t.confirmed : !t.confirmed)),
          );
          const totalKm = trips
            .filter((t) => !t.canceled)
            .reduce((sum, t) => sum + (t.distance_km ?? 0), 0);

          return (
            <>
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="row">
                  <label
                    className="field"
                    style={{ flex: 1, minWidth: 160, marginBottom: 0 }}
                  >
                    {$t('td.pages.Trips.kategorie')}
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as '' | TripCategory)}
                    >
                      <option value="">{$t('td.pages.Trips.alleKategorien')}</option>
                      {(Object.keys(CATEGORY_LABELS) as TripCategory[]).map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_LABELS[c]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label
                    className="field"
                    style={{ flex: 1, minWidth: 160, marginBottom: 0 }}
                  >
                    {$t('td.pages.Trips.fahrzeug')}
                    <select
                      value={vehicleId}
                      onChange={(e) => setVehicleId(e.target.value)}
                    >
                      <option value="">{$t('td.pages.Trips.alleFahrzeuge')}</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label
                    className="field"
                    style={{ flex: 1, minWidth: 160, marginBottom: 0 }}
                  >
                    {$t('td.pages.Trips.status')}
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as '' | 'confirmed' | 'unconfirmed')
                      }
                    >
                      <option value="">{$t('td.pages.Trips.alle')}</option>
                      <option value="confirmed">{$t('td.pages.Trips.bestaetigt')}</option>
                      <option value="unconfirmed">{$t('td.pages.Trips.unbestaetigt')}</option>
                    </select>
                  </label>
                </div>
              </div>

              {trips.length === 0 ? (
                <div className="card empty">{$t('td.pages.Trips.keineFahrtenMitDen')}</div>
              ) : (
                <>
                  <p className="muted small">
                    {trips.length === 1
                      ? $t('td.pages.Trips.eineFahrtKm', { fmtNum: fmtNum(strecke(totalKm)), einheit: einheit() })
                      : $t('td.pages.Trips.fahrtenKm', { n: trips.length, fmtNum: fmtNum(strecke(totalKm)), einheit: einheit(), '#': trips.length })}
                  </p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('td.pages.Trips.datum')}</th>
                          <th>{$t('td.pages.Trips.start')}</th>
                          <th>{$t('td.pages.Trips.ziel')}</th>
                          <th>{$t('td.pages.Trips.fahrzeug')}</th>
                          <th>{$t('td.pages.Trips.kategorie')}</th>
                          <th>{$t('td.pages.Trips.zweck')}</th>
                          <th>{einheit()}</th>
                          <th className="st">{$t('td.pages.Trips.status')}</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {trips.map((t) => (
                          <tr key={t.id}>
                            <td>
                              <Link to={t.id}>
                                {fmtDate(t.start_time)}, {fmtTime(t.start_time)}
                              </Link>
                            </td>
                            <td className="wrap muted eng">{t.start_address ?? '—'}</td>
                            <td className="wrap muted eng">{t.end_address ?? '—'}</td>
                            <td className="muted">{vehicleName(t.vehicle_id)}</td>
                            <td>
                              <CategoryBadge category={t.category} />
                            </td>
                            <td className="wrap muted eng">{t.purpose ?? '—'}</td>
                            <td className="muted">{fmtNum(strecke(t.distance_km))}</td>
                            <td>
                              {t.canceled ? (
                                <span className="badge red" title={t.cancel_reason ?? ''}>
                                  {$t('td.pages.Trips.storniert')}
                                </span>
                              ) : (
                                <ConfirmedBadge confirmed={t.confirmed} />
                              )}
                            </td>
                            <td>
                              {t.canceled ? null : (
                              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                                <button
                                  className="btn ghost small"
                                  onClick={() => setDialog(t)}
                                >
                                  {$t('td.pages.Trips.bearbeiten')}
                                </button>
                                <button
                                  className="btn ghost small"
                                  disabled={deleting}
                                  onClick={() => onDelete(t)}
                                >
                                  {t.confirmed ? $t('td.pages.Trips.stornieren') : $t('td.pages.Trips.loeschen')}
                                </button>
                              </span>
                              )}
                            </td>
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

      {dialog && session && state.data && (
        <TripDialog
          client={client}
          userId={session.user.id}
          vehicles={state.data.vehicles}
          existing={dialog === 'new' ? null : toInitial(dialog)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
