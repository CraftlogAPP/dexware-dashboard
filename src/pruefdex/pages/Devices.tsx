import { useContext, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { LadeHinweis } from '../../components/LadeHinweis';
import { useAusAdresse } from '../../lib/ausAdresse';
import { fmtDate, todayLocalISO } from '../../lib/format';
import { fetchCustomers, fetchDevices, fetchInspectionMeta, setDeviceRetired, type InspMeta } from '../api';
import { ExcelButton } from '../../components/ExcelButton';
import { saveSheets } from '../exportActions';
import { deviceSheets, filterByDue } from '../exportLists';
import { DeviceDialog } from '../dialogs';
import { GATE_TEXT, deviceGate } from '../gate';
import { DueBadge } from '../badges';
import { geraeteStand, lastInspectionByDevice, nameMap, skLabel, type GeraeteStand } from '../labels';
import type { Device } from '../types';
import { PdCtx } from '../vorOrt/context';
import { sucheTrifft } from '../../pruefen/ortsStand';
import '../../pruefen/dashListen.css';

export function Devices() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Import wie „Gerät anlegen“ für jedes Mitglied — aber nicht in „Vor Ort“ (Handy): das ist Schreibtischarbeit
  const inVorOrt = useContext(PdCtx) !== null;
  const [params] = useSearchParams();
  const [customerId, setCustomerId] = useAusAdresse(params.get('kunde') ?? '');
  // Kacheln der Übersicht führen mit ?faellig=failed, overdue, soon bzw. none hierher
  const f = params.get('faellig');
  const [due, setDue] = useAusAdresse<'' | GeraeteStand>(f === 'failed' || f === 'overdue' || f === 'soon' || f === 'none' ? f : '');
  const [suche, setSuche] = useState('');
  const [editing, setEditing] = useState<Device | 'new' | null>(null);

  // Kundenliste ändert sich durch Filter nicht — einmal laden.
  const custState = useAsync(() => fetchCustomers(client), [client]);

  // mit der jüngsten gültigen Prüfung je Gerät: zuletzt nicht bestanden geht vor der Frist (wie die Übersicht)
  const devState = useAsync<{ devices: Device[]; letzte: ReadonlyMap<string, InspMeta> }>(
    async () => {
      const [devices, meta] = await Promise.all([
        fetchDevices(client, { customerId: customerId || undefined, includeRetired: true }),
        fetchInspectionMeta(client),
      ]);
      return { devices, letzte: lastInspectionByDevice(meta) };
    },
    [client, customerId],
  );

  /** Suchfeld: Bezeichnung, Etikett, Geräteart oder Kunde — für Tabelle und Excel gleich */
  const gesucht = (d: Device, kunden: ReadonlyMap<string, string>) =>
    sucheTrifft(suche, d.name, d.qr_code, d.device_type, d.customer_id ? kunden.get(d.customer_id) : null);

  /** Geräteliste (Prüfbuch) als Excel — frisch geladen, mit denselben Filtern wie die Tabelle. */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const [devices, customers, meta] = await Promise.all([
      fetchDevices(client, { customerId: customerId || undefined, includeRetired: true }),
      fetchCustomers(client),
      // jüngste gültige Prüfung je Gerät — dieselbe Quelle wie Übersicht und Prüflisten-PDF
      fetchInspectionMeta(client),
    ]);
    const one = customerId ? customers.find((c) => c.id === customerId)?.name : undefined;
    await saveSheets(
      `PruefDex_Geraete_${one ? `${one}_` : ''}${todayLocalISO()}`,
      'PrüfDex Geräteliste',
      deviceSheets({
        org: org.org,
        customers,
        devices: devices.filter((d) => gesucht(d, new Map(customers.map((c) => [c.id, c.name])))),
        lastByDevice: lastInspectionByDevice(meta),
        customerId: customerId || null,
        due,
      }),
    );
  }

  async function onDelete(d: Device) {
    const retire = !d.retired;
    if (
      !window.confirm(
        retire
          ? `Gerät „${d.name}" aussondern? Es fällt aus Fristen und Übersicht, die Prüfhistorie bleibt erhalten.`
          : `Gerät „${d.name}" wieder in Betrieb nehmen?`,
      )
    )
      return;
    try {
      // Wieder in Betrieb nehmen zählt wie ein neues Gerät (Gratis-Grenze der App: 3 Geräte ohne Pro)
      if (!retire && !(await deviceGate(client)).allowed) throw new Error(GATE_TEXT.devices);
      await setDeviceRetired(client, d.id, retire);
      devState.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Geräte</h1>
        <div className="spacer" />
        {/* Knöpfe zusammen rechts (sonst verteilt section-head sie über die Breite) */}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <ExcelButton
            label="Geräteliste"
            onExport={exportExcel}
            title="Geräte mit den gewählten Filtern als Excel-Datei: letzte Prüfung, nächste Fälligkeit und Status"
          />
          {!inVorOrt && (
            <Link className="btn ghost" to="import" title="Geräte aus einer Excel- oder CSV-Liste übernehmen — auch die Geräteliste lässt sich wieder einlesen">
              <FileUp className="i" aria-hidden /> Geräte importieren
            </Link>
          )}
          <button className="btn" onClick={() => setEditing('new')}>
            ＋ Gerät anlegen
          </button>
        </div>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Ortsveränderliche elektrische Betriebsmittel mit Prüffristen-Ampel —
        sortiert nach Fälligkeit.
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Suchen
            <input type="search" value={suche} onChange={(e) => setSuche(e.target.value)} placeholder="Gerät, Etikett oder Kunde" />
          </label>
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Kunde/Standort
            <select value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Alle Kunden</option>
              {(custState.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 160, marginBottom: 0 }}>
            Fälligkeit
            <select value={due} onChange={(e) => setDue(e.target.value as '' | GeraeteStand)}>
              <option value="">Alle</option>
              <option value="failed">Nicht bestanden</option>
              <option value="overdue">Überfällig</option>
              <option value="soon">Bald fällig</option>
              <option value="ok">Frist ok</option>
              <option value="none">Ungeprüft</option>
            </select>
          </label>
        </div>
      </div>

      <LadeHinweis state={custState} text="Die Kunden ließen sich gerade nicht laden. In der Liste steht dort „—“, die Zuordnung bleibt erhalten." />
      <LoadGuard state={devState}>
        {({ devices: allDevices, letzte }) => {
          const custNames = nameMap(custState.data ?? []);
          const devices = filterByDue(allDevices, due, letzte).filter((d) => gesucht(d, custNames));
          return devices.length === 0 ? (
            <div className="card empty">{suche.trim() ? `Kein Gerät gefunden für „${suche.trim()}“.` : 'Keine Geräte mit den gewählten Filtern.'}</div>
          ) : (
            <>
              <p className="muted small">{devices.length === 1 ? '1 Gerät' : `${devices.length} Geräte`}</p>
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Gerät</th>
                      <th>QR/Etikett</th>
                      <th>Schutzklasse</th>
                      <th>Kunde/Standort</th>
                      <th>Nächste Prüfung</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {devices.map((d) => (
                      <tr key={d.id}>
                        <td>
                          <Link to={d.id}>{d.name}</Link>
                          {d.device_type && (
                            <div className="muted small">{d.device_type}</div>
                          )}
                        </td>
                        <td className="mono small muted">{d.qr_code ?? '—'}</td>
                        <td className="muted">{skLabel(d.protection_class)}</td>
                        <td className="wrap muted">
                          {d.customer_id ? (custNames.get(d.customer_id) ?? '—') : '—'}
                        </td>
                        <td>{d.next_due_date ? fmtDate(d.next_due_date) : '—'}</td>
                        <td>
                          {d.retired ? (
                            <span className="badge">ausgesondert</span>
                          ) : (
                            <DueBadge status={geraeteStand(d.next_due_date, letzte.get(d.id)?.result)} />
                          )}
                        </td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => setEditing(d)}>
                              Bearbeiten
                            </button>
                            <button className="btn ghost small" onClick={() => onDelete(d)}>
                              {d.retired ? 'Wieder in Betrieb' : 'Aussondern'}
                            </button>
                          </span>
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

      {editing && org && (
        <DeviceDialog
          client={client}
          orgId={org.org.id}
          land={org.org.land}
          customers={custState.data ?? []}
          device={editing}
          onClose={() => setEditing(null)}
          onSaved={() => devState.reload()}
        />
      )}
    </>
  );
}
