// Unterweisungs-Stand fürs Büro (Übersicht, Mitarbeiter) — gerechnet wie die SchutzDex-App: jede Unterweisung des
// Betriebs gilt für jeden aktiven Mitarbeiter, fällig ein Jahr nach dem letzten BESTANDENEN Nachweis (vorOrt/due.ts =
// 1:1 App src/lib/due.ts). Vorher zählte das Dashboard „Zuweisungen“ (Tabelle assignment), die die App gar nicht nutzt —
// Ergebnis: im Büro „nichts überfällig“, in der App „abgelaufen“. Reine Logik, getestet in tests/schutzdex-stand.test.mjs.
import { lastPassedByPair, memberStatus, type CompletionLike, type DueInfo, type MemberStatus } from './vorOrt/due';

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
  /** Bald fällige (≤ 30 Tage), früheste zuerst */
  bald: StandZeile[];
  /** Aktive Mitarbeiter mit mindestens einer abgelaufenen Unterweisung */
  mitarbeiterAbgelaufen: number;
  /** Paare Mitarbeiter × Thema, die noch nie bestanden wurden */
  nochNie: number;
}

export function bueroStand(
  members: { id: string; aktiv: boolean }[],
  briefings: { id: string }[],
  completions: CompletionLike[],
  now: Date = new Date(),
): BueroStand {
  const lastPassed = lastPassedByPair(completions);
  const ids = briefings.map((b) => b.id);
  const jeMitarbeiter = new Map<string, MemberStatus>();
  const abgelaufen: StandZeile[] = [];
  const bald: StandZeile[] = [];
  let mitarbeiterAbgelaufen = 0;
  let nochNie = 0;
  for (const m of members) {
    if (!m.aktiv) continue;
    const st = memberStatus(m.id, ids, lastPassed, now);
    jeMitarbeiter.set(m.id, st);
    if (st.state === 'expired') mitarbeiterAbgelaufen++;
    nochNie += st.missing;
    for (const it of st.items) {
      if (it.info.state === 'overdue') abgelaufen.push({ memberId: m.id, briefingId: it.briefingId, info: it.info });
      else if (it.info.state === 'soon') bald.push({ memberId: m.id, briefingId: it.briefingId, info: it.info });
    }
  }
  const nachDatum = (a: StandZeile, b: StandZeile) => (a.info.dueAt?.getTime() ?? 0) - (b.info.dueAt?.getTime() ?? 0);
  abgelaufen.sort(nachDatum);
  bald.sort(nachDatum);
  return { jeMitarbeiter, abgelaufen, bald, mitarbeiterAbgelaufen, nochNie };
}
