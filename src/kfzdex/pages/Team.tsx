import { useState } from 'react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate } from '../../lib/format';
import { fetchKfzTeamCode, fetchOrgMembers, kfzVerwalterFrage, renewKfzTeamCode, setKfzMemberAdmin, type KfzTeamCode } from '../api';
import type { OrgMember } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

/**
 * Eigene Team-Seite: KfzDex hat keine list_members/create_invite-RPCs wie die
 * anderen Dex-Apps, sondern EINEN dauerhaften Einladungscode je Betrieb.
 * Seit dem KfzDex-Nachtrag 13.11.2026 liegt er nicht mehr auf der org-Zeile (die jedes Mitglied liest), sondern kommt
 * nur über team_code() an Inhaber und Verwalter; Mitglieder sehen ihn nicht. Ohne Nachtrag alles wie bisher.
 * Verwalter ernennt der Inhaber in der App oder hier (set_member_admin). E-Mail-Adressen der Mitglieder sind clientseitig nicht auflösbar
 * (org_member trägt nur user_id) — angezeigt werden Rolle und Beitrittsdatum.
 */
export function Team() {
  const { client, session } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const isOwner = orgCtx?.role === 'owner';

  const state = useAsync<OrgMember[]>(() => fetchOrgMembers(client), [client]);
  const code = useAsync<KfzTeamCode>(() => fetchKfzTeamCode(client, isOwner), [client, isOwner]);
  const [renewBusy, setRenewBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Verwalter ernennen / entziehen — nur der Inhaber, wie in der App (Einstellungen → Team)
  const [rolleBusy, setRolleBusy] = useState<string | null>(null);
  async function onRolle(m: OrgMember) {
    const befoerdern = !m.is_admin;
    if (!window.confirm(kfzVerwalterFrage($t('kd.pages.Team.mitglied', { slice: m.user_id.slice(0, 8) }), befoerdern))) return;
    setRolleBusy(m.id);
    try {
      await setKfzMemberAdmin(client, m.id, befoerdern);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setRolleBusy(null);
    }
  }

  async function onRenew() {
    if (
      !window.confirm(
        $t('kd.pages.Team.neuenEinladungscodeErzeugenDer'),
      )
    )
      return;
    setRenewBusy(true);
    try {
      await renewKfzTeamCode(client);
      setCopied(false);
      code.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setRenewBusy(false);
    }
  }

  const teamCode = code.data?.code ?? null;

  return (
    <>
      <h1>{$t('kd.pages.Team.team')}</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {$tj('kd.pages.Team.alleMitgliederSehenUnd', { name: orgCtx.org.name })}
        </p>
      )}

      {teamCode && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="kpi-label">{$t('kd.pages.Team.einladungscode')}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: 1 }}>{teamCode}</div>
            <button
              className="btn ghost small"
              onClick={() => {
                void navigator.clipboard?.writeText(teamCode).then(() => setCopied(true), () => {});
              }}
            >
              {copied ? $t('kd.pages.Team.kopiert') : $t('kd.pages.Team.kopieren')}
            </button>
            {code.data?.canManage && (
              <button className="btn ghost small" onClick={() => void onRenew()} disabled={renewBusy}>
                {renewBusy ? $t('kd.pages.Team.erzeuge') : $t('kd.pages.Team.neuenCodeErzeugen')}
              </button>
            )}
          </div>
          <div className="muted small">
            {$t('kd.pages.Team.neueMitgliederTretenIn')}
          </div>
        </div>
      )}
      {!code.loading && code.data && !code.data.canManage && (
        <p className="muted small" style={{ marginBottom: 16 }}>
          {$t('kd.pages.Team.denEinladungscodeSehenDer')}
        </p>
      )}

      <LoadGuard state={state}>
        {(members) => (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{$t('kd.pages.Team.mitglied2')}</th>
                  <th>{$t('kd.pages.Team.rolle')}</th>
                  <th>{$t('kd.pages.Team.beigetreten')}</th>
                  {isOwner && <th></th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const me = m.user_id === session?.user.id;
                  return (
                    <tr key={m.id}>
                      <td>
                        {me ? (
                          <b>{session?.user.email}{$t('kd.pages.Team.du')}</b>
                        ) : (
                          <span className="muted">
                            {$tj('kd.pages.Team.mitglied3', { slice: m.user_id.slice(0, 8) })}
                          </span>
                        )}
                      </td>
                      <td>
                        {m.role === 'owner' ? (
                          <span className="badge green">{$t('kd.pages.Team.inhaber')}</span>
                        ) : m.is_admin ? (
                          <span className="badge">{$t('kd.pages.Team.verwalter')}</span>
                        ) : (
                          <span className="badge">{$t('kd.pages.Team.mitglied2')}</span>
                        )}
                      </td>
                      <td className="muted">{fmtDate(m.created_at)}</td>
                      {isOwner && (
                        <td>
                          {!me && m.role !== 'owner' && (
                            <button className="btn ghost small" disabled={rolleBusy !== null} onClick={() => void onRolle(m)}>
                              {rolleBusy === m.id ? $t('kd.pages.Team.einenMoment') : m.is_admin ? $t('kd.pages.Team.verwalterRechteEntziehen') : $t('kd.pages.Team.zumVerwalterMachen')}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
