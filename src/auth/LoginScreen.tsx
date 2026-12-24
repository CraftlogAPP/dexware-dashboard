import { useEffect, useState, type FormEvent } from 'react';
import { CircleCheck, LayoutGrid } from 'lucide-react';
import { Link } from 'react-router-dom';
import { appIcon } from '../apps/registry';
import { startModus } from './startModus';
import { useAppAuth } from './AppAuthContext';
import { CONFIRM_TEXT } from './confirmReturn';
import { LegalLinks } from '../components/LegalLinks';
import { kuendigenUrl } from '../lib/einzelKasse';
import { WEB_ONBOARDING } from '../lib/webOnboarding';
import { RECHT_WEB, rechtDeutsch, rechtsUrl } from '../lib/rechtsUrl';
import { dexwareAngeboteSichtbar } from '../winterdex/wetterFaehig';
import { anmeldeSprache } from './anmeldeSprache';
import { sprache } from '../i18n/index.ts';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** AGB/Datenschutz der App-Website: WinterDex in der Sprache der Oberfläche (lib/rechtsUrl.ts, Deutsch = wie bisher); die
 *  übrigen Apps haben ihre Rechtstexte nur auf Deutsch — Adresse wie bisher. */
const rechtLink = (landingUrl: string, seite: 'agb' | 'datenschutz'): string =>
  landingUrl === RECHT_WEB ? rechtsUrl(seite, sprache()) : `${landingUrl}/${seite}.html`;

/** Fuß (Impressum · Datenschutz · AGB): WinterDex in einer anderen Sprache als Deutsch → die Rechtstexte der WinterDex-Seite
 *  (lib/rechtsUrl.ts) — die deutschen Dexware-Seiten führen in die Dexware-Übersicht mit Prüf-Paket (17.12.2026). Deutsch und
 *  alle anderen Apps: undefined = wie bisher. */
const fussRecht = (landingUrl: string) =>
  landingUrl === RECHT_WEB && !rechtDeutsch(sprache())
    ? { impressum: rechtsUrl('impressum', sprache()), datenschutz: rechtsUrl('datenschutz', sprache()), agb: rechtsUrl('agb', sprache()) }
    : undefined;

type Mode = 'login' | 'signup' | 'reset-request' | 'reset-code';

/**
 * Login mit dem bestehenden App-Konto (E-Mail + Passwort).
 * Passwort-Reset per 6-stelligem OTP-Code — identisch zum Flow in den Mobile-Apps.
 */
export function LoginScreen({ returnTo }: {
  /**
   * Anmeldung für einen ANDEREN Bereich (z. B. WinterDex-Konto auf der ObjektDex-Seite „Aus WinterDex übernehmen“):
   * Google und der Bestätigungslink kehren in den Bereich dieser App zurück — von dort geht es hierhin weiter.
   */
  returnTo?: string;
} = {}) {
  const { app, client, confirmReturn, dismissConfirm } = useAppAuth();
  // …?konto=neu (Startseiten „Im Browser starten“, 22.12.2026): gleich „Konto anlegen“ — sonst wie bisher die Anmeldung
  const [mode, setMode] = useState<Mode>(() => startModus(window.location.search, !!confirmReturn));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  // E-Mail noch nicht bestätigt → Knopf „Bestätigungs-Mail erneut senden“
  const [unconfirmed, setUnconfirmed] = useState(false);
  // Google im Browser braucht im Supabase-Projekt das Client-Secret (die Apps melden nativ ohne an).
  // Fehlt es, landet man sonst auf der rohen Supabase-Fehlerseite „missing OAuth secret“ (Laufzettel/
  // InstallateurDex, 14.11.2026). Vorab prüfen: 302 → Knopf zeigen, 400 → nur E-Mail. Netzfehler → zeigen.
  const [googleOk, setGoogleOk] = useState<boolean | null>(null);
  useEffect(() => {
    const base = app.supabase?.url;
    if (!base) { setGoogleOk(false); return; }
    let alive = true;
    const probe = `${base}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(`${window.location.origin}/app/${app.id}`)}`;
    fetch(probe, { redirect: 'manual' })
      .then((r) => { if (alive) setGoogleOk(r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)); })
      .catch(() => { if (alive) setGoogleOk(true); });
    return () => { alive = false; };
  }, [app.id, app.supabase?.url]);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setInfo(null);
    // Meldung vom Bestätigungslink hat ihren Zweck erfüllt, sobald man etwas tut (sonst stünde sie nach dem
    // Anmelden zusätzlich als „du bist angemeldet“ oben).
    dismissConfirm();
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function onLogin(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      setUnconfirmed(false);
      const { error: err } = await client.auth.signInWithPassword({ email: email.trim(), password });
      if (err) {
        if (/email not confirmed/i.test(err.message)) setUnconfirmed(true);
        throw new Error(loginErrorText(err.message));
      }
    });
  }

  // Bestätigungslink führt zurück in diesen App-Bereich (dieselbe freigegebene Adresse wie die Google-Anmeldung).
  // ?bestaetigt=1: nach der Rückkehr „E-Mail bestätigt ✓“ zeigen (confirmReturn.ts). Außenprobe 21.11.2026: mit dem
  // Zusatz bei allen Dashboard-Projekten als Rücksprung erlaubt.
  const confirmUrl = `${window.location.origin}/app/${app.id}?bestaetigt=1`;

  /** Neues Konto anlegen (nur Apps mit webSignup) — wie die Registrierung in der App: E-Mail + Passwort, Bestätigung per Link. */
  function onSignup(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (password.length < 6) throw new Error($t('rahmen.auth.LoginScreen.bitteEinPasswortMit'));
      // Der Bestätigungslink kehrt zur Startseite des Bereichs zurück — die Unterseite (z. B. …/vor-ort) so lange merken,
      // wie der Link gilt (24 Stunden), nicht nur die 10 Minuten einer Google-Anmeldung.
      rememberReturnPath(app.id, SIGNUP_RETURN_MS, returnTo);
      const { data, error: err } = await client.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: confirmUrl, ...anmeldeSprache(sprache()) } });
      if (err) throw new Error(signupErrorText(err.message));
      // Schon registrierte Adresse: der Server antwortet aus Datenschutzgründen ohne Fehler, aber ohne Identität.
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        setMode('login');
        throw new Error($t('rahmen.auth.LoginScreen.fuerDieseEMail'));
      }
      if (!data.session) {
        setMode('login');
        setPassword('');
        setInfo($t('rahmen.auth.LoginScreen.fastFertigWirHaben', { trim: email.trim() }));
      }
      // Mit Sitzung (Bestätigung ausgeschaltet) leitet der Provider automatisch weiter.
    });
  }

  function onResend() {
    void run(async () => {
      rememberReturnPath(app.id, SIGNUP_RETURN_MS, returnTo);
      const { error: err } = await client.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: confirmUrl } });
      if (err) throw new Error(signupErrorText(err.message));
      setUnconfirmed(false);
      setInfo($t('rahmen.auth.LoginScreen.bestaetigungsEMailErneut', { trim: email.trim() }));
    });
  }

  function onGoogle() {
    void run(async () => {
      // Google kehrt immer zur Startseite des Bereichs zurück — die gewünschte Unterseite (z. B. …/einsatz)
      // merken, AppArea leitet nach der Anmeldung dorthin weiter.
      rememberReturnPath(app.id, RETURN_MS, returnTo);
      const { error: err } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/app/${app.id}`,
          // Kontoauswahl immer anzeigen statt letztes Google-Konto still zu verwenden.
          queryParams: { prompt: 'select_account' },
        },
      });
      if (err) throw new Error(googleErrorText(err.message));
      // Browser navigiert jetzt zu Google — busy bleibt bis dahin aktiv.
    });
  }

  function onResetRequest(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const { error: err } = await client.auth.resetPasswordForEmail(email.trim());
      if (err) throw new Error(resetErrorText(err.message));
      setMode('reset-code');
      setInfo($t('rahmen.auth.LoginScreen.wirHabenDirEinen', { trim: email.trim() }));
    });
  }

  function onResetVerify(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const { error: vErr } = await client.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: 'recovery',
      });
      if (vErr) throw new Error($t('rahmen.auth.LoginScreen.codeUngueltigOderAbgelaufen'));
      const { error: uErr } = await client.auth.updateUser({ password: newPassword });
      if (uErr) throw new Error(resetErrorText(uErr.message));
      // Session besteht nach verifyOtp — der Provider leitet automatisch ins Dashboard.
    });
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-logo">
          <img src={appIcon(app.id)} alt={`${app.name}-Icon`} />
        </div>
        <h2>{mode === 'signup' ? $t('rahmen.auth.LoginScreen.kontoAnlegen', { name: app.name }) : app.privatApp ? $t('rahmen.auth.LoginScreen.imBrowser', { name: app.name }) : $t('rahmen.auth.LoginScreen.dashboard', { name: app.name })}</h2>
        <p className="auth-sub">
          {mode === 'signup'
            ? <>{$t('rahmen.auth.LoginScreen.kostenlosRegistrierenDanachLegst')}{WEB_ONBOARDING[app.id] && !WEB_ONBOARDING[app.id].join ? '' : $t('rahmen.auth.LoginScreen.oderTrittstMitEinem')}{$tj('rahmen.auth.LoginScreen.dasselbeKontoGiltAuch', { name: app.name })}</>
            : googleOk === false
            ? <>{$tj('rahmen.auth.LoginScreen.meldeDichMitDeinem', { name: app.name })}</>
            : <>{$tj('rahmen.auth.LoginScreen.meldeDichMitDeinem2', { name: app.name })}</>}
        </p>

        {confirmReturn === 'ok' && (
          <div className="info-box confirm-ok" role="status">
            <CircleCheck className="i" aria-hidden />
            <span>{CONFIRM_TEXT.okSignIn}</span>
          </div>
        )}
        {confirmReturn === 'error' && <div className="error-box" role="alert">{CONFIRM_TEXT.error}</div>}
        {error && <div className="error-box">{error}</div>}
        {info && <div className="info-box">{info}</div>}
        {unconfirmed && mode === 'login' && (
          <button type="button" className="btn ghost small" style={{ marginBottom: 12 }} disabled={busy} onClick={onResend}>
            {$t('rahmen.auth.LoginScreen.bestaetigungsMailErneutSenden')}
          </button>
        )}

        {(mode === 'login' || mode === 'signup') && googleOk === true && (
          <>
            <button
              type="button"
              className="btn google"
              style={{ width: '100%' }}
              disabled={busy}
              onClick={onGoogle}
            >
              <GoogleIcon />
              {mode === 'signup' ? $t('rahmen.auth.LoginScreen.mitGoogleRegistrieren') : $t('rahmen.auth.LoginScreen.mitGoogleAnmelden')}
            </button>
            <div className="auth-divider">
              <span>{$t('rahmen.auth.LoginScreen.oderMitEMail')}</span>
            </div>
          </>
        )}

        {mode === 'login' && (
          <form onSubmit={onLogin}>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.eMail')}
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.passwort')}
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <button className="btn" style={{ width: '100%' }} disabled={busy}>
              {busy ? $t('rahmen.auth.LoginScreen.anmelden') : $t('rahmen.auth.LoginScreen.anmelden2')}
            </button>
            <div className="auth-links">
              <button
                type="button"
                className="btn ghost small"
                onClick={() => { setError(null); setInfo(null); setMode('reset-request'); }}
              >
                {$t('rahmen.auth.LoginScreen.passwortVergessen')}
              </button>
              {app.webSignup ? (
                <button type="button" className="btn ghost small" onClick={() => { setError(null); setInfo(null); setMode('signup'); }}>
                  {$t('rahmen.auth.LoginScreen.nochKeinKontoJetzt')}
                </button>
              ) : (
                <a href={app.landingUrl} target="_blank" rel="noreferrer">
                  {$t('rahmen.auth.LoginScreen.nochKeinKontoApp')}
                </a>
              )}
            </div>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={onSignup}>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.eMail')}
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.passwortMindestens6Zeichen')}
              <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button className="btn" style={{ width: '100%' }} disabled={busy}>
              {busy ? $t('rahmen.auth.LoginScreen.kontoWirdAngelegt') : $t('rahmen.auth.LoginScreen.kontoAnlegen2')}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              {$tj('rahmen.auth.LoginScreen.mitDerRegistrierungAkzeptierst', { w: ' ' })}
              <a href={rechtLink(app.landingUrl, 'agb')} target="_blank" rel="noreferrer">{$t('rahmen.auth.LoginScreen.agb')}</a>{$tj('rahmen.auth.LoginScreen.undDie', { w: ' ' })}
              <a href={rechtLink(app.landingUrl, 'datenschutz')} target="_blank" rel="noreferrer">{$t('rahmen.auth.LoginScreen.datenschutzerklaerung')}</a>.
            </p>
            <div className="auth-links">
              <button type="button" className="btn ghost small" onClick={() => { setError(null); setMode('login'); }}>
                {$t('rahmen.auth.LoginScreen.ichHabeSchonEin')}
              </button>
            </div>
          </form>
        )}

        {mode === 'reset-request' && (
          <form onSubmit={onResetRequest}>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.eMailDeinesKontos')}
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button className="btn" style={{ width: '100%' }} disabled={busy}>
              {busy ? $t('rahmen.auth.LoginScreen.sendeCode') : $t('rahmen.auth.LoginScreen.resetCodeAnfordern')}
            </button>
            <div className="auth-links">
              <button
                type="button"
                className="btn ghost small"
                onClick={() => setMode('login')}
              >
                {$t('rahmen.auth.LoginScreen.zurueckZumLogin')}
              </button>
            </div>
          </form>
        )}

        {mode === 'reset-code' && (
          <form onSubmit={onResetVerify}>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.t6StelligerCodeAus')}
              <input
                inputMode="numeric"
                maxLength={6}
                required
                className="mono"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <label className="field">
              {$t('rahmen.auth.LoginScreen.neuesPasswort')}
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </label>
            <button className="btn" style={{ width: '100%' }} disabled={busy}>
              {busy ? $t('rahmen.auth.LoginScreen.setzePasswort') : $t('rahmen.auth.LoginScreen.passwortSetzenAnmelden')}
            </button>
            <div className="auth-links">
              <button
                type="button"
                className="btn ghost small"
                onClick={() => { setError(null); setInfo(null); setMode('reset-request'); }}
              >
                {$t('rahmen.auth.LoginScreen.codeNeuAnfordern')}
              </button>
            </div>
          </form>
        )}
      </div>
      <p className="muted small" style={{ textAlign: 'center', marginTop: 14 }}>
        {app.privatApp ? (
          <>{$tj('rahmen.auth.LoginScreen.deineDatenBleibenIn', { name: app.name })}</>
        ) : (
          <>{$tj('rahmen.auth.LoginScreen.deineDatenBleibenIn2', { name: app.name })}</>
        )}
      </p>
      {/* Verbraucher-Apps (Wechselzeit, Mietzeuge): kein Hinweis auf die Dexware-Übersicht, Rechtstexte der App-Website;
          WinterDex nur in deutscher Oberfläche (dexwareAngeboteSichtbar, Land vor der Anmeldung unbekannt) */}
      {!app.privatApp && dexwareAngeboteSichtbar(null) && <SuiteHint />}
      {/* Kauf im Browser an Verbraucher (Wechselzeit, DokuDex, TourDex, CraftDex): „Verträge hier kündigen“ (§ 312k BGB) =
          Kündigungsseite der App-Website, sobald die Kasse live ist (lib/einzelKasse.ts kuendigenUrl) */}
      <LegalLinks base={app.privatApp ? app.landingUrl : undefined} kuendigen={kuendigenUrl(app)} seiten={fussRecht(app.landingUrl)} />
    </div>
  );
}

/** Bewirbt den Haupteinstieg: eine Übersicht aller Dexware-Dashboards. */
function SuiteHint() {
  return (
    <div className="suite-hint">
      <LayoutGrid className="i" aria-hidden />
      <p>
        {$t('rahmen.auth.LoginScreen.mehrereDexwareAppsIm')}<b>{$t('rahmen.auth.LoginScreen.dashboardDexwareApp')}</b>{$tj('rahmen.auth.LoginScreen.istDeinHaupteinstiegEine', { w: ' ' })}
        <Link to="/">{$t('rahmen.auth.LoginScreen.zurDashboardUebersicht')}</Link>
      </p>
    </div>
  );
}

/** Offizielles Google-„G" als Inline-SVG (keine externen Assets). */
function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden focusable="false">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function loginErrorText(raw: string): string {
  if (/invalid login credentials/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.eMailOderPasswort');
  }
  if (/email not confirmed/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.eMailAdresseNoch');
  }
  // Netz weg, zu viele Versuche, ungültige Adresse: dieselben deutschen Texte wie bei der Registrierung statt Rohtext
  return signupErrorText(raw);
}

/** Passwort vergessen (Code anfordern / neues Passwort setzen) — Supabase antwortet englisch, hier auf Deutsch. */
function resetErrorText(raw: string): string {
  if (/different from the old password|same.*password/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.dasNeuePasswortMuss');
  }
  if (/password should be at least|password.*(too short|at least)/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.dasNeuePasswortIst');
  }
  return signupErrorText(raw);
}

function signupErrorText(raw: string): string {
  // 04.12.2026 (BaumDex-Registrierung zeigte nur „{}“): auth-js meldet bei 502/503/504 JSON.stringify(Response) bzw. leer
  if (!raw.trim() || raw.trim() === '{}' || raw.trim() === '[object Object]') {
    return $t('rahmen.auth.LoginScreen.derAnmeldedienstAntwortetGerade');
  }
  if (/already (been )?registered|user already exists/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.fuerDieseEMail');
  }
  if (/password should (be at least|contain)|weak password|password is too weak/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.dasPasswortIstZu');
  }
  if (/rate limit|too many|only request this after/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.zuVieleVersucheIn');
  }
  if (/invalid.*email|unable to validate email/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.dieseEMailAdresse');
  }
  if (/signups? (are )?(not allowed|disabled)/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.dieRegistrierungIstGerade');
  }
  if (/failed to fetch|load failed|networkerror/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.keineVerbindungZumServer');
  }
  return raw;
}

function googleErrorText(raw: string): string {
  if (/provider is not enabled|unsupported provider/i.test(raw)) {
    return $t('rahmen.auth.LoginScreen.googleLoginIstFuer');
  }
  return raw;
}

const RETURN_KEY = 'dexware-dash-return';
const RETURN_MS = 10 * 60 * 1000;
const SIGNUP_RETURN_MS = 24 * 60 * 60 * 1000;

/**
 * Vor der Google-Anmeldung bzw. Registrierung: Unterseite merken, auf der die Anmeldung begonnen wurde.
 * `returnTo`: Anmeldung für einen anderen Bereich (cross) — dorthin zurück statt auf eine Unterseite dieser App.
 */
function rememberReturnPath(appId: string, ttl = RETURN_MS, returnTo?: string): void {
  try {
    const path = window.location.pathname;
    if (returnTo && returnTo.startsWith('/app/')) {
      localStorage.setItem(RETURN_KEY, JSON.stringify({ appId, path: returnTo, at: Date.now(), ttl, cross: true }));
    } else if (path.startsWith(`/app/${appId}/`) && path.length > `/app/${appId}/`.length) {
      localStorage.setItem(RETURN_KEY, JSON.stringify({ appId, path, at: Date.now(), ttl }));
    } else {
      localStorage.removeItem(RETURN_KEY);
    }
  } catch {
    /* nur Komfort */
  }
}

/**
 * Nach der Anmeldung: gemerkte Unterseite einmalig abholen (Google: höchstens 10 Minuten alt, Registrierung: so lange
 * der Bestätigungslink gilt, 24 Stunden; nur für diese App).
 */
export function takeReturnPath(appId: string): string | null {
  try {
    const raw = localStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    localStorage.removeItem(RETURN_KEY);
    const v = JSON.parse(raw) as { appId?: string; path?: string; at?: number; ttl?: number; cross?: boolean };
    if (v.appId !== appId || typeof v.path !== 'string' || !v.path.startsWith(v.cross ? '/app/' : `/app/${appId}/`)) return null;
    if (Date.now() - (v.at ?? 0) > Math.min(v.ttl ?? RETURN_MS, SIGNUP_RETURN_MS)) return null;
    return v.path;
  } catch {
    return null;
  }
}

/**
 * Angemeldet und schon auf einer Unterseite dieser App: der Merker hat sich erledigt (z. B. nach der Registrierung auf
 * derselben Seite mit Passwort angemeldet) — sonst spränge der nächste Wechsel zur Startseite einmal dorthin zurück.
 */
export function forgetReturnPath(appId: string): void {
  try {
    const raw = localStorage.getItem(RETURN_KEY);
    if (raw && (JSON.parse(raw) as { appId?: string }).appId === appId) localStorage.removeItem(RETURN_KEY);
  } catch {
    /* nur Komfort */
  }
}
