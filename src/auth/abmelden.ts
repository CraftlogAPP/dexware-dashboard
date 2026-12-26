// Abmelden, auch wenn der Server nicht antwortet.
//
// Die Anmelde-Bibliothek entfernt die Anmeldung erst, wenn der Server die Abmeldung bestätigt. Ohne Netz oder bei einem
// Server-Fehler bleibt man angemeldet, und sie meldet das nur als Rückgabewert. Darum hier:
//   1. Abmelden wie bisher, höchstens ABMELDE_FRIST_MS lang.
//   2. Klappt das nicht: fragen. „Angemeldet bleiben“ ändert nichts, „Trotzdem abmelden“ entfernt die Anmeldung aus diesem
//      Browser, auch in den anderen Reitern.
// Wartende Einträge und Entwürfe bleiben in beiden Fällen auf dem Gerät.
import type { SupabaseClient } from '@supabase/supabase-js';
import { abmeldeVersuch, sitzungsSchluessel } from '../lib/anmeldeNetz';

/** So lange wartet „Abmelden“ auf den Server, danach kommt die Frage. */
export const ABMELDE_FRIST_MS = 8000;

export type AbmeldeStand = 'laeuft' | 'frage' | null;

/** true = der Server hat die Abmeldung bestätigt, die Anmeldung ist weg. Danach geht von diesem Versuch nichts mehr hinaus. */
export async function amServerAbmelden(client: SupabaseClient, appId: string, fristMs = ABMELDE_FRIST_MS): Promise<boolean> {
  const versuch = abmeldeVersuch(appId);
  let uhr: ReturnType<typeof setTimeout> | undefined;
  const zuLange = new Promise<false>((fertig) => {
    uhr = setTimeout(() => fertig(false), fristMs);
  });
  // Nur dieses Gerät/diesen Browser abmelden. Ohne scope meldet Supabase ÜBERALL ab — dann flöge auch die
  // Handy-App des Nutzers raus (spätestens bei der nächsten Token-Erneuerung).
  const antwort = client.auth.signOut({ scope: 'local' }).then(
    ({ error }) => !error,
    () => false,
  );
  const ok = await Promise.race([antwort, zuLange]);
  clearTimeout(uhr);
  if (!ok) versuch.abort();
  return ok;
}

/**
 * Die Anmeldung nur in diesem Browser entfernen, ohne Server. Zuerst die gespeicherte Sitzung, dann noch einmal abmelden:
 * Ohne Sitzung fragt die Bibliothek den Server nicht mehr und meldet SIGNED_OUT, auch an die anderen Reiter.
 */
export async function nurHierAbmelden(client: SupabaseClient, appId: string): Promise<boolean> {
  try {
    for (const teil of ['', '-user', '-code-verifier']) localStorage.removeItem(sitzungsSchluessel(appId) + teil);
  } catch {
    /* Browser-Speicher gesperrt: Die Sitzung liegt nur in dieser Seite, siehe `neuLaden` */
  }
  const { error } = await client.auth.signOut({ scope: 'local' });
  return !error;
}

export interface AbmeldeAblauf {
  client: SupabaseClient;
  appId: string;
  /** Ist in dieser App gerade jemand angemeldet? */
  angemeldet: () => boolean;
  /** Ist der App-Bereich, in dem getippt wurde, noch offen? Ohne ihn sieht niemand mehr eine Frage. */
  nochDa: () => boolean;
  /** Rückfrage, wenn etwas nur auf diesem Gerät liegt (lib/logoutGuard.ts). false = nicht abmelden */
  wartendesOk: () => Promise<boolean>;
  /** Anzeige: wartet auf den Server / fragt / nichts */
  zeigen: (stand: AbmeldeStand) => void;
  /** Antwort auf die Frage: true = „Trotzdem abmelden“ */
  frage: () => Promise<boolean>;
  /** Letzter Weg, wenn sich die Sitzung anders nicht entfernen lässt (gesperrter Browser-Speicher) */
  neuLaden: () => void;
  fristMs?: number;
}

const unterwegs = new Map<string, AbmeldeAblauf>();

/**
 * Der ganze Ablauf. Ein zweites Tippen, solange er läuft, tut nichts. Verlässt man den Bereich, wird nichts mehr gefragt:
 * Klappt es am Server noch, ist man abgemeldet, sonst bleibt man angemeldet. Nach dem Zurückkommen gilt neues Tippen sofort.
 */
export async function abmelden(a: AbmeldeAblauf): Promise<void> {
  if (unterwegs.get(a.appId)?.nochDa()) return;
  unterwegs.set(a.appId, a);
  try {
    const darf = await a.wartendesOk();
    if (unterwegs.get(a.appId) !== a) return; // inzwischen neu getippt: Der neue Ablauf gilt
    if (!darf) {
      abmeldeVersuch(a.appId).abort(); // auch ein Versuch von vorhin (Bereich verlassen und zurück) geht nicht mehr hinaus
      return;
    }
    a.zeigen('laeuft');
    if (await amServerAbmelden(a.client, a.appId, a.fristMs)) return;
    // Der Server hat die Anmeldung abgelehnt oder ein anderer Reiter war schneller: Sie ist schon weg.
    if (!a.angemeldet() || !a.nochDa()) return;
    a.zeigen('frage');
    if (!(await a.frage())) return;
    if (!(await nurHierAbmelden(a.client, a.appId))) a.neuLaden();
  } finally {
    if (unterwegs.get(a.appId) === a) unterwegs.delete(a.appId);
    a.zeigen(null);
  }
}
