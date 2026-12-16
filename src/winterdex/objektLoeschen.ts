// Objekt löschen im Dashboard (11.12.2026, eine Gemeinde suchte „Objekt löschen“) — Gegenstück zur App
// (WinterDex mobile/src/lib/objektLoeschen.ts, gleiche Sätze). Objekte OHNE Einsätze und andere Nachweise lassen sich löschen
// (mit Rückfrage); Objekte MIT Einsätzen bleiben als Nachweis erhalten — dann wird Deaktivieren angeboten. Der Server
// entscheidet (RPC objekt_loeschen, NACHTRAG-OBJEKT-LOESCHEN-2026-12-11): erst prüfen (ändert nichts), nach der Rückfrage
// löschen — dabei prüft er unter Sperre noch einmal. Getestet in tests/objekt-loeschen.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type ObjektLoeschenFehler = 'nicht_angemeldet' | 'kein_objekt' | 'keine_rechte' | 'hat_nachweise' | 'gerade_dort' | 'fehlt' | 'netz' | 'server';
export type ObjektLoeschenAntwort =
  | { ok: true; name: string | null; geloescht: boolean }
  | { ok: false; fehler: ObjektLoeschenFehler; einsaetze?: number };

const BEKANNT: ObjektLoeschenFehler[] = ['nicht_angemeldet', 'kein_objekt', 'keine_rechte', 'hat_nachweise', 'gerade_dort'];

/** Antwort von objekt_loeschen (Vertrag v1) lesen; Unbekanntes → 'server' (nie „gelöscht“ raten). */
export function leseObjektLoeschen(data: unknown, nurPruefen: boolean): ObjektLoeschenAntwort {
  const d = data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  if (!d || d.v !== 1) return { ok: false, fehler: 'server' };
  const name = typeof d.name === 'string' ? d.name : null;
  if (d.ok === true) {
    if (nurPruefen && d.darf === true) return { ok: true, name, geloescht: false };
    if (!nurPruefen && d.geloescht === true) return { ok: true, name, geloescht: true };
    return { ok: false, fehler: 'server' };
  }
  const f = d.fehler as ObjektLoeschenFehler;
  if (!BEKANNT.includes(f)) return { ok: false, fehler: 'server' };
  if (f === 'hat_nachweise') {
    const n = typeof d.einsaetze === 'number' && Number.isFinite(d.einsaetze) && d.einsaetze > 0 ? Math.floor(d.einsaetze) : 0;
    return { ok: false, fehler: f, einsaetze: n };
  }
  return { ok: false, fehler: f };
}

export const rpcFehlt = (e: { code?: string; message?: string } | null, status?: number) =>
  !!e && (e.code === 'PGRST202' || status === 404 || /could not find the function/i.test(e.message ?? ''));
export const netzFehler = (e: unknown) => /failed to fetch|networkerror|load failed|network request failed|timeout/i.test(String((e as { message?: string })?.message ?? e ?? ''));

/** Server fragen (nurPruefen = nichts ändern). Wirft nie. */
export async function objektLoeschenRpc(sb: Pick<SupabaseClient, 'rpc'>, id: string, nurPruefen: boolean): Promise<ObjektLoeschenAntwort> {
  try {
    const res = await sb.rpc('objekt_loeschen', { p_property: id, p_nur_pruefen: nurPruefen });
    if (res.error) {
      if (rpcFehlt(res.error, res.status)) return { ok: false, fehler: 'fehlt' };
      return { ok: false, fehler: netzFehler(res.error) ? 'netz' : 'server' };
    }
    return leseObjektLoeschen(res.data, nurPruefen);
  } catch (e) {
    return { ok: false, fehler: netzFehler(e) ? 'netz' : 'server' };
  }
}

// ------------------------------------------------------------------------------------------------------------ Texte
const $LOESCHEN_KNOPF = () => $t('wd.objektLoeschen.objektLoeschen');
export let LOESCHEN_KNOPF = $LOESCHEN_KNOPF();
$modulText(() => (LOESCHEN_KNOPF = $LOESCHEN_KNOPF()));
export const frageText = (name: string) =>
  $t('wd.objektLoeschen.loeschenDasObjektWird', { w: name.trim() || $t('wd.objektLoeschen.objekt') });
const $BLEIBT_TITEL = () => $t('wd.objektLoeschen.objektBleibtErhalten');
export let BLEIBT_TITEL = $BLEIBT_TITEL();
$modulText(() => (BLEIBT_TITEL = $BLEIBT_TITEL()));
export function bleibtText(einsaetze: number, aktiv: boolean): string {
  const rest = aktiv ? $t('wd.objektLoeschen.duKannstEsDeaktivieren') : $t('wd.objektLoeschen.esIstSchonDeaktiviert');
  if (einsaetze > 0)
    return $t('wd.objektLoeschen.fuerDiesesObjektGibt', { w: einsaetze === 1 ? $t('wd.objektLoeschen.einenEinsatz') : $t('wd.objektLoeschen.einsaetze', { einsaetze, '#': einsaetze }), rest });
  return $t('wd.objektLoeschen.fuerDiesesObjektGibt2', { rest });
}
export function absageText(fehler: Exclude<ObjektLoeschenFehler, 'hat_nachweise'>): string {
  switch (fehler) {
    case 'gerade_dort':
      return $t('wd.objektLoeschen.jemandAusDeinemTeam');
    case 'keine_rechte':
      return $t('wd.objektLoeschen.nurDerInhaberKann');
    case 'kein_objekt':
      return $t('wd.objektLoeschen.diesesObjektGibtEs');
    case 'fehlt':
      return $t('wd.objektLoeschen.loeschenWirdGeradeErst');
    case 'netz':
      return $t('wd.objektLoeschen.zumLoeschenBrauchstDu');
    default:
      return $t('wd.objektLoeschen.dasHatGeradeNicht');
  }
}

// ------------------------------------------------------------------------------------------------------------ Ablauf
export interface WebWege {
  pruefen(id: string): Promise<ObjektLoeschenAntwort>;
  loeschen(id: string): Promise<ObjektLoeschenAntwort>;
  /** true = deaktiviert */
  deaktivieren(id: string): Promise<boolean>;
  /** window.confirm */
  bestaetigen(text: string): boolean;
  /** window.alert */
  melden(text: string): void;
  fertig(art: 'geloescht' | 'deaktiviert' | 'weg'): void;
}

/** „Objekt löschen“ geklickt: prüfen → Rückfrage → löschen; mit Einsätzen „bleibt erhalten“ + Deaktivieren. Wirft nie. */
export async function objektEntfernenWeb(o: { id: string; name: string; active: boolean }, w: WebWege): Promise<void> {
  const r = await w.pruefen(o.id).catch((): ObjektLoeschenAntwort => ({ ok: false, fehler: 'server' }));
  if (!r.ok) return absage(o, r, w);
  if (!w.bestaetigen(frageText(r.name ?? o.name))) return;
  const x = await w.loeschen(o.id).catch((): ObjektLoeschenAntwort => ({ ok: false, fehler: 'server' }));
  if (x.ok) return w.fertig('geloescht');
  return absage(o, x, w);
}

async function absage(o: { id: string; active: boolean }, r: Extract<ObjektLoeschenAntwort, { ok: false }>, w: WebWege): Promise<void> {
  const text = r.fehler === 'hat_nachweise' ? `${BLEIBT_TITEL}\n\n${bleibtText(r.einsaetze ?? 0, o.active)}` : absageText(r.fehler);
  if ((r.fehler === 'hat_nachweise' || r.fehler === 'fehlt') && o.active) {
    if (w.bestaetigen($t('wd.objektLoeschen.jetztDeaktivieren', { text })) && (await w.deaktivieren(o.id).catch(() => false))) w.fertig('deaktiviert');
    return;
  }
  w.melden(text);
  if (r.fehler === 'kein_objekt') w.fertig('weg');
}
