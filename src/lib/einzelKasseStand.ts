// Lage eines Kontos für Pro der Einzel-Apps im Browser (lib/einzelKasse.ts) — reine Lesezugriffe, kein Kauf.
//  · Suite-Server (suite-status &app=<kürzel>): kennt er den Web-Kauf (Feld app_web)? Läuft ein Web-Kauf (app_web,
//    app_web_stufe)? Läuft Pro dieser App aus einer anderen Quelle (`active`: Play, Sammel-App, Suite/Prüf-Paket, Bestand,
//    Gutschein)?
//  · RevenueCat der App (öffentlicher App-Schlüssel aus der registry, wie die Abo-Anzeige): läuft dort ein Abo (pro, team…,
//    suite)? Google Play rechnet ein laufendes Abo nicht auf Paddle an → dann kein Kauf im Browser (kein Doppelkauf).
//  · RevenueCat Projekt winterdex (Schlüssel der WinterDex-Abo-Anzeige): Details des im Browser gekauften Abos (Stufe,
//    Ablauf, gekündigt, Verwalten-Link von Paddle) für die Abo-Seite.
// Jede gescheiterte Abfrage macht die Lage „unklar“ → die Abo-Seite verkauft dann nichts.
import { SUITE_ANON, SUITE_URL } from './abo';
import { berechtigung, type EinzelKasse, type EinzelStand } from './einzelKasse';

type Holer = (url: string, init?: RequestInit) => Promise<Response>;

interface RcEnt {
  expires_date: string | null;
  grace_period_expires_date?: string | null;
  product_identifier: string;
}
interface RcSub {
  unsubscribe_detected_at?: string | null;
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

/** Antwort von suite-status mit &app (Felder lose geprüft) */
interface SuiteAntwort {
  active?: unknown;
  expires_at?: unknown;
  app_web?: unknown;
  app_web_stufe?: unknown;
}

/** Nur der Suite-Server: Web-Kauf dieser App (für Anzeige und Bestätigung nach dem Kauf). null = Abfrage gescheitert. */
export async function ladeEinzelServer(
  dexId: string,
  kasse: Pick<EinzelKasse, 'kuerzel'>,
  opt: { holen?: Holer } = {},
): Promise<Pick<EinzelStand, 'serverBereit' | 'webAktiv' | 'webStufe' | 'bis' | 'aktivHier'> | null> {
  const holen: Holer = opt.holen ?? ((u, i) => fetch(u, i));
  try {
    const res = await holen(`${SUITE_URL}/suite-status?app_user_id=${dexId}&app=${encodeURIComponent(kasse.kuerzel)}`, {
      headers: { Authorization: `Bearer ${SUITE_ANON}`, apikey: SUITE_ANON },
    });
    if (!res.ok) return null;
    const j = (await res.json()) as SuiteAntwort;
    const webAktiv = j.app_web === true;
    return {
      serverBereit: typeof j.app_web === 'boolean',
      webAktiv,
      webStufe: webAktiv && typeof j.app_web_stufe === 'string' ? j.app_web_stufe : null,
      bis: typeof j.expires_at === 'string' ? j.expires_at : null,
      aktivHier: j.active === true,
    };
  } catch {
    return null;
  }
}

/** Lage für die Kauf-Entscheidung (einzelWebAngebot). app = Name + öffentlicher RevenueCat-Schlüssel der App. */
export async function ladeEinzelStand(
  dexId: string,
  app: { name: string; revenueCat?: string },
  kasse: Pick<EinzelKasse, 'kuerzel'>,
  opt: { holen?: Holer; jetzt?: number } = {},
): Promise<EinzelStand> {
  const holen: Holer = opt.holen ?? ((u, i) => fetch(u, i));
  const jetzt = opt.jetzt ?? Date.now();
  const leer: EinzelStand = { serverBereit: false, webAktiv: false, webStufe: null, bis: null, aktivHier: false, playAbo: false, unklar: false };
  const [server, play] = await Promise.all([
    ladeEinzelServer(dexId, kasse, { holen }),
    (async (): Promise<boolean | null> => {
      // Ohne App-Schlüssel lässt sich ein Play-Abo nicht ausschließen → unklar (lieber nicht verkaufen)
      if (!app.revenueCat) return null;
      try {
        const k = await rcKunde(holen, app.revenueCat, dexId);
        return !!k && Object.values(k.entitlements ?? {}).some((e) => laeuft(e, jetzt));
      } catch {
        return null;
      }
    })(),
  ]);
  return {
    ...leer,
    ...(server ?? {}),
    playAbo: play === true,
    unklar: server === null || play === null,
  };
}

/** Im Browser gekauftes Abo einer Einzel-App (RevenueCat-Projekt winterdex) — für Anzeige und Verwalten */
export interface EinzelWebKauf {
  aktiv: boolean;
  stufe: string;
  bis: string | null;
  gekuendigt: boolean;
  /** Verwalten-/Kündigen-Seite von Paddle laut RevenueCat (kann fehlen) */
  verwaltenUrl: string | null;
  sandbox: boolean;
}

/**
 * Höchste laufende Stufe der App im Projekt winterdex (nur die eigenen Berechtigungen `<kürzel>_<stufe>`). null = kein
 * laufender Web-Kauf an diesem Konto (oder Abfrage gescheitert — dann zeigt die Seite nur, was der Suite-Server meldet).
 */
export async function ladeEinzelWebKauf(
  dexId: string,
  winterdexRcKey: string | undefined,
  kasse: EinzelKasse,
  opt: { holen?: Holer; jetzt?: number } = {},
): Promise<EinzelWebKauf | null> {
  if (!winterdexRcKey) return null;
  const holen: Holer = opt.holen ?? ((u, i) => fetch(u, i));
  const jetzt = opt.jetzt ?? Date.now();
  try {
    const k = await rcKunde(holen, winterdexRcKey, dexId);
    if (!k) return null;
    // höchste Stufe zuerst
    for (const s of [...kasse.stufen].reverse()) {
      const e = k.entitlements?.[berechtigung(kasse, s.stufe)];
      if (!e || !laeuft(e, jetzt)) continue;
      const sub = k.subscriptions?.[e.product_identifier];
      return {
        aktiv: true,
        stufe: s.stufe,
        bis: e.expires_date,
        gekuendigt: !!sub?.unsubscribe_detected_at,
        verwaltenUrl: k.management_url ?? null,
        sandbox: !!sub?.is_sandbox,
      };
    }
    return null;
  } catch {
    return null;
  }
}
