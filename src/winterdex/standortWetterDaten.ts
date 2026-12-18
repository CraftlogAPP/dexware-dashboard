// Wetter ohne Objekt im Dashboard und im Außendienst (Alex 11.12.2026 nach dem Anruf einer Gemeinde ohne Objekte: „Manche
// brauchen ja kein Objekt. Der Wetter-Guide muss immer schon da sein, auch wenn kein Objekt angelegt ist.“) — Gegenstück
// zur App (WinterDex mobile/src/lib/standortWetter.ts, gleiche Regeln und Sätze).
//
// Die Karte „Heute Nacht“ rechnet der Server für die Warn-Orte des Betriebs (Objekte, Strecken, Gebiet der Fahrten). Kennt er
// noch KEINEN Ort (neues Konto; oder der erste Wetter-Lauf nach dem ersten Objekt steht aus), zeigt die Seite an ihrer Stelle
// das Wetter am Standort dieses Geräts:
//  - automatisch NUR, wenn der Browser die Ortung für die Seite schon erlaubt hat — beim Öffnen nie eine Browser-Frage; sonst
//    ein ruhiger Knopf „Wetter für meinen Standort anzeigen“, der erst beim Klick fragt (keine neue Pflicht),
//  - EINE ungefähre Ortung (keine hohe Genauigkeit, gemerkte Position bis 30 Min. ist recht), auf ~1 km gerundet an den eigenen
//    Wetter-Dienst: dieselben Abrufe wie die App (/weather/risk „heute“, /weather/snapshot). Am Server wird nichts gespeichert,
//  - Ergebnis 30 Min. im Browser gemerkt, ohne Netz bis 12 Std. mit „Stand …“.
// Reine Rechnung + Laden mit übergebener Umgebung (Browser-Teile austauschbar) — getestet in tests/standort-wetter.test.mjs.
import { inSaison, ortsTeile, type HeuteNacht } from './heuteNachtDaten';
import { auslandVermerke, momentQuelleKurz } from './wetterQuelle';
import { schneeWert, tempWert, usMasse } from '../lib/masse.ts';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const STANDORT_FRISCH_MS = 30 * 60_000;
export const STANDORT_ALT_MS = 12 * 60 * 60_000;
export const NEU_AB_M = 5000;
/** Ohne Klick: höchstens so lange auf eine Position warten; nach dem Klick länger (Browser-Frage beantworten). */
export const ORTUNG_ZEITGRENZE_MS = 12_000;
export const ORTUNG_ZEITGRENZE_FRAGE_MS = 45_000;
const SPEICHER = 'winterdex.standortWetter.v1';

const $STANDORT_TITEL = () => $t('wd.standortWetterDaten.wetterAnDeinemStandort');
export let STANDORT_TITEL = $STANDORT_TITEL();
$modulText(() => (STANDORT_TITEL = $STANDORT_TITEL()));
const $STANDORT_FRAGE = () => $t('wd.standortWetterDaten.zeigtGlaetteUndTemperatur');
export let STANDORT_FRAGE = $STANDORT_FRAGE();
$modulText(() => (STANDORT_FRAGE = $STANDORT_FRAGE()));
const $STANDORT_KNOPF = () => $t('wd.standortWetterDaten.wetterFuerMeinenStandort');
export let STANDORT_KNOPF = $STANDORT_KNOPF();
$modulText(() => (STANDORT_KNOPF = $STANDORT_KNOPF()));
const $STANDORT_VERWEIGERT = () => $t('wd.standortWetterDaten.dieOrtungIstFuer');
export let STANDORT_VERWEIGERT = $STANDORT_VERWEIGERT();
$modulText(() => (STANDORT_VERWEIGERT = $STANDORT_VERWEIGERT()));
const $STANDORT_NICHT_DA = () => $t('wd.standortWetterDaten.dieserBrowserKannDen');
export let STANDORT_NICHT_DA = $STANDORT_NICHT_DA();
$modulText(() => (STANDORT_NICHT_DA = $STANDORT_NICHT_DA()));
const $STANDORT_KEINE_POSITION = () => $t('wd.standortWetterDaten.deinStandortLiessSich');
export let STANDORT_KEINE_POSITION = $STANDORT_KEINE_POSITION();
$modulText(() => (STANDORT_KEINE_POSITION = $STANDORT_KEINE_POSITION()));
const $STANDORT_FEHLER = () => $t('wd.standortWetterDaten.wetterGeradeNichtAbrufbar');
export let STANDORT_FEHLER = $STANDORT_FEHLER();
$modulText(() => (STANDORT_FEHLER = $STANDORT_FEHLER()));

/** Glätte heute (/weather/risk, wie die App) */
export interface StandortRisiko {
  risk: boolean;
  reason?: string | null;
  min_c?: number | null;
  snow_cm?: number | null;
}
/** Wetter jetzt (/weather/snapshot) — nur die Felder, die hier gebraucht werden */
export interface StandortMoment {
  temp_c?: number | null;
  today_min_c?: number | null;
  source?: unknown;
  quelle_text?: string | null;
}
export interface StandortWetterDaten {
  at: number;
  lat: number;
  lng: number;
  risk: StandortRisiko | null;
  moment: StandortMoment | null;
}
export type StandortWetterStand =
  | { art: 'aus' } //            Wetter-Dienst nicht eingerichtet (Beispieldaten) → nichts zeigen
  | { art: 'frage' } //          noch nicht erlaubt → Knopf
  | { art: 'verweigert' } //     im Browser gesperrt
  | { art: 'nicht_da' } //       Browser ohne Ortung (oder ohne https)
  | { art: 'keine_position' }
  | { art: 'daten'; d: StandortWetterDaten; alt: boolean }
  | { art: 'fehler' };

/**
 * Statt der Karte das Wetter am Standort? Nur mit Freigabe (karte_live), nur ohne jeden Warn-Ort, nur in der Saison
 * (1.10.–30.4.) — und nicht, wenn Inhaber/Verwalter schon den Hinweis „Standort im Objekt eintragen“ sehen (nie zwei Kästchen).
 */
export function standortErsatz(d: Pick<HeuteNacht, 'karte_live' | 'gebiet' | 'ohne_standort_n'> | null, jetzt: number, tz: string, darfObjekte: boolean): boolean {
  if (!d || !d.karte_live) return false;
  if (d.gebiet.zellen > 0) return false;
  if (darfObjekte && d.ohne_standort_n > 0) return false;
  return inSaison(jetzt, tz);
}

export const runden = (x: number): number => Math.round(x * 100) / 100;
const rad = (g: number) => (g * Math.PI) / 180;
export function abstandM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const zahl = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const gradText = (v: number) => {
  const r = Math.round(tempWert(v));
  return `${r === 0 ? 0 : r} ${usMasse() ? '°F' : '°C'}`.replace('-', '−');
};
const cmText = (v: number) => (Math.round(schneeWert(v) * 10) / 10).toLocaleString($gebiet('de-DE'), { maximumFractionDigits: 1, useGrouping: false });

export interface StandortAnzeige {
  ampel: 0 | 1 | null;
  wort: string;
  grund: string | null;
  werte: string | null;
  zustand: string | null;
  fuss: string;
}

/**
 * Was die Karte aus einem Ergebnis zeigt (gleich wie die App; Uhrzeit in der Zeitzone des Betriebs). saetze = fertige deutsche
 * Sätze des Wetter-Dienstes (Grund, Quellen-Text) zeigen — im Ausland in nicht-deutscher Oberfläche nicht (wetterFaehig.ts
 * serverSaetzeZeigen, 18.12.2026); die Quelle nennt dann das Dashboard selbst.
 */
export function standortAnzeige(d: StandortWetterDaten, alt: boolean, tz: string, saetze = true): StandortAnzeige {
  const r = d.risk;
  const ampel: 0 | 1 | null = r ? (r.risk ? 1 : 0) : null;
  const wort = ampel === 1 ? $t('wd.standortWetterDaten.glaetteMoeglich') : ampel === 0 ? $t('wd.standortWetterDaten.glaetteUnwahrscheinlich', { '#': ampel }) : $t('wd.standortWetterDaten.glaetteUnbekannt', { '#': ampel });
  const grund = saetze && r?.risk && r.reason ? r.reason.trim() : null;
  const jetzt = zahl(d.moment?.temp_c);
  const tief = zahl(r?.min_c) ?? zahl(d.moment?.today_min_c);
  const schnee = zahl(r?.snow_cm);
  const werte = [
    jetzt != null ? $t('wd.standortWetterDaten.jetzt', { gradText: gradText(jetzt) }) : null,
    tief != null ? $t('wd.standortWetterDaten.tiefstwertHeute', { gradText: gradText(tief) }) : null,
    schnee != null && schnee >= 0.2 ? $t('wd.standortWetterDaten.neuschneeCaCm', { cmText: cmText(schnee) }) : null,
  ].filter(Boolean);
  const kurz = momentQuelleKurz(d.moment);
  const quelle = auslandVermerke(d.moment)?.join(' · ') || (saetze ? d.moment?.quelle_text?.trim() : null) || (kurz ? $t('wd.standortWetterDaten.wetterdaten', { kurz }) : null);
  const { h, mi } = ortsTeile(d.at, tz);
  return {
    ampel,
    wort,
    grund,
    werte: werte.length ? werte.join(' · ') : null,
    zustand: alt ? $t('wd.standortWetterDaten.standOhneVerbindung', { padStart: String(h).padStart(2, '0'), padStart2: String(mi).padStart(2, '0') }) : null,
    fuss: [$t('wd.standortWetterDaten.heuteUngefaehrerStandort'), quelle, $t('wd.standortWetterDaten.ohneGewaehr')].filter(Boolean).join(' · '),
  };
}

// ------------------------------------------------------------------------------------------------ Laden (Browser + Netz)

export interface StandortUmgebung {
  cfg: { url: string; token: string } | undefined;
  /** navigator.geolocation (fehlt ohne https/Unterstützung) */
  geo: Pick<Geolocation, 'getCurrentPosition'> | undefined;
  /** Erlaubnis ohne zu fragen (Permissions-API); null = Browser sagt es nicht */
  erlaubnis: () => Promise<'granted' | 'denied' | 'prompt' | null>;
  speicher: Pick<Storage, 'getItem' | 'setItem'> | null;
  abruf: typeof fetch;
}

/** Die echte Umgebung im Browser. */
export function browserUmgebung(cfg: { url: string; token: string } | undefined): StandortUmgebung {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  return {
    cfg,
    geo: nav && 'geolocation' in nav && (typeof window === 'undefined' || window.isSecureContext !== false) ? nav.geolocation : undefined,
    erlaubnis: async () => {
      try {
        const p = await nav?.permissions?.query({ name: 'geolocation' as PermissionName });
        return p ? (p.state as 'granted' | 'denied' | 'prompt') : null;
      } catch {
        return null;
      }
    },
    speicher: (() => {
      try {
        return typeof localStorage !== 'undefined' ? localStorage : null;
      } catch {
        return null;
      }
    })(),
    abruf: (...a) => fetch(...a),
  };
}

function lese(raw: string | null): StandortWetterDaten | null {
  if (!raw) return null;
  try {
    const x = JSON.parse(raw) as Partial<StandortWetterDaten> | null;
    if (!x || zahl(x.at) == null || zahl(x.lat) == null || zahl(x.lng) == null) return null;
    return { at: x.at!, lat: x.lat!, lng: x.lng!, risk: x.risk ?? null, moment: x.moment ?? null };
  } catch {
    return null;
  }
}

/** EINE ungefähre Position; 'verweigert' = Browser lehnt ab; null = keine bekommen. */
function position(geo: Pick<Geolocation, 'getCurrentPosition'>, grenzeMs: number): Promise<{ lat: number; lng: number } | 'verweigert' | null> {
  return new Promise((fertig) => {
    let offen = true;
    const ende = (v: { lat: number; lng: number } | 'verweigert' | null) => {
      if (!offen) return;
      offen = false;
      clearTimeout(uhr);
      fertig(v);
    };
    const uhr = setTimeout(() => ende(null), grenzeMs);
    try {
      geo.getCurrentPosition(
        (p) => ende({ lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) => ende(e?.code === 1 ? 'verweigert' : null),
        { enableHighAccuracy: false, maximumAge: STANDORT_FRISCH_MS, timeout: Math.min(grenzeMs, 15_000) },
      );
    } catch {
      ende(null);
    }
  });
}

async function post<T>(u: StandortUmgebung, pfad: string, body: unknown): Promise<T | null> {
  if (!u.cfg?.url || !u.cfg.token) return null;
  const ctl = new AbortController();
  const uhr = setTimeout(() => ctl.abort(), 12_000);
  try {
    const res = await u.abruf(`${u.cfg.url.replace(/\/+$/, '')}${pfad}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${u.cfg.token}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    return ((await res.json().catch(() => null)) as T | null) ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(uhr);
  }
}

/**
 * Wetter am Standort. fragen = vom Knopf (darf die Browser-Frage zeigen); sonst nur mit schon erteilter Erlaubnis.
 * frisch = Gemerktes nicht nehmen („Erneut versuchen“).
 */
export async function ladeStandortWetter(u: StandortUmgebung, opts: { fragen?: boolean; frisch?: boolean } = {}, jetzt: number = Date.now()): Promise<StandortWetterStand> {
  if (!u.cfg?.url || !u.cfg.token) return { art: 'aus' };
  if (!u.geo) return { art: 'nicht_da' };
  const e = await u.erlaubnis().catch(() => null);
  if (e === 'denied') return { art: 'verweigert' };
  if (e !== 'granted' && !opts.fragen) return { art: 'frage' };
  let alt: StandortWetterDaten | null = null;
  try {
    alt = lese(u.speicher?.getItem(SPEICHER) ?? null);
  } catch {
    alt = null;
  }
  const altNutzbar = alt && jetzt - alt.at >= 0 && jetzt - alt.at < STANDORT_ALT_MS ? alt : null;
  const pos = await position(u.geo, opts.fragen ? ORTUNG_ZEITGRENZE_FRAGE_MS : ORTUNG_ZEITGRENZE_MS);
  if (pos === 'verweigert') return { art: 'verweigert' };
  if (!pos) {
    if (altNutzbar) return { art: 'daten', d: altNutzbar, alt: jetzt - altNutzbar.at >= STANDORT_FRISCH_MS };
    return { art: 'keine_position' };
  }
  const lat = runden(pos.lat);
  const lng = runden(pos.lng);
  if (!opts.frisch && altNutzbar && jetzt - altNutzbar.at < STANDORT_FRISCH_MS && abstandM(altNutzbar, { lat, lng }) < NEU_AB_M)
    return { art: 'daten', d: altNutzbar, alt: false };
  const [r, m] = await Promise.all([
    post<{ risks?: StandortRisiko[] }>(u, '/weather/risk', { points: [{ lat, lng }] }),
    post<{ weather?: StandortMoment }>(u, '/weather/snapshot', { lat, lng, quellen: 1 }),
  ]);
  const risk = Array.isArray(r?.risks) && r!.risks!.length === 1 && r!.risks![0] && typeof r!.risks![0].risk === 'boolean' ? r!.risks![0] : null;
  const moment = m?.weather && typeof m.weather === 'object' ? m.weather : null;
  if (!risk && !moment) return altNutzbar ? { art: 'daten', d: altNutzbar, alt: true } : { art: 'fehler' };
  const d: StandortWetterDaten = { at: jetzt, lat, lng, risk, moment };
  try {
    u.speicher?.setItem(SPEICHER, JSON.stringify(d));
  } catch {
    /* Speicher voll/gesperrt — nur Komfort */
  }
  return { art: 'daten', d, alt: false };
}
