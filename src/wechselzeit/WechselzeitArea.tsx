// Wechselzeit — Bereich im Browser (02.12.2026): der Kalender für getrennte Eltern am PC. Eigene Marke, eigene Optik
// (Papier, Fraunces, Elternfarben Petrol/Bernstein — Alex 12.11.: „soll nicht wie Dexware aussehen“), nur „von Dexware“ klein.
// Umfang V1: Plan, Anfragen beantworten, Nachrichten (Text), Termine, Ausgaben (Familie Pro), Verlauf + Auszug als PDF
// (Familie Pro). Alles über dieselben Server-Wege wie die App (data.ts). Erfassen mit Fotos, Muster/Ferien ändern,
// Kind-Mappe, Familie/Einladung bleiben in der App.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { CalendarDays, CalendarClock, MessageCircle, Repeat, Wallet, ScrollText } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { useAsync, useLiveRefresh } from '../components/ui';
import { WzProvider, useWz, type WzValue } from './context';
import { familyPro, loadFamily, subscribeFamily } from './data';
import { isAlone, kidsOf, parentsOf, swapGroups, unreadIds } from './lib/web';
import { PlanPage } from './pages/Plan';
import { AnfragenPage } from './pages/Anfragen';
import { NachrichtenPage } from './pages/Nachrichten';
import { TerminePage } from './pages/Termine';
import { AusgabenPage } from './pages/Ausgaben';
import { VerlaufPage } from './pages/Verlauf';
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
              <Route path="anfragen" element={<AnfragenPage />} />
              <Route path="nachrichten" element={<NachrichtenPage />} />
              <Route path="termine" element={<TerminePage />} />
              <Route path="ausgaben" element={<AusgabenPage />} />
              <Route path="verlauf" element={<VerlaufPage />} />
            </Route>
          </Routes>
        </Loader>
      </AppArea>
    </div>
  );
}

function Loader({ app, children }: { app: AppConfig; children: ReactNode }) {
  const { client, session } = useAppAuth();
  const userId = session?.user.id ?? '';
  const fam = useAsync(() => loadFamily(client, userId), [client, userId]);
  const pro = useAsync(() => familyPro(client), [client, userId]);
  const familyId = fam.data?.family.id;
  const { refresh } = fam;
  // Änderungen des anderen Elternteils (Nachricht, Antwort, Ausgabe …) kommen ohne Neuladen an
  useEffect(() => (familyId ? subscribeFamily(client, familyId, refresh) : undefined), [client, familyId, refresh]);
  // Lesebestätigungen und alles, was Realtime verpasst: still jede Minute, sofort beim Zurückwechseln in den Tab
  useLiveRefresh([refresh], 60000);

  const value = useMemo<WzValue | null>(() => {
    const db = fam.data;
    if (!db) return null;
    const me = db.members.find((m) => m.user_id === userId);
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
      pro: pro.loading && pro.data === null ? null : pro.data,
      base: `/app/${app.id}`,
      refresh: fam.refresh,
      refreshPro: pro.reload,
    };
  }, [app, client, userId, fam.data, fam.refresh, pro.data, pro.loading, pro.reload]);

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
  if (!value) {
    return (
      <div className="page wz-page">
        <div className="wz-card wz-empty-card">
          <h2>Noch keine Familie</h2>
          <p className="muted">
            Dieses Konto gehört noch zu keiner Familie. Lege die Familie in der {app.name}-App an oder tritt mit dem Einladungs-Code des anderen
            Elternteils bei — danach siehst du sie hier.
          </p>
          <a className="btn" href={app.landingUrl} target="_blank" rel="noreferrer">
            {app.name}-App laden
          </a>
        </div>
      </div>
    );
  }
  return <WzProvider value={value}>{children}</WzProvider>;
}

function Shell() {
  const { base, db, userId, me, parents, pro } = useWz();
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
      </main>
    </div>
  );
}
