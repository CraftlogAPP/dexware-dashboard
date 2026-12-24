import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtNum } from '../../lib/format';
import { fetchProject, fetchProjectSummaries, softDeleteProject } from '../api';
import { PROJECT_GATE_TEXT, craftProStand, projectGate } from '../pro';
import { ProjectDialog, type ProjectHead } from '../dialogs';
import { ProjectStatusBadge } from '../badges';
import { formatBetrag, hatBetraege, projektWaehrung } from '../waehrung';
import {
  CATEGORY_LABELS,
  STATUS_LABELS,
  bereichText,
  bereichVon,
  type ProjectStatus,
  type ProjectSummary,
} from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/cd.ts';

export function Projects() {
  const { app, client, session } = useAppAuth();
  const [checking, setChecking] = useState(false);
  const [status, setStatus] = useState<'' | ProjectStatus>('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState<ProjectHead | 'new' | null>(null);

  /** „+“ wie HomeScreen.onAdd der App: über der Gratis-Grenze gleich der Hinweis statt erst nach dem Ausfüllen. */
  async function onAdd() {
    if (checking) return;
    setChecking(true);
    try {
      if ((await projectGate(client, () => craftProStand(app, session, client))).allowed) setEditing('new');
      else alert(PROJECT_GATE_TEXT);
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setChecking(false);
    }
  }

  const state = useAsync<ProjectSummary[]>(
    () => fetchProjectSummaries(client),
    [client],
  );

  async function onEdit(p: ProjectSummary) {
    // Die Listen-Zeile lädt die Beschreibung nicht mit — für den Dialog den
    // vollen Blob holen, sonst würde die Beschreibung leer überschrieben.
    try {
      const full = await fetchProject(client, p.id);
      setEditing({
        id: p.id,
        title: full?.title ?? p.title ?? '',
        category: full?.category ?? p.category,
        status: full?.status ?? p.status,
        customerName: full?.customer?.name ?? p.customer_name,
        estimatedHours: full?.estimatedHours ?? p.estimated_hours,
        budget: full?.budget ?? p.budget,
        waehrung: full && hatBetraege(full) ? projektWaehrung(full) : null,
        deadlineMs: full?.deadline?.date ?? p.deadline_ms,
        description: full?.description ?? null,
      });
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function onDelete(p: ProjectSummary) {
    if (
      !window.confirm(
        $t('cd.pages.Projects.projektWirklichLoeschenDas', { w: p.title ?? $t('cd.pages.Projects.ohneTitel') }),
      )
    )
      return;
    try {
      await softDeleteProject(client, p.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('cd.pages.Projects.projekte')}</h1>
        <div className="spacer" />
        <button className="btn" disabled={checking} onClick={() => void onAdd()}>
          {$t('cd.pages.Projects.neuesProjekt')}
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('cd.pages.Projects.alleProjekteMitStatus')}
      </p>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <label className="field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            {$t('cd.pages.Projects.status')}
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | ProjectStatus)}
            >
              <option value="">{$t('cd.pages.Projects.alleStatus')}</option>
              {(Object.keys(STATUS_LABELS) as ProjectStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ flex: 1, minWidth: 180, marginBottom: 0 }}>
            {$t('cd.pages.Projects.bereich')}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{$t('cd.pages.Projects.alleBereiche')}</option>
              {Object.entries(CATEGORY_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <LoadGuard state={state}>
        {(allProjects) => {
          const projects = allProjects.filter(
            (p) =>
              (!status || p.status === status) &&
              (!category || bereichVon(p.category) === category),
          );
          return projects.length === 0 ? (
            <div className="card empty">{$t('cd.pages.Projects.keineProjekteMitDen')}</div>
          ) : (
            <>
              <p className="muted small">{projects.length === 1 ? $t('cd.pages.Projects.projekt3', { n: 1 }) : $t('cd.pages.Projects.projekte2', { n: projects.length, '#': projects.length })}</p>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('cd.pages.Projects.projekt')}</th>
                      <th>{$t('cd.pages.Projects.bereich')}</th>
                      <th>{$t('cd.pages.Projects.kunde')}</th>
                      <th className="st">{$t('cd.pages.Projects.status')}</th>
                      <th>{$t('cd.pages.Projects.stunden')}</th>
                      <th>{$t('cd.pages.Projects.budget')}</th>
                      <th>{$t('cd.pages.Projects.frist')}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <Link to={p.id}>{p.title ?? '—'}</Link>
                        </td>
                        <td className="muted">
                          {bereichText(p)}
                        </td>
                        <td className="wrap muted">{p.customer_name ?? '—'}</td>
                        <td>
                          <ProjectStatusBadge status={p.status} />
                        </td>
                        <td className="muted">
                          {fmtNum(p.logged_hours)}
                          {p.estimated_hours ? ` / ${fmtNum(p.estimated_hours)}` : ''}{$t('cd.pages.Projects.h')}
                        </td>
                        <td className="muted">
                          {p.budget != null ? formatBetrag(p.budget, projektWaehrung(p)) : '—'}
                        </td>
                        <td className="muted">
                          {p.deadline_ms != null
                            ? fmtDate(new Date(p.deadline_ms).toISOString())
                            : '—'}
                        </td>
                        <td>
                          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                            <button className="btn ghost small" onClick={() => void onEdit(p)}>
                              {$t('cd.pages.Projects.bearbeiten')}
                            </button>
                            <button className="btn ghost small" onClick={() => onDelete(p)}>
                              {$t('cd.pages.Projects.loeschen')}
                            </button>
                          </span>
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

      {editing && (
        <ProjectDialog
          client={client}
          userId={session?.user.id}
          editing={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}
