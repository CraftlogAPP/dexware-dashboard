// Einsatz-Steuerung im Dashboard (Kundenwunsch Gebäudereinigung mit Winterdienst, 06.12.2026) — gleiche Regeln und Sätze wie
// die App (WinterDex mobile/src/lib/einsatz.ts), Server: NACHTRAG-EINSATZ-STEUERUNG-2026-12-06.sql.
//   · Inhaber/Verwalter ordnen einen Einsatz an (alle Objekte oder Auswahl, jetzt oder ab Uhrzeit, Notiz) und sehen, wer mit
//     „Gesehen“ bestätigt hat und ob die Benachrichtigung zugestellt wurde. Mitarbeiter bestätigen.
//   · Schalter „Nur auf Anweisung freigeben“ (org.einsatz_freigabe) und Zuständigkeit je Objekt (property.zustaendig, nur
//     über RPCs änderbar).
//   · Uhrzeiten und „heute/morgen“ in der Ortszeit des Betriebs (nachweisZone), nie per toISOString-Datum.
//   · Einsatz-Wecker (10.12.2026, NACHTRAG-EINSATZ-WECKER-2026-12-10): „Handy klingelt“ zur Einsatzzeit (jetzt still, zur
//     Uhrzeit der Wecker; Standard ab 15 Min. Vorlauf), sofort (wie bisher) oder nicht; Empfänger zusätzlich „Bestimmte
//     Mitarbeiter“. Ohne die neuen Felder ruft das Dashboard den Server genau wie bisher.
// Alle Abrufe werfen nie; fehlt der Nachtrag am Server, melden sie 'fehlt' und die Oberfläche blendet die Karte aus.
// Reine Teile getestet in tests/einsatz-steuerung.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ortsTeile } from './heuteNachtDaten';
import { kurzName } from './morgenDaten';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

// ---------------------------------------------------------------------------------------------- Vertrag einsatz_lage v1

export interface Quittung {
  u: string;
  n: string | null;
  at: string | null;
}
export type PushStand = 'offen' | 'sende' | 'gesendet' | 'keine' | 'fehler' | 'verpasst';
/** Stand des Weckers zur Einsatzzeit (entfallen = vorher beendet) */
export type WeckerStand = PushStand | 'entfallen';
/** „Handy klingelt“: zur Einsatzzeit (jetzt still, dann Wecker) · sofort (wie bisher) · nie (nur still) */
export type Wecken = 'einsatzzeit' | 'sofort' | 'nie';
/** Empfänger: Zuständige der Objekte · ganzes Team · bestimmte Mitglieder */
export type An = 'zustaendig' | 'alle' | 'auswahl';
export interface Anweisung {
  id: number;
  ab: string;
  erstelltAt: string;
  von: string | null;
  ichVon: boolean;
  text: string | null;
  alle: boolean;
  objekte: string[];
  an: An;
  empfaenger: number;
  ichEmpf: boolean;
  ichOk: string | null;
  push: PushStand;
  geraete: number | null;
  /** „Handy klingelt“ (älterer Server: sofort) */
  wecken: Wecken;
  /** Wecker zur Einsatzzeit (null = keiner) */
  wecker: WeckerStand | null;
  weckerGeraete: number | null;
  /** nur für Inhaber/Verwalter: wer (Empfänger) wann bestätigt hat */
  q: Quittung[] | null;
}
export interface EinsatzLage {
  jetzt: string;
  verw: boolean;
  a: Anweisung[];
}

const zeit = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const PUSH: readonly PushStand[] = ['offen', 'sende', 'gesendet', 'keine', 'fehler', 'verpasst'];
const WECKER: readonly WeckerStand[] = [...PUSH, 'entfallen'];
const zahl = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

function leseQuittung(v: unknown): Quittung | null {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  if (!r || typeof r.u !== 'string' || !r.u) return null;
  return { u: r.u, n: text(r.n), at: r.at == null ? null : zeit(r.at) };
}
function leseAnweisung(v: unknown): Anweisung | null {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : null;
  if (!r || typeof r.id !== 'number' || !Number.isInteger(r.id)) return null;
  const ab = zeit(r.ab);
  const erstelltAt = zeit(r.erstellt_at) ?? ab;
  if (!ab || !erstelltAt || !Array.isArray(r.objekte)) return null;
  return {
    id: r.id,
    ab,
    erstelltAt,
    von: text(r.von),
    ichVon: r.ich_von === true,
    text: text(r.text),
    alle: r.alle === true,
    objekte: r.objekte.filter((x): x is string => typeof x === 'string' && !!x),
    an: r.an === 'alle' || r.an === 'auswahl' ? r.an : 'zustaendig',
    empfaenger: typeof r.empfaenger === 'number' && Number.isFinite(r.empfaenger) ? Math.max(0, Math.floor(r.empfaenger)) : 0,
    ichEmpf: r.ich_empf === true,
    ichOk: r.ich_ok == null ? null : zeit(r.ich_ok),
    push: PUSH.includes(r.push as PushStand) ? (r.push as PushStand) : 'offen',
    geraete: zahl(r.geraete),
    wecken: r.wecken === 'einsatzzeit' || r.wecken === 'nie' ? r.wecken : 'sofort',
    wecker: WECKER.includes(r.wecker as WeckerStand) ? (r.wecker as WeckerStand) : null,
    weckerGeraete: zahl(r.wecker_geraete),
    q: Array.isArray(r.q) ? r.q.map(leseQuittung).filter((x): x is Quittung => !!x) : null,
  };
}
/** Antwort von einsatz_lage lesen. null = Nicht-Mitglied bzw. unbekannter Vertrag. */
export function leseEinsatzLage(raw: unknown): EinsatzLage | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const jetzt = zeit(r?.jetzt);
  if (!r || r.v !== 1 || !jetzt || !Array.isArray(r.a)) return null;
  return { jetzt, verw: r.verw === true, a: r.a.map(leseAnweisung).filter((x): x is Anweisung => !!x) };
}

// ---------------------------------------------------------------------------------------------- Abrufe

export type Fehler =
  | 'fehlt'
  | 'netz'
  | 'keine_rechte'
  | 'zeit'
  | 'keine_objekte'
  | 'zu_viele'
  | 'vorbei'
  | 'kein_mitglied'
  | 'keine_empfaenger'
  /** neue Wahl (Wecker/Bestimmte) an einen Server ohne NACHTRAG-EINSATZ-WECKER */
  | 'veraltet'
  | 'server';
export type Ergebnis<T> = { ok: true; wert: T } | { ok: false; fehler: Fehler };
const BEKANNT: readonly Fehler[] = ['keine_rechte', 'zeit', 'keine_objekte', 'zu_viele', 'vorbei', 'kein_mitglied', 'keine_empfaenger'];

const rpcFehlt = (e: { code?: string; message?: string } | null | undefined, status?: number): boolean =>
  !!e && (e.code === 'PGRST202' || status === 404 || /could not find the function/i.test(e.message ?? ''));
const netzFehler = (e: unknown): boolean => /fetch|network|timeout|load failed/i.test(String((e as { message?: string })?.message ?? e));

async function rpc(sb: SupabaseClient, name: string, args: Record<string, unknown>): Promise<Ergebnis<Record<string, unknown> | null>> {
  try {
    const res = await sb.rpc(name, args);
    if (res.error) {
      if (rpcFehlt(res.error, res.status)) return { ok: false, fehler: 'fehlt' };
      return { ok: false, fehler: netzFehler(res.error) ? 'netz' : 'server' };
    }
    const d = res.data as Record<string, unknown> | null;
    if (d && typeof d === 'object' && typeof d.fehler === 'string') {
      const f = d.fehler as Fehler;
      return { ok: false, fehler: BEKANNT.includes(f) ? f : 'server' };
    }
    return { ok: true, wert: d };
  } catch (e) {
    return { ok: false, fehler: netzFehler(e) ? 'netz' : 'server' };
  }
}

/** Fehler als kurzer Satz — gleiche Sätze wie die App */
export function fehlerText(f: Fehler): string {
  switch (f) {
    case 'fehlt':
      return $t('wd.einsatzDaten.dieEinsatzSteuerungIst');
    case 'netz':
      return $t('wd.einsatzDaten.keineVerbindungBittePruefe');
    case 'keine_rechte':
      return $t('wd.einsatzDaten.dasDuerfenNurInhaber');
    case 'zeit':
      return $t('wd.einsatzDaten.derBeginnDarfHoechstens');
    case 'keine_objekte':
      return $t('wd.einsatzDaten.bitteMindestensEinAktives');
    case 'zu_viele':
      return $t('wd.einsatzDaten.heuteWurdenSchonSehr');
    case 'vorbei':
      return $t('wd.einsatzDaten.dieserEinsatzIstSchon');
    case 'kein_mitglied':
      return $t('wd.einsatzDaten.diesePersonIstNicht');
    case 'keine_empfaenger':
      return $t('wd.einsatzDaten.bitteMindestensEinePerson');
    case 'veraltet':
      return $t('wd.einsatzDaten.zurEinsatzzeitNichtWecken');
    default:
      return $t('wd.einsatzDaten.dasHatNichtGeklappt');
  }
}

/** Laufende Anweisungen. 'fehlt' = Server ohne Nachtrag; null = nicht lesbar (Netz, Nicht-Mitglied). */
export async function ladeEinsatzLage(sb: SupabaseClient, org: string): Promise<EinsatzLage | 'fehlt' | null> {
  const r = await rpc(sb, 'einsatz_lage', { p_org: org });
  if (!r.ok) return r.fehler === 'fehlt' ? 'fehlt' : null;
  return leseEinsatzLage(r.wert);
}

export interface Angeordnet {
  id: number;
  ab: string | null;
  empfaenger: number;
  ohneZustaendige: number;
  wecken: Wecken;
}
export async function einsatzAnordnen(
  sb: SupabaseClient,
  org: string,
  a: { objekte: string[] | null; ab: number | null; text: string; an: An; empfaenger?: string[] | null; wecken?: Wecken },
): Promise<Ergebnis<Angeordnet>> {
  // Neue Felder nur, wenn gewählt — sonst genau der bisherige Aufruf (klappt auch auf Servern ohne den Nachtrag)
  const neu = (!!a.wecken && a.wecken !== 'sofort') || a.an === 'auswahl';
  const r = await rpc(sb, 'einsatz_anordnen', {
    p_org: org,
    p_objekte: a.objekte,
    p_ab: a.ab == null ? null : new Date(a.ab).toISOString(),
    p_text: a.text.trim().slice(0, 300) || null,
    p_an: a.an,
    p_name: null,
    ...(a.wecken && a.wecken !== 'sofort' ? { p_wecken: a.wecken } : {}),
    ...(a.an === 'auswahl' ? { p_empfaenger: [...new Set(a.empfaenger ?? [])] } : {}),
  });
  // Server ohne den Nachtrag kennt die neuen Felder nicht (Funktion „nicht gefunden“) — nicht „nicht eingerichtet“ melden
  if (!r.ok) return r.fehler === 'fehlt' && neu ? { ok: false, fehler: 'veraltet' } : r;
  const w = r.wert ?? {};
  return {
    ok: true,
    wert: {
      id: Number(w.id),
      ab: zeit(w.ab),
      empfaenger: Number(w.empfaenger) || 0,
      ohneZustaendige: Number(w.ohne_zustaendige) || 0,
      wecken: w.wecken === 'einsatzzeit' || w.wecken === 'nie' ? w.wecken : 'sofort',
    },
  };
}
export async function einsatzBestaetigen(sb: SupabaseClient, id: number): Promise<Ergebnis<true>> {
  const r = await rpc(sb, 'einsatz_bestaetigen', { p_id: id, p_name: null });
  return r.ok ? { ok: true, wert: true } : r;
}
export async function einsatzBeenden(sb: SupabaseClient, id: number): Promise<Ergebnis<true>> {
  const r = await rpc(sb, 'einsatz_beenden', { p_id: id });
  return r.ok ? { ok: true, wert: true } : r;
}
export async function setzeFreigabe(sb: SupabaseClient, org: string, an: boolean): Promise<Ergebnis<boolean>> {
  const r = await rpc(sb, 'set_einsatz_freigabe', { p_org: org, p_an: an });
  return r.ok ? { ok: true, wert: r.wert?.an === true } : r;
}
/** Schalter des Betriebs. null = unbekannt/Spalte fehlt. */
export async function ladeFreigabe(sb: SupabaseClient, org: string): Promise<boolean | null> {
  try {
    const { data, error } = await sb.from('org').select('einsatz_freigabe').eq('id', org).maybeSingle();
    if (error || !data) return null;
    const v = (data as { einsatz_freigabe?: unknown }).einsatz_freigabe;
    return typeof v === 'boolean' ? v : null;
  } catch {
    return null;
  }
}
/**
 * Eine Person zuständig machen oder herausnehmen. Der Server nimmt nur ganze Listen an. Darum direkt davor seinen Stand holen und
 * nur diesen einen Haken einrechnen, sonst fiele heraus, wen jemand anderes inzwischen eingetragen hat (25.12.2026). Ist der
 * Stand nicht lesbar, wird nichts gesendet. Nach `ms` ohne Antwort „keine Verbindung“: Die Haken laufen der Reihe nach, eine
 * hängende Anfrage hielte sonst alle weiteren auf.
 */
export async function zustaendigUmschalten(sb: SupabaseClient, propertyId: string, user: string, an: boolean, ms = 20_000): Promise<Ergebnis<string[]>> {
  let vorbei = false;
  const arbeit = async (): Promise<Ergebnis<string[]>> => {
    try {
      const { data, error } = await sb.from('property').select('zustaendig').eq('id', propertyId).maybeSingle();
      if (error) return { ok: false, fehler: netzFehler(error) ? 'netz' : 'server' };
      if (vorbei) return { ok: false, fehler: 'netz' }; // schon als „keine Verbindung“ gemeldet → nicht im Stillen nachreichen
      if (!data) return { ok: false, fehler: 'keine_rechte' };
      const da = ((data as { zustaendig?: string[] | null }).zustaendig ?? []).filter((x) => x !== user);
      return await zustaendigSetzen(sb, propertyId, an ? [...da, user] : da);
    } catch (e) {
      return { ok: false, fehler: netzFehler(e) ? 'netz' : 'server' };
    }
  };
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const grenze = new Promise<Ergebnis<string[]>>((fertig) => {
    uhr = setTimeout(() => {
      vorbei = true;
      fertig({ ok: false, fehler: 'netz' });
    }, ms);
  });
  try {
    return await Promise.race([arbeit(), grenze]);
  } finally {
    clearTimeout(uhr);
  }
}
export async function zustaendigSetzen(sb: SupabaseClient, propertyId: string, users: string[]): Promise<Ergebnis<string[]>> {
  const r = await rpc(sb, 'zustaendig_setzen', { p_property: propertyId, p_users: users });
  if (!r.ok) return r;
  const z = Array.isArray(r.wert?.zustaendig) ? (r.wert!.zustaendig as unknown[]).filter((x): x is string => typeof x === 'string') : users;
  return { ok: true, wert: z };
}

export interface Mitglied {
  u: string;
  /** Anzeige: „M. Huber“ (Name aus Einsätzen), sonst E-Mail, sonst „Mitarbeiter 3“ */
  name: string;
  rolle: 'owner' | 'admin' | 'worker';
}
const ROLLE_NAME: Record<Mitglied['rolle'], string> = { get owner() { return $t('wd.einsatzDaten.inhaber'); }, get admin() { return $t('wd.einsatzDaten.verwalter'); }, get worker() { return $t('wd.einsatzDaten.mitarbeiter'); } };
/** Mitglieder mit Anzeigenamen (team_namen + E-Mail aus list_members, nur Inhaber/Verwalter) */
export async function teamMitglieder(sb: SupabaseClient, org: string): Promise<Ergebnis<Mitglied[]>> {
  const r = await rpc(sb, 'team_namen', { p_org: org });
  if (!r.ok) return r;
  let mails = new Map<string, string>();
  try {
    const { data } = await sb.rpc('list_members');
    mails = new Map(((data ?? []) as { user_id?: string; email?: string }[]).filter((m) => m.user_id && m.email).map((m) => [m.user_id!, m.email!]));
  } catch {
    // ohne E-Mails: Name bzw. Rolle
  }
  return { ok: true, wert: mitgliederAus(r.wert?.m, mails) };
}
/** rein: team_namen-Liste + E-Mails → Anzeige */
export function mitgliederAus(m: unknown, mails: ReadonlyMap<string, string>): Mitglied[] {
  const out: Mitglied[] = [];
  for (const x of Array.isArray(m) ? m : []) {
    const o = x && typeof x === 'object' ? (x as Record<string, unknown>) : null;
    if (!o || typeof o.u !== 'string' || !o.u) continue;
    const rolle: Mitglied['rolle'] = o.rolle === 'owner' || o.rolle === 'admin' ? o.rolle : 'worker';
    // Ersatzname erst beim Lesen (Getter): im Winterdienst-Plan in der Berichtssprache, sonst in der Sprache der Oberfläche
    const fest = kurzName(text(o.n)) ?? mails.get(o.u);
    const nr = out.length + 1;
    out.push(fest != null ? { u: o.u, rolle, name: fest } : { u: o.u, rolle, get name() { return `${ROLLE_NAME[rolle]} ${nr}`; } });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- Zeit (Ortszeit des Betriebs)

const zwei = (n: number) => String(n).padStart(2, '0');
/** „02:30“ in der Ortszeit des Betriebs */
export function uhr(v: string | number, tz: string): string {
  const z = ortsTeile(typeof v === 'number' ? v : Date.parse(v), tz);
  return `${zwei(z.h)}:${zwei(z.mi)}`;
}
const tagNr = (ms: number, tz: string) => {
  const z = ortsTeile(ms, tz);
  return Date.UTC(z.j, z.mo - 1, z.t) / 86_400_000;
};
/**
 * Zeitpunkt einer Wanduhrzeit (Jahr, Monat 1–12, Tag, Stunde, Minute) in der Zone tz — auch über die Zeitumstellung, nach
 * derselben Regel wie die App (JavaScript-Date bzw. Temporal „compatible“): eine Uhrzeit, die es nicht gibt (Frühjahr,
 * 02:30), rückt um die Lücke nach vorne (→ 03:30); eine doppelte Uhrzeit (Herbst, 02:30) ist die frühere (noch Sommerzeit).
 */
export function ortsZeit(j: number, mo: number, t: number, h: number, mi: number, tz: string): number {
  const wand = Date.UTC(j, mo - 1, t, h, mi);
  const wandVon = (ms: number) => {
    const z = ortsTeile(ms, tz);
    return Date.UTC(z.j, z.mo - 1, z.t, z.h, z.mi);
  };
  // Versatz einen Tag vorher/nachher (Umstellungen liegen Monate auseinander): die zwei möglichen Zeitpunkte
  const vorher = wandVon(wand - 86_400_000) - (wand - 86_400_000);
  const nachher = wandVon(wand + 86_400_000) - (wand + 86_400_000);
  const passend = [wand - vorher, wand - nachher].filter((ms) => wandVon(ms) === wand);
  if (passend.length) return Math.min(...passend);
  // Lücke (Frühjahr): mit dem Versatz von vorher rechnen = um die Lücke später
  return wand - vorher;
}

/** „ab sofort“ · „ab 21:00 Uhr“ · „morgen ab 02:30 Uhr“ · „seit 02:30 Uhr“ */
export function beginnText(abIso: string, jetzt: number, tz: string): string {
  const ab = Date.parse(abIso);
  if (!Number.isFinite(ab)) return $t('wd.einsatzDaten.abSofort');
  if (ab <= jetzt) return jetzt - ab < 2 * 60_000 ? $t('wd.einsatzDaten.abSofort') : $t('wd.einsatzDaten.seitUhr', { uhr: uhr(ab, tz) });
  if (ab <= jetzt + 2 * 60_000) return $t('wd.einsatzDaten.abSofort');
  return $t('wd.einsatzDaten.abUhr', { w: tagNr(ab, tz) === tagNr(jetzt, tz) ? '' : $t('wd.einsatzDaten.morgen'), uhr: uhr(ab, tz) });
}
/** Zeitwahl: „Jetzt“, die nächsten 3 vollen Stunden und typische Zeiten (02:30, 03:00 … 06:00) bis 24 Std. voraus */
export function beginnVorschlaege(jetzt: number, tz: string): { label: string; ab: number | null }[] {
  const out: { label: string; ab: number | null }[] = [{ label: $t('wd.einsatzDaten.jetzt'), ab: null }];
  const z = ortsTeile(jetzt, tz);
  const kand: number[] = [];
  for (const [h, m] of [
    [2, 30],
    [3, 0],
    [4, 0],
    [5, 0],
    [6, 0],
  ] as const) {
    let t = ortsZeit(z.j, z.mo, z.t, h, m, tz);
    if (t <= jetzt + 10 * 60_000) {
      const morgen = ortsTeile(ortsZeit(z.j, z.mo, z.t, 12, 0, tz) + 86_400_000, tz);
      t = ortsZeit(morgen.j, morgen.mo, morgen.t, h, m, tz);
    }
    kand.push(t);
  }
  // letzte volle Stunde direkt aus „jetzt“ (Minuten der Ortszeit abziehen) — eindeutig auch in der doppelten Herbst-Stunde
  const volle = jetzt - (jetzt % 60_000) - z.mi * 60_000;
  for (let i = 1; i <= 3; i++) kand.push(volle + i * 3_600_000);
  const gesehen = new Set<number>();
  for (const t of kand.sort((a, b) => a - b)) {
    if (t - jetzt > 24 * 3_600_000 - 60_000 || gesehen.has(t)) continue;
    gesehen.add(t);
    out.push({ label: `${tagNr(t, tz) === tagNr(jetzt, tz) ? '' : 'morgen '}${uhr(t, tz)}`, ab: t });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- Texte (wie die App)

/** „Alle Objekte“ · „5 Objekte“ · „5 Objekte · 2 davon deine“ */
export function objekteText(a: Pick<Anweisung, 'alle' | 'objekte'>, meine?: ReadonlySet<string> | null): string {
  const n = a.objekte.length;
  const basis = a.alle ? $t('wd.einsatzDaten.alleObjekte') : n === 1 ? $t('wd.einsatzDaten.t1Objekt') : $t('wd.einsatzDaten.objekte', { n, '#': n });
  if (!meine || !meine.size) return basis;
  const d = a.objekte.filter((id) => meine.has(id)).length;
  return d ? `${basis} · ${d === n ? (n === 1 ? $t('wd.einsatzDaten.deins') : $t('wd.einsatzDaten.alleDeine', { '#': n })) : $t('wd.einsatzDaten.davonDeine', { d })}` : basis;
}
/** „3 von 5 haben bestätigt“ (null = keine Liste) */
export function quittungZeile(a: Pick<Anweisung, 'q' | 'empfaenger'>): string | null {
  if (!a.q) return null;
  const n = a.q.length;
  if (!n) return a.empfaenger ? null : $t('wd.einsatzDaten.niemandZuBenachrichtigen');
  const ok = a.q.filter((x) => !!x.at).length;
  return ok === n ? (n === 1 ? $t('wd.einsatzDaten.bestaetigt') : $t('wd.einsatzDaten.alleHabenBestaetigt', { n, '#': n })) : $t('wd.einsatzDaten.vonHabenBestaetigt', { ok, n });
}
export function pushZeile(a: Pick<Anweisung, 'push' | 'geraete' | 'empfaenger'> & { wecken?: Wecken }): string | null {
  const was = a.wecken && a.wecken !== 'sofort' ? $t('wd.einsatzDaten.stilleMitteilung') : $t('wd.einsatzDaten.benachrichtigung');
  switch (a.push) {
    case 'offen':
    case 'sende':
      return $t('wd.einsatzDaten.wirdGesendet', { was });
    case 'gesendet':
      return a.geraete ? $t('wd.einsatzDaten.anGesendet', { was, geraete: a.geraete, w: a.geraete === 1 ? $t('wd.einsatzDaten.geraet') : $t('wd.einsatzDaten.geraete', { '#': a.geraete }) }) : $t('wd.einsatzDaten.gesendet', { was });
    case 'keine':
      return a.empfaenger ? $t('wd.einsatzDaten.keinGeraetMitMitteilungen') : null;
    case 'fehler':
    case 'verpasst':
      return $t('wd.einsatzDaten.benachrichtigungNichtZugestelltB');
    default:
      return null;
  }
}
export const pushWarnung = (a: Pick<Anweisung, 'push' | 'empfaenger'>): boolean =>
  a.push === 'fehler' || a.push === 'verpasst' || (a.push === 'keine' && a.empfaenger > 0);
export const quittungName = (q: Quittung): string => kurzName(q.n) ?? $t('wd.einsatzDaten.mitarbeiter');
export const quittungStand = (q: Quittung, tz: string): string => (q.at ? `✓ ${uhr(q.at, tz)}` : $t('wd.einsatzDaten.nochNichtGesehen'));
export const offenZuBestaetigen = (a: Pick<Anweisung, 'ichEmpf' | 'ichOk'>): boolean => a.ichEmpf && !a.ichOk;

// ---------------------------------------------------------------------------------------------- Einsatz-Wecker (wie die App)

/** Leitung: Stand des Weckers zur Einsatzzeit (null = kein Wecker gewählt bzw. entfallen) */
export function weckerZeile(
  a: Pick<Anweisung, 'wecken' | 'wecker' | 'weckerGeraete' | 'empfaenger' | 'ab'>,
  jetzt: number,
  tz: string,
): string | null {
  if (a.wecken !== 'einsatzzeit' || !a.wecker) return null;
  switch (a.wecker) {
    case 'offen':
      return Date.parse(a.ab) > jetzt ? $t('wd.einsatzDaten.weckerUmUhrGeplant', { uhr: uhr(a.ab, tz) }) : $t('wd.einsatzDaten.weckerWirdGesendet');
    case 'sende':
      return $t('wd.einsatzDaten.weckerWirdGesendet');
    case 'gesendet':
      return a.weckerGeraete ? $t('wd.einsatzDaten.weckerAnGesendet', { weckerGeraete: a.weckerGeraete, w: a.weckerGeraete === 1 ? $t('wd.einsatzDaten.geraet') : $t('wd.einsatzDaten.geraete', { '#': a.weckerGeraete }) }) : $t('wd.einsatzDaten.weckerGesendet');
    case 'keine':
      return a.empfaenger ? $t('wd.einsatzDaten.keinGeraetFuerDen') : null;
    case 'fehler':
    case 'verpasst':
      return $t('wd.einsatzDaten.weckerNichtZugestelltBitte');
    default:
      return null;
  }
}
export const weckerWarnung = (a: Pick<Anweisung, 'wecken' | 'wecker' | 'empfaenger'>): boolean =>
  a.wecken === 'einsatzzeit' && (a.wecker === 'fehler' || a.wecker === 'verpasst' || (a.wecker === 'keine' && a.empfaenger > 0));
/** Empfänger: „Dein Handy klingelt um 02:30 Uhr.“ (nur solange der Wecker noch kommt) */
export function weckerHinweis(a: Pick<Anweisung, 'ichEmpf' | 'wecken' | 'wecker' | 'ab'>, jetzt: number, tz: string): string | null {
  if (!a.ichEmpf || a.wecken !== 'einsatzzeit' || a.wecker !== 'offen' || Date.parse(a.ab) <= jetzt) return null;
  return $t('wd.einsatzDaten.deinHandyKlingeltUm', { uhr: uhr(a.ab, tz) });
}
/** Ab so viel Vorlauf ist „Zur Einsatzzeit wecken“ der Standard */
export const WECKEN_VORLAUF_MS = 15 * 60_000;
export const weckenStandard = (ab: number | null, jetzt: number): Wecken => (ab != null && ab - jetzt > WECKEN_VORLAUF_MS ? 'einsatzzeit' : 'sofort');
/** Eigene Wahl (null = Standard); „zur Einsatzzeit“ bei Beginn jetzt (≤ 2 Min.) = sofort (wie der Server) */
export function weckenWirksam(wahl: Wecken | null, ab: number | null, jetzt: number): Wecken {
  const w = wahl ?? weckenStandard(ab, jetzt);
  return w === 'einsatzzeit' && (ab == null || ab <= jetzt + 2 * 60_000) ? 'sofort' : w;
}
export function weckenErklaerung(w: Wecken, ab: number | null, tz: string): string {
  if (w === 'einsatzzeit' && ab != null) return $t('wd.einsatzDaten.jetztEineStilleMitteilung', { uhr: uhr(ab, tz) });
  if (w === 'nie') return $t('wd.einsatzDaten.nurEineStilleMitteilung');
  return $t('wd.einsatzDaten.dasHandyKlingeltSofort');
}
/** Vorschau der Empfänger (der Server rechnet verbindlich) */
export function empfaengerText(o: { an: An; zust: boolean; ohneZust: number; auswahl: number }): string {
  if (o.an === 'auswahl')
    return o.auswahl ? $t('wd.einsatzDaten.an', { auswahl: o.auswahl, w: o.auswahl === 1 ? $t('wd.einsatzDaten.ausgewaehltePerson') : $t('wd.einsatzDaten.ausgewaehltePersonen', { '#': o.auswahl }) }) : $t('wd.einsatzDaten.bitteMindestensEinePerson2');
  if (o.an === 'alle' || !o.zust) return $t('wd.einsatzDaten.anAlleImTeam');
  return o.ohneZust > 0
    ? $t('wd.einsatzDaten.anAlleImTeam2', { ohneZust: o.ohneZust, w: o.ohneZust === 1 ? $t('wd.einsatzDaten.objektHat') : $t('wd.einsatzDaten.objekteHaben', { '#': o.ohneZust }) })
    : $t('wd.einsatzDaten.anDieZustaendigenDer');
}

/** „So entsteht ‚offen‘“ — gleiche Sätze wie die Team-Seite der App */
export function offenErklaerung(o: { freigabe: boolean; neuschnee: boolean }): string[] {
  if (o.freigabe)
    return [
      $t('wd.einsatzDaten.objekteSindNurOffen'),
      $t('wd.einsatzDaten.ohneAnweisungStehtKein'),
      $t('wd.einsatzDaten.werTrotzdemRaeumtDokumentiert'),
    ];
  return [
    $t('wd.einsatzDaten.jedenTagUm0'),
    $t('wd.einsatzDaten.startetDieLeitungRunde'),
    ...(o.neuschnee ? [$t('wd.einsatzDaten.faelltNachDemLetzten')] : []),
    $t('wd.einsatzDaten.mitNurAufAnweisung'),
  ];
}
