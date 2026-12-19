// Außendienst — die Handy-Ansicht von WinterDex im Browser (Übergang fürs iPhone, solange es die App dort nicht gibt).
// Bewusst getrennt vom Dashboard: eigene Oberfläche mit großen Tippflächen und Reitern wie in der App
// (Objekte, Strecken, Karte, Einsätze, Mehr). Einsätze, Nachweis-PDF, Team, Abo und Objektverwaltung sind dieselben Seiten
// wie im Dashboard (eine Quelle), nur im Handy-Rahmen — niemand muss fürs PDF die Ansicht wechseln.
// Das Dashboard bleibt das Werkzeug fürs Büro; gewechselt wird oben rechts.
import { lazy, Suspense, useEffect } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { Building2, Map as MapIcon, Menu, Route as RouteIcon, Snowflake } from 'lucide-react';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { TeamPage } from '../../components/TeamPage';
import { AboPage } from '../../components/AboPage';
import { Operations } from '../pages/Operations';
import { OperationDetail } from '../pages/OperationDetail';
import { Properties } from '../pages/Properties';
import { PropertyDetail } from '../pages/PropertyDetail';
import { Report } from '../pages/Report';
import { RunDetail } from '../pages/RunDetail';
import { Mehr } from './Mehr';
import { Rueckblick } from '../pages/Rueckblick';
import { KundenLinks } from '../pages/KundenLinks';
import { MitteilungenSeite } from '../pages/Mitteilungen';
import { FeedbackForm } from '../../components/FeedbackForm';
import { GratisBanner } from '../GratisHinweise';
import { useAppAuthOptional } from '../../auth/AppAuthContext';
import { useOrgOptional } from '../../components/OrgContext';
import { HeuteNacht } from '../HeuteNacht';
import { KARTE_ANKER, weckerFrei } from '../mitteilungenDaten';
import { NeuHinweis } from '../MitteilungsCenter';
import { betriebsZone } from '../nachweisZeit';

// Karte mit Leaflet: eigener Chunk, erst beim Öffnen des Reiters geladen — aber nach dem Start im Leerlauf schon
// vorgeladen (solange Netz da ist): dann öffnet der Reiter später auch im Funkloch, selbst ohne Service Worker.
const loadKarte = () => import('./Karte');
const Karte = lazy(loadKarte);
import { useEinsatz } from '../einsatz/context';
import { useStreumittelNachladen } from '../einsatz/useStreumittel';
import { useAusfuehrungAbfragenNachladen } from '../einsatz/useAusfuehrungAbfragen';
import { Einsatz } from '../pages/Einsatz';
import { EinsatzErfassen } from '../pages/EinsatzErfassen';
import { Strecken } from './Strecken';
import { StreckeFahren } from './StreckeFahren';
import { StreckeDetail } from './StreckeDetail';
import { ObjektTour } from './ObjektTour';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

/** Erwartet den Einsatz-Kontext (Server-Zugriff, Konto, Betrieb) vom Aufrufer. */
export function Aussendienst() {
  const { base, orgId } = useEinsatz();
  // ausgeblendete Streumittel (Team-Seite) beim Zurückkehren in den Tab still nachladen — das Handy-Fenster bleibt oft lange offen
  const nachladeClient = useAppAuthOptional()?.client ?? null;
  useStreumittelNachladen(nachladeClient, orgId);
  // genauso „Hand / Gerät / Fahrzeug abfragen“ (Team-Seite → Erfassung beim Einsatz)
  useAusfuehrungAbfragenNachladen(nachladeClient, orgId);
  const { pathname } = useLocation();
  const rest = pathname.slice(base.length);
  const tab = rest.startsWith('/strecken') ? 'strecken' : rest.startsWith('/einsaetze') ? 'einsaetze' : rest.startsWith('/karte') ? 'karte'
    : ['mehr', 'bericht', 'team', 'abo', 'objekte', 'rueckmeldung'].includes(rest.split('/')[1] ?? '') ? 'mehr' : 'objekte';
  // Nur auf den Erfassungs-Seiten nötig; auf Listen/PDF/Team stört der PC-Hinweis.
  const fieldPage = tab === 'objekte' || tab === 'strecken';
  // Während einer laufenden Fahrt keine Reiter: ein Fehlgriff würde die Aufzeichnung verlassen.
  const recording = /\/strecken\/(frei|[^/]+\/fahren)$/.test(pathname);

  useEffect(() => {
    if (!navigator.onLine) return;
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => number; cancelIdleCallback?: (id: number) => void };
    const load = () => void loadKarte().catch(() => undefined);
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(load);
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(load, 3000); // Safari kennt requestIdleCallback nicht
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className={`ad${recording ? ' ad-full' : ''}`}>
      <main className="ad-main">
        {/* Gratis nach Ablauf von Pro (nicht während einer Aufzeichnung — dort zählt nur die Fahrt) */}
        {!recording && <GratisBanner aboUrl={`${base}/abo`} />}
        {/* Wetter-Guide: Karte „Heute Nacht“ eingeklappt oben auf der Objektliste (iPhone-Kollegen, Bauplan P4) */}
        {!recording && tab === 'objekte' && (rest === '' || rest === '/') && <AussendienstWetter base={base} />}
        {!recording && fieldPage && (
          <div className="info-box ad-pc-hint">
            {$t('wd.aussendienst.Aussendienst.derAussendienstIstFuers')}
          </div>
        )}
        {/* Fehlergrenze INNERHALB des Inhalts: die Reiter bleiben stehen, ein Reiterwechsel zeigt wieder normal an */}
        <ErrorBoundary
          resetKey={pathname}
          home={tab !== 'objekte' ? { to: base, label: $t('wd.aussendienst.Aussendienst.zuDenObjekten') } : undefined}
          note={$t('wd.aussendienst.Aussendienst.erfassteEinsaetzeUndFahrten')}
        >
          <Routes>
            <Route index element={<Einsatz />} />
            <Route path="objekt/:id" element={<EinsatzErfassen />} />
            <Route path="objekt-tour" element={<ObjektTour />} />
            <Route path="strecken" element={<Strecken />} />
            <Route path="strecken/frei" element={<StreckeFahren />} />
            <Route path="strecken/fahrten/:id" element={<RunDetail />} />
            <Route path="strecken/:id" element={<StreckeDetail />} />
            <Route path="strecken/:id/fahren" element={<StreckeFahren />} />
            <Route path="karte" element={<Suspense fallback={<p className="muted">{$t('wd.aussendienst.Aussendienst.karteWirdGeladen')}</p>}><Karte /></Suspense>} />
            <Route path="einsaetze" element={<Operations />} />
            <Route path="einsaetze/:id" element={<OperationDetail />} />
            <Route path="objekte" element={<Properties />} />
            <Route path="objekte/:id" element={<PropertyDetail />} />
            <Route path="bericht" element={<Report />} />
            <Route path="team" element={<TeamPage />} />
            <Route path="abo" element={<AboPage />} />
            <Route path="mehr" element={<Mehr />} />
            <Route path="mitteilungen" element={<MitteilungenSeite />} />
            <Route path="rueckblick" element={<Rueckblick />} />
            <Route path="kunden-links" element={<KundenLinks />} />
            <Route path="rueckmeldung" element={<FeedbackForm />} />
            <Route path="*" element={<Navigate to={base} replace />} />
          </Routes>
        </ErrorBoundary>
      </main>
      {!recording && (
        <nav className="ad-tabs" aria-label={$t('wd.aussendienst.Aussendienst.aussendienst')}>
          <NavLink to={base} className={() => (tab === 'objekte' ? 'active' : '')}>
            <Building2 className="i" aria-hidden />
            {$t('wd.aussendienst.Aussendienst.objekte')}
          </NavLink>
          <NavLink to={`${base}/strecken`} className={() => (tab === 'strecken' ? 'active' : '')}>
            <RouteIcon className="i" aria-hidden />
            {$t('wd.aussendienst.Aussendienst.fahrten')}
          </NavLink>
          <NavLink to={`${base}/karte`} className={() => (tab === 'karte' ? 'active' : '')}>
            <MapIcon className="i" aria-hidden />
            {$t('wd.aussendienst.Aussendienst.karte')}
          </NavLink>
          <NavLink to={`${base}/einsaetze`} className={() => (tab === 'einsaetze' ? 'active' : '')}>
            <Snowflake className="i" aria-hidden />
            {$t('wd.aussendienst.Aussendienst.einsaetze')}
          </NavLink>
          <NavLink to={`${base}/mehr`} className={() => (tab === 'mehr' ? 'active' : '')}>
            <Menu className="i" aria-hidden />
            {$t('wd.aussendienst.Aussendienst.mehr')}
          </NavLink>
        </nav>
      )}
    </div>
  );
}

/**
 * Karte „Heute Nacht“ im Außendienst — nur mit Anmeldung (Beispieldaten ohne Server: keine Karte). Darüber EINMAL der
 * Hinweis „Neu: Heute Nacht und Mitteilungen“ mit Außendienst-Texten (nur Bestand, nur wenn die Karte zu sehen ist; ein
 * Merker je Konto mit der Übersicht im Dashboard).
 */
function AussendienstWetter({ base }: { base: string }) {
  const auth = useAppAuthOptional();
  const org = useOrgOptional()?.data ?? null;
  // „Zur Karte“ aus der Box einer Mitteilung (…/aussendienst#heute-nacht): Karte aufgeklappt statt eingeklappt, ins Bild
  const { hash, key } = useLocation();
  if (!auth || !org) return null;
  return (
    <HeuteNacht
      client={auth.client}
      orgId={org.org.id}
      land={org.org.land}
      rolle={org.role}
      tz={betriebsZone(org.org)}
      links={{ objekte: `${base}/objekte`, team: `${base}/team`, abo: `${base}/abo` }}
      eingeklappt
      aufklappen={hash === `#${KARTE_ANKER}` ? key : null}
      davor={(d) => <NeuHinweis wecker={weckerFrei(d.guide_live_arten)} ort="aussendienst" />}
    />
  );
}

/** Alte Adresse der ersten Fassung (/einsatz, /einsatz/<Objekt>) → Außendienst. */
export function EinsatzRedirect({ to }: { to: string }) {
  const { id } = useParams();
  return <Navigate to={id ? `${to}/objekt/${id}` : to} replace />;
}
