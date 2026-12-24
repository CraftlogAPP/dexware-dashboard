import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { deleteVehicle, fetchUvvInspections, fetchVehicles } from '../api';
import { DueBadge, dueLabel, ResultBadge } from '../badges';
import { UvvDialog, VehicleDialog } from '../dialogs';
import { uvvDue } from '../due';
import { UVV_GRUNDLAGE } from '../recht';
import type { UvvInspection, Vehicle } from '../types';
import { checklistSummary, VEHICLE_TYPE_LABEL } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

export function VehicleDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  // Löschen darf nur der Inhaber (Migration 0005, wie die App) — Mitglieder sehen den Knopf nicht.
  const isOwner = useOrg().data?.role === 'owner';
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [inspecting, setInspecting] = useState(false);

  const state = useAsync<{ vehicle: Vehicle | null; inspections: UvvInspection[] }>(
    async () => {
      const [vehicles, inspections] = await Promise.all([
        fetchVehicles(client),
        fetchUvvInspections(client, { vehicleId: id }),
      ]);
      return { vehicle: vehicles.find((v) => v.id === id) ?? null, inspections };
    },
    [client, id],
  );

  return (
    <LoadGuard state={state}>
      {({ vehicle: v, inspections }) => {
        if (!v) {
          return <div className="error-box">{$t('kd.pages.VehicleDetail.fahrzeugNichtGefunden')}</div>;
        }
        const due = uvvDue(v);

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../fahrzeuge">{$t('kd.pages.VehicleDetail.alleFahrzeuge')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{v.plate}</h1>
              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>
                  {$t('kd.pages.VehicleDetail.bearbeiten')}
                </button>
                <button className="btn ghost small" onClick={() => setInspecting(true)}>
                  {$t('kd.pages.VehicleDetail.uvvErfassen')}
                </button>
                {isOwner && (
                  <button
                    className="btn ghost small"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          $t('kd.pages.VehicleDetail.fahrzeugWirklichLoeschenAlle', { plate: v.plate }),
                        )
                      )
                        return;
                      try {
                        await deleteVehicle(client, v.id);
                        navigate('../fahrzeuge');
                      } catch (err) {
                        alert(err instanceof Error ? err.message : String(err));
                      }
                    }}
                  >
                    {$t('kd.pages.VehicleDetail.loeschen')}
                  </button>
                )}
                <DueBadge due={due} />
              </span>
            </div>
            <p className="muted">
              {v.name ? `${v.name} · ` : ''}
              {VEHICLE_TYPE_LABEL[v.type]}
            </p>

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.VehicleDetail.erstzulassung')}</div>
                <div>{fmtDate(v.first_registration)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.VehicleDetail.letzteUvv')}</div>
                <div>{fmtDate(v.last_uvv)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.VehicleDetail.uvvFaellig')}</div>
                <div>{dueLabel(due)}</div>
                <div className="muted small">{$t('kd.pages.VehicleDetail.intervall12Monate')}{UVV_GRUNDLAGE}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.VehicleDetail.pruefungen')}</div>
                <div>{inspections.length}</div>
                <div className="muted small">{$t('kd.pages.VehicleDetail.dokumentierteUvvPruefungen')}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>{$t('kd.pages.VehicleDetail.pruefHistorie')}</h2>
            </div>
            {inspections.length === 0 ? (
              <div className="card empty">
                {$t('kd.pages.VehicleDetail.fuerDiesesFahrzeugSind')}
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('kd.pages.VehicleDetail.datum')}</th>
                      <th>{$t('kd.pages.VehicleDetail.pruefer')}</th>
                      <th className="st">{$t('kd.pages.VehicleDetail.ergebnis')}</th>
                      <th>{$t('kd.pages.VehicleDetail.checkliste')}</th>
                      <th>{$t('kd.pages.VehicleDetail.maengel')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td className="muted">{fmtDate(i.date)}</td>
                        <td className="wrap">{i.inspector}</td>
                        <td>
                          <ResultBadge result={i.result} />
                        </td>
                        <td className="wrap muted">{checklistSummary(i.checklist)}</td>
                        <td className="wrap muted">{i.defects ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {editing && (
              <VehicleDialog
                vehicle={v}
                onClose={() => setEditing(false)}
                onSaved={() => state.reload()}
              />
            )}
            {inspecting && (
              <UvvDialog
                vehicle={v}
                onClose={() => setInspecting(false)}
                onSaved={() => state.reload()}
              />
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
