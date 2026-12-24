import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, SlidersHorizontal } from 'lucide-react';
import { APPS, STATUS_ORDER, appIcon, type AppConfig } from '../apps/registry';
import { DueBell } from '../duechecks/DueBell';
import { DueCockpit } from '../duechecks/DueCockpit';
import { aufzaehlung } from '../duechecks/stand';
import { useDueChecks } from '../duechecks/useDueChecks';
import { useHiddenApps } from '../lib/appPrefs';
import { LegalLinks } from '../components/LegalLinks';
import { startGruppen } from './startGruppen';

export function Home() {
  // unlisted (z. B. ObjektDex vor dem Launch): nur per Direktadresse, nicht auf der Startseite
  const listed = APPS.filter((a) => !a.unlisted);
  const apps = [...listed].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  // Externe Dashboards (BaumDex) zählen mit — für den Nutzer ist es genauso ein Dashboard
  const liveCount = listed.filter(
    (a) => a.status === 'dashboard' || a.status === 'external',
  ).length;
  const due = useDueChecks();
  const { hidden, toggle, reset } = useHiddenApps();
  const visible = apps.filter((a) => !hidden.has(a.id));
  // Angemeldet in mindestens einer App: „Deine Apps“ = die angemeldeten (+ externe wie BaumDex bleiben unten),
  // der Rest unter „Weitere Dexware-Apps“. Vorher hießen alle 17 „Deine Apps“, auch für Ein-App-Kunden.
  const signedInIds = due.sessionsChecked ? new Set(Object.keys(due.sessions).filter((id) => due.sessions[id])) : new Set<string>();
  // Reihenfolge wie der Hub: WinterDex zuerst, Block „Prüf-Paket (Dexware Suite)“, Block „Weitere Apps von Dexware“
  const gruppen = startGruppen(visible, signedInIds);
  const tile = (app: AppConfig, i: number) => (
    <AppTile
      key={app.id}
      app={app}
      index={i}
      dueCount={due.results[app.id]?.count ?? 0}
      signedIn={due.sessionsChecked && app.id in due.sessions ? due.sessions[app.id] : null}
    />
  );

  return (
    <>
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Dexware Dashboard">
          <img src="/dexware.webp" alt="" width="28" height="28" />
          <span className="wm">
            Dex<span>ware</span>
          </span>
          <span className="brand-sub">Dashboard</span>
        </Link>
        <div className="spacer" />
        <div className="home-actions">
          <AuthStatus signedIn={due.signedInCount} total={due.appCount} mitFristen={due.mitFristen} />
          <DueBell {...due} />
          <AppsMenu apps={apps} hidden={hidden} toggle={toggle} reset={reset} />
          <a
            className="btn ghost small hide-sm"
            href="https://dexware.app"
            target="_blank"
            rel="noreferrer"
          >
            dexware.app
            <ArrowUpRight className="i" aria-hidden />
          </a>
        </div>
      </header>

      <main className="page">
        <section className="hero">
          <div className="kicker">
            <span className="pulse-dot" aria-hidden />
            {liveCount} Dashboards live — gleiche Daten wie in deinen Apps
          </div>
          <h1>
            Dein Betrieb. <em>Alle Nachweise.</em>
            <br />
            Ein Cockpit.
          </h1>
          <p>
            Das Dexware-Web-Dashboard: Objekte, Kontrollen und Fristen deiner
            Apps am großen Bildschirm — gleiche Daten, live. Anmeldung mit deinem
            App-Konto: per Google oder E-Mail + Passwort.
          </p>
        </section>

        <DueCockpit {...due} />

        {visible.length > 0 ? (
          gruppen.map((g, gi) => {
            const vorher = gruppen.slice(0, gi).reduce((n, x) => n + x.apps.length, 0);
            return (
              <div key={g.titel ?? gi}>
                {g.titel && <h2 className={`group-title${gi > 0 ? ' more' : ''}`}>{g.titel}</h2>}
                <div className="tile-grid">{g.apps.map((app, i) => tile(app, vorher + i))}</div>
              </div>
            );
          })
        ) : (
          <div className="tiles-empty">
            <p>Alle Apps sind ausgeblendet.</p>
            <button type="button" className="btn ghost small" onClick={reset}>
              Alle anzeigen
            </button>
          </div>
        )}
        {hidden.size > 0 && visible.length > 0 && (
          <p className="tiles-hidden-hint">
            {hidden.size} {hidden.size === 1 ? 'App' : 'Apps'} ausgeblendet —{' '}
            <button type="button" onClick={reset}>
              alle anzeigen
            </button>
          </p>
        )}
        <LegalLinks />
      </main>
    </>
  );
}

/**
 * Dezenter Anmelde-Status neben der Glocke: zeigt, ob überhaupt eine App
 * angemeldet ist — nur dann kann die Glocke Fälligkeiten melden.
 */
function AuthStatus({ signedIn, total, mitFristen }: { signedIn: number | null; total: number; mitFristen: string[] }) {
  if (signedIn === null) return null; // Session-Prüfung läuft noch — kein Flackern
  const on = signedIn > 0;
  return (
    <span
      className={`auth-status${on ? ' on' : ''}`}
      title={
        on
          ? `In ${signedIn} von ${total} Apps angemeldet.${mitFristen.length > 0 ? ` Die Glocke prüft die Fälligkeiten in ${aufzaehlung(mitFristen)}.` : ''}`
          : 'In keiner App angemeldet — Fälligkeiten erscheinen erst nach Anmeldung in einem Dashboard.'
      }
    >
      <span className="auth-status-dot" aria-hidden />
      {on ? `Angemeldet · ${signedIn}/${total}` : 'Nicht angemeldet'}
    </span>
  );
}

/** Ausklapp-Menü rechts oben: welche App-Kacheln die Startseite zeigt. */
function AppsMenu({
  apps,
  hidden,
  toggle,
  reset,
}: {
  apps: AppConfig[];
  hidden: Set<string>;
  toggle: (id: string) => void;
  reset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Klick außerhalb oder Escape schließt das Panel.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="apps-menu" ref={ref}>
      <button
        type="button"
        className="btn ghost small apps-menu-btn"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Auswählen, welche Apps die Startseite zeigt"
      >
        <SlidersHorizontal className="i" aria-hidden />
        <span className="hide-sm">Apps</span>
        {hidden.size > 0 && ` ${apps.length - hidden.size}/${apps.length}`}
      </button>
      {open && (
        <div className="apps-menu-panel" role="dialog" aria-label="Startseite anpassen">
          <div className="apps-menu-head">
            <b>Startseite anpassen</b>
            <button
              type="button"
              className="apps-menu-reset"
              onClick={reset}
              disabled={hidden.size === 0}
            >
              Alle anzeigen
            </button>
          </div>
          <p className="apps-menu-hint">
            Abgewählte Apps werden nur ausgeblendet — Daten und Fristen-Glocke bleiben
            unberührt. Jederzeit hier wieder einschaltbar.
          </p>
          {apps.map((a) => {
            const shown = !hidden.has(a.id);
            return (
              <button
                type="button"
                key={a.id}
                className={`apps-menu-row${shown ? ' on' : ''}`}
                onClick={() => toggle(a.id)}
                aria-pressed={shown}
                style={{ '--accent': a.theme.accent } as React.CSSProperties}
              >
                <img src={appIcon(a.id)} alt="" loading="lazy" />
                <span className="apps-menu-name">{a.name}</span>
                <span className="apps-menu-check" aria-hidden>
                  {shown && <Check className="i" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function AppTile({
  app,
  index,
  dueCount,
  signedIn,
}: {
  app: AppConfig;
  index: number;
  dueCount: number;
  /** null = kein eigener Login (extern/soon) oder Prüfung läuft noch */
  signedIn: boolean | null;
}) {
  const style = {
    '--tile-accent': app.theme.accent,
    '--enter-delay': `${index * 45}ms`,
  } as React.CSSProperties;

  const body = (
    <>
      <div className="tile-head">
        <img className="tile-icon" src={appIcon(app.id)} alt="" loading="lazy" />
        <h3>{app.name}</h3>
        {dueCount > 0 && (
          <span className="tile-due" title="Fällige Prüfungen">
            {dueCount} fällig
          </span>
        )}
        {app.status !== 'soon' && (
          <span className="tile-arrow" aria-hidden>
            {app.status === 'external' ? (
              <ArrowUpRight className="i" />
            ) : (
              <ArrowRight className="i" />
            )}
          </span>
        )}
      </div>
      <p>{app.tagline}</p>
      <div className="tile-foot">
        {app.status === 'dashboard' && <span className="tile-open">Dashboard öffnen</span>}
        {signedIn !== null && (
          <span
            className={`auth-status tile-auth${signedIn ? ' on' : ''}`}
            title={
              signedIn
                ? `Bei ${app.name} angemeldet — Daten und Fälligkeiten werden geladen.`
                : `Bei ${app.name} nicht angemeldet — zum Anmelden Dashboard öffnen.`
            }
          >
            <span className="auth-status-dot" aria-hidden />
            {signedIn ? 'angemeldet' : 'nicht angemeldet'}
          </span>
        )}
        {app.status === 'external' && (
          <span
            className="tile-open"
            title="Externes Dashboard — läuft unter eigener Adresse, öffnet in neuem Tab"
          >
            Externes Portal öffnen
          </span>
        )}
        {app.status === 'soon' && <span className="badge">Dashboard folgt</span>}
      </div>
    </>
  );

  if (app.status === 'dashboard') {
    return (
      <Link className="tile" style={style} to={`/app/${app.id}`}>
        {body}
      </Link>
    );
  }
  if (app.status === 'external' && app.externalUrl) {
    return (
      <a
        className="tile"
        style={style}
        href={app.externalUrl}
        target="_blank"
        rel="noreferrer"
       
      >
        {body}
      </a>
    );
  }
  return (
    <div className="tile disabled" style={style}>
      {body}
    </div>
  );
}
