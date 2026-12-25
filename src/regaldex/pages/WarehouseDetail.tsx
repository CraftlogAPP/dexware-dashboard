import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { FormDialog, orNull, s, type FormValues } from '../../components/form';
import type { Versuch } from '../../lib/einmal';
import { fmtDateTime, gpsLabel } from '../../lib/format';
import {
  fetchDamages,
  fetchInspectionMeta,
  fetchInspections,
  fetchRacks,
  fetchWarehouse,
  saveRack,
  type InspMeta,
} from '../api';
import { DamageStatusBadge, InspectionBadge, SeverityBadge } from '../badges';
import { checklistSummary, loadLabel, rackNameMap } from '../labels';
import { WarehouseDialog } from '../dialogs';
import type { Damage, Inspection, Rack, Warehouse } from '../types';
import { REGALDEX_VOR_ORT } from '../vorOrt';
import { REGALDEX_EXPORT } from '../exportLists';
import { dueOverview } from '../../lib/pruefExport';
import { gesperrteEinheiten, maengelReihenfolge } from '../../pruefen/ortsStand';
import { EinheitStatus, Ergebnis, OffeneAnzahl, PruefstandKarte } from '../../pruefen/DashListen';

interface Data {
  warehouse: Warehouse | null;
  racks: Rack[];
  inspections: Inspection[];
  meta: InspMeta[];
  damages: Damage[];
}

export function WarehouseDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Orte und Einheiten anlegen/ändern dürfen Inhaber und Verwalter (RLS über user_manager_org_ids, seit
  // NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); Pro holen nur der Inhaber
  const verwaltet = isOwnerOrAdmin(org?.role);
  const [editingRack, setEditingRack] = useState<Rack | 'new' | null>(null);
  const [editingWh, setEditingWh] = useState(false);

  const state = useAsync<Data>(async () => {
    const [warehouse, racks, inspections, meta, damages] = await Promise.all([
      fetchWarehouse(client, id!),
      fetchRacks(client, id),
      fetchInspections(client, { warehouseId: id, limit: 300 }),
      // jüngste Prüfung je Einheit und Art vollständig (die Liste oben endet bei 300): für „Nächste Prüfung“
      fetchInspectionMeta(client),
      fetchDamages(client, { warehouseId: id }), // alle: Ein alter offener Mangel darf in Zahl und Sperre nicht fehlen
    ]);
    return { warehouse, racks, inspections, meta, damages };
  }, [client, id]);

  async function onSaveRack(v: FormValues, versuch: Versuch) {
    if (!org || !id) throw new Error('Kein Betrieb geladen');
    await saveRack(
      client,
      org.org.id,
      {
        warehouse_id: id,
        name: s(v.name),
        category: s(v.category),
        manufacturer: orNull(v.manufacturer),
        install_year: orNull(v.install_year),
        bay_load_kg: orNull(v.bay_load_kg),
        field_load_kg: orNull(v.field_load_kg),
        notes: orNull(v.notes),
        retired: v.retired === true,
      },
      editingRack === 'new' ? undefined : (editingRack ?? undefined),
      versuch,
    );
    state.reload();
  }

  return (
    <LoadGuard state={state}>
      {({ warehouse, racks, inspections, meta, damages }) => {
        if (!warehouse) {
          return <div className="error-box">Lager nicht gefunden.</div>;
        }
        const rackNames = rackNameMap(racks);
        const openDamages = damages.filter((d) => d.status === 'open');
        // dieselbe Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“
        const stand = dueOverview(REGALDEX_EXPORT, { org: org?.org, sites: [warehouse], units: [], inspections: meta, openDefects: openDamages });
        const gesperrt = gesperrteEinheiten(REGALDEX_VOR_ORT, openDamages);
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../lager">← Alle Lager</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <h1 style={{ marginBottom: 0 }}>{warehouse.name}</h1>
                {verwaltet && (
                  <button className="btn ghost small" onClick={() => setEditingWh(true)}>
                    Lager bearbeiten
                  </button>
                )}
              </div>
              <StatusBadge active={warehouse.active} inaktiv="stillgelegt" />
            </div>
            <p className="muted">{warehouse.address}</p>

            {editingWh && (
              <WarehouseDialog
                warehouse={warehouse}
                onClose={() => setEditingWh(false)}
                onSaved={() => {
                  setEditingWh(false);
                  state.reload();
                }}
              />
            )}

            <div className="kpi-grid">
              <PruefstandKarte cfg={REGALDEX_VOR_ORT} due={stand} ort={warehouse} />
              <div className="card">
                <div className="kpi-label">Betreiber / Auftraggeber</div>
                <div>{warehouse.operator_name ?? '—'}</div>
                <div className="muted small">{warehouse.operator_contact ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Standort</div>
                <div className="mono small">
                  {gpsLabel(warehouse.lat, warehouse.lng, null)}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">Offene Schäden</div>
                <OffeneAnzahl zahl={openDamages.length} mangel={stand.mangel.ort.get(warehouse.id)} />
              </div>
              <div className="card">
                <div className="kpi-label">Notizen</div>
                <div className="small">{warehouse.notes ?? '—'}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>Regal-Inventar ({racks.length})</h2>
              {verwaltet && (
                <button className="btn small" onClick={() => setEditingRack('new')}>
                  ＋ Regalzeile anlegen
                </button>
              )}
            </div>
            {racks.length === 0 ? (
              <div className="card empty">Noch keine Regalzeilen erfasst.</div>
            ) : (
              <div className="table-wrap pruef-einheiten">
                <table>
                  <thead>
                    <tr>
                      <th>Regalzeile</th>
                      <th>Kategorie</th>
                      <th>Hersteller</th>
                      <th>Baujahr</th>
                      <th>Traglasten</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {racks.map((r) => (
                      <tr key={r.id}>
                        <td>{r.name}</td>
                        <td className="muted">{r.category}</td>
                        <td className="muted">{r.manufacturer ?? '—'}</td>
                        <td className="muted">{r.install_year ?? '—'}</td>
                        <td className="muted small">
                          {loadLabel(r.bay_load_kg, r.field_load_kg)}
                        </td>
                        <td>
                          <EinheitStatus cfg={REGALDEX_VOR_ORT} weg={r.retired} wegText="abgebaut" gesperrt={gesperrt.has(r.id)} mangel={stand.mangel.einheit.get(r.id)} ortOffen={stand.mangel.ort.get(warehouse.id)?.alt} />
                        </td>
                        <td>
                          {verwaltet && (
                            <button
                              className="btn ghost small"
                              onClick={() => setEditingRack(r)}
                            >
                              Bearbeiten
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {editingRack && (
              <FormDialog
                title={
                  editingRack === 'new'
                    ? 'Regalzeile anlegen'
                    : `${editingRack.name} bearbeiten`
                }
                onClose={() => setEditingRack(null)}
                onSave={onSaveRack}
                fields={[
                  { key: 'name', label: 'Regalzeile', required: true, placeholder: 'z. B. Zeile A1' },
                  { key: 'category', label: 'Kategorie', required: true, placeholder: 'z. B. Palettenregal, Fachbodenregal' },
                  { key: 'manufacturer', label: 'Hersteller' },
                  { key: 'install_year', label: 'Baujahr / Aufstelljahr', placeholder: 'z. B. 2020' },
                  { key: 'bay_load_kg', label: 'Fachlast (kg)', placeholder: 'z. B. 1000' },
                  { key: 'field_load_kg', label: 'Feldlast (kg)', placeholder: 'z. B. 8000' },
                  { key: 'notes', label: 'Notizen', kind: 'textarea' },
                  { key: 'retired', label: 'Abgebaut (außer Betrieb)', kind: 'checkbox' },
                ]}
                initial={
                  editingRack === 'new'
                    ? {}
                    : {
                        name: editingRack.name,
                        category: editingRack.category,
                        manufacturer: editingRack.manufacturer ?? '',
                        install_year: editingRack.install_year ?? '',
                        bay_load_kg: editingRack.bay_load_kg ?? '',
                        field_load_kg: editingRack.field_load_kg ?? '',
                        notes: editingRack.notes ?? '',
                        retired: editingRack.retired,
                      }
                }
              />
            )}

            {damages.length > 0 && (
              <>
                <div className="section-head">
                  <h2>Schäden ({damages.length})</h2>
                  <Link to="../schaeden" className="small">
                    Alle Schäden →
                  </Link>
                </div>
                <div className="table-wrap pruef-maengel">
                  <table>
                    <thead>
                      <tr>
                        <th>Gemeldet</th>
                        <th className="titel">Schaden</th>
                        <th>Ort / Regalzeile</th>
                        <th>Gefährdung</th>
                        <th className="st">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...damages].sort(maengelReihenfolge(REGALDEX_VOR_ORT.severities)).map((d) => (
                        <tr key={d.id}>
                          <td>{fmtDateTime(d.created_at)}</td>
                          <td className="wrap">{d.title}</td>
                          <td className="muted">
                            {d.rack_id
                              ? (rackNames.get(d.rack_id) ?? 'Regalzeile')
                              : 'Lager allgemein'}
                          </td>
                          <td>
                            <SeverityBadge severity={d.severity} />
                          </td>
                          <td>
                            <DamageStatusBadge status={d.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="section-head">
              <h2>Inspektions-Historie ({inspections.length})</h2>
              <Link className="btn small" to={`../bericht?lager=${warehouse.id}`}>
                <FileDown className="i" aria-hidden /> Prüfbericht-PDF erstellen
              </Link>
            </div>

            {inspections.length === 0 ? (
              <div className="card empty">
                Für dieses Lager ist noch keine Inspektion dokumentiert.
              </div>
            ) : (
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Inspektionsart</th>
                      <th className="st">Ergebnis</th>
                      <th>GPS</th>
                      <th>Kontrolliert von</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={`../inspektionen/${i.id}`}>
                            {fmtDateTime(i.started_at)}
                          </Link>
                        </td>
                        <td>
                          <InspectionBadge type={i.type} canceled={i.canceled} />
                        </td>
                        <td className="wrap eng">
                          <Ergebnis text={checklistSummary(i.checklist)} storniert={i.canceled} />
                        </td>
                        <td className="muted mono small">
                          {gpsLabel(i.lat, i.lng, i.gps_accuracy_m)}
                        </td>
                        <td className="muted">{i.inspector_name ?? '—'}</td>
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
  );
}
