// KOPIE aus Wechselplan/mobile/src/lib/describe.ts (Stand 02.12.2026, Wechselplan c9e8429) — gleiche Rechnung/Texte wie die App, nur dort ändern und hierher kopieren.
// Texte für Anfragen und Verlaufs-Einträge — neutral formuliert, gleich in App und PDF.
import type { DB, LogEntry, Slot, SwapRequest } from '../types';
import { fmtDay, fmtRange, fmtStamp, shortDay, topicLabel, WD_SHORT, fmtMoney } from './format';
import { otherSlot, shortTime } from './plan';

type Names = Record<Slot, string>;

export function swapTitle(s: SwapRequest): string {
  return s.kind === 'pattern' ? 'Neues Muster' : s.kind === 'holiday' ? (s.payload.override_kind === 'other' ? 'Ausnahme' : 'Ferien') : 'Tausch';
}

/** Ein Satz, was bei Annahme passiert. */
export function swapSummary(s: SwapRequest, names: Names): string {
  if (s.kind === 'swap') {
    const a = `${s.dates.map(shortDay).join(', ')} → ${names[s.dates_slot ?? 'a']}`;
    const b = s.offer_dates.length ? `; im Gegenzug ${s.offer_dates.map(shortDay).join(', ')} → ${names[otherSlot(s.dates_slot ?? 'a')]}` : '';
    return a + b;
  }
  if (s.kind === 'holiday') {
    const p = s.payload;
    return `${fmtRange(p.from_date ?? '', p.to_date ?? '')} bei ${names[p.slot ?? 'a']}${p.note ? ` („${p.note}“)` : ''}`;
  }
  const p = s.payload;
  return `Ab ${fmtDay(p.start_date)}: ${patternText(p.slots as Slot[] | undefined, names)}, Übergabe ${shortTime(p.handover_time ?? '18:00')} Uhr${p.handover_place ? ` · ${p.handover_place}` : ''}`;
}

/** „2 Wochen: Mo–So Anna, Mo–So Tom“ (knapp) */
export function patternText(slots: Slot[] | undefined, names: Names): string {
  if (!slots?.length) return '';
  const weeks = Math.ceil(slots.length / 7);
  const parts: string[] = [];
  let i = 0;
  while (i < slots.length) {
    let j = i;
    while (j + 1 < slots.length && slots[j + 1] === slots[i]) j++;
    const len = j - i + 1;
    parts.push(`${len} ${len === 1 ? 'Tag' : 'Tage'} ${names[slots[i]]}`);
    i = j + 1;
  }
  return `${weeks === 1 ? '1 Woche' : `${weeks} Wochen`} (${parts.join(', ')})`;
}

export const STATUS_TEXT: Record<SwapRequest['status'], string> = { open: 'Offen', accepted: 'Angenommen', declined: 'Abgelehnt', withdrawn: 'Zurückgezogen' };

const FIELD: Record<string, string> = {
  name: 'Name', birthdate: 'Geburtstag', doctor: 'Arzt', doctor_phone: 'Arzt-Telefon', allergies: 'Allergien', medication: 'Medikamente',
  clothing_size: 'Kleidergröße', shoe_size: 'Schuhgröße', school: 'Schule/Kita', school_contact: 'Kontakt Schule/Kita', insurance: 'Versicherung', notes: 'Notizen',
};
export const fieldLabel = (k: string) => FIELD[k] ?? k;

/** Ein Verlaufs-Eintrag als Satz (ohne Wertung). */
export function logText(l: LogEntry, names: Names, actorName: string): string {
  const d = l.data ?? {};
  const s = (k: string) => (typeof d[k] === 'string' ? (d[k] as string) : '');
  switch (l.kind) {
    case 'member_joined': return `${s('name') || actorName} ist der Familie beigetreten.`;
    case 'member_left': return `${s('name') || 'Ein Elternteil'} hat das Konto gelöscht.`;
    case 'member_changed': return `${actorName} hat Name oder Farbe geändert.`;
    case 'message': return `${actorName} hat eine Nachricht geschrieben${topicLabel(s('topic')) ? ` (${topicLabel(s('topic'))})` : ''}.`;
    case 'swap_requested': {
      const kind = s('kind');
      return `${actorName} hat ${kind === 'pattern' ? 'ein neues Muster vorgeschlagen' : kind === 'holiday' ? 'Ferien/eine Ausnahme angefragt' : 'einen Tausch angefragt'}.`;
    }
    case 'swap_accepted': return `${actorName} hat eine Anfrage angenommen.`;
    case 'swap_declined': return `${actorName} hat eine Anfrage abgelehnt${s('note') ? ` („${s('note')}“)` : ''}.`;
    case 'swap_withdrawn': return `${actorName} hat eine Anfrage zurückgezogen.`;
    case 'pattern_set': return `Neues Muster ab ${fmtDay(s('start_date'))} (Übergabe ${s('handover_time') || '18:00'} Uhr).`;
    case 'override_set': return `${fmtRange(s('from_date'), s('to_date'))} bei ${names[(s('slot') || 'a') as Slot]} (${s('kind') === 'swap' ? 'Tausch' : s('kind') === 'holiday' ? 'Ferien' : 'Ausnahme'}).`;
    case 'override_removed': return `${actorName} hat die Ausnahme ${fmtRange(s('from_date'), s('to_date'))} entfernt.`;
    case 'event_added': return `${actorName} hat den Termin „${s('title')}“ eingetragen.`;
    case 'event_changed': return `${actorName} hat den Termin „${s('title')}“ geändert.`;
    case 'event_removed': return `${actorName} hat den Termin „${s('title')}“ entfernt.`;
    case 'child_added': return `${actorName} hat ${s('name')} hinzugefügt.`;
    case 'child_removed': return `${actorName} hat ${s('name')} entfernt.`;
    case 'child_changed': {
      const f = Array.isArray(d.fields) ? (d.fields as string[]).map(fieldLabel).join(', ') : '';
      return `${actorName} hat in der Mappe von ${s('name')} geändert: ${f}.`;
    }
    case 'expense_added': return `${actorName} hat die Ausgabe „${s('title')}“ (${fmtMoney(Number(d.amount_cents ?? 0))}) eingetragen.`;
    case 'expense_confirmed': return `${actorName} hat „${s('title')}“ bestätigt.`;
    case 'expense_declined': return `${actorName} hat „${s('title')}“ abgelehnt${s('reason') ? ` („${s('reason')}“)` : ''}.`;
    case 'expense_settled': return `${actorName} hat den Ausgleich für „${s('title')}“ bestätigt.`;
    case 'expense_removed': return `${actorName} hat die offene Ausgabe „${s('title')}“ gelöscht.`;
    case 'family_changed':
      if (s('art') === 'waehrung') return `${actorName} hat die Währung von ${s('alt')} auf ${s('neu')} geändert.`;
      return `${actorName} hat die Familien-Einstellungen geändert.`;
    default: return `${actorName}: ${l.kind}`;
  }
}

export function logIcon(kind: string): 'message-circle' | 'repeat' | 'calendar' | 'credit-card' | 'user' | 'grid' | 'sun' | 'settings' | 'book-open' {
  if (kind === 'message') return 'message-circle';
  if (kind.startsWith('swap')) return 'repeat';
  if (kind.startsWith('event')) return 'calendar';
  if (kind.startsWith('expense')) return 'credit-card';
  if (kind.startsWith('member')) return 'user';
  if (kind === 'pattern_set') return 'grid';
  if (kind.startsWith('override')) return 'sun';
  if (kind.startsWith('child')) return 'book-open';
  return 'settings';
}

export function namesOf(db: DB): Names {
  const n = (slot: Slot) => db.members.find((m) => m.slot === slot)?.display_name?.trim() || db.family.absent_name?.trim() || (slot === 'a' ? 'Elternteil 1' : 'Elternteil 2');
  return { a: n('a'), b: n('b') };
}

export { fmtStamp, WD_SHORT };
