// Texte je Land des Betriebs. Die Hinweise in types.ts nennen deutsche Regeln und Maße (DIN, ASR, DGUV, „30 cm“) und die
// Fristen aus Deutschland, Österreich und der Schweiz. In anderen Ländern wären sie falsch: Dort gelten die neutralen
// Fassungen der Apps (config.ts → neutral), der Prüfabstand kommt aus der Landestabelle (src/<app>/recht.ts).
// Deutschland und Betriebe ohne Land sehen immer die Texte aus types.ts, Zeichen für Zeichen. Österreich und die Schweiz auch,
// nur ohne deutsche Vorschriften: Nennt ein Text eine, ohne dass Deutschland dabeisteht, gilt auch dort die neutrale Fassung (wie in den Apps).
// Ohne React und mit Dateiendungen: Die Tests laden diese Datei direkt mit Node (tests/land-texte.test.mjs).
import { abstandText, istDach, landVon, landVorgabe, type Abstand } from './abstand.ts';
import type { PruefConfig } from './config.ts';

/**
 * Neutrale Fassungen einer App — nur, was dort anders heißt; alles andere bleibt. Platzhalter in den Prüfarten:
 * {{abstand}} = „12 Monate“, {{abstandDativ}} = „12 Monaten“, {{takt}} = „alle 12 Monate“ (Vorgabe des Landes, sonst `tage` = Abstand der App).
 */
export interface NeutraleTexte {
  arten?: Readonly<Record<string, NeutraleArt>>;
  punkte?: Readonly<Record<string, { label?: string; hint?: string }>>;
  stufen?: Readonly<Record<string, string>>;
  /** Überschrift der Ampel-Stufen */
  ampel?: string;
  qualifikation?: string;
}
export interface NeutraleArt {
  label?: string;
  /** Kurzname für Schildchen, Spaltenköpfe und Fälligkeiten */
  short?: string;
  hint?: string;
  /** statt `hint`, wo das Land den Abstand vorschreibt (RegalDex Bulgarien) */
  hintPflicht?: string;
  /** statt `hint`, wo der Abstand des Landes nur für einen Teil gilt: {{eigen}} dafür, {{sonst}} für alles andere (ToreDex Frankreich) */
  hintGeteilt?: string;
  tage: number;
}

/** Nennt der Text eine deutsche Vorschrift, ohne dass Deutschland dabeisteht („DE: …“)? DIN EN gilt auch in Österreich und der Schweiz. */
const nurDeutsch = (text: string): boolean => /BetrSichV|DGUV|TRBS|ArbSchG|\bASR\b|\bDIN\b(?! EN)/.test(text) && !/\bDE[: ]|Deutschland/.test(text);
/** Bleibt der bisherige Text? In Deutschland und ohne Land immer, in Österreich und der Schweiz ohne deutsche Vorschrift, sonst nie. */
const bleibt = (l: string | null, text: string): boolean => !l || l === 'DE' || (istDach(l) && !nurDeutsch(text));

/** Überschriften und Einleitungen: außerhalb von Deutschland, Österreich und der Schweiz ohne die Vorschrift in Klammern, dort ohne die deutsche. */
export function ohneQuelle(land: string | null | undefined, text: string): string {
  const l = landVon({ land });
  return text.replace(/ \((?:Ablegekriterien nach |Ampel nach )?(?:ASR|DIN|DGUV|BetrSichV|TRBS|DE: )[^()]*\)/g, (klammer) => (bleibt(l, klammer) ? klammer : ''));
}

/** Name einer Prüfart für Seiten, Excel-Listen und Bericht: außerhalb von DE, AT und CH der neutrale der App, dort nur statt eines Namens mit deutscher Vorschrift. `label` = der bisherige. */
export function artName(cfg: Pick<PruefConfig, 'neutral'>, land: string | null | undefined, art: string, label: string): string {
  const l = landVon({ land });
  return bleibt(l, label) ? label : cfg.neutral?.arten?.[art]?.label ?? ohneQuelle(l, label);
}

/** Kurzname einer Prüfart, wie artName: außerhalb von DE, AT und CH der neutrale der App, sonst `short` unverändert. */
export function artKurz(cfg: Pick<PruefConfig, 'neutral'>, land: string | null | undefined, art: string, short: string): string {
  const l = landVon({ land });
  return bleibt(l, short) ? short : cfg.neutral?.arten?.[art]?.short ?? short;
}

/** Name eines Prüfpunkts, wie artName. */
export function punktName(cfg: Pick<PruefConfig, 'neutral'>, land: string | null | undefined, id: string, label: string): string {
  const l = landVon({ land });
  return bleibt(l, label) ? label : cfg.neutral?.punkte?.[id]?.label ?? ohneQuelle(l, label);
}

/** Volle Jahre in Tagen (365, 730) sind Kalendermonate, sonst Tage — wie in den Apps. */
const inMonaten = (tage: number): Abstand => (tage % 365 === 0 ? { monate: (tage / 365) * 12 } : { tage });
const dauer = (a: Abstand): string => (a.monate ? `${a.monate} ${a.monate === 1 ? 'Monat' : 'Monate'}` : `${a.tage} ${a.tage === 1 ? 'Tag' : 'Tage'}`);
/** „nach 6 Monaten“, „mit 1 Monat“ */
const dauerDativ = (a: Abstand): string => dauer(a).replace(/(Monate|Tage)$/, '$1n');

/** Hinweis zu einer Prüfart mit dem Abstand des Landes; ohne neutrale Fassung undefined. */
function artHinweis(cfg: PruefConfig, land: string, art: string): string | undefined {
  const neu = cfg.neutral?.arten?.[art];
  if (!neu) return undefined;
  const vorgabe = cfg.landRecht?.tabelle[land]?.vorgabe?.[art];
  const sonst = inMonaten(neu.tage);
  if (vorgabe?.gilt && neu.hintGeteilt) return neu.hintGeteilt.replace('{{eigen}}', dauer(vorgabe)).replace('{{sonst}}', dauer(sonst));
  const eigen = cfg.landRecht ? landVorgabe(cfg.landRecht.tabelle, land, art) : null;
  const a = eigen ?? sonst;
  return ((eigen?.pflicht && neu.hintPflicht) || neu.hint)
    ?.replace('{{abstand}}', dauer(a))
    .replace('{{abstandDativ}}', dauerDativ(a))
    .replace('{{takt}}', abstandText(a));
}

/** Konfiguration mit den Texten für das Land dieses Betriebs; ohne neutrale Fassungen oder in Deutschland dieselbe wie bisher. */
export function mitLand(cfg: PruefConfig, org: Record<string, unknown> | null | undefined): PruefConfig {
  const land = landVon(org);
  const n = cfg.neutral;
  if (!n || !land || land === 'DE') return cfg;
  const text = <T extends string | undefined>(alt: T, neu: string | undefined): T | string => (bleibt(land, alt ?? '') ? alt : neu ?? alt);
  return {
    ...cfg,
    kinds: cfg.kinds.map((k) => ({ ...k, label: artName(cfg, land, k.id, k.label), short: artKurz(cfg, land, k.id, k.short), hint: text(k.hint, artHinweis(cfg, land, k.id)) })),
    checklist: cfg.checklist.map((c) => ({ ...c, label: punktName(cfg, land, c.id, c.label), hint: text(c.hint, n.punkte?.[c.id]?.hint) })),
    severities: cfg.severities.map((s) => ({ ...s, hint: text(s.hint, n.stufen?.[s.id]) })),
    labels: {
      ...cfg.labels,
      checklist: ohneQuelle(land, cfg.labels.checklist),
      severityTitle: text(cfg.labels.severityTitle, n.ampel),
      qualificationExample: text(cfg.labels.qualificationExample, n.qualifikation),
    },
  };
}
