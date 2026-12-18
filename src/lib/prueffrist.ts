// LeiterDex: Frist der regelmäßigen Prüfung je Betrieb (org.expert_interval_days, Server-Prüfung 1–3650 Tage) — wie die
// Einstellungen der App (SettingsScreen „Prüffrist der regelmäßigen Prüfung“: 12/6/3 Monate oder eigene Tage, nur Inhaber).
// Vorher nur in der App änderbar. Reine Logik, getestet in tests/leiterdex-prueffrist.test.mjs.

/** Voreinstellungen wortgleich mit LeiterDex mobile/src/types.ts EXPERT_INTERVAL_PRESETS */
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export const PRUEFFRIST_VORGABEN: { days: number; label: string }[] = [
  { days: 365, get label() { return $t('rahmen.lib.prueffrist.t12Monate'); } },
  { days: 183, get label() { return $t('rahmen.lib.prueffrist.t6Monate'); } },
  { days: 92, get label() { return $t('rahmen.lib.prueffrist.t3Monate'); } },
];
export const PRUEFFRIST_MIN = 1;
export const PRUEFFRIST_MAX = 3650;

/** Eingabe prüfen: ganze Tage 1–3650, sonst eine verständliche Meldung (statt eines Server-Fehlers). */
export function prueffristAusEingabe(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9]/g, ''));
  if (!Number.isFinite(n) || n < PRUEFFRIST_MIN || n > PRUEFFRIST_MAX || !Number.isInteger(n)) {
    throw new Error($t('rahmen.lib.prueffrist.diePrueffristMussZwischen', { PRUEFFRIST_MIN, PRUEFFRIST_MAX }));
  }
  return n;
}

/** Anzeige wie die App: Voreinstellung mit Namen, sonst „N Tage“. */
export function prueffristText(days: unknown): string {
  const n = Number(days);
  return PRUEFFRIST_VORGABEN.find((p) => p.days === n)?.label ?? (Number.isFinite(n) && n > 0 ? $t('rahmen.lib.prueffrist.tage', { n }) : $t('rahmen.lib.prueffrist.t12Monate'));
}
