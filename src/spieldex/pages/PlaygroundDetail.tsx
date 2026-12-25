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
  fetchDefects,
  fetchEquipment,
  fetchInspectionMeta,
  fetchInspections,
  fetchPlayground,
  saveEquipment,
  type InspMeta,
} from '../api';
import { DefectStatusBadge, InspectionBadge, SeverityBadge } from '../badges';
import { checklistSummary, equipmentNameMap } from '../labels';
import { PlaygroundDialog } from '../dialogs';
import type { Defect, Equipment, Inspection, Playground } from '../types';
import { SPIELDEX_VOR_ORT } from '../vorOrt';
import { SPIELDEX_EXPORT } from '../exportLists';
import { dueOverview } from '../../lib/pruefExport';
import { gesperrteEinheiten, maengelReihenfolge } from '../../pruefen/ortsStand';
import { EinheitStatus, Ergebnis, OffeneAnzahl, PruefstandKarte } from '../../pruefen/DashListen';

interface Data {
  playground: Playground | null;
  equipment: Equipment[];
  inspections: Inspection[];
  meta: InspMeta[];
  defects: Defect[];
}

export function PlaygroundDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Orte und Einheiten anlegen/ändern dürfen Inhaber und Verwalter (RLS über user_manager_org_ids, seit
  // NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); Pro holen nur der Inhaber
  const verwaltet = isOwnerOrAdmin(org?.role);
  const [editingEq, setEditingEq] = useState<Equipment | 'new' | null>(null);
  const [editingPg, setEditingPg] = useState(false);

  const state = useAsync<Data>(async () => {
    const [playground, equipment, inspections, meta, defects] = await Promise.all([
      fetchPlayground(client, id!),
      fetchEquipment(client, id),
      fetchInspections(client, { playgroundId: id, limit: 300 }),
      // jüngste Prüfung je Einheit und Art vollständig (die Liste oben endet bei 300): für „Nächste Prüfung“
      fetchInspectionMeta(client),
      fetchDefects(client, { playgroundId: id }), // alle: Ein alter offener Mangel darf in Zahl und Sperre nicht fehlen
    ]);
    return { playground, equipment, inspections, meta, defects };
  }, [client, id]);

  async function onSaveEq(v: FormValues, versuch: Versuch) {
    if (!org || !id) throw new Error('Kein Betrieb geladen');
    await saveEquipment(
      client,
      org.org.id,
      {
        playground_id: id,
        name: s(v.name),
        category: s(v.category),
        manufacturer: orNull(v.manufacturer),
        install_year: orNull(v.install_year),
        notes: orNull(v.notes),
        retired: v.retired === true,
      },
      editingEq === 'new' ? undefined : (editingEq ?? undefined),
      versuch,
    );
    state.reload();
  }

  return (
    <LoadGuard state={state}>
      {({ playground, equipment, inspections, meta, defects }) => {
        if (!playground) {
          return <div className="error-box">Spielplatz nicht gefunden.</div>;
        }
        const eqNames = equipmentNameMap(equipment);
        const openDefects = defects.filter((d) => d.status === 'open');
        // dieselbe Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“
        const stand = dueOverview(SPIELDEX_EXPORT, { org: org?.org, sites: [playground], units: [], inspections: meta, openDefects });
        const gesperrt = gesperrteEinheiten(SPIELDEX_VOR_ORT, openDefects);
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../spielplaetze">← Alle Spielplätze</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <h1 style={{ marginBottom: 0 }}>{playground.name}</h1>
                {verwaltet && (
                  <button className="btn ghost small" onClick={() => setEditingPg(true)}>
                    Bearbeiten
                  </button>
                )}
              </div>
              <StatusBadge active={playground.active} inaktiv="stillgelegt" />
            </div>
            <p className="muted">{playground.address}</p>

            {editingPg && (
              <PlaygroundDialog
                playground={playground}
                onClose={() => setEditingPg(false)}
                onSaved={() => {
                  setEditingPg(false);
                  state.reload();
                }}
              />
            )}

            <div className="kpi-grid">
              <PruefstandKarte cfg={SPIELDEX_VOR_ORT} due={stand} ort={playground} />
              <div className="card">
                <div className="kpi-label">Betreiber / Auftraggeber</div>
                <div>{playground.operator_name ?? '—'}</div>
                <div className="muted small">{playground.operator_contact ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Standort</div>
                <div className="mono small">
                  {gpsLabel(playground.lat, playground.lng, null)}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">Offene Mängel</div>
                <OffeneAnzahl zahl={openDefects.length} mangel={stand.mangel.ort.get(playground.id)} />
              </div>
              <div className="card">
                <div className="kpi-label">Notizen</div>
                <div className="small">{playground.notes ?? '—'}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>Geräte-Inventar ({equipment.length})</h2>
              {verwaltet && (
                <button className="btn small" onClick={() => setEditingEq('new')}>
                  ＋ Gerät anlegen
                </button>
              )}
            </div>
            {equipment.length === 0 ? (
              <div className="card empty">Noch keine Spielgeräte erfasst.</div>
            ) : (
              <div className="table-wrap pruef-einheiten">
                <table>
                  <thead>
                    <tr>
                      <th>Gerät</th>
                      <th>Kategorie</th>
                      <th>Hersteller</th>
                      <th>Baujahr</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {equipment.map((e) => (
                      <tr key={e.id}>
                        <td>{e.name}</td>
                        <td className="muted">{e.category}</td>
                        <td className="muted">{e.manufacturer ?? '—'}</td>
                        <td className="muted">{e.install_year ?? '—'}</td>
                        <td>
                          <EinheitStatus cfg={SPIELDEX_VOR_ORT} weg={e.retired} wegText="abgebaut" gesperrt={gesperrt.has(e.id)} mangel={stand.mangel.einheit.get(e.id)} ortOffen={stand.mangel.ort.get(playground.id)?.alt} />
                        </td>
                        <td>
                          {verwaltet && (
                            <button
                              className="btn ghost small"
                              onClick={() => setEditingEq(e)}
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

            {editingEq && (
              <FormDialog
                title={
                  editingEq === 'new'
                    ? 'Spielgerät anlegen'
                    : `${editingEq.name} bearbeiten`
                }
                onClose={() => setEditingEq(null)}
                onSave={onSaveEq}
                fields={[
                  { key: 'name', label: 'Gerät', required: true, placeholder: 'z. B. Schaukel Nest' },
                  { key: 'category', label: 'Kategorie', required: true, placeholder: 'z. B. Schaukel, Rutsche, Klettergerüst' },
                  { key: 'manufacturer', label: 'Hersteller' },
                  { key: 'install_year', label: 'Baujahr / Aufstelljahr', placeholder: 'z. B. 2018' },
                  { key: 'notes', label: 'Notizen', kind: 'textarea' },
                  { key: 'retired', label: 'Abgebaut (außer Betrieb)', kind: 'checkbox' },
                ]}
                initial={
                  editingEq === 'new'
                    ? {}
                    : {
                        name: editingEq.name,
                        category: editingEq.category,
                        manufacturer: editingEq.manufacturer ?? '',
                        install_year: editingEq.install_year ?? '',
                        notes: editingEq.notes ?? '',
                        retired: editingEq.retired,
                      }
                }
              />
            )}

            {defects.length > 0 && (
              <>
                <div className="section-head">
                  <h2>Mängel ({defects.length})</h2>
                  <Link to="../maengel" className="small">
                    Alle Mängel →
                  </Link>
                </div>
                <div className="table-wrap pruef-maengel">
                  <table>
                    <thead>
                      <tr>
                        <th>Gemeldet</th>
                        <th className="titel">Mangel</th>
                        <th>Ort / Gerät</th>
                        <th>Schweregrad</th>
                        <th className="st">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...defects].sort(maengelReihenfolge(SPIELDEX_VOR_ORT.severities)).map((d) => (
                        <tr key={d.id}>
                          <td>{fmtDateTime(d.created_at)}</td>
                          <td className="wrap">{d.title}</td>
                          <td className="muted">
                            {d.equipment_id
                              ? (eqNames.get(d.equipment_id) ?? 'Gerät')
                              : 'Fläche allgemein'}
                          </td>
                          <td>
                            <SeverityBadge severity={d.severity} />
                          </td>
                          <td>
                            <DefectStatusBadge status={d.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div className="section-head">
              <h2>Kontroll-Historie ({inspections.length})</h2>
              <Link className="btn small" to={`../bericht?spielplatz=${playground.id}`}>
                <FileDown className="i" aria-hidden /> Kontrollbuch-PDF erstellen
              </Link>
            </div>

            {inspections.length === 0 ? (
              <div className="card empty">
                Für diesen Spielplatz ist noch keine Kontrolle dokumentiert.
              </div>
            ) : (
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Kontrollart</th>
                      <th className="st">Ergebnis</th>
                      <th>GPS</th>
                      <th>Kontrolliert von</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={`../kontrollen/${i.id}`}>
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
