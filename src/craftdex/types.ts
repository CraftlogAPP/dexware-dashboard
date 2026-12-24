// Domain-Typen des CraftDex-Cloud-Syncs. Anderes Modell als die Prüf-Apps:
// EIN User = EIN Konto (kein Betrieb/Team), alle Projekte liegen als
// jsonb-Blob in projects.data — inkl. Base64-Fotos (photoBase64 am Projekt
// und an jedem Schritt). Listen selektieren deshalb nur skalare JSON-Felder,
// nie den ganzen Blob (siehe api.ts).

import { $t } from '../i18n/index.ts';
import '../i18n/de/cd.ts';

export type ProjectStatus = 'quote' | 'in_progress' | 'completed' | 'invoiced';

// Labels wie in der App (mobile i18n de.ts)
export const STATUS_LABELS: Record<ProjectStatus, string> = {
  get quote() { return $t('cd.types.angebot'); },
  get in_progress() { return $t('cd.types.inArbeit'); },
  get completed() { return $t('cd.types.abgeschlossen'); },
  get invoiced() { return $t('cd.types.abgerechnet'); },
};

export const CATEGORY_LABELS: Record<string, string> = {
  get handwerk() { return $t('cd.types.handwerk'); },
  get arbeit() { return $t('cd.types.arbeit'); },
  get sport() { return $t('cd.types.sport'); },
  get lernen() { return $t('cd.types.lernen'); },
  get sonstiges() { return $t('cd.types.sonstiges'); },
};

/** Unterkategorien, nur im Bereich „Arbeit“ (App src/types CATEGORIES, getSubLabel) */
const SUB_LABELS: Record<string, string> = {
  get buero() { return $t('cd.types.buero'); },
  get material() { return $t('cd.types.material'); },
  get projekt() { return $t('cd.types.projekt'); },
  get meeting() { return $t('cd.types.meeting'); },
  get admin() { return $t('cd.types.admin'); },
  get kunde() { return $t('cd.types.kunde'); },
};

/** Bereich wie in der App (migrateProject): alte flache Werte gehören zu „Handwerk“, Unbekanntes zu „Sonstiges“. */
export function bereichVon(category: string | null | undefined): string {
  if (category && CATEGORY_LABELS[category]) return category;
  return ['holz', 'metall', 'elektronik', 'textil'].includes(category ?? '') ? 'handwerk' : 'sonstiges';
}

/** „💼 Arbeit · Büro“ oder nur „🛠️ Handwerk“ (App categoryLabel) */
export function bereichText(p: { category: string | null; subcategory?: string | null }): string {
  const bereich = bereichVon(p.category);
  const unter = bereich === 'arbeit' ? SUB_LABELS[p.subcategory ?? ''] : undefined;
  return unter ? `${CATEGORY_LABELS[bereich]} · ${unter}` : CATEGORY_LABELS[bereich];
}

/** Schmale Listen-Zeile — nur skalare Felder aus dem data-jsonb. */
export interface ProjectSummary {
  id: string;
  updated_at: string;
  title: string | null;
  category: string | null;
  subcategory?: string | null;
  status: ProjectStatus | null;
  estimated_hours: number | null;
  logged_hours: number | null;
  budget: number | null;
  /** Währung der Beträge; fehlt sie, ist es Euro (waehrung.ts) */
  currency: string | null;
  deadline_ms: number | null;
  customer_name: string | null;
  created_ms: number | null;
}

// --- Voller Projekt-Blob (nur im Detail laden; Shape wie mobile src/types) ---
export interface Step {
  id: string;
  title: string;
  done: boolean;
  photoBase64?: string;
}

export interface Material {
  id: string;
  name: string;
  amount?: string;
  done: boolean;
}

export interface MaterialCost {
  id: string;
  name: string;
  price: number;
}

export interface ProjectData {
  id: string;
  title: string;
  category: string;
  subcategory?: string;
  description?: string;
  photoBase64?: string;
  estimatedHours: number;
  loggedHours: number;
  steps: Step[];
  materials: Material[];
  costs: MaterialCost[];
  budget?: number;
  /** Währung der Beträge, z. B. „CHF“; fehlt sie, ist es Euro (App src/lib/waehrung.ts) */
  currency?: string;
  /** notificationId = geplante Erinnerung auf dem Gerät (App) — beim Speichern eines unveränderten Termins erhalten */
  deadline?: { date: number; notificationId?: string };
  customer?: { name?: string; phone?: string; address?: string };
  status?: ProjectStatus;
  createdAt: number;
  updatedAt: number;
}
