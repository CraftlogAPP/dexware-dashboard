import { lazy, Suspense, type ReactNode } from 'react';
import { NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { CreditCard, IdCard, LayoutDashboard, Truck, Users, MessageSquare } from 'lucide-react';
import type { AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useAppAuth } from '../auth/AppAuthContext';
import { OrgGate, OrgProvider, useOrg } from '../components/OrgContext';
import { WebOnboarding } from '../components/WebOnboarding';
import { fetchKfzOrgContext } from './api';
import { AboPage } from '../components/AboPage';
import { Overview } from './pages/Overview';
import { Vehicles } from './pages/Vehicles';
import { VehicleDetail } from './pages/VehicleDetail';
import { Drivers } from './pages/Drivers';
import { DriverDetail } from './pages/DriverDetail';
import { Team } from './pages/Team';
import { VOR_ORT_PATH } from '../pruefen/Scope';
import { VorOrtSwitch } from '../pruefen/ModeSwitch';
import { useHomeScreenIcon } from '../pruefen/homeScreen';
import { KfzVorOrtScope } from './vorOrt/Scope';
import { KfzVorOrt, type KfzVorOrtPages } from './vorOrt/KfzVorOrt';
import { FeedbackForm } from '../components/FeedbackForm';
import { ZENTRAL_FEEDBACK_FREI, zentralImMenue } from '../lib/feedbackZentral';
import { $sprache, $t } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

// Import ist Schreibtischarbeit: eigene Seiten, erst beim Öffnen geladen (nicht in „Vor Ort“)
const VehicleImport = lazy(() => import('./pages/FleetImport').then((m) => ({ default: m.VehicleImport })));
const DriverImport = lazy(() => import('./pages/FleetImport').then((m) => ({ default: m.DriverImport })));

function Lazy({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="empty">
          <span className="spinner" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

// „Vor Ort“ mit Beispieldaten — nur im Dev-Server (/app/kfzdex/vor-ort?demo), fehlt im Produktions-Build.
const VorOrtDemo = import.meta.env.DEV
  ? lazy(() => import('./vorOrt/demo').then((m) => ({ default: m.KfzVorOrtDemoArea })))
  : null;

function demoWanted(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('demo')) sessionStorage.setItem('kd-vorort-demo', '1');
    return sessionStorage.getItem('kd-vorort-demo') === '1';
  } catch {
    return new URLSearchParams(window.location.search).has('demo');
  }
}

// Dieselben Seiten wie im Dashboard, eingebunden in die Handy-Ansicht „Vor Ort“ (eine Quelle).
const VOR_ORT_PAGES: KfzVorOrtPages = {
  vehicles: <Vehicles />,
  vehicleDetail: <VehicleDetail />,
  drivers: <Drivers />,
  driverDetail: <DriverDetail />,
  team: <Team />,
  abo: <AboPage />,
};

// KfzDex nutzt das Betrieb/Team-Modell, aber mit eigener org_member-Tabelle
// und permanentem Invite-Code — daher eigener Org-Fetcher + eigene Team-Seite.
export function KfzdexArea({ app }: { app: AppConfig }) {
  useHomeScreenIcon('KfzDex', '/icons/kfzdex-180.png');
  if (VorOrtDemo && demoWanted()) return <VorOrtDemo app={app} />;
  return (
    // Die Dexware-Übersicht gibt es nur auf Deutsch: Logo-Link und „Alle Dashboards“ nur in deutscher Oberfläche (wie WinterDex)
    <AppArea app={app} headerAction={<VorOrtSwitch />} dexwareLinks={$sprache() === 'de'}>
      <OrgProvider fetch={fetchKfzOrgContext}>
        <OrgGate noOrg={<WebOnboarding fetchOrg={fetchKfzOrgContext} />}>
          <Routes>
            <Route
              path={`${VOR_ORT_PATH}/*`}
              element={
                <KfzVorOrtScope>
                  <KfzVorOrt pages={VOR_ORT_PAGES} />
                </KfzVorOrtScope>
              }
            />
            <Route element={<Shell />}>
              <Route index element={<Overview />} />
              <Route path="fahrzeuge" element={<Vehicles />} />
              <Route path="fahrzeuge/import" element={<Lazy><VehicleImport /></Lazy>} />
              <Route path="fahrzeuge/:id" element={<VehicleDetail />} />
              <Route path="fahrer" element={<Drivers />} />
              <Route path="fahrer/import" element={<Lazy><DriverImport /></Lazy>} />
              <Route path="fahrer/:id" element={<DriverDetail />} />
              <Route path="team" element={<Team />} />
              <Route path="abo" element={<AboPage />} />
              {/* „Fehler melden“ über app-feedback: vorbereitet — Seite nur im Dev-Server, bis ZENTRAL_FEEDBACK_FREI (lib/feedbackZentral.ts) */}
              {(ZENTRAL_FEEDBACK_FREI || import.meta.env.DEV) && <Route path="rueckmeldung" element={<FeedbackForm zentral />} />}
            </Route>
          </Routes>
        </OrgGate>
      </OrgProvider>
    </AppArea>
  );
}

function Shell() {
  const { app } = useAppAuth();
  const { data } = useOrg();
  // Absolute Pfade: Die Shell rendert in einer pathless Layout-Route unter einer
  // Splat-Route — relative NavLinks würden sich dort an die aktuelle URL anhängen.
  const base = `/app/${app.id}`;

  return (
    <div className="app-shell">
      <nav className="app-nav">
        <NavLink to={base} end>
          <LayoutDashboard className="i" aria-hidden />{$t('kd.KfzdexArea.uebersicht')}
        </NavLink>
        <NavLink to={`${base}/fahrzeuge`}><Truck className="i" aria-hidden />{$t('kd.KfzdexArea.fahrzeuge')}</NavLink>
        <NavLink to={`${base}/fahrer`}><IdCard className="i" aria-hidden />{$t('kd.KfzdexArea.fahrer')}</NavLink>
        <NavLink to={`${base}/team`}><Users className="i" aria-hidden />{$t('kd.KfzdexArea.team')}</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden />{$t('kd.KfzdexArea.abo')}</NavLink>
        {zentralImMenue(app.id) && (
          <NavLink to={`${base}/rueckmeldung`}><MessageSquare className="i" aria-hidden />{$t('kd.KfzdexArea.fehlerMelden')}</NavLink>
        )}
        <div className="nav-footer">
          {data && (
            <>
              <b>{data.org.name}</b>
              <br />
              {$t('kd.KfzdexArea.rolle')}{data.role === 'owner' ? $t('kd.KfzdexArea.inhaber') : $t('kd.KfzdexArea.mitglied')}
            </>
          )}
        </div>
      </nav>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
