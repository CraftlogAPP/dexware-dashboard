import type { SupabaseClient } from '@supabase/supabase-js';
import { FormDialog, isoFromLocal, localFromIso, num, orNull, s, type FormValues } from '../components/form';
import { fetchWaehrungVorgabe, insertProject, updateProjectHead, type ProjectHeadInput } from './api';
import { positiverBetrag, statusAusFormular } from './kopfRegeln';
import { CATEGORY_LABELS, STATUS_LABELS, bereichVon, type ProjectStatus } from './types';
import { useAsync } from '../components/ui';
import { useAppAuth } from '../auth/AppAuthContext';
import { waehrungZeichen } from './waehrung';
import { standHinweis, standVorSpeichern, useStand, type StandOrt } from '../lib/zuletztGeaendert';
import { istGratisGrenze } from '../lib/proStand';
import { PROJECT_GATE_TEXT, craftProStand, projectGate } from './pro';

/**
 * Auftrag-Kopf-Dialog (Anlegen + Bearbeiten) — aus Projects.tsx extrahiert,
 * damit auch die Detailseite denselben Dialog nutzt. Die Kopf-Felder sind
 * identisch; Schritte/Material/Kosten/Fotos pflegt die Detailseite separat.
 */

/** Normalisierte Kopf-Werte — sowohl aus der Listen-Zeile als auch aus dem vollen Blob befüllbar. */
export interface ProjectHead {
  id: string;
  title: string;
  category: string | null;
  status: ProjectStatus | null;
  customerName: string | null;
  estimatedHours: number | null;
  budget: number | null;
  /** Währung der vorhandenen Beträge; null = noch keine Beträge, dann gilt die Vorgabe */
  waehrung: string | null;
  deadlineMs: number | null;
  /** Nur aus dem vollen Blob (Detailseite) verfügbar; aus der Liste null. */
  description: string | null;
}

const FIELDS = [
  { key: 'title', label: 'Projekt', required: true },
  {
    key: 'category',
    label: 'Bereich',
    kind: 'select' as const,
    required: true,
    options: Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ value: id, label })),
  },
  {
    key: 'status',
    label: 'Status',
    kind: 'select' as const,
    // freiwillig wie in der App (aktiven Status erneut antippen = kein Status)
    options: [
      { value: '', label: '— kein Status —' },
      ...(Object.keys(STATUS_LABELS) as ProjectStatus[]).map((st) => ({
        value: st,
        label: STATUS_LABELS[st],
      })),
    ],
  },
  { key: 'customerName', label: 'Kunde' },
  { key: 'estimatedHours', label: 'Geschätzte Stunden', kind: 'number' as const },
  { key: 'budget', label: 'Budget', kind: 'number' as const },
  // Datum + Uhrzeit wie in der App; ein unveränderter Termin behält seine Erinnerung (kopfRegeln.ts)
  { key: 'deadline', label: 'Frist', kind: 'datetime' as const },
  { key: 'description', label: 'Beschreibung', kind: 'textarea' as const },
];

export function ProjectDialog({
  client,
  userId,
  editing,
  onClose,
  onSaved,
}: {
  client: SupabaseClient;
  /** Für "Anlegen" nötig; bei "Bearbeiten" ungenutzt. */
  userId: string | undefined;
  editing: ProjectHead | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const { app, session } = useAppAuth();
  // Stand beim Öffnen: frisch geändert → Hinweis; beim Speichern inzwischen geändert → Rückfrage
  const ort: StandOrt | null = editing === 'new' ? null : { tabelle: 'projects', filter: { id: editing.id } };
  const stand = useStand(client, ort);
  const fest = editing === 'new' ? null : editing.waehrung;
  const vorgabe = useAsync<string>(() => (fest ? Promise.resolve(fest) : fetchWaehrungVorgabe(client)), [client, fest]);
  const zeichen = vorgabe.data ? ` (${waehrungZeichen(vorgabe.data)})` : '';
  async function onSave(v: FormValues) {
    const deadline = isoFromLocal(v.deadline);
    const budget = num(v.budget);
    if (budget != null && positiverBetrag(budget) == null) throw new Error('Bitte ein Budget größer als 0 eingeben oder das Feld leer lassen.');
    const stunden = num(v.estimatedHours);
    if (stunden != null && stunden < 0) throw new Error('Die geschätzten Stunden dürfen nicht unter 0 liegen.');
    const input: ProjectHeadInput = {
      title: s(v.title),
      category: s(v.category),
      status: statusAusFormular<ProjectStatus>(s(v.status)),
      description: orNull(v.description) ?? undefined,
      estimatedHours: stunden,
      budget: positiverBetrag(budget),
      customerName: orNull(v.customerName) ?? undefined,
      deadlineMs: deadline ? new Date(deadline).getTime() : null,
    };
    if (editing === 'new') {
      if (!userId) throw new Error('Nicht angemeldet');
      // Gratis-Grenze wie in der App (2 Aufträge) — beim Speichern geprüft; Pro unklar → letzter sicherer Stand, sonst
      // „gleich nochmal“. Bis 25.11.2026 legte das Dashboard ohne jede Grenze an.
      if (!(await projectGate(client, () => craftProStand(app, session, client))).allowed) throw new Error(PROJECT_GATE_TEXT);
      try {
        await insertProject(client, userId, input);
      } catch (e) {
        if (istGratisGrenze(e)) throw new Error(PROJECT_GATE_TEXT);
        throw e;
      }
    } else {
      await standVorSpeichern(client, ort, stand, 'Dieses Projekt');
      await updateProjectHead(client, editing.id, input);
    }
    onSaved();
  }

  return (
    <FormDialog
      title={
        editing === 'new'
          ? 'Neues Projekt'
          : `${editing.title || 'Projekt'} bearbeiten`
      }
      onClose={onClose}
      onSave={onSave}
      fields={FIELDS.map((f) => (f.key === 'budget' ? { ...f, label: `Budget${zeichen}` } : f))}
      hinweis={standHinweis(stand, 'dieses Projekt', 'das ganze Projekt', false)}
      initial={
        editing === 'new'
          ? { category: 'handwerk', status: '' }
          : {
              title: editing.title,
              category: bereichVon(editing.category),
              status: editing.status ?? '',
              customerName: editing.customerName ?? '',
              estimatedHours:
                editing.estimatedHours != null ? String(editing.estimatedHours) : '',
              budget: editing.budget != null ? String(editing.budget) : '',
              deadline:
                editing.deadlineMs != null
                  ? localFromIso(new Date(editing.deadlineMs).toISOString())
                  : '',
              description: editing.description ?? '',
            }
      }
    />
  );
}
