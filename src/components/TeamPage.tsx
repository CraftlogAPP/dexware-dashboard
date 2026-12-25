import { PRO_HOW } from '../winterdex/pro';
import { GlaetteFruehwarnung } from '../winterdex/GlaetteFruehwarnung';
import { faehigFuer } from '../winterdex/wetterFaehig';
import { StreumittelKarte } from '../winterdex/StreumittelKarte';
import { ErfassungKarte } from '../winterdex/ErfassungKarte';
import { PRO_UNKLAR, orgProStand } from '../lib/proStand';
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from './OrgContext';
import {
  createInvite,
  fetchMembers,
  fetchSeats,
  fetchTeamCode,
  removeMember,
  setMemberRole,
  VERWALTER_APPS,
  verwalterFrage,
  updateOrg,
  type Member,
  type Org,
  roleLabel,
  type TeamCode,
} from '../lib/orgApi';
import { LoadGuard, useAsync } from './ui';
import { FormDialog, s, type FieldDef, type FormValues } from './form';
import { fmtDate } from '../lib/format';
import { inSuite } from '../apps/registry';
import { prueffristAusEingabe, prueffristText } from '../lib/prueffrist';
import { landWahl } from '../lib/landName';
import { geaendertSeit } from '../lib/nurGeaendert';
import { useStaende } from '../lib/useStaende';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

type BetriebStand = Parameters<typeof updateOrg>[2];

/** Was beim Inhaber bleibt, wenn er einen Verwalter ernennt (Rückfrage wie die App) */
const BESTAND: Record<string, string> = {
  get leiterdex() { return $t('rahmen.components.TeamPage.standorteUndLeitern'); },
  get feuerdex() { return $t('rahmen.components.TeamPage.standorteUndFeuerloescher'); },
  get gurtdex() { return $t('rahmen.components.TeamPage.standorteUndPsaArtikel'); },
  get hebedex() { return $t('rahmen.components.TeamPage.standorteUndTeile'); },
  get toredex() { return $t('rahmen.components.TeamPage.objekteUndTore'); },
  get geruestdex() { return $t('rahmen.components.TeamPage.baustellenUndGerueste'); },
  get regaldex() { return $t('rahmen.components.TeamPage.lagerUndRegale'); },
  get spieldex() { return $t('rahmen.components.TeamPage.spielplaetzeUndGeraete'); },
  get winterdex() { return $t('rahmen.components.TeamPage.objekteUndStornos'); },
};

/** Team-Seite — Mitgliederliste + Beitrittscode; identisch in allen Dex-Apps. */
export function TeamPage() {
  const { app, client, session } = useAppAuth();
  const { data: orgCtx, reload: reloadOrg } = useOrg();
  const isOwner = orgCtx?.role === 'owner';
  // Verwalter (Rolle „admin“, Apps in VERWALTER_APPS) dürfen am Server den Team-Code sehen/erneuern und Mitarbeiter entfernen.
  const isAdmin = orgCtx?.role === 'admin';
  const canTeam = isOwner || isAdmin;

  const state = useAsync<Member[]>(() => fetchMembers(client), [client]);
  // Team-Code (ein Code für alle, 30 Tage) + belegte Plätze — nur Inhaber; null = App kennt das noch nicht.
  // Apps mit „Team nur mit Pro“ (teamNeedsPro, wie TeamScreen der App): Code NUR bei sicherem Pro. Unklar (Abo-Dienst
  // gestört) → letzter sicherer Stand dieses Kontos, gibt es keinen: Hinweis „gleich nochmal“ statt Code (früher: Code).
  // Mitglieder bleiben in jedem Fall sichtbar und verwaltbar; den Beitritt prüft zusätzlich der Server.
  const team = useAsync<{ code: TeamCode | null; seats: { limit: number; members: number } | null; needsPro?: boolean; proUnklar?: boolean }>(
    async () => {
      if (!canTeam) return { code: null, seats: null };
      if (app.teamNeedsPro) {
        const pro = await orgProStand(client, app.id, true);
        if (pro === false) return { code: null, seats: null, needsPro: true };
        if (pro === null) return { code: null, seats: null, proUnklar: true };
      }
      return { code: await fetchTeamCode(client), seats: await fetchSeats(client, app.teamSeats?.fallbackLimit) };
    },
    [client, canTeam, app.id, app.teamSeats?.fallbackLimit, app.teamNeedsPro],
  );
  /** Kein Code, weil Pro fehlt oder gerade nicht prüfbar ist — dann auch keinen Einmal-Beitrittscode anbieten. */
  const proSperre = !!team.data?.needsPro || !!team.data?.proUnklar;
  // Eigene Team-Stufen der App (Registry) — sonst der bisherige Standard-Text
  const tiers = app.teamSeats;
  const solo = !!tiers && team.data?.seats?.limit === 0;
  const [renewBusy, setRenewBusy] = useState(false);
  // PrüfDex: Mitarbeiter heißen „Prüfer“; Betriebe ohne Land-Spalte (PrüfDex) nur mit Namen bearbeiten.
  const workerLabel = app.id === 'pruefdex' ? 'Prüfer' : $t('rahmen.components.TeamPage.mitarbeiter');
  const hasLand = !!orgCtx && 'land' in orgCtx.org && !!orgCtx.org.land;
  // LeiterDex: Prüffrist der regelmäßigen Prüfung je Betrieb (wie die App, nur Inhaber; nur wenn die Spalte da ist)
  const hatPrueffrist = app.id === 'leiterdex' && !!orgCtx && 'expert_interval_days' in orgCtx.org;
  const prueffrist = hatPrueffrist ? (orgCtx!.org as unknown as { expert_interval_days?: number }).expert_interval_days : undefined;

  async function onRenew() {
    if (
      !window.confirm(
        $t('rahmen.components.TeamPage.neuenTeamCodeErzeugen'),
      )
    )
      return;
    setRenewBusy(true);
    try {
      await fetchTeamCode(client, true);
      team.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setRenewBusy(false);
    }
  }

  const [inviteCode, setInviteCode] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // Stand beim Öffnen: Das Speichern schickt nur, was hier geändert wurde (Name, Land und Prüffrist einzeln)
  const [editingOrg, setEditingOrg] = useState<BetriebStand | null>(null);
  const mitStaenden = useStaende<BetriebStand>();

  async function onSaveOrg(v: FormValues) {
    if (!orgCtx || !editingOrg) throw new Error($t('rahmen.components.TeamPage.keinBetriebGeladen'));
    const neu: BetriebStand = {
      name: s(v.name),
      ...(hasLand ? { land: s(v.land) as Org['land'] } : {}),
      ...(hatPrueffrist ? { expert_interval_days: prueffristAusEingabe(v.expert_interval_days) } : {}),
    };
    await mitStaenden(orgCtx.org.id, editingOrg, neu, (staende) => updateOrg(client, orgCtx.org.id, geaendertSeit(staende, neu)));
    reloadOrg();
  }

  // Verwalter ernennen / zurückstufen — wie die App, nur Inhaber, nur Apps mit Verwalter-Rolle am Server
  const kannRollen = isOwner && VERWALTER_APPS.has(app.id);
  const [rolleBusy, setRolleBusy] = useState<string | null>(null);
  async function onRolle(m: Member) {
    const befoerdern = m.role !== 'admin';
    if (!window.confirm(verwalterFrage(m.email, befoerdern, workerLabel, BESTAND[app.id] ?? $t('rahmen.components.TeamPage.derBestand')))) return;
    setRolleBusy(m.user_id);
    try {
      await setMemberRole(client, m.user_id, befoerdern ? 'admin' : 'worker');
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setRolleBusy(null);
    }
  }

  async function onRemove(m: Member) {
    if (
      !window.confirm(
        $t('rahmen.components.TeamPage.wirklichAusDemBetrieb', { email: m.email }),
      )
    )
      return;
    try {
      await removeMember(client, m.membership_id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function onCreateInvite() {
    setInviteBusy(true);
    setInviteError(null);
    setCopied(false);
    try {
      setInviteCode(await createInvite(client));
    } catch (e) {
      setInviteError(e instanceof Error ? e.message : String(e));
    } finally {
      setInviteBusy(false);
    }
  }

  async function onCopy() {
    if (!inviteCode) return;
    try {
      await navigator.clipboard.writeText(inviteCode);
      setCopied(true);
    } catch {
      // Clipboard nicht verfügbar (z. B. http) — Code steht sichtbar daneben.
    }
  }

  return (
    <>
      <h1>{$t('rahmen.components.TeamPage.team')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('rahmen.components.TeamPage.inhaberVerwaltenDenBetrieb', { workerLabel })}
      </p>

      {orgCtx && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-head" style={{ margin: 0 }}>
            <h2>{$t('rahmen.components.TeamPage.betrieb')}</h2>
            {isOwner && (
              <button className="btn ghost small" onClick={() => setEditingOrg({ name: orgCtx.org.name, land: orgCtx.org.land, expert_interval_days: prueffrist })}>
                {$t('rahmen.components.TeamPage.bearbeiten')}
              </button>
            )}
          </div>
          <p style={{ marginBottom: 0 }}>
            {orgCtx.org.name}
            {hasLand && <span className="muted"> · {orgCtx.org.land}</span>}
            {orgCtx.org.address && <span className="muted"> · {orgCtx.org.address}</span>}
          </p>
          {hatPrueffrist && (
            <p className="muted small" style={{ marginBottom: 0 }}>
              {$t('rahmen.components.TeamPage.prueffristDerRegelmaessigenPruef')}<b>{prueffristText(prueffrist)}</b>{$t('rahmen.components.TeamPage.giltFuerAlleFaelligkeiten')}
            </p>
          )}
        </div>
      )}

      {canTeam && team.data?.needsPro && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-head" style={{ margin: 0 }}>
            <h2>{workerLabel}{$t('rahmen.components.TeamPage.einladen')}</h2>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            {$tj('rahmen.components.TeamPage.einladenIstTeilVon', { name: app.name, w: ' ' })}
            {app.id === 'winterdex'
              ? PRO_HOW
              : inSuite(app)
                ? $t('rahmen.components.TeamPage.proSchliesstDuHier', { name: app.name })
                : $t('rahmen.components.TeamPage.proSchliesstDuIn', { name: app.name })}
          </p>
        </div>
      )}

      {canTeam && team.data?.proUnklar && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-head" style={{ margin: 0 }}>
            <h2>{workerLabel}{$t('rahmen.components.TeamPage.einladen')}</h2>
          </div>
          <p className="muted" style={{ marginBottom: 8 }}>
            {PRO_UNKLAR}
          </p>
          <button className="btn ghost small" onClick={() => team.reload()}>
            {$t('rahmen.components.TeamPage.erneutPruefen')}
          </button>
        </div>
      )}

      {canTeam && team.data?.code && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-head" style={{ margin: 0 }}>
            <h2>{workerLabel}{$t('rahmen.components.TeamPage.einladen')}</h2>
          </div>
          <p className="muted small">
            {$tj('rahmen.components.TeamPage.einTeamCodeFuer', { workerLabel, name: app.name })}
          </p>
          <div className="row">
            <span className="badge live mono" style={{ fontSize: 18 }}>
              {team.data.code.code}
            </span>
            <button
              className="btn ghost small"
              onClick={() => {
                void navigator.clipboard?.writeText(team.data!.code!.code).then(() => setCopied(true), () => {});
              }}
            >
              {copied ? (
                <>
                  <Check className="i" aria-hidden />{$t('rahmen.components.TeamPage.kopiert')}
                </>
              ) : (
                <>
                  <Copy className="i" aria-hidden />{$t('rahmen.components.TeamPage.kopieren')}
                </>
              )}
            </button>
            <button className="btn ghost small" onClick={() => void onRenew()} disabled={renewBusy}>
              {renewBusy ? $t('rahmen.components.TeamPage.erzeuge') : $t('rahmen.components.TeamPage.neuenCodeErzeugen')}
            </button>
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>
            {$tj('rahmen.components.TeamPage.gueltigBisEingeloest', { fmtDate: fmtDate(team.data.code.expires_at), use_count: team.data.code.use_count })}
            {team.data.seats && (
              <>
                {' · '}
                {solo ? (
                  <b>{tiers!.solo}</b>
                ) : (
                  <b style={{ color: team.data.seats.members >= team.data.seats.limit ? 'var(--danger, #DC2626)' : undefined }}>
                    {$tj('rahmen.components.TeamPage.von', { members: team.data.seats.members, limit: team.data.seats.limit })}{tiers?.seatsWord ?? $t('rahmen.components.TeamPage.plaetzen')}{$t('rahmen.components.TeamPage.belegt')}
                  </b>
                )}
              </>
            )}
          </p>
          {team.data.seats && team.data.seats.members >= team.data.seats.limit - 2 && (
            <p className="small" style={{ marginBottom: 0 }}>
              {solo ? $t('rahmen.components.TeamPage.weitereMonteureBrauchenEin') : team.data.seats.members >= team.data.seats.limit ? $t('rahmen.components.TeamPage.deinTeamIstVoll') : $t('rahmen.components.TeamPage.deinTeamIstFast')}
              {tiers ? (
                <>
                  {$tj('rahmen.components.TeamPage.mehrPlaetzeGibtEs', { name: app.name })}<b>{tiers.tiers}</b>{$tj('rahmen.components.TeamPage.groesser', { w: ' ' })}
                  <a href="mailto:support@dexware.app">{$t('rahmen.components.TeamPage.supportDexwareApp')}</a>.
                </>
              ) : (
                <>
                  {$tj('rahmen.components.TeamPage.mehrPlaetzeGibtEs', { name: app.name })}<b>{$t('rahmen.components.TeamPage.team')}</b>{$tj('rahmen.components.TeamPage.bis50Oder', { w: ' ' })}
                  <b>{$t('rahmen.components.TeamPage.teamXl')}</b>{$t('rahmen.components.TeamPage.bis100Groesser')}<a href="mailto:support@dexware.app">{$t('rahmen.components.TeamPage.supportDexwareApp')}</a>.
                </>
              )}
            </p>
          )}
        </div>
      )}

      {isOwner && !team.loading && !team.data?.code && !proSperre && (
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="section-head" style={{ margin: 0 }}>
            <h2>{workerLabel}{$t('rahmen.components.TeamPage.einladen')}</h2>
          </div>
          <p className="muted small">
            {$tj('rahmen.components.TeamPage.erzeugeEinenBeitrittscode7', { name: app.name })}
          </p>
          {inviteError && <div className="error-box">{inviteError}</div>}
          <div className="row">
            <button
              className="btn"
              onClick={() => void onCreateInvite()}
              disabled={inviteBusy}
            >
              {inviteBusy ? $t('rahmen.components.TeamPage.erzeugeCode') : $t('rahmen.components.TeamPage.neuenBeitrittscodeErzeugen')}
            </button>
            {inviteCode && (
              <>
                <span className="badge live mono" style={{ fontSize: 16 }}>
                  {inviteCode}
                </span>
                <button className="btn ghost small" onClick={() => void onCopy()}>
                  {copied ? (
                    <>
                      <Check className="i" aria-hidden />{$t('rahmen.components.TeamPage.kopiert')}
                    </>
                  ) : (
                    <>
                      <Copy className="i" aria-hidden />{$t('rahmen.components.TeamPage.kopieren')}
                    </>
                  )}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      <LoadGuard state={state}>
        {(members) => (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{$t('rahmen.components.TeamPage.eMail')}</th>
                  <th>{$t('rahmen.components.TeamPage.rolle')}</th>
                  <th>{$t('rahmen.components.TeamPage.dabeiSeit')}</th>
                  {canTeam && <th></th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.membership_id}>
                    <td>
                      {/* lange Adressen brechen am Handy vor dem @ um statt mitten im Wort */}
                      {m.email.split('@')[0]}<wbr />{m.email.slice(m.email.split('@')[0].length)}
                    </td>
                    <td>
                      {m.role === 'owner' ? (
                        <span className="badge live">{$t('rahmen.components.TeamPage.inhaber')}</span>
                      ) : (
                        <span className={m.role === 'admin' ? 'badge amber' : 'badge'}>{roleLabel(m.role, workerLabel)}</span>
                      )}
                    </td>
                    <td className="muted">{fmtDate(m.joined_at)}</td>
                    {canTeam && (
                      <td>
                        {/* Sich selbst entfernen wäre ein Aussperren — nicht anbieten. Verwalter entfernen nur Mitarbeiter (Server-Regel). */}
                        {kannRollen && m.user_id !== session?.user.id && (m.role === 'admin' || m.role === 'worker') && (
                          <button
                            className="btn ghost small"
                            disabled={rolleBusy !== null}
                            onClick={() => void onRolle(m)}
                            style={{ marginRight: 8 }}
                          >
                            {rolleBusy === m.user_id ? $t('rahmen.components.TeamPage.einenMoment') : m.role === 'admin' ? $t('rahmen.components.TeamPage.verwalterRechteEntziehen') : $t('rahmen.components.TeamPage.zumVerwalterMachen')}
                          </button>
                        )}
                        {m.user_id !== session?.user.id && m.role !== 'owner' && (isOwner || m.role === 'worker') && (
                          <button
                            className="btn ghost small"
                            onClick={() => void onRemove(m)}
                          >
                            {$t('rahmen.components.TeamPage.entfernen')}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </LoadGuard>

      {/* Einstellungen für den ganzen Betrieb stehen unter den Personen (22.12.2026): Wer „Team“ öffnet, sucht zuerst Leute. */}
      {app.id === 'winterdex' && <div style={{ marginTop: 18 }}>
      {/* WinterDex: Uhrzeit der Glätte-Frühwarnung (Inhaber + Verwalter ändern; unsichtbar, solange die Spalte fehlt) — nur für
          Betriebe mit Wetter-Funktionen (DE/AT/CH, wetterFaehig.ts wie die App) */}
      {app.id === 'winterdex' && orgCtx && faehigFuer(orgCtx.org.land).glaetteWeckung && <GlaetteFruehwarnung client={client} orgId={orgCtx.org.id} darf={canTeam} />}

      {/* WinterDex: Streumittel ausblenden, die der Betrieb nicht verwendet (nur Inhaber + Verwalter; ohne Server-Update mit Hinweis) */}
      {app.id === 'winterdex' && orgCtx && <StreumittelKarte client={client} orgId={orgCtx.org.id} darf={canTeam} />}

      {/* WinterDex: beim Erfassen „Hand / Gerät / Fahrzeug“ fragen (Standard aus; nur Inhaber + Verwalter; ohne Server-Update mit Hinweis) */}
      {app.id === 'winterdex' && orgCtx && <ErfassungKarte client={client} orgId={orgCtx.org.id} darf={canTeam} />}
      </div>}

      {editingOrg && orgCtx && (
        <FormDialog
          title={$t('rahmen.components.TeamPage.betriebBearbeiten')}
          onClose={() => setEditingOrg(null)}
          onSave={onSaveOrg}
          fields={[
            { key: 'name', label: $t('rahmen.components.TeamPage.nameDesBetriebs'), required: true },
            ...(hasLand ? [{
              key: 'land',
              label: $t('rahmen.components.TeamPage.land'),
              kind: 'select',
              required: true,
              options: landWahl([
                { value: 'DE', label: $t('rahmen.components.TeamPage.deutschland') },
                { value: 'AT', label: $t('rahmen.components.TeamPage.oesterreich') },
                { value: 'CH', label: $t('rahmen.components.TeamPage.schweiz') },
              ], orgCtx.org.land),
            } as FieldDef] : []),
            ...(hatPrueffrist
              ? [
                  {
                    key: 'expert_interval_days',
                    label: $t('rahmen.components.TeamPage.prueffristDerRegelmaessigenPruef2'),
                    kind: 'number',
                    required: true,
                    hint: $t('rahmen.components.TeamPage.standard36512Monate'),
                  } as FieldDef,
                ]
              : []),
          ]}
          initial={{ name: orgCtx.org.name, land: orgCtx.org.land, expert_interval_days: String(prueffrist ?? 365) }}
        />
      )}
    </>
  );
}
