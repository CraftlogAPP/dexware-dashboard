// Das eine Schild je Einheit bzw. Ort in den Listen von „Vor Ort“. Reihenfolge wie im Dashboard (DashListen.tsx): gesperrt,
// fällig, Mangel offen, neue Einheit, bald fällig — grün nur, wenn nichts davon zutrifft und die Mängel bekannt sind.
import type { PruefConfig } from './config';
import type { UnitState } from './due';
import { mangelSchild, type MangelStand } from './ortsStand';

const BADGE: Record<UnitState, { cls: string; label: string }> = {
  blocked: { cls: 'badge red', label: 'Gesperrt' },
  overdue: { cls: 'badge red', label: 'Fällig' },
  never: { cls: 'badge amber', label: 'Noch nie geprüft' },
  soon: { cls: 'badge amber', label: 'Bald fällig' },
  ok: { cls: 'badge green', label: 'Geprüft' },
};

export function StandSchild({
  cfg,
  st,
  mangel,
  neu = false,
  gruenErlaubt,
}: {
  cfg: PruefConfig;
  st: UnitState;
  mangel: MangelStand | undefined;
  /** Orts-Modus: Hier steht etwas, das erst nach der letzten Prüfung angelegt wurde (cfg.neuSeit) */
  neu?: boolean;
  /** false = die Mängel sind nicht bekannt, dann kein Grün */
  gruenErlaubt: boolean;
}) {
  if (st === 'ok' || st === 'soon') {
    if (mangel) return <span className="badge amber">{mangelSchild(cfg, mangel.stufe)}</span>;
    if (neu && cfg.neuSeit) return <span className="badge amber">{cfg.neuSeit.ort}</span>;
    if (st === 'ok' && !gruenErlaubt) return null;
  }
  return <span className={BADGE[st].cls}>{BADGE[st].label}</span>;
}
