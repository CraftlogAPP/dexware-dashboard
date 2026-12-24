import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { PruefErsteSchritte } from '../../components/ErsteSchritte';
import { TOREDEX_VOR_ORT } from '../vorOrt';
import { fmtDateTime } from '../../lib/format';
import {
  fetchDefects,
  fetchGates,
  fetchInspectionMeta,
  fetchInspections,
  fetchSites,
  type InspMeta,
} from '../api';
import { dueKpiPrefix, dueOverview } from '../../lib/pruefExport';
import { FaelligTabelle } from '../../pruefen/FaelligTabelle';
import { InspectionBadge } from '../badges';
import { TOREDEX_EXPORT } from '../exportLists';
import {
  checklistSummary,
  gateNameMap,
  siteNameMap,
} from '../labels';
import {
  type Defect,
  type Gate,
  type Inspection,
  type Site,
} from '../types';
import { NichtsFaellig } from '../../pruefen/Leer';
import { DringendeMaengel, Ergebnis, NeuZuPruefen, PruefKacheln } from '../../pruefen/DashListen';

interface OverviewData {
  sites: Site[];
  gates: Gate[];
  /** schmale Metadaten (bis 2000 jüngste Prüfungen) für KPIs + Fälligkeit */
  meta: InspMeta[];
  /** die 10 jüngsten Prüfungen in voller Breite für die Tabelle */
  recentInspections: Inspection[];
  openDefects: Defect[];
}

export function Overview() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();

  const state = useAsync<OverviewData>(async () => {
    const [sites, gates, meta, recentInspections, openDefects] =
      await Promise.all([
        fetchSites(client),
        fetchGates(client),
        fetchInspectionMeta(client),
        fetchInspections(client, { limit: 10 }),
        fetchDefects(client, { status: 'open' }),
      ]);
    return { sites, gates, meta, recentInspections, openDefects };
  }, [client]);

  return (
    <>
      <h1>Übersicht</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {orgCtx.org.name} · Prüfpflichten im Blick — live aus der ToreDex-App.
        </p>
      )}

      <LoadGuard state={state}>
        {({ sites, gates, meta, recentInspections, openDefects }) => {
          const siteNames = siteNameMap(sites);
          const gateNames = gateNameMap(gates);
          const now = Date.now();
          const dayMs = 24 * 60 * 60 * 1000;
          const valid = meta.filter((i) => !i.canceled);
          const insp30 = valid.filter(
            (i) => now - new Date(i.started_at).getTime() <= 30 * dayMs,
          );

          // Fälligkeit wie App, „Vor Ort“ und Excel-Prüfbuch: Sachkundigen-Prüfung jährlich, Kalendertage
          const due = dueOverview(TOREDEX_EXPORT, { org: orgCtx?.org, sites, units: gates, inspections: meta, openDefects });

          return (
            <>
              <PruefErsteSchritte cfg={TOREDEX_VOR_ORT} stock={gates.length} first={valid.length > 0} />
              <PruefKacheln
                cfg={TOREDEX_VOR_ORT}
                due={due}
                faelligText={
                  <>
                    {dueKpiPrefix(due)}von {due.total} aktiven Toren
                  </>
                }
                offen={openDefects}
                schwerRat="Tor stilllegen"
                geprueft={insp30.length}
                tage={30}
                orte={sites}
              />
              <DringendeMaengel cfg={TOREDEX_VOR_ORT} offen={openDefects} orte={sites} einheiten={gateNames} />
              <NeuZuPruefen cfg={TOREDEX_VOR_ORT} due={due} />

              {due.list.length === 0 && due.neuZuPruefen.length === 0 && due.total > 0 && <NichtsFaellig />}
              {due.list.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Fällige Prüfungen</h2>
                    <Link to="objekte" className="small">
                      Alle Objekte →
                    </Link>
                  </div>
                  <FaelligTabelle due={due} />
                </>
              )}

              <div className="section-head">
                <h2>Letzte Prüfungen</h2>
                <Link to="pruefungen" className="small">
                  Alle Prüfungen →
                </Link>
              </div>
              {recentInspections.length === 0 ? (
                <div className="card empty">
                  Noch keine Prüfungen dokumentiert. Sobald dein Team in der App oder unter „Vor Ort“ prüft, erscheint hier alles live.
                </div>
              ) : (
                <div className="table-wrap pruef-liste">
                  <table>
                    <thead>
                      <tr>
                        <th>Zeitpunkt</th>
                        <th>Objekt</th>
                        <th>Tor</th>
                        <th>Prüfart</th>
                        <th className="st">Ergebnis</th>
                        <th>Geprüft von</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentInspections.map((i) => (
                        <tr key={i.id}>
                          <td>
                            <Link to={`pruefungen/${i.id}`}>
                              {fmtDateTime(i.started_at)}
                            </Link>
                          </td>
                          <td className="wrap">{siteNames.get(i.site_id) ?? '—'}</td>
                          <td className="wrap muted">
                            {gateNames.get(i.gate_id) ?? '—'}
                          </td>
                          <td>
                            <InspectionBadge type={i.type} canceled={i.canceled} />
                          </td>
                          <td className="wrap eng">
                            <Ergebnis text={checklistSummary(i.checklist)} storniert={i.canceled} />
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
    </>
  );
}
