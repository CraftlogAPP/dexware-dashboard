import {
  createContext,
  lazy,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AppConfig } from '../apps/registry';
import { getClient } from '../lib/supabaseClients';
import { confirmLogout } from '../lib/logoutGuard';
import { AbmeldeDialog } from './AbmeldeDialog';
import { abmelden, type AbmeldeStand } from './abmelden';
import { cleanConfirmUrl, readConfirmReturn, type ConfirmReturn } from './confirmReturn';
import { beispielAn } from '../dev/beispiel/schalter';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export interface AppAuthValue {
  app: AppConfig;
  client: SupabaseClient;
  session: Session | null;
  /** true solange die persistierte Session noch geladen wird */
  loading: boolean;
  signOut: () => Promise<void>;
  /** Rückkehr vom Bestätigungslink der Registrierung: 'ok' / 'error' (abgelaufen, schon benutzt), sonst null */
  confirmReturn: ConfirmReturn | null;
  dismissConfirm: () => void;
}

const Ctx = createContext<AppAuthValue | null>(null);

// Beispiel-Zugang: Beispieldaten statt Server — NUR im Dev-Server (/app/<app>?beispiel), fehlt im Produktions-Build
// (Nachweis und Anleitung: docs/beispiel-zugang.md). Für Bildschirmfotos der Landing-Seiten und zum Durchklicken ohne Konto.
const BeispielZugang = import.meta.env.DEV
  ? lazy(() => import('../dev/beispiel/zugang').then((m) => ({ default: m.BeispielZugang })))
  : null;

export function AppAuthProvider({
  app,
  children,
}: {
  app: AppConfig;
  children: ReactNode;
}) {
  if (import.meta.env.DEV && BeispielZugang && beispielAn(app.id)) {
    return (
      <Suspense
        fallback={
          <div className="empty">
            <span className="spinner" />
          </div>
        }
      >
        <BeispielZugang app={app} ctx={Ctx}>
          {children}
        </BeispielZugang>
      </Suspense>
    );
  }
  return <ServerAuthProvider app={app}>{children}</ServerAuthProvider>;
}

/** Anmeldung und Daten über den Supabase-Server der App (der Normalfall). */
function ServerAuthProvider({
  app,
  children,
}: {
  app: AppConfig;
  children: ReactNode;
}) {
  const client = useMemo(() => getClient(app), [app]);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  // Einmal beim Laden lesen (die Adresse wird danach aufgeräumt).
  const [confirmReturn, setConfirmReturn] = useState<ConfirmReturn | null>(readConfirmReturn);
  const dismissConfirm = useCallback(() => setConfirmReturn(null), []);
  // Neueste Sitzung zum Nachsehen, ohne dass signOut bei jeder Token-Erneuerung neu entsteht
  const sitzung = useRef<Session | null>(null);
  const [abmeldeStand, setAbmeldeStand] = useState<AbmeldeStand>(null);
  const abmeldeAntwort = useRef<((trotzdem: boolean) => void) | null>(null);
  // Je Öffnen des Bereichs ein eigener Merker: Ein Abmelden, das noch wartet, sieht daran, dass man ihn verlassen hat.
  const bereich = useRef({ offen: true });

  useEffect(() => {
    let mounted = true;
    const dieser = { offen: true };
    bereich.current = dieser;
    const merke = (s: Session | null) => {
      sitzung.current = s;
      setSession(s);
      // Anderswo abgemeldet, während die Frage offen ist: Sie hat sich erledigt.
      if (!s) abmeldeAntwort.current?.(false);
    };
    client.auth.getSession().then(({ data }) => {
      // getSession() wartet, bis supabase-js die Adresse gelesen (PKCE-Code getauscht) hat — erst jetzt Merker,
      // Fehler-Hash und Code-Reste entfernen (Link in einem anderen Browser geöffnet: Code bleibt sonst stehen).
      if (readConfirmReturn()) cleanConfirmUrl();
      if (!mounted) return;
      merke(data.session);
      setLoading(false);
    });
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => {
      if (mounted) merke(s);
    });
    return () => {
      mounted = false;
      dieser.offen = false;
      abmeldeAntwort.current?.(false);
      setAbmeldeStand(null);
      sub.subscription.unsubscribe();
    };
  }, [client]);

  // Stabil halten: Das Sitzungsobjekt wechselt bei jeder Rückkehr in den Tab und bei jeder Token-Erneuerung. Hinge
  // signOut daran, bauten die Vor-Ort-Bereiche ihren Server-Zugriff jedes Mal neu und lüden mitten im Formular neu.
  const signOut = useCallback(() => {
    const dieser = bereich.current;
    return abmelden({
      client,
      appId: app.id,
      angemeldet: () => sitzung.current !== null,
      nochDa: () => dieser.offen,
      // Liegt in einer Handy-Ansicht dieser App noch etwas nur auf diesem Gerät (wartend/angefangen): vorher nachfragen —
      // auch wenn gerade das Dashboard offen ist.
      wartendesOk: () => confirmLogout(app.id, sitzung.current?.user.id, () => dieser.offen),
      zeigen: (stand) => dieser.offen && setAbmeldeStand(stand),
      frage: () =>
        new Promise<boolean>((antwort) => {
          abmeldeAntwort.current = (trotzdem) => {
            abmeldeAntwort.current = null;
            antwort(trotzdem);
          };
        }),
      neuLaden: () => window.location.reload(),
    });
  }, [client, app.id]);

  const value = useMemo<AppAuthValue>(
    () => ({ app, client, session, loading, signOut, confirmReturn, dismissConfirm }),
    [app, client, session, loading, signOut, confirmReturn, dismissConfirm],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {abmeldeStand && <AbmeldeDialog stand={abmeldeStand} onAntwort={(trotzdem) => abmeldeAntwort.current?.(trotzdem)} />}
    </Ctx.Provider>
  );
}

export function useAppAuth(): AppAuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error($t('rahmen.auth.AppAuthContext.useappauthAusserhalbVonAppauthpr'));
  return v;
}

/** Wie useAppAuth, aber null ohne AppAuthProvider (z. B. Außendienst mit Beispieldaten im Dev-Server). */
export function useAppAuthOptional(): AppAuthValue | null {
  return useContext(Ctx);
}
