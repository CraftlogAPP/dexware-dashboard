// ObjektDex — Datenzugriff hinter einer Schnittstelle: Supabase (echter Betrieb) oder Beispieldaten (demo.ts, nur Dev).
// Regeln (SCHEMA.md): Einsätze/Mängel nie ändern — nur Storno (Inhaber) bzw. „erledigt“ per RPC.
// Listen seitenweise (fetchAllRows) mit fester Sortierung, Tagesgrenzen Europe/Berlin.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from '../lib/fetchAll';
import { orgProStand } from '../lib/proStand';
import { fail } from '../lib/orgApi';
import { einmalAnlegen, neuerVersuch, type Versuch } from '../lib/einmal';
import { fotoFehltBild } from '../lib/photos';
import { addDays, dayToUTC, type Day } from './turnus';
import { parseRole } from './types';
import type {
  OdDefect,
  OdMember,
  OdOperation,
  OdProperty,
  OdService,
  OdShareLink,
  OdSollIstRow,
  OdTodayRow,
  PropertyInput,
  ServiceInput,
} from './types';
import { leseWahl, type FeiertagWahl } from './feiertagWahl';
import { geaenderteLeistung, geaendertesObjekt, leistungSpalten, objektSpalten } from './aendern';
import { hatTerminSpalten, leistungLesen } from './festeTermine';
import type { Rausstellart } from './abfuhrkalender';
import { feiertageNachziehen, rausNachziehen, type KalenderLink, type LinkGruppe, type Service as LinkLeistung } from './kalenderLink';
import { lesePausen, type LinkPause } from './linkPause';
import type { OdLeistungNeu, OdObjektNeu, OdStreckeKurz, OdStreckeNeu } from './uebernahme';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od.ts';
import { betriebZone } from './betrieb.ts';

export interface OdData {
  listProperties(): Promise<OdProperty[]>;
  /** `seit` (beim Bearbeiten): Stand beim Öffnen und alles seitdem Gesendete. Dann geht nur Geändertes hinaus, sonst alles. */
  saveProperty(p: PropertyInput, seit?: readonly PropertyInput[]): Promise<void>;
  setPropertyActive(id: string, active: boolean): Promise<void>;
  /** alle Leistungen des Betriebs, auch beendete */
  listServices(): Promise<OdService[]>;
  /** `versuch` nur beim Anlegen: feste Kennung, ein zweites Tippen nach verlorener Antwort legt nichts doppelt an; `seit` wie bei saveProperty */
  saveService(s: ServiceInput, versuch?: Versuch, seit?: readonly ServiceInput[]): Promise<void>;
  setServiceActive(id: string, active: boolean): Promise<void>;
  /** Kennt die Datenbank feste Termine (Abfuhrkalender)? Sonst bietet die Oberfläche sie nicht an. */
  festeTermineMoeglich(): Promise<boolean>;
  /**
   * Kalender-Links der Entsorger (App ab 1.1.12). Leer: keine Links, oder die Datenbank kennt sie noch nicht. null = gerade nicht
   * bekannt. Wirft nie. Der Link selbst ist vertraulich und darf nirgends angezeigt werden.
   */
  kalenderLinks(): Promise<KalenderLink[] | null>;
  /** „Wann rausstellen?“ bei diesen Leistungen gewählt: Kalender-Links rechnen neue Termine ab jetzt auch so. Nach dem Speichern der Leistungen aufrufen; scheitert nie */
  rausstellenNachziehen(serviceIds: readonly string[], wann: Rausstellart): Promise<void>;
  /** Einsätze im Zeitraum (Berliner Tage, beide einschließlich), neueste zuerst, ohne Fotodaten */
  listOperations(opts: { from: Day; to: Day; propertyId?: string }): Promise<OdOperation[]>;
  cancelOperation(id: string, reason: string): Promise<void>;
  listDefects(): Promise<OdDefect[]>;
  resolveDefect(id: string, note: string, name: string): Promise<void>;
  /** Fotos als anzeigbare Links (signiert, 10 Minuten) je Eintrag */
  photos(kind: 'operation' | 'defect', ids: string[]): Promise<Map<string, string[]>>;
  todayOverview(day: Day): Promise<OdTodayRow[]>;
  sollIst(propertyId: string, from: Day, to: Day): Promise<OdSollIstRow[]>;
  listShareLinks(): Promise<OdShareLink[]>;
  /** liefert den Token GENAU EINMAL */
  createShareLink(propertyId: string, label: string): Promise<string>;
  revokeShareLink(id: string): Promise<void>;
  /** Pro beendet: welche offenen Links pausieren, und ab wann (nur Inhaber). Leer: kein Hinweis, auch bei Störung oder älterer Datenbank. Wirft nie. */
  linkPausen(): Promise<LinkPause[]>;
  listMembers(): Promise<OdMember[]>;
  teamCode(renew: boolean): Promise<{ code: string; expires_at: string; use_count: number } | null>;
  removeMember(membershipId: string): Promise<void>;
  /** Verwalter ernennen ('admin') / zurückstufen ('worker') — nur der Inhaber (Server prüft selbst) */
  setMemberRole(userId: string, role: 'admin' | 'worker'): Promise<void>;
  /**
   * Pro des Betriebs laut Server (org_pro_active), immer frisch gefragt: true/false; antwortet der Server nicht eindeutig,
   * der letzte sichere Stand dieses Kontos (35 Tage, src/lib/proStand.ts) — null nur, wenn es keinen gibt.
   */
  proStatus(): Promise<boolean | null>;
  /**
   * Übernahme/Import: Objekte, Runden (Strecken) bzw. Leistungen mit festen ids anlegen — Inhaber und Verwalter (RLS, seit
   * NACHTRAG-VERWALTER-OBJEKTE-2026-12-12; die Übernahme-Seite selbst bleibt beim Inhaber).
   * Bei EINER Zeile zählt „gibt es schon“ (23505, Antwort beim ersten Versuch verloren) als angelegt (insertInChunks).
   */
  createProperties(rows: OdObjektNeu[]): Promise<void>;
  listRoutes(): Promise<OdStreckeKurz[]>;
  createRoutes(rows: OdStreckeNeu[]): Promise<void>;
  createServices(rows: OdLeistungNeu[]): Promise<void>;
  /**
   * Gewählte Feiertage (Abfuhrkalender): stehen im Konto des Nutzers, dieselben wie in der App. null = gerade nicht bekannt, dann wird
   * keine Auswahl angeboten. Wirft nie.
   */
  feiertageLesen(): Promise<FeiertagWahl | null>;
  /** Wahl ändern, immer vom Stand im Konto aus: Sonst ginge verloren, was inzwischen am Handy gewählt wurde. Wirft, wenn es nicht klappt. */
  feiertageAendern(neu: (bisher: FeiertagWahl) => FeiertagWahl): Promise<FeiertagWahl>;
}

// ---------------------------------------------------------------------------- Berliner Tagesgrenzen

// Zone des Betriebs (betrieb.ts): DE/AT/CH/LI und unbekanntes Land wie bisher Europe/Berlin, Ausland die Zone des Betriebs
const zonenParts = new Map<string, Intl.DateTimeFormat>();
function berlinParts(): Intl.DateTimeFormat {
  const timeZone = betriebZone();
  let f = zonenParts.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    zonenParts.set(timeZone, f);
  }
  return f;
}
/** Abstand Berlin (bzw. Zone des Betriebs) ↔ UTC in Minuten zu einem Zeitpunkt (Berlin: Sommerzeit 120, Winterzeit 60). */
function berlinOffsetMin(ms: number): number {
  const p = berlinParts().formatToParts(new Date(ms));
  const g = (t: string) => Number(p.find((x) => x.type === t)?.value ?? 0);
  return Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - ms) / 60000);
}
/** Berliner Mitternacht eines Tages als ISO-Zeitpunkt (für Filter auf timestamptz). */
export function berlinStartIso(day: Day): string {
  const utc = dayToUTC(day);
  return new Date(utc - berlinOffsetMin(utc) * 60000).toISOString();
}

// ---------------------------------------------------------------------------- Supabase

const OP_COLS =
  'id, property_id, started_at, ended_at, lat, lng, gps_accuracy_m, gps_mocked, service_ids, services, photo_count, notes, ' +
  'performer_name, received_at, distance_m, entry_hash, canceled, cancel_reason, canceled_at';
const DEFECT_COLS =
  'id, property_id, operation_id, text, photo_count, reporter_name, created_at, entry_hash, status, resolved_at, resolved_name, resolved_note';

/** Die Tabelle waste_link fehlt noch oder ist gesperrt: Dann gibt es keine Links */
const ohneTabelle = (e: { code?: string; message?: string }) =>
  ['42P01', 'PGRST205', '42501'].includes(e.code ?? '') || /relation .* does not exist|could not find the table/i.test(e.message ?? '');
/** Zeilen von waste_link. Unbekannte Felder einer Gruppe bleiben stehen, sie gehören einer neueren App. */
const linkLesen = (r: { id: string; url?: string; groups?: unknown; checked_at: string; read_at?: string }): KalenderLink => ({
  id: r.id,
  url: r.url ?? '',
  gruppen: (Array.isArray(r.groups) ? (r.groups as LinkGruppe[]) : []).map((g) => ({ ...g, services: Array.isArray(g?.services) ? g.services : [] })),
  geprueftAm: r.checked_at,
  gelesenAm: r.read_at ?? '',
});
/** Höchstens so lange auf etwas warten, das die Seite nicht unbedingt braucht */
const hoechstens = <T,>(ms: number, p: PromiseLike<T>): Promise<T | null> => Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/** Neue Gruppen eines Links, null = dort ist nichts zu ändern */
type LinkRechnung = (gruppen: LinkGruppe[], leistungen: Pick<LinkLeistung, 'id' | 'propertyId' | 'active' | 'replacedBy' | 'cadence'>[]) => LinkGruppe[] | null;

export function supabaseData(sb: SupabaseClient, orgId: string): OdData {
  const STORAGE = 'storage:';
  /** Spalte service.due_dates vorhanden? null = noch nicht bekannt */
  let terminSpalten: boolean | null = null;
  async function insertRows(table: string, rows: object[], what: string): Promise<void> {
    if (!rows.length) return;
    const { error } = await sb.from(table).insert(rows.map((r) => ({ ...r, org_id: orgId })));
    if (!error) return;
    if (error.code === '23505' && rows.length === 1) return;
    fail($t('od.data.konntenNichtAngelegtWerden', { what }), error);
  }
  /** Feld in user_metadata, wie in der App (lib/feiertagKonto.ts) */
  const FEIERTAGE = 'feiertage';
  async function feiertageLesen(): Promise<FeiertagWahl | null> {
    // getUser fragt den Server: Die Sitzung im Browser kennt nicht, was am Handy gewählt wurde
    const user = await Promise.race([sb.auth.getUser().then((r) => r.data.user, () => null), new Promise<null>((r) => setTimeout(() => r(null), 5000))]);
    return user ? leseWahl(user.user_metadata?.[FEIERTAGE]) : null;
  }
  /**
   * Andere Feiertage oder „Wann rausstellen?“ gewählt: Auch die Kalender-Links rechnen neue Termine ab jetzt damit, sonst nähme die App
   * weiter die alte Wahl. Geschrieben wird nur `groups`; die Zeiten setzt der Server, sonst hielte er es für eine Prüfung des Links. War
   * die App inzwischen am Link, passt checked_at nicht mehr: neu lesen und noch einmal. Klappt es nicht, ist die Wahl trotzdem
   * gespeichert: Daran darf nichts scheitern.
   */
  const linksNachziehen = (rechnen: LinkRechnung): Promise<void | null> => hoechstens(5000, linksSchreiben(rechnen).catch(() => {}));
  async function linksSchreiben(rechnen: LinkRechnung): Promise<void> {
    let leistungen: Parameters<LinkRechnung>[1] | null = null;
    for (let versuch = 0; versuch < 3; versuch++) {
      const { data, error } = await sb.from('waste_link').select('id, groups, checked_at').order('id').limit(200);
      if (error || !data?.length) return;
      if (!leistungen) {
        const r = await fetchAllRows<Pick<OdService, 'id' | 'property_id' | 'active' | 'replaced_by' | 'cadence'>>((a, b) => sb.from('service').select('id, property_id, active, replaced_by, cadence').order('id').range(a, b));
        if (r.error) return;
        leistungen = r.data.map((s) => ({ id: s.id, propertyId: s.property_id, active: s.active, replacedBy: s.replaced_by, cadence: s.cadence }));
      }
      let besetzt = false;
      for (const l of data.map(linkLesen)) {
        const groups = rechnen(l.gruppen, leistungen);
        if (!groups) continue;
        const r = await sb.from('waste_link').update({ groups }).eq('id', l.id).eq('checked_at', l.geprueftAm).select('id');
        if (r.error || !r.data?.length) besetzt = true;
      }
      if (!besetzt) return;
    }
  }
  return {
    feiertageLesen,
    async feiertageAendern(neu) {
      const bisher = await feiertageLesen();
      if (!bisher) throw new Error($t('rahmen.auth.LoginScreen.keineVerbindungZumServer'));
      const wahl = neu(bisher);
      const { error } = await sb.auth.updateUser({ data: { [FEIERTAGE]: wahl } });
      if (error) fail($t('od.data.feiertageNichtGespeichert'), error);
      await linksNachziehen((g, l) => feiertageNachziehen(g, l, bisher, wahl));
      return wahl;
    },
    async listProperties() {
      const { data, error } = await fetchAllRows<OdProperty>((a, b) => sb.from('property').select('*').order('name').order('id').range(a, b));
      if (error) fail($t('od.data.objekteKonntenNichtGeladen'), error);
      return data;
    },
    async saveProperty(p, seit) {
      const row = {
        ...(p.id && seit ? geaendertesObjekt(seit, p) : objektSpalten(p)),
        // Adresse geändert: alten Kartenpunkt leeren — sonst rechnet der Server den „Abstand zum Objekt“ neuer Einsätze vom
        // falschen Ort und schreibt ihn unveränderlich in den Prüfcode. Die App bestimmt den Punkt still neu.
        ...(p.id && p.kartenpunkt_leeren ? { lat: null, lng: null } : {}),
      };
      if (p.id && !Object.keys(row).length) return;
      // neu mit fester Kennung (Formular): Upsert — ein Wiederholen nach verlorener Antwort legt kein zweites Objekt an
      const q = p.id
        ? sb.from('property').update(row).eq('id', p.id).select('id')
        : p.neu_id
          ? sb.from('property').upsert({ ...row, org_id: orgId, id: p.neu_id }).select('id')
          : sb.from('property').insert({ ...row, org_id: orgId }).select('id');
      const { data, error } = await q;
      if (error) fail($t('od.data.objektNichtGespeichert'), error);
      if (!data?.length) throw new Error($t('od.data.objektNichtGespeichertObjekte'));
    },
    async setPropertyActive(id, active) {
      const { data, error } = await sb.from('property').update({ active }).eq('id', id).select('id');
      if (error) fail($t('od.data.objektNichtGeaendert'), error);
      if (!data?.length) throw new Error($t('od.data.nichtGeaendertNurInhaber'));
    },
    async listServices() {
      const { data, error } = await fetchAllRows<OdService>((a, b) => sb.from('service').select('*').order('sort').order('name').order('id').range(a, b));
      if (error) fail($t('od.data.leistungenKonntenNichtGeladen'), error);
      if (data.length) terminSpalten = hatTerminSpalten(data[0]);
      return data.map(leistungLesen);
    },
    async saveService(s, versuch = neuerVersuch(), seit) {
      const row = leistungSpalten(s);
      const aenderung = s.id && seit ? geaenderteLeistung(seit, s) : row;
      if (!Object.keys(aenderung).length) return;
      const speichern = async (id: string, neu: boolean) => {
        const zeile = { ...row, id, org_id: orgId, property_id: s.property_id, template_key: s.template_key ?? null };
        const { data, error } = await (neu ? sb.from('service').insert(zeile).select('id') : sb.from('service').update(aenderung).eq('id', id).select('id'));
        if (error) fail($t('od.data.leistungNichtGespeichert'), error);
        if (!data?.length) throw new Error($t('od.data.leistungNichtGespeichertLeistung'));
      };
      if (s.id) await speichern(s.id, false);
      else await einmalAnlegen(sb, 'service', versuch, s, (id) => speichern(id, true), (id) => speichern(id, false));
    },
    async setServiceActive(id, active) {
      const { data, error } = await sb.from('service').update({ active }).eq('id', id).select('id');
      if (error) fail($t('od.data.leistungNichtGeaendert'), error);
      if (!data?.length) throw new Error($t('od.data.nichtGeaendertLeistungenVerwalte'));
    },
    async rausstellenNachziehen(ids, wann) {
      if (ids.length) await linksNachziehen((g, l) => rausNachziehen(g, l, [...ids], wann));
    },
    async kalenderLinks() {
      try {
        const r = await hoechstens(5000, sb.from('waste_link').select('id, url, groups, checked_at, read_at').order('id').limit(200));
        if (!r || (r.error && !ohneTabelle(r.error))) return null;
        return (r.data ?? []).map(linkLesen);
      } catch {
        return null;
      }
    },
    async festeTermineMoeglich() {
      // noch keine Leistung im Betrieb: die Spalte selbst fragen; ein Fehler heißt „nicht anbieten“, nie eine Störung der Seite
      if (terminSpalten === null) {
        const { error } = await sb.from('service').select('due_dates').limit(1);
        if (error) return false;
        terminSpalten = true;
      }
      return terminSpalten;
    },
    async listOperations({ from, to, propertyId }) {
      const fromIso = berlinStartIso(from);
      const toIso = berlinStartIso(addDays(to, 1));
      const { data, error } = await fetchAllRows<OdOperation>((a, b) => {
        let q = sb.from('operation').select(OP_COLS).gte('started_at', fromIso).lt('started_at', toIso);
        if (propertyId) q = q.eq('property_id', propertyId);
        return q.order('started_at', { ascending: false }).order('id').range(a, b);
      });
      if (error) fail($t('od.data.einsaetzeKonntenNichtGeladen'), error);
      return data;
    },
    async cancelOperation(id, reason) {
      const { error } = await sb.rpc('cancel_operation', { p_operation: id, p_reason: reason });
      if (error) fail($t('od.data.nichtStorniert'), error);
    },
    async listDefects() {
      const { data, error } = await fetchAllRows<OdDefect>((a, b) => sb.from('defect').select(DEFECT_COLS).order('created_at', { ascending: false }).order('id').range(a, b));
      if (error) fail($t('od.data.maengelKonntenNichtGeladen'), error);
      return data;
    },
    async resolveDefect(id, note, name) {
      const { error } = await sb.rpc('resolve_defect', { p_defect: id, p_note: note.trim() || null, p_name: name.trim() || null });
      if (error) fail($t('od.data.nichtAlsErledigtGespeichert'), error);
    },
    async photos(kind, ids) {
      const out = new Map<string, string[]>();
      if (!ids.length) return out;
      const rows: { id: string; photo_urls: string[] }[] = [];
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await sb.from(kind).select('id, photo_urls').in('id', ids.slice(i, i + 100));
        if (error) fail($t('od.data.fotosKonntenNichtGeladen'), error);
        rows.push(...((data ?? []) as { id: string; photo_urls: string[] }[]));
      }
      const paths = [...new Set(rows.flatMap((r) => (r.photo_urls ?? []).filter((u) => u.startsWith(STORAGE)).map((u) => u.slice(STORAGE.length))))];
      const signed = new Map<string, string>();
      for (let i = 0; i < paths.length; i += 100) {
        const { data, error } = await sb.storage.from('photos').createSignedUrls(paths.slice(i, i + 100), 600);
        if (error) fail($t('od.data.fotosKonntenNichtGeladen'), error);
        for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
      }
      for (const r of rows) {
        out.set(
          r.id,
          (r.photo_urls ?? [])
            .map((u) => (u.startsWith(STORAGE) ? signed.get(u.slice(STORAGE.length)) ?? fotoFehltBild() : u))
            .filter(Boolean),
        );
      }
      return out;
    },
    async todayOverview(day) {
      const { data, error } = await sb.rpc('today_overview', { p_day: day });
      if (error) fail($t('od.data.heuteUebersichtKonnteNicht'), error);
      return (data ?? []) as OdTodayRow[];
    },
    async sollIst(propertyId, from, to) {
      const { data, error } = await sb.rpc('soll_ist', { p_property: propertyId, p_from: from, p_to: to });
      if (error) fail($t('od.data.sollIstKonnteNicht'), error);
      return (data ?? []) as OdSollIstRow[];
    },
    async listShareLinks() {
      const { data, error } = await fetchAllRows<OdShareLink>((a, b) =>
        sb.from('share_link').select('id, property_id, label, created_at, revoked_at, last_viewed_at, view_count').order('created_at', { ascending: false }).order('id').range(a, b),
      );
      if (error) fail($t('od.data.linksKonntenNichtGeladen'), error);
      return data;
    },
    async createShareLink(propertyId, label) {
      const { data, error } = await sb.rpc('create_share_link', { p_property: propertyId, p_label: label.trim() || null });
      if (error) {
        if (/too many/i.test(error.message)) throw new Error($t('od.data.hoechstens5OffeneLinks'));
        fail($t('od.data.linkNichtErstellt'), error);
      }
      return String(data);
    },
    async revokeShareLink(id) {
      const { error } = await sb.rpc('revoke_share_link', { p_link: id });
      if (error) fail($t('od.data.linkNichtWiderrufen'), error);
    },
    async linkPausen() {
      try {
        const r = await hoechstens(8000, sb.rpc('auftraggeber_link_pause'));
        return !r || r.error ? [] : lesePausen(r.data);
      } catch {
        return [];
      }
    },
    async listMembers() {
      const { data, error } = await sb.rpc('list_members');
      if (error) fail($t('od.data.teamKonnteNichtGeladen'), error);
      return ((data ?? []) as OdMember[]).map((m) => ({ ...m, role: parseRole(m.role) }));
    },
    async teamCode(renew) {
      const { data, error } = await sb.rpc('team_code', { p_renew: renew });
      if (error) fail($t('od.data.teamCodeNichtVerfuegbar'), error);
      const r = Array.isArray(data) ? data[0] : data;
      return r ?? null;
    },
    async removeMember(membershipId) {
      const { error } = await sb.rpc('remove_member', { p_membership: membershipId });
      if (error) {
        if (/Verwalter kann nur der Inhaber/i.test(error.message)) throw new Error($t('od.data.verwalterKannNurDer'));
        fail($t('od.data.mitgliedNichtEntfernt'), error);
      }
    },
    async setMemberRole(userId, role) {
      const { error } = await sb.rpc('set_member_role', { p_user: userId, p_role: role });
      if (error) {
        if (/nur der Inhaber/i.test(error.message)) throw new Error($t('od.data.verwalterErnennenDarfNur'));
        fail($t('od.data.rolleNichtGeaendert'), error);
      }
    },
    // Grenzen und PDF: frische Server-Antwort, bei Störung der letzte sichere Stand (nie pauschal „Pro“)
    proStatus: () => orgProStand(sb, 'objektdex', true),
    createProperties: (rows) => insertRows('property', rows, $t('od.data.objekte')),
    async listRoutes() {
      const { data, error } = await fetchAllRows<OdStreckeKurz>((a, b) => sb.from('route').select('id, name').order('name').order('id').range(a, b));
      if (error) fail($t('od.data.rundenKonntenNichtGeladen'), error);
      return data;
    },
    createRoutes: (rows) => insertRows('route', rows, $t('od.data.runden')),
    createServices: (rows) => insertRows('service', rows, $t('od.data.leistungen')),
  };
}
