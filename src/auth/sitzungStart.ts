// Wer ist angemeldet? Beim Öffnen der Seite und danach bei jeder Änderung.
//
// Neu laden im Funkloch: Ist die Anmeldung abgelaufen (nach einer Stunde), will die Bibliothek sie erneuern, versucht es
// ohne Netz 25 Sekunden lang und sagt dann „niemand angemeldet“. Der Nutzer stand vor der Anmeldeseite, die ohne Netz
// nicht hilft. Darum gilt die im Browser gespeicherte Anmeldung weiter, bis der Server sie ablehnt (dann SIGNED_OUT).
// Damit sieht man nur, was ohnehin auf diesem Gerät liegt: Daten vom Server gibt es ohne gültige Anmeldung nicht
// (lib/anmeldeNetz.ts).
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { sitzungsSchluessel } from '../lib/anmeldeNetz';

/** Länger lädt die Seite nicht, wenn eine Anmeldung gespeichert ist: Mit Netz ist das Erneuern vorher fertig. */
export const FRUEH_MS = 2500;

/** Die im Browser gespeicherte Anmeldung, auch wenn sie abgelaufen ist. */
export function gespeicherteSitzung(appId: string): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(sitzungsSchluessel(appId)) ?? 'null') as Session | null;
    return s?.access_token && s.refresh_token && s.user?.id ? s : null;
  } catch {
    return null; // Browser-Speicher gesperrt oder unlesbar
  }
}

export interface SitzungsBeobachter {
  /** Angemeldet als … oder null. Der erste Aufruf beendet das Laden. */
  melde: (s: Session | null) => void;
  /** Die Bibliothek hat die Adresse gelesen (Anmelde-Code getauscht). Kommt auch, wenn der Bereich schon verlassen ist. */
  adresseGelesen: () => void;
  /** Rückkehr von einer Anmeldung (Code in der Adresse): auf deren Ergebnis warten, nicht die alte Anmeldung zeigen. */
  rueckkehr: boolean;
}

/** Beobachtet die Anmeldung einer App. Rückgabe: aufhören. */
export function beobachteSitzung(client: SupabaseClient, appId: string, b: SitzungsBeobachter): () => void {
  let aktiv = true;
  let gemeldet = false;
  const melde = (s: Session | null) => {
    if (!aktiv) return;
    gemeldet = true;
    clearTimeout(uhr);
    b.melde(s);
  };
  const uhr = setTimeout(() => {
    const s = b.rueckkehr || gemeldet ? null : gespeicherteSitzung(appId);
    if (s) melde(s);
  }, FRUEH_MS);
  void client.auth.getSession().then(({ data, error }) => {
    b.adresseGelesen();
    // Nur „nicht erreichbar“ hält die alte Anmeldung. Lehnt der Server ab, ist sie schon entfernt.
    melde(data.session ?? (error?.name === 'AuthRetryableFetchError' ? gespeicherteSitzung(appId) : null));
  });
  const { data: abo } = client.auth.onAuthStateChange((ereignis, s) => {
    // Den Anfang meldet getSession() oben; hier käme ohne Netz „niemand“.
    if (ereignis === 'INITIAL_SESSION') return;
    melde(s);
  });
  return () => {
    aktiv = false;
    clearTimeout(uhr);
    abo.subscription.unsubscribe();
  };
}
