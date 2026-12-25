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
  fetchItems,
  fetchInspectionMeta,
  fetchInspections,
  fetchSite,
  saveItem,
  type InspMeta,
} from '../api';
import { DefectStatusBadge, InspectionBadge, SeverityBadge } from '../badges';
import { checklistSummary, itemNameMap, itemMetaLabel } from '../labels';
import { SiteDialog } from '../dialogs';
import { gateText, mitGrenzText, unitGate, zeigeGrenzFehler } from '../../pruefen/pro';
import { GURTDEX_VOR_ORT } from '../vorOrt';
import { artikelDaten } from '../formRegeln';
import {
  ITEM_CATEGORIES,
  lifespanWarning,
  type Defect,
  type PsaItem,
  type Inspection,
  type Site,
} from '../types';
import { GURTDEX_EXPORT } from '../exportLists';
import { dueOverview } from '../../lib/pruefExport';
import { gesperrteEinheiten, maengelReihenfolge } from '../../pruefen/ortsStand';
import { Doppelt, EinheitStatus, Ergebnis, NaechstePruefung, OffeneAnzahl, PruefstandKarte } from '../../pruefen/DashListen';

interface Data {
  site: Site | null;
  items: PsaItem[];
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
  const [editingItem, setEditingItem] = useState<
    PsaItem | 'new' | null
  >(null);
  const [editingSite, setEditingSite] = useState(false);
  // Gratis-Grenze wie in der App (2 PSA-Artikel im Bestand, ausgesonderte zählen nicht); Pro laut Server; unklar → letzter sicherer Stand, sonst „gleich nochmal“.
  const [gate, setGate] = useState(false);
  const [checking, setChecking] = useState(false);

  async function onAddItem() {
    if (checking) return;
    setChecking(true);
    try {
      if ((await unitGate(client, GURTDEX_VOR_ORT)).allowed) setEditingItem('new');
      else setGate(true);
    } catch (e) {
      zeigeGrenzFehler(e);
    } finally {
      setChecking(false);
    }
  }

  const state = useAsync<Data>(async () => {
    const [site, items, inspections, meta, defects] = await Promise.all([
      fetchSite(client, id!),
      fetchItems(client, id),
      fetchInspections(client, { siteId: id, limit: 300 }),
      // jüngste Prüfung je Einheit und Art vollständig (die Liste oben endet bei 300): für „Nächste Prüfung“
      fetchInspectionMeta(client),
      fetchDefects(client, { siteId: id }), // alle: Ein alter offener Mangel darf in Zahl und Sperre nicht fehlen
    ]);
    return { site, items, inspections, meta, defects };
  }, [client, id]);

  async function onSaveItem(v: FormValues, versuch: Versuch) {
    if (!org || !id) throw new Error('Kein Betrieb geladen');
    // Wieder in Betrieb nehmen zählt wie Anlegen (in der App genauso).
    const backInUse = editingItem !== 'new' && editingItem?.retired === true && v.retired !== true;
    // Neu anlegen zählt wie Wieder-in-Betrieb-Nehmen — beim Speichern erneut geprüft (Dialog lange offen, zweiter Tab),
    // seit NACHTRAG-PAYWALL-2026-11-25 lehnt auch der Server ab (dann derselbe Hinweis).
    const daten = artikelDaten(v);
    const isNew = editingItem === 'new' && v.retired !== true;
    const grenze = async () => {
      if (!(await unitGate(client, GURTDEX_VOR_ORT)).allowed) throw new Error(gateText(GURTDEX_VOR_ORT, inhaber));
    };
    if (backInUse) await grenze();
    await mitGrenzText(
      saveItem(
        client,
        org.org.id,
        {
          site_id: id,
          name: s(v.name),
          category: s(v.category),
          manufacturer: orNull(v.manufacturer),
          model: orNull(v.model),
          serial_no: orNull(v.serial_no),
          // wie die App: Monate als „JJJJ-MM“, Gebrauchsdauer als ganze Jahre — sonst klare Meldung statt stiller Lücke
          ...daten,
          wearer_name: orNull(v.wearer_name),
          notes: orNull(v.notes),
          retired: v.retired === true,
        },
        editingItem === 'new' ? undefined : (editingItem ?? undefined),
        versuch,
        isNew ? grenze : undefined,
      ),
      gateText(GURTDEX_VOR_ORT, inhaber),
    );
    state.reload();
  }

  return (
    <LoadGuard state={state}>
      {({ site, items, inspections, meta, defects }) => {
        if (!site) {
          return <div className="error-box">Standort nicht gefunden.</div>;
        }
        const itemNames = itemNameMap(items);
        const openDefects = defects.filter((d) => d.status === 'open');
        // dieselbe Rechnung wie Übersicht, Excel-Prüfbuch und „Vor Ort“
        const stand = dueOverview(GURTDEX_EXPORT, { org: org?.org, sites: [site], units: items, inspections: meta, openDefects });
        const jeEinheit = new Map(stand.rows.map((r) => [r.id, r]));
        // ablegereife Artikel zählen wie gesperrte (Vor Ort, Übersicht)
        const gesperrt = gesperrteEinheiten(GURTDEX_VOR_ORT, openDefects);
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
              <PruefstandKarte cfg={GURTDEX_VOR_ORT} due={stand} ort={site} />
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
              <h2>PSA-Artikel ({items.length})</h2>
              {verwaltet && (
                <button className="btn small" onClick={() => void onAddItem()} disabled={checking}>
                  ＋ Artikel anlegen
                </button>
              )}
            </div>
            {items.length === 0 ? (
              <div className="card empty">Noch keine PSA-Artikel erfasst.</div>
            ) : (
              <div className="table-wrap pruef-einheiten">
                <table>
                  <thead>
                    <tr>
                      <th>Artikel</th>
                      <th>Ausrüstungsart / Modell</th>
                      <th>Stammdaten</th>
                      <th>Nächste Prüfung</th>
                      <th className="st">Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((e) => {
                      const warn = e.retired ? undefined : lifespanWarning(e);
                      return (
                        <tr key={e.id}>
                          <td>{e.name}</td>
                          <td className="wrap muted eng">
                            <Doppelt oben={e.category} unten={[e.manufacturer, e.model].filter(Boolean).join(' ')} />
                          </td>
                          <td className="wrap muted">
                            <Doppelt unten={itemMetaLabel(e.manufacture_date, e.max_life_years, e.wearer_name)} />
                          </td>
                          <td className="wrap">
                            <NaechstePruefung zeile={jeEinheit.get(e.id)} warnung={warn ? { text: warn, rot: warn.startsWith('Ablegereif seit') } : undefined} />
                          </td>
                          <td>
                            <EinheitStatus cfg={GURTDEX_VOR_ORT} weg={e.retired} wegText="ausgesondert" gesperrt={gesperrt.has(e.id) || jeEinheit.get(e.id)?.state === 'blocked'} mangel={stand.mangel.einheit.get(e.id)} betriebText="in Benutzung" />
                          </td>
                          <td>
                            {verwaltet && (
                              <button className="btn ghost small" onClick={() => setEditingItem(e)}>
                                Bearbeiten
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {gate && (
              <Modal title="Mehr PSA-Artikel mit Pro" onClose={() => setGate(false)} dirty={false}>
                <p>{gateText(GURTDEX_VOR_ORT, inhaber)}</p>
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

            {editingItem && (
              <FormDialog
                title={
                  editingItem === 'new'
                    ? 'PSA-Artikel anlegen'
                    : `${editingItem.name} bearbeiten`
                }
                onClose={() => setEditingItem(null)}
                onSave={onSaveItem}
                fields={[
                  { key: 'name', label: 'Bezeichnung / Nummer', required: true, placeholder: 'z. B. PSA-03 — Kolonne Süd' },
                  {
                    key: 'category',
                    label: 'Ausrüstungsart',
                    kind: 'select',
                    required: true,
                    options: ITEM_CATEGORIES.map((c) => ({ value: c, label: c })),
                  },
                  { key: 'manufacturer', label: 'Hersteller', placeholder: 'z. B. Petzl, Skylotec' },
                  { key: 'model', label: 'Typ / Modell (Etikett)' },
                  { key: 'serial_no', label: 'Seriennummer (Etikett, EN 365)' },
                  { key: 'manufacture_date', label: 'Herstellungsdatum (Ablegereife)', placeholder: 'JJJJ-MM, z. B. 2023-04' },
                  { key: 'first_use_date', label: 'Erste Benutzung (optional)', placeholder: 'JJJJ-MM' },
                  { key: 'max_life_years', label: 'Max. Gebrauchsdauer lt. Hersteller (Jahre)', placeholder: 'z. B. 10' },
                  { key: 'wearer_name', label: 'Zugeordnete/r Träger/in (persönliche PSA)' },
                  { key: 'notes', label: 'Notizen', kind: 'textarea' },
                  { key: 'retired', label: 'Ausgesondert (ablegereif/ersetzt)', kind: 'checkbox' },
                ]}
                initial={
                  editingItem === 'new'
                    ? { category: 'Auffanggurt (EN 361)' }
                    : {
                        name: editingItem.name,
                        category: editingItem.category,
                        manufacturer: editingItem.manufacturer ?? '',
                        model: editingItem.model ?? '',
                        serial_no: editingItem.serial_no ?? '',
                        manufacture_date: editingItem.manufacture_date ?? '',
                        first_use_date: editingItem.first_use_date ?? '',
                        max_life_years: editingItem.max_life_years ?? '',
                        wearer_name: editingItem.wearer_name ?? '',
                        notes: editingItem.notes ?? '',
                        retired: editingItem.retired,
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
                        <th>Artikel</th>
                        <th>Einstufung</th>
                        <th className="st">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...defects].sort(maengelReihenfolge(GURTDEX_VOR_ORT.severities)).map((d) => (
                        <tr key={d.id}>
                          <td>{fmtDateTime(d.created_at)}</td>
                          <td className="wrap">{d.title}</td>
                          <td className="muted">
                            {itemNames.get(d.item_id) ?? 'PSA-Artikel'}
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
                      <th>Artikel</th>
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
                          {itemNames.get(i.item_id) ?? '—'}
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
