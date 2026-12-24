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
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/dk.ts';

// DokuDex ist Single-User wie CraftDex/TourDex (kein Betrieb/Team/OrgGate):
// nach dem Login hängt das ganze Dokumentenarchiv direkt am Konto.
export function DokudexArea({ app }: { app: AppConfig }) {
  return (
    // Die Dexware-Übersicht gibt es nur auf Deutsch: Logo-Link und „Alle Dashboards“ nur in deutscher Oberfläche (wie WinterDex)
    <AppArea app={app} dexwareLinks={$sprache() === 'de'}>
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
          <LayoutDashboard className="i" aria-hidden />{$t('dk.DokudexArea.uebersicht')}
        </NavLink>
        <NavLink to={`${base}/dokumente`}><FileText className="i" aria-hidden />{$t('dk.DokudexArea.dokumente')}</NavLink>
        <NavLink to={`${base}/projekte`}><FolderOpen className="i" aria-hidden />{$t('dk.DokudexArea.projekte')}</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden />{$t('dk.DokudexArea.abo')}</NavLink>
        {zentralImMenue(app.id) && (
          <NavLink to={`${base}/rueckmeldung`}><MessageSquare className="i" aria-hidden />{$t('dk.DokudexArea.fehlerMelden')}</NavLink>
        )}
        <div className="nav-footer">
          {session && (
            <>
              <b>{session.user.email}</b>
              <br />
              {$t('dk.DokudexArea.persoenlichesKonto')}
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
