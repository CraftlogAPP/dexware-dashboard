import { NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { Car, CreditCard, FileDown, LayoutDashboard, MapPin, Route as RouteIcon, MessageSquare } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { AboPage } from '../components/AboPage';
import { LegalLinks } from '../components/LegalLinks';
import { kuendigenUrl } from '../lib/einzelKasse';
import { Overview } from './pages/Overview';
import { Trips } from './pages/Trips';
import { TripDetail } from './pages/TripDetail';
import { Vehicles } from './pages/Vehicles';
import { Places } from './pages/Places';
import { Report } from './pages/Report';
import { FeedbackForm } from '../components/FeedbackForm';
import { ZENTRAL_FEEDBACK_FREI, zentralImMenue } from '../lib/feedbackZentral';
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/td.ts';

// TourDex ist Single-User wie CraftDex (kein Betrieb/Team/OrgGate): nach dem
// Login hängen alle Fahrten/Fahrzeuge/Orte direkt am Konto.
export function TourdexArea({ app }: { app: AppConfig }) {
  return (
    // Die Dexware-Übersicht gibt es nur auf Deutsch: Logo-Link und „Alle Dashboards“ nur in deutscher Oberfläche (wie WinterDex)
    <AppArea app={app} dexwareLinks={$sprache() === 'de'}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="fahrten" element={<Trips />} />
          <Route path="fahrten/:id" element={<TripDetail />} />
          <Route path="fahrzeuge" element={<Vehicles />} />
          <Route path="orte" element={<Places />} />
          <Route path="bericht" element={<Report />} />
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
          <LayoutDashboard className="i" aria-hidden />{$t('td.TourdexArea.uebersicht')}
        </NavLink>
        <NavLink to={`${base}/fahrten`}><RouteIcon className="i" aria-hidden />{$t('td.TourdexArea.fahrten')}</NavLink>
        <NavLink to={`${base}/fahrzeuge`}><Car className="i" aria-hidden />{$t('td.TourdexArea.fahrzeuge')}</NavLink>
        <NavLink to={`${base}/orte`}><MapPin className="i" aria-hidden />{$t('td.TourdexArea.orte')}</NavLink>
        <NavLink to={`${base}/bericht`}><FileDown className="i" aria-hidden />{$t('td.TourdexArea.fahrtenbuchPdf')}</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden />{$t('td.TourdexArea.abo')}</NavLink>
        {zentralImMenue(app.id) && (
          <NavLink to={`${base}/rueckmeldung`}><MessageSquare className="i" aria-hidden />{$t('td.TourdexArea.fehlerMelden')}</NavLink>
        )}
        <div className="nav-footer">
          {session && (
            <>
              <b>{session.user.email}</b>
              <br />
              {$t('td.TourdexArea.persoenlichesKonto')}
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
