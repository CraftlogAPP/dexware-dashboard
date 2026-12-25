// Nichts doppelt anlegen, wenn nur die Antwort des Servers verloren geht (Prüfrunde 25.12.2026).
// Fall: Jemand tippt im Keller auf „Speichern“, der Server speichert, die Antwort kommt nicht an. Das Formular meldet einen
// Fehler, die Person tippt noch einmal. Ohne feste Kennung stand dann alles zweimal da.
// Regel: Jedes Formular bekommt beim Öffnen EINEN Versuch mit fester Kennung. Vor dem zweiten Senden wird nachgesehen, ob der
// Eintrag schon da ist. Das geschieht vor der Gratis-Grenze, sonst zählte der eigene Eintrag dort schon mit.
// Getestet in tests/einmal-anlegen.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import { DbFehler, fail } from './orgApi';

export interface Versuch {
  /** Kennung des neuen Eintrags, gleich bei jedem Tippen auf „Speichern“ */
  readonly id: string;
  /** Was zuletzt an den Server ging. null = noch nichts, '' = gesendet, der Inhalt zählt nicht */
  gesendet: string | null;
}

export const neuerVersuch = (): Versuch => ({ id: crypto.randomUUID(), gesendet: null });

/** Unveränderliche Einträge: Der erste Versuch kam doch an, danach wurde im Formular etwas geändert. */
export const ersterStandGespeichert = (): string => $t('rahmen.lib.einmal.ersterStandGespeichert');

/** Für Tabellen, in denen ein zweites Senden denselben Eintrag überschreibt (Upsert): Die feste Kennung genügt. */
export function festeId(versuch: Versuch): string {
  versuch.gesendet ??= '';
  return versuch.id;
}

/**
 * Steht diese Zeile schon am Server? Für Entwürfe, die nach dem Senden liegen geblieben sind: „Fortsetzen“ gäbe der nächsten
 * Erfassung dieselbe Kennung, und sie fehlte. Nicht zu erfahren (kein Netz, über 5 Sekunden) → false, dann wird wie immer gefragt.
 */
export function zeileDa(sb: SupabaseClient, tabelle: string, id: string): Promise<boolean> {
  const frage = Promise.resolve(sb.from(tabelle).select('id').eq('id', id).limit(1)).then(({ data, error }) => !error && !!data?.length);
  return hoechstens(frage, false);
}

/** Antwort oder `sonst`, wenn sie scheitert oder nach 5 Sekunden noch fehlt. */
export function hoechstens<T>(frage: Promise<T>, sonst: T): Promise<T> {
  return new Promise((fertig) => {
    const t = setTimeout(() => fertig(sonst), 5000);
    frage.then(fertig, () => fertig(sonst)).finally(() => clearTimeout(t));
  });
}

/** Wo der Eintrag steht: Tabelle mit Spalte „id“, sonst genauer. */
export type Fundort = string | { tabelle: string; spalte: string; dazu?: Record<string, string> };

/** Steht der Eintrag aus einem früheren Versuch schon beim Server? Fragt nur, wenn überhaupt schon etwas gesendet wurde. */
export async function schonDa(sb: SupabaseClient, ort: Fundort, versuch: Versuch): Promise<boolean> {
  if (versuch.gesendet === null) return false;
  const { tabelle, spalte, dazu = {} } = typeof ort === 'string' ? { tabelle: ort, spalte: 'id' } : ort;
  let q = sb.from(tabelle).select(spalte).eq(spalte, versuch.id);
  for (const [k, v] of Object.entries(dazu)) q = q.eq(k, v);
  const { data, error } = await q.limit(1);
  if (error) fail($t('rahmen.lib.einmal.nichtNachgesehen'), error);
  return (data ?? []).length > 0;
}

/**
 * Neuen Eintrag anlegen, auch beim zweiten Tippen höchstens einmal.
 * `anlegen` prüft die Gratis-Grenze selbst und schreibt mit der übergebenen Kennung.
 * `aendern` läuft, wenn der erste Versuch doch ankam und das Formular danach geändert wurde. Fehlt es (unveränderliche
 * Einträge wie Prüfungen), sagt der Fehler, dass der erste Stand gespeichert ist.
 * Ergebnis: true = der Eintrag war schon da.
 */
export async function einmalAnlegen(
  sb: SupabaseClient,
  ort: Fundort,
  versuch: Versuch,
  inhalt: unknown,
  anlegen: (id: string) => Promise<unknown>,
  aendern?: (id: string) => Promise<unknown>,
): Promise<boolean> {
  const jetzt = JSON.stringify(inhalt);
  const vorher = versuch.gesendet;
  const abgleichen = async (): Promise<true> => {
    if (vorher !== jetzt) {
      if (!aendern) throw new Error(ersterStandGespeichert());
      versuch.gesendet = ''; // scheitert das Ändern, steht der Stand beim Server nicht fest: beim nächsten Mal wieder ändern
      await aendern(versuch.id);
      versuch.gesendet = jetzt;
    }
    return true;
  };
  if (await schonDa(sb, ort, versuch)) return abgleichen();
  versuch.gesendet = jetzt;
  try {
    await anlegen(versuch.id);
    return false;
  } catch (e) {
    // Der erste Versuch kam erst an, während der zweite schon unterwegs war
    if (vorher !== null && (e as { code?: string } | null)?.code === '23505' && (await schonDa(sb, ort, versuch))) {
      versuch.gesendet = vorher;
      return abgleichen();
    }
    throw e;
  }
}

/**
 * Wie einmalAnlegen, für Tabellen mit gewöhnlichen, änderbaren Zeilen. `grenze` prüft die Gratis-Grenze und läuft nur, wenn
 * wirklich eine neue Zeile entsteht.
 */
export async function zeileAnlegen(
  sb: SupabaseClient,
  tabelle: string,
  versuch: Versuch,
  zeile: object,
  meldung: string,
  grenze?: () => Promise<void>,
): Promise<void> {
  // Kennung, Betrieb und Anlagezeit gehören nicht zum Inhalt: Die Anlagezeit ist bei jedem Tippen eine andere
  const { id: _id, org_id: _org, created_at: _am, ...inhalt } = zeile as Record<string, unknown>;
  await einmalAnlegen(
    sb,
    tabelle,
    versuch,
    inhalt,
    async (id) => {
      await grenze?.();
      const { error } = await sb.from(tabelle).upsert({ ...zeile, id });
      if (error) fail(meldung, error);
    },
    async (id) => {
      const { error } = await sb.from(tabelle).update(inhalt).eq('id', id);
      if (error) fail(meldung, error);
    },
  );
}

/** Ging etwas hinaus und blieb nur die Antwort aus? Dann steht der Eintrag vielleicht trotzdem beim Server. */
export function vielleichtAngekommen(e: unknown, versuch: Versuch): boolean {
  return versuch.gesendet !== null && e instanceof DbFehler && e.art === 'netz';
}

/** Fehlertext für das Formular: Bei verlorener Antwort steht dabei, dass ein zweites Tippen nichts doppelt anlegt. */
export function versuchsFehler(e: unknown, versuch: Versuch, knopf: string): string {
  const text = e instanceof Error ? e.message : String(e);
  return vielleichtAngekommen(e, versuch) ? `${text} ${$t('rahmen.lib.einmal.vielleichtAngekommen', { knopf })}` : text;
}
