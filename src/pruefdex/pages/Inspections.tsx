import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { LadeHinweis } from '../../components/LadeHinweis';
import { fmtDate, toInputDate } from '../../lib/format';
import { cancelInspection, fetchCustomers, fetchDevices, fetchInspections, fetchInspectionsAll } from '../api';
import { ExcelButton } from '../../components/ExcelButton';
import { checkPeriod, saveSheets } from '../exportActions';
import { inspectionSheets, periodLabel } from '../exportLists';
import { dguvGilt } from '../berichtLand';
import { InspectionDialog } from '../dialogs';
import { ResultBadge } from '../badges';
import { nameMap } from '../labels';
import { type Inspection, type InspectionResult } from '../types';
import '../../pruefen/dashListen.css';

export function Inspections() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const [editing, setEditing] = useState<Inspection | 'new' | null>(null);
  const [deviceId, setDeviceId] = useState('');
  const [result, setResult] = useState<'' | InspectionResult>('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 3);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));

  // Geräteliste ändert sich durch Filter nicht — einmal laden. Mit ausgesonderten: Ihre Prüfungen stehen auch in der Liste.
  const devState = useAsync(() => fetchDevices(client, { includeRetired: true }), [client]);

  const inspState = useAsync<Inspection[]>(
    () =>
      fetchInspections(client, {
        deviceId: deviceId || undefined,
        result: result || undefined,
        // inspected_at ist ein date — die Input-Werte (yyyy-mm-dd) passen direkt.
        from: from || undefined,
        to: to || undefined,
      }),
    [client, deviceId, result, from, to],
  );

  /** Excel-Liste: alle Prüfungen im Zeitraum mit den Filtern der Seite (auch über 500), Summen je Kunde, Stornos getrennt. */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const period = checkPeriod(from, to);
    const [inspections, devices, customers] = await Promise.all([
      fetchInspectionsAll(client, { ...period, deviceId: deviceId || undefined, result: result || undefined }),
      // inkl. ausgesonderter Geräte — ihre Prüfungen stehen auch in der Liste
      fetchDevices(client, { includeRetired: true }),
      fetchCustomers(client),
    ]);
    const one = deviceId ? devices.find((d) => d.id === deviceId)?.name : undefined;
    await saveSheets(
      `PruefDex_Pruefungen_${one ? `${one}_` : ''}${period.from}_bis_${period.to}`,
      `PrüfDex Prüfungen ${periodLabel(period)}`,
      inspectionSheets({ org: org.org, customers, devices, inspections, period, deviceId: deviceId || null, result }),
    );
  }

  async function onDelete(i: Inspection) {
    const reason = window.prompt('Prüfungen werden nicht gelöscht: Sie bleibt in der Historie, gekennzeichnet als storniert. Die Prüffrist richtet sich danach nach der jüngsten gültigen Prüfung.\n\nGrund der Stornierung:');
    if (!reason?.trim()) return;
    try {
      const warning = await cancelInspection(client, i.id, i.device_id, reason);
      inspState.reload();
      devState.reload();
      if (warning) alert(warning);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Prüfungen</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          ＋ Prüfung erfassen
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {dguvGilt(org?.org.land) ? 'Alle DGUV-V3-Prüfungen' : 'Alle Prüfungen'} mit Sichtprüfung, Messwerten und Ergebnis.
      </p>

      {editing && org && (
        <InspectionDialog
          client={client}
          orgId={org.org.id}
          land={org.org.land}
          devices={(devState.data ?? []).filter((d) => !d.retired || (editing !== 'new' && d.id === editing.device_id))}
          inspection={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={(warning) => {
            inspState.reload();
            devState.reload();
            if (warning) alert(warning);
          }}
        />
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Gerät
            <select value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
              <option value="">Alle Geräte</option>
              {(devState.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.retired ? ' (ausgesondert)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Ergebnis
            <select
              value={result}
              onChange={(e) => setResult(e.target.value as '' | InspectionResult)}
            >
              <option value="">Alle</option>
              <option value="passed">Bestanden</option>
              <option value="failed">Nicht bestanden</option>
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Von
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Bis
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <ExcelButton
            onExport={exportExcel}
            title="Alle Prüfungen im gewählten Zeitraum als Excel-Datei: mit Messwerten und Summen je Kunde zum Abrechnen"
          />
        </div>
      </div>

      <LadeHinweis state={devState} text="Die Geräte ließen sich gerade nicht laden. In der Liste steht dort „—“." />
      <LoadGuard state={inspState}>
        {(inspections) => {
          const devNames = nameMap(devState.data ?? []);
          return inspections.length === 0 ? (
            <div className="card empty">Keine Prüfungen im gewählten Zeitraum.</div>
          ) : (
            <>
              <p className="muted small">
                {inspections.length} Prüfungen
                {/* Liste lädt höchstens die neuesten 500 (fetch…-Standardlimit) — dann Hinweis statt still gekürzt. */}
                {inspections.length >= 500 ? ' — nur die neuesten 500 angezeigt, bitte den Zeitraum eingrenzen' : ''}
              </p>
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Datum</th>
                      <th>Gerät</th>
                      <th className="st">Ergebnis</th>
                      <th>Nächste Fälligkeit</th>
                      <th>Geprüft von</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={i.id}>{fmtDate(i.inspected_at)}</Link>
                        </td>
                        <td className="wrap">{devNames.get(i.device_id) ?? '—'}</td>
                        <td>
                          {i.canceled ? <span className="badge red">storniert</span> : <ResultBadge result={i.result} />}
                        </td>
                        <td className="muted">
                          {i.next_due_date ? fmtDate(i.next_due_date) : '—'}
                        </td>
                        <td className="muted">{i.inspector_name ?? '—'}</td>
                        <td>
                          {i.canceled ? null : (
                            <button className="btn ghost small" onClick={() => onDelete(i)}>
                              Stornieren
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
