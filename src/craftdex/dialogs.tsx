import type { SupabaseClient } from '@supabase/supabase-js';
import { FormDialog, isoFromLocal, localFromIso, num, orNull, s, type FormValues } from '../components/form';
import { einmalAnlegen, type Versuch } from '../lib/einmal';
import { fetchWaehrungVorgabe, insertProject, updateProjectHead, type ProjectHeadInput } from './api';
import { positiverBetrag, statusAusFormular } from './kopfRegeln';
import { CATEGORY_LABELS, STATUS_LABELS, bereichVon, type ProjectStatus } from './types';
import { useAsync } from '../components/ui';
import { useAppAuth } from '../auth/AppAuthContext';
import { waehrungZeichen } from './waehrung';
import { standHinweis, standVorSpeichern, useStand, type StandOrt } from '../lib/zuletztGeaendert';
import { istGratisGrenze } from '../lib/proStand';
import { PROJECT_GATE_TEXT, craftProStand, projectGate } from './pro';
import { $t } from '../i18n/index.ts';
import '../i18n/de/cd.ts';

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
  { key: 'title', get label() { return $t('cd.dialogs.projekt'); }, required: true },
  {
    key: 'category',
    get label() { return $t('cd.dialogs.bereich'); },
    kind: 'select' as const,
    required: true,
    options: Object.entries(CATEGORY_LABELS).map(([id, label]) => ({ value: id, label })),
  },
  {
    key: 'status',
    get label() { return $t('cd.dialogs.status'); },
    kind: 'select' as const,
    // freiwillig wie in der App (aktiven Status erneut antippen = kein Status)
    options: [
      { value: '', get label() { return $t('cd.dialogs.keinStatus'); } },
      ...(Object.keys(STATUS_LABELS) as ProjectStatus[]).map((st) => ({
        value: st,
        label: STATUS_LABELS[st],
      })),
    ],
  },
  { key: 'customerName', get label() { return $t('cd.dialogs.kunde'); } },
  { key: 'estimatedHours', get label() { return $t('cd.dialogs.geschaetzteStunden'); }, kind: 'number' as const },
  { key: 'budget', get label() { return $t('cd.dialogs.budget'); }, kind: 'number' as const },
  // Datum + Uhrzeit wie in der App; ein unveränderter Termin behält seine Erinnerung (kopfRegeln.ts)
  { key: 'deadline', get label() { return $t('cd.dialogs.frist'); }, kind: 'datetime' as const },
  { key: 'description', get label() { return $t('cd.dialogs.beschreibung'); }, kind: 'textarea' as const },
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
  async function onSave(v: FormValues, versuch: Versuch) {
    const deadline = isoFromLocal(v.deadline);
    const budget = num(v.budget);
    if (budget != null && positiverBetrag(budget) == null) throw new Error($t('cd.dialogs.bitteEinBudgetGroesser'));
    const stunden = num(v.estimatedHours);
    if (stunden != null && stunden < 0) throw new Error($t('cd.dialogs.dieGeschaetztenStundenDuerfen'));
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
      if (!userId) throw new Error($t('cd.dialogs.nichtAngemeldet'));
      // Gratis-Grenze wie in der App (2 Aufträge) — beim Speichern geprüft; Pro unklar → letzter sicherer Stand, sonst
      // „gleich nochmal“. Bis 25.11.2026 legte das Dashboard ohne jede Grenze an.
      const anlegen = async (id: string) => {
        if (!(await projectGate(client, () => craftProStand(app, session, client))).allowed) throw new Error(PROJECT_GATE_TEXT);
        await insertProject(client, userId, input, id);
      };
      try {
        await einmalAnlegen(client, 'projects', versuch, input, anlegen, (id) => updateProjectHead(client, id, input));
      } catch (e) {
        if (istGratisGrenze(e)) throw new Error(PROJECT_GATE_TEXT);
        throw e;
      }
    } else {
      await standVorSpeichern(client, ort, stand, $t('cd.dialogs.diesesProjekt'));
      await updateProjectHead(client, editing.id, input);
    }
    onSaved();
  }

  return (
    <FormDialog
      title={
        editing === 'new'
          ? $t('cd.dialogs.neuesProjekt')
          : $t('cd.dialogs.bearbeiten', { w: editing.title || $t('cd.dialogs.projekt') })
      }
      onClose={onClose}
      onSave={onSave}
      fields={FIELDS.map((f) => (f.key === 'budget' ? { ...f, label: $t('cd.dialogs.budget2', { zeichen }) } : f))}
      hinweis={standHinweis(stand, $t('cd.dialogs.diesesProjekt2'), $t('cd.dialogs.dasGanzeProjekt'), false)}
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
