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
  fetchLadders,
  fetchSites,
  resolveDefect,
} from '../api';
import { dueOverview } from '../../lib/pruefExport';
import { NeuZuPruefen } from '../../pruefen/DashListen';
import { LEITERDEX_EXPORT } from '../exportLists';
import { DefectStatusBadge, SeverityBadge } from '../badges';
import { ladderNameMap, siteNameMap } from '../labels';
import {
  SEVERITY_LABELS,
  type Defect,
  type DefectSeverity,
  type DefectStatus,
} from '../types';
import { sperreBeimMelden } from '../../pruefen/bueroMangel';
import { LEITERDEX_VOR_ORT } from '../vorOrt';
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
    const [sites, ladders] = await Promise.all([
      fetchSites(client),
      fetchLadders(client),
    ]);
    return { sites, ladders };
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
    const ladderId = s(v.ladder_id);
    const ladder = baseState.data?.ladders.find((l) => l.id === ladderId);
    if (!ladder) throw new Error('Bitte eine Leiter wählen');
    // Sperr-Vermerk wie in der App: Stufe mit Pflicht-Sperre fragt nach (OK = gesperrt, Abbrechen = noch nicht)
    const gesperrt = sperreBeimMelden(LEITERDEX_VOR_ORT, s(v.severity), v.ladder_blocked === true, true);
    await addDefect(client, org.org.id, session.user.id, {
      site_id: ladder.site_id,
      ladder_id: ladder.id,
      title: s(v.title),
      description: orNull(v.description),
      severity: s(v.severity) as DefectSeverity,
      ladder_blocked: gesperrt,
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
  const ladders = baseState.data?.ladders ?? [];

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
        Gemeldete Mängel im Ampelverfahren (DGUV 208-016) mit Instandsetzungs-Vermerk
        — die Behebung kommt als Vermerk dazu, der Mangel bleibt im Verlauf.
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
          const ladderNames = ladderNameMap(ladders);
          // dieselbe Rechnung wie Übersicht und Standort-Seite
          const due = dueOverview(LEITERDEX_EXPORT, {
            org: org?.org,
            sites: sites.filter((o) => !siteId || o.id === siteId),
            units: ladders,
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
                      <th>Leiter</th>
                      <th className={status === 'open' ? 'st' : undefined}>Gefährdung</th>
                      {status !== 'open' && <th className="st">Status</th>}
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...defects].sort(maengelReihenfolge(LEITERDEX_VOR_ORT.severities)).map((d) => (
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
                          {d.ladder_blocked && (
                            <div>
                              <span className="badge red">Leiter gesperrt</span>
                            </div>
                          )}
                        </td>
                        <td className="muted">{ladderNames.get(d.ladder_id) ?? 'Leiter'}</td>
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
                              Instandsetzen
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
              <NeuZuPruefen cfg={LEITERDEX_VOR_ORT} due={due} nurMangel zurueck="../" />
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
              key: 'ladder_id',
              label: 'Leiter / Tritt',
              kind: 'select',
              required: true,
              hint: 'Der Mangel wird der einzelnen Leiter zugeordnet — der Standort ergibt sich daraus.',
              options: ladders
                .filter((l) => !l.retired)
                .map((l) => {
                  const site = sites.find((st) => st.id === l.site_id);
                  return { value: l.id, label: `${site?.name ?? '?'} — ${l.name}` };
                }),
            },
            { key: 'title', label: 'Mangel', required: true, placeholder: 'z. B. Holm verbogen' },
            { key: 'description', label: 'Beschreibung', kind: 'textarea' },
            {
              key: 'severity',
              label: 'Gefährdung (Ampel)',
              kind: 'select',
              required: true,
              options: (Object.keys(SEVERITY_LABELS) as DefectSeverity[]).map((sv) => ({
                value: sv,
                label: SEVERITY_LABELS[sv],
              })),
            },
            {
              key: 'ladder_blocked',
              label: 'Leiter gesperrt (der Benutzung entzogen)',
              kind: 'checkbox',
            },
            { key: 'reporter_name', label: 'Gemeldet von' },
          ]}
          initial={{ severity: 'amber', ladder_id: vorwahl?.einheit ?? '' }}
        />
      )}

      {resolving && (
        <FormDialog
          title={`Mangel instandsetzen — ${resolving.title}`}
          submitLabel="Als instandgesetzt markieren"
          onClose={() => setResolving(null)}
          onSave={onResolve}
          fields={[
            { key: 'note', label: 'Instandsetzungs-Vermerk', kind: 'textarea', required: true },
            { key: 'resolver_name', label: 'Behoben von', placeholder: 'Name fürs Protokoll' },
          ]}
        />
      )}
    </>
  );
}
