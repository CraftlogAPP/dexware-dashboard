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
  fetchExtinguishers,
  fetchInspectionMeta,
  fetchInspections,
  fetchSite,
  saveExtinguisher,
  type InspMeta,
} from '../api';
import { DefectStatusBadge, InspectionBadge, SeverityBadge } from '../badges';
import { checklistSummary, extinguisherNameMap, fillingLabel } from '../labels';
import { SiteDialog } from '../dialogs';
import { gateText, mitGrenzText, unitGate, zeigeGrenzFehler } from '../../pruefen/pro';
import { FEUERDEX_VOR_ORT } from '../vorOrt';
import {
  EXTINGUISHER_BUILD_TYPES,
  EXTINGUISHER_CATEGORIES,
  type Defect,
  type Extinguisher,
  type Inspection,
  type Site,
} from '../types';
import { FEUERDEX_EXPORT } from '../exportLists';
import { dueOverview } from '../../lib/pruefExport';
import { gesperrteEinheiten, maengelReihenfolge } from '../../pruefen/ortsStand';
import { Doppelt, EinheitStatus, Ergebnis, NaechstePruefung, OffeneAnzahl, PruefstandKarte } from '../../pruefen/DashListen';

interface Data {
  site: Site | null;
  extinguishers: Extinguisher[];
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
  const [editingExtinguisher, setEditingExtinguisher] = useState<
    Extinguisher | 'new' | null
  >(null);
  const [editingSite, setEditingSite] = useState(false);
  // Gratis-Grenze wie in der App (2 Feuerlöscher im Bestand, ausgesonderte zählen nicht); Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
  const [gate, setGate] = useState(false);
  const [checking, setChecking] = useState(false);

  async function onAddExtinguisher() {
    if (checking) return;
    setChecking(true);
    try {
      if ((await unitGate(client, FEUERDEX_VOR_ORT)).allowed) setEditingExtinguisher('new');
      else setGate(true);
    } catch (e) {
      zeigeGrenzFehler(e);
    } finally {
      setChecking(false);
    }
  }

  const state = useAsync<Data>(async () => {
    const [site, extinguishers, inspections, meta, defects] = await Promise.all([
      fetchSite(client, id!),
      fetchExtinguishers(client, id),
      fetchInspections(client, { siteId: id, limit: 300 }),
      // jüngste Prüfung je Einheit und Art vollständig (die Liste oben endet bei 300): für „Nächste Prüfung“
      fetchInspectionMeta(client),
      fetchDefects(client, { siteId: id }), // alle: Ein alter offener Mangel darf in Zahl und Sperre nicht fehlen
    ]);
    return { site, extinguishers, inspections, meta, defects };
  }, [client, id]);

  async function onSaveExtinguisher(v: FormValues, versuch: Versuch) {
    if (!org || !id) throw new Error('Kein Betrieb geladen');
    // Wieder in Betrieb nehmen zählt wie Anlegen (in der App genauso).
    const backInUse = editingExtinguisher !== 'new' && editingExtinguisher?.retired === true && v.retired !== true;
    // Neu anlegen zählt wie Wieder-in-Betrieb-Nehmen — beim Speichern erneut geprüft (Dialog lange offen, zweiter Tab),
    // seit NACHTRAG-PAYWALL-2026-11-25 lehnt auch der Server ab (dann derselbe Hinweis).
    const isNew = editingExtinguisher === 'new' && v.retired !== true;
    const grenze = async () => {
      if (!(await unitGate(client, FEUERDEX_VOR_ORT)).allowed) throw new Error(gateText(FEUERDEX_VOR_ORT, inhaber));
    };
    if (backInUse) await grenze();
    await mitGrenzText(
      saveExtinguisher(
        client,
        org.org.id,
        {
          site_id: id,
          name: s(v.name),
          category: s(v.category),
          build_type: s(v.build_type),
          manufacturer: orNull(v.manufacturer),
          purchase_year: orNull(v.purchase_year),
          filling_kg: orNull(v.filling_kg),
          rating_le: orNull(v.rating_le),
          notes: orNull(v.notes),
          retired: v.retired === true,
        },
        editingExtinguisher === 'new' ? undefined : (editingExtinguisher ?? undefined),
        versuch,
        isNew ? grenze : undefined,
      ),
      gateText(FEUERDEX_VOR_ORT, inhaber),
    );
    state.reload();
  }

  return (
    <LoadGuard state={state}>
      {({ site, extinguishers, inspections, meta, defects }) => {
        if (!site) {
          return <div className="error-box">Standort nicht gefunden.</div>;
        }
        const extinguisherNames = extinguisherNameMap(extinguishers);
        const openDefects = defects.filter((d) => d.status === 'open');
        // dieselbe Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“
        const stand = dueOverview(FEUERDEX_EXPORT, { org: org?.org, sites: [site], units: extinguishers, inspections: meta, openDefects });
        const jeEinheit = new Map(stand.rows.map((r) => [r.id, r]));
        const gesperrt = gesperrteEinheiten(FEUERDEX_VOR_ORT, openDefects);
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../standorte">← Alle Standorte</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <h1 style={{ marginBottom: 0 }}>{site.name}</h1>
                {verwaltet && (
                  <button
                    className="btn ghost small"
                    onClick={() => setEditingSite(true)}
                  >
                    Standort bearbeiten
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
              <PruefstandKarte cfg={FEUERDEX_VOR_ORT} due={stand} ort={site} />
              <div className="card">
                <div className="kpi-label">Betreiber / Auftraggeber</div>
                <div>{site.operator_name ?? '—'}</div>
                <div className="muted small">{site.operator_contact ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">Standort</div>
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
              <h2>Feuerlöscher ({extinguishers.length})</h2>
              {verwaltet && (
                <button className="btn small" onClick={() => void onAddExtinguisher()} disabled={checking}>
                  ＋ Feuerlöscher anlegen
                </button>
              )}
            </div>
            {extinguishers.length === 0 ? (
              <div className="card empty">Noch keine Feuerlöscher erfasst.</div>
            ) : (
              <div className="table-wrap pruef-einheiten">
                <table>
                  <thead>
                    <tr>
                      <th>Feuerlöscher</th>
                      <th>Löschmittel / Bauart</th>
                      <th>Hersteller / Füllmenge</th>
                      <th>Nächste Prüfung</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {extinguishers.map((e) => (
                      <tr key={e.id}>
                        <td>{e.name}</td>
                        <td className="wrap muted eng">
                          <Doppelt oben={e.category} unten={e.build_type} />
                        </td>
                        <td className="wrap muted eng">
                          <Doppelt oben={e.manufacturer} unten={fillingLabel(e.filling_kg, e.rating_le)} />
                        </td>
                        <td>
                          <NaechstePruefung zeile={jeEinheit.get(e.id)} />
                        </td>
                        <td>
                          <EinheitStatus cfg={FEUERDEX_VOR_ORT} weg={e.retired} wegText="ausgesondert" gesperrt={gesperrt.has(e.id)} mangel={stand.mangel.einheit.get(e.id)} />
                        </td>
                        <td>
                          {verwaltet && (
                            <button className="btn ghost small" onClick={() => setEditingExtinguisher(e)}>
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
              <Modal title="Mehr Feuerlöscher mit Pro" onClose={() => setGate(false)} dirty={false}>
                <p>{gateText(FEUERDEX_VOR_ORT, inhaber)}</p>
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

            {editingExtinguisher && (
              <FormDialog
                title={
                  editingExtinguisher === 'new'
                    ? 'Feuerlöscher anlegen'
                    : `${editingExtinguisher.name} bearbeiten`
                }
                onClose={() => setEditingExtinguisher(null)}
                onSave={onSaveExtinguisher}
                fields={[
                  { key: 'name', label: 'Bezeichnung', required: true, placeholder: 'z. B. F-003' },
                  {
                    key: 'category',
                    label: 'Löschmittel',
                    kind: 'select',
                    required: true,
                    options: EXTINGUISHER_CATEGORIES.map((c) => ({ value: c, label: c })),
                  },
                  {
                    key: 'build_type',
                    label: 'Bauart',
                    kind: 'select',
                    required: true,
                    options: EXTINGUISHER_BUILD_TYPES.map((b) => ({ value: b, label: b })),
                  },
                  { key: 'manufacturer', label: 'Hersteller' },
                  { key: 'purchase_year', label: 'Baujahr (Typenschild)', placeholder: 'z. B. 2020' },
                  { key: 'filling_kg', label: 'Füllmenge (kg bzw. l)', placeholder: 'z. B. 6' },
                  { key: 'rating_le', label: 'Löschmitteleinheiten (LE)', placeholder: 'z. B. 10' },
                  { key: 'notes', label: 'Notizen', kind: 'textarea' },
                  { key: 'retired', label: 'Ausgesondert (entsorgt/ersetzt)', kind: 'checkbox' },
                ]}
                initial={
                  editingExtinguisher === 'new'
                    ? { category: 'Pulver (ABC)', build_type: 'Dauerdrucklöscher' }
                    : {
                        name: editingExtinguisher.name,
                        category: editingExtinguisher.category,
                        build_type: editingExtinguisher.build_type,
                        manufacturer: editingExtinguisher.manufacturer ?? '',
                        purchase_year: editingExtinguisher.purchase_year ?? '',
                        filling_kg: editingExtinguisher.filling_kg ?? '',
                        rating_le: editingExtinguisher.rating_le ?? '',
                        notes: editingExtinguisher.notes ?? '',
                        retired: editingExtinguisher.retired,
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
                        <th>Feuerlöscher</th>
                        <th>Einstufung</th>
                        <th className="st">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...defects].sort(maengelReihenfolge(FEUERDEX_VOR_ORT.severities)).map((d) => (
                        <tr key={d.id}>
                          <td>{fmtDateTime(d.created_at)}</td>
                          <td className="wrap">{d.title}</td>
                          <td className="muted">
                            {extinguisherNames.get(d.extinguisher_id) ?? 'Feuerlöscher'}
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
              <Link className="btn small" to={`../bericht?standort=${site.id}`}>
                <FileDown className="i" aria-hidden /> Prüfbericht-PDF erstellen
              </Link>
            </div>

            {inspections.length === 0 ? (
              <div className="card empty">
                Für diesen Standort ist noch keine Prüfung dokumentiert.
              </div>
            ) : (
              <div className="table-wrap pruef-liste">
                <table>
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Feuerlöscher</th>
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
                          {extinguisherNames.get(i.extinguisher_id) ?? '—'}
                        </td>
                        <td>
                          <InspectionBadge type={i.type} canceled={i.canceled} />
                        </td>
                        <td className="wrap eng">
                          <Ergebnis text={checklistSummary(i.checklist, org?.org.land)} storniert={i.canceled} />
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
