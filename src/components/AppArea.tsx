import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { CircleCheck, Info, LayoutGrid, LogOut, X } from 'lucide-react';
import { appIcon, type AppConfig } from '../apps/registry';
import { AppAuthProvider, useAppAuth } from '../auth/AppAuthContext';
import { useHandyAnsicht } from './handyAnsicht';
import { LoginScreen, forgetReturnPath, takeReturnPath } from '../auth/LoginScreen';
import { CONFIRM_TEXT } from '../auth/confirmReturn';
import { geschenkWeg } from '../lib/weihnachtenWeg.ts';
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import { SprachWahl } from '../i18n/SprachWahl.tsx';

// Weihnachtsgeschenk 2026 (26.12.2026): Seite …/weihnachten und Hinweis über der Übersicht, für alle Bereiche hier — verschwindet nach dem
// Ende von selbst (lib/weihnachtenWeg.ts) und lädt erst, wenn es etwas zu zeigen gibt
const WeihnachtenSeite = lazy(() => import('./Weihnachten').then((m) => ({ default: m.WeihnachtenSeite })));
// Lässt sich der Hinweis nicht laden (kein Netz, neue Fassung), fehlt nur er — die Übersicht bleibt stehen
const WeihnachtenHinweis = lazy(() => import('./Weihnachten').then((m) => ({ default: m.WeihnachtenHinweis }), () => ({ default: () => null })));

/**
 * Generische Hülle für jeden App-Dashboard-Bereich:
 * Markentheming (CSS-Variablen), Auth-Provider, Header, Login-Gate.
 * Die app-spezifischen Inhalte (Org-Gate, Routen, Nav) kommen als children.
 */
export function AppArea({
  app,
  children,
  headerAction,
  dexwareLinks = true,
}: {
  app: AppConfig;
  children: ReactNode;
  /** Zusatz-Knopf in der Kopfzeile (nur angemeldet), z. B. WinterDex „Außendienst“ */
  headerAction?: ReactNode;
  /**
   * Wege in die Dexware-Übersicht (Logo-Link und „Alle Dashboards“). Die Übersicht zeigt das Prüf-Paket und die anderen
   * Apps, die es nur auf Deutsch gibt — WinterDex setzt das wie die Pakete (winterdex/wetterFaehig.ts
   * dexwareAngeboteSichtbar: deutsche Oberfläche und Betrieb in DE/AT/CH/LI oder ohne Land), 17.12.2026.
   */
  dexwareLinks?: boolean;
}) {
  const style = {
    '--accent': app.theme.accent,
    '--on-accent': app.theme.onAccent,
    '--bg': app.theme.bg,
  } as React.CSSProperties;

  // Handy: breite Tabellen als Karten, gewählter Menüpunkt im Bild (für alle Bereiche, handyAnsicht.ts)
  const wurzel = useRef<HTMLDivElement>(null);
  useHandyAnsicht(wurzel);
  return (
    <div className="app-scope" style={style} ref={wurzel}>
      <AppAuthProvider app={app}>
        <Gate app={app} headerAction={headerAction} dexwareLinks={dexwareLinks}>{children}</Gate>
      </AppAuthProvider>
    </div>
  );
}

function Gate({
  app,
  children,
  headerAction,
  dexwareLinks,
}: {
  app: AppConfig;
  children: ReactNode;
  headerAction?: ReactNode;
  dexwareLinks: boolean;
}) {
  const { session, loading } = useAppAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const signedIn = !!session;
  const geschenk = geschenkWeg(app.id, pathname, $sprache());

  // Nach der Google-Anmeldung bzw. dem Bestätigungslink der Registrierung landet man auf der Startseite des Bereichs —
  // zurück auf die Unterseite, auf der die Anmeldung begonnen wurde (z. B. …/vor-ort vom Startbildschirm-Symbol).
  useEffect(() => {
    if (!signedIn) return;
    const base = `/app/${app.id}`;
    if (pathname !== base && pathname !== `${base}/`) return forgetReturnPath(app.id);
    const back = takeReturnPath(app.id);
    if (back) navigate(back, { replace: true });
  }, [signedIn, pathname, app.id, navigate]);

  return (
    <>
      <header className={`site-header${signedIn && headerAction ? ' has-action' : ''}`}>
        {app.eigeneMarke ? (
          // Eigenständige Marke (A2): App-Logo + Name als Marke, „von Dexware“ nur klein
          <span className="brand brand-eigen">
            <img src={appIcon(app.id)} alt="" width="28" height="28" />
            <span>{app.name}</span>
            <span className="brand-sub hide-sm">{$t('rahmen.components.AppArea.vonDexware')}</span>
          </span>
        ) : (
          <>
            {dexwareLinks ? (
              <Link className="brand" to="/" aria-label={$t('rahmen.components.AppArea.dexwareDashboardAlleApps')}>
                <img src="/dexware.webp" alt="" width="28" height="28" />
                <span className="wm">
                  {$t('rahmen.components.AppArea.dex')}<span>{$t('rahmen.components.AppArea.ware')}</span>
                </span>
              </Link>
            ) : (
              // ohne Weg in die Dexware-Übersicht (dexwareLinks): dieselbe Marke, nur ohne Link
              <span className="brand">
                <img src="/dexware.webp" alt="" width="28" height="28" />
                <span className="wm">
                  {$t('rahmen.components.AppArea.dex')}<span>{$t('rahmen.components.AppArea.ware')}</span>
                </span>
              </span>
            )}
            <span className="header-sep" aria-hidden />
            <span className="app-chip">
              <img src={appIcon(app.id)} alt="" width="24" height="24" />
              {app.name} <span className="hide-sm">{$t('rahmen.components.AppArea.dashboard')}</span>
            </span>
          </>
        )}
        <div className="spacer" />
        {signedIn && headerAction}
        {/* Verbraucher-Apps (Wechselzeit, Mietzeuge): kein Weg in die Dexware-Übersicht der Betriebe; WinterDex nur mit
            dexwareLinks (deutsche Oberfläche, Betrieb in DE/AT/CH/LI oder ohne Land) */}
        {!app.privatApp && dexwareLinks && (
          <Link
            className="btn ghost small all-dash"
            to="/"
            title={$t('rahmen.components.AppArea.haupteinstiegAlleDexwareDashboar')}
          >
            <LayoutGrid className="i" aria-hidden />
            <span className="hide-sm">{$t('rahmen.components.AppArea.alleDashboards')}</span>
          </Link>
        )}
        <HeaderUser />
      </header>

      {loading ? (
        <div className="empty">
          <span className="spinner" />
        </div>
      ) : session ? (
        <>
          <ConfirmBanner />
          {geschenk === 'hinweis' && (
            <Suspense fallback={null}>
              <WeihnachtenHinweis />
            </Suspense>
          )}
          {geschenk === 'seite' ? (
            <Suspense
              fallback={
                <div className="empty">
                  <span className="spinner" />
                </div>
              }
            >
              <WeihnachtenSeite />
            </Suspense>
          ) : geschenk === 'zurueck' ? (
            <Navigate to={`/app/${app.id}`} replace />
          ) : (
            children
          )}
        </>
      ) : (
        <LoginScreen />
      )}
    </>
  );
}

/**
 * Angemeldet zurück vom Bestätigungslink der Registrierung: deutlich sagen, dass es geklappt hat
 * (vorher landete man kommentarlos im Bereich). Schließbar, verschwindet nach 15 Sekunden von selbst.
 * Ohne Sitzung zeigt die Anmeldeseite die Meldung (LoginScreen).
 */
function ConfirmBanner() {
  const { confirmReturn, dismissConfirm } = useAppAuth();
  useEffect(() => {
    if (!confirmReturn) return;
    const t = setTimeout(dismissConfirm, 15000);
    return () => clearTimeout(t);
  }, [confirmReturn, dismissConfirm]);
  if (!confirmReturn) return null;
  const ok = confirmReturn === 'ok';
  return (
    <div className={`confirm-banner${ok ? ' ok' : ''}`} role="status">
      {ok ? <CircleCheck className="i" aria-hidden /> : <Info className="i" aria-hidden />}
      <p>{ok ? CONFIRM_TEXT.okSignedIn : CONFIRM_TEXT.errorSignedIn}</p>
      <button type="button" className="confirm-x" onClick={dismissConfirm} aria-label={$t('rahmen.components.AppArea.meldungSchliessen')}>
        <X className="i" aria-hidden />
      </button>
    </div>
  );
}

function HeaderUser() {
  const { session, signOut } = useAppAuth();
  if (!session) return null;
  return (
    <span className="header-user">
      <SprachWahl />
      <span className="email">{session.user.email}</span>
      <button
        className="btn ghost small"
        onClick={() => void signOut()}
        title={$t('rahmen.components.AppArea.abmelden')}
      >
        <LogOut className="i" aria-hidden />
        <span className="hide-sm">{$t('rahmen.components.AppArea.abmelden')}</span>
      </button>
    </span>
  );
}
