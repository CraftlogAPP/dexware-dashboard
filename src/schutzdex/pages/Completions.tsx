import { useRef, useState } from 'react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { ExcelButton } from '../../components/ExcelButton';
import { LoadGuard, useAsync } from '../../components/ui';
import { LadeHinweis } from '../../components/LadeHinweis';
import { fmtDateTime } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { proFuerGrenze } from '../../lib/proStand';
import { fetchBriefings, fetchCompletions, fetchMembers } from '../api';
import { CheckBadge } from '../badges';
import { exportBriefings } from '../exportActions';
import { briefingTitleMap, nameMap } from '../labels';
import { MAX_NACHWEISE_JE_DRUCK, ladeNachweise, nachweiseHtml } from '../nachweisPdf';
import { schutzProStand } from '../pro';
import type { Completion } from '../types';

export function Completions() {
  const { app, client, session } = useAppAuth();
  const { data: org } = useOrg();
  const [memberId, setMemberId] = useState('');
  const [fehler, setFehler] = useState('');
  const [hinweis, setHinweis] = useState('');
  const lock = useRef(false);

  /** Nachweis-PDF wie in der App: Gratis mit Wasserzeichen, Pro ohne; Pro unklar → „gleich nochmal“. */
  async function drucken(ids: string[]) {
    if (lock.current || ids.length === 0) return;
    lock.current = true;
    setFehler('');
    setHinweis('');
    try {
      const offen = await openReportWindowAfter(async () => {
        const [pro, zeilen, stamm] = await Promise.all([
          schutzProStand(app, session ?? null).then(proFuerGrenze),
          ladeNachweise(client, ids),
          baseState.data ?? stammdaten(), // Namen und Titel gehören in den Nachweis: ohne sie wird nicht gedruckt
        ]);
        const o = org?.org as unknown as { name?: string; land?: string | null; branche?: string | null } | undefined;
        return nachweiseHtml(
          zeilen,
          { orgName: o?.name ?? '—', land: o?.land ?? null, branche: o?.branche ?? null },
          { mitarbeiter: nameMap(stamm.members), unterweisungen: briefingTitleMap(stamm.briefings) },
          { pro },
        );
      });
      if (!offen) setFehler('Der Browser hat das Druckfenster blockiert. Bitte Pop-ups für dashboard.dexware.app erlauben und erneut versuchen.');
      else setHinweis(pdfSaveHint());
    } catch (e) {
      setFehler(e instanceof Error ? e.message : String(e));
    } finally {
      lock.current = false;
    }
  }

  // Stammdaten für Namens-Auflösung — einmal laden, nicht pro Filterwechsel.
  const stammdaten = async () => {
    const [members, briefings] = await Promise.all([
      fetchMembers(client),
      fetchBriefings(client),
    ]);
    return { members, briefings };
  };
  const baseState = useAsync(stammdaten, [client]);

  const compState = useAsync<Completion[]>(
    () => fetchCompletions(client, { memberId: memberId || undefined }),
    [client, memberId],
  );

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Nachweise</h1>
        <div className="spacer" />
        {/* ganzer Betrieb (der Mitarbeiter-Filter unten gilt nicht) — deshalb im Kopf, nicht in der Filterzeile */}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <ExcelButton
            onExport={() => exportBriefings(client, org?.org)}
            title="Alle Unterweisungen als Excel-Datei: Übersicht Mitarbeiter × Unterweisung, wer bis wann unterwiesen werden muss, alle Nachweise"
          />
        </div>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Unterweisungs-Nachweise mit Verständnis-Check, Klarname und Geräteinfo — einmal gespeichert,
        lassen sie sich nicht mehr ändern. Die Unterschrift steht im PDF des Nachweises (Knopf „PDF“), nicht in dieser Liste.
      </p>
      {fehler && <div className="error-box">{fehler}</div>}
      {hinweis && <div className="info-box">{hinweis}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <label className="field" style={{ flex: 2, minWidth: 200, marginBottom: 0 }}>
            Mitarbeiter
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Alle Mitarbeiter</option>
              {(baseState.data?.members ?? []).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <LadeHinweis state={baseState} text="Namen und Titel ließen sich gerade nicht laden. In der Liste steht dort „—“." />
      <LoadGuard state={compState}>
        {(completions) => {
          const memberNames = nameMap(baseState.data?.members ?? []);
          const briefingTitles = briefingTitleMap(baseState.data?.briefings ?? []);
          return completions.length === 0 ? (
            <div className="card empty">
              {memberId
                ? 'Für diesen Mitarbeiter gibt es noch keine Nachweise.'
                : 'Noch keine Nachweise. Ein Nachweis entsteht, wenn ein Mitarbeiter eine Unterweisung in der App oder unter „Vor Ort“ durchgeht und unterschreibt.'}
            </div>
          ) : (
            <>
              <div className="row" style={{ alignItems: 'center', marginBottom: 8 }}>
                <span className="muted small">{completions.length} Nachweise</span>
                <div className="spacer" />
                {completions.length > 1 && completions.length <= MAX_NACHWEISE_JE_DRUCK && (
                  <button
                    className="btn ghost small"
                    onClick={() => drucken(completions.map((c) => c.id))}
                    title="Alle angezeigten Nachweise in einem PDF — je Nachweis eine Seite (z. B. nach dem Mitarbeiter gefiltert als Unterweisungsakte)"
                  >
                    Alle angezeigten als PDF
                  </button>
                )}
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Abgeschlossen</th>
                      <th>Mitarbeiter</th>
                      <th>Unterweisung</th>
                      <th>Verständnis-Check</th>
                      <th>Unterschrieben als</th>
                      <th>Gerät</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {completions.map((c) => (
                      <tr key={c.id}>
                        <td>{fmtDateTime(c.abgeschlossen_am)}</td>
                        <td>
                          {(c.member_id ? memberNames.get(c.member_id) : null) ?? '—'}
                        </td>
                        <td className="wrap">
                          {(c.briefing_id ? briefingTitles.get(c.briefing_id) : null) ??
                            '—'}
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
                        <td className="muted">{c.signed_name ?? '—'}</td>
                        <td className="muted small wrap">{c.device_info ?? '—'}</td>
                        <td>
                          <button className="btn ghost small" onClick={() => drucken([c.id])} title="Nachweis mit Unterschrift drucken oder als PDF speichern">
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
