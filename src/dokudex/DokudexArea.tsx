import { NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { CreditCard, FileText, FolderOpen, LayoutDashboard, MessageSquare } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { AboPage } from '../components/AboPage';
import { LegalLinks } from '../components/LegalLinks';
import { kuendigenUrl } from '../lib/einzelKasse';
import { Overview } from './pages/Overview';
import { Documents } from './pages/Documents';
import { DocumentDetail } from './pages/DocumentDetail';
import { Projects } from './pages/Projects';
import { FeedbackForm } from '../components/FeedbackForm';
import { ZENTRAL_FEEDBACK_FREI, zentralImMenue } from '../lib/feedbackZentral';

// DokuDex ist Single-User wie CraftDex/TourDex (kein Betrieb/Team/OrgGate):
// nach dem Login hängt das ganze Dokumentenarchiv direkt am Konto.
export function DokudexArea({ app }: { app: AppConfig }) {
  return (
    <AppArea app={app}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="dokumente" element={<Documents />} />
          <Route path="dokumente/:id" element={<DocumentDetail />} />
          <Route path="projekte" element={<Projects />} />
          <Route path="abo" element={<AboPage />} />
          {/* „Fehler melden“ über app-feedback: vorbereitet — Seite nur im Dev-Server, bis ZENTRAL_FEEDBACK_FREI (lib/feedbackZentral.ts) */}
          {(ZENTRAL_FEEDBACK_FREI || import.meta.env.DEV) && <Route path="rueckmeldung" element={<FeedbackForm zentral />} />}
        </Route>
      </Routes>
    </AppArea>
  );
}

function Shell() {
  const { app, session } = useAppAuth();
  // Absolute Pfade: Die Shell rendert in einer pathless Layout-Route unter einer
  // Splat-Route — relative NavLinks würden sich dort an die aktuelle URL anhängen.
  const base = `/app/${app.id}`;
  // Pro im Browser (Paddle) an Verbraucher: „Verträge hier kündigen“ (§ 312k BGB) unter jeder Seite, solange die Kasse live ist
  const kuendigen = kuendigenUrl(app);

  return (
    <div className="app-shell">
      <nav className="app-nav">
        <NavLink to={base} end>
          <LayoutDashboard className="i" aria-hidden /> Übersicht
        </NavLink>
        <NavLink to={`${base}/dokumente`}><FileText className="i" aria-hidden /> Dokumente</NavLink>
        <NavLink to={`${base}/projekte`}><FolderOpen className="i" aria-hidden /> Projekte</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden /> Abo</NavLink>
        {zentralImMenue(app.id) && (
          <NavLink to={`${base}/rueckmeldung`}><MessageSquare className="i" aria-hidden /> Fehler melden</NavLink>
        )}
        <div className="nav-footer">
          {session && (
            <>
              <b>{session.user.email}</b>
              <br />
              Persönliches Konto
            </>
          )}
        </div>
      </nav>
      <main className="app-main">
        <Outlet />
        {kuendigen && <LegalLinks base={app.landingUrl} kuendigen={kuendigen} />}
      </main>
    </div>
  );
}
