import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { fetchDocumentSummaries, fetchProjects } from '../api';
import { TypeBadge } from '../badges';
import { formatDay } from '../deadlineDate';
import { naechsteFristen } from '../fristen';
import type { DocumentSummary, Project } from '../types';
import { $sprache, $t } from '../../i18n/index.ts';
import '../../i18n/de/dk.ts';

export function Overview() {
  const { client } = useAppAuth();

  const state = useAsync<{ docs: DocumentSummary[]; projects: Project[] }>(
    async () => {
      const [docs, projects] = await Promise.all([
        fetchDocumentSummaries(client),
        fetchProjects(client),
      ]);
      return { docs, projects };
    },
    [client],
  );

  return (
    <>
      <h1>{$t('dk.pages.Overview.uebersicht')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('dk.pages.Overview.deinDokumentenarchivLiveAus')}
      </p>

      <LoadGuard state={state}>
        {({ docs, projects }) => {
          // Nächste Fristen wie die Startseite der App: erkanntes Datum ab heute, früheste zuerst (abgelaufene zählen nicht).
          const upcoming = naechsteFristen(docs, new Date(), $sprache());
          const monthStart = new Date();
          monthStart.setDate(1);
          monthStart.setHours(0, 0, 0, 0);
          const thisMonth = docs.filter(
            (d) => d.created_at && new Date(d.created_at) >= monthStart,
          );
          const recent = docs.slice(0, 8);

          return (
            <>
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">{$t('dk.pages.Overview.dokumente')}</div>
                  <div className="kpi-value">{docs.length}</div>
                  <div className="kpi-sub">{$t('dk.pages.Overview.imArchiv')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('dk.pages.Overview.kommendeFristen')}</div>
                  <div className="kpi-value">{upcoming.length}</div>
                  <div className="kpi-sub">
                    {upcoming[0] ? $t('dk.pages.Overview.naechsteAm', { formatDay: formatDay(upcoming[0].date, $sprache()) }) : $t('dk.pages.Overview.keineAnstehendenTermine')}
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('dk.pages.Overview.projekte')}</div>
                  <div className="kpi-value">{projects.length}</div>
                  <div className="kpi-sub">{$t('dk.pages.Overview.ordnerZumGruppieren')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('dk.pages.Overview.diesenMonat')}</div>
                  <div className="kpi-value">{thisMonth.length}</div>
                  <div className="kpi-sub">{$t('dk.pages.Overview.neueDokumente')}</div>
                </div>
              </div>

              {upcoming.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>{$t('dk.pages.Overview.naechsteFristen')}</h2>
                    <Link to="dokumente" className="small">
                      {$t('dk.pages.Overview.alleDokumente')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('dk.pages.Overview.datum')}</th>
                          <th>{$t('dk.pages.Overview.frist')}</th>
                          <th>{$t('dk.pages.Overview.dokument')}</th>
                          <th>{$t('dk.pages.Overview.typ')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {upcoming.slice(0, 8).map((u, i) => (
                          <tr key={`${u.doc.id}-${i}`}>
                            <td>{formatDay(u.date, $sprache())}</td>
                            <td className="wrap">{u.text}</td>
                            <td>
                              <Link to={`dokumente/${u.doc.id}`}>{u.doc.title ?? '—'}</Link>
                            </td>
                            <td>
                              <TypeBadge type={u.doc.type} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>{$t('dk.pages.Overview.zuletztHinzugefuegt')}</h2>
                <Link to="dokumente" className="small">
                  {$t('dk.pages.Overview.alleDokumente')}
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  {$t('dk.pages.Overview.nochKeineDokumenteIn')}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('dk.pages.Overview.dokument')}</th>
                        <th>{$t('dk.pages.Overview.typ')}</th>
                        <th>{$t('dk.pages.Overview.zusammenfassung')}</th>
                        <th>{$t('dk.pages.Overview.hinzugefuegt')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((d) => (
                        <tr key={d.id}>
                          <td>
                            <Link to={`dokumente/${d.id}`}>{d.title ?? '—'}</Link>
                          </td>
                          <td>
                            <TypeBadge type={d.type} />
                          </td>
                          <td className="wrap muted">{d.summary ?? '—'}</td>
                          <td className="muted">{fmtDate(d.created_at)}</td>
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
