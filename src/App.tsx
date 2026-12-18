import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Home } from './pages/Home';
import { APPS, type AppConfig } from './apps/registry';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SprachWaechter } from './i18n/SprachWaechter.tsx';
import { winterdexSpracheDesBesuchers } from './i18n/wahl.ts';

// Dashboard-Bereiche je App, lazy geladen (Code-Splitting: der Entry-Screen
// bleibt klein, jeder Bereich wird erst beim Öffnen geladen).
// Neue App: Registry-Eintrag + Zeile hier.
const AREAS: Record<string, ComponentType<{ app: AppConfig }>> = {
  winterdex: lazy(() =>
    import('./winterdex/WinterdexArea').then((m) => ({ default: m.WinterdexArea })),
  ),
  spieldex: lazy(() =>
    import('./spieldex/SpieldexArea').then((m) => ({ default: m.SpieldexArea })),
  ),
  regaldex: lazy(() =>
    import('./regaldex/RegaldexArea').then((m) => ({ default: m.RegaldexArea })),
  ),
  leiterdex: lazy(() =>
    import('./leiterdex/LeiterdexArea').then((m) => ({ default: m.LeiterdexArea })),
  ),
  feuerdex: lazy(() =>
    import('./feuerdex/FeuerdexArea').then((m) => ({ default: m.FeuerdexArea })),
  ),
  geruestdex: lazy(() =>
    import('./geruestdex/GeruestdexArea').then((m) => ({ default: m.GeruestdexArea })),
  ),
  pruefdex: lazy(() =>
    import('./pruefdex/PruefdexArea').then((m) => ({ default: m.PruefdexArea })),
  ),
  schutzdex: lazy(() =>
    import('./schutzdex/SchutzdexArea').then((m) => ({ default: m.SchutzdexArea })),
  ),
  craftdex: lazy(() =>
    import('./craftdex/CraftdexArea').then((m) => ({ default: m.CraftdexArea })),
  ),
  tourdex: lazy(() =>
    import('./tourdex/TourdexArea').then((m) => ({ default: m.TourdexArea })),
  ),
  dokudex: lazy(() =>
    import('./dokudex/DokudexArea').then((m) => ({ default: m.DokudexArea })),
  ),
  kfzdex: lazy(() =>
    import('./kfzdex/KfzdexArea').then((m) => ({ default: m.KfzdexArea })),
  ),
  toredex: lazy(() =>
    import('./toredex/ToredexArea').then((m) => ({ default: m.ToredexArea })),
  ),
  gurtdex: lazy(() =>
    import('./gurtdex/GurtdexArea').then((m) => ({ default: m.GurtdexArea })),
  ),
  hebedex: lazy(() =>
    import('./hebedex/HebedexArea').then((m) => ({ default: m.HebedexArea })),
  ),
  installateurdex: lazy(() =>
    import('./installateurdex/InstallateurdexArea').then((m) => ({ default: m.InstallateurdexArea })),
  ),
  objektdex: lazy(() =>
    import('./objektdex/ObjektdexArea').then((m) => ({ default: m.ObjektdexArea })),
  ),
  pinndex: lazy(() =>
    import('./pinndex/PinndexArea').then((m) => ({ default: m.PinndexArea })),
  ),
  wechselzeit: lazy(() =>
    import('./wechselzeit/WechselzeitArea').then((m) => ({ default: m.WechselzeitArea })),
  ),
  mietzeuge: lazy(() =>
    import('./mietzeuge/MietzeugeArea').then((m) => ({ default: m.MietzeugeArea })),
  ),
};

// Einstieg „Prüf-Paket im Browser kaufen“ (02.12.2026, Knopf auf dexware.app) — eigene Datei, nur beim Aufruf geladen
const PruefpaketKaufen = lazy(() => import('./pages/PruefpaketKaufen'));
const AussenanlagenKaufen = lazy(() => import('./pages/AussenanlagenKaufen'));
// Kunden-Link (02.12.2026): öffentliche Nachweis-Seite für Auftraggeber eines WinterDex-Betriebs — ohne Konto, Schlüssel
// hinter „#“ (src/kunden/NachweisSeite.tsx). Eigener Baustein: lädt weder Anmeldung noch App-Bereiche.
const NachweisSeite = lazy(() => import('./kunden/NachweisSeite'));
// Auftraggeber-Bericht (15.12.2026): Abmelde-Seite der automatischen Nachweis-Mails — ohne Konto, Schlüssel hinter „#“
// (src/kunden/AbmeldenSeite.tsx), abgemeldet wird erst mit dem Knopf.
const AbmeldenSeite = lazy(() => import('./kunden/AbmeldenSeite'));

// Design-Vorschau mit Beispieldaten — nur im Dev-Server, fehlt im Produktions-Build.
const KaufVorschau = import.meta.env.DEV ? lazy(() => import('./dev/KaufVorschau')) : null;
const Vorschau = import.meta.env.DEV
  ? lazy(() => import('./dev/Vorschau').then((m) => ({ default: m.Vorschau })))
  : null;

const loading = (
  <div className="empty">
    <span className="spinner" />
  </div>
);

/** /app/laufzettel/<rest>?<query> → /app/pinndex/<rest>?<query> (Unterseite und Direktlinks bleiben erhalten) */
function LaufzettelRedirect() {
  const loc = useLocation();
  return <Navigate to={loc.pathname.replace(/^\/app\/laufzettel/, '/app/pinndex') + loc.search} replace />;
}

/** Fehlergrenze für die nachgeladenen App-Bereiche — ein anderer Bereich (andere Adresse) zeigt wieder normal an. */
function AreaBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const area = pathname.split('/').slice(0, 3).join('/');
  return (
    <ErrorBoundary resetKey={area} home={area.length > 1 ? { to: '/', label: 'Alle Dashboards' } : undefined}>
      {children}
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <SprachWaechter />
      <div className="bg-decor" aria-hidden />
      <AreaBoundary>
        <Suspense fallback={loading}>
          <Routes>
            <Route path="/" element={<Home />} />
            {APPS.filter((a) => a.status === 'dashboard' && AREAS[a.id]).map((app) => {
              const Area = AREAS[app.id];
              return (
                <Route
                  key={app.id}
                  path={`/app/${app.id}/*`}
                  element={<Area app={app} />}
                />
              );
            })}
            {/* Laufzettel (intern pinndex): sprechende Adresse /app/laufzettel/… leitet weiter */}
            <Route path="/app/laufzettel/*" element={<LaufzettelRedirect />} />
            <Route path="/pruefpaket" element={<PruefpaketKaufen />} />
            <Route path="/aussenanlagen" element={<AussenanlagenKaufen />} />
            <Route path="/nachweis" element={<NachweisSeite />} />
            <Route path="/abmelden" element={<AbmeldenSeite />} />
            {Vorschau && <Route path="/vorschau" element={<Vorschau />} />}
            {KaufVorschau && <Route path="/vorschau-kauf" element={<KaufVorschau />} />}
            <Route path="*" element={<Navigate to={winterdexSpracheDesBesuchers() === 'de' ? '/' : '/app/winterdex'} replace />} />
          </Routes>
        </Suspense>
      </AreaBoundary>
    </BrowserRouter>
  );
}
