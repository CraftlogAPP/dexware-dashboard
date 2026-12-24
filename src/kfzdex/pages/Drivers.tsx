import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { ExcelButton } from '../../components/ExcelButton';
import { LoadGuard, useAsync } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDate } from '../../lib/format';
import { fetchDrivers } from '../api';
import { DueBadge, dueLabel } from '../badges';
import { DriverDialog, LicenseCheckDialog } from '../dialogs';
import { alleMonate, licenseDue } from '../due';
import { exportFleet } from '../exportActions';
import type { Driver } from '../types';
import { GATE_TEXT, fleetGate } from '../vorOrt/backend';
import { FREE_LIMITS } from '../vorOrt/rows';
import { KfzCtx } from '../vorOrt/context';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

export function Drivers() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Import wie „Fahrer anlegen“ für jedes Mitglied — aber nicht in „Vor Ort“ (Handy): das ist Schreibtischarbeit
  const inVorOrt = useContext(KfzCtx) !== null;
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Driver | 'new' | null>(null);
  const [checking, setChecking] = useState<Driver | null>(null);

  const state = useAsync<Driver[]>(() => fetchDrivers(client), [client]);
  // Gratis-Grenze wie in der App (2 Fahrer, inaktive zählen mit); Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
  const [gate, setGate] = useState(false);
  const [gateBusy, setGateBusy] = useState(false);

  async function onAdd() {
    if (gateBusy) return;
    setGateBusy(true);
    try {
      if ((await fleetGate(client, 'driver', FREE_LIMITS.drivers)).allowed) setEditing('new');
      else setGate(true);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setGateBusy(false);
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('kd.pages.Drivers.fahrer')}</h1>
        <div className="spacer" />
        {/* Knöpfe zusammen rechts (sonst verteilt section-head sie über die Breite) */}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          {/* dieselbe Datei wie auf der Fahrzeuge-Seite (ein Fuhrpark, ein Knopf) */}
          <ExcelButton
            onExport={() => exportFleet(client, org?.org)}
            title={$t('kd.pages.Drivers.ganzerFuhrparkAlsExcel')}
          />
          {!inVorOrt && (
            <Link className="btn ghost" to="import" title={$t('kd.pages.Drivers.fahrerAusEinerExcel')}>
              <FileUp className="i" aria-hidden />{$t('kd.pages.Drivers.fahrerImportieren')}
            </Link>
          )}
          <button className="btn" onClick={() => void onAdd()} disabled={gateBusy}>
            {$t('kd.pages.Drivers.fahrerAnlegen')}
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <input
          type="search"
          placeholder={$t('kd.pages.Drivers.fahrerSuchen')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <LoadGuard state={state}>
        {(drivers) => {
          const q = search.trim().toLowerCase();
          const filtered = drivers.filter(
            (d) => !q || d.name.toLowerCase().includes(q),
          );

          if (filtered.length === 0) {
            return (
              <div className="card empty">
                {drivers.length === 0
                  ? $t('kd.pages.Drivers.nochKeineFahrerLege')
                  : $t('kd.pages.Drivers.keineFahrerFuerDiese')}
              </div>
            );
          }

          return (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{$t('kd.pages.Drivers.name')}</th>
                    <th>{$t('kd.pages.Drivers.fuehrerscheinklassen')}</th>
                    <th>{$t('kd.pages.Drivers.intervall')}</th>
                    <th>{$t('kd.pages.Drivers.letzteKontrolle')}</th>
                    <th>{$t('kd.pages.Drivers.faellig')}</th>
                    <th>{$t('kd.pages.Drivers.kontrolle')}</th>
                    <th className="st">{$t('kd.pages.Drivers.status')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => {
                    const due = licenseDue(d);
                    return (
                      <tr key={d.id}>
                        <td>
                          <Link to={d.id}>{d.name}</Link>
                        </td>
                        <td className="muted">{d.license_classes ?? '—'}</td>
                        <td className="muted">{alleMonate(d.check_interval_months)}</td>
                        <td className="muted">{fmtDate(d.last_check)}</td>
                        <td className="muted">{dueLabel(due)}</td>
                        <td>
                          {/* Fällige Kontrolle nur für aktive Fahrer relevant. */}
                          {d.active ? <DueBadge due={due} /> : '—'}
                        </td>
                        <td>
                          {d.active ? (
                            <span className="badge green">{$t('kd.pages.Drivers.aktiv')}</span>
                          ) : (
                            <span className="badge">{$t('kd.pages.Drivers.inaktiv')}</span>
                          )}
                        </td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => setEditing(d)}>
                              {$t('kd.pages.Drivers.bearbeiten')}
                            </button>
                            <button className="btn ghost small" onClick={() => setChecking(d)}>
                              {$t('kd.pages.Drivers.kontrolleErfassen')}
                            </button>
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

      {gate && (
        <Modal title={$t('kd.pages.Drivers.mehrFahrerMitPro')} onClose={() => setGate(false)} dirty={false}>
          <p>{GATE_TEXT.driver}</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <Link className="btn ghost" to="../abo">
              {$t('kd.pages.Drivers.aboAnsehen')}
            </Link>
            <button type="button" className="btn" onClick={() => setGate(false)}>
              {$t('kd.pages.Drivers.verstanden')}
            </button>
          </div>
        </Modal>
      )}

      {editing && (
        <DriverDialog
          driver={editing}
          onClose={() => setEditing(null)}
          onSaved={() => state.reload()}
        />
      )}

      {checking && (
        <LicenseCheckDialog
          driver={checking}
          onClose={() => setChecking(null)}
          onSaved={() => state.reload()}
        />
      )}
    </>
  );
}
