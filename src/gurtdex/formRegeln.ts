// GurtDex-Formulare wie die App: Artikel-Formular prüft Herstellungsdatum, erste Benutzung und Gebrauchsdauer
// (mobile/src/screens/ItemFormScreen.tsx save) und speichert Monate einheitlich als „JJJJ-MM“ — nur so greift die
// Ablegereife-Überwachung. Büro-Prüfung: ablegereifer Artikel → Checklisten-Punkt „Ablegereife & Gebrauchsdauer“
// einmal je Artikel auf Mangel vorbelegt, beim Wechsel auf einen anderen Artikel zurückgenommen
// (InspectionScreen.tsx lifetimePrefill). Reine Logik, getestet in tests/gurtdex-formulare.test.mjs.
import { normalizeIsoMonth } from './types.ts';

export interface ArtikelDaten {
  manufacture_date: string | null;
  first_use_date: string | null;
  max_life_years: string | null;
}

/** Wirft mit dem Text der App, wenn eine Angabe nicht lesbar ist; sonst normalisierte Werte (leer → null). */
export function artikelDaten(v: { manufacture_date?: unknown; first_use_date?: unknown; max_life_years?: unknown }): ArtikelDaten {
  const roh = (x: unknown) => (typeof x === 'string' ? x.trim() : '');
  const hergestellt = roh(v.manufacture_date);
  const made = hergestellt ? normalizeIsoMonth(hergestellt) : undefined;
  if (hergestellt && !made) {
    throw new Error('Herstellungsdatum prüfen: Bitte als Monat und Jahr angeben, z. B. 2023-04 oder 04/2023 — sonst kann die App die Ablegereife nicht überwachen.');
  }
  const ersteRoh = roh(v.first_use_date);
  const erste = ersteRoh ? normalizeIsoMonth(ersteRoh) : undefined;
  if (ersteRoh && !erste) throw new Error('Erste Benutzung prüfen: Bitte als Monat und Jahr angeben, z. B. 2024-02 oder 02/2024.');
  const jahre = roh(v.max_life_years).replace(/\s*(jahre?|j\.?)$/i, '').trim();
  if (jahre && !/^\d{1,2}$/.test(jahre)) {
    throw new Error('Gebrauchsdauer prüfen: Bitte die maximale Gebrauchsdauer als ganze Zahl in Jahren angeben, z. B. 10.');
  }
  return { manufacture_date: made ?? null, first_use_date: erste ?? null, max_life_years: jahre || null };
}

/**
 * Vorbelegung „Ablegereife“ beim Artikel-Wechsel im Büro-Dialog. `prefillId` = Artikel, für den zuletzt vorbelegt wurde.
 * Ergebnis: neuer prefillId und ggf. neuer Wert für den Punkt (undefined = nicht anfassen).
 */
export function ablegereifVorbelegung(
  prefillId: string | null,
  itemId: string | null,
  abgelaufen: boolean,
  lifetimeJetzt: string,
): { prefillId: string | null; lifetime?: 'ok' | 'defect' } {
  if (itemId === prefillId) return { prefillId };
  const hatte = prefillId !== null;
  const neu = abgelaufen ? itemId : null;
  if (abgelaufen) return { prefillId: neu, lifetime: 'defect' };
  if (hatte && lifetimeJetzt === 'defect') return { prefillId: neu, lifetime: 'ok' };
  return { prefillId: neu };
}
