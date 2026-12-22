// Kunden-Link (02.12.2026): Der Betrieb gibt seinem Auftraggeber (Hausverwaltung, Eigentümer, Gemeinde) je Objekt einen
// geheimen Link. Der Auftraggeber sieht unter https://dashboard.dexware.app/nachweis#<Schlüssel> ohne Konto die
// dokumentierten Einsätze dieses Objekts und speichert den Nachweis als PDF (Seite src/kunden/NachweisSeite.tsx).
// Der Schlüssel steht hinter „#“: Browser schicken diesen Teil nie an einen Server (kein Log, kein Referrer).
// Server: WinterDex supabase/NACHTRAG-KUNDEN-LINK-2026-12-02.sql (Verwalten nur Inhaber/Verwalter, erzeugen nur mit Pro)
// + Edge Function „kunden-link“ (einziger Weg zum Abruf ohne Konto). Texte wortgleich mit der App
// (WinterDex mobile/src/lib/kundenLinkText.ts). Getestet in tests/kunden-link.test.mjs.

import type { SupabaseClient } from '@supabase/supabase-js';
import { $gebiet, $sprache, $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const KUNDEN_LINK_BASIS = 'https://dashboard.dexware.app/nachweis';

export type KundenLinkNamen = 'aus' | 'kuerzel' | 'name';

export interface KundenLink {
  propertyId: string;
  token: string;
  namen: KundenLinkNamen;
  /** JJJJ-MM-TT (einschließlich, Ortszeit des Betriebs) oder null = ohne Ablauf */
  gueltigBis: string | null;
  erstelltAt: string;
  abrufe: number;
  zuletztAbgerufenAt: string | null;
  abgelaufen: boolean;
}

/** Eintrag der Übersicht (kunden_link_liste) — mit Objektname. */
export interface KundenLinkZeile extends KundenLink {
  objekt: string;
  adresse: string;
  objektAktiv: boolean;
}

const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;

/** Server-JSON → KundenLink; null bei leerer/unbrauchbarer Antwort (kein aktiver Link). */
export function kundenLinkLesen(raw: unknown): KundenLink | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.token !== 'string' || !TOKEN_RE.test(r.token)) return null;
  return {
    propertyId: typeof r.property_id === 'string' ? r.property_id : '',
    token: r.token,
    namen: r.namen === 'kuerzel' || r.namen === 'name' ? r.namen : 'aus',
    gueltigBis: typeof r.gueltig_bis === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.gueltig_bis) ? r.gueltig_bis : null,
    erstelltAt: typeof r.erstellt_at === 'string' ? r.erstellt_at : '',
    abrufe: typeof r.abrufe === 'number' && Number.isFinite(r.abrufe) ? r.abrufe : 0,
    zuletztAbgerufenAt: typeof r.zuletzt_abgerufen_at === 'string' ? r.zuletzt_abgerufen_at : null,
    abgelaufen: r.abgelaufen === true,
  };
}

export function kundenLinkZeileLesen(raw: unknown): KundenLinkZeile | null {
  const l = kundenLinkLesen(raw);
  if (!l) return null;
  const r = raw as Record<string, unknown>;
  return {
    ...l,
    objekt: typeof r.objekt === 'string' ? r.objekt : '',
    adresse: typeof r.adresse === 'string' ? r.adresse : '',
    objektAktiv: r.objekt_aktiv !== false,
  };
}

/** Öffentliche Adresse — der Schlüssel steht hinter „#“ (nie als ?-Parameter). */
export function kundenLinkUrl(token: string): string {
  return `${KUNDEN_LINK_BASIS}#${token}`;
}

/** Kurze Anzeige (Anfang + Ende des Schlüssels) für Listen — der ganze Link nur beim Kopieren/Teilen. */
export function kundenLinkKurz(token: string): string {
  return `dashboard.dexware.app/nachweis#${token.slice(0, 6)}…${token.slice(-4)}`;
}

/** Begleittext zum Teilen — wortgleich mit der App. Ehrlich: Nachweis der dokumentierten Einsätze, keine Rechtsversprechen. */
export function begleittext(objektName: string, betriebName: string, url: string): string {
  const objekt = objektName.trim() || $t('wd.kundenLink.ihrObjekt');
  const gruss = betriebName.trim() ? $t('wd.kundenLink.vieleGruesse', { trim: betriebName.trim() }) : $t('wd.kundenLink.vieleGruesse2');
  return (
    $t('wd.kundenLink.gutenTagUnterDiesem', { objekt }) +
    $t('wd.kundenLink.mitDatumUhrzeitMassnahme', { url }) +
    $t('wd.kundenLink.einKontoBrauchenSie') +
    gruss
  );
}

/** mailto mit Betreff + Begleittext (an den Auftraggeber, Adresse trägt der Betrieb im Mailprogramm ein). */
export function kundenLinkMailto(objektName: string, betriebName: string, token: string, an = ''): string {
  const betreff = $t('wd.kundenLink.winterdienstNachweise', { w: objektName.trim() || '' }).trim();
  return `mailto:${encodeURIComponent(an.trim())}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(begleittext(objektName, betriebName, kundenLinkUrl(token)))}`;
}

/** Anzeige „Name“ (die Eigenschaft „name“ gilt dem Umbau als technisch) */
const nameWort = (): string => $t('wd.kundenLink.name');

export const NAMEN_TEXT: Record<KundenLinkNamen, string> = {
  get aus() { return $t('wd.kundenLink.aus'); },
  get kuerzel() { return $t('wd.kundenLink.kuerzelMM'); },
  get name() { return nameWort(); },
};

// ---------------------------------------------------------------------------------------------------- Fehler
export type KundenLinkFehlerArt = 'pro' | 'freischaltung' | 'rolle' | 'objekt' | 'eingabe' | 'fehlt' | 'sonst';

const $TEXT_FREISCHALTUNG = () => $t('wd.kundenLink.derKundenLinkWird');
export let TEXT_FREISCHALTUNG = $TEXT_FREISCHALTUNG();
$modulText(() => (TEXT_FREISCHALTUNG = $TEXT_FREISCHALTUNG()));
const $TEXT_PRO = () => $t('wd.kundenLink.denKundenLinkGibt');
export let TEXT_PRO = $TEXT_PRO();
$modulText(() => (TEXT_PRO = $TEXT_PRO()));
const $TEXT_ROLLE = () => $t('wd.kundenLink.denKundenLinkVerwalten');
export let TEXT_ROLLE = $TEXT_ROLLE();
$modulText(() => (TEXT_ROLLE = $TEXT_ROLLE()));

interface DbFehler {
  message?: string;
  code?: string;
  hint?: string | null;
}

export function kundenLinkFehlerArt(e: unknown): KundenLinkFehlerArt {
  const err = (typeof e === 'object' && e !== null ? e : {}) as DbFehler;
  const hint = typeof err.hint === 'string' ? err.hint : '';
  const code = typeof err.code === 'string' ? err.code : '';
  const t = typeof err.message === 'string' ? err.message : String(e ?? '');
  if (hint === 'kunden_link_pro' || t.startsWith('Den Kunden-Link gibt es mit WinterDex Pro')) return 'pro';
  if (code === 'PGRST202' || code === '42883' || /could not find the function|function .*kunden_link.* does not exist/i.test(t)) return 'freischaltung';
  if (hint === 'kunden_link_rolle') return 'rolle';
  if (hint === 'kunden_link_objekt') return 'objekt';
  if (hint === 'kunden_link_eingabe') return 'eingabe';
  if (hint === 'kunden_link_fehlt') return 'fehlt';
  return 'sonst';
}

/** Fehler mit Art (für die Anzeige: Pro-Hinweis statt rotem Kasten). */
export class KundenLinkFehler extends Error {
  art: KundenLinkFehlerArt;
  constructor(art: KundenLinkFehlerArt, message: string) {
    super(message);
    this.art = art;
  }
}

function fehler(e: DbFehler): KundenLinkFehler {
  const art = kundenLinkFehlerArt(e);
  const text =
    art === 'pro' ? TEXT_PRO
    : art === 'freischaltung' ? TEXT_FREISCHALTUNG
    : art === 'rolle' ? TEXT_ROLLE
    : art === 'sonst' && /fetch|network|Failed to/i.test(e.message ?? '') ? $t('wd.kundenLink.keineVerbindungZumServer')
    : e.message || $t('wd.kundenLink.unbekannterFehler');
  return new KundenLinkFehler(art, text);
}

// ---------------------------------------------------------------------------------------------------- Server
export async function kundenLinkStand(sb: SupabaseClient, propertyId: string): Promise<KundenLink | null> {
  const { data, error } = await sb.rpc('kunden_link_stand', { p_property: propertyId });
  if (error) throw fehler(error);
  return kundenLinkLesen(data);
}

export async function kundenLinkErzeugen(sb: SupabaseClient, propertyId: string, neu = false): Promise<KundenLink> {
  const { data, error } = await sb.rpc('kunden_link_erzeugen', { p_property: propertyId, p_neu: neu });
  if (error) throw fehler(error);
  const l = kundenLinkLesen(data);
  if (!l) throw new KundenLinkFehler('sonst', $t('wd.kundenLink.derServerHatKeinen'));
  return l;
}

export async function kundenLinkEinstellen(sb: SupabaseClient, propertyId: string, namen: KundenLinkNamen, gueltigBis: string | null): Promise<KundenLink> {
  const { data, error } = await sb.rpc('kunden_link_einstellen', { p_property: propertyId, p_namen: namen, p_gueltig_bis: gueltigBis });
  if (error) throw fehler(error);
  const l = kundenLinkLesen(data);
  if (!l) throw new KundenLinkFehler('fehlt', $t('wd.kundenLink.fuerDiesesObjektGibt'));
  return l;
}

export async function kundenLinkWiderrufen(sb: SupabaseClient, propertyId: string): Promise<boolean> {
  const { data, error } = await sb.rpc('kunden_link_widerrufen', { p_property: propertyId });
  if (error) throw fehler(error);
  return data === true;
}

export async function kundenLinkListe(sb: SupabaseClient): Promise<KundenLinkZeile[]> {
  const { data, error } = await sb.rpc('kunden_link_liste');
  if (error) throw fehler(error);
  return (Array.isArray(data) ? data : []).map(kundenLinkZeileLesen).filter((x): x is KundenLinkZeile => !!x);
}

/** Alle Server-Aufrufe als ein Objekt — Seiten bekommen es hinein (Vorschau ersetzt es durch Beispieldaten). */
export interface KundenLinkApi {
  /** Pro des Betriebs für die ANZEIGE (Hinweis „Pro“); erzeugen prüft der Server selbst */
  pro(): Promise<boolean>;
  stand(propertyId: string): Promise<KundenLink | null>;
  erzeugen(propertyId: string, neu: boolean): Promise<KundenLink>;
  einstellen(propertyId: string, namen: KundenLinkNamen, gueltigBis: string | null): Promise<KundenLink>;
  widerrufen(propertyId: string): Promise<boolean>;
  liste(): Promise<KundenLinkZeile[]>;
}

export function kundenLinkApi(sb: SupabaseClient): KundenLinkApi {
  return {
    pro: async () => true,
    stand: (id) => kundenLinkStand(sb, id),
    erzeugen: (id, neu) => kundenLinkErzeugen(sb, id, neu),
    einstellen: (id, namen, bis) => kundenLinkEinstellen(sb, id, namen, bis),
    widerrufen: (id) => kundenLinkWiderrufen(sb, id),
    liste: () => kundenLinkListe(sb),
  };
}

// ---------------------------------------------------------------------------------------------------- Anzeige
const zwei = (n: number) => String(n).padStart(2, '0');

/** JJJJ-MM-TT → „30.04.2027“; in anderen Sprachen wie im Land üblich („04/30/2027“, „30/04/2027“ …) */
export function datumText(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return iso;
  if ($sprache() !== 'de') return new Intl.DateTimeFormat($gebiet('de-DE'), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return `${m[3]}.${m[2]}.${m[1]}`;
}

/** Ende der Winter-Saison: 30.04. — Jan–Apr dieses Jahr, sonst nächstes Jahr (wie die App). */
export function saisonEnde(heute = new Date()): string {
  const j = heute.getMonth() + 1 <= 4 ? heute.getFullYear() : heute.getFullYear() + 1;
  return `${j}-04-30`;
}

/** „Zuletzt geöffnet …“ (Zeit in Ortszeit des Geräts — hier geht es um den Betrieb selbst) */
export function abrufText(l: Pick<KundenLink, 'abrufe' | 'zuletztAbgerufenAt'>): string {
  if (!l.zuletztAbgerufenAt || l.abrufe <= 0) return $t('wd.kundenLink.nochNieGeoeffnet');
  const d = new Date(l.zuletztAbgerufenAt);
  if (!Number.isFinite(d.getTime())) return $t('wd.kundenLink.nochNieGeoeffnet');
  return $t('wd.kundenLink.zuletztGeoeffnetUhrAbgerufen', { zwei: zwei(d.getDate()), zwei2: zwei(d.getMonth() + 1), getFullYear: d.getFullYear(), zwei3: zwei(d.getHours()), zwei4: zwei(d.getMinutes()), abrufe: l.abrufe });
}

/** abrufText ohne „Zuletzt geöffnet: “ — Spalte „Geöffnet“ der Übersicht (KundenLinks) */
export function abrufKurz(l: Pick<KundenLink, 'abrufe' | 'zuletztAbgerufenAt'>): string {
  if (!l.zuletztAbgerufenAt || l.abrufe <= 0) return $t('wd.kundenLink.nochNieGeoeffnet');
  const d = new Date(l.zuletztAbgerufenAt);
  if (!Number.isFinite(d.getTime())) return $t('wd.kundenLink.nochNieGeoeffnet');
  return $t('wd.kundenLink.uhrAbgerufen', { zwei: zwei(d.getDate()), zwei2: zwei(d.getMonth() + 1), getFullYear: d.getFullYear(), zwei3: zwei(d.getHours()), zwei4: zwei(d.getMinutes()), abrufe: l.abrufe });
}

/** In die Zwischenablage — mit Rückfall für Browser ohne Clipboard-API (http, alte Safari). */
export async function kopieren(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}
