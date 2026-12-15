// Nur Entwicklung (npm run dev → /vorschau?app=spieldex): zeigt alle UI-Bausteine
// mit Beispieldaten, damit sich das Design ohne Test-Login prüfen lässt.
// Wird im Produktions-Build nicht eingebunden (siehe App.tsx).
import { lazy, Suspense, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  ClipboardCheck,
  CreditCard,
  FerrisWheel,
  FileDown,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  TriangleAlert,
  Users,
} from 'lucide-react';
import { APPS, appIcon } from '../apps/registry';
import { FormDialog } from '../components/form';
import { gpsProofHtml, proofStampHtml } from '../lib/gpsProof';
import { GutscheinFehler, type DankeschoenApi, type EinloesenApi, type Gutschein, type GutscheinApp } from '../lib/gutschein';

export function Vorschau() {
  const [params] = useSearchParams();
  // Jahresabo-Dankeschön: …?app=winterdex&seite=dankeschoen&zustand=neu|code|eingeloest|probe|monat|ohne|fehler
  //                       …?app=spieldex|objektdex&seite=code-einloesen[&zustand=erfolg][&rolle=mitarbeiter]
  //                         (WD-ABCD-2345 klappt, WD-2222-2222 unbekannt,
  //                         WD-3333-3333 andere App, WD-4444-4444 schon eingelöst, sonst fremder Code)
  if (params.get('seite') === 'dankeschoen' || params.get('seite') === 'code-einloesen') return <GutscheinVorschau params={params} />;
  // ObjektDex hat einen eigenen Beispieldaten-Bereich (alle Seiten bedienbar)
  if (params.get('app') === 'objektdex') return <Navigate to={`/app/objektdex?demo${params.has('sauber') ? '&sauber' : ''}`} replace />;
  // WinterDex „Nach dem Winter weitermachen“ (im Bereich erst sichtbar mit OBJEKTDEX_OEFFENTLICH): …&seite=nach-dem-winter&typ=gemeinde|galabau|hausbetreuung
  if (params.get('app') === 'winterdex' && params.get('seite') === 'nach-dem-winter') return <NachDemWinterVorschau typ={params.get('typ') ?? ''} />;
  // WinterDex Wetter-Guide (Karte „Heute Nacht“, Wetterverlauf, Team-Karte): …&seite=wetter[&zustand=…][&rolle=…][&teil=karte|verlauf|team]
  if (params.get('app') === 'winterdex' && params.get('seite') === 'wetter')
    return (
      <Suspense fallback={null}>
        <WetterVorschau params={params} />
      </Suspense>
    );
  // WinterDex Morgen-Übersicht (Kopf der Übersicht) und Monatsrückblick: …&seite=morgen|rueckblick[&zeit=…][&daten=…][&rolle=…][&hell=1]
  if (params.get('app') === 'winterdex' && (params.get('seite') === 'morgen' || params.get('seite') === 'rueckblick'))
    return (
      <Suspense fallback={null}>
        <MorgenVorschau params={params} />
      </Suspense>
    );
  // WinterDex Mitteilungs-Center (Glocke, Liste, Detail): …&seite=mitteilungen[&id=41][&zustand=leer|gestoert][&teil=glocke]
  if (params.get('app') === 'winterdex' && params.get('seite') === 'mitteilungen')
    return (
      <Suspense fallback={null}>
        <MitteilungenVorschau params={params} />
      </Suspense>
    );
  // WinterDex Kunden-Link (Karte der Objekt-Seite, Übersicht): …&seite=kunden-link[&zustand=aktiv|neu|gratis|ruht|freischaltung][&teil=liste][&hell=1]
  //   + „Nachweis automatisch per Mail“: [&bericht=aus|aktiv|ruecklauf|ruecklauf3|abgemeldet|ohne-link|freischaltung|fehler][&einsaetze=0]
  if (params.get('app') === 'winterdex' && params.get('seite') === 'kunden-link')
    return (
      <Suspense fallback={null}>
        <KundenLinkVorschau params={params} />
      </Suspense>
    );
  // WinterDex Schadenfall-Akte + Winterdienst-Plan (PDF): …&seite=schadenfall-akte[&zustand=voll|leer|gratis|fehlt][&teil=pdf] · …&seite=winterdienst-plan
  // · …&seite=kein-einsatz[&teil=pdf] („Heute kein Einsatz nötig“)
  if (params.get('app') === 'winterdex' && ['schadenfall-akte', 'winterdienst-plan', 'kein-einsatz'].includes(params.get('seite') ?? ''))
    return (
      <Suspense fallback={null}>
        <AkteVorschau params={params} />
      </Suspense>
    );
  // Laufzettel (intern pinndex) hat einen eigenen Beispieldaten-Bereich (Pinnwand live, alle Seiten bedienbar)
  if (params.get('app') === 'pinndex' || params.get('app') === 'laufzettel') {
    const rolle = params.get('rolle');
    return <Navigate to={`/app/pinndex?demo${rolle ? `&rolle=${encodeURIComponent(rolle)}` : ''}`} replace />;
  }
  return <VorschauInhalt params={params} />;
}

const NachDemWinterInhalt = lazy(() => import('../winterdex/pages/NachDemWinter').then((m) => ({ default: m.NachDemWinterInhalt })));
const WetterVorschau = lazy(() => import('./WetterVorschau').then((m) => ({ default: m.WetterVorschau })));
const MorgenVorschau = lazy(() => import('./MorgenVorschau').then((m) => ({ default: m.MorgenVorschau })));
const MitteilungenVorschau = lazy(() => import('./MitteilungenVorschau').then((m) => ({ default: m.MitteilungenVorschau })));
const KundenLinkVorschau = lazy(() => import('./KundenLinkVorschau').then((m) => ({ default: m.KundenLinkVorschau })));
const AkteVorschau = lazy(() => import('./AkteVorschau').then((m) => ({ default: m.AkteVorschau })));
const TYP_BEISPIEL: Record<string, { name: string; email: string }> = {
  gemeinde: { name: 'Marktgemeinde Musterdorf', email: 'bauhof@musterdorf.gv.at' },
  galabau: { name: 'Huber Garten- und Landschaftsbau', email: 'office@huber-garten.example' },
  hausbetreuung: { name: 'Hausbetreuung Brandl', email: 'office@brandl.example' },
};

function NachDemWinterVorschau({ typ }: { typ: string }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const b = TYP_BEISPIEL[typ] ?? { name: 'Muster GmbH', email: 'info@muster.example' };
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as React.CSSProperties;
  return (
    <div className="app-scope" style={style}>
      <div className="page">
        <Suspense fallback={null}>
          <NachDemWinterInhalt orgName={b.name} email={b.email} inhaber />
        </Suspense>
      </div>
    </div>
  );
}

const DankeschoenInhalt = lazy(() => import('../winterdex/pages/Dankeschoen').then((m) => ({ default: m.DankeschoenInhalt })));
const CodeEinloesenInhalt = lazy(() => import('../components/CodeEinloesen').then((m) => ({ default: m.CodeEinloesenInhalt })));

function GutscheinVorschau({ params }: { params: URLSearchParams }) {
  const seite = params.get('seite');
  const appId = seite === 'dankeschoen' ? 'winterdex' : params.get('app') === 'objektdex' ? 'objektdex' : 'spieldex';
  const app = APPS.find((a) => a.id === appId)!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as React.CSSProperties;
  const [apis] = useState(() => gutscheinDemo(params.get('zustand') ?? 'neu', appId as GutscheinApp));
  return (
    <div className="app-scope" style={style}>
      <div className="page">
        <Suspense fallback={null}>
          {seite === 'dankeschoen' ? (
            <DankeschoenInhalt api={apis.dank} />
          ) : (
            <CodeEinloesenInhalt
              app={appId as GutscheinApp}
              api={apis.einloesen}
              inhaber={params.get('rolle') !== 'mitarbeiter'}
              vorschauProBis={params.get('zustand') === 'erfolg' ? new Date(Date.now() + 30 * 864e5).toISOString() : null}
            />
          )}
        </Suspense>
      </div>
    </div>
  );
}

/** Beispiel-Server für die Vorschau (kein Netz). */
function gutscheinDemo(zustand: string, app: GutscheinApp): { dank: DankeschoenApi; einloesen: EinloesenApi } {
  const warte = (ms = 450) => new Promise((r) => setTimeout(r, ms));
  const inEinemJahr = new Date(Date.now() + 365 * 864e5).toISOString();
  let g: Gutschein | null =
    zustand === 'code'
      ? { code: 'WD-7K3M-9P2X', app: 'objektdex', gueltig_bis: inEinemJahr, eingeloest_am: null, pro_bis: null }
      : zustand === 'eingeloest'
        ? { code: 'WD-7K3M-9P2X', app: 'spieldex', gueltig_bis: inEinemJahr, eingeloest_am: new Date().toISOString(), pro_bis: new Date(Date.now() + 30 * 864e5).toISOString() }
        : null;
  const dank: DankeschoenApi = {
    async status() {
      await warte();
      if (zustand === 'fehler') throw new GutscheinFehler('server');
      if (zustand === 'probe') return { berechtigt: false, grund: 'kein_jahresabo', probe_bis: new Date(Date.now() + 5 * 864e5).toISOString(), gutschein: null };
      if (zustand === 'monat') return { berechtigt: false, grund: 'kein_jahresabo', gutschein: null };
      if (zustand === 'ohne') return { berechtigt: false, grund: 'kein_abo', gutschein: null };
      return { berechtigt: true, gutschein: g };
    },
    async waehlen(a) {
      await warte(600);
      g = g ? { ...g, app: a } : { code: 'WD-7K3M-9P2X', app: a, gueltig_bis: inEinemJahr, eingeloest_am: null, pro_bis: null };
      return g;
    },
  };
  const einloesen: EinloesenApi = {
    async einloesen(code) {
      await warte(700);
      if (code === 'WD-ABCD-2345') return { pro_bis: new Date(Date.now() + 30 * 864e5).toISOString() };
      if (code === 'WD-2222-2222') throw new GutscheinFehler('code_unbekannt');
      if (code === 'WD-3333-3333') throw new GutscheinFehler('falsche_app', { app: app === 'objektdex' ? 'spieldex' : 'objektdex' });
      if (code === 'WD-4444-4444') throw new GutscheinFehler('schon_eingeloest', { app, pro_bis: new Date(Date.now() + 12 * 864e5).toISOString() });
      throw new GutscheinFehler('nicht_dein_code');
    },
  };
  return { dank, einloesen };
}

function VorschauInhalt({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === params.get('app')) ?? APPS.find((a) => a.id === 'spieldex')!;
  const [dialog, setDialog] = useState(params.get('dialog') === '1');
  const style = {
    '--accent': app.theme.accent,
    '--on-accent': app.theme.onAccent,
    '--bg': app.theme.bg,
  } as React.CSSProperties;

  return (
    <div className="app-scope" style={style}>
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
          {app.name} <span className="hide-sm">Dashboard</span>
        </span>
        <div className="spacer" />
        <Link className="btn ghost small" to="/">
          <LayoutGrid className="i" aria-hidden />
          <span className="hide-sm">Alle Dashboards</span>
        </Link>
        <span className="header-user">
          <span className="email">betrieb@beispiel.de</span>
          <button className="btn ghost small">
            <LogOut className="i" aria-hidden />
            <span className="hide-sm">Abmelden</span>
          </button>
        </span>
      </header>

      <div className="app-shell">
        <nav className="app-nav">
          <a className="active" href="#">
            <LayoutDashboard className="i" aria-hidden /> Übersicht
          </a>
          <a href="#">
            <FerrisWheel className="i" aria-hidden /> Spielplätze
          </a>
          <a href="#">
            <ClipboardCheck className="i" aria-hidden /> Kontrollen
          </a>
          <a href="#">
            <TriangleAlert className="i" aria-hidden /> Mängel
          </a>
          <a href="#">
            <Users className="i" aria-hidden /> Team
          </a>
          <a href="#">
            <FileDown className="i" aria-hidden /> Kontrollbuch-PDF
          </a>
          <a href="#">
            <CreditCard className="i" aria-hidden /> Abo
          </a>
          <div className="nav-footer">
            <b>Gemeinde Musterstadt</b>
            <br />
            Rolle: Inhaber
          </div>
        </nav>
        <main className="app-main">
          <h1>Übersicht</h1>
          <p className="muted" style={{ marginTop: -6 }}>
            Gemeinde Musterstadt · Kontrollpflichten im Blick — live aus der {app.name}-App.
          </p>

          <div className="kpi-grid">
            <div className="kpi">
              <div className="kpi-label">Aktive Spielplätze</div>
              <div className="kpi-value">12</div>
              <div className="kpi-sub">14 insgesamt</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Kontrollen 7 Tage</div>
              <div className="kpi-value">38</div>
              <div className="kpi-sub">ohne Stornos</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Offene Mängel</div>
              <div className="kpi-value">5</div>
              <div className="kpi-sub">davon 1× Gefahr!</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Kontrolle fällig</div>
              <div className="kpi-value">3</div>
              <div className="kpi-sub">von 12 aktiven Spielplätzen</div>
            </div>
          </div>

          <div className="info-box">
            Hinweis: Das Dashboard zeigt dieselben Daten wie die App — Änderungen erscheinen
            sofort.
          </div>

          <div className="section-head">
            <h2>Letzte Kontrollen</h2>
            <a href="#" className="small">
              Alle Kontrollen →
            </a>
          </div>
          <div className="filter-bar">
            <label className="field" style={{ marginBottom: 0, minWidth: 200 }}>
              Spielplatz
              <select defaultValue="">
                <option value="">Alle Spielplätze</option>
                <option>Am Stadtpark</option>
              </select>
            </label>
            <label className="field" style={{ marginBottom: 0, minWidth: 180 }}>
              Ab Datum
              <input type="date" />
            </label>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Zeitpunkt</th>
                  <th>Spielplatz</th>
                  <th>Kontrollart</th>
                  <th>Ergebnis</th>
                  <th>Kontrolliert von</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['28.10.2026, 09:12', 'Am Stadtpark', 'badge external', 'Visuell', 'Alle Punkte in Ordnung (10× OK)', 'M. Berger'],
                  ['27.10.2026, 14:40', 'Schulhof Nord', 'badge amber', 'Operativ', 'Mängel bei: Fallschutz', 'S. Klein'],
                  ['25.10.2026, 08:05', 'Waldspielplatz', 'badge green', 'Hauptinspektion', 'Alle Punkte in Ordnung (10× OK)', 'M. Berger'],
                  ['24.10.2026, 16:22', 'Am Stadtpark', 'badge red', 'Storniert', 'Doppelt erfasst', 'S. Klein'],
                ].map(([t, p, cls, typ, res, who]) => (
                  <tr key={t}>
                    <td>
                      <a href="#">{t}</a>
                    </td>
                    <td className="wrap">{p}</td>
                    <td>
                      <span className={cls}>{typ}</span>
                    </td>
                    <td className="muted wrap">{res}</td>
                    <td className="muted">{who}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="section-head">
            <h2>Offene Mängel</h2>
            <button className="btn small" onClick={() => setDialog(true)}>
              <FileDown className="i" aria-hidden /> Kontrollbuch-PDF erstellen
            </button>
          </div>
          <div className="card empty">Keine Mängel mit den gewählten Filtern.</div>

          <div className="section-head">
            <h2>Prüfnachweis (Detail)</h2>
          </div>
          <div className="kpi-grid">
            <div className="card">
              <div className="kpi-label">GPS-Stempel</div>
              <div className="small" dangerouslySetInnerHTML={{ __html: gpsProofHtml({"lat":47.84567,"lng":16.52345,"gps_accuracy_m":8,"gps_at":"2026-10-28T08:12:04Z","distance_m":14,"end_lat":47.84571,"end_lng":16.52351,"end_accuracy_m":72,"end_gps_at":"2026-10-28T08:31:40Z","end_distance_m":212,"end_mocked":true,"received_at":"2026-10-28T08:31:44Z","entry_hash":"9f2c4be1a07d3e55c0aa1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcd"}, 'Standort') + proofStampHtml({"lat":47.84567,"lng":16.52345,"gps_accuracy_m":8,"gps_at":"2026-10-28T08:12:04Z","distance_m":14,"end_lat":47.84571,"end_lng":16.52351,"end_accuracy_m":72,"end_gps_at":"2026-10-28T08:31:40Z","end_distance_m":212,"end_mocked":true,"received_at":"2026-10-28T08:31:44Z","entry_hash":"9f2c4be1a07d3e55c0aa1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcd"}, (x) => new Date(x).toLocaleString('de-DE')) }} />
              <div className="small" style={{ marginTop: 6 }}>
                <button className="btn ghost small">Prüfcode prüfen</button>{' '}
                <b style={{ color: 'var(--danger, #DC2626)' }}>✗ Prüfcode passt NICHT zum Inhalt — bitte support@dexware.app melden.</b>
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Team-Code</div>
              <div className="row">
                <span className="badge live mono" style={{ fontSize: 18 }}>WD-7K3Q-9XPA</span>
                <button className="btn ghost small">Kopieren</button>
                <button className="btn ghost small">Neuen Code erzeugen</button>
              </div>
            </div>
          </div>

          <div className="section-head">
            <h2>Knöpfe & Zustände</h2>
          </div>
          <div className="card">
            <div className="row">
              <button className="btn">Speichern</button>
              <button className="btn ghost">Abbrechen</button>
              <button className="btn" disabled>
                Deaktiviert
              </button>
              <span className="badge live">aktiv</span>
              <span className="badge">pausiert</span>
              <span className="badge red">überfällig</span>
              <span className="spinner" />
            </div>
            <div className="error-box">Netzwerkfehler: Daten konnten nicht geladen werden.</div>
          </div>
        </main>
      </div>

      {dialog && (
        <FormDialog
          title="Spielplatz bearbeiten"
          fields={[
            { key: 'name', label: 'Name', required: true },
            { key: 'address', label: 'Adresse', placeholder: 'Straße, Ort' },
            { key: 'active', label: 'Aktiv', kind: 'checkbox' },
          ]}
          initial={{ name: 'Am Stadtpark', address: '', active: true }}
          onClose={() => setDialog(false)}
          onSave={async () => {}}
        />
      )}
    </div>
  );
}
