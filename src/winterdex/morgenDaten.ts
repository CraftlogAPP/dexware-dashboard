// Morgen-Übersicht im Dashboard (Alex 02.12.2026) — Kopf der WinterDex-Übersicht: eine Zeile Lage („Mittwoch, 2. Dez. ·
// −11 °C · Glätte möglich“), eine Zeile Fortschritt („7 von 12 Objekten erledigt“), ein Knopf. Gleiche Regeln wie die App
// (WinterDex mobile/src/lib/morgenUebersicht.ts):
//   · Tageszeit, Datum und „heute“ in der Ortszeit des Betriebs (nachweisZone), nie per toISOString (Datums-Regeln).
//   · „Erledigt“ entscheidet der Team-Stand des Servers (RPC team_stand: Tag, Runde, Neuschnee — wie in der App). Fehlt er
//     am Server (Nachtrag nicht eingespielt), zählt jedes Objekt mit nicht storniertem Einsatz seit Mitternacht (Ortszeit).
//     Ließ er sich nur gerade nicht laden, gilt der letzte Stand mit Hinweis weiter (standDanach), sonst steht kein „erledigt“ da:
//     Die Einsätze allein wissen nichts von Neuschnee und neuer Runde.
//   · Lage-Wörter nur aus der Karte „Heute Nacht“ (kartenKopf, gleiche Wörter wie die Karte); unbekannt → keine Wörter.
//   · Namen („Unterwegs: M. Huber“) nur für Inhaber/Verwalter, nie für Mitarbeiter, nie in Bildern.
//   · Einsatz-Steuerung (06.12.2026): Objekte ohne angeordneten Einsatz (team_stand r, Schalter „nur auf Anweisung“) zählen
//     weder offen noch erledigt — Zeile „Kein Einsatz angeordnet …“ wie die App (ruhigZeile).
// Reine Rechnung bis auf ladeTeamStand — getestet in tests/morgen-rueckblick.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { abschnitte, artZeile, kartenKopf, ortsTeile, rpcFehlt, type HeuteNacht, type HnFaellig } from './heuteNachtDaten';
import { tempWert, usMasse } from '../lib/masse.ts';
import { $gebiet, $sprache, $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type Phase = 'morgen' | 'tag' | 'abend' | 'nacht';

/** 04:00–10:59 Morgen · 11:00–16:59 Tag · 17:00–21:59 Abend · 22:00–03:59 Nacht (Ortszeit des Betriebs) */
export function tagesPhase(ms: number, tz: string): Phase {
  const h = ortsTeile(ms, tz).h;
  return h >= 4 && h < 11 ? 'morgen' : h >= 11 && h < 17 ? 'tag' : h >= 17 && h < 22 ? 'abend' : 'nacht';
}
export const KOPF_GRUSS: Record<Phase, string> = { get morgen() { return $t('wd.morgenDaten.gutenMorgen'); }, get tag() { return $t('wd.morgenDaten.gutenTag'); }, get abend() { return $t('wd.morgenDaten.gutenAbend'); }, get nacht() { return $t('wd.morgenDaten.heuteNacht'); } };

const $WOCHENTAG = () => [$t('wd.morgenDaten.sonntag'), $t('wd.morgenDaten.montag'), $t('wd.morgenDaten.dienstag'), $t('wd.morgenDaten.mittwoch'), $t('wd.morgenDaten.donnerstag'), $t('wd.morgenDaten.freitag'), $t('wd.morgenDaten.samstag')];
let WOCHENTAG = $WOCHENTAG();
$modulText(() => (WOCHENTAG = $WOCHENTAG()));
const $MONAT_KURZ = () => [$t('wd.morgenDaten.jan'), $t('wd.morgenDaten.feb'), $t('wd.morgenDaten.maerz'), $t('wd.morgenDaten.apr'), $t('wd.morgenDaten.mai'), $t('wd.morgenDaten.juni'), $t('wd.morgenDaten.juli'), $t('wd.morgenDaten.aug'), $t('wd.morgenDaten.sept'), $t('wd.morgenDaten.okt'), $t('wd.morgenDaten.nov'), $t('wd.morgenDaten.dez')];
let MONAT_KURZ = $MONAT_KURZ();
$modulText(() => (MONAT_KURZ = $MONAT_KURZ()));

/** „Mittwoch, 2. Dez.“ — Kalendertag des Betriebs; Tag und Monat mit geschütztem Leerzeichen (bleiben zusammen) */
export function datumText(ms: number, tz: string): string {
  if ($sprache() !== 'de') {
    // Reihenfolge und Punkte wie im Land üblich („Tuesday, Dec 22“, „mardi 22 décembre“ …), vorn groß wie im Deutschen
    const teil = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat($gebiet('de-DE'), { ...o, timeZone: tz }).format(new Date(ms));
    const tagMonat = teil({ day: 'numeric', month: 'short' });
    const voll = teil({ weekday: 'long', day: 'numeric', month: 'short' }).replace(tagMonat, tagMonat.replace(/ /g, '\u00a0'));
    return voll.charAt(0).toLocaleUpperCase($sprache()) + voll.slice(1);
  }
  const z = ortsTeile(ms, tz);
  return `${WOCHENTAG[new Date(Date.UTC(z.j, z.mo - 1, z.t)).getUTCDay()]}, ${z.t}. ${MONAT_KURZ[z.mo - 1]}`;
}

/** „−11 °C“ / „0 °C“ (nie „−0“) */
export function gradText(t: number | null | undefined): string | null {
  if (t == null || !Number.isFinite(t)) return null;
  const r = Math.round(tempWert(t));
  return `${r < 0 ? '−' : ''}${Math.abs(r)} ${usMasse() ? '°F' : '°C'}`;
}

export interface KopfLage {
  temp: string | null;
  frost: boolean;
  /** CSS-Stufe wie die Karte (hn-a0 … hn-a3), null = keine Lage-Wörter */
  klasse: string | null;
  wort: string | null;
  art: string | null;
}

/**
 * Lage aus heute_nacht: Temperatur der laufenden Stunde, Stufen-Wort wie der Kopf der Karte (kartenKopf — auch abends
 * mindestens „möglich“, wenn die Frühwarnung „ja“ erwartet), Art der Glätte ab Stufe 1. Ohne Daten oder Stufe unbekannt:
 * keine Wörter (die Karte erklärt es). abgerufen = Zeitpunkt des Abrufs (alter Stand → kein Morgen-Satz, wie die Karte).
 */
export function kopfLage(d: HeuteNacht | null | undefined, jetzt: number, tz: string, abgerufen = jetzt): KopfLage {
  const leer: KopfLage = { temp: null, frost: false, klasse: null, wort: null, art: null };
  if (!d) return leer;
  const h0 = Math.floor(jetzt / 3_600_000) * 3_600_000;
  const s = d.stunden.find((x) => Date.parse(x.ts) >= h0) ?? null;
  const t = s && Date.parse(s.ts) < h0 + 3_600_000 ? s.t : null;
  const k = kartenKopf(d, jetzt, tz, abgerufen);
  const bekannt = k.amp.klasse !== 'hn-au';
  // Art nur, wenn sie zur Lage von jetzt gehört — tagsüber steht die der kommenden Nacht in der Karte unter „Nacht auf …“
  const az = artZeile(d, jetzt);
  return {
    temp: gradText(t),
    frost: t != null && Number.isFinite(t) && Math.round(t) <= 0,
    klasse: bekannt ? k.amp.klasse : null,
    wort: bekannt ? k.amp.wort : null,
    art: bekannt && k.gefahr && az && !abschnitte(az, jetzt, tz) ? az.titel : null,
  };
}

// ---------------------------------------------------------------------------------------------- Team-Stand (RPC team_stand)

export interface StandObjekt {
  id: string;
  offen: boolean;
  wieder: boolean;
  /** letzter Einsatz: Beginn, Name, eigener */
  l: { s: string; n: string | null; ich: boolean } | null;
  /** gerade dort (andere) */
  d: { n: string | null; seit: string }[];
  /** Einsatz-Steuerung: kein Einsatz angeordnet (Schalter „nur auf Anweisung“) — weder offen noch erledigt */
  ruhig: boolean;
  /** der Server hat für das Objekt frische Wetterdaten: nur dann fällt ihm Neuschnee auf */
  wetter: boolean;
}
export interface TeamStand {
  mitglieder: number;
  o: StandObjekt[];
  /** Schalter „nur auf Anweisung“ des Betriebs (ältere Server: false) */
  fm: boolean;
  /** laufende Anweisungen (nur Kennung + Beginn; Inhalt über einsatz_lage) */
  ea: { id: number; ab: string }[];
  /** der Server erkennt für den Betrieb Neuschnee (wetter 'an' bzw. 'gestoert') */
  neuschnee: boolean;
}

const zeit = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);
const name = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** Antwort von team_stand (Vertrag v1, Gesamtstand) lesen. null = unbrauchbar, nie raten. */
export function leseTeamStand(raw: unknown): TeamStand | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || r.gleich !== false || !Array.isArray(r.o) || !zeit(r.tag_ab)) return null;
  const o: StandObjekt[] = [];
  for (const x of r.o) {
    if (!x || typeof x !== 'object') return null;
    const q = x as Record<string, unknown>;
    if (typeof q.id !== 'string' || typeof q.offen !== 'boolean') return null;
    const l = q.l && typeof q.l === 'object' ? (q.l as Record<string, unknown>) : null;
    const ls = l ? zeit(l.s) : null;
    const lt = l ? zeit(l.t) : null;
    o.push({
      id: q.id,
      offen: q.offen,
      // heute schon erledigt gewesen, wieder fällig (Neuschnee, Runde …): Grund ≠ Tag und letzter Einsatz seit Tagesbeginn
      wieder: q.offen && q.g !== 'tag' && !!lt && Date.parse(lt) >= Date.parse(r.tag_ab as string),
      l: l && ls ? { s: ls, n: name(l.n), ich: l.ich === true } : null,
      d: (Array.isArray(q.d) ? q.d : [])
        .map((y) => (y && typeof y === 'object' ? (y as Record<string, unknown>) : {}))
        .filter((y) => y.ich !== true && !!zeit(y.seit))
        .map((y) => ({ n: name(y.n), seit: y.seit as string })),
      ruhig: q.r === true,
      wetter: q.w === true,
    });
  }
  const ea: { id: number; ab: string }[] = [];
  for (const x of Array.isArray(r.ea) ? r.ea : []) {
    const e = x && typeof x === 'object' ? (x as Record<string, unknown>) : null;
    const ab = e ? zeit(e.ab) : null;
    if (e && typeof e.id === 'number' && Number.isInteger(e.id) && e.id > 0 && ab) ea.push({ id: e.id, ab });
  }
  return {
    mitglieder: typeof r.mitglieder === 'number' && Number.isFinite(r.mitglieder) ? Math.max(0, Math.floor(r.mitglieder)) : 0,
    o,
    fm: r.fm === true,
    ea,
    neuschnee: r.wetter === 'an' || r.wetter === 'gestoert',
  };
}

/** aus = den Team-Stand gibt es am Server nicht → Rückfall auf die Einsätze · fehler = gerade nicht geladen → nichts behaupten */
export type StandLadung =
  /** bis = so lange gilt er höchstens weiter · alt = seither ließ sich kein neuer laden */
  | { art: 'ok'; stand: TeamStand; geladen: number; bis: number; alt?: boolean }
  | { art: 'aus' }
  | { art: 'fehler' };

/** Ohne neuen Abruf gilt ein Stand höchstens 12 Std. (wie die App) und nie über Mitternacht des Betriebs hinaus */
const STAND_HALTBAR_MS = 12 * 3_600_000;

/** team_stand laden (ein Abruf je Anzeige). Wirft nie. */
export async function ladeTeamStand(sb: SupabaseClient, orgId: string, jetzt = () => Date.now()): Promise<StandLadung> {
  const geladen = jetzt();
  try {
    const { data, error, status } = await sb.rpc('team_stand', { p_org: orgId });
    if (error) return rpcFehlt({ ...error, status }) ? { art: 'aus' } : { art: 'fehler' };
    const stand = leseTeamStand(data);
    if (!stand) return { art: 'fehler' };
    return { art: 'ok', stand, geladen, bis: Math.min(geladen + STAND_HALTBAR_MS, Date.parse((data as { tag_ab: string }).tag_ab) + 24 * 3_600_000) };
  } catch {
    return { art: 'fehler' };
  }
}

/** Was nach einem Abruf gilt: Ein Fehler ersetzt weder den letzten Stand (er ist dann „alt“) noch das Wissen, dass der Server keinen hat. */
export function standDanach(bisher: StandLadung | null, neu: StandLadung, jetzt: number): StandLadung {
  if (neu.art !== 'fehler' || !bisher) return neu;
  if (bisher.art === 'aus') return bisher;
  return bisher.art === 'ok' && jetzt < bisher.bis ? { ...bisher, alt: true } : neu;
}

/** Für die Karte „Heute Nacht“ (kontrollStand): was offen ist und wo „erledigt“ sicher gilt — ein alter Stand macht nichts sicher */
export function faelligAus(stand: TeamStand | null, alt: boolean): HnFaellig | null {
  if (!stand) return null;
  return {
    offen: new Set(stand.o.filter((o) => o.offen).map((o) => o.id)),
    sicher: new Set(alt ? [] : stand.o.filter((o) => !o.offen && o.wetter).map((o) => o.id)),
  };
}

// ---------------------------------------------------------------------------------------------- Bilanz

export interface TagesBilanz {
  gesamt: number;
  erledigt: number;
  offen: number;
  wiederFaellig: number;
  vonMir: number;
  /** Kurznamen (gerade dort oder Einsatz in der letzten Stunde), neueste zuerst */
  unterwegs: string[];
  /** offene aktive Objekte (Kennungen, Reihenfolge der Eingabe) */
  offeneIds: string[];
  /** woher „erledigt“ kommt: Server-Stand oder Einsätze seit Mitternacht */
  quelle: 'server' | 'einsaetze';
  /** Einsatz-Steuerung: aktive Objekte ohne angeordneten Einsatz (nicht in gesamt/offen/erledigt) */
  ruhig: number;
}

/** „Max Huber“ → „M. Huber“ (wie die App); E-Mail/leer → null */
export function kurzName(n: string | null | undefined): string | null {
  const s = (n ?? '').replace(/\s+/g, ' ').trim();
  if (!s || s.includes('@')) return null;
  const w = s.split(' ');
  return w.length < 2 ? s : `${w[0].charAt(0).toUpperCase()}. ${w[w.length - 1]}`;
}

export const UNTERWEGS_MS = 60 * 60_000;

/** Kalendertag (Ortszeit) gleich? */
const gleicherTag = (a: number, b: number, tz: string): boolean => {
  const x = ortsTeile(a, tz);
  const y = ortsTeile(b, tz);
  return x.j === y.j && x.mo === y.mo && x.t === y.t;
};

/**
 * Bilanz des Tages über die aktiven Objekte. Mit Server-Stand: dessen „offen“ (Runde, Neuschnee …) und Namen; ohne:
 * erledigt = nicht stornierter Einsatz seit Mitternacht in der Ortszeit des Betriebs (ganzer Tag), keine Namen.
 */
export function tagesBilanz(
  aktive: readonly string[],
  stand: TeamStand | null,
  ops: ReadonlyArray<{ property_id: string; started_at: string; canceled: boolean }> | null | undefined,
  jetzt: number,
  tz: string,
): TagesBilanz {
  const leute = new Map<string, number>();
  const merke = (n: string | null, ms: number) => {
    const k = kurzName(n);
    if (k && Number.isFinite(ms)) leute.set(k, Math.max(leute.get(k) ?? -Infinity, ms));
  };
  let erledigt = 0;
  let wieder = 0;
  let vonMir = 0;
  let ruhig = 0;
  const offeneIds: string[] = [];
  if (stand) {
    const je = new Map(stand.o.map((o) => [o.id, o]));
    for (const id of aktive) {
      const s = je.get(id);
      if (s?.ruhig) {
        ruhig++;
        continue;
      }
      if (s && !s.offen) {
        erledigt++;
        if (s.l?.ich) vonMir++;
      } else {
        offeneIds.push(id);
        if (s?.wieder) wieder++;
      }
      if (!s) continue;
      for (const d of s.d) merke(d.n, Date.parse(d.seit));
      if (s.l && !s.l.ich) {
        const t = Date.parse(s.l.s);
        if (jetzt - t <= UNTERWEGS_MS && t <= jetzt + 5 * 60_000) merke(s.l.n, t);
      }
    }
  } else {
    const heute = new Set<string>();
    for (const o of ops ?? []) {
      if (o.canceled) continue;
      const t = Date.parse(o.started_at);
      if (Number.isFinite(t) && t <= jetzt + 60_000 && gleicherTag(t, jetzt, tz)) heute.add(o.property_id);
    }
    for (const id of aktive) {
      if (heute.has(id)) erledigt++;
      else offeneIds.push(id);
    }
  }
  const unterwegs = [...leute.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([n]) => n);
  const gesamt = aktive.length - ruhig;
  return { gesamt, erledigt, offen: gesamt - erledigt, wiederFaellig: wieder, vonMir, unterwegs, offeneIds, quelle: stand ? 'server' : 'einsaetze', ruhig };
}

/** Schalter „nur auf Anweisung“: „Kein Einsatz angeordnet – …“ bzw. „4 weitere Objekte ohne angeordneten Einsatz“ (wie die App) */
export function ruhigZeile(b: Pick<TagesBilanz, 'gesamt' | 'ruhig'>): string | null {
  if (!b.ruhig) return null;
  if (!b.gesamt) return $t('wd.morgenDaten.keinEinsatzAngeordnetDie');
  return $t('wd.morgenDaten.ohneAngeordnetenEinsatz', { ruhig: b.ruhig, w: b.ruhig === 1 ? $t('wd.morgenDaten.weiteresObjekt') : $t('wd.morgenDaten.weitereObjekte', { '#': b.ruhig }) });
}

export type Rolle = string | null | undefined;
const istChef = (r: Rolle) => r === 'owner' || r === 'admin';

/** „7 von 12 Objekten erledigt“ · „12 Objekte offen“ · „Alle 12 Objekte erledigt ✓“ (alter Stand: „12 von 12 …“ ohne Häkchen) */
export function fortschrittText(b: TagesBilanz, alt = false): string | null {
  if (!b.gesamt) return null;
  if (b.erledigt >= b.gesamt && !alt) return b.gesamt === 1 ? $t('wd.morgenDaten.objektHeuteErledigt') : $t('wd.morgenDaten.alleObjekteErledigt', { gesamt: b.gesamt, '#': b.gesamt });
  if (b.erledigt === 0) return $t('wd.morgenDaten.offen', { gesamt: b.gesamt, w: b.gesamt === 1 ? $t('wd.morgenDaten.objekt') : $t('wd.morgenDaten.objekte', { '#': b.gesamt }) });
  return $t('wd.morgenDaten.vonObjektenErledigt', { erledigt: b.erledigt, gesamt: b.gesamt });
}

/** Mitarbeiter: „2 davon von dir“ unter dem Balken (wie die App) — Inhaber/Verwalter und „alles erledigt“: keine Zeile */
export function eigeneZeile(b: TagesBilanz, rolle: Rolle): string | null {
  return !istChef(rolle) && b.vonMir > 0 && b.erledigt < b.gesamt ? $t('wd.morgenDaten.davonVonDir', { vonMir: b.vonMir }) : null;
}

/**
 * Wie viele der heute erledigten aktiven Objekte zuletzt NUR kontrolliert wurden: LETZTER nicht stornierter Einsatz heute
 * (Ortstag des Betriebs ab 00:00, nie toISOString) = „Kontrolliert – keine Maßnahme nötig“. Offene (auch wieder fällige)
 * Objekte und unbekannte Maßnahmen zählen nicht. Gleiche Zählweise wie die App (lib/kontrollStand kontrollJe +
 * morgenUebersicht.nurKontrolliert) und wie der Kontroll-Status der Karte „Heute Nacht“ (heuteNachtDaten.kontrollStand).
 */
export function nurKontrolliert(
  b: TagesBilanz,
  aktive: readonly string[],
  ops: ReadonlyArray<{ property_id: string; started_at: string; canceled: boolean; action?: string | null }> | null | undefined,
  jetzt: number,
  tz: string,
): number {
  if (!ops || !b.erledigt) return 0;
  const offen = new Set(b.offeneIds);
  const ziel = new Set(aktive.filter((id) => !offen.has(id)));
  const letzter = new Map<string, { at: number; aktion: string | null }>();
  for (const o of ops) {
    if (o.canceled || !ziel.has(o.property_id)) continue;
    const t = Date.parse(o.started_at);
    if (!Number.isFinite(t) || t > jetzt + 60_000 || !gleicherTag(t, jetzt, tz)) continue;
    const alt = letzter.get(o.property_id);
    if (!alt || alt.at < t) letzter.set(o.property_id, { at: t, aktion: typeof o.action === 'string' ? o.action : null });
  }
  let n = 0;
  for (const x of letzter.values()) if (x.aktion === 'checked_no_action') n++;
  return n;
}

/** „davon 2 nur kontrolliert“ unter dem Fortschritt (wie die App) — n = 0: keine Zeile */
export function kontrolliertZeile(n: number): string | null {
  return n > 0 ? $t('wd.morgenDaten.davonNurKontrolliert', { n }) : null;
}

/** „Unterwegs: M. Huber, K. Maier +1“ / „Gerade niemand unterwegs“ — nur Inhaber/Verwalter eines Teams */
export function teamZeile(b: TagesBilanz, rolle: Rolle, mitglieder: number): string | null {
  if (!istChef(rolle) || mitglieder === 1 || b.quelle !== 'server') return null;
  if (b.unterwegs.length) {
    const n = b.unterwegs.length;
    return $t('wd.morgenDaten.unterwegs', { join: b.unterwegs.slice(0, 3).join(', '), w: n > 3 ? ` +${n - 3}` : '' });
  }
  return mitglieder > 1 ? $t('wd.morgenDaten.geradeNiemandUnterwegs', { '#': mitglieder }) : null;
}

/**
 * Der EINE Knopf im Browser: Mitarbeiter → „Außendienst öffnen“ (dort erfassen sie Einsätze); Inhaber/Verwalter → die
 * offenen Objekte aufklappen (Namen mit Link). Alles erledigt: kein Knopf. Ohne Stand (null) kommen Mitarbeiter trotzdem in
 * den Außendienst, dann ohne Zahl.
 */
export type KnopfArt = 'aussendienst' | 'offene' | null;
export function knopfArt(b: TagesBilanz | null, rolle: Rolle): KnopfArt {
  if (!b) return istChef(rolle) ? null : 'aussendienst';
  if (!b.offen) return null;
  return istChef(rolle) ? 'offene' : 'aussendienst';
}
