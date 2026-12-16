// Strecke löschen im Dashboard (11.12.2026, wie „Objekt löschen“) — Gegenstück zur App (WinterDex
// mobile/src/lib/streckeLoeschen.ts, gleiche Sätze). Strecken OHNE Fahrten lassen sich löschen (mit Rückfrage); Strecken MIT
// Fahrten (auch stornierten) bleiben als Nachweis erhalten — dann wird Pausieren angeboten. Der Server entscheidet (RPC
// strecke_loeschen, NACHTRAG-OBJEKT-LOESCHEN-2026-12-11): erst prüfen (ändert nichts), nach der Rückfrage löschen — dabei
// prüft er unter Sperre noch einmal. Getestet in tests/strecke-loeschen.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { netzFehler, rpcFehlt } from './objektLoeschen';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type StreckeLoeschenFehler = 'nicht_angemeldet' | 'keine_strecke' | 'keine_rechte' | 'hat_nachweise' | 'fehlt' | 'netz' | 'server';
export type StreckeLoeschenAntwort =
  | { ok: true; name: string | null; geloescht: boolean }
  | { ok: false; fehler: StreckeLoeschenFehler; fahrten?: number };

const BEKANNT: StreckeLoeschenFehler[] = ['nicht_angemeldet', 'keine_strecke', 'keine_rechte', 'hat_nachweise'];

/** Antwort von strecke_loeschen (Vertrag v1) lesen; Unbekanntes → 'server' (nie „gelöscht“ raten). */
export function leseStreckeLoeschen(data: unknown, nurPruefen: boolean): StreckeLoeschenAntwort {
  const d = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  if (!d || d.v !== 1) return { ok: false, fehler: 'server' };
  const name = typeof d.name === 'string' ? d.name : null;
  if (d.ok === true) {
    if (nurPruefen && d.darf === true) return { ok: true, name, geloescht: false };
    if (!nurPruefen && d.geloescht === true) return { ok: true, name, geloescht: true };
    return { ok: false, fehler: 'server' };
  }
  const f = d.fehler as StreckeLoeschenFehler;
  if (!BEKANNT.includes(f)) return { ok: false, fehler: 'server' };
  if (f === 'hat_nachweise') {
    const n = typeof d.fahrten === 'number' && Number.isFinite(d.fahrten) && d.fahrten > 0 ? Math.floor(d.fahrten) : 0;
    return { ok: false, fehler: f, fahrten: n };
  }
  return { ok: false, fehler: f };
}

/** Server fragen (nurPruefen = nichts ändern). Wirft nie. */
export async function streckeLoeschenRpc(sb: Pick<SupabaseClient, 'rpc'>, id: string, nurPruefen: boolean): Promise<StreckeLoeschenAntwort> {
  try {
    const res = await sb.rpc('strecke_loeschen', { p_route: id, p_nur_pruefen: nurPruefen });
    if (res.error) {
      if (rpcFehlt(res.error, res.status)) return { ok: false, fehler: 'fehlt' };
      return { ok: false, fehler: netzFehler(res.error) ? 'netz' : 'server' };
    }
    return leseStreckeLoeschen(res.data, nurPruefen);
  } catch (e) {
    return { ok: false, fehler: netzFehler(e) ? 'netz' : 'server' };
  }
}

// ------------------------------------------------------------------------------------------------------------ Texte
const $STRECKE_LOESCHEN_KNOPF = () => $t('wd.streckeLoeschen.streckeLoeschen');
export let STRECKE_LOESCHEN_KNOPF = $STRECKE_LOESCHEN_KNOPF();
$modulText(() => (STRECKE_LOESCHEN_KNOPF = $STRECKE_LOESCHEN_KNOPF()));
export const streckeFrageText = (name: string) =>
  $t('wd.streckeLoeschen.loeschenDieStreckeWird', { w: name.trim() || $t('wd.streckeLoeschen.strecke') });
const $STRECKE_BLEIBT_TITEL = () => $t('wd.streckeLoeschen.streckeBleibtErhalten');
export let STRECKE_BLEIBT_TITEL = $STRECKE_BLEIBT_TITEL();
$modulText(() => (STRECKE_BLEIBT_TITEL = $STRECKE_BLEIBT_TITEL()));
export function streckeBleibtText(fahrten: number, aktiv: boolean): string {
  const satz = $t('wd.streckeLoeschen.streckenMitFahrtenBleiben', { w: aktiv ? $t('wd.streckeLoeschen.duKannstSiePausieren') : $t('wd.streckeLoeschen.sieIstSchonPausiert') });
  if (fahrten > 0) return $t('wd.streckeLoeschen.aufDieserStreckeGibt', { w: fahrten === 1 ? $t('wd.streckeLoeschen.eineFahrt') : $t('wd.streckeLoeschen.fahrten', { fahrten, '#': fahrten }), satz });
  return $t('wd.streckeLoeschen.aufDieserStreckeGibt2', { satz });
}
export function streckeAbsageText(fehler: Exclude<StreckeLoeschenFehler, 'hat_nachweise'>): string {
  switch (fehler) {
    case 'keine_rechte':
      return $t('wd.streckeLoeschen.nurDerInhaberKann');
    case 'keine_strecke':
      return $t('wd.streckeLoeschen.dieseStreckeGibtEs');
    case 'fehlt':
      return $t('wd.streckeLoeschen.loeschenWirdGeradeErst');
    case 'netz':
      return $t('wd.streckeLoeschen.zumLoeschenBrauchstDu');
    default:
      return $t('wd.streckeLoeschen.dasHatGeradeNicht');
  }
}

// ------------------------------------------------------------------------------------------------------------ Ablauf
export interface StreckeWebWege {
  pruefen(id: string): Promise<StreckeLoeschenAntwort>;
  loeschen(id: string): Promise<StreckeLoeschenAntwort>;
  /** true = pausiert */
  pausieren(id: string): Promise<boolean>;
  /** window.confirm */
  bestaetigen(text: string): boolean;
  /** window.alert */
  melden(text: string): void;
  fertig(art: 'geloescht' | 'pausiert' | 'weg'): void;
}

/** „Strecke löschen“ geklickt: prüfen → Rückfrage → löschen; mit Fahrten „bleibt erhalten“ + Pausieren. Wirft nie. */
export async function streckeEntfernenWeb(s: { id: string; name: string; active: boolean }, w: StreckeWebWege): Promise<void> {
  const r = await w.pruefen(s.id).catch((): StreckeLoeschenAntwort => ({ ok: false, fehler: 'server' }));
  if (!r.ok) return absage(s, r, w);
  if (!w.bestaetigen(streckeFrageText(r.name ?? s.name))) return;
  const x = await w.loeschen(s.id).catch((): StreckeLoeschenAntwort => ({ ok: false, fehler: 'server' }));
  if (x.ok) return w.fertig('geloescht');
  return absage(s, x, w);
}

async function absage(s: { id: string; active: boolean }, r: Extract<StreckeLoeschenAntwort, { ok: false }>, w: StreckeWebWege): Promise<void> {
  const text = r.fehler === 'hat_nachweise' ? `${STRECKE_BLEIBT_TITEL}\n\n${streckeBleibtText(r.fahrten ?? 0, s.active)}` : streckeAbsageText(r.fehler);
  if ((r.fehler === 'hat_nachweise' || r.fehler === 'fehlt') && s.active) {
    if (w.bestaetigen($t('wd.streckeLoeschen.jetztPausieren', { text })) && (await w.pausieren(s.id).catch(() => false))) w.fertig('pausiert');
    return;
  }
  w.melden(text);
  if (r.fehler === 'keine_strecke') w.fertig('weg');
}
