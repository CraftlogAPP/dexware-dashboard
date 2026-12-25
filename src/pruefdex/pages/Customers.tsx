import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, orNull, s, type FormValues } from '../../components/form';
import { festeId, type Versuch } from '../../lib/einmal';
import { useStaende } from '../../lib/useStaende';
import { deleteCustomer, fetchCustomers, fetchDevices, fetchInspectionMeta, saveCustomer, updateCustomer, type InspMeta } from '../api';
import { geraeteStand, lastInspectionByDevice } from '../labels';
import type { Customer, Device } from '../types';

interface Data {
  customers: Customer[];
  devices: Device[];
  /** jüngste gültige Prüfung je Gerät */
  letzte: ReadonlyMap<string, InspMeta>;
}

export function Customers() {
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  const [editing, setEditing] = useState<Customer | 'new' | null>(null);
  const mitStaenden = useStaende<Pick<Customer, 'name' | 'address' | 'contact'>>();

  const state = useAsync<Data>(async () => {
    const [customers, devices, meta] = await Promise.all([
      fetchCustomers(client),
      fetchDevices(client),
      fetchInspectionMeta(client),
    ]);
    return { customers, devices, letzte: lastInspectionByDevice(meta) };
  }, [client]);

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error('Kein Betrieb geladen');
    const input = { name: s(v.name), address: orNull(v.address), contact: orNull(v.contact) };
    if (editing && editing !== 'new') await mitStaenden(editing.id, editing, input, (staende) => updateCustomer(client, editing.id, staende, input));
    else await saveCustomer(client, org.org.id, input, festeId(versuch));
    state.reload();
  }

  async function onDelete(c: Customer) {
    if (
      !window.confirm(
        `Kunde „${c.name}" wirklich löschen? Die zugeordneten Geräte bleiben erhalten, verlieren aber die Kundenzuordnung.`,
      )
    )
      return;
    try {
      await deleteCustomer(client, c.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Kunden / Standorte</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          ＋ Kunde anlegen
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Für wen geprüft wird — mit Gerätebestand und überfälligen Prüfungen.
      </p>

      <LoadGuard state={state}>
        {({ customers, devices, letzte }) =>
          customers.length === 0 ? (
            <div className="card empty">
              Noch keine Kunden. Leg oben mit „＋ Kunde anlegen“ den ersten an — Geräte ordnest du danach dem Kunden zu
              (auch in der PrüfDex-App).
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Kunde/Standort</th>
                    <th>Adresse</th>
                    <th>Kontakt</th>
                    <th>Geräte</th>
                    <th>Überfällig</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => {
                    const devs = devices.filter((d) => d.customer_id === c.id);
                    const stand = devs.map((d) => geraeteStand(d.next_due_date, letzte.get(d.id)?.result));
                    const overdue = stand.filter((x) => x === 'overdue').length;
                    const failed = stand.filter((x) => x === 'failed').length;
                    return (
                      <tr key={c.id}>
                        <td>
                          <Link to={`../geraete?kunde=${c.id}`}>{c.name}</Link>
                          {failed > 0 && (
                            <div style={{ marginTop: 4 }}>
                              <span className="badge red">{failed} nicht bestanden</span>
                            </div>
                          )}
                        </td>
                        <td className="wrap muted">{c.address ?? '—'}</td>
                        <td className="wrap muted">{c.contact ?? '—'}</td>
                        <td>{devs.length}</td>
                        <td>
                          {overdue === 0 ? <span className="muted">—</span> : <span className="badge red">{overdue}</span>}
                        </td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => setEditing(c)}>
                              Bearbeiten
                            </button>
                            <button className="btn ghost small" onClick={() => onDelete(c)}>
                              Löschen
                            </button>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>

      {editing && (
        <FormDialog
          title={editing === 'new' ? 'Kunde anlegen' : `${editing.name} bearbeiten`}
          onClose={() => setEditing(null)}
          onSave={onSave}
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'address', label: 'Adresse' },
            { key: 'contact', label: 'Kontakt', placeholder: 'z. B. Telefon oder E-Mail' },
          ]}
          initial={
            editing === 'new'
              ? {}
              : {
                  name: editing.name,
                  address: editing.address ?? '',
                  contact: editing.contact ?? '',
                }
          }
        />
      )}
    </>
  );
}
