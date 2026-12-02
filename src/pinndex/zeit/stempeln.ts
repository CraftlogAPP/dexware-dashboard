// Laufzettel — Arbeitszeit stempeln, wenn im Web ein EIGENER Auftrag gestartet/fortgesetzt/unterbrochen/fertig/abgesagt
// wird. Gleiche Regeln wie die App (mobile/src/data/zeit.ts zeitNachAuftrag + lib/zeitLogic.ts stempelPlan, hier wörtlich
// übernommen): Die Zeit „beim Kunden“ entsteht aus den Knöpfen des Auftrags. Vorher stempelte das Web nichts — ein im
// Web gestarteter eigener Auftrag fehlte im Arbeitszeitbuch und auf dem Stundenzettel (Prüfbericht 02.12.2026, Fund 1).
// Geschrieben wird nur über die RPC zeit_speichern (data.zeitSpeichern) — gleiche Block-ID = gleicher Block, wie die App.

import { isMine, newId } from '../logic';
import type { Job, JobStatus, PinnMember, PinnOrg, ZeitArt, ZeitBlock } from '../types';
import { endeFehlt, istAktiv } from './logic';

export type StempelAktion =
  | { typ: 'tag' }
  | { typ: 'pause' }
  | { typ: 'weiter'; jobId?: string | null; kunde?: string | null }
  | { typ: 'feierabend' }
  | { typ: 'auftrag'; jobId: string; kunde: string | null }
  | { typ: 'auftragEnde'; jobId: string };

export interface StempelIch {
  userId: string;
  name: string;
  orgId: string;
  /** Büro: Zeit ohne Auftrag heißt „Arbeit“ (sonst), nicht „Fahrt & Sonstiges“ */
  buero: boolean;
}

/** Gratis-Plätze wie App lib/plans FREE_SEATS bzw. zeit_team_abo() am Server (Chef + 1 Monteur). */
const FREE_SEATS = 1;
export const teamAbo = (org: Pick<PinnOrg, 'seat_limit' | 'seat_override'>) => Math.max(org.seat_limit ?? 0, org.seat_override ?? 0) > FREE_SEATS;

/** Darf diese Person stempeln? Zeiterfassung an, aktiv, Büro nur mit Team-Abo (App zeitStatusVon, Entscheid E2). */
export function darfStempeln(org: Pick<PinnOrg, 'zeit_an' | 'seat_limit' | 'seat_override'>, me: Pick<PinnMember, 'active' | 'role'>): boolean {
  return org.zeit_an === true && !!me.active && !(me.role === 'dispatcher' && !teamAbo(org));
}

/** Kunde, wie ihn der Server in den Block kopiert (Kunde, sonst Adresse, sonst Titel). */
export function kundeVon(job: Pick<Job, 'customer_name' | 'address' | 'title'>): string {
  return (job.customer_name?.trim() || job.address?.trim() || job.title).slice(0, 200);
}

const nachBeginn = (a: ZeitBlock, b: ZeitBlock) => Date.parse(a.beginn) - Date.parse(b.beginn) || a.id.localeCompare(b.id);
const eigene = (blocks: ZeitBlock[], userId: string) => blocks.filter((b) => b.user_id === userId && istAktiv(b));

/** Mein laufender Block (offen, nicht „Ende fehlt“) — bei mehreren der jüngste. */
export function offenerBlock(blocks: ZeitBlock[], userId: string, now: number): ZeitBlock | null {
  return eigene(blocks, userId).filter((b) => !b.ende && !endeFehlt(b, now)).sort(nachBeginn).pop() ?? null;
}

function leerBlock(ich: StempelIch, id: string, art: ZeitArt, beginn: string, jobId: string | null, kunde: string | null): ZeitBlock {
  return {
    id,
    org_id: ich.orgId,
    user_id: ich.userId,
    user_name: ich.name,
    art,
    job_id: art === 'auftrag' ? jobId : null,
    kunde: art === 'auftrag' ? kunde : null,
    beginn,
    ende: null,
    nachgetragen: false,
    notiz: null,
    korrigiert_von: null,
    korrigiert_name: null,
    korrigiert_am: null,
    korrektur_grund: null,
    nachgereicht_am: null,
    gestrichen_am: null,
    gestrichen_von: null,
    gestrichen_name: null,
    gestrichen_grund: null,
    created_at: beginn,
    updated_at: beginn,
  };
}

/** Blöcke, die ein Tipp schreibt (geschlossene + neue), in dieser Reihenfolge senden. [] = nichts zu tun. (= App) */
export function stempelPlan(blocks: ZeitBlock[], ich: StempelIch, aktion: StempelAktion, t: number, neueId: () => string): ZeitBlock[] {
  const offen = offenerBlock(blocks, ich.userId, t);
  const tt = offen ? Math.max(t, Date.parse(offen.beginn)) : t;
  const iso = new Date(tt).toISOString();
  const zu = (b: ZeitBlock): ZeitBlock => ({ ...b, ende: iso, updated_at: iso });
  const neu = (art: ZeitArt, jobId: string | null = null, kunde: string | null = null) => leerBlock(ich, neueId(), art, iso, jobId, kunde);
  const frei: ZeitArt = ich.buero ? 'sonst' : 'fahrt';
  switch (aktion.typ) {
    case 'tag':
      return offen ? [] : [neu(frei)];
    case 'pause':
      return !offen || offen.art === 'pause' ? [] : [zu(offen), neu('pause')];
    case 'weiter': {
      if (offen && offen.art !== 'pause') return [];
      const out = offen ? [zu(offen)] : [];
      out.push(aktion.jobId ? neu('auftrag', aktion.jobId, aktion.kunde ?? null) : neu(frei));
      return out;
    }
    case 'feierabend':
      return offen ? [zu(offen)] : [];
    case 'auftrag':
      if (offen?.art === 'auftrag' && offen.job_id === aktion.jobId) return [];
      return [...(offen ? [zu(offen)] : []), neu('auftrag', aktion.jobId, aktion.kunde)];
    case 'auftragEnde':
      return offen?.art === 'auftrag' && offen.job_id === aktion.jobId ? [zu(offen), neu(frei)] : [];
  }
}

/**
 * Welcher Tipp gehört zu einem Zustandswechsel (App zeitNachAuftrag): Start/Weiter = beim Kunden; Pause im Web =
 * „Auftrag unterbrechen“ (→ Fahrt & Sonstiges; eine echte Pause stempelt die App über „Ich mache Pause“);
 * Fertig/Abgesagt = Kundenzeit endet. „gesehen“ stempelt nichts.
 */
export function aktionNachAuftrag(job: Pick<Job, 'id' | 'customer_name' | 'address' | 'title'>, to: JobStatus): StempelAktion | null {
  if (to === 'running') return { typ: 'auftrag', jobId: job.id, kunde: kundeVon(job) };
  if (to === 'paused' || to === 'done' || to === 'canceled') return { typ: 'auftragEnde', jobId: job.id };
  return null;
}

/** Was die Stempel-Hilfe von der Datenquelle braucht (data.ts / demo.ts). */
export interface StempelDaten {
  zeit(from: Date, to: Date, userId?: string | null): Promise<ZeitBlock[] | null>;
  zeitSpeichern(blocks: ZeitBlock[]): Promise<void>;
}

/**
 * Nach einem Zustandswechsel im Web: nur für EIGENE Aufträge (zugewiesen oder Helfer) — startet der Chef die Karte eines
 * Monteurs, ist ER nicht beim Kunden. Liefert die geschriebenen Blöcke ([] = nichts zu tun).
 * Offene Blöcke sind höchstens 16 Std. alt (sonst „Ende fehlt“) — daher reicht der letzte Tag als Grundlage.
 */
export async function zeitNachAuftrag(
  data: StempelDaten,
  org: Pick<PinnOrg, 'id' | 'zeit_an' | 'seat_limit' | 'seat_override'>,
  me: Pick<PinnMember, 'user_id' | 'display_name' | 'role' | 'active'>,
  job: Pick<Job, 'id' | 'customer_name' | 'address' | 'title' | 'assignee_id' | 'helper_ids'>,
  to: JobStatus,
  now: number = Date.now(),
  neueId: () => string = newId,
): Promise<ZeitBlock[]> {
  if (!darfStempeln(org, me) || !isMine(job, me.user_id)) return [];
  const aktion = aktionNachAuftrag(job, to);
  if (!aktion) return [];
  const blocks = (await data.zeit(new Date(now - 26 * 3_600_000), new Date(now + 24 * 3_600_000), me.user_id)) ?? [];
  const ich: StempelIch = { userId: me.user_id, name: me.display_name ?? '', orgId: org.id, buero: me.role === 'dispatcher' };
  const plan = stempelPlan(blocks, ich, aktion, now, neueId);
  if (plan.length) await data.zeitSpeichern(plan);
  return plan;
}
