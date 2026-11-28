// Stand Ganzjahres-Paket/Kombi des angemeldeten Kontos — Suite-Funktion `paket` (dexware-suite/supabase/functions/paket),
// mit dem Zugangsschlüssel (Token) der App-Sitzung dieses Bereichs. Antwort nur für das eigene Konto. Fehler/Netz → null
// (die Abo-Seite verkauft dann nichts zusätzlich). Regeln: src/lib/ganzjahr.ts (paketWebAngebot).
import type { Session } from '@supabase/supabase-js';
import { SUITE_ANON, SUITE_URL } from './abo';
import { paketWebStandAus, type PaketWebStand } from './ganzjahr';

export async function ladePaketStand(appId: string, session: Session | null | undefined): Promise<PaketWebStand | null> {
  if (appId !== 'winterdex' && appId !== 'objektdex') return null;
  const token = session?.access_token;
  if (!token) return null;
  try {
    const res = await fetch(`${SUITE_URL}/paket`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', apikey: SUITE_ANON, Authorization: `Bearer ${token}`, 'x-dexware-app': appId },
      body: JSON.stringify({ aktion: 'status' }),
    });
    if (!res.ok) return null;
    return paketWebStandAus(await res.json().catch(() => null));
  } catch {
    return null;
  }
}
