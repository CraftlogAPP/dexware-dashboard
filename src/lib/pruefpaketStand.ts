// Lage eines Kontos für das Prüf-Paket im Browser (lib/pruefpaket.ts) — reine Lesezugriffe, kein Kauf.
//  · Suite-Server (suite-status ohne ?app=): läuft eine Suite (Play, Rechnung, Promo, Browser)? Kennt der Server den
//    Web-Kauf schon (Feld pruefpaket_web)?
//  · RevenueCat je Prüf-App (öffentliche App-Schlüssel aus der registry, wie die Abo-Anzeige): läuft dort ein Abo (pro,
//    team…, suite)? Google Play rechnet ein laufendes Abo nicht auf Paddle an → dann kein Kauf im Browser (kein Doppelkauf).
//  · RevenueCat Projekt winterdex (Schlüssel der WinterDex-Abo-Anzeige): Details eines im Browser gekauften Prüf-Pakets
//    (Ablauf, gekündigt, Verwalten-Link von Paddle) für die Abo-Seite — und (seit 02.12.2026, opt.web) ob dort Pro/Team einer
//    Prüf-App im Browser läuft (Berechtigungen <kürzel>_<stufe>, lib/einzelKasse.ts): auch dann kein Prüf-Paket obendrauf.
// Jede gescheiterte Abfrage macht die Lage „unklar“ → die Abo-Seite verkauft dann nichts.
import { SUITE_ANON, SUITE_URL } from './abo';
import { PRUEFPAKET_BERECHTIGUNG, type PruefpaketStand } from './pruefpaket';

type Holer = (url: string, init?: RequestInit) => Promise<Response>;

interface RcEnt {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
}
interface RcSub {
  unsubscribe_detected_at?: string | null;
  billing_issues_detected_at?: string | null;
  store?: string;
  is_sandbox?: boolean;
}
interface RcKunde {
  entitlements: Record<string, RcEnt>;
  subscriptions: Record<string, RcSub>;
  management_url: string | null;
}

const laeuft = (e: RcEnt, jetzt: number) =>
  !e.expires_date || Date.parse(e.expires_date) > jetzt || (!!e.grace_period_expires_date && Date.parse(e.grace_period_expires_date) > jetzt);

async function rcKunde(holen: Holer, key: string, id: string): Promise<RcKunde | null> {
  const res = await holen(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) throw new Error(`RevenueCat ${res.status}`);
  const body = (await res.json()) as { subscriber?: RcKunde };
  return body.subscriber ?? null;
}

/** Lage für die Kauf-Entscheidung (pruefpaketWebAngebot). apps = die Prüf-Apps (registry SUITE_APPS). */
export async function ladePruefpaketStand(
  dexId: string,
  apps: { name: string; revenueCat?: string }[],
  opt: {
    holen?: Holer;
    jetzt?: number;
    /** Einzel-Käufe im Browser (Projekt winterdex): Schlüssel + je Prüf-App Name und Berechtigungen */
    web?: { key: string; apps: { name: string; berechtigungen: string[] }[] };
  } = {},
): Promise<PruefpaketStand> {
  const holen: Holer = opt.holen ?? ((u, i) => fetch(u, i));
  const jetzt = opt.jetzt ?? Date.now();
  let unklar = false;
  let serverBereit = false;
  let suiteAktiv = false;
  const server = (async () => {
    try {
      const res = await holen(`${SUITE_URL}/suite-status?app_user_id=${dexId}`, { headers: { Authorization: `Bearer ${SUITE_ANON}`, apikey: SUITE_ANON } });
      if (!res.ok) throw new Error(`suite-status ${res.status}`);
      const j = (await res.json()) as { active?: unknown; suite?: unknown; pruefpaket_web?: unknown };
      serverBereit = typeof j.pruefpaket_web === 'boolean';
      suiteAktiv = j.active === true || j.suite === true || j.pruefpaket_web === true;
    } catch {
      unklar = true;
    }
  })();
  const aboIn: string[] = [];
  const rc = apps.map(async (a) => {
    if (!a.revenueCat) {
      unklar = true;
      return;
    }
    try {
      const k = await rcKunde(holen, a.revenueCat, dexId);
      if (k && Object.values(k.entitlements ?? {}).some((e) => laeuft(e, jetzt))) aboIn.push(a.name);
    } catch {
      unklar = true;
    }
  });
  const webIn: string[] = [];
  const web = (async () => {
    if (!opt.web) return;
    try {
      const k = await rcKunde(holen, opt.web.key, dexId);
      for (const a of opt.web.apps) {
        if (a.berechtigungen.some((b) => { const e = k?.entitlements?.[b]; return !!e && laeuft(e, jetzt); })) webIn.push(a.name);
      }
    } catch {
      unklar = true;
    }
  })();
  await Promise.all([server, web, ...rc]);
  // Reihenfolge wie in der Liste (die Abfragen kommen in beliebiger Reihenfolge zurück)
  const ordnung = apps.map((a) => a.name);
  aboIn.sort((x, y) => ordnung.indexOf(x) - ordnung.indexOf(y));
  return { serverBereit, suiteAktiv, aboIn, unklar, ...(opt.web ? { webIn } : {}) };
}

/** Im Browser gekauftes Prüf-Paket (RevenueCat-Projekt winterdex, Berechtigung pruefpaket) — für Anzeige und Verwalten */
export interface PruefpaketWebKauf {
  aktiv: boolean;
  bis: string | null;
  gekuendigt: boolean;
  /** Verwalten-/Kündigen-Seite von Paddle laut RevenueCat (kann fehlen) */
  verwaltenUrl: string | null;
  sandbox: boolean;
}

/** null = kein Prüf-Paket aus dem Browser an diesem Konto (oder Abfrage gescheitert — dann zeigt die Seite die allgemeinen Wege). */
export async function ladePruefpaketWebKauf(
  dexId: string,
  winterdexRcKey: string | undefined,
  opt: { holen?: Holer; jetzt?: number } = {},
): Promise<PruefpaketWebKauf | null> {
  if (!winterdexRcKey) return null;
  const holen: Holer = opt.holen ?? ((u, i) => fetch(u, i));
  const jetzt = opt.jetzt ?? Date.now();
  try {
    const k = await rcKunde(holen, winterdexRcKey, dexId);
    const e = k?.entitlements?.[PRUEFPAKET_BERECHTIGUNG];
    if (!k || !e) return null;
    const s = k.subscriptions?.[e.product_identifier];
    return {
      aktiv: laeuft(e, jetzt),
      bis: e.expires_date,
      gekuendigt: !!s?.unsubscribe_detected_at,
      verwaltenUrl: k.management_url ?? null,
      sandbox: !!s?.is_sandbox,
    };
  } catch {
    return null;
  }
}
