// Unterweisung im Browser mit KI erstellen (07.12.2026, Web-Paket SchutzDex Teil B2) — Spiegel der App:
//   KI          = SchutzDex src/lib/ai.ts generateBriefing (POST /generate-briefing)
//   Prüfung     = SchutzDex src/lib/aiValidate.ts validateBriefing — bitte gleich halten
//   Speichern   = SchutzDex src/lib/queries.ts createBriefing (generiert_von 'ki', version 1)
//   Gratis-Grenze = 1 Unterweisung ohne Pro (FREE_LIMITS.briefings; Server-Auslöser briefing_gratis_grenze prüft ebenso).
// Bearbeiten wie die App vc47: KI-Entwurf vor dem Speichern, „Selbst schreiben“ (manuell) und später als neue Version
// (aktualisiereUnterweisung; Formular-Logik in unterweisungEditor.ts).

import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../lib/orgApi';
import { GRENZE_UNKLAR, ProUnklarError, proFuerGrenze } from '../lib/proStand';
import { kiPost, type Land } from './beurteilung';
import { FREE_LIMITS } from './vorOrt/rows';

export interface Abschnitt {
  titel: string;
  text: string;
  kernpunkte: string[];
}
export interface Frage {
  frage: string;
  optionen: string[];
  loesung_index: number;
}
export interface UnterweisungEntwurf {
  titel: string;
  content: Abschnitt[];
  questions: Frage[];
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter((s) => s.length > 0) : []);

/** Titel, mind. 1 Abschnitt mit Text; jede Frage mit ≥ 2 Antworten und gültiger Lösung (keine Antwort still entfernen). */
export function pruefeUnterweisung(raw: unknown): UnterweisungEntwurf {
  if (!raw || typeof raw !== 'object') throw new Error('Antwort ist kein Objekt');
  const r = raw as Record<string, unknown>;
  const titel = text(r.titel);
  if (!titel) throw new Error('Titel fehlt');
  if (!Array.isArray(r.content) || r.content.length === 0) throw new Error('Abschnitte fehlen');
  const content = (r.content as unknown[]).map((s, i): Abschnitt => {
    const o = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
    const st = text(o.titel);
    const tx = text(o.text);
    if (!st && !tx) throw new Error(`Abschnitt ${i + 1} ist leer`);
    return { titel: st, text: tx, kernpunkte: strings(o.kernpunkte) };
  });
  if (!Array.isArray(r.questions)) throw new Error('Fragen fehlen');
  const questions = (r.questions as unknown[]).map((q, i): Frage => {
    const o = (q && typeof q === 'object' ? q : {}) as Record<string, unknown>;
    const frage = text(o.frage);
    if (!frage) throw new Error(`Frage ${i + 1} hat keinen Text`);
    if (!Array.isArray(o.optionen)) throw new Error(`Frage ${i + 1} hat keine Antworten`);
    const roh = o.optionen as unknown[];
    if (roh.length < 2 || roh.some((x) => !text(x))) throw new Error(`Frage ${i + 1} hat ungültige Antworten`);
    const idx = o.loesung_index;
    if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0 || idx >= roh.length) throw new Error(`Frage ${i + 1} hat keine gültige Lösung`);
    return { frage, optionen: roh.map(text), loesung_index: idx };
  });
  return { titel, content, questions };
}

/** Themen aus dem Eingabefeld: mit Komma getrennt, höchstens 10 (der Worker kappt ebenso). */
export function themenListe(eingabe: string): string[] {
  return eingabe
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);
}

export function kiUnterweisung(
  session: Session | null,
  input: { land: Land; branche: string; taetigkeit?: string; themen?: string[] },
): Promise<UnterweisungEntwurf> {
  return kiPost(session, '/generate-briefing', input, pruefeUnterweisung);
}

/**
 * Darf eine weitere Unterweisung angelegt werden? Unter der Gratis-Grenze ja, sonst nur mit Pro.
 * Zahl nicht ermittelbar oder Pro unklar → ProUnklarError („gleich nochmal“) — nie still erlauben.
 */
export async function unterweisungFrei(sb: SupabaseClient, proStand: () => Promise<boolean | null>): Promise<boolean> {
  const { count, error } = await sb.from('briefing').select('id', { count: 'exact', head: true });
  if (error || typeof count !== 'number') throw new ProUnklarError(GRENZE_UNKLAR);
  if (count < FREE_LIMITS.briefings) return true;
  return proFuerGrenze(await proStand().catch(() => null));
}

export async function speichereUnterweisung(
  sb: SupabaseClient,
  input: {
    orgId: string;
    entwurf: UnterweisungEntwurf;
    land: Land;
    branche: string | null;
    taetigkeit: string | null;
    thema: string | null;
    /** 'manuell' = selbst geschrieben; ein vor dem Speichern bearbeiteter KI-Entwurf bleibt 'ki' (wie die App) */
    generiertVon?: 'ki' | 'manuell';
  },
  /** Feste Kennung des Entwurfs (lib/einmal.ts) */
  id: string = crypto.randomUUID(),
): Promise<void> {
  const { error } = await sb.from('briefing').insert({
    id,
    org_id: input.orgId,
    titel: input.entwurf.titel,
    thema: input.thema,
    land: input.land,
    branche: input.branche,
    taetigkeit: input.taetigkeit,
    content: input.entwurf.content,
    questions: input.entwurf.questions,
    generiert_von: input.generiertVon ?? 'ki',
    version: 1,
  });
  if (error) fail('Speichern fehlgeschlagen', error);
}

/** Gespeicherte Unterweisung mit Inhalt (die Liste lädt nur die Kopfdaten). null = nicht (mehr) vorhanden. */
export interface UnterweisungVoll extends UnterweisungEntwurf {
  id: string;
  version: number;
  generiert_von: string;
  thema: string | null;
  taetigkeit: string | null;
  created_at: string;
}
export async function ladeUnterweisung(sb: SupabaseClient, id: string): Promise<UnterweisungVoll | null> {
  const { data, error } = await sb.from('briefing').select('*').eq('id', id).maybeSingle();
  if (error) fail('Unterweisung laden fehlgeschlagen', error);
  return (data as UnterweisungVoll | null) ?? null;
}

/**
 * Gespeicherte Unterweisung ändern (wie updateBriefing der App, vc47): Titel, Abschnitte, Fragen; Version + 1 — nur wenn
 * die geladene Version noch aktuell ist (sonst hat inzwischen jemand anderes geändert, z. B. in der App). Bisherige
 * Nachweise behalten ihre Version und die Prüfsumme des Inhalts, den der Mitarbeiter gesehen hat (completion append-only).
 */
export async function aktualisiereUnterweisung(sb: SupabaseClient, id: string, alteVersion: number, neu: UnterweisungEntwurf): Promise<number> {
  const { data, error } = await sb
    .from('briefing')
    .update({ titel: neu.titel, content: neu.content, questions: neu.questions, version: alteVersion + 1 })
    .eq('id', id)
    .eq('version', alteVersion)
    .select('id');
  if (error) fail('Speichern fehlgeschlagen', error);
  if (!(data as unknown[] | null)?.length)
    throw new Error('Die Unterweisung wurde inzwischen geändert oder gelöscht (z. B. in der App). Bitte neu laden und noch einmal ändern.');
  return alteVersion + 1;
}

export const UNTERWEISUNG_GRENZE_TEXT = `Ohne Pro ist ${FREE_LIMITS.briefings} Unterweisung möglich. Mit SchutzDex Pro legst du beliebig viele an — Pro kannst du hier im Browser unter „Abo“ abschließen.`;
