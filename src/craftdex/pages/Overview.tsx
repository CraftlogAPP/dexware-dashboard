import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtNum } from '../../lib/format';
import { fetchProjectSummaries } from '../api';
import { ProjectStatusBadge } from '../badges';
import type { ProjectSummary } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/cd.ts';

export function Overview() {
  const { client } = useAppAuth();

  const state = useAsync<ProjectSummary[]>(
    () => fetchProjectSummaries(client),
    [client],
  );

  return (
    <>
      <h1>{$t('cd.pages.Overview.uebersicht')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('cd.pages.Overview.deineProjekteLiveAus')}
      </p>

      <LoadGuard state={state}>
        {(projects) => {
          const now = Date.now();
          const inProgress = projects.filter((p) => p.status === 'in_progress');
          const quotes = projects.filter((p) => p.status === 'quote');
          const toInvoice = projects.filter((p) => p.status === 'completed');
          const hours = projects.reduce((sum, p) => sum + (p.logged_hours ?? 0), 0);
          const withDeadline = projects
            .filter(
              (p) =>
                p.deadline_ms != null &&
                p.status !== 'completed' &&
                p.status !== 'invoiced',
            )
            .sort((a, b) => (a.deadline_ms ?? 0) - (b.deadline_ms ?? 0));
          const recent = projects.slice(0, 8);

          return (
            <>
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">{$t('cd.pages.Overview.inArbeit')}</div>
                  <div className="kpi-value">{inProgress.length}</div>
                  <div className="kpi-sub">{projects.length === 1 ? $t('cd.pages.Overview.projektInsgesamt', { n: 1 }) : $t('cd.pages.Overview.projekteInsgesamt', { n: projects.length, '#': projects.length })}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('cd.pages.Overview.offeneAngebote')}</div>
                  <div className="kpi-value">{quotes.length}</div>
                  <div className="kpi-sub">{$t('cd.pages.Overview.wartenAufZusage')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('cd.pages.Overview.abzurechnen')}</div>
                  <div className="kpi-value">{toInvoice.length}</div>
                  <div className="kpi-sub">{$t('cd.pages.Overview.abgeschlossenNochNichtAbgerechne')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('cd.pages.Overview.erfassteStunden')}</div>
                  <div className="kpi-value">{fmtNum(hours)}</div>
                  <div className="kpi-sub">{$t('cd.pages.Overview.ueberAlleProjekte')}</div>
                </div>
              </div>

              {withDeadline.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>{$t('cd.pages.Overview.anstehendeFristen')}</h2>
                    <Link to="auftraege" className="small">
                      {$t('cd.pages.Overview.alleProjekte')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('cd.pages.Overview.projekt')}</th>
                          <th>{$t('cd.pages.Overview.kunde')}</th>
                          <th className="st">{$t('cd.pages.Overview.status')}</th>
                          <th>{$t('cd.pages.Overview.frist')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {withDeadline.slice(0, 8).map((p) => (
                          <tr key={p.id}>
                            <td>
                              <Link to={`auftraege/${p.id}`}>{p.title ?? '—'}</Link>
                            </td>
                            <td className="wrap muted">{p.customer_name ?? '—'}</td>
                            <td>
                              <ProjectStatusBadge status={p.status} />
                            </td>
                            <td>
                              {fmtDate(new Date(p.deadline_ms!).toISOString())}{' '}
                              {p.deadline_ms! < now && (
                                <span className="badge red">{$t('cd.pages.Overview.ueberfaellig')}</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>{$t('cd.pages.Overview.zuletztBearbeitet')}</h2>
                <Link to="auftraege" className="small">
                  {$t('cd.pages.Overview.alleProjekte')}
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  {$t('cd.pages.Overview.nochKeineProjekteLege')}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('cd.pages.Overview.projekt')}</th>
                        <th>{$t('cd.pages.Overview.kunde')}</th>
                        <th className="st">{$t('cd.pages.Overview.status')}</th>
                        <th>{$t('cd.pages.Overview.stunden')}</th>
                        <th>{$t('cd.pages.Overview.aktualisiert')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <Link to={`auftraege/${p.id}`}>{p.title ?? '—'}</Link>
                          </td>
                          <td className="wrap muted">{p.customer_name ?? '—'}</td>
                          <td>
                            <ProjectStatusBadge status={p.status} />
                          </td>
                          <td className="muted">
                            {fmtNum(p.logged_hours)}
                            {p.estimated_hours ? ` / ${fmtNum(p.estimated_hours)}` : ''}{$t('cd.pages.Overview.h')}
                          </td>
                          <td className="muted">{fmtDate(p.updated_at)}</td>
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
