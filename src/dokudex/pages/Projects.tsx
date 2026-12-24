import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { FormDialog, s, type FormValues } from '../../components/form';
import { festeId, type Versuch } from '../../lib/einmal';
import { fmtDate } from '../../lib/format';
import {
  deleteProject,
  fetchDocumentSummaries,
  fetchProjects,
  saveProject,
} from '../api';
import type { DocumentSummary, Project } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/dk.ts';

export function Projects() {
  const { client, session } = useAppAuth();
  const [editing, setEditing] = useState<Project | 'new' | null>(null);

  const state = useAsync<{ projects: Project[]; docs: DocumentSummary[] }>(
    async () => {
      const [projects, docs] = await Promise.all([
        fetchProjects(client),
        fetchDocumentSummaries(client),
      ]);
      return { projects, docs };
    },
    [client],
  );

  async function onSave(v: FormValues, versuch: Versuch) {
    if (!session) throw new Error($t('dk.pages.Projects.nichtAngemeldet'));
    await saveProject(
      client,
      session.user.id,
      s(v.name),
      editing === 'new' ? undefined : (editing ?? undefined),
      editing === 'new' ? festeId(versuch) : undefined,
    );
    state.reload();
  }

  async function onDelete(p: Project, memberDocs: DocumentSummary[]) {
    if (!session) return;
    if (
      !window.confirm(
        $t('dk.pages.Projects.projektWirklichLoeschenDie', { name: p.name }),
      )
    )
      return;
    try {
      await deleteProject(client, session.user.id, p, memberDocs);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('dk.pages.Projects.projekte')}</h1>
        <div className="spacer" />
        <button className="btn" onClick={() => setEditing('new')}>
          {$t('dk.pages.Projects.projektAnlegen')}
        </button>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('dk.pages.Projects.ordnerZumGruppierenVon')}
      </p>

      <LoadGuard state={state}>
        {({ projects, docs }) => {
          if (projects.length === 0) {
            return <div className="card empty">{$t('dk.pages.Projects.nochKeineProjekteLege')}</div>;
          }
          const unassigned = docs.filter((d) => !d.project_id).length;
          return (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('dk.pages.Projects.projekt')}</th>
                      <th>{$t('dk.pages.Projects.dokumente')}</th>
                      <th>{$t('dk.pages.Projects.angelegt')}</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {projects.map((p) => {
                      const memberDocs = docs.filter((d) => d.project_id === p.id);
                      const count = memberDocs.length;
                      return (
                        <tr key={p.id}>
                          <td>{p.name}</td>
                          <td className="muted">
                            {count > 0 ? (
                              <Link to={`../dokumente?projekt=${p.id}`}>{count}</Link>
                            ) : (
                              0
                            )}
                          </td>
                          <td className="muted">{fmtDate(p.createdAt)}</td>
                          <td>
                            <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                              <button
                                className="btn ghost small"
                                onClick={() => setEditing(p)}
                              >
                                {$t('dk.pages.Projects.umbenennen')}
                              </button>
                              <button
                                className="btn ghost small"
                                onClick={() => onDelete(p, memberDocs)}
                              >
                                {$t('dk.pages.Projects.loeschen')}
                              </button>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {unassigned > 0 && (
                <p className="muted small">
                  {unassigned === 1 ? $t('dk.pages.Projects.t1DokumentOhneProjekt') : $t('dk.pages.Projects.dokumenteOhneProjekt', { unassigned, '#': unassigned })}
                </p>
              )}
            </>
          );
        }}
      </LoadGuard>

      {editing && (
        <FormDialog
          title={editing === 'new' ? $t('dk.pages.Projects.projektAnlegen2') : $t('dk.pages.Projects.umbenennen2', { name: editing.name })}
          onClose={() => setEditing(null)}
          onSave={onSave}
          fields={[{ key: 'name', label: $t('dk.pages.Projects.name'), required: true }]}
          initial={editing === 'new' ? {} : { name: editing.name }}
        />
      )}
    </>
  );
}
