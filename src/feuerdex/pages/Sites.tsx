import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { ExcelButton } from '../../components/ExcelButton';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { fmtDateTime } from '../../lib/format';
import { PruefCtx } from '../../pruefen/context';
import {
  fetchDefects,
  fetchExtinguishers,
  fetchInspectionMeta,
  fetchLatestInspections,
  fetchSites,
  type InspMeta,
} from '../api';
import { savePruefbuch } from '../exportLists';
import { lastInspectionBySite } from '../labels';
import { SiteDialog } from '../dialogs';
import type { Defect, Extinguisher, Site } from '../types';
import { OrteLeer } from '../../pruefen/Leer';

interface Data {
  sites: Site[];
  extinguishers: Extinguisher[];
  lastBySite: Map<string, InspMeta>;
  openDefects: Defect[];
}

export function Sites() {
  const { client } = useAppAuth();
  const [editing, setEditing] = useState<Site | 'new' | null>(null);

  const state = useAsync<Data>(async () => {
    const [sites, extinguishers, meta, openDefects] = await Promise.all([
      fetchSites(client),
      fetchExtinguishers(client),
      fetchInspectionMeta(client),
      fetchDefects(client, { status: 'open' }),
    ]);
    return { sites, extinguishers, lastBySite: lastInspectionBySite(meta), openDefects };
  }, [client]);

  const { data: org } = useOrg();
  // Orte und Einheiten anlegen/ändern dürfen Inhaber und Verwalter (RLS über user_manager_org_ids, seit
  // NACHTRAG-VERWALTER-OBJEKTE-2026-12-12); Pro holen nur der Inhaber
  const verwaltet = isOwnerOrAdmin(org?.role);
  // Import für Inhaber und Verwalter (Server-Regel: Standorte und Bestand legen nur sie an) und nicht in „Vor Ort“ (Handy)
  const inVorOrt = useContext(PruefCtx) !== null;
  const canImport = verwaltet && !inVorOrt;
  /** Prüfbuch-Übersicht als Excel — frisch und vollständig geladen (ganzer Bestand, letzte Prüfungen, offene Mängel). */
  async function exportExcel() {
    if (!org) throw new Error('Betrieb nicht geladen.');
    const [sites, units, inspections, openDefects] = await Promise.all([
      fetchSites(client),
      fetchExtinguishers(client),
      fetchLatestInspections(client),
      fetchDefects(client, { status: 'open' }),
    ]);
    await savePruefbuch({ org: org.org, sites, units, inspections, openDefects });
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Standorte</h1>
        <div className="spacer" />
        {/* Knöpfe zusammen rechts (sonst verteilt section-head sie über die Breite) */}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <ExcelButton
            label="Prüfbuch (Excel)"
            onExport={exportExcel}
            title="Alle Feuerlöscher als Excel-Datei: letzte Prüfung, nächste Sachkundigen-Prüfung fällig am, offene Mängel"
          />
          {canImport && (
            <Link className="btn ghost" to="import" title="Feuerlöscher aus einer Excel- oder CSV-Liste übernehmen — auch das Prüfbuch lässt sich wieder einlesen">
              <FileUp className="i" aria-hidden /> Feuerlöscher importieren
            </Link>
          )}
          {verwaltet && (
            <button className="btn" onClick={() => setEditing('new')}>
              ＋ Standort anlegen
            </button>
          )}
        </div>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Alle Standorte mit Feuerlöscher-Bestand, letzter Prüfung und offenen Mängeln.
      </p>

      <LoadGuard state={state}>
        {({ sites, extinguishers, lastBySite, openDefects }) =>
          sites.length === 0 ? (
            <OrteLeer plural="Standorte" ersten="den ersten" knopf="＋ Standort anlegen" importKnopf="Feuerlöscher importieren" appName="FeuerDex" verwaltet={verwaltet} kannImport={canImport} />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Standort</th>
                    <th>Adresse</th>
                    <th>Betreiber</th>
                    <th>Löscher</th>
                    <th>Letzte Prüfung</th>
                    <th>Offene Mängel</th>
                    <th className="st">Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {sites.map((s) => {
                    const last = lastBySite.get(s.id);
                    const open = openDefects.filter((d) => d.site_id === s.id);
                    const red = open.some((d) => d.severity === 'red');
                    const extinguisherCount = extinguishers.filter(
                      (e) => e.site_id === s.id && !e.retired,
                    ).length;
                    return (
                      <tr key={s.id}>
                        <td>
                          <Link to={s.id}>{s.name}</Link>
                        </td>
                        <td className="wrap muted eng">{s.address}</td>
                        <td className="wrap muted eng">{s.operator_name ?? '—'}</td>
                        <td>{extinguisherCount}</td>
                        <td>{last ? fmtDateTime(last.started_at) : '—'}</td>
                        <td>
                          {open.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <span className={`badge ${red ? 'red' : 'amber'}`}>
                              {open.length}
                              {red ? ' · Rot!' : ''}
                            </span>
                          )}
                        </td>
                        <td>
                          <StatusBadge active={s.active} inaktiv="stillgelegt" />
                        </td>
                        <td>
                          {verwaltet && (
                            <button
                              className="btn ghost small"
                              onClick={() => setEditing(s)}
                            >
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
          )
        }
      </LoadGuard>

      {editing && (
        <SiteDialog
          site={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
