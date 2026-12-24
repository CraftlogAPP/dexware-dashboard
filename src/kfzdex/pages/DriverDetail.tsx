import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { deleteDriver, fetchDrivers, fetchLicenseChecks } from '../api';
import { DueBadge, dueLabel } from '../badges';
import { DriverDialog, LicenseCheckDialog } from '../dialogs';
import { alleMonate, licenseDue } from '../due';
import type { Driver, LicenseCheck } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

export function DriverDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  // Löschen darf nur der Inhaber (Migration 0005, wie die App) — Mitglieder sehen den Knopf nicht.
  const isOwner = useOrg().data?.role === 'owner';
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);

  const state = useAsync<{ driver: Driver | null; checks: LicenseCheck[] }>(
    async () => {
      const [drivers, checks] = await Promise.all([
        fetchDrivers(client),
        fetchLicenseChecks(client, { driverId: id }),
      ]);
      return { driver: drivers.find((d) => d.id === id) ?? null, checks };
    },
    [client, id],
  );

  return (
    <LoadGuard state={state}>
      {({ driver: d, checks }) => {
        if (!d) {
          return <div className="error-box">{$t('kd.pages.DriverDetail.fahrerNichtGefunden')}</div>;
        }
        const due = licenseDue(d);

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../fahrer">{$t('kd.pages.DriverDetail.alleFahrer')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{d.name}</h1>
              <span className="row" style={{ gap: 8 }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>
                  {$t('kd.pages.DriverDetail.bearbeiten')}
                </button>
                <button className="btn ghost small" onClick={() => setChecking(true)}>
                  {$t('kd.pages.DriverDetail.kontrolleErfassen')}
                </button>
                {isOwner && (
                  <button
                    className="btn ghost small"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          $t('kd.pages.DriverDetail.fahrerWirklichLoeschenAlle', { name: d.name }),
                        )
                      )
                        return;
                      try {
                        await deleteDriver(client, d.id);
                        navigate('../fahrer');
                      } catch (err) {
                        alert(err instanceof Error ? err.message : String(err));
                      }
                    }}
                  >
                    {$t('kd.pages.DriverDetail.loeschen')}
                  </button>
                )}
                {d.active ? (
                  <span className="badge green">{$t('kd.pages.DriverDetail.aktiv')}</span>
                ) : (
                  <span className="badge">{$t('kd.pages.DriverDetail.inaktiv')}</span>
                )}
                {d.active && <DueBadge due={due} />}
              </span>
            </div>
            <p className="muted">
              {$tj('kd.pages.DriverDetail.fuehrerscheinklassen', { w: d.license_classes ?? '—' })}
            </p>

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.DriverDetail.kontrollIntervall')}</div>
                <div>{alleMonate(d.check_interval_months)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.DriverDetail.letzteKontrolle')}</div>
                <div>{fmtDate(d.last_check)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.DriverDetail.naechsteKontrolle')}</div>
                <div>{dueLabel(due)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('kd.pages.DriverDetail.kontrollen')}</div>
                <div>{checks.length}</div>
                <div className="muted small">{$t('kd.pages.DriverDetail.dokumentierteNachweise')}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>{$t('kd.pages.DriverDetail.kontrollHistorie')}</h2>
            </div>
            {checks.length === 0 ? (
              <div className="card empty">
                {$t('kd.pages.DriverDetail.fuerDiesenFahrerSind')}
              </div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('kd.pages.DriverDetail.datum')}</th>
                      <th>{$t('kd.pages.DriverDetail.kontrolliertVon')}</th>
                      <th>{$t('kd.pages.DriverDetail.fotoNachweis')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {checks.map((c) => (
                      <tr key={c.id}>
                        <td className="muted">{fmtDate(c.date)}</td>
                        <td className="wrap">{c.checked_by}</td>
                        <td className="muted">
                          {/* photo_uri ist ein lokaler Pfad auf dem Kontroll-Gerät —
                              hier nur anzeigen, DASS ein Foto existiert. */}
                          {c.photo_uri ? $t('kd.pages.DriverDetail.fotoAufDemKontroll') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {editing && (
              <DriverDialog
                driver={d}
                onClose={() => setEditing(false)}
                onSaved={() => state.reload()}
              />
            )}
            {checking && (
              <LicenseCheckDialog
                driver={d}
                onClose={() => setChecking(false)}
                onSaved={() => state.reload()}
              />
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
