import { NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { CreditCard, Hammer, LayoutDashboard, MessageSquare } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { AboPage } from '../components/AboPage';
import { LegalLinks } from '../components/LegalLinks';
import { kuendigenUrl } from '../lib/einzelKasse';
import { Overview } from './pages/Overview';
import { Projects } from './pages/Projects';
import { ProjectDetail } from './pages/ProjectDetail';
import { FeedbackForm } from '../components/FeedbackForm';
import { ZENTRAL_FEEDBACK_FREI, zentralImMenue } from '../lib/feedbackZentral';
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/cd.ts';

// CraftDex ist Single-User (kein Betrieb/Team/OrgGate): nach dem Login
// hängen alle Projekte direkt am Konto.
export function CraftdexArea({ app }: { app: AppConfig }) {
  return (
    // Die Dexware-Übersicht gibt es nur auf Deutsch: Logo-Link und „Alle Dashboards“ nur in deutscher Oberfläche (wie WinterDex)
    <AppArea app={app} dexwareLinks={$sprache() === 'de'}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="auftraege" element={<Projects />} />
          <Route path="auftraege/:id" element={<ProjectDetail />} />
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
          <LayoutDashboard className="i" aria-hidden />{$t('cd.CraftdexArea.uebersicht')}
        </NavLink>
        <NavLink to={`${base}/auftraege`}><Hammer className="i" aria-hidden />{$t('cd.CraftdexArea.projekte')}</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden />{$t('cd.CraftdexArea.abo')}</NavLink>
        {zentralImMenue(app.id) && (
          <NavLink to={`${base}/rueckmeldung`}><MessageSquare className="i" aria-hidden />{$t('cd.CraftdexArea.fehlerMelden')}</NavLink>
        )}
        <div className="nav-footer">
          {session && (
            <>
              <b>{session.user.email}</b>
              <br />
              {$t('cd.CraftdexArea.persoenlichesKonto')}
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
