import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDateTime } from '../../lib/format';
import {
  countCompletionsSince,
  fetchBriefings,
  fetchCompletions,
  fetchMembers,
} from '../api';
import { CheckBadge } from '../badges';
import { briefingTitleMap, nameMap } from '../labels';
import { bueroStand } from '../bueroStand';
import { dueLabel } from '../vorOrt/due';
import type { Briefing, Completion, Member } from '../types';

interface OverviewData {
  members: Member[];
  briefings: Briefing[];
  completions: Completion[];
  /** Alle Nachweise (feste Spalten ohne Unterschrift) — Grundlage des Unterweisungs-Stands wie in der App. */
  allCompletions: Completion[];
  /** Nachweise der letzten 30 Tage — exakt per count. */
  comp30Count: number;
}

export function Overview() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();

  const state = useAsync<OverviewData>(async () => {
    const [members, briefings, allCompletions, comp30Count] = await Promise.all([
      fetchMembers(client),
      fetchBriefings(client),
      fetchCompletions(client),
      countCompletionsSince(client, new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
    ]);
    return { members, briefings, completions: allCompletions.slice(0, 10), allCompletions, comp30Count };
  }, [client]);

  return (
    <>
      <h1>Übersicht</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {orgCtx.org.name} · Unterweisungspflichten im Blick — live aus der
          SchutzDex-App.
        </p>
      )}

      <LoadGuard state={state}>
        {({ members, briefings, allCompletions, completions, comp30Count }) => {
          const activeMembers = members.filter((m) => m.aktiv);
          const memberNames = nameMap(members);
          const briefingTitles = briefingTitleMap(briefings);
          // Stand wie in der App: jede Unterweisung gilt für jeden aktiven Mitarbeiter, ein Jahr ab dem jüngsten
          // Nachweis, zuletzt nicht bestanden = offen (bueroStand → vorOrt/due.ts). Die Zuweisungen des Büros nutzt die App nicht.
          const stand = bueroStand(members, briefings, allCompletions);
          const faellig = [...stand.abgelaufen, ...stand.durchgefallen, ...stand.bald];
          const recent = completions.slice(0, 10);

          return (
            <>
              <div className="kpi-grid">
                <div className="kpi">
                  <div className="kpi-label">Aktive Mitarbeiter</div>
                  <div className="kpi-value">{activeMembers.length}</div>
                  <div className="kpi-sub">{members.length} insgesamt</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Unterweisungen</div>
                  <div className="kpi-value">{briefings.length}</div>
                  <div className="kpi-sub">erstellte Themen</div>
                </div>
                <div className="kpi">
                  <div className="kpi-label">Unterweisung abgelaufen</div>
                  <div className="kpi-value">{stand.mitarbeiterAbgelaufen}</div>
                  <div className="kpi-sub">
                    {[
                      stand.mitarbeiterAbgelaufen === 0 ? 'bei keinem Mitarbeiter' : 'Mitarbeiter betroffen',
                      stand.bald.length > 0 ? `${stand.bald.length} bald fällig` : '',
                      // wie die App neutral: noch nie gemacht ist offen, aber nicht „abgelaufen“
                      stand.nochNie > 0 ? `${stand.nochNie}× noch offen` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                {stand.mitarbeiterDurchgefallen > 0 && (
                  <div className="kpi">
                    <div className="kpi-label">Nicht bestanden</div>
                    <div className="kpi-value">{stand.mitarbeiterDurchgefallen}</div>
                    <div className="kpi-sub">Mitarbeiter betroffen · bitte wiederholen</div>
                  </div>
                )}
                <div className="kpi">
                  <div className="kpi-label">Nachweise 30 Tage</div>
                  <div className="kpi-value">{comp30Count}</div>
                  <div className="kpi-sub">unterschriebene Bestätigungen</div>
                </div>
              </div>

              {faellig.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>Fällige Unterweisungen</h2>
                    <Link to="mitarbeiter" className="small">
                      Alle Mitarbeiter →
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Mitarbeiter</th>
                          <th>Unterweisung</th>
                          <th className="st">Stand</th>
                        </tr>
                      </thead>
                      <tbody>
                        {faellig.slice(0, 10).map((z) => (
                          <tr key={`${z.memberId}|${z.briefingId}`}>
                            <td>{memberNames.get(z.memberId) ?? '—'}</td>
                            <td className="wrap">{briefingTitles.get(z.briefingId) ?? '—'}</td>
                            <td className="wrap">
                              {dueLabel(z.info)}{' '}
                              <span className={`badge ${z.info.state === 'soon' ? 'amber' : 'red'}`}>
                                {z.info.state === 'overdue' ? 'abgelaufen' : z.info.state === 'failed' ? 'nicht bestanden' : 'bald fällig'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>Letzte Nachweise</h2>
                <Link to="nachweise" className="small">
                  Alle Nachweise →
                </Link>
              </div>
              {recent.length === 0 ? (
                <div className="card empty">
                  Noch keine Nachweise. Sobald Mitarbeiter in der App oder unter „Vor Ort“ unterschreiben,
                  erscheint hier alles live.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Abgeschlossen</th>
                        <th>Mitarbeiter</th>
                        <th>Unterweisung</th>
                        <th>Verständnis-Check</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((c) => (
                        <tr key={c.id}>
                          <td>{fmtDateTime(c.abgeschlossen_am)}</td>
                          <td>
                            {(c.member_id
                              ? memberNames.get(c.member_id)
                              : null) ??
                              c.signed_name ??
                              '—'}
                          </td>
                          <td className="wrap">
                            {(c.briefing_id
                              ? briefingTitles.get(c.briefing_id)
                              : null) ?? '—'}
                            {c.briefing_version != null && (
                              <span className="muted small"> · v{c.briefing_version}</span>
                            )}
                          </td>
                          <td>
                            <CheckBadge passed={c.check_passed} />
                            {c.check_score != null && (
                              <span className="muted small"> {c.check_score} Punkte</span>
                            )}
                          </td>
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
