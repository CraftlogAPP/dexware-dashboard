// Dieselbe Rechnung nur einmal (25.12.2026). Der Server speichert, die Antwort kommt nicht an, die Person tippt noch einmal:
// Rechnungen mit Einsätzen hielt der Server auf, eine nur mit Pauschale oder Material bekam eine zweite Nummer.
// Jetzt geht eine feste Kennung mit. Kommt sie noch einmal, gibt der Server die vorhandene Rechnung zurück
// (NACHTRAG-RECHNUNG-NUR-EINMAL-2026-12-25.sql). Ein Server ohne den Nachtrag übergeht sie, dann hilft nur das Nachsehen.
// Ohne Abhängigkeiten, getestet in scripts/test-rechnung-einmal.mjs.
import type { Empfaenger, GespeicherteRechnung, PositionEntwurf, RechnungDaten, RechnungZeile } from './kern';

export interface RechnungAnfrage {
  property_id: string;
  leistung_von: string;
  leistung_bis: string;
  empfaenger: Empfaenger;
  positionen: PositionEntwurf[];
  einsatz_ids: string[];
  bemerkung: string;
}
/** Antwort des Servers. `schon`: Diese Kennung war schon da. `storniert`: … und die Rechnung ist inzwischen storniert. */
export type ErstellteRechnung = GespeicherteRechnung & { schon?: boolean; storniert?: boolean };
export interface RechnungServer {
  erstellen(p: RechnungAnfrage & { id: string }): Promise<ErstellteRechnung>;
  liste(propertyId: string): Promise<RechnungZeile[]>;
  laden(id: string): Promise<GespeicherteRechnung>;
}
/**
 * Die Kennung je Objekt, solange offen ist, ob die Rechnung gespeichert wurde. Sie bleibt bei jedem Tippen gleich, auch nach einer
 * Änderung, nach dem Zurückgehen und wenn die App beendet wurde (abgelegt je Konto in data/rechnungen.ts).
 */
export interface Kennungen {
  lesen(objekt: string): Promise<string | null>;
  merken(objekt: string, id: string): Promise<void>;
  loeschen(objekt: string): Promise<void>;
}

/** Beim Öffnen der Seite: Ist die Rechnung mit der offenen Kennung doch gespeichert? Dann ist die Frage geklärt, und die Seite zeigt sie. */
export async function dochGespeichert(kennungen: Kennungen, objekt: string, liste: readonly RechnungZeile[]): Promise<RechnungZeile | null> {
  const id = await kennungen.lesen(objekt);
  const z = id ? liste.find((r) => r.id === id) : undefined;
  if (!z) return null; // nicht angekommen oder noch unterwegs: Die Kennung bleibt
  await kennungen.loeschen(objekt);
  return z.storniert_durch ? null : z;
}

/** Fehler mit `hint`: Der Text ist schon fertig, die Seite zeigt ihn. offen = nicht zu klären, schon = eine frühere Fassung ist gespeichert */
const fehler = (hint: 'rechnung_offen' | 'rechnung_schon', text: string): Error => Object.assign(new Error(text), { hint });
const vomServer = (e: unknown): boolean => {
  const x = e as { hint?: unknown; code?: unknown } | null;
  return !!x?.hint || !!x?.code;
};

/**
 * Rechnungen dieses Objekts, die den Zeitraum schon berühren (ohne stornierte). Die Seite zeigt sie beim Öffnen: Endete die App
 * nach dem Erstellen, sind Eingaben und Kennung weg, und die Person sieht so, dass ihre Rechnung schon da ist.
 */
export const rechnungenImZeitraum = (liste: readonly RechnungZeile[], von: string, bis: string): RechnungZeile[] =>
  liste.filter((r) => r.art === 'rechnung' && !r.storniert_durch && r.leistung_von <= bis && r.leistung_bis >= von);

/** 2026-11-30 → 30.11.2026 */
const tag = (iso: string): string => iso.split('-').reverse().join('.');

/** Alles, was die Person im Formular ändern kann. Vorschau und Server-Fassung geben hier denselben Text. */
export function inhaltVon(d: RechnungDaten): string {
  const t = (x: unknown) => String(x ?? '').trim();
  return JSON.stringify([
    d.leistung_von,
    d.leistung_bis,
    t(d.empfaenger.name),
    t(d.empfaenger.anschrift),
    t(d.empfaenger.uid),
    d.empfaenger.privat === true,
    d.positionen.map((p) => [t(p.text), t(p.detail), Number(p.menge), t(p.einheit), Number(p.einzelpreis_cent), p.art]),
    d.anlage.map((a) => a.id).sort(),
    t(d.bemerkung),
  ]);
}

/**
 * Rechnung erstellen, auch bei mehrmaligem Tippen höchstens einmal. `vorschau` ist, was die Person gerade sieht:
 * Ist unter der Kennung schon etwas anderes gespeichert, sagt der Fehler die Nummer, statt die alte Fassung als neue zu zeigen.
 */
export async function einmalErstellen(
  server: RechnungServer,
  p: RechnungAnfrage,
  vorschau: RechnungDaten,
  kennungen: Kennungen,
  neueId: () => string,
): Promise<GespeicherteRechnung> {
  const senden = async (): Promise<ErstellteRechnung> => {
    let id = await kennungen.lesen(p.property_id);
    if (!id) await kennungen.merken(p.property_id, (id = neueId())); // vor dem Senden
    const seit = Date.now();
    try {
      return await server.erstellen({ ...p, id });
    } catch (err) {
      if (vomServer(err)) throw err; // der Server hat geantwortet: nichts gespeichert
      const da = await nachsehen(id, seit);
      if (!da) throw err;
      return da;
    }
  };
  /** Antwort verloren: Steht die Rechnung trotzdem am Server? */
  const nachsehen = async (id: string, seit: number): Promise<ErstellteRechnung | null> => {
    try {
      const liste = await server.liste(p.property_id);
      // Ein Server ohne den Nachtrag vergibt eine eigene id: dann zählt die gleiche Rechnung aus den letzten Minuten
      const z =
        liste.find((r) => r.id === id) ??
        liste.find(
          (r) =>
            r.art === 'rechnung' && !r.storniert_durch && r.leistung_von === p.leistung_von && r.leistung_bis === p.leistung_bis &&
            r.brutto_cent === vorschau.summen.brutto_cent && Date.parse(r.erstellt_am) > seit - 5 * 60000,
        );
      return z ? { ...(await server.laden(z.id)), schon: true, storniert: !!z.storniert_durch } : null;
    } catch {
      throw fehler(
        'rechnung_offen',
        'Die Verbindung ist abgebrochen. Ob die Rechnung schon gespeichert ist, lässt sich gerade nicht nachsehen. Bitte bei Empfang noch einmal auf „Rechnung erstellen“ tippen. Eine zweite Rechnung entsteht dabei nicht.',
      );
    }
  };

  let r = await senden();
  if (r.schon && r.storniert) {
    // Die erste Fassung wurde inzwischen storniert, jetzt ist eine neue Rechnung gewollt
    await kennungen.loeschen(p.property_id);
    r = await senden();
  }
  if (r.schon && (r.daten.leistung_von !== vorschau.leistung_von || r.daten.leistung_bis !== vorschau.leistung_bis)) {
    // Die Rechnung für den November kam verspätet an, jetzt entsteht die für Dezember: Beide können richtig sein
    await kennungen.loeschen(p.property_id);
    throw fehler(
      'rechnung_schon',
      `Dein erster Versuch ist doch gespeichert: Rechnung ${r.nummer}, Leistungszeitraum ${tag(r.daten.leistung_von)} – ${tag(r.daten.leistung_bis)}. Ist sie falsch, storniere sie bitte. Brauchst du zusätzlich die neue Rechnung, tippe noch einmal auf „Rechnung erstellen“.`,
    );
  }
  if (r.schon && inhaltVon(r.daten) !== inhaltVon(vorschau)) {
    throw fehler('rechnung_schon', `Deine erste Fassung ist schon als Rechnung ${r.nummer} gespeichert. Soll die geänderte Fassung gelten, storniere bitte zuerst diese Rechnung.`);
  }
  await kennungen.loeschen(p.property_id);
  return { id: r.id, nummer: r.nummer, daten: r.daten, pruefcode: r.pruefcode };
}
