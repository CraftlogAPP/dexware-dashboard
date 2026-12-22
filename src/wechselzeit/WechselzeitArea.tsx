// Wechselzeit — Bereich im Browser (02.12.2026): der Kalender für getrennte Eltern am PC. Eigene Marke, eigene Optik
// (Papier, Fraunces, Elternfarben Petrol/Bernstein — Alex 12.11.: „soll nicht wie Dexware aussehen“), nur „von Dexware“ klein.
// Umfang V1: Plan, Anfragen beantworten, Nachrichten (Text), Termine, Ausgaben (Familie Pro), Verlauf + Auszug als PDF
// (Familie Pro). Alles über dieselben Server-Wege wie die App (data.ts). Erfassen mit Fotos, Muster/Ferien ändern,
// Kind-Mappe, Familie/Einladung bleiben in der App.
// Familie Pro neu (02.12.2026): Bezugspersonen (Lesezugang, keine member-Zeile) sehen hier NUR Plan und Termine — die
// Daten kommen aus bezug_daten (Server liefert gar nichts anderes); alle anderen Seiten leiten zum Plan. Ausgaben mit
// Gratis-Grenze je Monat (pro_grenzen). Kalender-Links verwaltet nur die App. Ohne Server-Nachtrag alles wie vorher.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { CalendarDays, CalendarClock, MessageCircle, Repeat, Wallet, ScrollText, Sparkles } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { useAsync, useLiveRefresh } from '../components/ui';
import { WzProvider, useWz, type WzValue } from './context';
import { familyPro, loadBereich, proGrenzen, subscribeFamily } from './data';
import { GRENZEN_AUS } from './lib/proGrenzen';
import type { DB, Member } from './types';
import { isAlone, kidsOf, parentsOf, swapGroups, unreadIds } from './lib/web';
import { PlanPage } from './pages/Plan';
import { AnfragenPage } from './pages/Anfragen';
import { NachrichtenPage } from './pages/Nachrichten';
import { TerminePage } from './pages/Termine';
import { AusgabenPage } from './pages/Ausgaben';
import { VerlaufPage } from './pages/Verlauf';
import { AboPage } from './pages/Abo';
import { einzelKonfig } from '../lib/einzelKasse';
import { LegalLinks } from '../components/LegalLinks';
import { playUrl } from '../lib/ersteSchritte';
import { qrSvg } from '../installateurdex/geld/qr';
import './wechselzeit.css';

/** Hell/Dunkel wie das Gerät (die App macht es genauso) — ohne Umschalter, damit es einfach bleibt. */
function useSystemDark(): boolean {
  const q = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const [dark, setDark] = useState(() => q?.matches ?? false);
  useEffect(() => {
    if (!q) return;
    const on = (e: MediaQueryListEvent) => setDark(e.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, [q]);
  return dark;
}

/** Seitentitel des Tabs: „Wechselzeit“ statt „Dexware Dashboard“ (eigene Marke). */
function useTabTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
}

export function WechselzeitArea({ app }: { app: AppConfig }) {
  const dark = useSystemDark();
  useTabTitle(app.name);
  return (
    <div className="wz-scope" data-theme={dark ? 'dark' : 'light'}>
      <AppArea app={app}>
        <Loader app={app}>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<PlanPage />} />
              <Route path="anfragen" element={<NurEltern><AnfragenPage /></NurEltern>} />
              <Route path="nachrichten" element={<NurEltern><NachrichtenPage /></NurEltern>} />
              <Route path="termine" element={<TerminePage />} />
              <Route path="ausgaben" element={<NurEltern><AusgabenPage /></NurEltern>} />
              <Route path="verlauf" element={<NurEltern><VerlaufPage /></NurEltern>} />
              <Route path="abo" element={<NurEltern><AboPage /></NurEltern>} />
            </Route>
          </Routes>
        </Loader>
      </AppArea>
    </div>
  );
}

/** Seiten nur für Eltern (Anfragen, Nachrichten, Ausgaben, Verlauf): Bezugspersonen landen beim Plan. */
function NurEltern({ children }: { children: ReactNode }) {
  const { bezug, base } = useWz();
  return bezug ? <Navigate to={base} replace /> : <>{children}</>;
}

function Loader({ app, children }: { app: AppConfig; children: ReactNode }) {
  const { client, session } = useAppAuth();
  const userId = session?.user.id ?? '';
  const fam = useAsync(() => loadBereich(client, userId), [client, userId]);
  const istBezug = !!fam.data?.bezug;
  // Familie Pro und Gratis-Grenzen: genutzt nur bei Eltern (für Bezugspersonen liefert der Server nichts Passendes)
  const pro = useAsync(() => familyPro(client), [client, userId]);
  const grenzen = useAsync(() => proGrenzen(client), [client, userId]);
  const familyId = istBezug ? undefined : fam.data?.db.family.id;
  const { refresh } = fam;
  // Änderungen des anderen Elternteils (Nachricht, Antwort, Ausgabe …) kommen ohne Neuladen an (Bezugspersonen: kein
  // Realtime — RLS ließe ohnehin nichts durch; sie bekommen den Stand still jede Minute)
  useEffect(() => (familyId ? subscribeFamily(client, familyId, refresh) : undefined), [client, familyId, refresh]);
  // Lesebestätigungen und alles, was Realtime verpasst: still jede Minute, sofort beim Zurückwechseln in den Tab
  useLiveRefresh([refresh, grenzen.refresh], 60000);

  const value = useMemo<WzValue | null>(() => {
    const data = fam.data;
    if (!data) return null;
    const db: DB = data.db;
    // Bezugsperson: kein Mitglied — „ich“ nur als Platzhalter (keine Seite für Bezugspersonen liest ihn)
    const me: Member | undefined = data.bezug
      ? { family_id: db.family.id, user_id: userId, slot: 'a', display_name: data.bezug.name, color: '', created_at: data.bezug.seit }
      : db.members.find((m) => m.user_id === userId);
    if (!me) return null;
    return {
      app,
      client,
      userId,
      db,
      me,
      parents: parentsOf(db, userId),
      kids: kidsOf(db),
      alone: isAlone(db),
      pro: data.bezug ? false : pro.loading && pro.data === null ? null : pro.data,
      base: `/app/${app.id}`,
      refresh: fam.refresh,
      refreshPro: pro.reload,
      grenzen: grenzen.data ?? GRENZEN_AUS,
      bezug: data.bezug,
    };
  }, [app, client, userId, fam.data, fam.refresh, pro.data, pro.loading, pro.reload, grenzen.data]);

  if (fam.loading && !fam.data) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }
  if (fam.error && !fam.data) {
    return (
      <div className="page wz-page">
        <div className="error-box">Die Familie konnte nicht geladen werden: {fam.error}</div>
        <button className="btn ghost" onClick={fam.reload}>
          Erneut versuchen
        </button>
      </div>
    );
  }
  if (!value) return <KeineFamilie app={app} email={session?.user.email ?? ''} />;
  return <WzProvider value={value}>{children}</WzProvider>;
}

/** Erster Besuch ohne Familie (Abendrunde 22.12.2026): vorher ein Satz und ein blasser Knopf, klebte oben am Kopf.
 *  Jetzt die zwei Wege (anlegen / beitreten), QR-Code am PC, mit welchem Konto man angemeldet ist (häufigster Grund:
 *  in der App mit einem anderen Konto) und dass die Familie von selbst erscheint (Loader frischt jede Minute und beim
 *  Zurückwechseln in den Tab auf). */
function KeineFamilie({ app, email }: { app: AppConfig; email: string }) {
  const store = app.playId ? playUrl(app.playId) : app.landingUrl;
  const qr = useMemo(() => {
    if (!app.playId) return '';
    try {
      return window.matchMedia('(max-width: 760px)').matches ? '' : qrSvg(playUrl(app.playId));
    } catch {
      return '';
    }
  }, [app.playId]);
  return (
    <div className="page wz-page">
      <div className="wz-card wz-empty-card wz-keine-familie">
        <h2>Noch keine Familie</h2>
        <p className="muted wz-keine-familie-intro">
          Die Familie legt ihr in der {app.name}-App an – das dauert eine Minute. Danach siehst du hier am Computer Plan, Termine, Nachrichten und
          Ausgaben.
        </p>
        <div className="wz-wege">
          <div className="wz-weg">
            <span className="wz-weg-nr" aria-hidden>
              1
            </span>
            <div>
              <b>Familie neu anlegen</b>
              <span className="muted">Du legst die Familie an und lädst den anderen Elternteil mit einem Code ein.</span>
            </div>
          </div>
          <div className="wz-weg">
            <span className="wz-weg-nr" aria-hidden>
              2
            </span>
            <div>
              <b>Einer Familie beitreten</b>
              <span className="muted">Der andere Elternteil hat schon angelegt? Gib in der App seinen Einladungs-Code ein.</span>
            </div>
          </div>
        </div>
        <div className="wz-keine-familie-los">
          {qr && (
            <div
              className="wz-qr"
              aria-label={`QR-Code: ${app.name} bei Google Play`}
              role="img"
              dangerouslySetInnerHTML={{ __html: qr }}
            />
          )}
          <div className="wz-keine-familie-knoepfe">
            {qr && <span className="small muted">Mit dem Handy scannen oder:</span>}
            <a className="btn wz-btn-los" href={store} target="_blank" rel="noreferrer">
              {app.name}-App laden
            </a>
            {app.playId && (
              <a className="small muted" href={app.landingUrl} target="_blank" rel="noreferrer">
                Mehr über {app.name}
              </a>
            )}
          </div>
        </div>
        <p className="small muted wz-keine-familie-fuss">
          Sobald die Familie steht, erscheint sie hier von selbst.
          {email && (
            <>
              <br />
              Angemeldet als <b>{email}</b> – in der App dasselbe Konto nutzen.
            </>
          )}
        </p>
      </div>
    </div>
  );
}

/** Bezugsperson: nur Plan und Termine, Hinweis „nur lesen“; ruht der Zugang, nur dieser Hinweis. */
function BezugShell() {
  const { base, db, bezug, app } = useWz();
  const d = bezug!;
  return (
    <div className="app-shell wz-shell">
      <nav className="app-nav wz-nav" aria-label="Wechselzeit">
        <NavLink to={base} end>
          <CalendarDays className="i" aria-hidden /> Plan
        </NavLink>
        <NavLink to={`${base}/termine`}>
          <CalendarClock className="i" aria-hidden /> Termine
        </NavLink>
        <div className="nav-footer">
          <b>{db.family.name}</b>
          <br />
          Lesezugang als {d.name}
          <br />
          nur lesen
        </div>
      </nav>
      <main className="app-main wz-main">
        {d.ruht ? (
          <div className="wz-page wz-narrow">
            <div className="wz-card wz-empty-card">
              <h2>Zugang ruht</h2>
              <p className="muted">
                {d.grund === 'aus'
                  ? 'Der Lesezugang ist gerade ausgeschaltet. Bitte später noch einmal nachsehen — nichts wurde gelöscht.'
                  : 'Familie Pro der Familie ist gerade nicht aktiv. Sobald es wieder läuft, siehst du Plan und Termine hier wieder. Nichts wurde gelöscht.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="small muted wz-lesezugang">
              Du siehst Plan und Termine von {db.family.name} — nur lesen. Nachrichten, Ausgaben und die Kind-Mappe bleiben bei den Eltern. Deinen Zugang beendest du in der {app.name}-App.
            </p>
            <Outlet />
          </>
        )}
      </main>
    </div>
  );
}

function Shell() {
  const { app, base, db, userId, me, parents, pro, bezug } = useWz();
  const { search } = useLocation();
  if (bezug) return <BezugShell />;
  // Familie Pro im Browser (Runde 2, 02.12.2026): erst mit dem Schalter (bzw. ?kasse=sandbox)
  const kaufen = !!einzelKonfig(app.id, { env: import.meta.env, search });
  const toMe = swapGroups(db.swaps, userId).toMe.length;
  const unread = unreadIds(db, userId).length;
  // Elternfarben als CSS-Variablen (nur geprüfte #RRGGBB-Werte aus parentsOf)
  const style = { '--wz-a': parents.a.color, '--wz-b': parents.b.color } as CSSProperties;
  return (
    <div className="app-shell wz-shell" style={style}>
      <nav className="app-nav wz-nav" aria-label="Wechselzeit">
        <NavLink to={base} end>
          <CalendarDays className="i" aria-hidden /> Plan
        </NavLink>
        <NavLink to={`${base}/anfragen`}>
          <Repeat className="i" aria-hidden /> Anfragen
          {toMe > 0 && <span className="wz-count" aria-label={`${toMe} offen für dich`}>{toMe}</span>}
        </NavLink>
        <NavLink to={`${base}/nachrichten`}>
          <MessageCircle className="i" aria-hidden /> Nachrichten
          {unread > 0 && <span className="wz-count" aria-label={`${unread} ungelesen`}>{unread}</span>}
        </NavLink>
        <NavLink to={`${base}/termine`}>
          <CalendarClock className="i" aria-hidden /> Termine
        </NavLink>
        <NavLink to={`${base}/ausgaben`}>
          <Wallet className="i" aria-hidden /> Ausgaben
        </NavLink>
        <NavLink to={`${base}/verlauf`}>
          <ScrollText className="i" aria-hidden /> Verlauf &amp; PDF
        </NavLink>
        {kaufen && (
          <NavLink to={`${base}/abo`}>
            <Sparkles className="i" aria-hidden /> Familie Pro
          </NavLink>
        )}
        <div className="nav-footer">
          <b>{db.family.name}</b>
          <br />
          Du: {parents[me.slot].name}
          <br />
          {pro === true ? 'Familie Pro aktiv' : pro === false ? 'Gratis-Version' : 'Familie Pro: wird geprüft'}
        </div>
      </nav>
      <main className="app-main wz-main">
        <Outlet />
        {/* Kauf im Browser: „Verträge hier kündigen“ (§ 312k BGB) unter jeder Seite des Bereichs – auch am Handy, wo die
            Navi-Fußzeile ausgeblendet ist. Ziel ist die Bestätigungsseite der App-Website. */}
        {kaufen && <LegalLinks base={app.landingUrl} kuendigen={`${app.landingUrl}/kuendigen.html`} />}
      </main>
    </div>
  );
}
