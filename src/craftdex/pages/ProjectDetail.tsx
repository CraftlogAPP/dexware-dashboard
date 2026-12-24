import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, num, orNull, s } from '../../components/form';
import { fmtDateTime, fmtNum } from '../../lib/format';
import { datenBild, oeffneDatenBild } from '../../lib/datenBild';
import {
  addCost,
  addMaterial,
  addStep,
  fetchProject,
  fetchWaehrungVorgabe,
  removeCost,
  setLoggedHours,
  toggleMaterial,
  toggleStep,
} from '../api';
import { ProjectDialog } from '../dialogs';
import { ProjectStatusBadge } from '../badges';
import { positiverBetrag } from '../kopfRegeln';
import { formatBetrag, hatBetraege, projektWaehrung, waehrungZeichen } from '../waehrung';
import { bereichText, type ProjectData } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/cd.ts';

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();

  const state = useAsync<ProjectData | null>(
    () => fetchProject(client, id!),
    [client, id],
  );

  // Noch keine Beträge im Projekt → Vorgabe für das erste Betragsfeld
  const vorgabe = useAsync<string>(() => fetchWaehrungVorgabe(client), [client]);

  const [editingHead, setEditingHead] = useState(false);
  const [addingStep, setAddingStep] = useState(false);
  const [addingMaterial, setAddingMaterial] = useState(false);
  const [addingCost, setAddingCost] = useState(false);
  const [loggingHours, setLoggingHours] = useState(false);
  // Sperrt die Checkboxen/Entfernen-Buttons, solange ein Schreibvorgang läuft.
  const [busy, setBusy] = useState(false);

  // Blob-Mutation ausführen und danach den Detailstand neu laden.
  async function run(op: () => Promise<void>) {
    setBusy(true);
    try {
      await op();
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoadGuard state={state}>
      {(p) => {
        if (!p) {
          return <div className="error-box">{$t('cd.pages.ProjectDetail.projektNichtGefunden')}</div>;
        }
        const doneSteps = p.steps.filter((st) => st.done).length;
        const costSum = p.costs.reduce((sum, c) => sum + (c.price ?? 0), 0);
        const waehrung = projektWaehrung(p, vorgabe.data ?? 'EUR');
        const geld = (n: number) => formatBetrag(n, waehrung);
        const overBudget = p.budget != null && costSum > p.budget;
        const photos: { label: string; src: string }[] = [];
        // Die App speichert reines Base64 ohne „data:“-Kopf (CraftDex storage/photos.ts photoToBase64)
        if (p.photoBase64) photos.push({ label: $t('cd.pages.ProjectDetail.projekt'), src: datenBild(p.photoBase64) });
        for (const st of p.steps) {
          if (st.photoBase64) photos.push({ label: st.title, src: datenBild(st.photoBase64) });
        }

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../auftraege">{$t('cd.pages.ProjectDetail.alleProjekte')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{p.title}</h1>
              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => setEditingHead(true)}>
                  {$t('cd.pages.ProjectDetail.bearbeiten')}
                </button>
                {p.status && <ProjectStatusBadge status={p.status} />}
              </span>
            </div>
            <p className="muted">
              {bereichText(p)}
              {p.deadline ? $t('cd.pages.ProjectDetail.frist', { fmtDateTime: fmtDateTime(new Date(p.deadline.date).toISOString()) }) : ''}
            </p>

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('cd.pages.ProjectDetail.kunde')}</div>
                <div>{p.customer?.name ?? '—'}</div>
                <div className="muted small">
                  {[p.customer?.phone, p.customer?.address].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('cd.pages.ProjectDetail.stunden')}</div>
                <div>
                  {fmtNum(p.loggedHours)}
                  {p.estimatedHours ? ` / ${fmtNum(p.estimatedHours)}` : ''}{$t('cd.pages.ProjectDetail.h')}
                </div>
                <button
                  className="btn ghost small"
                  style={{ marginTop: 6 }}
                  onClick={() => setLoggingHours(true)}
                >
                  {$t('cd.pages.ProjectDetail.stundenErfassen')}
                </button>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('cd.pages.ProjectDetail.fortschritt')}</div>
                <div>
                  {p.steps.length === 0
                    ? '—'
                    : $t('cd.pages.ProjectDetail.schritte', { doneSteps, length: p.steps.length })}
                </div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('cd.pages.ProjectDetail.kostenBudget')}</div>
                <div className={overBudget ? 'badge red' : undefined}>
                  {geld(costSum)}
                  {p.budget != null ? ` / ${geld(p.budget)}` : ''}
                </div>
              </div>
            </div>

            {p.description && (
              <>
                <div className="section-head">
                  <h2>{$t('cd.pages.ProjectDetail.beschreibung')}</h2>
                </div>
                <div className="card">{p.description}</div>
              </>
            )}

            <div className="section-head">
              <h2>{$tj('cd.pages.ProjectDetail.schritte2', { length: p.steps.length })}</h2>
              <button className="btn small" onClick={() => setAddingStep(true)}>
                {$t('cd.pages.ProjectDetail.schritt')}
              </button>
            </div>
            {p.steps.length === 0 ? (
              <div className="card empty">{$t('cd.pages.ProjectDetail.keineSchritteAngelegt')}</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('cd.pages.ProjectDetail.schritt2')}</th>
                      <th>{$t('cd.pages.ProjectDetail.erledigt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.steps.map((st) => (
                      <tr key={st.id}>
                        <td className="wrap">{st.title}</td>
                        <td>
                          <label className="checkbox-field" style={{ margin: 0 }}>
                            <input
                              type="checkbox"
                              checked={st.done}
                              disabled={busy}
                              onChange={() =>
                                run(() => toggleStep(client, id!, st.id, !st.done))
                              }
                            />
                            {st.done ? $t('cd.pages.ProjectDetail.erledigt2') : $t('cd.pages.ProjectDetail.offen')}
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="section-head">
              <h2>{$tj('cd.pages.ProjectDetail.material', { length: p.materials.length })}</h2>
              <button className="btn small" onClick={() => setAddingMaterial(true)}>
                {$t('cd.pages.ProjectDetail.material2')}
              </button>
            </div>
            {p.materials.length === 0 ? (
              <div className="card empty">{$t('cd.pages.ProjectDetail.keinMaterialAngelegt')}</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('cd.pages.ProjectDetail.material3')}</th>
                      <th>{$t('cd.pages.ProjectDetail.menge')}</th>
                      <th>{$t('cd.pages.ProjectDetail.besorgt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.materials.map((m) => (
                      <tr key={m.id}>
                        <td className="wrap">{m.name}</td>
                        <td className="muted">{m.amount ?? '—'}</td>
                        <td>
                          <label className="checkbox-field" style={{ margin: 0 }}>
                            <input
                              type="checkbox"
                              checked={m.done}
                              disabled={busy}
                              onChange={() =>
                                run(() => toggleMaterial(client, id!, m.id, !m.done))
                              }
                            />
                            {m.done ? $t('cd.pages.ProjectDetail.besorgt2') : $t('cd.pages.ProjectDetail.materialOffen')}
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="section-head">
              <h2>{$tj('cd.pages.ProjectDetail.kosten', { length: p.costs.length })}</h2>
              <button className="btn small" onClick={() => setAddingCost(true)}>
                {$t('cd.pages.ProjectDetail.kostenpunkt')}
              </button>
            </div>
            {p.costs.length === 0 ? (
              <div className="card empty">{$t('cd.pages.ProjectDetail.keineKostenErfasst')}</div>
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('cd.pages.ProjectDetail.position')}</th>
                      <th>{$t('cd.pages.ProjectDetail.betrag')}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {p.costs.map((c) => (
                      <tr key={c.id}>
                        <td className="wrap">{c.name}</td>
                        <td>{geld(c.price ?? 0)}</td>
                        <td>
                          <button
                            className="btn ghost small"
                            disabled={busy}
                            onClick={() => run(() => removeCost(client, id!, c.id))}
                          >
                            {$t('cd.pages.ProjectDetail.entfernen')}
                          </button>
                        </td>
                      </tr>
                    ))}
                    <tr>
                      <td>
                        <b>{$t('cd.pages.ProjectDetail.summe')}</b>
                      </td>
                      <td>
                        <b>{geld(costSum)}</b>
                      </td>
                      <td></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}

            <div className="section-head">
              <h2>{$tj('cd.pages.ProjectDetail.fotos', { length: photos.length })}</h2>
            </div>
            {photos.length === 0 ? (
              <div className="card empty">{$t('cd.pages.ProjectDetail.keineFotosZuDiesem')}</div>
            ) : (
              <div className="row" style={{ alignItems: 'flex-start' }}>
                {photos.map((ph, n) => (
                  <a key={n} href={ph.src} target="_blank" rel="noreferrer" onClick={(e) => oeffneDatenBild(e, ph.src)}>
                    <img
                      src={ph.src}
                      alt={ph.label}
                      title={ph.label}
                      style={{
                        width: 220,
                        maxWidth: '100%',
                        borderRadius: 10,
                        border: '1px solid var(--border)',
                      }}
                    />
                  </a>
                ))}
              </div>
            )}

            {editingHead && (
              <ProjectDialog
                client={client}
                userId={undefined}
                editing={{
                  id: p.id,
                  title: p.title,
                  category: p.category,
                  status: p.status ?? null,
                  customerName: p.customer?.name ?? null,
                  estimatedHours: p.estimatedHours ?? null,
                  budget: p.budget ?? null,
                  waehrung: hatBetraege(p) ? waehrung : null,
                  deadlineMs: p.deadline?.date ?? null,
                  description: p.description ?? null,
                }}
                onClose={() => setEditingHead(false)}
                onSaved={() => {
                  setEditingHead(false);
                  state.reload();
                }}
              />
            )}

            {addingStep && (
              <FormDialog
                title={$t('cd.pages.ProjectDetail.schrittHinzufuegen')}
                onClose={() => setAddingStep(false)}
                onSave={async (v) => {
                  await addStep(client, id!, s(v.title));
                  state.reload();
                }}
                fields={[{ key: 'title', label: $t('cd.pages.ProjectDetail.schritt2'), required: true }]}
                initial={{}}
              />
            )}

            {addingMaterial && (
              <FormDialog
                title={$t('cd.pages.ProjectDetail.materialHinzufuegen')}
                onClose={() => setAddingMaterial(false)}
                onSave={async (v) => {
                  await addMaterial(client, id!, s(v.name), orNull(v.amount) ?? undefined);
                  state.reload();
                }}
                fields={[
                  { key: 'name', label: $t('cd.pages.ProjectDetail.material3'), required: true },
                  { key: 'amount', label: $t('cd.pages.ProjectDetail.menge'), hint: $t('cd.pages.ProjectDetail.optionalZB5') },
                ]}
                initial={{}}
              />
            )}

            {addingCost && (
              <FormDialog
                title={$t('cd.pages.ProjectDetail.kostenpunktHinzufuegen')}
                onClose={() => setAddingCost(false)}
                onSave={async (v) => {
                  const preis = positiverBetrag(num(v.price));
                  if (preis == null) throw new Error($t('cd.pages.ProjectDetail.bitteEinenBetragGroesser'));
                  await addCost(client, id!, s(v.name), preis);
                  state.reload();
                }}
                fields={[
                  { key: 'name', label: $t('cd.pages.ProjectDetail.position'), required: true },
                  { key: 'price', label: $t('cd.pages.ProjectDetail.preis', { waehrungZeichen: waehrungZeichen(waehrung) }), kind: 'number', required: true },
                ]}
                initial={{}}
              />
            )}

            {loggingHours && (
              <FormDialog
                title={$t('cd.pages.ProjectDetail.stundenErfassen')}
                submitLabel={$t('cd.pages.ProjectDetail.uebernehmen')}
                onClose={() => setLoggingHours(false)}
                onSave={async (v) => {
                  await setLoggedHours(client, id!, num(v.hours) ?? 0);
                  state.reload();
                }}
                fields={[
                  {
                    key: 'hours',
                    label: $t('cd.pages.ProjectDetail.erfassteStunden'),
                    kind: 'number',
                    required: true,
                    hint: $t('cd.pages.ProjectDetail.wirdAuf05'),
                  },
                ]}
                initial={{ hours: String(p.loggedHours ?? 0) }}
              />
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
