// Auftraggeber-Bericht (15.12.2026) im Dashboard: Der Betrieb schaltet je Objekt ein, dass der Auftraggeber nach jedem Tag
// mit Einsatz automatisch den Nachweis per Mail bekommt (eine Sammelmail je Adresse, abends).
// Dieselbe Einstellung wie in der App, dieselben Server-Funktionen und Texte (WinterDex mobile/src/lib/auftraggeberBericht.ts +
// auftraggeberBerichtText.ts). Server: WinterDex supabase/NACHTRAG-AUFTRAGGEBER-BERICHT-2026-12-15.sql (Verwalten nur Inhaber
// und Verwalter, Einschalten nur mit Pro — prüft der Server) + Edge Function „auftraggeber-bericht“ (Versand, Abmelden).
// Mail-Inhalt: auftraggeberMail.ts (wortgleiche Kopie der App-Quelle). Anzeige: AuftraggeberBerichtTeil.tsx in der Karte
// „Kunden-Link“. Getestet in tests/auftraggeber-bericht-karte.test.mjs.

import type { SupabaseClient } from '@supabase/supabase-js';
import { zeitTeile, type BerichtDaten, type BerichtEinsatz, type BerichtGps } from './auftraggeberMail';
import { utcVersatzMin } from './nachweisZeit';
import { rechtsUrl } from '../lib/rechtsUrl';
import type { Operation } from './types';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type BerichtStatus = 'aktiv' | 'abgemeldet' | 'ruecklauf' | 'beschwerde';

/** Antwort von auftraggeber_bericht_stand / _setzen / _antwort. */
export interface BerichtStand {
  email: string | null;
  an: boolean;
  ab: string | null;
  status: BerichtStatus | null;
  statusAt: string | null;
  ruecklaufN: number;
  letzteMailAt: string | null;
  mails: number;
  /** weitere eingeschaltete Objekte mit derselben Adresse (→ eine gemeinsame Mail) */
  weitereObjekte: number;
  /** erste Mailadresse aus „Kontakt“ des Objekts */
  vorschlag: string | null;
  auftraggeber: string | null;
  /** Antworten des Auftraggebers gehen an … (eigene Einstellung oder Inhaber-Adresse) */
  antwortAn: string | null;
  antwortAnEigen: boolean;
  link: boolean;
  linkAbgelaufen: boolean;
}

/** Höchstens so oft darf der Betrieb eine Adresse nach Rücklauf wieder freigeben (Server: 3). */
export const MAX_RUECKLAUF = 3;
/** Wann die Mail kommt: „abends“, keine feste Uhrzeit (wie die App) — Server: pg_cron 17:00/17:30 UTC = 18 Uhr MEZ, 19 Uhr Sommerzeit, je Land 17–20 Uhr. */
const $MAIL_UHRZEIT = () => $t('wd.auftraggeberBericht.mailUhrzeit');
export let MAIL_UHRZEIT = $MAIL_UHRZEIT();
$modulText(() => (MAIL_UHRZEIT = $MAIL_UHRZEIT()));
// Absender der Mail („{Betrieb} über WinterDex“ <support@dexware.app>): absenderAnzeige() in auftraggeberMail.ts — dieselbe
// Funktion setzt die Edge Function, damit die Vorschau genau den Absender zeigt.
/** Platzhalter in der Vorschau (die echte Mail hat die Adressen mit Schlüssel) */
export const VORSCHAU_LINK = 'https://dashboard.dexware.app/nachweis#…';
export const VORSCHAU_ABMELDEN = 'https://dashboard.dexware.app/abmelden#…';
/** Datenschutz-Abschnitt zur Mail auf Deutsch (die Vorschau nimmt rechtsUrl in der Berichtssprache — Deutsch = diese Adresse) */
export const DATENSCHUTZ_URL = 'https://winterdex.dexware.app/datenschutz.html#auftraggeber-bericht';

const str = (x: unknown) => (typeof x === 'string' && x ? x : null);
const zahl = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

/** Server-JSON → BerichtStand (kaputt/leer → ausgeschaltet ohne Adresse). */
export function berichtStandLesen(raw: unknown): BerichtStand {
  const r = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const st = r.status;
  return {
    email: str(r.email),
    an: r.an === true,
    ab: str(r.ab),
    status: st === 'aktiv' || st === 'abgemeldet' || st === 'ruecklauf' || st === 'beschwerde' ? st : null,
    statusAt: str(r.status_at),
    ruecklaufN: zahl(r.ruecklauf_n),
    letzteMailAt: str(r.letzte_mail_at),
    mails: zahl(r.mails),
    weitereObjekte: zahl(r.weitere_objekte),
    vorschlag: str(r.vorschlag),
    auftraggeber: str(r.auftraggeber),
    antwortAn: str(r.antwort_an),
    antwortAnEigen: r.antwort_an_eigen === true,
    link: r.link === true,
    linkAbgelaufen: r.link_abgelaufen === true,
  };
}

/** Wie der Server: klein, ohne Leerzeichen; null = keine gültige Adresse (nur ASCII, Punkt-Regeln). */
export function adresseNormal(eingabe: string | null | undefined): string | null {
  const a = (eingabe ?? '').trim().toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z0-9-]{2,}$/.test(a)) return null;
  if (/\.\.|^\.|\.@|@-|-\./.test(a)) return null;
  return a.length <= 254 ? a : null;
}

/** Zustand als Satz für den Betrieb (Du-Form) + Ton der Plakette — wortgleich mit der App. */
export function zustandText(s: BerichtStand): { text: string; ton: 'green' | 'amber' | 'muted' } {
  if (!s.email || !s.an) return { text: $t('wd.auftraggeberBericht.ausDeinAuftraggeberBekommt'), ton: 'muted' };
  switch (s.status) {
    case 'abgemeldet':
      return { text: $t('wd.auftraggeberBericht.deinAuftraggeberHatDie'), ton: 'amber' };
    case 'beschwerde':
      return { text: $t('wd.auftraggeberBericht.derEmpfaengerHatEine'), ton: 'amber' };
    case 'ruecklauf':
      return {
        text:
          s.ruecklaufN >= MAX_RUECKLAUF
            ? $t('wd.auftraggeberBericht.dieMailsKommenAn')
            : $t('wd.auftraggeberBericht.dieLetzteMailIst'),
        ton: 'amber',
      };
    default:
      if (s.linkAbgelaufen) return { text: $t('wd.auftraggeberBericht.pausiertDerKundenLink'), ton: 'amber' };
      // ohne Kunden-Link (widerrufen) verschickt der Server nichts (die Mail verlinkt die Nachweis-Seite)
      if (!s.link) return { text: $t('wd.auftraggeberBericht.pausiertDerKundenLink2'), ton: 'amber' };
      return { text: $t('wd.auftraggeberBericht.aktivNachJedemTag', { MAIL_UHRZEIT }), ton: 'green' };
  }
}

/** Plakette neben dem Zustand: „Aus“ · „Aktiv“ · „Abbestellt“ · „Gestoppt“ (wie die App). */
export function plakette(s: BerichtStand): { text: string; ton: 'green' | 'amber' | 'muted' } {
  const z = zustandText(s);
  if (!s.email || !s.an) return { text: $t('wd.auftraggeberBericht.aus'), ton: 'muted' };
  if (z.ton === 'green') return { text: $t('wd.auftraggeberBericht.aktiv'), ton: 'green' };
  return { text: s.status === 'abgemeldet' || s.status === 'beschwerde' ? $t('wd.auftraggeberBericht.abbestellt') : $t('wd.auftraggeberBericht.gestoppt'), ton: z.ton };
}

const zwei = (n: number) => String(n).padStart(2, '0');

/** „Bisher 12 Mails · zuletzt 15.12.2026, 18:02 Uhr“ in Ortszeit des Betriebs (leer, wenn noch keine Mail ging). */
export function mailZeile(s: Pick<BerichtStand, 'mails' | 'letzteMailAt'>, zone?: string | null): string {
  if (!s.mails || !s.letzteMailAt) return '';
  const x = zeitTeile(s.letzteMailAt, zone);
  if (!x) return '';
  return $t('wd.auftraggeberBericht.bisherZuletztUhr', { w: s.mails === 1 ? $t('wd.auftraggeberBericht.t1Mail') : $t('wd.auftraggeberBericht.mails', { mails: s.mails, '#': s.mails }), zwei: zwei(x.t), zwei2: zwei(x.m), j: x.j, zwei3: zwei(x.h), zwei4: zwei(x.min) });
}

/** Rückfrage vor dem Einschalten (Titel + Text wie der Dialog der App). */
export function einschaltFrage(adresse: string, objektName: string): string {
  return (
    $t('wd.auftraggeberBericht.nachweisAutomatischSchickenAb', { adresse, MAIL_UHRZEIT }) +
    $t('wd.auftraggeberBericht.fruehereEinsaetzeWerdenNicht', { w: objektName.trim() || $t('wd.auftraggeberBericht.diesesObjekt') }) +
    $t('wd.auftraggeberBericht.bitteNurEinschaltenWenn')
  );
}

const $TEXT_ADRESSE_AUFTRAGGEBER = () => $t('wd.auftraggeberBericht.bitteDieMailadresseDeines');
export let TEXT_ADRESSE_AUFTRAGGEBER = $TEXT_ADRESSE_AUFTRAGGEBER();
$modulText(() => (TEXT_ADRESSE_AUFTRAGGEBER = $TEXT_ADRESSE_AUFTRAGGEBER()));
const $TEXT_ADRESSE = () => $t('wd.auftraggeberBericht.bitteEineGueltigeMailadresse');
export let TEXT_ADRESSE = $TEXT_ADRESSE();
$modulText(() => (TEXT_ADRESSE = $TEXT_ADRESSE()));
const $TEXT_ADRESSE_ANTWORT = () => $t('wd.auftraggeberBericht.bitteEineGueltigeMailadresse2');
export let TEXT_ADRESSE_ANTWORT = $TEXT_ADRESSE_ANTWORT();
$modulText(() => (TEXT_ADRESSE_ANTWORT = $TEXT_ADRESSE_ANTWORT()));

// ---------------------------------------------------------------------------------------------------- Fehler
export type BerichtFehlerArt = 'pro' | 'freischaltung' | 'rolle' | 'adresse' | 'link_abgelaufen' | 'abgemeldet' | 'ruecklauf' | 'objekt' | 'sonst';

const $TEXT_BERICHT_PRO = () => $t('wd.auftraggeberBericht.denNachweisAutomatischPer');
export let TEXT_BERICHT_PRO = $TEXT_BERICHT_PRO();
$modulText(() => (TEXT_BERICHT_PRO = $TEXT_BERICHT_PRO()));
const $TEXT_BERICHT_FREISCHALTUNG = () => $t('wd.auftraggeberBericht.derNachweisPerMail');
export let TEXT_BERICHT_FREISCHALTUNG = $TEXT_BERICHT_FREISCHALTUNG();
$modulText(() => (TEXT_BERICHT_FREISCHALTUNG = $TEXT_BERICHT_FREISCHALTUNG()));
const $TEXT_BERICHT_ROLLE = () => $t('wd.auftraggeberBericht.denNachweisPerMail');
export let TEXT_BERICHT_ROLLE = $TEXT_BERICHT_ROLLE();
$modulText(() => (TEXT_BERICHT_ROLLE = $TEXT_BERICHT_ROLLE()));

interface DbFehler {
  message?: string;
  code?: string;
  hint?: string | null;
}

export function berichtFehlerArt(e: unknown): BerichtFehlerArt {
  if (e instanceof BerichtFehler) return e.art;
  const err = (typeof e === 'object' && e !== null ? e : {}) as DbFehler;
  const hint = typeof err.hint === 'string' ? err.hint : '';
  const code = typeof err.code === 'string' ? err.code : '';
  const t = typeof err.message === 'string' ? err.message : String(e ?? '');
  if (hint === 'bericht_pro' || /^Den Nachweis automatisch per Mail gibt e/.test(t)) return 'pro';
  if (code === 'PGRST202' || code === '42883' || /could not find the function|function .*auftraggeber_bericht.* does not exist/i.test(t)) return 'freischaltung';
  if (hint === 'kunden_link_rolle') return 'rolle';
  if (hint === 'kunden_link_objekt') return 'objekt';
  if (hint === 'bericht_adresse') return 'adresse';
  if (hint === 'bericht_link_abgelaufen') return 'link_abgelaufen';
  if (hint === 'bericht_abgemeldet') return 'abgemeldet';
  if (hint === 'bericht_ruecklauf') return 'ruecklauf';
  return 'sonst';
}

/** Fehler mit Art (Anzeige: Pro-Hinweis statt rotem Kasten, „wird freigeschaltet“ statt Fehler). */
export class BerichtFehler extends Error {
  art: BerichtFehlerArt;
  constructor(art: BerichtFehlerArt, message: string) {
    super(message);
    this.art = art;
  }
}

/** Server-/Netzfehler → BerichtFehler mit verständlichem Satz (Server-Meldungen mit Hinweis sind schon Deutsch). */
export function berichtFehler(e: unknown): BerichtFehler {
  if (e instanceof BerichtFehler) return e;
  const art = berichtFehlerArt(e);
  const roh = (typeof e === 'object' && e !== null && typeof (e as DbFehler).message === 'string' ? (e as DbFehler).message! : String(e ?? '')).trim();
  const text =
    art === 'pro' ? TEXT_BERICHT_PRO
    : art === 'freischaltung' ? TEXT_BERICHT_FREISCHALTUNG
    : art === 'rolle' ? TEXT_BERICHT_ROLLE
    : (art === 'sonst' || art === 'objekt') && /fetch|network|Failed to|timeout|Zeitüberschreitung/i.test(roh) ? $t('wd.auftraggeberBericht.keineVerbindungZumServer')
    : roh || $t('wd.auftraggeberBericht.unbekannterFehler');
  return new BerichtFehler(art, text);
}

// ---------------------------------------------------------------------------------------------------- Server
async function rpc(sb: SupabaseClient, name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw berichtFehler(error);
  return data;
}

/** Einstellung des Objekts (Adresse, an/aus, Zustand der Adresse, Vorschlag aus „Kontakt“). */
export async function berichtStand(sb: SupabaseClient, propertyId: string): Promise<BerichtStand> {
  return berichtStandLesen(await rpc(sb, 'auftraggeber_bericht_stand', { p_property: propertyId }));
}

/**
 * Adresse + an/aus speichern. Einschalten nur mit Pro (Server), erzeugt den Kunden-Link, falls es keinen gibt.
 * erneut = Adresse nach Rücklauf wieder freigeben (höchstens 3×).
 */
export async function berichtSetzen(sb: SupabaseClient, propertyId: string, email: string, an: boolean, erneut = false): Promise<BerichtStand> {
  return berichtStandLesen(await rpc(sb, 'auftraggeber_bericht_setzen', { p_property: propertyId, p_email: email, p_an: an, p_erneut: erneut }));
}

/** Antworten des Auftraggebers gehen an … (gilt für den ganzen Betrieb; leer = Adresse des Inhabers). */
export async function berichtAntwortAn(sb: SupabaseClient, propertyId: string, antwortAn: string): Promise<BerichtStand> {
  return berichtStandLesen(await rpc(sb, 'auftraggeber_bericht_antwort', { p_property: propertyId, p_antwort_an: antwortAn }));
}

/** Fotozahl je Einsatz (nur für die Vorschau; ohne Antwort → leer, die Vorschau nennt dann keine Fotos). */
export async function fotoZahlen(sb: SupabaseClient, ids: readonly string[]): Promise<Record<string, number>> {
  if (!ids.length) return {};
  const { data, error } = await sb.from('operation').select('id, photo_count').in('id', [...ids]);
  if (error || !Array.isArray(data)) return {};
  const aus: Record<string, number> = {};
  for (const r of data as { id?: unknown; photo_count?: unknown }[]) if (typeof r.id === 'string') aus[r.id] = zahl(r.photo_count);
  return aus;
}

/** Alle Server-Aufrufe als ein Objekt — die Karte bekommt es hinein (Vorschau-Seite ersetzt es durch Beispieldaten). */
export interface BerichtApi {
  stand(propertyId: string): Promise<BerichtStand>;
  setzen(propertyId: string, email: string, an: boolean, erneut: boolean): Promise<BerichtStand>;
  antwortAn(propertyId: string, antwortAn: string): Promise<BerichtStand>;
  fotos(ids: readonly string[]): Promise<Record<string, number>>;
}

export function berichtApi(sb: SupabaseClient): BerichtApi {
  return {
    stand: (id) => berichtStand(sb, id),
    setzen: (id, email, an, erneut) => berichtSetzen(sb, id, email, an, erneut),
    antwortAn: (id, a) => berichtAntwortAn(sb, id, a),
    fotos: (ids) => fotoZahlen(sb, ids),
  };
}

// ---------------------------------------------------------------------------------------------------- Vorschau
/** Was die Vorschau von einem Einsatz braucht (Operation aus types.ts passt). */
export type VorschauEinsatz = Pick<Operation, 'id' | 'started_at' | 'ended_at' | 'action' | 'grit_material' | 'grit_amount' | 'lat' | 'gps_accuracy_m' | 'canceled' | 'weather'> &
  Partial<
    Pick<Operation, 'end_lat' | 'end_accuracy_m' | 'gps_mocked' | 'end_mocked' | 'distance_m' | 'end_distance_m' | 'received_at' | 'entry_hash' | 'nachgetragen' | 'ausfuehrung' | 'zustand'>
  >;

/** GPS-Zustand wie der Server (≤ 100 m bzw. 2× Genauigkeit, nur bei höchstens ±100 m, kein Fake-GPS, Beginn ODER Ende). */
export function gpsZustand(o: VorschauEinsatz): BerichtGps {
  if (o.lat == null && o.end_lat == null) return 'ohne';
  const nah = (d: number | null | undefined, gen: number | null | undefined) =>
    d != null && (gen ?? 0) <= 100 && d <= Math.max(100, 2 * (gen ?? 0));
  if (
    (o.lat != null && o.gps_mocked !== true && nah(o.distance_m, o.gps_accuracy_m)) ||
    (o.end_lat != null && o.end_mocked !== true && nah(o.end_distance_m, o.end_accuracy_m))
  )
    return 'vor_ort';
  return 'gps';
}

/** Kalendertag (JJJJ-MM-TT) eines Zeitpunkts in der Zone des Betriebs; null bei ungültigem Zeitpunkt. */
export function tagInZone(iso: string, zone: string): string | null {
  const x = zeitTeile(iso, zone);
  return x ? `${x.j}-${zwei(x.m)}-${zwei(x.t)}` : null;
}

/** Wandzeit (Tag + Uhrzeit) in der Zone → Zeitpunkt (ISO). */
function wandzeit(tag: string, h: number, min: number, zone: string): string {
  const [j, m, t] = tag.split('-').map(Number);
  const alsUtc = Date.UTC(j, m - 1, t, h, min);
  const v = utcVersatzMin(zone, alsUtc);
  return new Date(alsUtc - (Number.isFinite(v) ? v : 60) * 60e3).toISOString();
}

/**
 * Vorschau-Daten: die Einsätze des LETZTEN Tages (Ortszeit des Betriebs) mit nicht stornierten Einsätzen dieses Objekts — so
 * sähe die Mail an diesem Abend aus. Ohne solche Einsätze ein Beispiel-Einsatz (beispiel = true). Namen nie (wie die App).
 * ids = die Einsätze des gezeigten Tages (für die Fotozahl).
 */
export function vorschauDaten(o: {
  betrieb: string;
  objekt: string;
  adresse?: string | null;
  zone: string;
  ops: readonly VorschauEinsatz[];
  fotos?: Readonly<Record<string, number>>;
  jetzt?: Date;
  /** Berichtssprache des Betriebs (berichtsSpracheVon, wie am Server betrieb_sprache): Mail in dieser Sprache; leer oder 'de' =
   *  Deutsch wie bisher */
  sprache?: string | null;
}): { daten: BerichtDaten; beispiel: boolean; tag: string; ids: string[] } {
  // Sprache der Mail (null = Deutsch wie bisher)
  const s = o.sprache && o.sprache !== 'de' ? o.sprache : null;
  const echte = o.ops.filter((e) => !e.canceled && tagInZone(e.started_at, o.zone));
  let liste: BerichtEinsatz[];
  let tag: string;
  let beispiel = false;
  if (echte.length) {
    tag = echte.map((e) => tagInZone(e.started_at, o.zone)!).sort().at(-1)!;
    liste = echte
      .filter((e) => tagInZone(e.started_at, o.zone) === tag)
      .map((e) => ({
        id: e.id,
        beginn: e.started_at,
        ende: e.ended_at ?? null,
        massnahme: e.action,
        streumittel: e.grit_material ?? null,
        menge: e.grit_amount ?? null,
        ausfuehrung: e.ausfuehrung ?? null,
        zustand: e.zustand ?? null,
        gps: gpsZustand(e),
        nachgetragen: e.nachgetragen ?? false,
        eingang: e.received_at ?? null,
        pruefcode: e.entry_hash ? e.entry_hash.slice(0, 12) : null,
        fotos: o.fotos?.[e.id] ?? null,
        wetter: e.weather
          ? { temp_c: e.weather.temp_c ?? null, snowfall_cm: e.weather.snowfall_cm ?? null, precip_mm: e.weather.precip_mm ?? null, wind_kmh: e.weather.wind_kmh ?? null }
          : null,
      }));
  } else {
    beispiel = true;
    tag = tagInZone((o.jetzt ?? new Date()).toISOString(), o.zone) ?? '2026-12-15';
    const beginn = wandzeit(tag, 5, 12, o.zone);
    liste = [
      {
        id: 'beispiel',
        beginn,
        ende: new Date(Date.parse(beginn) + 26 * 60e3).toISOString(),
        massnahme: 'cleared_gritted',
        streumittel: 'Splitt',
        // Beispiel-Eingabe des Betriebs (Freitext) in der Sprache der Mail, wie die App
        menge: s ? (s === 'en' ? 'approx. 10 kg' : '10 kg') : 'ca. 10 kg',
        gps: 'vor_ort',
        pruefcode: '3f9a1c0be47d',
        fotos: 2,
        wetter: { temp_c: -2.5, snowfall_cm: 1.5 },
      },
    ];
  }
  return {
    beispiel,
    tag,
    ids: beispiel ? [] : liste.map((e) => e.id),
    daten: {
      betrieb: { name: o.betrieb },
      zone: o.zone,
      // ohne Namen setzt berichtModell den Ersatznamen in der Sprache der Mail („Objekt“, „Property“ …) — wie die App
      objekte: [{ name: o.objekt || '', adresse: o.adresse ?? null, link: VORSCHAU_LINK, einsaetze: liste }],
      abmeldenUrl: VORSCHAU_ABMELDEN,
      datenschutzUrl: rechtsUrl('datenschutz', s, 'auftraggeber-bericht'),
      ...(s ? { sprache: s } : {}),
    },
  };
}
