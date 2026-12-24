import type { SupabaseClient } from '@supabase/supabase-js';
import { FormDialog, orNull, s, type FormValues } from '../components/form';
import { updateDocumentHead } from './api';
import { standHinweis, standVorSpeichern, useStand } from '../lib/zuletztGeaendert';
import { TYPE_LABELS, typVon, type DocType, type Project } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/dk.ts';

/**
 * Dokument-Kopf-Dialog (Bearbeiten) — aus Documents.tsx extrahiert, damit auch
 * die Detailseite denselben Dialog nutzt. Pflegt Titel, Typ, Projekt und
 * Notizen; Scan-Bild und KI-Analyse bleiben unberührt (Read-Modify-Write).
 */

/** Normalisierte Kopf-Werte — aus Listen-Zeile oder vollem Blob befüllbar. */
export interface DocumentHead {
  id: string;
  title: string;
  type: DocType | null;
  projectId: string | null;
  notes: string | null;
}

export function DocumentDialog({
  client,
  editing,
  projects,
  onClose,
  onSaved,
}: {
  client: SupabaseClient;
  editing: DocumentHead;
  projects: Project[];
  onClose: () => void;
  onSaved: () => void;
}) {
  // Stand beim Öffnen: frisch geändert → Hinweis; beim Speichern inzwischen geändert → Rückfrage
  const ort = { tabelle: 'documents', filter: { client_id: editing.id } };
  const stand = useStand(client, ort);
  async function onSave(v: FormValues) {
    await standVorSpeichern(client, ort, stand, $t('dk.dialogs.diesesDokument'));
    await updateDocumentHead(client, editing.id, {
      title: s(v.title),
      type: s(v.type) as DocType,
      projectId: orNull(v.projectId),
      notes: orNull(v.notes),
    });
    onSaved();
  }

  return (
    <FormDialog
      title={$t('dk.dialogs.bearbeiten', { w: editing.title || $t('dk.dialogs.dokument') })}
      onClose={onClose}
      onSave={onSave}
      hinweis={standHinweis(stand, $t('dk.dialogs.diesesDokument2'), $t('dk.dialogs.dasGanzeDokument'), false)}
      fields={[
        { key: 'title', label: $t('dk.dialogs.titel'), required: true },
        {
          key: 'type',
          label: $t('dk.dialogs.typ'),
          kind: 'select',
          required: true,
          options: (Object.keys(TYPE_LABELS) as DocType[]).map((t) => ({
            value: t,
            label: TYPE_LABELS[t],
          })),
        },
        {
          key: 'projectId',
          label: $t('dk.dialogs.projekt'),
          kind: 'select',
          hint: $t('dk.dialogs.leerLassenOhneProjekt'),
          options: projects.map((p) => ({ value: p.id, label: p.name })),
        },
        { key: 'notes', label: $t('dk.dialogs.meineNotizen'), kind: 'textarea' },
      ]}
      initial={{
        title: editing.title,
        type: typVon(editing.type),
        projectId: editing.projectId ?? '',
        notes: editing.notes ?? '',
      }}
    />
  );
}
