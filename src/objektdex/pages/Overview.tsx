// Heute: was ist zu tun — je Objekt die Leistungen: rot überfällig (seit wann), orange offen, grün erledigt (wann, von wem).
// Zahlen und Status: Datenbank (today_overview); welche Leistung dahintersteckt: ../heute.ts.
import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { useOd } from '../context';
import { fmtDayLong, fmtTimeB } from '../parts';
import { aeltesterTermin, heuteObjekt, type HeuteAufgabe } from '../heute';
import { addDays, dayOf, formatTagKurz, isoDow, todayBerlin, WEEKDAY_SHORT, type Day, type DayStatus } from '../turnus';
import type { OdOperation, OdProperty, OdService, OdTodayRow } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import { dexwareAngeboteSichtbar } from '../betrieb.ts';
import '../../i18n/de/od-pages.ts';

const ORDER: DayStatus[] = ['overdue', 'open', 'done', 'none'];
const HEAD: Record<DayStatus, string> = { get overdue() { return $t('od.pages.Overview.ueberfaellig'); }, get open() { return $t('od.pages.Overview.offen'); }, get done() { return $t('od.pages.Overview.erledigt'); }, get none() { return $t('od.pages.Overview.heuteNichtsFaellig'); } };

// Objekte, Leistungen und ältere Erledigungen ändern sich selten: höchstens alle 5 Minuten neu laden, nicht bei jeder
// Live-Aktualisierung (alle 30 s).
const STAMM_MS = 5 * 60_000;
/** höchstens so viele Objekte einzeln nachfragen; bei den übrigen stehen die Zahlen des Servers */
const NACHLADEN_MAX = 24;
interface Stamm {
  bis: number;
  props: Map<string, OdProperty>;
  services: OdService[];
  letzte: Map<string, Map<string, string | null>>;
}

export function Overview() {
  const { data, orgName, base, role } = useOd();
  const today = todayBerlin();
  const stamm = useRef<{ data: typeof data; today: string; wert: Stamm } | null>(null);
  const state = useAsync(async () => {
    const opsAb = addDays(today, -7);
    const alt = stamm.current;
    const frisch = alt && alt.data === data && alt.today === today && alt.wert.bis > Date.now() ? alt.wert : null;
    const [rows, ops, defects, st] = await Promise.all([
      data.todayOverview(today),
      data.listOperations({ from: opsAb, to: today }),
      data.listDefects(),
      frisch ??
        Promise.all([data.listProperties(), data.listServices()]).then(
          ([props, services]): Stamm => ({ bis: Date.now() + STAMM_MS, props: new Map(props.map((p) => [p.id, p])), services, letzte: new Map() }),
        ),
    ]);
    stamm.current = { data, today, wert: st };
    const rechne = (r: OdTodayRow) => heuteObjekt(r, st.services, ops, today, opsAb, st.letzte.get(r.property_id));
    const aufgaben = new Map(rows.map((r) => [r.property_id, rechne(r)]));
    const fehlt = rows.filter((r) => r.status !== 'none' && aufgaben.get(r.property_id)?.nachladen).slice(0, NACHLADEN_MAX);
    for (let i = 0; i < fehlt.length; i += 6) {
      await Promise.all(
        fehlt.slice(i, i + 6).map(async (r) => {
          try {
            st.letzte.set(r.property_id, new Map((await data.sollIst(r.property_id, today, today)).map((x) => [x.service_id, x.last_done])));
            aufgaben.set(r.property_id, rechne(r));
          } catch {
            /* dann stehen bei diesem Objekt nur die Zahlen */
          }
        }),
      );
    }
    return { rows, ops, props: st.props, aufgaben: new Map([...aufgaben].map(([id, a]) => [id, a.aufgaben])), openDefects: defects.filter((d) => d.status === 'open').length };
  }, [data, today]);
  useLiveRefresh([state.refresh]);

  return (
    <>
      <h1>{$t('od.pages.Overview.heute')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('od.pages.Overview.liveAusDerObjektdex', { orgName, fmtDayLong: fmtDayLong(today) })}
      </p>
      <LoadGuard state={state}>
        {({ rows, ops, props, aufgaben, openDefects }) => {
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
                  // am längsten überfällig zuerst
                  if (st === 'overdue') list.sort((a, b) => aeltesterTermin(aufgaben.get(a.property_id)).localeCompare(aeltesterTermin(aufgaben.get(b.property_id))));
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
                      <div className="od-tag">
                        {list.map((r) => (
                          <TagZeile key={r.property_id} r={r} adresse={props.get(r.property_id)?.address} aufgaben={aufgaben.get(r.property_id) ?? null} heute={today} />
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

function TagZeile({ r, adresse, aufgaben, heute }: { r: OdTodayRow; adresse?: string | null; aufgaben: HeuteAufgabe[] | null; heute: Day }) {
  const { base } = useOd();
  return (
    <Link to={`${base}/objekte/${r.property_id}`} className={`od-tag-zeile od-${r.status}`}>
      <span className="od-tag-objekt">
        <b>{r.name}</b>
        {adresse && adresse !== r.name && <span className="muted small">{adresse}</span>}
      </span>
      {aufgaben?.length ? (
        <span className="od-tag-aufgaben">
          {aufgaben.map((a) => (
            <span key={a.id} className={`od-tag-aufgabe od-${a.art}`}>
              <span className={`od-dot od-dot-${a.art}`} aria-hidden />
              <span className="od-tag-leistung">{a.name}</span>
              <span className="od-tag-wann">
                {a.art === 'overdue'
                  ? $t('od.pages.Overview.ueberfaelligSeit', { tag: formatTagKurz(a.seit ?? '') })
                  : a.art === 'open'
                    ? a.abfuhr
                      ? a.abfuhr > heute ? $t('od.turnus.rausAbfuhr', { tag: `${WEEKDAY_SHORT[isoDow(a.abfuhr)]} ${formatTagKurz(a.abfuhr)}` }) : $t('od.turnus.abfuhrHeute')
                      : $t('od.pages.Overview.heuteFaellig')
                    : a.einsatz
                      ? [fmtTimeB(a.einsatz.started_at), a.einsatz.performer_name].filter(Boolean).join(' · ')
                      : $t('od.pages.Overview.erledigt')}
              </span>
            </span>
          ))}
        </span>
      ) : (
        <span className="od-tag-aufgaben muted small">
          {r.due > 0 && <span>{$tj('od.pages.Overview.vonLeistungenHeute', { done: r.done, due: r.due })}</span>}
          {r.overdue > 0 && (
            <span>
              {r.overdue}
              {$t('od.pages.Overview.ueberfaellig2')}
            </span>
          )}
        </span>
      )}
      <span className="od-tag-pfeil" aria-hidden>
        ›
      </span>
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
