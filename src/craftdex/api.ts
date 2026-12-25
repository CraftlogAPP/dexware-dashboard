import type { SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../lib/orgApi';
import { fetchAllOf } from '../lib/completeQueries';
import { deletedRowData, kundeMitName, naechsteFrist, unterkategorieNach } from './kopfRegeln';
import { browserLand, hatBetraege, mitWaehrung, waehrungVorgabe, type WaehrungZeile } from './waehrung';
import type {
  MaterialCost,
  ProjectData,
  ProjectStatus,
  ProjectSummary,
} from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/cd.ts';

// ID-Schema exakt wie die App (ProjectsContext.tsx uid()).
function uid(prefix = ''): string {
  return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// Listen-Select: NUR skalare Felder aus dem data-jsonb — der volle Blob
// enthält Base64-Fotos (photoBase64 am Projekt und an jedem Schritt).
const SUMMARY_COLS = [
  'id',
  'updated_at',
  'title:data->>title',
  'category:data->>category',
  'subcategory:data->>subcategory',
  'status:data->>status',
  'estimated_hours:data->estimatedHours',
  'logged_hours:data->loggedHours',
  'budget:data->budget',
  'currency:data->>currency',
  'deadline_ms:data->deadline->date',
  'customer_name:data->customer->>name',
  'created_ms:data->createdAt',
].join(', ');

export async function fetchProjectSummaries(
  sb: SupabaseClient,
): Promise<ProjectSummary[]> {
  // Vollständig (auch über 1.000 Aufträge) — Kennzahlen „Aufträge insgesamt“ und Stunden-Summe.
  const { data, error } = await fetchAllOf(
    () => sb.from('projects').select(SUMMARY_COLS).eq('deleted', false),
    [['updated_at', false]],
  );
  if (error) fail($t('cd.api.projekteKonntenNichtGeladen'), error);
  return (data ?? []) as unknown as ProjectSummary[];
}

/** Währung für den ersten Betrag eines Projekts: wie das neueste Projekt mit Beträgen, sonst nach Land des Browsers. */
export async function fetchWaehrungVorgabe(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb
    .from('projects')
    .select('id, created_ms:data->createdAt, currency:data->>currency, budget:data->budget, erster_preis:data->costs->0->price')
    .eq('deleted', false)
    .order('updated_at', { ascending: false })
    .limit(200);
  if (error) fail($t('cd.api.waehrungKonnteNichtGeladen'), error);
  return waehrungVorgabe((data ?? []) as unknown as WaehrungZeile[], browserLand(globalThis.navigator?.language));
}

// ── Schreiben (Sync-Format wie App storage/sync.ts, "neueste Änderung gewinnt")
// Read-Modify-Write auf dem data-Blob: nur Kopf-Felder werden ersetzt, Schritte/
// Material/Fotos bleiben erhalten. data.updatedAt (epoch ms) + updated_at werden
// hochgesetzt, damit der App-Merge die Dashboard-Änderung übernimmt.

export interface ProjectHeadInput {
  title: string;
  category: string;
  /** undefined = kein Status (wie in der App möglich) */
  status: ProjectStatus | undefined;
  description: string | undefined;
  estimatedHours: number | null;
  budget: number | null;
  customerName: string | undefined;
  /** epoch ms oder null (Termin entfernen) */
  deadlineMs: number | null;
}

// Gemeinsamer Read-Modify-Write auf dem data-Blob: lädt das Projekt, wendet fn
// auf den Blob an und setzt data.updatedAt (epoch ms) + updated_at (ISO) hoch,
// damit der App-Merge ("neueste Änderung gewinnt") die Dashboard-Änderung
// übernimmt. Schritte/Material/Kosten/Fotos außerhalb von fn bleiben erhalten.
async function mutateProject(
  sb: SupabaseClient,
  id: string,
  fn: (prev: ProjectData) => ProjectData,
  /** true = es kommt ein Betrag dazu: beim ersten im Projekt wird die Währung festgehalten */
  mitBetrag = false,
): Promise<void> {
  const { data, error } = await sb
    .from('projects')
    .select('data')
    .eq('id', id)
    .single();
  if (error) fail($t('cd.api.projektKonnteNichtGeladen'), error);
  let prev = data!.data as ProjectData;
  if (mitBetrag && !hatBetraege(prev)) prev = mitWaehrung(prev, await fetchWaehrungVorgabe(sb));
  const now = Date.now();
  const merged: ProjectData = { ...fn(prev), updatedAt: now };
  const { error: upError } = await sb
    .from('projects')
    .update({ data: merged, updated_at: new Date(now).toISOString() })
    .eq('id', id);
  if (upError) fail($t('cd.api.projektKonnteNichtGespeichert'), upError);
}

export async function updateProjectHead(
  sb: SupabaseClient,
  id: string,
  input: ProjectHeadInput,
): Promise<void> {
  await mutateProject(sb, id, (prev) => ({
    ...prev,
    title: input.title,
    category: input.category,
    subcategory: unterkategorieNach(prev, input.category),
    status: input.status,
    description: input.description,
    estimatedHours: input.estimatedHours ?? 0,
    budget: input.budget ?? undefined,
    // Unveränderter Termin bleibt samt notificationId (Erinnerung in der App), neuer ohne — die App plant nach.
    deadline: naechsteFrist(prev.deadline, input.deadlineMs),
    customer: kundeMitName(prev.customer, input.customerName),
  }), input.budget != null);
}

// ── Blob-Mutationen (Schritte/Material/Kosten/Stunden) — Format wie App ──
// Feld-Shapes exakt wie ProjectsContext.tsx: Schritt {id,title,done},
// Material {id,name,amount?,done}, Kosten {id,name,price}.

export async function addStep(
  sb: SupabaseClient,
  projectId: string,
  title: string,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    steps: [...(p.steps ?? []), { id: uid('s_'), title: title.trim(), done: false }],
  }));
}

export async function toggleStep(
  sb: SupabaseClient,
  projectId: string,
  stepId: string,
  done: boolean,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    steps: (p.steps ?? []).map((s) => (s.id === stepId ? { ...s, done } : s)),
  }));
}

export async function addMaterial(
  sb: SupabaseClient,
  projectId: string,
  name: string,
  amount?: string,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    materials: [
      ...(p.materials ?? []),
      { id: uid('m_'), name: name.trim(), amount: amount?.trim() || undefined, done: false },
    ],
  }));
}

export async function toggleMaterial(
  sb: SupabaseClient,
  projectId: string,
  materialId: string,
  done: boolean,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    materials: (p.materials ?? []).map((m) =>
      m.id === materialId ? { ...m, done } : m,
    ),
  }));
}

export async function addCost(
  sb: SupabaseClient,
  projectId: string,
  name: string,
  price: number,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    costs: [...(p.costs ?? []), { id: uid('c_'), name: name.trim(), price } as MaterialCost],
  }), true);
}

export async function removeCost(
  sb: SupabaseClient,
  projectId: string,
  costId: string,
): Promise<void> {
  await mutateProject(sb, projectId, (p) => ({
    ...p,
    costs: (p.costs ?? []).filter((c) => c.id !== costId),
  }));
}

/** Erfasste Stunden absolut setzen — auf 0,5 gerundet, ≥0 (wie App logHours). */
export async function setLoggedHours(
  sb: SupabaseClient,
  projectId: string,
  hours: number,
): Promise<void> {
  const rounded = Math.max(0, Math.round(hours * 2) / 2);
  await mutateProject(sb, projectId, (p) => ({ ...p, loggedHours: rounded }));
}

/**
 * Auftrag löschen wie die App (sync.ts softDeleteProjects): deleted=true + updated_at UND data geleert (deletedRowData —
 * keine Fotos, keine Kundendaten bleiben in der Cloud). Die Cloud-Löschung gewinnt beim App-Merge.
 */
export async function softDeleteProject(
  sb: SupabaseClient,
  projectId: string,
): Promise<void> {
  const { error } = await sb
    .from('projects')
    .update({ deleted: true, updated_at: new Date().toISOString(), data: deletedRowData() })
    .eq('id', projectId);
  if (error) fail($t('cd.api.projektKonnteNichtGeloescht'), error);
}

/** Neuen Auftrag anlegen — minimaler Blob, die App normalisiert defensiv. */
export async function insertProject(
  sb: SupabaseClient,
  userId: string,
  input: ProjectHeadInput,
  /** Feste Kennung aus dem Formular (lib/einmal.ts) */
  id: string = crypto.randomUUID(),
): Promise<void> {
  const waehrung = input.budget != null ? await fetchWaehrungVorgabe(sb) : 'EUR';
  const now = Date.now();
  const project: ProjectData = {
    id,
    title: input.title,
    category: input.category,
    status: input.status,
    description: input.description,
    estimatedHours: input.estimatedHours ?? 0,
    loggedHours: 0,
    steps: [],
    materials: [],
    costs: [],
    budget: input.budget ?? undefined,
    currency: waehrung === 'EUR' ? undefined : waehrung,
    deadline: input.deadlineMs != null ? { date: input.deadlineMs } : undefined,
    customer: input.customerName ? { name: input.customerName } : undefined,
    createdAt: now,
    updatedAt: now,
  };
  const { error } = await sb.from('projects').upsert(
    {
      user_id: userId,
      id: project.id,
      data: project,
      updated_at: new Date(now).toISOString(),
      deleted: false,
    },
    { onConflict: 'user_id,id' },
  );
  if (error) fail($t('cd.api.projektKonnteNichtAngelegt'), error);
}

/** Volles Projekt inkl. Schritten/Material/Kosten/Fotos — nur im Detail. */
export async function fetchProject(
  sb: SupabaseClient,
  id: string,
): Promise<ProjectData | null> {
  const { data, error } = await sb
    .from('projects')
    .select('id, deleted, data')
    .eq('id', id)
    .maybeSingle();
  if (error) fail($t('cd.api.projektKonnteNichtGeladen'), error);
  if (!data || data.deleted) return null;
  const p = data.data as ProjectData;
  // Alte Blobs defensiv normalisieren (wie migrateProject in der App).
  return {
    ...p,
    steps: p.steps ?? [],
    materials: p.materials ?? [],
    costs: p.costs ?? [],
  };
}
