import { dueStatusText, type DueInfo, type DueStatus } from './due';
import { UVV_RESULT_LABEL, type UvvResult } from './types';
import { fmtDate } from '../lib/format';
import { $t } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

const DUE_BADGE_CLASS: Record<DueStatus, string> = {
  ok: 'badge green',
  soon: 'badge amber',
  overdue: 'badge red',
  missing: 'badge',
  befund: 'badge red',
};

export function DueBadge({ due }: { due: DueInfo }) {
  return <span className={DUE_BADGE_CLASS[due.status]}>{dueStatusText(due)}</span>;
}

/** Fälligkeitsdatum mit Tages-Hinweis, z. B. "05.08.2026 (in 12 Tagen)"; durchgefallen: „Nicht bestanden · 20.12.2026“. */
export function dueLabel(due: DueInfo): string {
  if (due.befund) return `${dueStatusText(due)} · ${fmtDate(due.befund.date)}`;
  if (!due.dueDate) return '—';
  const date = fmtDate(due.dueDate.toISOString());
  if (due.days == null) return date;
  if (due.days === 0) return $t('kd.badges.heute', { date });
  const n = Math.abs(due.days);
  if (due.days < 0) return n === 1 ? $t('kd.badges.seit1Tag', { date }) : $t('kd.badges.seitTagen', { date, n, '#': n });
  return n === 1 ? $t('kd.badges.in1Tag', { date }) : $t('kd.badges.inTagen', { date, n, '#': n });
}

const RESULT_BADGE_CLASS: Record<UvvResult, string> = {
  bestanden: 'badge green',
  maengel: 'badge amber',
  nicht_bestanden: 'badge red',
};

export function ResultBadge({ result }: { result: UvvResult }) {
  return (
    <span className={RESULT_BADGE_CLASS[result]}>{UVV_RESULT_LABEL[result]}</span>
  );
}
