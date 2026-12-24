import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { fmtDate, fmtDateTime } from '../../lib/format';
import { datenBild, oeffneDatenBild } from '../../lib/datenBild';
import { deleteDocument, fetchDocument, fetchProjects } from '../api';
import { DocumentDialog } from '../dialogs';
import { TypeBadge } from '../badges';
import { describeDeadlines, formatDay } from '../deadlineDate';
import type { DocumentData, Project } from '../types';
import { $sprache, $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/dk.ts';

export function DocumentDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  const state = useAsync<{ doc: DocumentData | null; projects: Project[] }>(
    async () => {
      const [doc, projects] = await Promise.all([
        fetchDocument(client, id!),
        fetchProjects(client),
      ]);
      return { doc, projects };
    },
    [client, id],
  );

  return (
    <LoadGuard state={state}>
      {({ doc: d, projects }) => {
        if (!d) {
          return <div className="error-box">{$t('dk.pages.DocumentDetail.dokumentNichtGefunden')}</div>;
        }
        const a = d.analysis;
        const auswertung = !!(a && (a.documentType || a.summary || a.keyPoints?.length || a.deadlines?.length || a.actionItems?.length));
        // Erkanntes Datum je Frist wie in der App; Bezug für Texte ohne Jahr ist das Anlagedatum
        const fristen = auswertung ? describeDeadlines(a, d.createdAt ? new Date(d.createdAt) : new Date(), $sprache()) : [];
        const project = d.projectId
          ? projects.find((p) => p.id === d.projectId)
          : undefined;
        const imageSrc = d.imageBase64
          ? datenBild(d.imageBase64)
          : null;

        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../dokumente">{$t('dk.pages.DocumentDetail.alleDokumente')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h1 style={{ marginBottom: 0 }}>{d.title}</h1>
              <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                <button className="btn ghost small" onClick={() => setEditing(true)}>
                  {$t('dk.pages.DocumentDetail.bearbeiten')}
                </button>
                <button
                  className="btn ghost small"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        $t('dk.pages.DocumentDetail.dokumentWirklichLoeschenEs', { w: d.title || $t('dk.pages.DocumentDetail.ohneTitel') }),
                      )
                    )
                      return;
                    try {
                      await deleteDocument(client, id!);
                      navigate('../dokumente');
                    } catch (err) {
                      alert(err instanceof Error ? err.message : String(err));
                    }
                  }}
                >
                  {$t('dk.pages.DocumentDetail.loeschen')}
                </button>
                <TypeBadge type={d.type} />
              </span>
            </div>
            <p className="muted">
              {$tj('dk.pages.DocumentDetail.hinzugefuegt', { fmtDate: fmtDate(d.createdAt) })}
              {project ? $t('dk.pages.DocumentDetail.projekt', { name: project.name }) : ''}
              {d.updatedAt && d.updatedAt !== d.createdAt
                ? $t('dk.pages.DocumentDetail.aktualisiert', { fmtDateTime: fmtDateTime(d.updatedAt) })
                : ''}
            </p>

            {auswertung && <p className="muted small">{$t('dk.pages.DocumentDetail.kiAuswertungBitteAm')}</p>}

            {(a?.documentType || a?.summary) && (
              <>
                <div className="section-head">
                  <h2>{$t('dk.pages.DocumentDetail.wasIstDas')}</h2>
                </div>
                <div className="card">
                  {a.documentType && <span className="badge external">{a.documentType}</span>}
                  {a.summary && <div style={{ marginTop: a.documentType ? 8 : 0, whiteSpace: 'pre-line' }}>{a.summary}</div>}
                </div>
              </>
            )}

            {(a?.keyPoints?.length ?? 0) > 0 && (
              <>
                <div className="section-head">
                  <h2>{$t('dk.pages.DocumentDetail.dasWichtigste')}</h2>
                </div>
                <div className="card">
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {a!.keyPoints!.map((p, n) => (
                      <li key={n}>{p}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            {auswertung && (
              <>
                <div className="section-head">
                  <h2>{$t('dk.pages.DocumentDetail.fristenTermine')}</h2>
                </div>
                <div className="card">
                  {fristen.length === 0 ? (
                    <span className="muted">{$t('dk.pages.DocumentDetail.keineKonkretenFristen')}</span>
                  ) : (
                    <ul style={{ margin: 0, paddingLeft: 18 }}>
                      {fristen.map((f, n) => (
                        <li key={n} style={{ marginBottom: 6 }}>
                          {f.text}
                          <div className="muted small">
                            {f.date ? $t('dk.pages.DocumentDetail.erkanntesDatum', { formatDay: formatDay(f.date, $sprache()), w: f.guessedYear ? $t('dk.pages.DocumentDetail.jahrAngenommen') : '' }) : $t('dk.pages.DocumentDetail.keinDatumErkannt')}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}

            {(a?.actionItems?.length ?? 0) > 0 && (
              <>
                <div className="section-head">
                  <h2>{$t('dk.pages.DocumentDetail.wasMusstDuTun')}</h2>
                </div>
                <div className="card">
                  <ol style={{ margin: 0, paddingLeft: 20 }}>
                    {a!.actionItems!.map((t, n) => (
                      <li key={n}>{t}</li>
                    ))}
                  </ol>
                </div>
              </>
            )}

            {d.notes && (
              <>
                <div className="section-head">
                  <h2>{$t('dk.pages.DocumentDetail.meineNotizen')}</h2>
                </div>
                <div className="card" style={{ whiteSpace: 'pre-line' }}>{d.notes}</div>
              </>
            )}

            <div className="section-head">
              <h2>{$t('dk.pages.DocumentDetail.dokumentScan')}</h2>
            </div>
            {imageSrc ? (
              <a href={imageSrc} target="_blank" rel="noreferrer" onClick={(e) => oeffneDatenBild(e, imageSrc)}>
                <img
                  src={imageSrc}
                  alt={d.title}
                  style={{
                    width: 420,
                    maxWidth: '100%',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                  }}
                />
              </a>
            ) : (
              <div className="card empty">{$t('dk.pages.DocumentDetail.keinScanBildIn')}</div>
            )}

            {editing && (
              <DocumentDialog
                client={client}
                projects={projects}
                editing={{
                  id: d.id,
                  title: d.title,
                  type: d.type,
                  projectId: d.projectId ?? null,
                  notes: d.notes ?? null,
                }}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  state.reload();
                }}
              />
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}
