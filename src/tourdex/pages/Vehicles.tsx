import { useState } from 'react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, num, orNull, s, type FormValues } from '../../components/form';
import { festeId, type Versuch } from '../../lib/einmal';
import { fmtDate, fmtNum } from '../../lib/format';
import {
  fetchTripSummaries,
  fetchVehicles,
  saveVehicle,
  setDefaultVehicle,
} from '../api';
import {
  VEHICLE_TYPE_LABELS,
  type TripSummary,
  type Vehicle,
  type VehicleType,
} from '../types';
import { einheit, strecke, streckeAusFeld, streckeFeld } from '../land';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

export function Vehicles() {
  const { client, session } = useAppAuth();
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const [settingDefault, setSettingDefault] = useState(false);

  const state = useAsync<{ vehicles: Vehicle[]; trips: TripSummary[] }>(
    async () => {
      const [vehicles, trips] = await Promise.all([
        fetchVehicles(client),
        fetchTripSummaries(client),
      ]);
      return { vehicles, trips };
    },
    [client],
  );

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!session) throw new Error($t('td.pages.Vehicles.nichtAngemeldet'));
    const stand = num(v.initialOdometerKm);
    await saveVehicle(
      client,
      session.user.id,
      {
        name: s(v.name),
        make: orNull(v.make) ?? undefined,
        model: orNull(v.model) ?? undefined,
        licensePlate: orNull(v.licensePlate) ?? undefined,
        type: s(v.type) as VehicleType,
        initialOdometerKm: stand == null ? undefined : streckeAusFeld(stand, editing === 'new' ? null : editing?.initialOdometerKm, 0),
      },
      editing === 'new' ? undefined : (editing ?? undefined),
      editing === 'new' ? festeId(versuch) : undefined,
    );
    state.reload();
  }

  async function onSetDefault(vehicles: Vehicle[], id: string) {
    setSettingDefault(true);
    try {
      await setDefaultVehicle(client, vehicles, id);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setSettingDefault(false);
      // Auch nach Fehler neu laden — ein Teil der Patches kann durch sein.
      state.reload();
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('td.pages.Vehicles.fahrzeuge')}</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          {$t('td.pages.Vehicles.fahrzeugAnlegen')}
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('td.pages.Vehicles.alleFahrzeugeMitFahrten')}
      </p>

      <LoadGuard state={state}>
        {({ vehicles, trips }) => {
          if (vehicles.length === 0) {
            return <div className="card empty">{$t('td.pages.Vehicles.nochKeineFahrzeugeLege')}</div>;
          }
          const statsFor = (id: string) => {
            const own = trips.filter((t) => t.vehicle_id === id && !t.canceled);
            return {
              count: own.length,
              km: own.reduce((sum, t) => sum + (t.distance_km ?? 0), 0),
            };
          };
          return (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{$t('td.pages.Vehicles.fahrzeug')}</th>
                    <th>{$t('td.pages.Vehicles.typ')}</th>
                    <th>{$t('td.pages.Vehicles.kennzeichen')}</th>
                    <th>{$t('td.pages.Vehicles.markeModell')}</th>
                    <th>{$t('td.pages.Vehicles.fahrten')}</th>
                    <th>{$t('td.pages.Vehicles.kmErfasst', { einheit: einheit() })}</th>
                    <th>{$t('td.pages.Vehicles.kmStandInitial', { einheit: einheit() })}</th>
                    <th>{$t('td.pages.Vehicles.angelegt')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {vehicles.map((v) => {
                    const stats = statsFor(v.id);
                    return (
                      <tr key={v.id}>
                        <td>
                          {v.name}{' '}
                          {v.isDefault && <span className="badge green">{$t('td.pages.Vehicles.standard')}</span>}
                        </td>
                        <td className="muted">
                          {VEHICLE_TYPE_LABELS[v.type] ?? v.type}
                        </td>
                        <td className="muted">{v.licensePlate ?? '—'}</td>
                        <td className="muted">
                          {[v.make, v.model].filter(Boolean).join(' ') || '—'}
                        </td>
                        <td className="muted">{stats.count}</td>
                        <td className="muted">{fmtNum(strecke(stats.km))}</td>
                        <td className="muted">
                          {v.initialOdometerKm != null
                            ? fmtNum(strecke(v.initialOdometerKm))
                            : '—'}
                        </td>
                        <td className="muted">{fmtDate(v.createdAt)}</td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => setEditing(v)}>
                              {$t('td.pages.Vehicles.bearbeiten')}
                            </button>
                            {!v.isDefault && (
                              <button
                                className="btn ghost small"
                                disabled={settingDefault}
                                onClick={() => onSetDefault(vehicles, v.id)}
                              >
                                {$t('td.pages.Vehicles.alsStandard')}
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }}
      </LoadGuard>

      {editing && (
        <FormDialog
          title={editing === 'new' ? $t('td.pages.Vehicles.fahrzeugAnlegen2') : $t('td.pages.Vehicles.bearbeiten2', { name: editing.name })}
          onClose={() => setEditing(null)}
          onSave={onSave}
          fields={[
            { key: 'name', label: $t('td.pages.Vehicles.name'), required: true, placeholder: $t('td.pages.Vehicles.zBFirmenwagen') },
            {
              key: 'type',
              label: $t('td.pages.Vehicles.typ'),
              kind: 'select',
              required: true,
              options: (Object.keys(VEHICLE_TYPE_LABELS) as VehicleType[]).map((t) => ({
                value: t,
                label: VEHICLE_TYPE_LABELS[t],
              })),
            },
            { key: 'licensePlate', label: $t('td.pages.Vehicles.kennzeichen') },
            { key: 'make', label: $t('td.pages.Vehicles.marke') },
            { key: 'model', label: $t('td.pages.Vehicles.modell') },
            {
              key: 'initialOdometerKm',
              label: $t('td.pages.Vehicles.kmStandInitial', { einheit: einheit() }),
              kind: 'number',
              hint: $t('td.pages.Vehicles.kilometerstandBeimAnlegenDes'),
            },
          ]}
          initial={
            editing === 'new'
              ? { type: 'car' }
              : {
                  name: editing.name,
                  type: editing.type,
                  licensePlate: editing.licensePlate ?? '',
                  make: editing.make ?? '',
                  model: editing.model ?? '',
                  initialOdometerKm: streckeFeld(editing.initialOdometerKm, 0),
                }
          }
        />
      )}
    </>
  );
}
