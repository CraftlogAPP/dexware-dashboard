// „Heute kein Einsatz nötig“ (Recherche Lücke 13, 11.12.2026): Die Leitung hält fest, dass sie die Lage geprüft hat und
// heute kein Einsatz nötig ist. Der Server speichert Zeit, Person, Notiz, die Wetterlage der Zellen und die amtlichen
// Warnungen in diesem Moment, dazu einen Prüfcode (NACHTRAG-SCHADENFALL-AKTE Teil 2: Tabelle kein_einsatz, nur anhängbar,
// Funktion kein_einsatz_festhalten). Übersicht: für alle aktiven Objekte; Objekt-Seite: nur für dieses Objekt. Im Nachweis
// und in der Schadenfall-Akte steht der Eintrag als GRAUE Zeile bei jedem Objekt, für das er galt. Er behauptet KEINEN
// Besuch vor Ort und ist unveränderbar (nur ein neuer Eintrag).
// Hier: Lesen und Festhalten (werfen nie) und die reinen Bausteine (Texte, Tabellenzeile). Der Knopf: KeinEinsatzKnopf.tsx.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fmtDate, fmtTime } from '../lib/format';
import { ortsZeit } from './einsatzDaten';
import { ortsTeile, rpcFehlt, uhrzeit } from './heuteNachtDaten';
import type { LageZeile } from './report';
import { dienstName, gradText, HERKUNFT, mmText, warnungWort } from './schadenfallAkte';
import { ANBIETER } from './wetterQuelle';
import { $gebiet, $sprache, $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export interface KePrognose {
  stand: string | null;
  q: string | null;
  t: number | null;
  /** höchste Glätte-Stufe 0–3 der nächsten 12 Std. (null = keine Stunde mit Wert) */
  a12: number | null;
  /** Stunden ohne Wert */
  u12: number | null;
  /** 0 trocken · 1 Regen · 2 Schneeregen · 3 Schnee · 4 gefrierend */
  art12: number | null;
  mm12: number | null;
}
export interface KeGemessen {
  ts: number;
  t: number | null;
  mm: number | null;
  q: string;
}
export interface KeZelle {
  z: string;
  land: string | null;
  gemeinde: string | null;
  prognose: KePrognose | null;
  gemessen: KeGemessen | null;
}
export interface KeWarnung {
  quelle: string;
  typ: number;
  stufe: number;
  beginn: string;
  ende: string;
  zellen: string[];
}
export interface KeLage {
  pro: boolean;
  /** Objekte, die in diesem Moment aktiv waren → Zelle (null = ohne Standort bzw. ohne Pro) */
  objekte: Record<string, string | null>;
  zellen: KeZelle[];
  warnungen: KeWarnung[];
}
export interface KeinEinsatz {
  id: string;
  at: string;
  user_id: string;
  name: string | null;
  rolle: 'owner' | 'admin';
  /** null = für alle aktiven Objekte festgehalten (Übersicht), sonst nur dieses Objekt (Objekt-Seite) */
  objekt_id: string | null;
  notiz: string | null;
  entry_hash: string;
  /** null = nicht mitgeladen (Übersicht) oder unlesbar */
  lage: KeLage | null;
}
export type KeinEinsatzStand = { art: 'ok'; liste: KeinEinsatz[] } | { art: 'fehlt' } | { art: 'fehler' };

const zahl = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Schnappschuss aus der Datenbank lesen (fremde/kaputte Felder fallen weg, nie ein Fehler) */
export function lageLesen(raw: unknown): KeLage | null {
  const l = obj(raw);
  if (!l) return null;
  const objekte: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(obj(l.objekte) ?? {})) objekte[k] = typeof v === 'string' ? v : null;
  const zellen: KeZelle[] = (Array.isArray(l.zellen) ? l.zellen : []).flatMap((x) => {
    const z = obj(x);
    if (!z || typeof z.z !== 'string') return [];
    const p = obj(z.prognose);
    const g = obj(z.gemessen);
    return [{
      z: z.z,
      land: text(z.land),
      gemeinde: text(z.gemeinde),
      prognose: p
        ? { stand: text(p.stand), q: text(p.q), t: zahl(p.t), a12: zahl(p.a12), u12: zahl(p.u12), art12: zahl(p.art12), mm12: zahl(p.mm12) }
        : null,
      gemessen: g && zahl(g.ts) !== null && typeof g.q === 'string' ? { ts: g.ts as number, t: zahl(g.t), mm: zahl(g.mm), q: g.q } : null,
    }];
  });
  const warnungen: KeWarnung[] = (Array.isArray(l.warnungen) ? l.warnungen : []).flatMap((x) => {
    const w = obj(x);
    if (!w || typeof w.quelle !== 'string' || zahl(w.typ) === null || zahl(w.stufe) === null || !text(w.beginn) || !text(w.ende)) return [];
    return [{
      quelle: w.quelle,
      typ: w.typ as number,
      stufe: w.stufe as number,
      beginn: w.beginn as string,
      ende: w.ende as string,
      zellen: Array.isArray(w.zellen) ? w.zellen.filter((z): z is string => typeof z === 'string') : [],
    }];
  });
  return { pro: l.pro === true, objekte, zellen, warnungen };
}

/** Zeile aus der Tabelle kein_einsatz lesen (null = unbrauchbar) */
export function keinEinsatzLesen(raw: unknown): KeinEinsatz | null {
  const r = obj(raw);
  if (!r || !text(r.id) || !text(r.at) || !Number.isFinite(Date.parse(r.at as string)) || !text(r.entry_hash)) return null;
  return {
    id: r.id as string,
    at: r.at as string,
    user_id: text(r.user_id) ?? '',
    name: text(r.name),
    rolle: r.rolle === 'admin' ? 'admin' : 'owner',
    objekt_id: text(r.objekt_id),
    notiz: text(r.notiz),
    entry_hash: r.entry_hash as string,
    lage: 'lage' in r ? lageLesen(r.lage) : null,
  };
}

function tabelleFehlt(e: { code?: string; message?: string } | null | undefined): boolean {
  return !!e && (e.code === '42P01' || e.code === 'PGRST205' || /could not find the table|does not exist/i.test(e.message ?? ''));
}
const netz = (e: unknown) => /fetch|network|netzwerk|timeout/i.test(e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e));

/** Einträge des Betriebs im Zeitraum, älteste zuerst. mitLage=false: ohne Schnappschuss (Übersicht). Wirft nie. */
export async function ladeKeinEinsatz(sb: SupabaseClient, orgId: string, von: number, bis: number, mitLage = true): Promise<KeinEinsatzStand> {
  try {
    const { data, error } = await sb
      .from('kein_einsatz')
      .select(`id, at, user_id, name, rolle, objekt_id, notiz, entry_hash${mitLage ? ', lage' : ''}`)
      .eq('org_id', orgId)
      .gte('at', new Date(von).toISOString())
      .lte('at', new Date(bis).toISOString())
      .order('at', { ascending: true })
      .limit(1000);
    if (error) return tabelleFehlt(error) ? { art: 'fehlt' } : { art: 'fehler' };
    return { art: 'ok', liste: ((data ?? []) as unknown[]).map(keinEinsatzLesen).filter((k): k is KeinEinsatz => !!k) };
  } catch {
    return { art: 'fehler' };
  }
}

export type FesthaltenFehler = 'fehlt' | 'keine_rechte' | 'kein_objekt' | 'zu_viele' | 'netz' | 'server';
export type FesthaltenErgebnis = { ok: true; doppelt: boolean; at: string; entry_hash: string } | { ok: false; fehler: FesthaltenFehler };

/** Festhalten (Server: Inhaber/Verwalter, Zeit + Wetterlage + Prüfcode). objektId null = alle aktiven Objekte. Wirft nie. */
export async function keinEinsatzFesthalten(sb: SupabaseClient, orgId: string, notiz: string, objektId: string | null = null): Promise<FesthaltenErgebnis> {
  try {
    const res = await sb.rpc('kein_einsatz_festhalten', { p_org: orgId, p_notiz: notiz.trim() || null, p_name: null, p_objekt: objektId });
    if (res.error) return { ok: false, fehler: rpcFehlt(res.error) ? 'fehlt' : netz(res.error) ? 'netz' : 'server' };
    const d = obj(res.data);
    if (d && typeof d.fehler === 'string') {
      return { ok: false, fehler: d.fehler === 'keine_rechte' || d.fehler === 'kein_objekt' || d.fehler === 'zu_viele' ? d.fehler : 'server' };
    }
    if (!d || d.ok !== true || !text(d.at) || !text(d.entry_hash)) return { ok: false, fehler: 'server' };
    return { ok: true, doppelt: d.doppelt === true, at: d.at as string, entry_hash: d.entry_hash as string };
  } catch (e) {
    return { ok: false, fehler: netz(e) ? 'netz' : 'server' };
  }
}

export function festhaltenFehlerText(f: FesthaltenFehler): string {
  switch (f) {
    case 'keine_rechte':
      return $t('wd.keinEinsatz.dasKoennenNurInhaber');
    case 'kein_objekt':
      return $t('wd.keinEinsatz.diesesObjektIstPausiert');
    case 'zu_viele':
      return $t('wd.keinEinsatz.inDenLetzten24');
    case 'netz':
      return $t('wd.keinEinsatz.keineVerbindungBitteErneut');
    default:
      return $t('wd.keinEinsatz.dasGingGeradeNicht');
  }
}

/** Text nach dem Festhalten: „Festgehalten um 05:42 Uhr · Prüfcode 3f2a9c1b04de“ */
export function festgehaltenText(at: string, hash: string, doppelt: boolean, tz: string): string {
  return $t('wd.keinEinsatz.umUhrPruefcodeSteht', { w: doppelt ? $t('wd.keinEinsatz.schonFestgehalten') : $t('wd.keinEinsatz.festgehalten'), uhrzeit: uhrzeit(Date.parse(at), tz), slice: hash.slice(0, 12) });
}

/** Mitternacht (Ortszeit des Betriebs) des Tages von `jetzt` */
export function tagesBeginn(jetzt: number, tz: string): number {
  const z = ortsTeile(jetzt, tz);
  return ortsZeit(z.j, z.mo, z.t, 0, 0, tz);
}

export const ROLLE_WORT: Record<KeinEinsatz['rolle'], string> = { get owner() { return $t('wd.keinEinsatz.inhaber'); }, get admin() { return $t('wd.keinEinsatz.verwalter'); } };
/** „M. Berger, Inhaber“ bzw. „Inhaber“ ohne Namen */
export function werText(k: Pick<KeinEinsatz, 'name' | 'rolle'>): string {
  return k.name ? `${k.name}, ${ROLLE_WORT[k.rolle]}` : ROLLE_WORT[k.rolle];
}

/**
 * „Heute festgehalten um 05:42 Uhr von dir.“ (letzter passender Eintrag des Tages) — null = heute keiner.
 * Übersicht (objektId null): nur Einträge für alle Objekte. Objekt-Seite: Einträge für dieses Objekt oder für alle.
 */
export function heuteZeile(liste: readonly KeinEinsatz[], jetzt: number, tz: string, ichId: string | null, objektId: string | null = null): string | null {
  const ab = tagesBeginn(jetzt, tz);
  const k = [...liste]
    .filter((x) => Date.parse(x.at) >= ab && Date.parse(x.at) <= jetzt + 60_000)
    .filter((x) => (objektId ? x.objekt_id === objektId || x.objekt_id === null : x.objekt_id === null))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .at(-1);
  if (!k) return null;
  const von = ichId && k.user_id === ichId ? $t('wd.keinEinsatz.vonDir') : k.name ? $t('wd.keinEinsatz.von', { name: k.name }) : k.rolle === 'owner' ? $t('wd.keinEinsatz.vomInhaber') : $t('wd.keinEinsatz.vonEinemVerwalter');
  const fuer = objektId && k.objekt_id === null ? $t('wd.keinEinsatz.fuerAlleObjekte') : '';
  return $t('wd.keinEinsatz.heuteFestgehaltenUmUhr', { fuer, uhrzeit: uhrzeit(Date.parse(k.at), tz), von });
}

// ---- Nachweis / Akte: graue Zeile ----------------------------------------------------------------------------------
const $GLAETTE = (): readonly string[] => [$t('wd.keinEinsatz.keineGlaetteVorhergesagt'), $t('wd.keinEinsatz.glaetteMoeglich'), $t('wd.keinEinsatz.glaetteWahrscheinlich'), $t('wd.keinEinsatz.starkeGlaetteEisregen')];
let GLAETTE: readonly string[] = $GLAETTE();
$modulText(() => (GLAETTE = $GLAETTE()));
const $ART = (): readonly string[] => [$t('wd.heuteNachtDaten.trocken'), $t('wd.keinEinsatz.regen'), $t('wd.keinEinsatz.schneeregen'), $t('wd.keinEinsatz.schnee'), $t('wd.keinEinsatz.gefrierenderRegen')];
let ART: readonly string[] = $ART();
$modulText(() => (ART = $ART()));

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const zwei = (n: number) => String(n).padStart(2, '0');
function tagUhr(ms: number, tz: string): string {
  if ($sprache() !== 'de') return `${new Intl.DateTimeFormat($gebiet('de-DE'), { timeZone: tz, day: '2-digit', month: '2-digit' }).format(new Date(ms))} ${uhrzeit(ms, tz)}`;
  const z = ortsTeile(ms, tz);
  return `${zwei(z.t)}.${zwei(z.mo)}. ${uhrzeit(ms, tz)}`;
}
function vorhersageQuelle(q: string | null): string {
  if (q === 'geosphere') return ANBIETER.geosphere.kurz;
  if (q === 'open-meteo') return ANBIETER['open-meteo'].kurz;
  // ICON-D2-Zellen (Deutschland, Schweiz) tragen 'dwd' — vorher „Quelle unbekannt“ (16.12.2026)
  if (q === 'dwd') return ANBIETER.dwd.kurz;
  if (q === 'meteoschweiz') return ANBIETER.meteoschweiz.kurz;
  return q === 'gemischt' ? $t('wd.keinEinsatz.und', { kurz: ANBIETER.geosphere.kurz, kurz2: ANBIETER['open-meteo'].kurz }) : $t('wd.keinEinsatz.quelleUnbekannt');
}

/**
 * Wetterlage dieses Objekts im Moment des Festhaltens (Sätze ohne Bewertung). Leer ohne Pro (dann steht nur die
 * Entscheidung da — ohne Hinweis auf Pro, der Nachweis wirbt nicht). Objekt nicht im Schnappschuss → leer.
 */
export function lageSaetze(lage: KeLage | null, propertyId: string, tz: string): string[] {
  if (!lage || !lage.pro || !(propertyId in lage.objekte)) return [];
  const zid = lage.objekte[propertyId];
  if (!zid) return [$t('wd.keinEinsatz.wetterlageFuerDiesesObjekt')];
  const c = lage.zellen.find((z) => z.z === zid);
  if (!c || (!c.prognose && !c.gemessen)) return [$t('wd.keinEinsatz.wetterlageFuerDiesenOrt')];
  const s: string[] = [];
  if (c.gemessen) {
    const g = c.gemessen;
    const her = HERKUNFT[g.q];
    s.push(
      $t('wd.keinEinsatz.letzterStundenwertUhrNiederschla', { uhrzeit: uhrzeit(g.ts * 1000, tz), gradText: gradText(g.t), mmText: mmText(g.mm), w: her ? ` (${her.gemessen ? $t('wd.schadenfallAkte.gemessen') : $t('wd.schadenfallAkte.berechnet')}, ${her.kurz})` : '' }),
    );
  }
  if (c.prognose) {
    const p = c.prognose;
    const teile = [
      p.a12 !== null && GLAETTE[p.a12] ? GLAETTE[p.a12] : $t('wd.keinEinsatz.glaetteOhneWert'),
      p.art12 !== null && ART[p.art12] ? ART[p.art12] : null,
      p.mm12 !== null ? $t('wd.keinEinsatz.niederschlagMm', { mmText: mmText(p.mm12) }) : null,
    ].filter(Boolean);
    const luecke = p.u12 ? $t('wd.keinEinsatz.von12StdOhne', { u12: p.u12 }) : '';
    const stand = p.stand && Number.isFinite(Date.parse(p.stand)) ? $t('wd.keinEinsatz.standUhr', { uhrzeit: uhrzeit(Date.parse(p.stand), tz) }) : '';
    s.push($t('wd.keinEinsatz.vorhersageNaechste12Std', { join: teile.join(', '), luecke, vorhersageQuelle: vorhersageQuelle(p.q), stand }));
  }
  const ws = lage.warnungen.filter((w) => w.zellen.includes(c.z));
  if (ws.length) {
    s.push(
      `${ws.length > 1 ? $t('wd.keinEinsatz.amtlicheWarnungen', { '#': ws.length }) : $t('wd.keinEinsatz.amtlicheWarnung')}: ${ws
        .map((w) => $t('wd.keinEinsatz.uhrQuelle', { warnungWort: warnungWort(w), tagUhr: tagUhr(Date.parse(w.beginn), tz), tagUhr2: tagUhr(Date.parse(w.ende), tz), dienstName: dienstName(w.quelle) }))
        .join('; ')}.`,
    );
  } else if (c.land === 'AT' && c.gemeinde) {
    s.push($t('wd.keinEinsatz.keineAmtlicheWarnungGespeichert', { kurz: ANBIETER.geosphere.kurz }));
  }
  if (c.gemeinde) s[0] = `${c.gemeinde}: ${s[0]}`;
  return s;
}

/** Gilt der Eintrag für dieses Objekt? (aktiv im Moment des Festhaltens; ohne lesbaren Schnappschuss: ja) */
export function giltFuer(k: KeinEinsatz, propertyId: string): boolean {
  if (k.objekt_id) return k.objekt_id === propertyId; // nur für ein Objekt festgehalten (Objekt-Seite)
  return !k.lage || propertyId in k.lage.objekte;
}

/** Graue Tabellenzeile (7 Spalten wie die Einsatz-Tabelle) */
export function lageZeileHtml(k: KeinEinsatz, propertyId: string, tz: string): string {
  const wetter = lageSaetze(k.lage, propertyId, tz);
  return `<tr class="lage">
        <td>${fmtDate(k.at, tz)}<br>${fmtTime(k.at, tz)}<br><span class="small">${$t('wd.keinEinsatz.serverzeit')}</span><br><span class="small mono">${$t('wd.keinEinsatz.pruefcode', { esc: esc(k.entry_hash.slice(0, 12)) })}</span></td>
        <td colspan="6"><b>${$t('wd.keinEinsatz.keinEinsatzNoetigEinschaetzung', { tag1: '</b>', esc2: esc(werText(k)), w: k.objekt_id ? $t('wd.keinEinsatz.diesesObjekt') : $t('wd.keinEinsatz.alleObjekte'), w2: k.notiz ? `<div class="small">${$t('wd.keinEinsatz.notiz', { esc: esc(k.notiz) })}</div>` : '', w3: wetter.length ? `<div class="small">${$t('wd.keinEinsatz.imSelbenMomentVom', { esc: esc(wetter.join(' ')) })}</div>` : '' })}</td>
      </tr>`;
}

/** Zeilen für die Einsatz-Tabelle eines Objekts (nur Einträge, die für das Objekt gelten), älteste zuerst */
export function lageZeilen(liste: readonly KeinEinsatz[], propertyId: string, tz: string): LageZeile[] {
  return liste
    .filter((k) => giltFuer(k, propertyId))
    .map((k) => ({ ms: Date.parse(k.at), html: lageZeileHtml(k, propertyId, tz), wer: werText(k) }))
    .sort((a, b) => a.ms - b.ms);
}

/** Stand → Zeilen bzw. 'fehler' (Hinweis im PDF) bzw. null (Server ohne Teil 2: nichts zeigen) */
export function lageZeilenAus(stand: KeinEinsatzStand, propertyId: string, tz: string): LageZeile[] | 'fehler' | null {
  if (stand.art === 'fehlt') return null;
  if (stand.art === 'fehler') return 'fehler';
  return lageZeilen(stand.liste, propertyId, tz);
}
