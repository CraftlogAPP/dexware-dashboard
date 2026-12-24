// Startseite und Glocke: welche der angemeldeten Apps wirklich auf Fälligkeiten geprüft wurden, und was sich daraus ehrlich
// sagen lässt. Bis 24.12.2026 stand dort „Alles erledigt. Nichts fällig in deinen 3 Apps“, auch wenn eine App gar keine
// Fristen-Prüfung hat oder nicht geladen werden konnte.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { DueAdapter, DueResult } from './types';

/** geprueft = Fristen gelesen · fehler = angemeldet, aber nicht geladen · ohne = angemeldet, App hat hier keine Fristen-Prüfung */
export type AppStand = 'geprueft' | 'fehler' | 'ohne' | 'abgemeldet';

/** Prüft eine App. `angemeldet` meldet den Anmelde-Status, sobald er feststeht (vor den Fristen). Wirft nie. */
export async function pruefeApp(
  client: SupabaseClient,
  adapter: DueAdapter | undefined,
  angemeldet: (ja: boolean) => void,
): Promise<{ stand: AppStand; result: DueResult | null }> {
  let session = false;
  try {
    const { data, error } = await client.auth.getSession();
    // Anmeldung gespeichert, aber gerade nicht zu erneuern (kein Netz): weiter angemeldet, nur nicht geladen.
    // Bei einer abgelaufenen Anmeldung kommt ein anderer Fehler: dann ist man in dieser App abgemeldet.
    const ohneNetz = !data.session && error?.name === 'AuthRetryableFetchError';
    session = Boolean(data.session) || ohneNetz;
    angemeldet(session);
    if (!session) return { stand: 'abgemeldet', result: null };
    if (!adapter) return { stand: 'ohne', result: null };
    if (ohneNetz) return { stand: 'fehler', result: null };
    return { stand: 'geprueft', result: await adapter(client) };
  } catch {
    if (!session) angemeldet(false);
    return { stand: session ? 'fehler' : 'abgemeldet', result: null };
  }
}

/** „A“, „A und B“, „A, B und C“ */
export const aufzaehlung = (namen: readonly string[]): string =>
  namen.length < 2 ? (namen[0] ?? '') : `${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}`;

/** App-Namen je Stand, in der Reihenfolge der Startseite */
export interface GeprueftListe {
  geprueft: string[];
  fehler: string[];
  ohne: string[];
}

const nichtGeladen = (namen: readonly string[]) => `${aufzaehlung(namen)} ${namen.length === 1 ? 'konnte' : 'konnten'} nicht geladen werden`;

/** Sätze unter einer Liste mit Fälligkeiten: was darin fehlen kann. */
export function lueckenSaetze({ fehler, ohne }: Pick<GeprueftListe, 'fehler' | 'ohne'>): string[] {
  return [
    ...(fehler.length > 0 ? [`${nichtGeladen(fehler)}. Bitte lade die Seite neu.`] : []),
    ...(ohne.length > 0 ? [`Nicht geprüft: ${aufzaehlung(ohne)}.`] : []),
  ];
}

export interface Entwarnung {
  /** grünes Häkchen: mindestens eine App geprüft und keine ausgefallen */
  haken: boolean;
  titel: string;
  saetze: string[];
}

/** Was dasteht, wenn nichts Fälliges gefunden wurde. Ohne geprüfte App gibt es keine Entwarnung. */
export function entwarnung(liste: GeprueftListe): Entwarnung {
  const { geprueft, fehler, ohne } = liste;
  if (fehler.length > 0) {
    return {
      haken: false,
      titel: nichtGeladen(fehler),
      saetze: ['Bitte lade die Seite neu.', ...(geprueft.length > 0 ? [`Nichts fällig in ${aufzaehlung(geprueft)}.`] : []), ...lueckenSaetze({ fehler: [], ohne })],
    };
  }
  if (geprueft.length === 0) return { haken: false, titel: lueckenSaetze({ fehler: [], ohne })[0] ?? '', saetze: [] };
  // nie „Alles erledigt“: gelesen werden nur Fristen, keine Mängel und Sperren
  return {
    haken: true,
    titel: 'Nichts fällig',
    saetze: [`Geprüft sind nur die Fristen in ${aufzaehlung(geprueft)}. Offene Mängel stehen in der jeweiligen App.`, ...lueckenSaetze({ fehler: [], ohne })],
  };
}
