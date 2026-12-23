// Prüfabstand nach dem Land des Betriebs — dieselbe Rechnung wie die Apps (mobile/src/lib/pruefabstand.ts).
// Es gilt die Frist der App (cfg.dueIntervalDays); nur wo die Landestabelle (src/<app>/recht.ts → vorgabe) für ein Land einen
// anderen Abstand nennt, gilt dieser — z. B. RegalDex in Bulgarien 6 statt 12 Monate, ToreDex in Frankreich 6 Monate für
// kraftbetätigte Tore. Deutschland, Österreich, die Schweiz und Betriebe ohne Land rechnen immer wie bisher: fristRegel
// liefert dort nichts, und jede Seite nimmt ihren alten Weg (tests/laender-frist.test.mjs).
// Ohne React und mit Dateiendungen: Die Tests laden diese Datei direkt mit Node.
import type { PruefConfig } from './config.ts';

/** Prüfabstand eines Landes: genau eins von beiden ist gesetzt. */
export interface Abstand {
  monate?: number;
  tage?: number;
}
export interface RechtVorgabe extends Abstand {
  /** true = vorgeschrieben, false = Empfehlung oder Untergrenze (im Text nie als Pflicht schreiben) */
  pflicht: boolean;
  /** gespeicherte Werte (z. B. Antrieb des Tors), für die sie gilt; fehlt die Liste, gilt sie für alle */
  gilt?: readonly string[];
}
type Fassungen = Readonly<Record<string, string>>;
export interface RechtLand {
  /** in der Sprache des Landes (Belgien: zwei Fassungen); null = kein belegter Satz */
  satz: Fassungen | null;
  /** kurzer Zusatz für Überschriften, kann leer sein */
  kopf: string | Fassungen;
  /** z. B. „ersetzt nicht die Prüfung durch die zugelassene Stelle“ — im Bericht direkt unter dem Rechtssatz */
  hinweis?: Fassungen;
  vorgabe?: Readonly<Record<string, RechtVorgabe>>;
}
export type RechtTabelle = Readonly<Record<string, RechtLand>>;

/** Land des Betriebs als Kürzel in Großbuchstaben; leer, unbekannt oder keine Spalte = null */
export function landVon(org: Record<string, unknown> | null | undefined): string | null {
  const l = org?.land;
  return typeof l === 'string' && l.trim() ? l.trim().toUpperCase() : null;
}

/** Dort gelten die Fristen und Texte aus types.ts, immer. */
export const istDach = (land: string | null): boolean => land === 'DE' || land === 'AT' || land === 'CH';

/** Vorgabe des Landes für eine Prüfart oder null (dann die Frist der App). `wert` = gespeicherte Art der Einheit. */
export function landVorgabe(tabelle: RechtTabelle, land: string | null, pruefart: string, wert?: string | null): RechtVorgabe | null {
  if (!land || istDach(land)) return null;
  const v = tabelle[land]?.vorgabe?.[pruefart];
  return v && (!v.gilt || (wert != null && v.gilt.includes(wert))) ? v : null;
}

/** Nächster Termin als LOKALER Kalendertag. Monate laufen über den Kalender (05.11. → 05.05., 31.08. → 28.02.), sonst Tage. */
export function naechsterTag(von: Date, a: Abstand): Date {
  if (a.monate) {
    const t = new Date(von.getFullYear(), von.getMonth() + a.monate, 1);
    t.setDate(Math.min(von.getDate(), new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate()));
    return t;
  }
  return new Date(von.getFullYear(), von.getMonth(), von.getDate() + (a.tage ?? 0));
}

type FristCfg = Pick<PruefConfig, 'dueKind'> & Partial<Pick<PruefConfig, 'dueDate' | 'landRecht'>>;
export type FristRegel = (last: Date, row?: Record<string, unknown>) => Date | null;

/**
 * Eigene Frist-Regel dieses Betriebs: Fälligkeitstag nach einer Prüfung am Tag `last` (row = Stammdaten der Einheit).
 * undefined oder null als Ergebnis = die feste Frist in Tagen gilt, wie bisher.
 */
export function fristRegel(cfg: FristCfg, org: Record<string, unknown>): FristRegel | undefined {
  const eigene = cfg.dueDate;
  if (eigene) return (last, row) => eigene(last, org, row);
  const recht = cfg.landRecht;
  const land = landVon(org);
  if (!recht || !land || istDach(land) || !recht.tabelle[land]?.vorgabe?.[cfg.dueKind]) return undefined;
  return (last, row) => {
    const v = landVorgabe(recht.tabelle, land, cfg.dueKind, wertVon(recht, row));
    return v ? naechsterTag(last, v) : null;
  };
}

/** Kann es Prüfungen mit Termin aus einem Prüfplan geben? Nur dann werden die Messwerte dafür mitgeladen (nie in DE, AT, CH). */
export function mitPlan(cfg: Partial<Pick<PruefConfig, 'planTermin'>>, org: Record<string, unknown> | object | null | undefined): boolean {
  const land = landVon(org as Record<string, unknown> | null | undefined);
  return !!cfg.planTermin && !!land && !istDach(land);
}

/** Gespeicherte Art der Einheit, auf die sich `gilt` bezieht (ToreDex: Antrieb). */
function wertVon(recht: NonNullable<PruefConfig['landRecht']>, row: Record<string, unknown> | undefined): string | null {
  const w = recht.artSpalte ? row?.[recht.artSpalte] : null;
  return typeof w === 'string' ? w : null;
}

/** „alle 12 Monate“ / „alle 2 Jahre“ / „alle 7 Tage“ / „jeden Monat“ */
export function abstandText(a: Abstand): string {
  if (!a.monate) return a.tage === 1 ? 'jeden Tag' : `alle ${a.tage} Tage`;
  if (a.monate === 1) return 'jeden Monat';
  return a.monate > 12 && a.monate % 12 === 0 ? `alle ${a.monate / 12} Jahre` : `alle ${a.monate} Monate`;
}

/**
 * Tage, ab denen eine Prüfung im Land dieses Betriebs „bald fällig“ ist — für Texte; gerechnet wird je Termin (due.ts → vorlauf).
 * Gilt die kurze Frist nur für bestimmte Arten, zählt sie trotzdem: Der Satz „in den nächsten … Tagen nichts fällig“ muss für alle stimmen.
 */
export function vorlaufTage(cfg: FristCfg, org: Record<string, unknown>, soonDays: number): number {
  const land = landVon(org);
  const v = land && !istDach(land) ? cfg.landRecht?.tabelle[land]?.vorgabe?.[cfg.dueKind] : undefined;
  return v ? Math.min(soonDays, Math.floor((v.tage ?? (v.monate ?? 0) * 30) / 2)) : soonDays;
}

/** Dasselbe als Text für die Regelzeile im Excel: „30 Tagen“, bei kurzer Frist für bestimmte Arten „30 Tagen (bei der kürzeren Frist 15)“ */
export function vorlaufText(cfg: FristCfg, org: Record<string, unknown>, soonDays: number): string {
  const tage = vorlaufTage(cfg, org, soonDays);
  const gilt = cfg.landRecht?.tabelle[landVon(org) ?? '']?.vorgabe?.[cfg.dueKind]?.gilt;
  return gilt && tage < soonDays ? `${soonDays} Tagen (bei der kürzeren Frist ${tage})` : `${tage} Tagen`;
}

/**
 * Frist als Text, wenn das Land eine eigene hat — sonst null (dann der bisherige Text aus den Tagen).
 * Gilt sie nur für bestimmte Arten: „alle 6 Monate (kraftbetätigt), sonst alle 12 Monate“ (`sonst` = Text der App-Frist).
 */
export function landFristText(cfg: FristCfg, org: Record<string, unknown>, sonst: string): string | null {
  const land = landVon(org);
  if (cfg.dueDate || !cfg.landRecht || !land || istDach(land)) return null;
  const v = cfg.landRecht.tabelle[land]?.vorgabe?.[cfg.dueKind];
  if (!v) return null;
  return v.gilt ? `${abstandText(v)} (${v.gilt.map((g) => g.toLocaleLowerCase('de')).join(', ')}), sonst ${sonst}` : abstandText(v);
}
