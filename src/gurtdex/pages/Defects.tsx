import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, orNull, s, type FormValues } from '../../components/form';
import { fmtDateTime } from '../../lib/format';
import {
  addDefect,
  fetchDefects,
  fetchInspectionMeta,
  fetchItems,
  fetchSites,
  resolveDefect,
} from '../api';
import { dueOverview } from '../../lib/pruefExport';
import { NeuZuPruefen } from '../../pruefen/DashListen';
import { GURTDEX_EXPORT } from '../exportLists';
import { DefectStatusBadge, SeverityBadge } from '../badges';
import { itemNameMap, siteNameMap } from '../labels';
import {
  SEVERITY_LABELS,
  type Defect,
  type DefectSeverity,
  type DefectStatus,
} from '../types';
import { sperreBeimMelden } from '../../pruefen/bueroMangel';
import { GURTDEX_VOR_ORT } from '../vorOrt';
import { meldenVorwahl } from '../../pruefen/bueroPruefung';
import { maengelReihenfolge } from '../../pruefen/ortsStand';
import '../../pruefen/dashListen.css';

export function Defects() {
  const { client, session } = useAppAuth();
  const { data: org } = useOrg();
  const [siteId, setSiteId] = useState('');
  const [status, setStatus] = useState<'' | DefectStatus>('open');
  const [adding, setAdding] = useState(false);
  // Aus „Prüfung erfassen“ mit Mangel-Punkten: Dialog „melden“ mit Vorwahl öffnen (pruefen/bueroPruefung.ts)
  const [params, setParams] = useSearchParams();
  const vorwahl = meldenVorwahl(params);
  const [resolving, setResolving] = useState<Defect | null>(null);

  // Stammdaten für Namens-Auflösung — einmal laden, nicht pro Filterwechsel.
  const baseState = useAsync(async () => {
    const [sites, items] = await Promise.all([
      fetchSites(client),
      fetchItems(client),
    ]);
    return { sites, items };
  }, [client]);

  const defectsState = useAsync(
    async () => {
      const [defects, meta] = await Promise.all([
        fetchDefects(client, {
          siteId: siteId || undefined,
          status: status || undefined,
        }),
        // „Nur offene“: auch, was die letzte Prüfung auf „Mangel“ ließ, ohne dass es erfasst wurde
        status === 'open' ? fetchInspectionMeta(client) : Promise.resolve([]),
      ]);
      return { defects, meta };
    },
    [client, siteId, status],
  );

  useEffect(() => {
    if (vorwahl && baseState.data) setAdding(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseState.data, params]);
  const schliesseMelden = () => {
    setAdding(false);
    if (vorwahl) setParams({}, { replace: true });
  };

  async function onAdd(v: FormValues) {
    if (!org || !session) throw new Error('Kein Betrieb geladen');
    const itemId = s(v.item_id);
    const item = baseState.data?.items.find(
      (e) => e.id === itemId,
    );
    if (!item) throw new Error('Bitte einen PSA-Artikel wählen');
    // Sperr-Vermerk wie in der App: Stufe mit Pflicht-Sperre fragt nach (OK = gesperrt, Abbrechen = noch nicht)
    const gesperrt = sperreBeimMelden(GURTDEX_VOR_ORT, s(v.severity), v.item_blocked === true, true);
    await addDefect(client, org.org.id, session.user.id, {
      site_id: item.site_id,
      item_id: item.id,
      title: s(v.title),
      description: orNull(v.description),
      severity: s(v.severity) as DefectSeverity,
      item_blocked: gesperrt,
      reporter_name: orNull(v.reporter_name),
    });
    defectsState.reload();
    if (vorwahl) setParams({}, { replace: true });
  }

  async function onResolve(v: FormValues) {
    if (!resolving) throw new Error('Kein Mangel gewählt');
    await resolveDefect(client, resolving.id, s(v.note), s(v.resolver_name));
    defectsState.reload();
  }

  const sites = baseState.data?.sites ?? [];
  const items = baseState.data?.items ?? [];

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Mängel</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setAdding(true)}>
          ＋ Mangel melden
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Gemeldete Mängel im Ampelverfahren (BetrSichV/DGUV R 112-198 sinngemäß) mit
        Erledigungs-Vermerk — die Behebung kommt als Vermerk dazu, der Mangel bleibt im Verlauf. Rot = ablegereif:
        Artikel der Benutzung entziehen und aussondern; Instandsetzung nur durch den Hersteller.
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Standort
            <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
              <option value="">Alle Standorte</option>
              {sites.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 150, marginBottom: 0 }}>
            Status
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | DefectStatus)}
            >
              <option value="open">Nur offene</option>
              <option value="resolved">Nur behobene</option>
              <option value="">Alle</option>
            </select>
          </label>
        </div>
      </div>

      <LoadGuard state={defectsState}>
        {({ defects, meta }) => {
          const siteNames = siteNameMap(sites);
          const itemNames = itemNameMap(items);
          // dieselbe Rechnung wie Übersicht und Standort-Seite
          const due = dueOverview(GURTDEX_EXPORT, {
            org: org?.org,
            sites: sites.filter((o) => !siteId || o.id === siteId),
            units: items,
            inspections: meta,
            openDefects: defects,
          });
          const alles = status === 'open' && !siteId;
          const nichtErfasst = !baseState.data || due.neuZuPruefen.some((r) => r.ohneEintrag);
          const liste = defects.length === 0 ? (
            <div className="card empty">
              {alles && !nichtErfasst ? 'Keine offenen Mängel — alles in Ordnung.' : alles ? 'Keine offenen Mängel erfasst.' : 'Keine Mängel mit den gewählten Filtern.'}
            </div>
          ) : (
            <>
              <p className="muted small">{defects.length} Mängel</p>
              <div className="table-wrap pruef-maengel">
                <table>
                  <thead>
                    <tr>
                      <th>Gemeldet</th>
                      <th>Standort</th>
                      <th className="titel">Mangel</th>
                      <th>Artikel</th>
                      <th className={status === 'open' ? 'st' : undefined}>Einstufung</th>
                      {status !== 'open' && <th className="st">Status</th>}
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...defects].sort(maengelReihenfolge(GURTDEX_VOR_ORT.severities)).map((d) => (
                      <tr key={d.id}>
                        <td>
                          {fmtDateTime(d.created_at)}
                          {d.reporter_name && (
                            <div className="muted small">von {d.reporter_name}</div>
                          )}
                        </td>
                        <td className="wrap">
                          <Link to={`../standorte/${d.site_id}`}>
                            {siteNames.get(d.site_id) ?? '—'}
                          </Link>
                        </td>
                        <td className="wrap">
                          {d.title}
                          {d.description && (
                            <div className="muted small">{d.description}</div>
                          )}
                          {d.item_blocked && (
                            <div>
                              <span className="badge red">Der Benutzung entzogen</span>
                            </div>
                          )}
                        </td>
                        <td className="muted">
                          {itemNames.get(d.item_id) ?? 'PSA-Artikel'}
                        </td>
                        <td>
                          <SeverityBadge severity={d.severity} />
                        </td>
                        {/* „Nur offene“: die Spalte stünde in jeder Zeile gleich da */}
                        {status !== 'open' && (
                          <td>
                            <DefectStatusBadge status={d.status} />
                            {d.status === 'resolved' && (
                              <div className="muted small">
                                {fmtDateTime(d.resolved_at)}
                                {d.resolver_name ? ` · ${d.resolver_name}` : ''}
                                {d.resolution_note ? ` — ${d.resolution_note}` : ''}
                              </div>
                            )}
                          </td>
                        )}
                        <td>
                          {d.status === 'open' && (
                            <button
                              className="btn ghost small"
                              onClick={() => setResolving(d)}
                            >
                              Erledigen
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
          return (
            <>
              <NeuZuPruefen cfg={GURTDEX_VOR_ORT} due={due} nurMangel zurueck="../" />
              {liste}
            </>
          );
        }}
      </LoadGuard>

      {adding && (
        <FormDialog
          title="Mangel melden"
          submitLabel="Mangel speichern"
          onClose={schliesseMelden}
          onSave={onAdd}
          fields={[
            {
              key: 'item_id',
              label: 'PSA-Artikel',
              kind: 'select',
              required: true,
              hint: 'Der Mangel wird dem einzelnen Artikel zugeordnet — der Standort ergibt sich daraus.',
              options: items
                .filter((e) => !e.retired)
                .map((e) => {
                  const site = sites.find((st) => st.id === e.site_id);
                  return { value: e.id, label: `${site?.name ?? '?'} — ${e.name}` };
                }),
            },
            { key: 'title', label: 'Mangel', required: true, placeholder: 'z. B. Falldämpfer ausgelöst / Nähte beschädigt' },
            { key: 'description', label: 'Beschreibung', kind: 'textarea' },
            {
              key: 'severity',
              label: 'Einstufung (Ampel)',
              kind: 'select',
              required: true,
              options: (Object.keys(SEVERITY_LABELS) as DefectSeverity[]).map((sv) => ({
                value: sv,
                label: SEVERITY_LABELS[sv],
              })),
            },
            {
              key: 'item_blocked',
              label: 'Artikel der Benutzung entzogen (gekennzeichnet/aussortiert)',
              kind: 'checkbox',
            },
            { key: 'reporter_name', label: 'Gemeldet von' },
          ]}
          initial={{ severity: 'amber', item_id: vorwahl?.einheit ?? '' }}
        />
      )}

      {resolving && (
        <FormDialog
          title={`Mangel erledigen — ${resolving.title}`}
          submitLabel="Als erledigt markieren"
          onClose={() => setResolving(null)}
          onSave={onResolve}
          fields={[
            { key: 'note', label: 'Erledigungs-Vermerk', kind: 'textarea', required: true },
            { key: 'resolver_name', label: 'Behoben von', placeholder: 'Name fürs Protokoll' },
          ]}
        />
      )}
    </>
  );
}
