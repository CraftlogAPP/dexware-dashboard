// ObjektDex-Bereich: Leistungsnachweis für Hausbetreuung, Grünpflege und Reinigung.
// Echter Betrieb: Anmeldung + Betrieb wie alle Dex-Apps (AppArea/OrgProvider), Daten über supabaseData.
// Ohne Supabase-Eintrag (Projekt noch nicht angelegt): im Dev-Server Beispieldaten, im Produktions-Build „noch nicht verbunden“.
import { lazy, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { BookOpen, Building2, CalendarRange, CheckCheck, FileDown, LayoutDashboard, Link2, ListChecks, TriangleAlert, Users, CreditCard } from 'lucide-react';
import { appIcon, type AppConfig } from '../apps/registry';
import { AppArea } from '../components/AppArea';
import { useHomeScreenIcon } from '../pruefen/homeScreen';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { useAppAuth } from '../auth/AppAuthContext';
import { OrgGate, OrgProvider, useOrg } from '../components/OrgContext';
import { AboPage } from '../components/AboPage';
import { OdProvider, useOd } from './context';
import { supabaseData } from './data';
import { rechnungSupabase } from './rechnungDaten';
import { parseRole } from './types';
import { Overview } from './pages/Overview';
import { Properties } from './pages/Properties';
import { PropertyDetail } from './pages/PropertyDetail';
import { Operations } from './pages/Operations';
import { Defects } from './pages/Defects';
import { SollIst } from './pages/SollIst';
import { Report } from './pages/Report';
import { Links } from './pages/Links';
import { Team } from './pages/Team';
import './objektdex.css';
import { berichtVorbereiten, betriebSetzen, dexwareAngeboteSichtbar, rechnungenSichtbar, type BetriebAngaben } from './betrieb.ts';
import { $t, $tj, $sprache } from '../i18n/index.ts';
import '../i18n/de/od.ts';

// Beispieldaten nur im Dev-Server (lazy → nie im Produktions-Build)
const DemoArea = import.meta.env.DEV ? lazy(() => import('./DemoArea').then((m) => ({ default: m.DemoArea }))) : null;

// Übernahme aus WinterDex erst beim Öffnen laden (bringt die WinterDex-Anmeldung und den Abgleich mit)
const AusWinterdex = lazy(() => import('./pages/AusWinterdex').then((m) => ({ default: m.AusWinterdex })));
const AusWinterdexOhneBetrieb = lazy(() => import('./pages/AusWinterdex').then((m) => ({ default: m.AusWinterdexOhneBetrieb })));
const LeistungenSeite = lazy(() => import('./pages/Leistungen').then((m) => ({ default: m.LeistungenSeite })));
// Excel-Import erst beim Öffnen laden (Leser für .xlsx/.csv)
const ObjekteImport = lazy(() => import('./pages/ObjekteImport').then((m) => ({ default: m.ObjekteImport })));
// Ganzjahres-Nachweis (WinterDex + ObjektDex in einem PDF) erst beim Öffnen laden (bringt die WinterDex-Anmeldung mit)
const Jahresnachweis = lazy(() => import('./pages/Jahresnachweis').then((m) => ({ default: m.Jahresnachweis })));
// Jahresabo-Dankeschön aus WinterDex einlösen (direkt erreichbar, Link auf der Abo-Seite)
// Rechnung aus dem Leistungsnachweis (Pro) erst beim Öffnen laden (Vorlage + QR-Code)
const RechnungSeite = lazy(() => import('./pages/Rechnung').then((m) => ({ default: m.RechnungSeite })));
const RechnungenSeite = lazy(() => import('./pages/Rechnungen').then((m) => ({ default: m.RechnungenSeite })));
const RechnungEinrichtungSeite = lazy(() => import('./pages/RechnungEinrichtung').then((m) => ({ default: m.RechnungEinrichtungSeite })));
const CodeEinloesen = lazy(() => import('../components/CodeEinloesen').then((m) => ({ default: m.CodeEinloesen })));

const spinner = (
  <div className="empty">
    <span className="spinner" />
  </div>
);
const Lazy = ({ children }: { children: ReactNode }) => <Suspense fallback={spinner}>{children}</Suspense>;

function demoWanted(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has('demo')) sessionStorage.setItem('od-demo', '1');
    return sessionStorage.getItem('od-demo') === '1';
  } catch {
    return new URLSearchParams(window.location.search).has('demo');
  }
}

export function ObjektdexArea({ app }: { app: AppConfig }) {
  useHomeScreenIcon('ObjektDex', '/icons/objektdex-180.png'); // Name im Browser-Tab, Symbol auf dem Home-Bildschirm
  // ?demo bleibt für die Sitzung gemerkt (Navigation im Bereich verliert die Abfrage sonst)
  const wantsDemo = demoWanted();
  if (DemoArea && (wantsDemo || !app.supabase)) {
    return (
      <Suspense fallback={<div className="empty"><span className="spinner" /></div>}>
        <DemoArea app={app} />
      </Suspense>
    );
  }
  if (!app.supabase) return <NotConnected app={app} />;
  return (
    <AppArea app={app}>
      <OrgProvider>
        <OrgGate noOrg={<OhneBetrieb />}>
          <LiveBridge>
            <OdRoutes />
          </LiveBridge>
        </OrgGate>
      </OrgProvider>
    </AppArea>
  );
}

/** Echter Betrieb: Supabase-Client + Betrieb/Rolle in den ObjektDex-Kontext übergeben. */
function LiveBridge({ children }: { children: React.ReactNode }) {
  const { client, app, session } = useAppAuth();
  const konto = session?.user.id ?? '';
  const { data: org } = useOrg();
  // Land, Zeitzone und Berichtssprache des Betriebs (betrieb.ts) — gesetzt, bevor die Seiten das erste Mal rechnen;
  // das Wörterbuch der Berichtssprache lädt vorab (PDF-Nachweis, Text zum Auftraggeber-Link). DACH auf Deutsch: nichts.
  const angaben = org?.org as unknown as BetriebAngaben | undefined;
  betriebSetzen(angaben);
  useEffect(() => {
    betriebSetzen(angaben);
    void berichtVorbereiten();
  }, [angaben]);
  useEffect(() => () => betriebSetzen(null), []);
  const value = useMemo(
    () => ({
      data: supabaseData(client, org!.org.id),
      rechnung: rechnungSupabase(client, konto),
      orgName: org!.org.name,
      role: parseRole(org!.role),
      demo: false,
      base: `/app/${app.id}`,
    }),
    [client, konto, org, app.id],
  );
  return <OdProvider value={value}>{children}</OdProvider>;
}

/**
 * Konto ohne ObjektDex-Betrieb: auf …/aus-winterdex den Betrieb aus WinterDex vorbelegen und anlegen, sonst der gewohnte
 * Hinweis (Betrieb in der App anlegen) mit dem Weg zur Übernahme.
 */
function OhneBetrieb() {
  const { app, client } = useAppAuth();
  const { reload } = useOrg();
  const { pathname } = useLocation();
  const base = `/app/${app.id}`;
  if (dexwareAngeboteSichtbar() && pathname.replace(/\/+$/, '') === `${base}/aus-winterdex`) {
    return (
      <div className="page">
        <ErrorBoundary resetKey={pathname}>
          <Lazy>
            <AusWinterdexOhneBetrieb odClient={client} onCreated={reload} />
          </Lazy>
        </ErrorBoundary>
      </div>
    );
  }
  return (
    <div className="page">
      <div className="info-box">
        {$tj('od.ObjektdexArea.diesesKontoGehoertNoch', { name: app.name })}
      </div>
      {dexwareAngeboteSichtbar() && (
        <p className="muted">
          {$tj('od.ObjektdexArea.duNutztSchonWinterdex', { w: ' ' })}
          <Link to={`${base}/aus-winterdex`}>{$t('od.ObjektdexArea.ausWinterdexUebernehmen')}</Link>
        </p>
      )}
    </div>
  );
}

export function OdRoutes() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Overview />} />
        <Route path="objekte" element={<Properties />} />
        <Route path="objekte/leistungen" element={<Lazy><LeistungenSeite /></Lazy>} />
        <Route path="objekte/import" element={<Lazy><ObjekteImport /></Lazy>} />
        <Route path="objekte/:id" element={<PropertyDetail />} />
        <Route path="einsaetze" element={<Operations />} />
        <Route path="maengel" element={<Defects />} />
        <Route path="soll-ist" element={<SollIst />} />
        <Route path="nachweis" element={<Report />} />
        <Route path="jahresnachweis" element={<NurDach art="angebote"><Lazy><Jahresnachweis /></Lazy></NurDach>} />
        <Route path="rechnung" element={<NurDach art="rechnung"><Lazy><RechnungSeite /></Lazy></NurDach>} />
        <Route path="rechnungen" element={<NurDach art="rechnung"><Lazy><RechnungenSeite /></Lazy></NurDach>} />
        <Route path="rechnungen/firmendaten" element={<NurDach art="rechnung"><Lazy><RechnungEinrichtungSeite /></Lazy></NurDach>} />
        <Route path="links" element={<Links />} />
        <Route path="team" element={<Team />} />
        <Route path="abo" element={<AboOrHint />} />
        <Route path="code-einloesen" element={<NurDach art="angebote"><CodeOrHint /></NurDach>} />
        <Route path="aus-winterdex" element={<NurDach art="angebote"><Lazy><AusWinterdex /></Lazy></NurDach>} />
      </Route>
    </Routes>
  );
}

/**
 * Seiten, die es nur in deutscher Oberfläche gibt (betrieb.ts, wie die App): Rechnungen (DE/AT/CH) und die Hinweise auf
 * andere Dexware-Apps — Übernahme aus WinterDex, Ganzjahres-Nachweis, Dankeschön-Code (DE/AT/CH/LI). Sonst zurück zu „Heute“.
 */
function NurDach({ art, children }: { art: 'rechnung' | 'angebote'; children: ReactNode }) {
  const { base } = useOd();
  return (art === 'rechnung' ? rechnungenSichtbar() : dexwareAngeboteSichtbar()) ? <>{children}</> : <Navigate to={base} replace />;
}

/** Einführung als PDF in der Sprache der Oberfläche (objektdex.dexware.app/assets/einfuehrung[-<sprache>].pdf, 14 Sprachen) */
const einfuehrungPdf = () => `https://objektdex.dexware.app/assets/einfuehrung${$sprache() === 'de' ? '' : `-${$sprache()}`}.pdf`;

function AboOrHint() {
  const { demo } = useOd();
  return demo ? <div className="info-box">Abo-Anzeige gibt es nur mit echtem Konto (RevenueCat).</div> : <AboPage />;
}

function CodeOrHint() {
  const { demo } = useOd();
  return demo ? (
    <div className="info-box">Code einlösen gibt es nur mit echtem Konto (Vorschau: /vorschau?app=spieldex&amp;seite=code-einloesen).</div>
  ) : (
    <Lazy>
      <CodeEinloesen />
    </Lazy>
  );
}

function Shell() {
  const { base, orgName, role } = useOd();
  const { pathname } = useLocation();
  // Absolute Pfade: die Shell rendert in einer pfadlosen Layout-Route unter einer Splat-Route.
  return (
    <div className="app-shell od-scope">
      <nav className="app-nav">
        <NavLink to={base} end>
          <LayoutDashboard className="i" aria-hidden />{$t('od.ObjektdexArea.heute')}
        </NavLink>
        <NavLink to={`${base}/objekte`}><Building2 className="i" aria-hidden />{$t('od.ObjektdexArea.objekte')}</NavLink>
        <NavLink to={`${base}/einsaetze`}><CheckCheck className="i" aria-hidden />{$t('od.ObjektdexArea.einsaetze')}</NavLink>
        <NavLink to={`${base}/maengel`}><TriangleAlert className="i" aria-hidden />{$t('od.ObjektdexArea.maengel')}</NavLink>
        <NavLink to={`${base}/soll-ist`}><ListChecks className="i" aria-hidden />{$t('od.ObjektdexArea.sollIst')}</NavLink>
        <NavLink to={`${base}/nachweis`}><FileDown className="i" aria-hidden />{$t('od.ObjektdexArea.pdfNachweis')}</NavLink>
        {(role === 'owner' || role === 'admin') && dexwareAngeboteSichtbar() && (
          <NavLink to={`${base}/jahresnachweis`}><CalendarRange className="i" aria-hidden />{$t('od.ObjektdexArea.ganzjahresNachweis')}</NavLink>
        )}
        {role === 'owner' && <NavLink to={`${base}/links`}><Link2 className="i" aria-hidden />{$t('od.ObjektdexArea.auftraggeberLinks')}</NavLink>}
        <NavLink to={`${base}/team`}><Users className="i" aria-hidden />{$t('od.ObjektdexArea.team')}</NavLink>
        <NavLink to={`${base}/abo`}><CreditCard className="i" aria-hidden />{$t('od.ObjektdexArea.abo')}</NavLink>
        {/* Hilfe: die ObjektDex-Einführung als PDF (10 Folien, alle Funktionen mit Bildern), öffnet sich in einem neuen Tab.
            Dieselbe Datei wie auf objektdex.dexware.app (Repo objektdex-web, assets/), in der Sprache der Oberfläche. */}
        <a href={einfuehrungPdf()} target="_blank" rel="noopener noreferrer" title={$t('od.ObjektdexArea.objektdexEinfuehrungAlsPdf')}>
          <BookOpen className="i" aria-hidden />{$t('od.ObjektdexArea.einfuehrungPdf')}
        </a>
        <div className="nav-footer">
          <b>{orgName}</b>
          <br />
          {$t('od.ObjektdexArea.rolle')}{role === 'owner' ? $t('od.ObjektdexArea.inhaber') : role === 'admin' ? $t('od.ObjektdexArea.verwalter') : $t('od.ObjektdexArea.mitarbeiter')}
        </div>
      </nav>
      <main className="app-main">
        {/* Navigation bleibt stehen, wenn eine Seite (z. B. die nachgeladene Übernahme) nicht lädt */}
        <ErrorBoundary resetKey={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  );
}

function NotConnected({ app }: { app: AppConfig }) {
  return (
    <div className="app-scope" style={{ '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as React.CSSProperties}>
      <header className="site-header">
        <Link className="brand" to="/">
          <img src="/dexware.webp" alt="" width="28" height="28" />
          <span className="wm">
            Dex<span>ware</span>
          </span>
        </Link>
        <span className="header-sep" aria-hidden />
        <span className="app-chip">
          <img src={appIcon(app.id)} alt="" width="24" height="24" />
          {app.name}
        </span>
      </header>
      <div className="page">
        <div className="info-box">
          {$tj('od.ObjektdexArea.dasDashboardIstNoch', { name: app.name })}
        </div>
      </div>
    </div>
  );
}
