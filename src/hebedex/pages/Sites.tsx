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
  fetchItems,
  fetchInspectionMeta,
  fetchLatestInspections,
  fetchSites,
  type InspMeta,
} from '../api';
import { HEBEDEX_EXPORT, savePruefbuch } from '../exportLists';
import { lastInspectionBySite } from '../labels';
import { SiteDialog } from '../dialogs';
import type { Defect, LiftingItem, Site } from '../types';
import { mitPlan } from '../../pruefen/abstand';
import { OrteLeer } from '../../pruefen/Leer';
import { HEBEDEX_VOR_ORT } from '../vorOrt';
import { OrtsTabelle } from '../../pruefen/DashListen';
import { dueOverview } from '../../lib/pruefExport';

interface Data {
  sites: Site[];
  items: LiftingItem[];
  meta: InspMeta[];
  lastBySite: Map<string, InspMeta>;
  openDefects: Defect[];
}

export function Sites() {
  const { client } = useAppAuth();
  const [editing, setEditing] = useState<Site | 'new' | null>(null);
  const { data: org } = useOrg();
  const plan = mitPlan(HEBEDEX_VOR_ORT, org?.org);

  const state = useAsync<Data>(async () => {
    const [sites, items, meta, openDefects] = await Promise.all([
      fetchSites(client),
      fetchItems(client),
      fetchInspectionMeta(client, plan),
      fetchDefects(client, { status: 'open' }),
    ]);
    return { sites, items, meta, lastBySite: lastInspectionBySite(meta), openDefects };
  }, [client, plan]);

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
      fetchItems(client),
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
            title="Alle Teile als Excel-Datei: letzte Prüfung, wiederkehrende Prüfung und Rissprüfung fällig am, offene Mängel"
          />
          {canImport && (
            <Link className="btn ghost" to="import" title="Anschlag-, Lastaufnahme- und Zurrmittel aus einer Excel- oder CSV-Liste übernehmen — auch das Prüfbuch lässt sich wieder einlesen">
              <FileUp className="i" aria-hidden /> Teile importieren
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
        Alle Standorte mit Bestand an Anschlag-, Lastaufnahme- und Zurrmitteln, letzter Prüfung und offenen Mängeln.
      </p>

      <LoadGuard state={state}>
        {({ sites, items, meta, lastBySite, openDefects }) =>
          sites.length === 0 ? (
            <OrteLeer plural="Standorte" ersten="den ersten" knopf="＋ Standort anlegen" importKnopf="Teile importieren" appName="HebeDex" verwaltet={verwaltet} kannImport={canImport} />
          ) : (
            <OrtsTabelle
              cfg={HEBEDEX_VOR_ORT}
              due={dueOverview(HEBEDEX_EXPORT, { org: org?.org, sites, units: items, inspections: meta, openDefects })}
              orte={sites}
              offen={openDefects}
              letzte={(id) => lastBySite.get(id)?.started_at}
              bestand={{ kopf: 'Teile', anzahl: (id) => items.filter((e) => e.site_id === id && !e.retired).length }}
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
