// Reihenfolge der Startseite wie der Hub dexware.app (Entscheid Team-Lead/Alex 01.12.2026): WinterDex zuerst, dann der
// Block „Prüf-Paket (Dexware Suite)“ (die 9 Apps im Suite-Abo), dann „Weitere Apps von Dexware“ (eigene Tarife).
// Vorher stand alles in Registry-Reihenfolge: CraftDex, DokuDex, TourDex oben, WinterDex mittendrin.
// Angemeldete Apps bleiben als „Deine Apps“ ganz oben (WinterDex auch dort zuerst). Reine Logik, getestet in
// tests/startseite-gruppen.test.mjs.
import { inSuite, type AppConfig } from '../apps/registry';

export const ERSTE_APP = 'winterdex';
export const TITEL_PRUEF = 'Prüf-Paket (Dexware Suite)';
export const TITEL_WEITERE = 'Weitere Apps von Dexware';

export interface Gruppe {
  titel: string | null;
  apps: AppConfig[];
}

/** WinterDex nach vorn, sonst Reihenfolge unverändert (stabil). */
export function winterdexZuerst(apps: AppConfig[]): AppConfig[] {
  return [...apps.filter((a) => a.id === ERSTE_APP), ...apps.filter((a) => a.id !== ERSTE_APP)];
}

/**
 * Gruppen der Startseite. `angemeldet` = IDs der Apps mit Sitzung (leer = niemand angemeldet).
 * Ohne Anmeldung: Apps (WinterDex) · Prüf-Paket · Weitere. Mit Anmeldung: Deine Apps · Prüf-Paket · Weitere (ohne die eigenen).
 */
export function startGruppen(apps: AppConfig[], angemeldet: Set<string>): Gruppe[] {
  const gruppen: Gruppe[] = [];
  let rest = apps;
  if (angemeldet.size > 0) {
    const meine = winterdexZuerst(apps.filter((a) => angemeldet.has(a.id)));
    if (meine.length) gruppen.push({ titel: 'Deine Apps', apps: meine });
    rest = apps.filter((a) => !angemeldet.has(a.id));
  } else {
    const erste = apps.filter((a) => a.id === ERSTE_APP);
    if (erste.length) gruppen.push({ titel: 'Apps', apps: erste });
    rest = apps.filter((a) => a.id !== ERSTE_APP);
  }
  const pruef = rest.filter((a) => inSuite(a));
  const weitere = winterdexZuerst(rest.filter((a) => !inSuite(a)));
  if (pruef.length) gruppen.push({ titel: TITEL_PRUEF, apps: pruef });
  if (weitere.length) gruppen.push({ titel: TITEL_WEITERE, apps: weitere });
  return gruppen;
}
