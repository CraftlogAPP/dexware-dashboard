import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { FormDialog, Modal, orNull, s, type FormValues } from '../../components/form';
import type { Versuch } from '../../lib/einmal';
import { fmtDateTime, gpsLabel } from '../../lib/format';
import {
  fetchDefects,
  fetchGates,
  fetchInspectionMeta,
  fetchInspections,
  fetchSite,
  saveGate,
  type InspMeta,
} from '../api';
import { DefectStatusBadge, InspectionBadge, SeverityBadge } from '../badges';
import { checklistSummary, gateNameMap, buildLabel } from '../labels';
import { SiteDialog } from '../dialogs';
import { gateText, mitGrenzText, unitGate, zeigeGrenzFehler } from '../../pruefen/pro';
import { TOREDEX_VOR_ORT } from '../vorOrt';
import {
  GATE_DRIVE_TYPES,
  GATE_CATEGORIES,
  type Defect,
  type Gate,
  type Inspection,
  type Site,
} from '../types';
import { TOREDEX_EXPORT } from '../exportLists';
import { dueOverview } from '../../lib/pruefExport';
import { gesperrteEinheiten, maengelReihenfolge } from '../../pruefen/ortsStand';
import { Doppelt, EinheitStatus, Ergebnis, NaechstePruefung, OffeneAnzahl, PruefstandKarte } from '../../pruefen/DashListen';

interface Data {
  site: Site | null;
  gates: Gate[];
  inspections: Inspection[];
  meta: InspMeta[];
  defects: Defect[];
}

export function SiteDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Orte und Einheiten anlegen/ändern dürfen Inhaber und Verwalter (RLS über user_manager_org_ids, seit
  // NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); Pro holen nur der Inhaber — Verwalter lesen „Pro bucht der Inhaber“
  const verwaltet = isOwnerOrAdmin(org?.role);
  const inhaber = org?.role === 'owner';
  const [editingGate, setEditingGate] = useState<
    Gate | 'new' | null
  >(null);
  const [editingSite, setEditingSite] = useState(false);
  // Gratis-Grenze wie in der App (2 Tore im Bestand, stillgelegte zählen nicht); Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
  const [gate, setGate] = useState(false);
  const [checking, setChecking] = useState(false);

  async function onAddGate() {
    if (checking) return;
    setChecking(true);
    try {
      if ((await unitGate(client, TOREDEX_VOR_ORT)).allowed) setEditingGate('new');
      else setGate(true);
    } catch (e) {
      zeigeGrenzFehler(e);
    } finally {
      setChecking(false);
    }
  }

  const state = useAsync<Data>(async () => {
    const [site, gates, inspections, meta, defects] = await Promise.all([
      fetchSite(client, id!),
      fetchGates(client, id),
      fetchInspections(client, { siteId: id, limit: 300 }),
      // jüngste Prüfung je Einheit und Art vollständig (die Liste oben endet bei 300): für „Nächste Prüfung“
      fetchInspectionMeta(client),
      fetchDefects(client, { siteId: id }), // alle: Ein alter offener Mangel darf in Zahl und Sperre nicht fehlen
    ]);
    return { site, gates, inspections, meta, defects };
  }, [client, id]);

  async function onSaveGate(v: FormValues, versuch: Versuch) {
    if (!org || !id) throw new Error('Kein Betrieb geladen');
    // Wieder in Betrieb nehmen zählt wie Anlegen (in der App genauso).
    const backInUse = editingGate !== 'new' && editingGate?.retired === true && v.retired !== true;
    // Neu anlegen zählt wie Wieder-in-Betrieb-Nehmen — beim Speichern erneut geprüft (Dialog lange offen, zweiter Tab),
    // seit NACHTRAG-PAYWALL-2026-11-25 lehnt auch der Server ab (dann derselbe Hinweis).
    const isNew = editingGate === 'new' && v.retired !== true;
    const grenze = async () => {
      if (!(await unitGate(client, TOREDEX_VOR_ORT)).allowed) throw new Error(gateText(TOREDEX_VOR_ORT, inhaber));
    };
    if (backInUse) await grenze();
    await mitGrenzText(
      saveGate(
        client,
        org.org.id,
        {
          site_id: id,
          name: s(v.name),
          category: s(v.category),
          drive_type: s(v.drive_type),
          manufacturer: orNull(v.manufacturer),
          build_year: orNull(v.build_year),
          dimensions: orNull(v.dimensions),
          serial_no: orNull(v.serial_no),
          notes: orNull(v.notes),
          retired: v.retired === true,
        },
        editingGate === 'new' ? undefined : (editingGate ?? undefined),
        versuch,
        isNew ? grenze : undefined,
      ),
      gateText(TOREDEX_VOR_ORT, inhaber),
    );
    state.reload();
  }

  return (
    <LoadGuard state={state}>
      {({ site, gates, inspections, meta, defects }) => {
        if (!site) {
          return <div className="error-box">Objekt nicht gefunden.</div>;
        }
        const gateNames = gateNameMap(gates);
        const openDefects = defects.filter((d) => d.status === 'open');
        // dieselbe Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“
        const stand = dueOverview(TOREDEX_EXPORT, { org: org?.org, sites: [site], units: gates, inspections: meta, openDefects });
        const jeEinheit = new Map(stand.rows.map((r) => [r.id, r]));
        const gesperrt = gesperrteEinheiten(TOREDEX_VOR_ORT, openDefects);
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../objekte">← Alle Objekte</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <h1 style={{ marginBottom: 0 }}>{site.name}</h1>
                {verwaltet && (
                  <button
                    className="btn ghost small"
                    onClick={() => setEditingSite(true)}
                  >
                    Objekt bearbeiten
                  </button>
                )}
              </div>
              <StatusBadge active={site.active} inaktiv="stillgelegt" />
            </div>
            <p className="muted">{site.address}</p>

            {editingSite && (
              <SiteDialog
                site={site}
                onClose={() => setEditingSite(false)}
                onSaved={() => {
                  setEditingSite(false);
                  state.reload();
                }}
              />
            )}

            <div className="kpi-grid">
              <PruefstandKarte cfg={TOREDEX_VOR_ORT} due={stand} ort={site} />
              <div className="card">
                <div className="kpi-label">Betreiber / Auftraggeber</div>
                <div>{site.operator_name ?? '—'}</div>
                <div className="muted small">{site.operator_contact ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Position</div>
                <div className="mono small">{gpsLabel(site.lat, site.lng, null)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Offene Mängel</div>
                <OffeneAnzahl zahl={openDefects.length} mangel={stand.mangel.ort.get(site.id)} />
              </div>
              <div className="card">
                <div className="kpi-label">Notizen</div>
                <div className="small">{site.notes ?? '—'}</div>
              </div>
            </div>

            <div className="section-head">
              <h2>Tore ({gates.length})</h2>
              {verwaltet && (
                <button className="btn small" onClick={() => void onAddGate()} disabled={checking}>
                  ＋ Tor anlegen
                </button>
              )}
            </div>
            {gates.length === 0 ? (
              <div className="card empty">Noch keine Tore erfasst.</div>
            ) : (
              <div className="table-wrap pruef-einheiten">
                <table>
                  <thead>
                    <tr>
                      <th>Tor</th>
                      <th>Torart / Antrieb</th>
                      <th>Hersteller / Baujahr</th>
                      <th>Nächste Prüfung</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {gates.map((e) => (
                      <tr key={e.id}>
                        <td>{e.name}</td>
                        <td className="wrap muted eng">
                          <Doppelt oben={e.category} unten={e.drive_type} />
                        </td>
                        <td className="wrap muted eng">
                          <Doppelt oben={e.manufacturer} unten={buildLabel(e.build_year, e.dimensions)} />
                        </td>
                        <td>
                          <NaechstePruefung zeile={jeEinheit.get(e.id)} />
                        </td>
                        <td>
                          <EinheitStatus cfg={TOREDEX_VOR_ORT} weg={e.retired} wegText="stillgelegt" gesperrt={gesperrt.has(e.id)} mangel={stand.mangel.einheit.get(e.id)} />
                        </td>
                        <td>
                          {verwaltet && (
                            <button className="btn ghost small" onClick={() => setEditingGate(e)}>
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

            {gate && (
              <Modal title="Mehr Tore mit Pro" onClose={() => setGate(false)} dirty={false}>
                <p>{gateText(TOREDEX_VOR_ORT, inhaber)}</p>
                <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
                  {inhaber && (
                    <Link className="btn ghost" to="../abo">
                      Abo ansehen
                    </Link>
                  )}
                  <button type="button" className="btn" onClick={() => setGate(false)}>
                    Verstanden
                  </button>
                </div>
              </Modal>
            )}

            {editingGate && (
              <FormDialog
                title={
                  editingGate === 'new'
                    ? 'Tor anlegen'
                    : `${editingGate.name} bearbeiten`
                }
                onClose={() => setEditingGate(null)}
                onSave={onSaveGate}
                fields={[
                  { key: 'name', label: 'Bezeichnung', required: true, placeholder: 'z. B. T-03 — Halle West' },
                  {
                    key: 'category',
                    label: 'Torart',
                    kind: 'select',
                    required: true,
                    options: GATE_CATEGORIES.map((c) => ({ value: c, label: c })),
                  },
                  {
                    key: 'drive_type',
                    label: 'Antrieb',
                    kind: 'select',
                    required: true,
                    options: GATE_DRIVE_TYPES.map((b) => ({ value: b, label: b })),
                  },
                  { key: 'manufacturer', label: 'Hersteller' },
                  { key: 'build_year', label: 'Baujahr (Typenschild)', placeholder: 'z. B. 2015' },
                  { key: 'dimensions', label: 'Maße B × H (m)', placeholder: 'z. B. 4 × 4,5' },
                  { key: 'serial_no', label: 'Serien-/Identnummer (Typenschild)' },
                  { key: 'notes', label: 'Notizen', kind: 'textarea' },
                  { key: 'retired', label: 'Stillgelegt (ausgebaut/ersetzt)', kind: 'checkbox' },
                ]}
                initial={
                  editingGate === 'new'
                    ? { category: 'Sectionaltor', drive_type: 'Kraftbetätigt' }
                    : {
                        name: editingGate.name,
                        category: editingGate.category,
                        drive_type: editingGate.drive_type,
                        manufacturer: editingGate.manufacturer ?? '',
                        build_year: editingGate.build_year ?? '',
                        dimensions: editingGate.dimensions ?? '',
                        serial_no: editingGate.serial_no ?? '',
                        notes: editingGate.notes ?? '',
                        retired: editingGate.retired,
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
                        <th>Tor</th>
                        <th>Einstufung</th>
                        <th className="st">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...defects].sort(maengelReihenfolge(TOREDEX_VOR_ORT.severities)).map((d) => (
                        <tr key={d.id}>
                          <td>{fmtDateTime(d.created_at)}</td>
                          <td className="wrap">{d.title}</td>
                          <td className="muted">
                            {gateNames.get(d.gate_id) ?? 'Tor'}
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
              <h2>Prüf-Historie ({inspections.length})</h2>
              <Link className="btn small" to={`../bericht?objekt=${site.id}`}>
                <FileDown className="i" aria-hidden /> Prüfprotokoll-PDF erstellen
              </Link>
            </div>

            {inspections.length === 0 ? (
              <div className="card empty">
                Für dieses Objekt ist noch keine Prüfung dokumentiert.
              </div>
            ) : (
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Tor</th>
                      <th>Prüfart</th>
                      <th className="st">Ergebnis</th>
                      <th>GPS</th>
                      <th>Geprüft von</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inspections.map((i) => (
                      <tr key={i.id}>
                        <td>
                          <Link to={`../pruefungen/${i.id}`}>
                            {fmtDateTime(i.started_at)}
                          </Link>
                        </td>
                        <td className="muted">
                          {gateNames.get(i.gate_id) ?? '—'}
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
