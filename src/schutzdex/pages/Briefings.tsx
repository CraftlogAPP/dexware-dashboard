import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import {
  countBriefingCompletions,
  deleteBriefing,
  fetchAssignments,
  fetchBriefings,
} from '../api';
import type { Assignment, Briefing } from '../types';

interface Data {
  briefings: Briefing[];
  assignments: Assignment[];
}

export function Briefings() {
  const { app, client } = useAppAuth();

  const state = useAsync<Data>(async () => {
    const [briefings, assignments] = await Promise.all([
      fetchBriefings(client),
      fetchAssignments(client),
    ]);
    return { briefings, assignments };
  }, [client]);

  async function onDelete(b: Briefing) {
    try {
      const n = await countBriefingCompletions(client, b.id);
      const note =
        n > 0
          ? `${n} ${n === 1 ? 'Nachweis verweist' : 'Nachweise verweisen'} darauf — sie bleiben erhalten, verlieren aber den Bezug. `
          : '';
      if (
        !window.confirm(
          `Unterweisung „${b.titel}" wirklich löschen? ${note}${
            (state.data?.assignments ?? []).some((a) => a.briefing_id === b.id) ? 'Zugehörige Zuweisungen werden mitgelöscht.' : ''
          }`.trim(),
        )
      )
        return;
      await deleteBriefing(client, b.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
        <h1 style={{ margin: 0, marginRight: 'auto' }}>Unterweisungen</h1>
        <Link className="btn ghost" to={`/app/${app.id}/unterweisungen/vorschlaege`}>Welche Unterweisungen brauche ich?</Link>
        <Link className="btn" to={`/app/${app.id}/unterweisungen/neu`}>＋ Neue Unterweisung (KI)</Link>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Unterweisungen und Checklisten — mit KI oder selbst geschrieben, hier im Browser oder in der App; Titel anklicken zum
        Ansehen und Bearbeiten (neue Version). Durchgeführt und unterschrieben wird in der App oder unter „Vor Ort“.
      </p>

      <LoadGuard state={state}>
        {({ briefings, assignments }) => {
          // Spalte „Zuweisungen“ nur, wenn der Betrieb welche hat (Büro-Planung, die App nutzt sie nicht)
          const mitZuweisungen = assignments.length > 0;
          return briefings.length === 0 ? (
            <div className="card empty">
              Noch keine Unterweisungen. Du erstellst sie oben mit „Neue Unterweisung (KI)“ oder in der SchutzDex-App —
              danach stehen sie hier mit Version und Stand.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Titel</th>
                    <th>Thema</th>
                    <th>Tätigkeit</th>
                    <th>Version</th>
                    <th>Quelle</th>
                    {mitZuweisungen && <th>Zuweisungen</th>}
                    <th>Erstellt</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {briefings.map((b) => {
                    const assigned = assignments.filter(
                      (a) => a.briefing_id === b.id,
                    );
                    const openCount = assigned.filter(
                      (a) => a.status !== 'erledigt',
                    ).length;
                    return (
                      <tr key={b.id}>
                        <td className="wrap"><Link to={`/app/${app.id}/unterweisungen/${b.id}`}>{b.titel}</Link></td>
                        <td className="wrap muted">{b.thema ?? '—'}</td>
                        <td className="muted">{b.taetigkeit ?? '—'}</td>
                        <td className="muted">v{b.version}</td>
                        <td>
                          {b.generiert_von === 'ki' ? (
                            <span className="badge external">KI</span>
                          ) : (
                            <span className="badge">manuell</span>
                          )}
                        </td>
                        {mitZuweisungen && <td>
                          {assigned.length === 0 ? (
                            <span className="muted">—</span>
                          ) : (
                            <>
                              {assigned.length}
                              {openCount > 0 && (
                                <span className="muted small"> · {openCount} offen</span>
                              )}
                            </>
                          )}
                        </td>}
                        <td className="muted">{fmtDate(b.created_at)}</td>
                        <td>
                          <button className="btn ghost small" onClick={() => onDelete(b)}>
                            Löschen
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        }}
      </LoadGuard>
    </>
  );
}
