// Glätte-Frühwarnung „Wecken bei“ je Betrieb (Weck-Empfindlichkeit, Alex 10.12.2026) — wie die App
// (WinterDex mobile/src/lib/weckEmpfindlichkeit.ts, gleiche Texte und Werte; Vergleich: mobile/scripts/test-weck-empfindlichkeit.js
// <Pfad zu diesem Checkout>). Server: org.weck_empfindlichkeit, leer = Automatisch, 'jede', 'eis_schnee'
// (WinterDex/supabase/NACHTRAG-WECK-EMPFINDLICHKEIT-2026-12-10.sql). Setzen über weck_empfindlichkeit_setzen (Inhaber +
// Verwalter; Mitarbeiter sehen die Wahl nur, „Eingestellt von der Leitung“). Wirkung im Worker (ab 0.9.22 „im Zweifel nicht
// wecken“): betrifft die Glätte-Frühwarnung an Handys mit „Nachts wecken“ — Automatisch und Nur Eis und Schnee wecken nur
// bei klarer Lage (Worker k2StrengLaut), Jeder Glättegefahr bei allem. Reine Rechnung bis auf laden/speichern — getestet in
// tests/weck-empfindlichkeit.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';

export type WeckStufe = 'auto' | 'jede' | 'eis_schnee';
export const WECK_STUFEN: readonly WeckStufe[] = ['auto', 'jede', 'eis_schnee'];

export const WECK_TITEL = 'Wecken bei';
export const WECK_NAME: Record<WeckStufe, string> = {
  auto: 'Automatisch (empfohlen)',
  jede: 'Jeder Glättegefahr (auch Reif)',
  eis_schnee: 'Nur Eis und Schnee',
};
export const WECK_HILFE: Record<WeckStufe, string> = {
  auto: 'Geweckt wird nur bei klarer Lage: gefrierender Regen oder Niederschlag bei Frost, bestätigt durch Wetter-Analyse oder amtliche Warnung, Schnee ab 2 cm oder eine amtliche Warnung ab Orange. Reif und unsichere Lagen kommen still und sind am Morgen da.',
  jede: 'Jede Glättegefahr weckt, auch Reif und unsichere Lagen. Ihr werdet deutlich öfter geweckt.',
  eis_schnee: 'Noch strenger: geweckt wird nur bei bestätigtem gefrierendem Regen, Schnee ab 2 cm oder einer amtlichen Glatteis- bzw. Schneewarnung ab Orange. Alles andere kommt still und ist am Morgen da.',
};
export const WECK_GILT = 'Gilt für den ganzen Betrieb, auf allen Handys mit „Nachts wecken“. Im Zweifel weckt WinterDex nicht – die Leitung kann jederzeit selbst alle wecken (Einsatz anordnen).';
export const WECK_LEITUNG = 'Eingestellt von der Leitung';

/** Wert aus der Datenbank → Stufe (leer/unbekannt = Automatisch, wie der Worker). */
export function weckStufeAus(v: unknown): WeckStufe {
  return v === 'jede' || v === 'eis_schnee' ? v : 'auto';
}

/**
 * Aktuelle Wahl des Betriebs. null = Spalte fehlt (Nachtrag noch nicht eingespielt) oder nicht lesbar → Auswahl
 * ausblenden (der Worker nimmt dann für alle „Automatisch“).
 */
export async function ladeWeckStufe(sb: SupabaseClient, orgId: string): Promise<WeckStufe | null> {
  try {
    const { data, error } = await sb.from('org').select('weck_empfindlichkeit').eq('id', orgId).maybeSingle();
    if (error || !data) return null;
    return weckStufeAus((data as { weck_empfindlichkeit?: unknown }).weck_empfindlichkeit);
  } catch {
    return null;
  }
}

/** Speichern über die Server-Funktion (prüft Rolle + erlaubte Werte selbst). Wirft mit verständlicher Meldung. */
export async function speichereWeckStufe(sb: SupabaseClient, orgId: string, stufe: WeckStufe): Promise<WeckStufe> {
  if (!WECK_STUFEN.includes(stufe)) throw new Error('Unbekannte Auswahl.');
  const { data, error } = await sb.rpc('weck_empfindlichkeit_setzen', { p_org: orgId, p_stufe: stufe });
  if (error) {
    if (error.code === '42501') throw new Error('Nur Inhaber oder Verwalter können das ändern.');
    throw new Error(`Nicht gespeichert: ${error.message}`);
  }
  return weckStufeAus(typeof data === 'string' ? data : stufe);
}
