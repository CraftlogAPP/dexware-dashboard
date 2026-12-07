// „Welche Unterweisungen brauche ich?“ im Browser (07.12.2026, Angleichung an SuggestBriefingsScreen der App):
// KI schlägt typische Pflicht-Unterweisungen für Branche + Land vor (/suggest-briefings, auch Gratis mit kleinerem
// Tageskontingent — der Server regelt das). Prüfung wie validateSuggestions der App. Vorschläge werden je Betrieb
// gemerkt, damit sie beim erneuten Öffnen STABIL bleiben (sonst formuliert die KI jedes Mal neu und die Markierung
// „bereits eingefügt“ — Abgleich über das Thema — bricht); „Neu vorschlagen“ holt bewusst neue.
import type { Session } from '@supabase/supabase-js';
import { kiPost, type Land } from './beurteilung';

export interface Vorschlag {
  thema: string;
  beschreibung: string;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** Wie validateSuggestions der App: unvollständige Einträge weglassen, mindestens einer muss bleiben. */
export function pruefeVorschlaege(raw: unknown): Vorschlag[] {
  if (!raw || typeof raw !== 'object') throw new Error('Antwort ist kein Objekt');
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.themen)) throw new Error('Themen fehlen');
  const themen = (r.themen as unknown[])
    .map((x) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
      return { thema: text(o.thema), beschreibung: text(o.beschreibung) };
    })
    .filter((x) => x.thema && x.beschreibung);
  if (themen.length === 0) throw new Error('Keine verwertbaren Themen');
  return themen;
}

export function kiVorschlaege(session: Session | null, input: { land: Land; branche: string }): Promise<Vorschlag[]> {
  return kiPost(session, '/suggest-briefings', input, pruefeVorschlaege);
}

/** Abgleich „bereits eingefügt“ wie die App: Thema ohne Rand-Leerzeichen, Kleinschreibung. */
export const normThema = (s: string) => s.trim().toLowerCase();

const cacheKey = (orgId: string) => `schutzdex_vorschlaege_v1:${orgId}`;

export function gemerkteVorschlaege(orgId: string): Vorschlag[] | null {
  try {
    const roh = localStorage.getItem(cacheKey(orgId));
    return roh ? pruefeVorschlaege({ themen: JSON.parse(roh) }) : null;
  } catch {
    return null; // kaputter Speicher → einfach neu holen
  }
}

export function merkeVorschlaege(orgId: string, v: Vorschlag[]): void {
  try {
    localStorage.setItem(cacheKey(orgId), JSON.stringify(v));
  } catch {
    /* Speicher voll/gesperrt — dann eben jedes Mal neu */
  }
}
