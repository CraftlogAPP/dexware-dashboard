// Heute: welche Objekte sind heute fällig — grün erledigt, orange offen, rot überfällig (Datenbank: today_overview).
import { Link } from 'react-router-dom';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { useOd } from '../context';
import { DayBadge, fmtDayLong, fmtTimeB } from '../parts';
import { addDays, dayOf, todayBerlin, type DayStatus } from '../turnus';
import type { OdOperation, OdTodayRow } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import { dexwareAngeboteSichtbar } from '../betrieb.ts';
import '../../i18n/de/od-pages.ts';

const ORDER: DayStatus[] = ['overdue', 'open', 'done', 'none'];
const HEAD: Record<DayStatus, string> = { get overdue() { return $t('od.pages.Overview.ueberfaellig'); }, get open() { return $t('od.pages.Overview.offen'); }, get done() { return $t('od.pages.Overview.erledigt'); }, get none() { return $t('od.pages.Overview.heuteNichtsFaellig'); } };

export function Overview() {
  const { data, orgName, base, role } = useOd();
  const today = todayBerlin();
  const state = useAsync(async () => {
    const [rows, ops, defects] = await Promise.all([
      data.todayOverview(today),
      data.listOperations({ from: addDays(today, -6), to: today }),
      data.listDefects(),
    ]);
    return { rows, ops, openDefects: defects.filter((d) => d.status === 'open').length };
  }, [data, today]);
  useLiveRefresh([state.refresh]);

  return (
    <>
      <h1>{$t('od.pages.Overview.heute')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('od.pages.Overview.liveAusDerObjektdex', { orgName, fmtDayLong: fmtDayLong(today) })}
      </p>
      <LoadGuard state={state}>
        {({ rows, ops, openDefects }) => {
          const withDue = rows.filter((r) => r.status !== 'none');
          const done = rows.filter((r) => r.status === 'done').length;
          const overdue = rows.filter((r) => r.status === 'overdue').length;
          const todayOps = ops.filter((o) => !o.canceled && o.started_at >= new Date(Date.now() - 864e5).toISOString());
          const pct = withDue.length ? Math.round((done / withDue.length) * 100) : 100;
          const names = new Map(rows.map((r) => [r.property_id, r.name]));
          return (
            <>
              <div className="kpi-grid">
                <div className="kpi od-kpi-ring">
                  <div className="kpi-label">{$t('od.pages.Overview.heuteErledigt')}</div>
                  <div className="kpi-value">
                    {done} <span className="muted od-kpi-of">{$t('od.pages.Overview.von')}{withDue.length}</span>
                  </div>
                  <div className="od-progress" aria-hidden>
                    <span style={{ width: `${pct}%` }} />
                  </div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('od.pages.Overview.ueberfaellig')}</div>
                  <div className="kpi-value" style={{ color: overdue ? 'var(--red)' : undefined }}>{overdue}</div>
                  <div className="kpi-sub">{$t('od.pages.Overview.objekteMitVerpasstemTermin')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('od.pages.Overview.einsaetze24H')}</div>
                  <div className="kpi-value">{todayOps.length}</div>
                  <div className="kpi-sub">{$t('od.pages.Overview.ohneStornos')}</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">{$t('od.pages.Overview.offeneMaengel')}</div>
                  <div className="kpi-value">{openDefects}</div>
                  <div className="kpi-sub">
                    <Link to={`${base}/maengel`}>{$t('od.pages.Overview.ansehen')}</Link>
                  </div>
                </div>
              </div>

              {rows.length === 0 ? (
                <div className="card empty">
                  {$t('od.pages.Overview.nochKeineAktivenObjekte')}
                  {/* Anlegen: Inhaber und Verwalter (seit 12.12.2026); Übernahme aus WinterDex: nur der Inhaber */}
                  {isOwnerOrAdmin(role) ? (
                    <div className="od-empty-wege">
                      <Link className="btn small" to={`${base}/objekte`}>
                        {$t('od.pages.Overview.objektAnlegen')}
                      </Link>
                      <Link className="btn ghost small" to={`${base}/objekte/import`}>
                        {$t('od.pages.Overview.ausEinerExcelListe')}
                      </Link>
                      {role === 'owner' && dexwareAngeboteSichtbar() && (
                        <Link className="btn ghost small" to={`${base}/aus-winterdex`}>
                          {$t('od.pages.Overview.ausWinterdexUebernehmen')}
                        </Link>
                      )}
                    </div>
                  ) : (
                    $t('od.pages.Overview.derInhaberOderEin')
                  )}
                </div>
              ) : (
                ORDER.map((st) => {
                  const list = rows.filter((r) => r.status === st);
                  if (!list.length) return null;
                  // „Heute nichts fällig“ ruhig als eine Zeile (aufklappbar) — offen nur, wenn heute gar nichts fällig ist
                  if (st === 'none')
                    return (
                      <details key={st} className="od-group od-none-fold" open={withDue.length === 0}>
                        <summary>
                          <span className="od-dot" aria-hidden /> {HEAD[st]} <span className="muted">{list.length}</span>
                        </summary>
                        <div className="od-none-list">
                          {list.map((r) => (
                            <Link key={r.property_id} className="od-chip" to={`${base}/objekte/${r.property_id}`}>
                              {r.name}
                            </Link>
                          ))}
                        </div>
                      </details>
                    );
                  return (
                    <section key={st} className={`od-group od-${st}`}>
                      <div className="section-head">
                        <h2>
                          <span className={`od-dot od-dot-${st}`} aria-hidden /> {HEAD[st]} <span className="muted">{list.length}</span>
                        </h2>
                      </div>
                      <div className="od-today-grid">
                        {list.map((r) => (
                          <TodayCard key={r.property_id} r={r} />
                        ))}
                      </div>
                    </section>
                  );
                })
              )}

              <div className="section-head">
                <h2>{$t('od.pages.Overview.letzteEinsaetze')}</h2>
                <Link to={`${base}/einsaetze`} className="small">
                  {$t('od.pages.Overview.alleEinsaetze')}
                </Link>
              </div>
              <RecentOps ops={ops.slice(0, 8)} names={names} />
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}

function TodayCard({ r }: { r: OdTodayRow }) {
  const { base } = useOd();
  return (
    <Link to={`${base}/objekte/${r.property_id}`} className={`card od-today-card od-${r.status}`}>
      <div className="od-today-name">{r.name}</div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <DayBadge status={r.status} />
        {r.due > 0 && (
          <span className="muted small">
            {$tj('od.pages.Overview.vonLeistungenHeute', { done: r.done, due: r.due })}
          </span>
        )}
        {r.overdue > 0 && <span className="muted small">{r.overdue}{$t('od.pages.Overview.ueberfaellig2')}</span>}
      </div>
    </Link>
  );
}

function RecentOps({ ops, names }: { ops: OdOperation[]; names: Map<string, string> }) {
  if (!ops.length) return <div className="card empty">{$t('od.pages.Overview.dieseWocheNochKeine')}</div>;
  return (
    <div className="table-wrap">
      <table className="od-ops">
        <thead>
          <tr>
            <th>{$t('od.pages.Overview.zeit')}</th>
            <th>{$t('od.pages.Overview.objekt')}</th>
            <th>{$t('od.pages.Overview.leistungen')}</th>
            <th>{$t('od.pages.Overview.von2')}</th>
          </tr>
        </thead>
        <tbody>
          {ops.map((o) => (
            <tr key={o.id} className={o.canceled ? 'od-canceled' : undefined}>
              <td>
                {fmtDayLong(dayOf(o.started_at))} · {fmtTimeB(o.started_at)}
              </td>
              <td className="wrap">{names.get(o.property_id) ?? '—'}</td>
              <td className="wrap">{o.canceled ? <span className="badge red">{$t('od.pages.Overview.storniert')}</span> : o.services.map((s) => s.name).join(' · ') || '—'}</td>
              <td className="muted">{o.performer_name ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
