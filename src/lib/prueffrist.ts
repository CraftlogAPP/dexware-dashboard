// LeiterDex: Frist der regelmäßigen Prüfung je Betrieb (org.expert_interval_days, Server-Prüfung 1–3650 Tage) — wie die
// Einstellungen der App (SettingsScreen „Prüffrist der regelmäßigen Prüfung“: 12/6/3 Monate oder eigene Tage, nur Inhaber).
// Vorher nur in der App änderbar. Reine Logik, getestet in tests/leiterdex-prueffrist.test.mjs.

/** Voreinstellungen wortgleich mit LeiterDex mobile/src/types.ts EXPERT_INTERVAL_PRESETS */
export const PRUEFFRIST_VORGABEN: { days: number; label: string }[] = [
  { days: 365, label: '12 Monate' },
  { days: 183, label: '6 Monate' },
  { days: 92, label: '3 Monate' },
];
export const PRUEFFRIST_MIN = 1;
export const PRUEFFRIST_MAX = 3650;

/** Eingabe prüfen: ganze Tage 1–3650, sonst eine verständliche Meldung (statt eines Server-Fehlers). */
export function prueffristAusEingabe(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9]/g, ''));
  if (!Number.isFinite(n) || n < PRUEFFRIST_MIN || n > PRUEFFRIST_MAX || !Number.isInteger(n)) {
    throw new Error(`Die Prüffrist muss zwischen ${PRUEFFRIST_MIN} und ${PRUEFFRIST_MAX} Tagen liegen (Standard 365 = 12 Monate).`);
  }
  return n;
}

/** Anzeige wie die App: Voreinstellung mit Namen, sonst „N Tage“. */
export function prueffristText(days: unknown): string {
  const n = Number(days);
  return PRUEFFRIST_VORGABEN.find((p) => p.days === n)?.label ?? (Number.isFinite(n) && n > 0 ? `${n} Tage` : '12 Monate');
}
