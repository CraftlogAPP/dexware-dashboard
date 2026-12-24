import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { fmtDate } from '../../lib/format';
import { deleteDocument, fetchDocumentSummaries, fetchProjects } from '../api';
import { DocumentDialog } from '../dialogs';
import { TypeBadge } from '../badges';
import {
  TYPE_LABELS,
  typVon,
  type DocType,
  type DocumentSummary,
  type Project,
} from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/dk.ts';

export function Documents() {
  const { client } = useAppAuth();
  const [params] = useSearchParams();
  const [type, setType] = useState<'' | DocType>('');
  const [projectId, setProjectId] = useAusAdresse(params.get('projekt') ?? '');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<DocumentSummary | null>(null);

  const state = useAsync<{ docs: DocumentSummary[]; projects: Project[] }>(
    async () => {
      const [docs, projects] = await Promise.all([
        fetchDocumentSummaries(client),
        fetchProjects(client),
      ]);
      return { docs, projects };
    },
    [client],
  );

  async function onDelete(d: DocumentSummary) {
    if (
      !window.confirm(
        $t('dk.pages.Documents.dokumentWirklichLoeschenEs', { w: d.title || $t('dk.pages.Documents.ohneTitel') }),
      )
    )
      return;
    try {
      await deleteDocument(client, d.id);
      state.reload();
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <>
      <h1>{$t('dk.pages.Documents.dokumente')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('dk.pages.Documents.alleArchiviertenDokumenteMit')}
      </p>

      <LoadGuard state={state}>
        {({ docs: allDocs, projects }) => {
          const q = search.trim().toLowerCase();
          const docs = allDocs.filter(
            (d) =>
              (!type || typVon(d.type) === type) &&
              (!projectId || d.project_id === projectId) &&
              (!q ||
                (d.title ?? '').toLowerCase().includes(q) ||
                (d.summary ?? '').toLowerCase().includes(q) ||
                (d.ai_type ?? '').toLowerCase().includes(q) ||
                (d.notes ?? '').toLowerCase().includes(q)),
          );
          const projectName = (id: string | null) =>
            projects.find((p) => p.id === id)?.name ?? '—';

          return (
            <>
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="row">
                  <label
                    className="field"
                    style={{ flex: 2, minWidth: 200, marginBottom: 0 }}
                  >
                    {$t('dk.pages.Documents.suche')}
                    <input
                      type="search"
                      placeholder={$t('dk.pages.Documents.titelInhaltDokumenttypNotizen')}
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </label>
                  <label
                    className="field"
                    style={{ flex: 1, minWidth: 160, marginBottom: 0 }}
                  >
                    {$t('dk.pages.Documents.typ')}
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as '' | DocType)}
                    >
                      <option value="">{$t('dk.pages.Documents.alleTypen')}</option>
                      {(Object.keys(TYPE_LABELS) as DocType[]).map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label
                    className="field"
                    style={{ flex: 1, minWidth: 160, marginBottom: 0 }}
                  >
                    {$t('dk.pages.Documents.projekt')}
                    <select
                      value={projectId}
                      onChange={(e) => setProjectId(e.target.value)}
                    >
                      <option value="">{$t('dk.pages.Documents.alleProjekte')}</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {docs.length === 0 ? (
                <div className="card empty">
                  {!type && !projectId && !search.trim()
                    ? $t('dk.pages.Documents.nochKeineDokumenteScanne')
                    : $t('dk.pages.Documents.keineDokumenteMitDen')}
                </div>
              ) : (
                <>
                  <p className="muted small">{docs.length === 1 ? $t('dk.pages.Documents.t1Dokument') : $t('dk.pages.Documents.dokumente2', { length: docs.length, '#': docs.length })}</p>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('dk.pages.Documents.dokument')}</th>
                          <th>{$t('dk.pages.Documents.typ')}</th>
                          <th>{$t('dk.pages.Documents.kiTyp')}</th>
                          <th>{$t('dk.pages.Documents.projekt')}</th>
                          <th>{$t('dk.pages.Documents.fristen')}</th>
                          <th>{$t('dk.pages.Documents.hinzugefuegt')}</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {docs.map((d) => (
                          <tr key={d.id}>
                            <td>
                              <Link to={d.id}>{d.title ?? '—'}</Link>
                            </td>
                            <td>
                              <TypeBadge type={d.type} />
                            </td>
                            <td className="muted">{d.ai_type ?? '—'}</td>
                            <td className="muted">{projectName(d.project_id)}</td>
                            <td className="wrap muted">
                              {(d.deadlines?.length ?? 0) > 0
                                ? d.deadlines!.join(' · ')
                                : '—'}
                            </td>
                            <td className="muted">{fmtDate(d.created_at)}</td>
                            <td>
                              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                                <button
                                  className="btn ghost small"
                                  onClick={() => setEditing(d)}
                                >
                                  {$t('dk.pages.Documents.bearbeiten')}
                                </button>
                                <button
                                  className="btn ghost small"
                                  onClick={() => onDelete(d)}
                                >
                                  {$t('dk.pages.Documents.loeschen')}
                                </button>
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {editing && (
                <DocumentDialog
                  client={client}
                  projects={projects}
                  editing={{
                    id: editing.id,
                    title: editing.title ?? '',
                    type: editing.type,
                    projectId: editing.project_id,
                    notes: editing.notes,
                  }}
                  onClose={() => setEditing(null)}
                  onSaved={() => {
                    setEditing(null);
                    state.reload();
                  }}
                />
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}
