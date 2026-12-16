// Glätte-Frühwarnung „Wecken bei“ je Betrieb (Weck-Empfindlichkeit, Alex 10.12.2026) — wie die App
// (WinterDex mobile/src/lib/weckEmpfindlichkeit.ts, gleiche Texte und Werte; Vergleich: mobile/scripts/test-weck-empfindlichkeit.js
// <Pfad zu diesem Checkout>). Server: org.weck_empfindlichkeit, leer = Automatisch, 'jede', 'eis_schnee'
// (WinterDex/supabase/NACHTRAG-WECK-EMPFINDLICHKEIT-2026-12-10.sql). Setzen über weck_empfindlichkeit_setzen (Inhaber +
// Verwalter; Mitarbeiter sehen die Wahl nur, „Eingestellt von der Leitung“). Wirkung im Worker (ab 0.9.22 „im Zweifel nicht
// wecken“): betrifft die Glätte-Frühwarnung an Handys mit „Nachts wecken“ — Automatisch und Nur Eis und Schnee wecken nur
// bei klarer Lage (Worker k2StrengLaut), Jeder Glättegefahr bei allem. Reine Rechnung bis auf laden/speichern — getestet in
// tests/weck-empfindlichkeit.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type WeckStufe = 'auto' | 'jede' | 'eis_schnee';
export const WECK_STUFEN: readonly WeckStufe[] = ['auto', 'jede', 'eis_schnee'];

const $WECK_TITEL = () => $t('wd.weckEmpfindlichkeit.weckenBei');
export let WECK_TITEL = $WECK_TITEL();
$modulText(() => (WECK_TITEL = $WECK_TITEL()));
export const WECK_NAME: Record<WeckStufe, string> = {
  get auto() { return $t('wd.weckEmpfindlichkeit.automatischEmpfohlen'); },
  get jede() { return $t('wd.weckEmpfindlichkeit.jederGlaettegefahrAuchReif'); },
  get eis_schnee() { return $t('wd.weckEmpfindlichkeit.nurEisUndSchnee'); },
};
export const WECK_HILFE: Record<WeckStufe, string> = {
  get auto() { return $t('wd.weckEmpfindlichkeit.gewecktWirdNurBei'); },
  get jede() { return $t('wd.weckEmpfindlichkeit.jedeGlaettegefahrWecktAuch'); },
  get eis_schnee() { return $t('wd.weckEmpfindlichkeit.nochStrengerGewecktWird'); },
};
const $WECK_GILT = () => $t('wd.weckEmpfindlichkeit.giltFuerDenGanzen');
export let WECK_GILT = $WECK_GILT();
$modulText(() => (WECK_GILT = $WECK_GILT()));
const $WECK_LEITUNG = () => $t('wd.weckEmpfindlichkeit.eingestelltVonDerLeitung');
export let WECK_LEITUNG = $WECK_LEITUNG();
$modulText(() => (WECK_LEITUNG = $WECK_LEITUNG()));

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
  if (!WECK_STUFEN.includes(stufe)) throw new Error($t('wd.weckEmpfindlichkeit.unbekannteAuswahl'));
  const { data, error } = await sb.rpc('weck_empfindlichkeit_setzen', { p_org: orgId, p_stufe: stufe });
  if (error) {
    if (error.code === '42501') throw new Error($t('wd.weckEmpfindlichkeit.nurInhaberOderVerwalter'));
    throw new Error($t('wd.weckEmpfindlichkeit.nichtGespeichert', { message: error.message }));
  }
  return weckStufeAus(typeof data === 'string' ? data : stufe);
}
