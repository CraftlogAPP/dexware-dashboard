// Welche Feiertage gelten für wen (Abfuhrkalender, 24.12.2026)? Eine Vorgabe für alle Objekte, dazu einzelne Objekte mit einer
// anderen Wahl (Betrieb in zwei Bundesländern). Hier wird nur gerechnet; gespeichert wird in lib/feiertagKonto.ts. Das Dashboard hat
// dieselbe Datei. Eine neue Wahl ändert nie von selbst gespeicherte Termine: offeneFragen() nennt sie, geändert wird nach einem Ja.
import type { Tonnenleistung as Service } from './festeTermine';
import { GEBIETE, type Gebiet, istGebiet } from './feiertage';
import { mitGebiet, type Rausstellen, type TerminListe, umstellen, type Umstellung, umstellungen } from './abfuhrkalender';
import type { Day } from './turnus';

export interface FeiertagWahl {
  /** Vorgabe für alle Objekte. null = noch nie gewählt, '' = bewusst nur 25. Dezember und Neujahr */
  g: Gebiet | null;
  /** Frühere Vorgaben: Damit gerechnete Termine erkennt die App weiter als ihre eigenen */
  v: Gebiet[];
  /** Objekte mit einer anderen Wahl, je Gebiet die Kurzform der Objekt-IDs */
  o: Record<Gebiet, string[]>;
}
export const LEERE_WAHL: FeiertagWahl = { g: null, v: [], o: {} };

/**
 * Das Konto reist in jeder Anfrage mit (Anmelde-Token) und muss klein bleiben: von der Objekt-ID nur der Anfang, und höchstens so
 * viele abweichende Objekte. Darüber wird nichts mehr gemerkt, für diese Objekte gilt beim nächsten Mal wieder die Vorgabe.
 */
export const MAX_OBJEKTE = 300;
const kurz = (id: string): string => id.slice(0, 8);
const gueltig = (g: unknown): g is Gebiet => g === '' || istGebiet(g);

/** Aus dem Konto oder vom Handy lesen. Alles Unbekannte (auch aus einer neueren Fassung) zählt als nicht gewählt. */
export function leseWahl(x: unknown): FeiertagWahl {
  const w = (x && typeof x === 'object' ? x : {}) as Partial<Record<keyof FeiertagWahl, unknown>>;
  const o: FeiertagWahl['o'] = {};
  if (w.o && typeof w.o === 'object') for (const [g, ids] of Object.entries(w.o)) if (gueltig(g) && Array.isArray(ids)) o[g] = ids.filter((i): i is string => typeof i === 'string');
  return { g: gueltig(w.g) ? w.g : null, v: Array.isArray(w.v) ? w.v.filter(istGebiet) : [], o };
}
export const gebietFuer = (w: FeiertagWahl, objekt: string | undefined): Gebiet =>
  (objekt ? Object.keys(w.o).find((g) => w.o[g].includes(kurz(objekt))) : undefined) ?? w.g ?? '';
/** Alle Gebiete, mit denen gespeicherte Termine gerechnet sein können */
export const bekannteGebiete = (w: FeiertagWahl): Gebiet[] => [...new Set([w.g ?? '', ...w.v, ...Object.keys(w.o)])].filter((g) => g !== '');

const frueher = (w: FeiertagWahl, dazu: Gebiet[], ohne: Gebiet[]): Gebiet[] => [...new Set([...dazu, ...w.v])].filter((g) => istGebiet(g) && !ohne.includes(g)).slice(0, 6);
/** Neue Vorgabe für alle Objekte, die keine eigene Wahl haben */
export const mitVorgabe = (w: FeiertagWahl, g: Gebiet): FeiertagWahl => ({ ...w, g, v: frueher(w, [w.g ?? ''], [g]) });
/** Andere Wahl nur für diese Objekte. Gibt es noch keine Vorgabe, wird die erste Wahl zur Vorgabe. */
export function mitObjekten(w: FeiertagWahl, objekte: string[], g: Gebiet): FeiertagWahl {
  if (w.g === null) return mitVorgabe(w, g);
  const ids = objekte.map(kurz);
  const o: FeiertagWahl['o'] = {};
  for (const [k, l] of Object.entries(w.o)) {
    const rest = l.filter((i) => !ids.includes(i));
    if (rest.length) o[k] = rest;
  }
  const v = frueher(w, objekte.map((p) => gebietFuer(w, p)), [w.g, g]);
  if (g !== w.g) {
    const frei = MAX_OBJEKTE - Object.values(o).reduce((n, l) => n + l.length, 0);
    const neu = [...(o[g] ?? []), ...ids.slice(0, Math.max(0, frei))];
    if (neu.length) o[g] = neu;
  }
  return { ...w, v, o };
}
/** Regel samt Feiertagen für ein Objekt */
export const regelFuer = (w: FeiertagWahl, r: Rausstellen, objekt: string | undefined): Rausstellen => mitGebiet(r, gebietFuer(w, objekt));

/** Eine Tonne, bei der sich mit den gewählten Feiertagen Rausstelltage ändern würden */
export interface Frage {
  service: Service;
  tage: Umstellung[];
  /** Der neue Tag wäre schon vorbei: Es bleibt beim bisherigen, die App sagt es */
  vorbei: Umstellung[];
}
/** „So lassen“ gilt für genau diesen Termin mit genau diesem neuen Tag */
export const frageKey = (s: Pick<Service, 'id'>, x: Umstellung): string => `${s.id}|${x.abfuhr}|${x.bisher}|${x.jetzt}`;
/**
 * @param tonnen    laufende Tonnen (lib/rausstellen.ts laufendeTonnen)
 * @param erledigt  Leistungen, die heute schon gemacht sind
 * @param gelassen  Antworten „So lassen“ (frageKey)
 */
export function offeneFragen(tonnen: Service[], w: FeiertagWahl, heute: Day, erledigt: ReadonlySet<string>, gelassen: ReadonlySet<string> = new Set()): Frage[] {
  if (w.g === null) return [];
  return tonnen.flatMap((service) => {
    const { tage, vorbei } = umstellungen(service, gebietFuer(w, service.propertyId), heute, erledigt.has(service.id), bekannteGebiete(w));
    const offen = tage.filter((x) => !gelassen.has(frageKey(service, x)));
    return offen.length || vorbei.length ? [{ service, tage: offen, vorbei }] : [];
  });
}
/** Zeilen für die Frage: gleiche Tonne, gleicher Termin → einmal, mit der Zahl der Objekte. Nach Datum. */
export function frageZeilen(fragen: Frage[], welche: 'tage' | 'vorbei' = 'tage'): (Umstellung & { name: string; n: number })[] {
  const m = new Map<string, Umstellung & { name: string; n: number }>();
  for (const f of fragen)
    for (const x of f[welche]) {
      const name = f.service.name.trim();
      const key = `${name}|${x.abfuhr}|${x.bisher}|${x.jetzt}`;
      const da = m.get(key);
      if (da) da.n++;
      else m.set(key, { ...x, name, n: 1 });
    }
  return [...m.values()].sort((a, b) => a.abfuhr.localeCompare(b.abfuhr) || a.name.localeCompare(b.name));
}
/** Nach dem Ja: die frisch geladenen Leistungen mit genau den gezeigten Änderungen. Hat inzwischen jemand etwas geändert, bleibt das. */
export function angepasst(frisch: Service[], ja: Frage[]): Service[] {
  return ja.flatMap((f) => {
    const s = frisch.find((x) => x.id === f.service.id);
    if (!s || !s.active || s.cadence !== 'dates') return [];
    const neu: TerminListe = umstellen(s, f.tage);
    return JSON.stringify(neu.dueDates) === JSON.stringify(s.dueDates ?? []) ? [] : [{ ...s, ...neu }];
  });
}

/** Reihenfolge der Auswahl: das eigene Land zuerst */
export function gebietListe(land: string): Gebiet[] {
  const alle = Object.keys(GEBIETE);
  return land === 'AT' ? alle : [...alle.filter((g) => g !== 'AT'), 'AT'];
}
/** Feiertage gibt es zur Wahl für Betriebe in Deutschland und Österreich, und überall, wo schon gewählt wurde */
export const feiertageMoeglich = (land: string | undefined, w: FeiertagWahl): boolean => land === 'DE' || land === 'AT' || w.g !== null;
