// ObjektDex — Abfuhrkalender einlesen: aus den gelesenen Abfällen (abfuhrkalender.ts) wird je Abfall eine Leistung mit festen
// Terminen. Hat das Objekt schon feste Termine mit diesem Namen, kommen die neuen Tage dort hinein, statt dass eine zweite Leistung
// entsteht. Gleich wie in der App (AbfuhrkalenderScreen).
import { cmpKey } from '../lib/tableImport.ts';
import { ausAbfuhrTagen, type Rausstellen, type Tonnenart } from './abfuhrkalender.ts';
import { listeVon, terminSpalten } from './festeTermine.ts';
import { addDays, type Day } from './turnus.ts';
import type { OdService, ServiceInput } from './types.ts';
import type { OdLeistungNeu } from './uebernahme.ts';

export interface AbfallZeile {
  /** Name aus der Datei (fest, auch wenn der Nutzer umbenennt) */
  schluessel: string;
  art: Tonnenart;
  tage: Day[];
  /** erster und letzter Tag in der Datei, auch vergangene */
  von: Day;
  bis: Day;
  an: boolean;
  name: string;
}
export type Auftrag = { art: 'neu'; zeile: OdLeistungNeu } | { art: 'ersetzen'; eingabe: ServiceInput & { id: string }; bisher: OdService };

/** Leistung mit festen Terminen am Objekt, die so heißt: Sie bekommt die neuen Tage */
export const laufende = (name: string, propertyId: string, services: readonly OdService[]): OdService | null =>
  services.find((s) => s.active && s.property_id === propertyId && s.cadence === 'dates' && cmpKey(s.name) === cmpKey(name)) ?? null;

/**
 * „Mülltonnen raus/rein (jeden Dienstag)“ würde neben dem neuen Kalender weiterlaufen, dann wäre jede Tonne doppelt fällig.
 * Ebenso eine Leistung ohne feste Termine, die schon so heißt wie ein angekreuzter Abfall.
 */
export const alteTonnenLeistungen = (propertyId: string, services: readonly OdService[], zeilen: readonly AbfallZeile[]): OdService[] =>
  services.filter((s) => s.active && s.property_id === propertyId && s.cadence !== 'dates' && (s.template_key === 'bins' || zeilen.some((z) => z.an && cmpKey(z.name) === cmpKey(s.name))));

/** Erster Tag, an dem mit dem neuen Kalender etwas rauszustellen ist */
export function ersterRausstellTag(zeilen: readonly AbfallZeile[], wann: Rausstellen, amVorabend: boolean, heute: Day): Day | null {
  const tage = zeilen.filter((z) => z.an).flatMap((z) => (amVorabend ? z.tage.map((d) => addDays(d, 1)) : z.tage));
  return ausAbfuhrTagen(tage, wann, heute).dueDates[0] ?? null;
}

/**
 * @param amVorabend die Datei nennt den Abend vor der Abfuhr: Abfuhr ist jeweils am Tag danach
 * @param neueId     feste Kennung je Abfall — ein zweiter Versuch nach verlorener Antwort legt nichts doppelt an
 */
export function abfuhrAuftraege(x: {
  zeilen: readonly AbfallZeile[];
  wann: Rausstellen;
  amVorabend: boolean;
  services: readonly OdService[];
  propertyId: string;
  heute: Day;
  neueId: (schluessel: string) => string;
  /** Leistungen, die heute schon erledigt sind */
  heuteGetan: ReadonlySet<string>;
}): Auftrag[] {
  // zwei Zeilen mit gleichem Namen (umbenannt) sind eine Leistung mit allen Tagen
  const nachName = new Map<string, { name: string; schluessel: string; tage: Day[]; von: Day; bis: Day }>();
  for (const z of x.zeilen) {
    if (!z.an) continue;
    const k = cmpKey(z.name);
    const abfuhr = (d: Day) => (x.amVorabend ? addDays(d, 1) : d);
    const tage = z.tage.map(abfuhr);
    const [von, bis] = [abfuhr(z.von), abfuhr(z.bis)];
    const da = nachName.get(k);
    if (da) {
      da.tage = [...new Set([...da.tage, ...tage])].sort();
      if (von < da.von) da.von = von;
      if (bis > da.bis) da.bis = bis;
    } else nachName.set(k, { name: z.name.trim(), schluessel: z.schluessel, tage, von, bis });
  }
  const sort = 1 + Math.max(-1, ...x.services.filter((s) => s.property_id === x.propertyId).map((s) => s.sort));
  let n = 0;
  return [...nachName.values()].map((z): Auftrag => {
    const bisher = laufende(z.name, x.propertyId, x.services);
    if (bisher)
      return {
        art: 'ersetzen',
        bisher,
        eingabe: {
          id: bisher.id,
          property_id: bisher.property_id,
          name: bisher.name,
          cadence: 'dates',
          weekdays: [],
          month_day: null,
          start_on: bisher.start_on,
          notes: bisher.notes,
          // ein neuer Kalender ersetzt nur den Zeitraum, den er selbst nennt
          ...terminSpalten(listeVon(bisher), z.tage, x.wann, x.heute, x.heuteGetan.has(bisher.id), z),
        },
      };
    return {
      art: 'neu',
      zeile: {
        id: x.neueId(z.schluessel),
        property_id: x.propertyId,
        name: z.name,
        template_key: 'bins',
        cadence: 'on_demand',
        weekdays: [],
        month_day: null,
        start_on: x.heute,
        sort: sort + n++,
        notes: null,
        ...terminSpalten(listeVon(null), z.tage, x.wann, x.heute),
      },
    };
  });
}
