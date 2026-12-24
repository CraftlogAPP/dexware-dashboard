// Zuordnung App-ID → Fälligkeits-Adapter. Apps ohne Fristen-Konzept
// (CraftDex/TourDex/DokuDex/SchutzDex) und externe (BaumDex) fehlen bewusst.

import type { DueAdapter } from './types';
import { feuerdexDue } from './feuerdex';
import { geruestdexDue } from './geruestdex';
import { leiterdexDue } from './leiterdex';
import { regaldexDue } from './regaldex';
import { spieldexDue } from './spieldex';
import { inSeason, winterdexDue } from './winterdex';
import { pruefdexDue } from './pruefdex';
import { kfzdexDue } from './kfzdex';
import { toredexDue } from './toredex';
import { gurtdexDue } from './gurtdex';
import { hebedexDue } from './hebedex';

export const ADAPTERS: Record<string, DueAdapter> = {
  feuerdex: feuerdexDue,
  geruestdex: geruestdexDue,
  leiterdex: leiterdexDue,
  regaldex: regaldexDue,
  spieldex: spieldexDue,
  winterdex: winterdexDue,
  pruefdex: pruefdexDue,
  kfzdex: kfzdexDue,
  toredex: toredexDue,
  gurtdex: gurtdexDue,
  hebedex: hebedexDue,
};

/**
 * Fristen-Prüfung einer App zum Zeitpunkt. WinterDex liest von Mai bis September nichts und gilt dann nicht als geprüft
 * (bis 24.12.2026 stand im Sommer „Nichts fällig in WinterDex“, ohne dass etwas gelesen wurde).
 */
export function fristenPruefung(appId: string, jetzt: Date = new Date()): DueAdapter | undefined {
  return appId === 'winterdex' && !inSeason(jetzt) ? undefined : ADAPTERS[appId];
}

/** Name in „Nicht geprüft: …“, mit Grund, wenn die App sonst geprüft wird */
export const nameUngeprueft = (app: { id: string; name: string }): string =>
  app.id === 'winterdex' ? `${app.name} (nur von Oktober bis April)` : app.name;
