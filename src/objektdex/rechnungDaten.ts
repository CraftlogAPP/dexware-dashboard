// ObjektDex — Rechnungen (Pro, Pilot 12/2026): Zugriff auf die Server-Funktionen aus NACHTRAG-RECHNUNG-2026-12-02.sql
// (ObjektDex-Repo). Nummer, Speicherung, Rollen- und Pro-Prüfung macht NUR der Server — App und Dashboard nutzen dieselbe
// lückenlose Nummernfolge. Rechnen/Vorlage: rechnung/kern.ts + rechnung/vorlage.ts (byte-gleich mit der App).
import type { SupabaseClient } from '@supabase/supabase-js';
import { readableDbError } from '../lib/orgApi';
import type {
  Einrichtung,
  EinrichtungDaten,
  Empfaenger,
  EinsatzInfo,
  GespeicherteRechnung,
  Modus,
  ObjektRechnung,
  PositionEntwurf,
  PreisListe,
  RechnungZeile,
} from './rechnung/kern';
import type { OdOperation } from './types';

export interface RechnungEntwurf {
  property_id: string;
  leistung_von: string;
  leistung_bis: string;
  empfaenger: Empfaenger;
  positionen: PositionEntwurf[];
  einsatz_ids: string[];
  bemerkung: string;
}

export interface OdRechnungApi {
  /** Firmendaten + nächste Nummer (nur Inhaber/Verwalter, sonst Fehler mit hint rechnung_rolle) */
  einrichtung(): Promise<Einrichtung>;
  einrichtungSpeichern(d: EinrichtungDaten, naechste: string | null): Promise<Einrichtung>;
  objekt(propertyId: string): Promise<ObjektRechnung>;
  objektSpeichern(propertyId: string, empfaenger: Empfaenger, preise: PreisListe, modus: Modus): Promise<void>;
  /** Pro am Server (gratis_grenze_rechnung), vergibt die Nummer */
  erstellen(p: RechnungEntwurf): Promise<GespeicherteRechnung>;
  /** auch ohne Pro */
  stornieren(id: string, grund: string): Promise<GespeicherteRechnung>;
  liste(propertyId?: string | null): Promise<RechnungZeile[]>;
  laden(id: string): Promise<GespeicherteRechnung>;
  /** false = Beispieldaten: nur Vorschau, nichts wird gespeichert */
  speichertEcht: boolean;
}

/** Fehler des Servers mit hint/code (istGratisGrenze, rechnung_doppelt …) und verständlichem Text. */
export class RechnungFehler extends Error {
  hint: string;
  code: string;
  constructor(message: string, hint = '', code = '') {
    super(message);
    this.hint = hint;
    this.code = code;
  }
}
export const hintVon = (e: unknown): string => (e instanceof RechnungFehler ? e.hint : String((e as { hint?: unknown } | null)?.hint ?? ''));

function fehler(error: { message: string; hint?: string | null; code?: string }): RechnungFehler {
  const code = error.code ?? '';
  if (/^PGRST20[0-4]$/.test(code) || code === '42883' || /could not find the function|schema cache/i.test(error.message ?? '')) {
    return new RechnungFehler('Rechnungen sind gerade nicht verfügbar (Server wird noch eingerichtet). Bitte später erneut versuchen.', 'rechnung_fehlt', code);
  }
  const text = readableDbError(error);
  return new RechnungFehler(text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Das hat nicht geklappt.', error.hint ?? '', code);
}

export function rechnungSupabase(sb: SupabaseClient): OdRechnungApi {
  async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await sb.rpc(name, args);
    if (error) throw fehler(error);
    return data as T;
  }
  return {
    speichertEcht: true,
    einrichtung: () => rpc<Einrichtung>('rechnung_einrichtung'),
    einrichtungSpeichern: (d, naechste) => rpc<Einrichtung>('rechnung_einrichtung_speichern', { p_daten: d, p_naechste: naechste }),
    objekt: (propertyId) => rpc<ObjektRechnung>('rechnung_objekt_laden', { p_property: propertyId }),
    objektSpeichern: (propertyId, empfaenger, preise, modus) =>
      rpc<void>('rechnung_objekt_speichern', { p_property: propertyId, p_empfaenger: empfaenger, p_preise: preise, p_modus: modus }),
    erstellen: (p) => rpc<GespeicherteRechnung>('rechnung_erstellen', { p }),
    stornieren: (id, grund) => rpc<GespeicherteRechnung>('rechnung_stornieren', { p_rechnung: id, p_grund: grund }),
    liste: async (propertyId) => (await rpc<RechnungZeile[] | null>('rechnung_liste', { p_property: propertyId ?? null })) ?? [],
    laden: (id) => rpc<GespeicherteRechnung>('rechnung_laden', { p_rechnung: id }),
  };
}

/** Erstellen, dessen Antwort nie ankam: Die Rechnung kann am Server trotzdem gespeichert sein. */
export interface OffenerVersuch {
  entwurf: RechnungEntwurf;
  brutto_cent: number;
  seit: number;
}

/**
 * Rechnung erstellen, höchstens einmal: Bleibt die Antwort aus, wird nachgesehen, ob sie doch gespeichert ist, und zwar auch
 * vor dem nächsten Versuch. Den Doppel-Schutz des Servers haben nur Rechnungen mit Einsätzen, nicht die mit Pauschale oder Material.
 * `offen` gehört zur Seite und merkt sich den Versuch ohne Antwort.
 */
export async function einmalErstellen(api: OdRechnungApi, entwurf: RechnungEntwurf, bruttoCent: number, offen: { current: OffenerVersuch | null }): Promise<GespeicherteRechnung> {
  const nachsehen = async (v: OffenerVersuch): Promise<GespeicherteRechnung | null> => {
    try {
      const neu = (await api.liste(v.entwurf.property_id)).find(
        (r) =>
          r.art === 'rechnung' &&
          !r.storniert_durch &&
          r.leistung_von === v.entwurf.leistung_von &&
          r.leistung_bis === v.entwurf.leistung_bis &&
          r.brutto_cent === v.brutto_cent &&
          Date.parse(r.erstellt_am) > v.seit - 5 * 60000, // 5 Minuten für eine falsch gehende Uhr
      );
      return neu ? await api.laden(neu.id) : null;
    } catch {
      throw new RechnungFehler(
        'Die Verbindung ist abgebrochen. Ob die Rechnung schon gespeichert ist, lässt sich gerade nicht nachsehen. Bitte Internet prüfen und noch einmal erstellen. Vorher wird nachgesehen, damit keine zweite Rechnung entsteht.',
        'rechnung_offen',
      );
    }
  };
  const alt = offen.current;
  if (alt) {
    const da = await nachsehen(alt);
    if (da && JSON.stringify(alt.entwurf) !== JSON.stringify(entwurf)) {
      throw new RechnungFehler(`Deine erste Fassung ist schon als Rechnung ${da.nummer} gespeichert. Soll die geänderte Fassung gelten, storniere bitte zuerst diese Rechnung.`, 'rechnung_offen');
    }
    offen.current = null;
    if (da) return da;
  }
  const versuch: OffenerVersuch = { entwurf, brutto_cent: bruttoCent, seit: Date.now() };
  try {
    return await api.erstellen(entwurf);
  } catch (err) {
    if (hintVon(err) || (err as { code?: string } | null)?.code) throw err; // der Server hat geantwortet: nichts gespeichert
    offen.current = versuch;
    const da = await nachsehen(versuch);
    if (!da) throw err;
    offen.current = null;
    return da;
  }
}

/** Beispieldaten (Dev-Vorschau): Firmendaten vorbelegt, Vorschau möglich — Erstellen speichert nichts. */
export function rechnungDemo(orgName: string, land: 'DE' | 'AT' | 'CH' = 'DE'): OdRechnungApi {
  let daten: Partial<EinrichtungDaten> = {
    name: orgName,
    anschrift: 'Lindenweg 4\n80331 München',
    email: 'info@beispiel.example',
    telefon: '089 1234567',
    steuernummer: '143/123/45678',
    iban: 'DE89370400440532013000',
    bic: 'COBADEFFXXX',
    bank: 'Beispielbank',
    zahlungsziel_tage: 14,
    rundung_min: 15,
    modus: 'je_leistung',
    arbeitskosten: true,
    kleinunternehmer: false,
  };
  const objekte = new Map<string, ObjektRechnung>();
  const nein = () => Promise.reject(new RechnungFehler('In den Beispieldaten wird nichts gespeichert — die Vorschau zeigt, wie die Rechnung aussieht.', 'rechnung_demo'));
  const ein = (): Einrichtung => ({
    eingerichtet: true,
    land,
    rolle: 'owner',
    daten,
    vorschlag: { name: orgName, anschrift: '', email: '' },
    naechste_nummer: `${new Date().getFullYear()}-0001`,
    anzahl: 0,
  });
  return {
    speichertEcht: false,
    einrichtung: async () => ein(),
    einrichtungSpeichern: async (d) => {
      daten = d;
      return ein();
    },
    objekt: async (id) =>
      objekte.get(id) ?? {
        gespeichert: false,
        empfaenger: { name: 'Hausverwaltung Sonnig GmbH', anschrift: 'Marienplatz 1\n80331 München', uid: '', privat: false },
        preise: { objekt: { art: 'stunde', cent: 3850 }, leistungen: {} },
        modus: 'je_leistung',
        objekt: { name: '', anschrift: '', auftraggeber: '', kontakt: '' },
      },
    objektSpeichern: async (id, empfaenger, preise, modus) => {
      objekte.set(id, { gespeichert: true, empfaenger, preise, modus, objekt: { name: '', anschrift: '', auftraggeber: '', kontakt: '' } });
    },
    erstellen: nein,
    stornieren: nein,
    liste: async () => [],
    laden: nein,
  };
}

const uhr = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const tag = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
/** „08:10“ in Berliner Zeit (wie am Server: at time zone 'Europe/Berlin'). */
export const uhrBerlin = (iso: string | null | undefined): string => (iso ? uhr.format(new Date(iso)) : '');

/** Einsatz des Dashboards → Rechnungs-Sicht (Berliner Tag + Uhrzeit, Leistungen in Server-Reihenfolge). */
export function einsatzInfo(op: OdOperation): EinsatzInfo {
  return {
    id: op.id,
    beginn: op.started_at,
    ende: op.ended_at,
    tag: tag.format(new Date(op.started_at)),
    von: uhrBerlin(op.started_at),
    bis: uhrBerlin(op.ended_at),
    leistungen: (op.services ?? []).map((s) => ({ id: s.id, name: s.name })),
    person: op.performer_name ?? '',
    pruefcode: op.entry_hash ?? '',
  };
}
