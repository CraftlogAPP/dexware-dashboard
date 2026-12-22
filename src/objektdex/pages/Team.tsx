// Team: Mitglieder, Team-Code (ein Code für alle, 30 Tage), Mitglieder entfernen, Verwalter ernennen.
// Rechte wie in der App (ObjektDex/mobile/src/screens/TeamScreen.tsx) — der Server prüft jede Aktion selbst:
//   Inhaber  — Team-Code, Mitarbeiter UND Verwalter entfernen, Verwalter ernennen/zurückstufen
//   Verwalter — Team-Code, nur Mitarbeiter entfernen; seit 12.12.2026 auch Objekte und Leistungen (eigene Seiten)
//   Mitarbeiter — nur die Liste sehen
import { useState } from 'react';
import { LoadGuard, useAsync } from '../../components/ui';
import { useOd } from '../context';
import type { OdMember } from '../types';
import { CopyButton, fmtDateTimeB, fmtDayOf } from '../parts';
import { PRO_UNKLAR } from '../../lib/proStand';
import { $t, $tj, $modulText } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';

const $RENEW_TEXT = () => $t('od.pages.Team.neuenTeamCodeErzeugen');
let RENEW_TEXT = $RENEW_TEXT();
$modulText(() => (RENEW_TEXT = $RENEW_TEXT()));

export function Team() {
  const { data, role } = useOd();
  const owner = role === 'owner';
  const manages = owner || role === 'admin';
  const state = useAsync(async () => {
    // Einladen ist Pro (wie die App: TeamScreen zeigt den Code nur mit Pro). Unklare Auskunft: letzter sicherer Stand,
    // gibt es keinen, kein Code, sondern „gleich nochmal“ (vorher: Code trotzdem). Mitglieder bleiben immer sichtbar.
    const pro = manages ? await data.proStatus() : null;
    const [members, code] = await Promise.all([data.listMembers(), manages && pro === true ? data.teamCode(false).catch(() => null) : Promise.resolve(null)]);
    return { members, code, ohnePro: manages && pro === false, proUnklar: manages && pro === null };
  }, [data, manages]);
  const [busy, setBusy] = useState(false);

  async function act(fn: () => Promise<unknown>, ask: string): Promise<boolean> {
    if (!window.confirm(ask)) return false;
    setBusy(true);
    try {
      await fn();
      state.reload();
      return true;
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: OdMember, codeActive: boolean) {
    const ok = await act(() => data.removeMember(m.membership_id), $t('od.pages.Team.ausDemTeamEntfernen', { email: m.email }));
    // Der Team-Code gilt 30 Tage für beliebig viele Beitritte — wer entfernt wurde, kennt ihn meist (wie in der App).
    if (ok && codeActive) {
      await act(
        () => data.teamCode(true),
        $t('od.pages.Team.kenntVermutlichDenAktuellen', { email: m.email, RENEW_TEXT }),
      );
    }
  }

  /** Darf ich dieses Mitglied entfernen? Inhaber: alle außer sich selbst · Verwalter: nur Mitarbeiter. */
  const canRemove = (m: OdMember) => m.role !== 'owner' && (owner || (role === 'admin' && m.role === 'worker'));

  return (
    <>
      <h1>{$t('od.pages.Team.team')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.Team.derInhaberUndDie')}
      </p>
      <LoadGuard state={state}>
        {({ members, code, ohnePro, proUnklar }) => {
          const codeActive = !!code && new Date(code.expires_at).getTime() > Date.now();
          return (
            <>
              {ohnePro && (
                <div className="info-box">
                  {$t('od.pages.Team.mitarbeiterEinladenGehoertZu')}
                </div>
              )}
              {proUnklar && (
                <div className="info-box">
                  {PRO_UNKLAR}{" "}
                  <button className="btn ghost small" onClick={() => state.reload()}>
                    {$t('od.pages.Team.erneutPruefen')}
                  </button>
                </div>
              )}
              {manages && code && (
                <div className="card od-code">
                  <div>
                    <div className="muted small">{$t('od.pages.Team.teamCodeInDer')}</div>
                    <div className="od-code-value mono">{code.code}</div>
                    <div className="muted small">
                      {$tj('od.pages.Team.gueltigBisGenutzt', { fmtDayOf: fmtDayOf(code.expires_at), use_count: code.use_count })}
                    </div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <CopyButton text={code.code} />
                    <button className="btn ghost small" disabled={busy} onClick={() => void act(() => data.teamCode(true), RENEW_TEXT)}>
                      {$t('od.pages.Team.neuerCode')}
                    </button>
                  </div>
                </div>
              )}
              <div className="table-wrap">
                <table className="od-ops od-mit-text">
                  <thead>
                    <tr>
                      <th>{$t('od.pages.Team.eMail')}</th>
                      <th>{$t('od.pages.Team.rolle')}</th>
                      <th>{$t('od.pages.Team.dabeiSeit')}</th>
                      {manages && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => (
                      <tr key={m.membership_id}>
                        <td className="wrap">{m.email}</td>
                        <td>
                          {m.role === 'owner' ? (
                            <span className="badge green">{$t('od.pages.Team.inhaber')}</span>
                          ) : m.role === 'admin' ? (
                            <span className="badge">{$t('od.pages.Team.verwalter')}</span>
                          ) : (
                            <span className="badge">{$t('od.pages.Team.mitarbeiter')}</span>
                          )}
                        </td>
                        <td className="muted" data-l={$t('od.pages.Team.dabeiSeit')}>{fmtDateTimeB(m.joined_at)}</td>
                        {manages && (
                          <td className="od-knoepfe">
                            <div className="row" style={{ gap: 6 }}>
                              {owner && m.role === 'worker' && (
                                <button
                                  className="btn ghost small"
                                  disabled={busy}
                                  onClick={() =>
                                    void act(
                                      () => data.setMemberRole(m.user_id, 'admin'),
                                      $t('od.pages.Team.zumVerwalterMachenVerwalter', { email: m.email }),
                                    )
                                  }
                                >
                                  {$t('od.pages.Team.zumVerwalter')}
                                </button>
                              )}
                              {owner && m.role === 'admin' && (
                                <button
                                  className="btn ghost small"
                                  disabled={busy}
                                  onClick={() => void act(() => data.setMemberRole(m.user_id, 'worker'), $t('od.pages.Team.dieVerwalterRechteEntziehen', { email: m.email, email2: m.email }))}
                                >
                                  {$t('od.pages.Team.rechteEntziehen')}
                                </button>
                              )}
                              {canRemove(m) && (
                                <button className="btn ghost small od-danger" disabled={busy} onClick={() => void remove(m, codeActive)}>
                                  {$t('od.pages.Team.entfernen')}
                                </button>
                              )}
                            </div>
                          </td>
                        )}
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
