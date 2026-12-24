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
          return <div className="error-box">Fahrzeug nicht gefunden.</div>;
        }
        const due = uvvDue(v);

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../fahrzeuge">← Alle Fahrzeuge</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{v.plate}</h1>
              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>
                  Bearbeiten
                </button>
                <button className="btn ghost small" onClick={() => setInspecting(true)}>
                  UVV erfassen
                </button>
                {isOwner && (
                  <button
                    className="btn ghost small"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Fahrzeug ${v.plate} wirklich löschen? Alle dokumentierten UVV-Prüfungen werden mitgelöscht — auch in der App.`,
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
                    Löschen
                  </button>
                )}
                <DueBadge status={due.status} />
              </span>
            </div>
            <p className="muted">
              {v.name ? `${v.name} · ` : ''}
              {VEHICLE_TYPE_LABEL[v.type]}
            </p>

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">Erstzulassung</div>
                <div>{fmtDate(v.first_registration)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Letzte UVV</div>
                <div>{fmtDate(v.last_uvv)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">UVV fällig</div>
                <div>{dueLabel(due)}</div>
                <div className="muted small">Intervall: 12 Monate · {UVV_GRUNDLAGE}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Prüfungen</div>
                <div>{inspections.length}</div>
                <div className="muted small">dokumentierte UVV-Prüfungen</div>
              </div>
            </div>

            <div className="section-head">
              <h2>Prüf-Historie</h2>
            </div>
            {inspections.length === 0 ? (
              <div className="card empty">
                Für dieses Fahrzeug sind noch keine UVV-Prüfungen dokumentiert.
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Datum</th>
                      <th>Prüfer</th>
                      <th className="st">Ergebnis</th>
                      <th>Checkliste</th>
                      <th>Mängel</th>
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
