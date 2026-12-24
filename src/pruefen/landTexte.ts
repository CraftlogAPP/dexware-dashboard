// Texte je Land des Betriebs. Die Hinweise in types.ts nennen deutsche Regeln und Maße (DIN, ASR, DGUV, „30 cm“) und die
// Fristen aus Deutschland, Österreich und der Schweiz. In anderen Ländern wären sie falsch: Dort gelten die neutralen
// Fassungen der Apps (config.ts → neutral), der Prüfabstand kommt aus der Landestabelle (src/<app>/recht.ts).
// Deutschland, Österreich, die Schweiz und Betriebe ohne Land sehen immer die Texte aus types.ts, Zeichen für Zeichen.
// Ohne React und mit Dateiendungen: Die Tests laden diese Datei direkt mit Node (tests/land-texte.test.mjs).
import { abstandText, istDach, landVon, landVorgabe, type Abstand } from './abstand.ts';
import type { PruefConfig } from './config.ts';

/**
 * Neutrale Fassungen einer App — nur, was dort anders heißt; alles andere bleibt. Platzhalter in den Prüfarten:
 * {{abstand}} = „12 Monate“, {{takt}} = „alle 12 Monate“ (Vorgabe des Landes, sonst `tage` = Abstand der App).
 */
export interface NeutraleTexte {
  arten?: Readonly<Record<string, { label?: string; hint?: string; tage: number }>>;
  punkte?: Readonly<Record<string, { label?: string; hint?: string }>>;
  stufen?: Readonly<Record<string, string>>;
  qualifikation?: string;
}

/** Überschriften und Einleitungen: außerhalb von Deutschland, Österreich und der Schweiz ohne die Vorschrift in Klammern. */
export function ohneQuelle(land: string | null | undefined, text: string): string {
  const l = landVon({ land });
  return !l || istDach(l) ? text : text.replace(/ \((?:ASR|DIN|DGUV|BetrSichV|TRBS|DE: )[^()]*\)/g, '');
}

/** Volle Jahre in Tagen (365, 730) sind Kalendermonate, sonst Tage — wie in den Apps. */
const inMonaten = (tage: number): Abstand => (tage % 365 === 0 ? { monate: (tage / 365) * 12 } : { tage });
const dauer = (a: Abstand): string => (a.monate ? `${a.monate} ${a.monate === 1 ? 'Monat' : 'Monate'}` : `${a.tage} ${a.tage === 1 ? 'Tag' : 'Tage'}`);

/** Konfiguration mit den Texten für das Land dieses Betriebs; ohne neutrale Fassungen oder in DE, AT, CH dieselbe wie bisher. */
export function mitLand(cfg: PruefConfig, org: Record<string, unknown> | null | undefined): PruefConfig {
  const land = landVon(org);
  const n = cfg.neutral;
  if (!n || !land || istDach(land)) return cfg;
  return {
    ...cfg,
    kinds: cfg.kinds.map((k) => {
      const neu = n.arten?.[k.id];
      const a = neu && ((cfg.landRecht && landVorgabe(cfg.landRecht.tabelle, land, k.id)) ?? inMonaten(neu.tage));
      return {
        ...k,
        label: neu?.label ?? ohneQuelle(land, k.label),
        ...(neu?.hint && a ? { hint: neu.hint.replace('{{abstand}}', dauer(a)).replace('{{takt}}', abstandText(a)) } : {}),
      };
    }),
    checklist: cfg.checklist.map((c) => ({ ...c, label: ohneQuelle(land, c.label), ...n.punkte?.[c.id] })),
    severities: cfg.severities.map((s) => ({ ...s, hint: n.stufen?.[s.id] ?? s.hint })),
    labels: {
      ...cfg.labels,
      checklist: ohneQuelle(land, cfg.labels.checklist),
      qualificationExample: n.qualifikation ?? cfg.labels.qualificationExample,
    },
  };
}
