// „Mangel offen“ auch ohne Eintrag (24.12.2026): Bei der letzten Prüfung stand ein Punkt auf „Mangel“, gespeichert wurde
// dazu aber nie ein Mangel („Trotzdem speichern“, Handy und Browser). Das Teil galt danach überall als „Geprüft“.
// Die Regel selbst ist mangelPunkte.ts, Zeichen für Zeichen die Datei der Apps. Hier: Laden vom Server, Wörter und Sätze
// (wortgleich mit den Apps). Getestet in tests/pruefen-ohne-eintrag.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { dueFkOf, wordsOf, type PruefConfig } from './config';
import { teileOhneErfasstenMangel } from './mangelPunkte';

type Cfg = Pick<PruefConfig, 'cols' | 'mode' | 'tables' | 'dueKind'>;
type Zeile = { id: string; type: string; started_at: string; canceled: boolean };
const feld = (zeile: object, name: string) => (zeile as Record<string, unknown>)[name];

/** So viele Kennungen je Abfrage (sonst wird die Adresse zu lang). */
const HAEPPCHEN = 100;

/**
 * Prüfungen, zu denen am Server irgendein Mangel steht, auch ein behobener. Fragt nur nach den übergebenen.
 * Ein Fehler wird geworfen: Ohne diese Antwort darf nichts grün sein.
 */
async function pruefungenMitEintrag(sb: SupabaseClient, tabelle: string, ids: readonly string[]): Promise<Set<string>> {
  const mit = new Set<string>();
  for (let i = 0; i < ids.length; i += HAEPPCHEN) {
    let offen = ids.slice(i, i + HAEPPCHEN);
    // Der Server liefert höchstens 1000 Zeilen: weiter fragen, bis zu den übrigen Prüfungen nichts mehr kommt.
    while (offen.length > 0) {
      const { data, error } = await sb.from(tabelle).select('inspection_id').in('inspection_id', offen).limit(1000);
      if (error) throw error;
      const gefunden = new Set((data ?? []).map((d) => String((d as { inspection_id: unknown }).inspection_id)));
      if (gefunden.size === 0) break;
      for (const id of gefunden) mit.add(id);
      offen = offen.filter((id) => !gefunden.has(id));
    }
  }
  return mit;
}

/**
 * Kennzeichnet Prüfungen, deren „Mangel“ nie erfasst wurde und die keine neuere Prüfung überholt hat (`ohneEintrag`).
 * `zeilen` brauchen die Checkliste und müssen je Einheit und Prüfart die jüngste gültige Prüfung enthalten (fetchLatestWindow).
 */
export async function markiereOhneEintrag<T extends Zeile>(sb: SupabaseClient, cfg: Cfg, zeilen: readonly T[]): Promise<(T & { ohneEintrag?: true })[]> {
  const fk = dueFkOf(cfg);
  const pruefungen = zeilen.map((z) => ({
    id: z.id,
    type: z.type,
    startedAt: z.started_at,
    canceled: z.canceled === true,
    checklist: (feld(z, 'checklist') ?? undefined) as Record<string, string> | undefined,
    teil: String(feld(z, fk)),
  }));
  const regel = (mit: ReadonlySet<string>) =>
    teileOhneErfasstenMangel(pruefungen, [...mit].map((inspectionId) => ({ inspectionId })), (p) => p.teil, cfg.dueKind);
  const verdacht = regel(new Set());
  const fragen = pruefungen.filter((p) => !p.canceled && verdacht.has(p.teil) && Object.values(p.checklist ?? {}).includes('defect'));
  const mit = fragen.length > 0 ? await pruefungenMitEintrag(sb, cfg.tables.defect, fragen.map((p) => p.id)) : new Set<string>();
  const teile = regel(mit);
  const markiert = new Set(fragen.filter((p) => teile.has(p.teil) && !mit.has(p.id)).map((p) => p.id));
  return zeilen.map((z) => (markiert.has(z.id) ? { ...z, ohneEintrag: true as const } : z));
}

/** Überträgt das Kennzeichen auf die Prüfungen eines Berichts. `meta` = Fälligkeits-Daten, nur geholt, wenn etwas auf „Mangel“ steht. */
export async function mitOhneEintrag<T extends { id: string; canceled: boolean; checklist: Record<string, unknown> }>(
  pruefungen: T[],
  meta: () => Promise<readonly { id: string; ohneEintrag?: true }[]>,
): Promise<(T & { ohneEintrag?: true })[]> {
  if (!pruefungen.some((p) => !p.canceled && Object.values(p.checklist ?? {}).includes('defect'))) return pruefungen;
  const ohne = new Set((await meta()).filter((m) => m.ohneEintrag).map((m) => m.id));
  return pruefungen.map((p) => (ohne.has(p.id) ? { ...p, ohneEintrag: true as const } : p));
}

/** Kennungen der Teile (Einheiten, im Orts-Modus Orte) mit so einer Prüfung. */
export function teileOhneEintrag(cfg: Pick<PruefConfig, 'cols' | 'mode'>, zeilen: readonly object[]): Set<string> {
  const fk = dueFkOf(cfg);
  return new Set(zeilen.filter((z) => feld(z, 'ohneEintrag') === true && feld(z, fk)).map((z) => String(feld(z, fk))));
}

// ---------------------------------------------------------------------------- Sätze, wortgleich mit den Apps

type Woerter = Pick<PruefConfig, 'labels'>;

/** Rückfrage vor dem Speichern, wenn Punkte auf „Mangel“ noch nicht beschrieben sind. */
export function rueckfrageText(cfg: Woerter, n: number): string {
  const M = wordsOf(cfg).defect.one;
  return n === 1
    ? `1 Punkt steht auf „${M}“, ist aber noch nicht beschrieben. Speicherst du trotzdem, trägt die App ihn als offenen ${M} ein. Eine Beschreibung lässt sich später nicht ergänzen.`
    : `${n} Punkte stehen auf „${M}“, sind aber noch nicht beschrieben. Speicherst du trotzdem, trägt die App jeden davon als offenen ${M} ein. Eine Beschreibung lässt sich später nicht ergänzen.`;
}

/** Beschreibung eines selbst eingetragenen Mangels. Die Apps erkennen genau diesen Satz und zeigen ihn in der Sprache des Handys. */
export function beschreibungAutomatisch(cfg: Woerter): string {
  return `Von der App eingetragen: Der Punkt stand auf „${wordsOf(cfg).defect.one}“, Beschreibung und Einstufung wurden nicht angegeben.`;
}

/** Hinweis bei einer alten Prüfung ohne Eintrag. */
export function altePruefungText(cfg: Woerter): string {
  const W = wordsOf(cfg);
  const neu = W.insp.one === 'Kontrolle' ? 'kontrollieren' : 'prüfen';
  return `Bei der letzten ${W.insp.one} stand etwas auf „${W.defect.one}“, ein ${W.defect.one} wurde aber nicht erfasst. Bitte neu ${neu}.`;
}
