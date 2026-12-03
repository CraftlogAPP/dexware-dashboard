// KOPIE des Saldo-Teils aus Wechselplan/mobile/src/lib/rules.ts (Stand 02.12.2026, Wechselplan c9e8429) — gleiche Rechnung
// wie die App (Ausgaben-Reiter und PDF). Die Regeln selbst (wer darf was) prüft der Server; das Web ruft dieselben RPCs.
import type { Expense } from '../types';

export interface Balance {
  /** > 0: b schuldet a; < 0: a schuldet b (in Cent) */
  net: number;
  /** Summe der noch nicht bestätigten Ausgaben (Cent) */
  pending: number;
}

/** Anteil, den der jeweils ANDERE an einer Ausgabe trägt (Cent). */
export function otherShare(e: Pick<Expense, 'amount_cents' | 'paid_by_slot' | 'split_pct_a'>): number {
  const pctOther = e.paid_by_slot === 'a' ? 100 - e.split_pct_a : e.split_pct_a;
  return Math.round((e.amount_cents * pctOther) / 100);
}

export function balance(expenses: Expense[]): Balance {
  let net = 0;
  let pending = 0;
  for (const e of expenses) {
    if (e.deleted_at) continue;
    if (e.status === 'confirmed') net += e.paid_by_slot === 'a' ? otherShare(e) : -otherShare(e);
    if (e.status === 'open') pending += e.amount_cents;
  }
  return { net, pending };
}
