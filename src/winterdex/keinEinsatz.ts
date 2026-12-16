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
      return 'Das können nur Inhaber und Verwalter festhalten.';
    case 'kein_objekt':
      return 'Dieses Objekt ist pausiert oder nicht mehr vorhanden.';
    case 'zu_viele':
      return 'In den letzten 24 Stunden wurde das schon 20-mal festgehalten – mehr nimmt der Server nicht an.';
    case 'netz':
      return 'Keine Verbindung. Bitte erneut versuchen.';
    default:
      return 'Das ging gerade nicht. Bitte später erneut versuchen.';
  }
}

/** Text nach dem Festhalten: „Festgehalten um 05:42 Uhr · Prüfcode 3f2a9c1b04de“ */
export function festgehaltenText(at: string, hash: string, doppelt: boolean, tz: string): string {
  return `${doppelt ? 'Schon festgehalten' : 'Festgehalten'} um ${uhrzeit(Date.parse(at), tz)} Uhr · Prüfcode ${hash.slice(0, 12)} — steht grau im Nachweis.`;
}

/** Mitternacht (Ortszeit des Betriebs) des Tages von `jetzt` */
export function tagesBeginn(jetzt: number, tz: string): number {
  const z = ortsTeile(jetzt, tz);
  return ortsZeit(z.j, z.mo, z.t, 0, 0, tz);
}

export const ROLLE_WORT: Record<KeinEinsatz['rolle'], string> = { owner: 'Inhaber', admin: 'Verwalter' };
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
  const von = ichId && k.user_id === ichId ? 'von dir' : k.name ? `von ${k.name}` : k.rolle === 'owner' ? 'vom Inhaber' : 'von einem Verwalter';
  const fuer = objektId && k.objekt_id === null ? ' für alle Objekte' : '';
  return `Heute${fuer} festgehalten um ${uhrzeit(Date.parse(k.at), tz)} Uhr ${von}.`;
}

// ---- Nachweis / Akte: graue Zeile ----------------------------------------------------------------------------------
const GLAETTE: readonly string[] = ['keine Glätte vorhergesagt', 'Glätte möglich', 'Glätte wahrscheinlich', 'starke Glätte / Eisregen'];
const ART: readonly string[] = ['trocken', 'Regen', 'Schneeregen', 'Schnee', 'gefrierender Regen'];

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const zwei = (n: number) => String(n).padStart(2, '0');
function tagUhr(ms: number, tz: string): string {
  const z = ortsTeile(ms, tz);
  return `${zwei(z.t)}.${zwei(z.mo)}. ${uhrzeit(ms, tz)}`;
}
function vorhersageQuelle(q: string | null): string {
  if (q === 'geosphere') return ANBIETER.geosphere.kurz;
  if (q === 'open-meteo') return ANBIETER['open-meteo'].kurz;
  // ICON-D2-Zellen (Deutschland, Schweiz) tragen 'dwd' — vorher „Quelle unbekannt“ (16.12.2026)
  if (q === 'dwd') return ANBIETER.dwd.kurz;
  if (q === 'meteoschweiz') return ANBIETER.meteoschweiz.kurz;
  return q === 'gemischt' ? `${ANBIETER.geosphere.kurz} und ${ANBIETER['open-meteo'].kurz}` : 'Quelle unbekannt';
}

/**
 * Wetterlage dieses Objekts im Moment des Festhaltens (Sätze ohne Bewertung). Leer ohne Pro (dann steht nur die
 * Entscheidung da — ohne Hinweis auf Pro, der Nachweis wirbt nicht). Objekt nicht im Schnappschuss → leer.
 */
export function lageSaetze(lage: KeLage | null, propertyId: string, tz: string): string[] {
  if (!lage || !lage.pro || !(propertyId in lage.objekte)) return [];
  const zid = lage.objekte[propertyId];
  if (!zid) return ['Wetterlage: für dieses Objekt war kein Standort hinterlegt.'];
  const c = lage.zellen.find((z) => z.z === zid);
  if (!c || (!c.prognose && !c.gemessen)) return ['Wetterlage: für diesen Ort waren am Server keine Wetterdaten gespeichert.'];
  const s: string[] = [];
  if (c.gemessen) {
    const g = c.gemessen;
    const her = HERKUNFT[g.q];
    s.push(
      `Letzter Stundenwert ${uhrzeit(g.ts * 1000, tz)} Uhr: ${gradText(g.t)}, Niederschlag ${mmText(g.mm)} mm${her ? ` (${her.gemessen ? 'gemessen' : 'berechnet'}, ${her.kurz})` : ''}.`,
    );
  }
  if (c.prognose) {
    const p = c.prognose;
    const teile = [
      p.a12 !== null && GLAETTE[p.a12] ? GLAETTE[p.a12] : 'Glätte ohne Wert',
      p.art12 !== null && ART[p.art12] ? ART[p.art12] : null,
      p.mm12 !== null ? `Niederschlag ${mmText(p.mm12)} mm` : null,
    ].filter(Boolean);
    const luecke = p.u12 ? ` (${p.u12} von 12 Std. ohne Wert)` : '';
    const stand = p.stand && Number.isFinite(Date.parse(p.stand)) ? `, Stand ${uhrzeit(Date.parse(p.stand), tz)} Uhr` : '';
    s.push(`Vorhersage nächste 12 Std.: ${teile.join(', ')}${luecke} – ${vorhersageQuelle(p.q)}${stand}.`);
  }
  const ws = lage.warnungen.filter((w) => w.zellen.includes(c.z));
  if (ws.length) {
    s.push(
      `Amtliche Warnung${ws.length > 1 ? 'en' : ''}: ${ws
        .map((w) => `${warnungWort(w)}, ${tagUhr(Date.parse(w.beginn), tz)}–${tagUhr(Date.parse(w.ende), tz)} Uhr (Quelle: ${dienstName(w.quelle)})`)
        .join('; ')}.`,
    );
  } else if (c.land === 'AT' && c.gemeinde) {
    s.push(`Keine amtliche Warnung gespeichert (Quelle: ${ANBIETER.geosphere.kurz}).`);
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
        <td>${fmtDate(k.at, tz)}<br>${fmtTime(k.at, tz)}<br><span class="small">Serverzeit</span><br><span class="small mono">Prüfcode ${esc(k.entry_hash.slice(0, 12))}</span></td>
        <td colspan="6"><b>Kein Einsatz nötig</b> – Einschätzung der Leitung (${esc(werText(k))}) für ${k.objekt_id ? 'dieses Objekt' : 'alle Objekte'}, kein Besuch vor Ort.${
          k.notiz ? `<div class="small">Notiz: „${esc(k.notiz)}“</div>` : ''
        }${wetter.length ? `<div class="small">Im selben Moment vom Server gespeichert: ${esc(wetter.join(' '))}</div>` : ''}</td>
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
