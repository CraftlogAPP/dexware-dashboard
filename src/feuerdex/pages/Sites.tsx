import { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { ExcelButton } from '../../components/ExcelButton';
import { useOrg } from '../../components/OrgContext';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, useAsync } from '../../components/ui';
import { PruefCtx } from '../../pruefen/context';
import {
  fetchDefects,
  fetchExtinguishers,
  fetchInspectionMeta,
  fetchLatestInspections,
  fetchSites,
  type InspMeta,
} from '../api';
import { FEUERDEX_EXPORT, savePruefbuch } from '../exportLists';
import { lastInspectionBySite } from '../labels';
import { SiteDialog } from '../dialogs';
import { INSPECTION_SHORT, type Defect, type Extinguisher, type Site } from '../types';
import { artKurz } from '../../pruefen/landTexte';
import { OrteLeer } from '../../pruefen/Leer';
import { FEUERDEX_VOR_ORT } from '../vorOrt';
import { OrtsTabelle } from '../../pruefen/DashListen';
import { dueOverview } from '../../lib/pruefExport';

interface Data {
  sites: Site[];
  extinguishers: Extinguisher[];
  meta: InspMeta[];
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
    return { sites, extinguishers, meta, lastBySite: lastInspectionBySite(meta), openDefects };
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
            title={`Alle Feuerlöscher als Excel-Datei: letzte Prüfung, nächste ${artKurz(FEUERDEX_VOR_ORT, org?.org.land, 'expert', INSPECTION_SHORT.expert)} fällig am, offene Mängel`}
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
        {({ sites, extinguishers, meta, lastBySite, openDefects }) =>
          sites.length === 0 ? (
            <OrteLeer plural="Standorte" ersten="den ersten" knopf="＋ Standort anlegen" importKnopf="Feuerlöscher importieren" appName="FeuerDex" verwaltet={verwaltet} kannImport={canImport} />
          ) : (
            <OrtsTabelle
              cfg={FEUERDEX_VOR_ORT}
              due={dueOverview(FEUERDEX_EXPORT, { org: org?.org, sites, units: extinguishers, inspections: meta, openDefects })}
              orte={sites}
              offen={openDefects}
              letzte={(id) => lastBySite.get(id)?.started_at}
              bestand={{ kopf: 'Löscher', anzahl: (id) => extinguishers.filter((e) => e.site_id === id && !e.retired).length }}
              inaktiv="stillgelegt"
              bearbeiten={verwaltet ? setEditing : undefined}
            />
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
