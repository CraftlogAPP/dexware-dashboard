// Mietzeuge — Bereich im Browser (02.12.2026): die Mietakte am PC ansehen. Eigene Marke (Petrol + Siegel-Gold), nur
// „von Dexware“ klein. Umfang V1, NUR LESEN: Wohnung, Protokolle mit Räumen/Fotos/Zählern/Schlüsseln/Unterschriften,
// Prüfcode + Server-Zeitstempel + Link zur Prüfseite, PDF wie die App, Mängel, Kaution-Zeitplan. Vergleich Einzug ↔ Auszug
// nur mit Wohnungs-Paket (flat.unlocked_at setzt NUR der Server). Kein Kauf im Browser. Erfassen (Fotos mit Prüfsumme,
// Unterschriften, Prüfcode holen) bleibt in der App — die Beweiskette wird im Browser nicht angefasst.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Outlet, Route, Routes, useMatch } from 'react-router-dom';
import { ClipboardCheck, Home, PiggyBank, TriangleAlert } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { useAsync, useLiveRefresh } from '../components/ui';
import { MzProvider, useMz, type MzValue } from './context';
import { loadAkte } from './data';
import { flatsSorted } from './lib/akte';
import { UebersichtPage } from './pages/Uebersicht';
import { ProtokollePage } from './pages/Protokolle';
import { ProtokollPage } from './pages/Protokoll';
import { MaengelPage } from './pages/Maengel';
import { KautionPage } from './pages/Kaution';
import type { Land } from './types';
import './mietzeuge.css';

const FLAT_KEY = 'mietzeuge-web-wohnung';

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

export function MietzeugeArea({ app }: { app: AppConfig }) {
  const dark = useSystemDark();
  useEffect(() => {
    const before = document.title;
    document.title = app.name;
    return () => {
      document.title = before;
    };
  }, [app.name]);
  return (
    <div className="mz-scope" data-theme={dark ? 'dark' : 'light'}>
      <AppArea app={app}>
        <Loader app={app}>
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<UebersichtPage />} />
              <Route path="protokolle" element={<ProtokollePage />} />
              <Route path="protokolle/:id" element={<ProtokollPage />} />
              <Route path="maengel" element={<MaengelPage />} />
              <Route path="kaution" element={<KautionPage />} />
            </Route>
          </Routes>
        </Loader>
      </AppArea>
    </div>
  );
}

function readFlatId(): string | null {
  try {
    return localStorage.getItem(FLAT_KEY);
  } catch {
    return null;
  }
}

function Loader({ app, children }: { app: AppConfig; children: ReactNode }) {
  const { client, session } = useAppAuth();
  const userId = session?.user.id ?? '';
  const st = useAsync(() => loadAkte(client, userId), [client, userId]);
  // Änderungen aus der App (neues Foto, Prüfcode …) erscheinen ohne Neuladen: still alle 2 Minuten bzw. beim Zurückwechseln
  useLiveRefresh([st.refresh], 120000);
  const [flatId, setFlatIdState] = useState<string | null>(readFlatId);
  const setFlatId = (id: string) => {
    setFlatIdState(id);
    try {
      localStorage.setItem(FLAT_KEY, id);
    } catch {
      /* nur Komfort */
    }
  };

  const value = useMemo<MzValue | null>(() => {
    const akte = st.data;
    if (!akte) return null;
    const flats = flatsSorted(akte.flats);
    const flat = flats.find((f) => f.id === flatId) ?? flats[0] ?? null;
    return {
      app,
      client,
      akte,
      flats,
      flat,
      setFlatId,
      land: ((flat?.land as Land | null | undefined) ?? akte.org.land) as Land,
      base: `/app/${app.id}`,
      refresh: st.refresh,
    };
    // setFlatId ist eine schlichte Funktion ohne Abhängigkeiten
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app, client, st.data, st.refresh, flatId]);

  if (st.loading && !st.data) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }
  if (st.error && !st.data) {
    return (
      <div className="page mz-page">
        <div className="error-box">Die Mietakte konnte nicht geladen werden: {st.error}</div>
        <button className="btn ghost" onClick={st.reload}>
          Erneut versuchen
        </button>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="page mz-page">
        <div className="mz-card mz-empty-card">
          <h2>Noch keine Mietakte</h2>
          <p className="muted">
            Dieses Konto hat noch keine Mietakte. Leg deine Wohnung in der {app.name}-App an (oder tritt mit einem Einladungs-Code bei) — danach siehst du
            Protokolle, Fotos und Mängel auch hier.
          </p>
          <a className="btn" href={app.landingUrl} target="_blank" rel="noreferrer">
            {app.name}-App laden
          </a>
        </div>
      </div>
    );
  }
  return <MzProvider value={value}>{children}</MzProvider>;
}

function Shell() {
  const { base, flats, flat, setFlatId, akte } = useMz();
  // Im einzelnen Protokoll gehört die Wohnung zum Protokoll — dort keine Auswahl
  const imProtokoll = useMatch(`${base}/protokolle/:id`);
  return (
    <div className="app-shell mz-shell">
      <nav className="app-nav mz-nav" aria-label="Mietzeuge">
        <NavLink to={base} end>
          <Home className="i" aria-hidden /> Wohnung
        </NavLink>
        <NavLink to={`${base}/protokolle`}>
          <ClipboardCheck className="i" aria-hidden /> Protokolle
        </NavLink>
        <NavLink to={`${base}/maengel`}>
          <TriangleAlert className="i" aria-hidden /> Mängel
        </NavLink>
        <NavLink to={`${base}/kaution`}>
          <PiggyBank className="i" aria-hidden /> Kaution
        </NavLink>
        <div className="nav-footer">
          <b>{akte.org.name}</b>
          <br />
          {akte.role === 'owner' ? 'Inhaber/in der Mietakte' : 'Mitglied der Mietakte'}
        </div>
      </nav>
      <main className="app-main mz-main">
        {flats.length > 1 && flat && !imProtokoll && (
          <label className="mz-flatpick">
            <span>Wohnung</span>
            <select value={flat.id} onChange={(e) => setFlatId(e.target.value)}>
              {flats.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                  {f.is_demo ? ' (Beispiel)' : f.move_out ? ' (ausgezogen)' : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        <Outlet />
      </main>
    </div>
  );
}
