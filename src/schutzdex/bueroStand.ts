// Unterweisungs-Stand fürs Büro (Übersicht, Mitarbeiter) — gerechnet wie die SchutzDex-App: jede Unterweisung des
// Betriebs gilt für jeden aktiven Mitarbeiter, fällig ein Jahr nach dem jüngsten Nachweis; zuletzt nicht bestanden = offen,
// bis wieder bestanden ist (vorOrt/due.ts = 1:1 App src/lib/due.ts). Vorher zählte das Dashboard „Zuweisungen“ (Tabelle assignment), die die App gar nicht nutzt —
// Ergebnis: im Büro „nichts überfällig“, in der App „abgelaufen“. Reine Logik, getestet in tests/schutzdex-stand.test.mjs.
import { letzterNachweisJePaar, memberStatus, type CompletionLike, type DueInfo, type MemberStatus } from './vorOrt/due';

export interface StandZeile {
  memberId: string;
  briefingId: string;
  info: DueInfo;
}

export interface BueroStand {
  /** Stand je aktivem Mitarbeiter (Schlüssel: member.id) */
  jeMitarbeiter: Map<string, MemberStatus>;
  /** Abgelaufene Unterweisungen (Mitarbeiter × Thema), älteste Fälligkeit zuerst */
  abgelaufen: StandZeile[];
  /** Zuletzt nicht bestandene (Mitarbeiter × Thema), am längsten offene zuerst */
  durchgefallen: StandZeile[];
  /** Bald fällige (≤ 30 Tage), früheste zuerst */
  bald: StandZeile[];
  /** Aktive Mitarbeiter mit mindestens einer abgelaufenen Unterweisung */
  mitarbeiterAbgelaufen: number;
  /** Aktive Mitarbeiter, bei denen mindestens eine Unterweisung zuletzt nicht bestanden wurde */
  mitarbeiterDurchgefallen: number;
  /** Paare Mitarbeiter × Thema, die noch nie gemacht wurden */
  nochNie: number;
}

export function bueroStand(
  members: { id: string; aktiv: boolean }[],
  briefings: { id: string }[],
  completions: CompletionLike[],
  now: Date = new Date(),
): BueroStand {
  const letzte = letzterNachweisJePaar(completions);
  const ids = briefings.map((b) => b.id);
  const jeMitarbeiter = new Map<string, MemberStatus>();
  const abgelaufen: StandZeile[] = [];
  const durchgefallen: StandZeile[] = [];
  const bald: StandZeile[] = [];
  let mitarbeiterAbgelaufen = 0;
  let mitarbeiterDurchgefallen = 0;
  let nochNie = 0;
  for (const m of members) {
    if (!m.aktiv) continue;
    const st = memberStatus(m.id, ids, letzte, now);
    jeMitarbeiter.set(m.id, st);
    if (st.state === 'expired') mitarbeiterAbgelaufen++;
    if (st.failed > 0) mitarbeiterDurchgefallen++;
    nochNie += st.missing;
    for (const it of st.items) {
      if (it.info.state === 'overdue') abgelaufen.push({ memberId: m.id, briefingId: it.briefingId, info: it.info });
      else if (it.info.state === 'failed') durchgefallen.push({ memberId: m.id, briefingId: it.briefingId, info: it.info });
      else if (it.info.state === 'soon') bald.push({ memberId: m.id, briefingId: it.briefingId, info: it.info });
    }
  }
  const nachDatum = (a: StandZeile, b: StandZeile) => (a.info.dueAt?.getTime() ?? 0) - (b.info.dueAt?.getTime() ?? 0);
  abgelaufen.sort(nachDatum);
  durchgefallen.sort((a, b) => (a.info.failedAt?.getTime() ?? 0) - (b.info.failedAt?.getTime() ?? 0));
  bald.sort(nachDatum);
  return { jeMitarbeiter, abgelaufen, durchgefallen, bald, mitarbeiterAbgelaufen, mitarbeiterDurchgefallen, nochNie };
}
