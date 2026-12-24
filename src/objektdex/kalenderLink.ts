// Kalender-Link (App ab 1.1.12): Manche Entsorger geben statt der Datei einen dauerhaften Link aus. Die App liest ihn einmal in der
// Woche und zieht die Termine nach. Das Dashboard ruft ihn nicht ab, es braucht nur zu wissen, welche Leistungen daran hängen.
// Alles unter dem Strich ist Zeile für Zeile dasselbe wie in der App (lib/kalenderLink.ts). Bitte immer dort ändern und übernehmen.
// Der Link ist vertraulich (oft stecken Straße und Hausnummer darin): nie anzeigen und nie in Meldungen oder Protokolle.
import { RAUSSTELLEN, type Rausstellart, type Tonnenart } from './abfuhrkalender.ts';
import { type Gebiet, istGebiet } from './feiertage.ts';
import { type FeiertagWahl, gebietFuer } from './feiertagWahl.ts';
import type { Tonnenleistung } from './festeTermine.ts';
import type { Day } from './turnus.ts';

/** Eine Leistung mit den Feldnamen der App */
export type Service = Tonnenleistung & { replacedBy?: string | null };
/** Zeile der Tabelle waste_link, nur was hier gebraucht wird */
export interface KalenderLink {
  id: string;
  url: string;
  gruppen: LinkGruppe[];
  /** letzter Versuch, letztes Mal gelesen (Zeitstempel des Servers) */
  geprueftAm: string;
  gelesenAm: string;
}
/** „Wann rausstellen?“ am Link, zu dem diese Leistung gehört (raus null = dort nicht vermerkt). null = gehört zu keinem Link */
export function linkWahl(links: readonly Pick<KalenderLink, 'gruppen'>[], services: Pick<Service, 'id' | 'active' | 'replacedBy' | 'cadence'>[], id: string): { raus: Rausstellart | null } | null {
  for (const g of links.flatMap((l) => l.gruppen)) {
    const dort = g.services.find((x) => jetzige(x, services)?.id === id);
    if (dort) return { raus: rausIn(g, dort) };
  }
  return null;
}

// ---------- wie in der App ----------

export interface LinkGruppe {
  /** Name im Kalender des Entsorgers (die Leistung darf anders heißen) */
  name: string;
  art: Tonnenart;
  /** Leistungen, die diese Termine bekommen (je Objekt eine) */
  services: string[];
  /** Abfuhrtage beim letzten Lesen, ab dem damaligen Tag */
  tage: Day[];
  /** Gewählt bei „Wann rausstellen?“: Wird eine Tonne nie montags geleert, sieht man es ihren Terminen nicht an */
  raus?: Rausstellart;
  /** Später bei einzelnen Leistungen anders gewählt (nur, was von `raus` abweicht) */
  wann?: Partial<Record<Rausstellart, string[]>>;
  /**
   * Leistungen, bei denen beim letzten Arbeitstag auch die Feiertage eines Gebiets zählen. Steht hier und nicht nur im Konto: Die App
   * prüft den Link am Handy irgendeines Verwalters, und der kann für seine Objekte ein anderes Bundesland gewählt haben.
   */
  gebiete?: Record<Gebiet, string[]>;
  /** steht nicht mehr im Kalender des Entsorgers (die eingetragenen Termine bleiben) */
  fehlt?: boolean;
}

export const LINK_KAPUTT_TAGE = 28;
export const TAG_MS = 86_400_000;

/** Steht das Jahr im Link, gilt er meist nur bis Silvester */
export function linkJahr(url: string, heute: Day): number | null {
  const jahr = Number(heute.slice(0, 4));
  const da = [jahr, jahr + 1].filter((j) => new RegExp(`(?:^|\\D)${j}(?=\\D|$|[01]\\d[0-3]\\d(?:\\D|$))`).test(url.replace(/^https:\/\/[^/]+/, '')));
  return da.length ? da[da.length - 1] : null;
}

export const alter = (zeit: string, jetzt: number): number => {
  const ms = jetzt - Date.parse(zeit);
  return Number.isFinite(ms) ? ms : Infinity;
};

/** Nach einer Pause läuft eine Leistung als Kopie weiter: zur jetzigen gehen. null = beendet oder gelöscht */
export function jetzige<S extends Pick<Service, 'id' | 'active' | 'replacedBy' | 'cadence'>>(id: string, services: S[]): S | null {
  let s = services.find((x) => x.id === id);
  for (let i = 0; s?.replacedBy && i < 20; i++) {
    const nach: string = s.replacedBy;
    s = services.find((x) => x.id === nach);
  }
  return s && s.active && s.cadence === 'dates' ? s : null;
}

export const gebietIn = (g: Pick<LinkGruppe, 'gebiete'>, id: string): Gebiet => Object.keys(g.gebiete ?? {}).find((k) => g.gebiete![k].includes(id)) ?? '';
/** Feld „gebiete“ neu zusammenstellen; ohne Feiertage fehlt es ganz */
function gebieteAus(ids: string[], gebiet: (id: string) => Gebiet): Pick<LinkGruppe, 'gebiete'> {
  const m: Record<Gebiet, string[]> = {};
  for (const id of ids) {
    const k = gebiet(id);
    if (istGebiet(k)) (m[k] ??= []).push(id);
  }
  return Object.keys(m).length ? { gebiete: m } : {};
}

/** Andere Feiertage gewählt: nur bei den Objekten ändern, für die sich die Wahl geändert hat. null = nichts zu speichern */
export function feiertageNachziehen(gruppen: LinkGruppe[], services: Pick<Service, 'id' | 'propertyId'>[], alt: FeiertagWahl, neu: FeiertagWahl): LinkGruppe[] | null {
  let anders = false;
  const l = gruppen.map(({ gebiete, ...g }) => ({
    ...g,
    ...gebieteAus(g.services, (id) => {
      const war = gebietIn({ gebiete }, id);
      const p = services.find((s) => s.id === id)?.propertyId;
      if (!p || gebietFuer(alt, p) === gebietFuer(neu, p)) return war;
      if (gebietFuer(neu, p) !== war) anders = true;
      return gebietFuer(neu, p);
    }),
  }));
  return anders ? l : null;
}

// ---------- „Wann rausstellen?“ je Leistung ----------

export const rausIn = (g: Pick<LinkGruppe, 'raus' | 'wann'>, id: string): Rausstellart | null => RAUSSTELLEN.find((r) => g.wann?.[r]?.includes(id)) ?? g.raus ?? null;
/** Feld „wann“ neu zusammenstellen: nur, was von `raus` abweicht; sonst fehlt es ganz */
function wannAus(ids: string[], raus: Rausstellart | undefined, wahl: (id: string) => Rausstellart | null): Pick<LinkGruppe, 'wann'> {
  const m: Partial<Record<Rausstellart, string[]>> = {};
  for (const id of ids) {
    const r = wahl(id);
    if (r && r !== raus) (m[r] ??= []).push(id);
  }
  return Object.keys(m).length ? { wann: m } : {};
}
/**
 * „Wann rausstellen?“ bei Leistungen geändert: Neue Termine aus dem Link rechnen ab jetzt damit. Auch dann speichern, wenn sich kein
 * Termin geändert hat, denn genau dann sieht man die Wahl den Terminen nicht an.
 * @param services  alle Leistungen, auch beendete: Nach einer Pause steht am Link noch die frühere
 * @param ids       die geänderten Leistungen
 * @returns null = nichts zu speichern
 */
export function rausNachziehen(gruppen: LinkGruppe[], services: Pick<Service, 'id' | 'active' | 'replacedBy' | 'cadence'>[], ids: string[], neu: Rausstellart): LinkGruppe[] | null {
  const geaendert = new Set(ids.flatMap((id) => jetzige(id, services)?.id ?? []));
  let anders = false;
  const l = gruppen.map(({ wann, ...g }) => ({
    ...g,
    ...wannAus(g.services, g.raus, (id) => {
      const war = rausIn({ raus: g.raus, wann }, id);
      if (!geaendert.has(jetzige(id, services)?.id ?? '')) return war;
      if (war !== neu) anders = true;
      return neu;
    }),
  }));
  return anders ? l : null;
}
