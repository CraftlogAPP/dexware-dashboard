// ObjektDex — Abfuhrkalender einlesen: aus den gelesenen Abfällen (abfuhrkalender.ts) wird je Abfall eine Leistung mit festen
// Terminen. Hat das Objekt schon feste Termine mit diesem Namen, kommen die neuen Tage dort hinein, statt dass eine zweite Leistung
// entsteht. Heißt dieselbe Tonne dort anders, wird gefragt. Gleich wie in der App (AbfuhrkalenderScreen). Ein Plan kann für mehrere Objekte auf einmal gelten.
import { artVon, ausAbfuhrTagen, gleicherName, gleicheTonnen, mitGebiet, paare, RAUSSTELLEN, rausstellenVon, tonnenart, type Rausstellart, type Rausstellen, type TerminListe, type Tonnenart, type TonnenFrage } from './abfuhrkalender.ts';
import type { OdData } from './data.ts';
import type { Gebiet } from './feiertage.ts';
import { angepasst, bekannteGebiete, gebietFuer, LEERE_WAHL, type FeiertagWahl, type Frage } from './feiertagWahl.ts';
import { alsSpalten, alsTonnenleistung, istTonne, listeVon, terminSpalten, type Tonnenleistung } from './festeTermine.ts';
import { alsTurnus } from './heute.ts';
import { addDays, cadenceText, type Day } from './turnus.ts';
import type { OdService, ServiceInput } from './types.ts';
import type { OdLeistungNeu } from './uebernahme.ts';

export interface AbfallZeile {
  /** Name aus der Datei (fest, auch wenn der Nutzer umbenennt); von Hand angelegt: eigene Kennung */
  schluessel: string;
  art: Tonnenart;
  /** Abfuhrtage */
  tage: Day[];
  /** erster und letzter Tag in der Datei, auch vergangene */
  von: Day;
  bis: Day;
  an: boolean;
  name: string;
}
/** Feste Termine aller laufenden Tonnen (eines Objekts oder des ganzen Betriebs): Daran zeigt sich, wann hier rausgestellt wird */
export const tonnenTermine = (services: readonly OdService[], propertyId?: string): TerminListe[] =>
  laufendeTonnen(services).filter((s) => !propertyId || s.property_id === propertyId).map(listeVon);
const laufendeTonnen = (services: readonly OdService[]) => services.filter((s) => s.active && s.cadence === 'dates' && istTonne(s));
/** Laufende Tonnen dieser Objekte, wie feiertagWahl.ts sie braucht */
export const tonnenAn = (services: readonly OdService[], objektIds: readonly string[]): Tonnenleistung[] =>
  laufendeTonnen(services).filter((s) => objektIds.includes(s.property_id)).map(alsTonnenleistung);

/** Von Hand ausgewählte Tage ersetzen keinen Zeitraum, sie kommen nur dazu */
export const NUR_DAZU: { von: Day; bis: Day } = { von: '9999-12-31', bis: '0000-01-01' };
const ausDatei = (z: AbfallZeile) => z.von <= z.bis;

/** Die Datei nennt den Abend davor (n = 1, zurück −1): Abfuhr ist jeweils am Tag danach. Von Hand Angelegtes bleibt. */
export const tageVerschieben = (zeilen: readonly AbfallZeile[], n: number, heute: Day): AbfallZeile[] =>
  zeilen.map((z) => (n && ausDatei(z) ? { ...z, tage: z.tage.map((d) => addDays(d, n)).filter((d) => d >= heute), von: addDays(z.von, n), bis: addDays(z.bis, n) } : z));

/** Vorhandene Leistung mit anderen Terminen: Alles andere bleibt, wie es ist */
const mitTerminen = (s: OdService, termine: { due_dates: Day[]; due_until: Day[] }): ServiceInput & { id: string } => ({
  id: s.id,
  property_id: s.property_id,
  name: s.name,
  cadence: 'dates',
  weekdays: [],
  month_day: null,
  start_on: s.start_on,
  notes: s.notes,
  ...termine,
});
/** „Termine anpassen?“ mit Ja beantwortet. `services` frisch gelesen: Geändert wird nur, was noch so dasteht wie gezeigt. */
export async function termineAnpassen(services: readonly OdService[], ja: Frage[], data: Pick<OdData, 'saveService'>): Promise<void> {
  for (const neu of angepasst(services.map(alsTonnenleistung), ja)) {
    const bisher = services.find((s) => s.id === neu.id)!;
    await data.saveService(mitTerminen(bisher, alsSpalten(neu)), undefined, [bisher]);
  }
}

export type Auftrag = { art: 'neu'; zeile: OdLeistungNeu } | { art: 'ersetzen'; eingabe: ServiceInput & { id: string }; bisher: OdService };

type Tonne = Pick<AbfallZeile, 'name' | 'art' | 'tage' | 'von' | 'bis'> & { id: string };
/** Angekreuzte Zeilen; zwei mit gleichem Namen (umbenannt) sind eine Tonne mit allen Tagen */
function angekreuzt(zeilen: readonly AbfallZeile[]): Tonne[] {
  const out: Tonne[] = [];
  for (const z of zeilen) {
    if (!z.an) continue;
    const da = out.find((x) => gleicherName(x.name, z.name));
    if (da) {
      da.tage = [...new Set([...da.tage, ...z.tage])].sort();
      if (z.von < da.von) da.von = z.von;
      if (z.bis > da.bis) da.bis = z.bis;
    } else out.push({ id: z.schluessel, name: z.name.trim(), art: z.art === 'sonst' ? tonnenart(z.name) : z.art, tage: [...z.tage], von: z.von, bis: z.bis });
  }
  return out;
}

/** Antworten auf „Ist das dieselbe Tonne?“ (fehlt = noch offen) */
export type Antworten = Record<string, boolean | undefined>;
/** Neue Tonnen, die es an den gewählten Objekten schon mit festen Terminen gibt (Regeln: gleicheTonnen) */
export function gleicheAnObjekten(objektIds: readonly string[], services: readonly OdService[], zeilen: readonly AbfallZeile[], antworten: Antworten): { bekommen: string[]; fragen: TonnenFrage[] } {
  const neu = angekreuzt(zeilen);
  const g = gleicheTonnen(neu, laufende(services), [...objektIds], antworten);
  return { fragen: g.fragen, bekommen: [...new Set(neu.flatMap((t) => objektIds.flatMap((o) => g.ziel(t.id, o)?.name.trim() ?? [])))] };
}
const laufende = (services: readonly OdService[]) => services.filter((s) => s.active && s.cadence === 'dates').map((s) => ({ id: s.id, name: s.name, propertyId: s.property_id, leistung: s }));

/**
 * „Mülltonnen raus/rein (jeden Dienstag)“ würde neben dem neuen Kalender weiterlaufen, dann wäre jede Tonne doppelt fällig.
 * Ebenso eine Leistung ohne feste Termine, die schon so heißt wie ein angekreuzter Abfall.
 */
export const alteTonnenLeistungen = (propertyId: string, services: readonly OdService[], zeilen: readonly AbfallZeile[]): OdService[] =>
  services.filter((s) => s.active && s.property_id === propertyId && s.cadence !== 'dates' && (s.template_key === 'bins' || zeilen.some((z) => z.an && gleicherName(z.name, s.name))));

export interface AlteGruppe {
  key: string;
  name: string;
  /** „Jeden Dienstag“ */
  turnus: string;
  nachBedarf: boolean;
  liste: OdService[];
}
/** Alte Tonnen-Leistungen der gewählten Objekte: je Name und Rhythmus wird einmal gefragt, nicht je Objekt */
export function alteGruppen(objektIds: Iterable<string>, services: readonly OdService[], zeilen: readonly AbfallZeile[]): AlteGruppe[] {
  const m = new Map<string, AlteGruppe>();
  for (const pid of objektIds)
    for (const s of alteTonnenLeistungen(pid, services, zeilen)) {
      const name = s.name.trim();
      const turnus = cadenceText(alsTurnus(s));
      const key = `${name}|${turnus}`;
      const g = m.get(key) ?? { key, name, turnus, nachBedarf: s.cadence === 'on_demand', liste: [] };
      g.liste.push(s);
      m.set(key, g);
    }
  return [...m.values()];
}

/** Erster Tag, an dem mit dem neuen Kalender etwas rauszustellen ist */
export const ersterRausstellTag = (zeilen: readonly AbfallZeile[], wann: Rausstellen, heute: Day): Day | null =>
  ausAbfuhrTagen(zeilen.filter((z) => z.an).flatMap((z) => z.tage), wann, heute).dueDates[0] ?? null;

/** @param neueId feste Kennung je Abfall — ein zweiter Versuch nach verlorener Antwort legt nichts doppelt an */
export function abfuhrAuftraege(x: {
  zeilen: readonly AbfallZeile[];
  wann: Rausstellart;
  /** Feiertage, die der Nutzer hier für alle gewählten Objekte ausgesucht hat. null = jedes Objekt behält seine */
  gebiet?: Gebiet | null;
  /** gewählte Feiertage aus dem Konto */
  feier?: FeiertagWahl;
  services: readonly OdService[];
  propertyId: string;
  heute: Day;
  neueId: (schluessel: string) => string;
  antworten: Antworten;
  /** Leistungen, die heute schon erledigt sind */
  heuteGetan: ReadonlySet<string>;
}): Auftrag[] {
  const neu = angekreuzt(x.zeilen);
  const { ziel } = gleicheTonnen(neu, laufende(x.services), [x.propertyId], x.antworten);
  const feier = x.feier ?? LEERE_WAHL;
  const regel = mitGebiet(x.wann, x.gebiet ?? gebietFuer(feier, x.propertyId));
  const sort = 1 + Math.max(-1, ...x.services.filter((s) => s.property_id === x.propertyId).map((s) => s.sort));
  let n = 0;
  return neu.map((z): Auftrag => {
    const bisher = ziel(z.id, x.propertyId)?.leistung;
    if (bisher)
      return {
        art: 'ersetzen',
        bisher,
        // ein neuer Kalender ersetzt nur den Zeitraum, den er selbst nennt
        eingabe: mitTerminen(bisher, terminSpalten(listeVon(bisher), z.tage, regel, x.heute, x.heuteGetan.has(bisher.id), z, bekannteGebiete(feier))),
      };
    return {
      art: 'neu',
      zeile: {
        id: x.neueId(z.id),
        property_id: x.propertyId,
        name: z.name,
        template_key: 'bins',
        cadence: 'on_demand',
        weekdays: [],
        month_day: null,
        start_on: x.heute,
        sort: sort + n++,
        notes: null,
        ...terminSpalten(listeVon(null), z.tage, regel, x.heute),
      },
    };
  });
}

export interface AndereTage {
  name: string;
  /** so viele künftige Abfuhren haben danach einen anderen Rausstelltag */
  n: number;
  /** die erste davon */
  abfuhr: Day;
  bisher: Day;
  jetzt: Day;
}
type PlanFuerObjekte = Omit<Parameters<typeof abfuhrAuftraege>[0], 'propertyId' | 'neueId'> & { objektIds: readonly string[] };
/**
 * Vorhandene Tonnen, die nach dem Übernehmen an anderen Tagen rausgestellt werden als bisher, weil oben eine andere Einstellung
 * gewählt ist. Gerechnet aus dem, was wirklich gespeichert würde. Je Name eine Zeile, auch bei mehreren Objekten.
 */
export function andereTage(x: PlanFuerObjekte): AndereTage[] {
  const m = new Map<string, AndereTage>();
  for (const propertyId of x.objektIds)
    for (const a of abfuhrAuftraege({ ...x, propertyId, neueId: (k) => k })) {
      if (a.art !== 'ersetzen') continue;
      const vorher = listeVon(a.bisher);
      const jetzt = new Map(paare(listeVon(a.eingabe)).map(([raus, abfuhr]) => [abfuhr, raus]));
      const anders = paare(vorher).filter(([raus, abfuhr]) => abfuhr >= x.heute && jetzt.has(abfuhr) && jetzt.get(abfuhr) !== raus);
      if (!anders.length) continue;
      const name = a.bisher.name.trim();
      const da = m.get(name);
      if (da) da.n += anders.length;
      else m.set(name, { name, n: anders.length, abfuhr: anders[0][1], bisher: anders[0][0], jetzt: jetzt.get(anders[0][1])! });
    }
  return [...m.values()];
}
/** Was im Formular eingestellt ist. gebiet null = jedes Objekt behält die Feiertage, die für es gelten */
export interface Einstellung {
  wann: Rausstellart;
  gebiet: Gebiet | null;
}
/**
 * Die erste Einstellung, bei der alle vorhandenen Termine bleiben, wie sie sind: zuerst eine andere Zeit zum Rausstellen, dann andere
 * Feiertage. null = gibt es nicht, die Objekte sind verschieden eingestellt
 * @param mitFeiertagen  Der Betrieb kann Feiertage wählen
 */
export function bleibtBei(x: PlanFuerObjekte, gemerkt: Rausstellart | null, mitFeiertagen = false): Einstellung | null {
  const feier = x.feier ?? LEERE_WAHL;
  const gebiet = x.gebiet ?? null;
  const ueblich = artVon(rausstellenVon(x.objektIds.flatMap((id) => tonnenTermine(x.services, id)), x.heute, tonnenTermine(x.services), gemerkt, gebietFuer(feier, x.objektIds[0])));
  const moeglich: Einstellung[] = [
    ...[ueblich, ...RAUSSTELLEN].map((wann) => ({ wann, gebiet })),
    ...(mitFeiertagen && x.wann === 'arbeitstag' ? ['', ...bekannteGebiete(feier)].map((g): Einstellung => ({ wann: 'arbeitstag', gebiet: g })) : []),
  ];
  return moeglich.find((e) => !andereTage({ ...x, ...e }).length) ?? null;
}

/** Nach zwei Fehlern hintereinander liegt es nicht am Objekt, sondern an der Verbindung oder am Konto */
const FEHLER_AM_STUECK = 2;

export interface Uebernahme {
  /** Objekte, bei denen alles gespeichert ist */
  fertig: string[];
  /** Objekte, bei denen etwas fehlt oder die noch nicht an der Reihe waren */
  offen: string[];
  /** erste Meldung dazu */
  grund: string | null;
  /** vorhandene Leistungen, deren Termine jetzt gespeichert sind */
  geaendert: string[];
}
/**
 * Plan für mehrere Objekte speichern, eines nach dem anderen: neue Leistungen in einem Schritt, vorhandene bekommen die Tage,
 * zuletzt enden die alten. So hat ein Objekt nach einem Abbruch entweder noch die alte Leistung oder schon beides, nie eine Lücke.
 * `services` muss frisch gelesen sein: Was ein früherer Versuch schon angelegt hat, wird dann ergänzt statt verdoppelt.
 */
export async function planSpeichern(x: {
  objektIds: readonly string[];
  zeilen: readonly AbfallZeile[];
  wann: Rausstellart;
  gebiet?: Gebiet | null;
  feier?: FeiertagWahl;
  services: readonly OdService[];
  heute: Day;
  heuteGetan: ReadonlySet<string>;
  /** alte Leistungen, die enden sollen */
  beenden: ReadonlySet<string>;
  neueId: (propertyId: string, schluessel: string) => string;
  antworten: Antworten;
  data: Pick<OdData, 'createServices' | 'saveService' | 'setServiceActive'>;
  /** nach jedem Objekt */
  fortschritt?: (erledigt: number) => void;
}): Promise<Uebernahme> {
  const erg: Uebernahme = { fertig: [], offen: [], grund: null, geaendert: [] };
  let hintereinander = 0;
  for (const [i, pid] of x.objektIds.entries()) {
    if (hintereinander >= FEHLER_AM_STUECK) {
      erg.offen.push(pid);
      continue;
    }
    try {
      const auftraege = abfuhrAuftraege({ ...x, propertyId: pid, neueId: (k) => x.neueId(pid, k) });
      const neu = auftraege.flatMap((a) => (a.art === 'neu' ? [a.zeile] : []));
      if (neu.length) await x.data.createServices(neu);
      for (const a of auftraege) {
        if (a.art !== 'ersetzen') continue;
        await x.data.saveService(a.eingabe, undefined, [a.bisher]);
        if (a.eingabe.id) erg.geaendert.push(a.eingabe.id);
      }
      for (const s of alteTonnenLeistungen(pid, x.services, x.zeilen)) if (x.beenden.has(s.id)) await x.data.setServiceActive(s.id, false);
      erg.fertig.push(pid);
      hintereinander = 0;
    } catch (e) {
      erg.offen.push(pid);
      erg.grund ??= e instanceof Error ? e.message : String(e);
      hintereinander++;
    }
    x.fortschritt?.(i + 1);
  }
  return erg;
}
