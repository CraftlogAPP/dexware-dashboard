import { useState } from 'react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { FormDialog, orNull, s, type FormValues } from '../../components/form';
import { einmalAnlegen, type Versuch } from '../../lib/einmal';
import { fmtDate, fmtDateTime } from '../../lib/format';
import {
  countAssignments,
  deleteMember,
  fetchBriefings,
  fetchCompletions,
  fetchMembers,
  insertMember,
  updateMember,
  type MemberInput,
} from '../api';
import { bueroStand } from '../bueroStand';
import { memberStatusBadge, memberStatusLabel } from '../vorOrt/due';
import { MEMBER_GATE_TEXT, memberGate, schutzProStand } from '../pro';
import { istGratisGrenze } from '../../lib/proStand';
import { useStaende } from '../../lib/useStaende';
import type { Briefing, Completion, Member } from '../types';

interface Data {
  members: Member[];
  briefings: Briefing[];
  completions: Completion[];
}

export function Members() {
  const { app, client, session } = useAppAuth();
  const { data: org } = useOrg();
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const mitStaenden = useStaende<MemberInput>();

  const state = useAsync<Data>(async () => {
    const [members, briefings, completions] = await Promise.all([
      fetchMembers(client),
      fetchBriefings(client),
      fetchCompletions(client),
    ]);
    return { members, briefings, completions };
  }, [client]);

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!org) throw new Error('Kein Betrieb geladen');
    const input = {
      name: s(v.name),
      taetigkeit: orNull(v.taetigkeit),
      email: orNull(v.email),
      telefon: orNull(v.telefon),
      eintritt_am: orNull(v.eintritt_am),
      aktiv: v.aktiv === true,
    };
    // Gratis-Grenze wie in der App: ohne Pro 2 aktive Mitarbeiter (neu anlegen oder wieder aktiv setzen).
    // Pro unklar → letzter sicherer Stand, sonst „gleich nochmal“ (vorher: im Zweifel erlaubt; ohne Sitzung gar nicht geprüft).
    const becomesActive = input.aktiv && (editing === 'new' || (!!editing && !editing.aktiv));
    const grenze = async () => {
      if (!becomesActive) return;
      const gate = await memberGate(client, () => schutzProStand(app, session ?? null));
      if (!gate.allowed) throw new Error(MEMBER_GATE_TEXT);
    };
    try {
      if (editing === 'new') {
        const anlegen = async (id: string) => {
          await grenze();
          await insertMember(client, org.org.id, input, id);
        };
        await einmalAnlegen(client, 'member', versuch, input, anlegen, (id) => updateMember(client, id, input));
      } else if (editing) {
        await grenze();
        await mitStaenden(editing.id, editing, input, (staende) => updateMember(client, editing.id, input, staende));
      }
    } catch (e) {
      // Lehnt der Server wegen der Gratis-Grenze ab (falls ein Nachtrag sie dort prüft): derselbe Hinweis
      if (istGratisGrenze(e)) throw new Error(MEMBER_GATE_TEXT);
      throw e;
    }
    state.reload();
  }

  async function onDelete(m: Member) {
    // Zuweisungen (Büro-Planung) nur erwähnen, wenn es für diese Person welche gibt
    const zuw = await countAssignments(client, { memberId: m.id });
    if (
      !window.confirm(
        `Mitarbeiter „${m.name}" wirklich löschen? Bereits erbrachte Nachweise bleiben mit erfasstem Namen erhalten${zuw ? '; ihre Zuweisungen werden entfernt' : ''}.`,
      )
    )
      return;
    try {
      await deleteMember(client, m.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>Mitarbeiter</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          ＋ Mitarbeiter anlegen
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        Mitarbeiter brauchen kein eigenes Konto — sie unterschreiben auf dem Gerät des Inhabers, in der App oder
        unter „Vor Ort“. Der Stand je Mitarbeiter wird wie in der App gerechnet.
      </p>

      <LoadGuard state={state}>
        {({ members, briefings, completions }) =>
          members.length === 0 ? (
            <div className="card empty">
              Noch keine Mitarbeiter. Leg oben mit „＋ Mitarbeiter anlegen“ den ersten an — oder in der SchutzDex-App.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Tätigkeit</th>
                    <th>Unterweisungen</th>
                    <th>Letzter Nachweis</th>
                    <th className="st">Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                  // Stand je Mitarbeiter wie in der App (jede Unterweisung, ein Jahr ab dem jüngsten Nachweis, nicht bestanden = offen)
                  const stand = bueroStand(members, briefings, completions);
                  return members.map((m) => {
                    const st = stand.jeMitarbeiter.get(m.id);
                    const ton = st?.state === 'expired' || st?.state === 'failed' ? 'red' : st?.state === 'ok' ? 'green' : st?.state === 'none' ? '' : 'amber';
                    const last = completions.find((c) => c.member_id === m.id);
                    return (
                      <tr key={m.id}>
                        <td className="wrap eng">
                          {m.name}
                          {m.email && <div className="muted small" style={{ overflowWrap: 'anywhere' }}>{m.email}</div>}
                        </td>
                        <td className="wrap eng muted">
                          {m.taetigkeit || (m.eintritt_am ? null : '—')}
                          {m.eintritt_am && <div className="small">Eintritt {fmtDate(m.eintritt_am)}</div>}
                        </td>
                        <td className="wrap">
                          {!st || st.state === 'none' ? (
                            <span className="muted">—</span>
                          ) : (
                            <>
                              <span className={`badge ${ton}`}>{memberStatusBadge(st)}</span>
                              <div className="muted small">{memberStatusLabel(st)}</div>
                            </>
                          )}
                        </td>
                        <td className="wrap eng muted">{last ? fmtDateTime(last.abgeschlossen_am) : '—'}</td>
                        <td>
                          <StatusBadge active={m.aktiv} />
                        </td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => setEditing(m)}>
                              Bearbeiten
                            </button>
                            <button className="btn ghost small" onClick={() => onDelete(m)}>
                              Löschen
                            </button>
                          </span>
                        </td>
                      </tr>
                    );
                  });
                  })()}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>

      {editing && (
        <FormDialog
          title={editing === 'new' ? 'Mitarbeiter anlegen' : `${editing.name} bearbeiten`}
          onClose={() => setEditing(null)}
          onSave={onSave}
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'taetigkeit', label: 'Tätigkeit', placeholder: 'z. B. Monteur' },
            { key: 'email', label: 'E-Mail' },
            { key: 'telefon', label: 'Telefon' },
            { key: 'eintritt_am', label: 'Eintritt am', kind: 'date' },
            { key: 'aktiv', label: 'Aktiv (bekommt Unterweisungen)', kind: 'checkbox' },
          ]}
          initial={
            editing === 'new'
              ? { aktiv: true }
              : {
                  name: editing.name,
                  taetigkeit: editing.taetigkeit ?? '',
                  email: editing.email ?? '',
                  telefon: editing.telefon ?? '',
                  eintritt_am: editing.eintritt_am ?? '',
                  aktiv: editing.aktiv,
                }
          }
        />
      )}
    </>
  );
}
