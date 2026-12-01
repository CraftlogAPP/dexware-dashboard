// Routen + Navigation des Betriebsportals (gleich für echte Daten und Beispieldaten).
// Menü in beschrifteten Gruppen (Vorschlag docs/VEREINFACHUNG-VORSCHLAG.md, Abschnitt 3.1):
// Start · Tagesgeschäft · Büro · Berichte · Einstellungen (eingeklappt). Am Handy 5 feste Knöpfe + „☰ Mehr“.
// Routen bleiben unverändert (alte Links/Lesezeichen funktionieren weiter) — nur die Anzeige-Texte sind neu.

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  CircleHelp,
  Clock,
  CreditCard,
  Euro,
  FileUp,
  Flame,
  Gauge,
  Globe,
  Inbox,
  CalendarClock,
  LayoutDashboard,
  ListChecks,
  Menu,
  Package,
  Receipt,
  ShieldAlert,
  Snowflake,
  Store,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { ModusProvider, useModus } from './modus';
import { useAsync, useLiveRefresh } from '../components/ui';
import { useInst } from './context';
import type { Perm } from './rechte';
import { Einfuehrung } from './Einfuehrung';
import { readMerk, writeMerk } from './merk';
import { Start } from './pages/Start';
import { Requests } from './pages/Requests';
import { RequestDetail } from './pages/RequestDetail';
import { Maintenance } from './pages/Maintenance';
import { Customers } from './pages/Customers';
import { SiteDetail } from './pages/SiteDetail';
import { AssetDetail } from './pages/AssetDetail';
import { Settings } from './pages/Settings';
import { Team } from './pages/Team';
import { Abo } from './pages/Abo';
import { Import } from './pages/Import';
import { Plantafel } from './planung/Plantafel';
import { Zeiten } from './planung/Zeiten';
import { Rechnungen } from './geld/Rechnungen';
import { Material } from './geld/Material';
import { Auswertungen } from './auswertung/Auswertungen';
import { Profil } from './auswertung/Profil';
import { Wartungsvertrag } from './vertrag/Wartungsvertrag';
import { Pruefpunkte } from './pruefpunkte/Pruefpunkte';
// @route-import

export function PortalRoutes() {
  const { base } = useInst();
  return (
    <ModusProvider>
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<StartJeModus />} />
        <Route path="werkstatt" element={<Start />} />
        <Route path="anfragen" element={<Requests />} />
        <Route path="anfragen/:id" element={<RequestDetail />} />
        <Route path="wartung" element={<Maintenance />} />
        <Route path="kunden" element={<Customers />} />
        <Route path="kunden/:id" element={<SiteDetail />} />
        <Route path="kunden/:id/wartungsvertrag" element={<Wartungsvertrag />} />
        <Route path="anlagen/:id" element={<AssetDetail />} />
        <Route path="einstellungen" element={<Settings />} />
        <Route path="import" element={<Import />} />
        <Route path="team" element={<Team />} />
        <Route path="abo" element={<Abo />} />
        <Route path="plantafel" element={<Plantafel />} />
        <Route path="zeiten" element={<Zeiten />} />
        <Route path="rechnungen/*" element={<Rechnungen />} />
        <Route path="material" element={<Material />} />
        <Route path="auswertungen/*" element={<Auswertungen />} />
        <Route path="profil" element={<Profil />} />
        <Route path="pruefpunkte" element={<Pruefpunkte />} />
        {/* @routes */}
        <Route path="*" element={<Navigate to={base} replace />} />
      </Route>
    </Routes>
    </ModusProvider>
  );
}

/**
 * Start (Stufe B, Team-Lead/Alex 01.12.2026: eine Oberfläche für alle): Angebote & Rechnungen wie die App (Start =
 * Angebote). Ohne Recht dafür: die Werkstatt-Übersicht (falls „Anlagen & Wartung“ sichtbar), sonst die Kunden.
 * Die bisherige Werkstatt-Startseite liegt unter /werkstatt („Anlagen & Wartung → Übersicht“).
 */
function StartJeModus() {
  const { base, can } = useInst();
  const { modus, bereit } = useModus();
  if (!bereit)
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  if (can('rechnungen')) return <Navigate to={`${base}/rechnungen`} replace />;
  return <Navigate to={`${base}/${modus === 'werkstatt' ? 'werkstatt' : 'kunden'}`} replace />;
}

type Icon = LucideIcon;

interface NavItem {
  /** Pfad relativ zum Bereich ('' = Start), optional mit #Anker */
  to: string;
  label: string;
  /** Kurzname für die Handy-Leiste */
  short?: string;
  icon: Icon;
  /** Weitere Pfade, unter denen der Eintrag als „aktiv“ gilt (Unterseiten) */
  also?: string[];
  count?: boolean;
}

interface NavGroup {
  id: string;
  title: string | null;
  items: NavItem[];
  collapsible?: boolean;
}

const ANFRAGEN: NavItem = { to: 'anfragen', label: 'Anfragen', icon: Inbox, count: true };
const PLANTAFEL: NavItem = { to: 'plantafel', label: 'Plantafel', icon: CalendarDays };
const WARTUNG: NavItem = { to: 'wartung', label: 'Fällige Wartungen', short: 'Wartung', icon: CalendarClock };
// Stempeluhr gibt es nicht mehr (Alex 01.12.2026): vorhandene Zeiten bleiben lesbar und exportierbar — nur wenn es welche gibt
const ZEITEN: NavItem = { to: 'zeiten', label: 'Zeiten (alt)', icon: Clock };
const ANGEBOTE: NavItem = { to: 'rechnungen', label: 'Angebote & Rechnungen', short: 'Angebote', icon: Receipt };
const KUNDEN: NavItem = { to: 'kunden', label: 'Kunden', icon: Building2, also: ['anlagen'] };
const PREISLISTE: NavItem = { to: 'material', label: 'Preisliste', icon: Package };
const TEAM: NavItem = { to: 'team', label: 'Team', icon: Users };

/** Seiten je einklappbarer Gruppe — auf einer dieser Seiten ist die Gruppe von selbst offen. */
const GRUPPEN_SEITEN: Record<string, string[]> = {
  werkstatt: ['werkstatt', 'anfragen', 'wartung', 'plantafel', 'auswertungen', 'pruefpunkte', 'profil'],
  einst: ['einstellungen', 'team', 'import', 'abo', 'rechnungen/firmendaten'],
};

/**
 * Stufe B „AngebotDex schlank“ (Team-Lead/Alex 01.12.2026): EINE Oberfläche für alle, wie die App — Angebote & Rechnungen,
 * Kunden, Preisliste (+ Zeiten (alt)). Alles aus der Werkstatt (Anfragen, Wartungen, Plantafel, Berichte, Prüfpunkte,
 * Preis je Wartung, Helfer) ist ein einklappbarer Zusatz „Anlagen & Wartung“ — sichtbar für Betriebe mit Werkstatt-Daten
 * (oder per Umschalter), nichts wird gelöscht oder unzugänglich, alle alten Adressen funktionieren.
 * Rechte wie bisher: Monteure sehen von den Berichten nur „Garantie in Gefahr“; Angebote & Rechnungen nur mit Recht.
 */
function groupsFor(isOwner: boolean, can: (p: Perm) => boolean, werkstatt: boolean, zeitenAlt: boolean): NavGroup[] {
  return [
    {
      id: 'haupt',
      title: null,
      items: [...(can('rechnungen') ? [ANGEBOTE] : []), KUNDEN, ...(isOwner ? [PREISLISTE] : []), ...(zeitenAlt ? [ZEITEN] : [])],
    },
    ...(werkstatt
      ? [
          {
            id: 'werkstatt',
            title: 'Anlagen & Wartung',
            collapsible: true,
            items: [
              { to: 'werkstatt', label: 'Übersicht', icon: LayoutDashboard },
              ANFRAGEN,
              WARTUNG,
              PLANTAFEL,
              { to: 'auswertungen/garantie', label: 'Garantie in Gefahr', icon: ShieldAlert },
              ...(isOwner
                ? [
                    { to: 'auswertungen/cockpit', label: 'Cockpit', icon: Gauge },
                    { to: 'auswertungen/heizungstausch', label: 'Tausch-Chancen', icon: Flame },
                    { to: 'auswertungen/kaeltemittel', label: 'Kältemittel-Jahresbericht', icon: Snowflake },
                    { to: 'auswertungen/woche', label: 'Wochenbericht', icon: BarChart3 },
                  ]
                : []),
              { to: 'pruefpunkte', label: 'Prüfpunkte', icon: ListChecks },
              ...(isOwner
                ? [
                    { to: 'einstellungen#preise', label: 'Preis je Wartung', icon: Euro },
                    { to: 'profil', label: 'Neue Kunden über den Helfer', icon: Globe },
                  ]
                : []),
            ],
          },
        ]
      : []),
    {
      id: 'einst',
      title: 'Einstellungen',
      collapsible: true,
      items: [
        ...(isOwner ? [{ to: 'rechnungen/firmendaten', label: 'Firmendaten', icon: Store }] : []),
        { to: 'einstellungen', label: 'Betrieb & Land', icon: Globe },
        TEAM,
        ...(can('kunden') ? [{ to: 'import', label: 'Import', icon: FileUp }] : []),
        { to: 'abo', label: 'Abo', icon: CreditCard },
      ],
    },
  ];
}

/** Handy-Leiste (der Rest steckt unter „Mehr“): für alle gleich, mit Werkstatt-Daten statt Team die Anfragen (Zähler). */
const mobileFor = (werkstatt: boolean, isOwner: boolean, can: (p: Perm) => boolean): NavItem[] => [
  ...(can('rechnungen') ? [ANGEBOTE] : []),
  KUNDEN,
  ...(werkstatt ? [ANFRAGEN] : []),
  ...(isOwner ? [PREISLISTE] : []),
  ...(werkstatt ? [] : [TEAM]),
];

function Shell() {
  const { base, org, role, data, requestsVersion, isOwner, userKey, can, deputy } = useInst();
  const { modus, zeitenAlt, setWerkstatt, bereit } = useModus();
  const werkstatt = modus === 'werkstatt';
  const location = useLocation();
  // Neue Anfragen in der Navigation — still alle 60 s und beim Zurückwechseln in den Tab (nur Werkstatt-Modus).
  const count = useAsync(() => (werkstatt ? data.newRequestCount() : Promise.resolve(0)), [data, requestsVersion, werkstatt]);
  useLiveRefresh([count.refresh], 60000);
  const n = count.data ?? 0;

  const rel = location.pathname.startsWith(base) ? location.pathname.slice(base.length).replace(/^\/+|\/+$/g, '') : '';
  const groups = groupsFor(isOwner, can, werkstatt, zeitenAlt);
  const alle = groups.flatMap((g) => g.items);

  /** Trifft der Eintrag die aktuelle Seite? Anker (#preise) zählen mit, damit nur einer der beiden Einstellungs-Einträge leuchtet. */
  const trifft = (item: NavItem) => {
    const [path, hash] = item.to.split('#');
    if (path === '') return rel === '';
    const hit = [path, ...(item.also ?? [])].some((p) => rel === p || rel.startsWith(`${p}/`));
    if (!hit) return false;
    if (path === 'einstellungen') return hash ? location.hash === `#${hash}` : location.hash !== '#preise' || !isOwner;
    return true;
  };
  /** Aktiv ist nur der genaueste Treffer („Firmendaten“ unter rechnungen/firmendaten, nicht zusätzlich „Angebote“). */
  const isActive = (item: NavItem) => {
    if (!trifft(item)) return false;
    const len = item.to.split('#')[0].length;
    return !alle.some((o) => o !== item && o.to.split('#')[0].length > len && trifft(o));
  };

  // Einklappbare Gruppen („Anlagen & Wartung“, „Einstellungen“): Zustand je Nutzer gemerkt; auf einer ihrer Seiten
  // automatisch offen. Ohne Merker: Einstellungen zu, „Anlagen & Wartung“ offen (Bestand findet seine Werkstatt sofort).
  const gruppeKey = (id: string) => `idx-nav-${id}:${userKey}`;
  const [offen, setOffen] = useState<Record<string, boolean>>(() => ({
    einst: readMerk(gruppeKey('einst')) === '1',
    werkstatt: readMerk(gruppeKey('werkstatt')) !== '0',
  }));
  const aufSeiteVon = (id: string) => (GRUPPEN_SEITEN[id] ?? []).some((p) => rel === p || rel.startsWith(`${p}/`)) || (id === 'werkstatt' && location.hash === '#preise');
  const aufWerkstatt = aufSeiteVon('werkstatt');
  const aufEinst = aufSeiteVon('einst');
  useEffect(() => {
    if (aufWerkstatt) setOffen((o) => (o.werkstatt ? o : { ...o, werkstatt: true }));
    if (aufEinst) setOffen((o) => (o.einst ? o : { ...o, einst: true }));
  }, [aufWerkstatt, aufEinst]);
  const toggleGruppe = (id: string) =>
    setOffen((o) => {
      const neu = !o[id];
      writeMerk(gruppeKey(id), neu ? '1' : '0');
      return { ...o, [id]: neu };
    });

  // Handy: „Mehr“-Tafel. Schließt bei Seitenwechsel, Esc und Klick daneben.
  const [moreOpen, setMoreOpen] = useState(false);
  const moreBtn = useRef<HTMLButtonElement>(null);
  const mbar = useRef<HTMLElement>(null);
  // Tafel beginnt direkt unter der Leiste (darüber können Kopf und Hinweis-Banner unterschiedlich hoch sein)
  const [panelTop, setPanelTop] = useState(120);
  const navId = useId();
  useEffect(() => setMoreOpen(false), [location.pathname, location.search, location.hash]);
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        moreBtn.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  // Einführung: erklärt das Werkstatt-Portal (Anfragen, Wartungen) — seit Stufe B nur noch über „Einführung ansehen“
  // im Zusatz „Anlagen & Wartung“, nicht mehr von selbst (Start ist für alle die Angebotsliste).
  const introKey = `idx-intro-v1:${userKey}`;
  const [introOpen, setIntroOpen] = useState(false);
  const closeIntro = () => {
    writeMerk(introKey, new Date().toISOString());
    setIntroOpen(false);
  };
  const openIntro = () => {
    setMoreOpen(false);
    setIntroOpen(true);
  };

  const href = (item: NavItem) => (item.to ? `${base}/${item.to}` : base);
  const countBadge = (item: NavItem, cls = 'idx-nav-count') =>
    item.count && n > 0 ? (
      <span className={cls} title={`${n} neue Anfragen`}>
        {n}
      </span>
    ) : null;

  const link = (item: NavItem) => {
    const active = isActive(item);
    const Ico = item.icon;
    return (
      <Link
        key={item.to}
        to={href(item)}
        className={active ? 'active' : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={() => {
          // „Betrieb & Land“ aus „Preis je Wartung“ heraus: zurück an den Seitenanfang
          if (item.to === 'einstellungen' && location.hash) window.scrollTo({ top: 0 });
        }}
      >
        <Ico className="i" aria-hidden /> {item.label}
        {countBadge(item)}
      </Link>
    );
  };

  const mobile = bereit ? mobileFor(werkstatt, isOwner, can) : [];
  const mobileActive = mobile.some(isActive);

  return (
    <div className="app-shell idx-scope">
      {/* Handy: feste Einträge + „Mehr“ (statt einer langen Scroll-Leiste) */}
      <nav ref={mbar} className="idx-mbar" aria-label="Schnellmenü">
        {mobile.map((item) => {
          const active = isActive(item);
          const Ico = item.icon;
          return (
            <Link key={item.to} to={href(item)} className={active ? 'active' : undefined} aria-current={active ? 'page' : undefined}>
              <span className="idx-mbar-ico">
                <Ico className="i" aria-hidden />
                {countBadge(item, 'idx-mbar-count')}
              </span>
              <span className="idx-mbar-label">{item.short ?? item.label}</span>
            </Link>
          );
        })}
        <button
          ref={moreBtn}
          type="button"
          className={moreOpen || !mobileActive ? 'active' : undefined}
          aria-expanded={moreOpen}
          aria-controls={navId}
          onClick={() => {
            if (mbar.current) setPanelTop(Math.round(mbar.current.getBoundingClientRect().bottom));
            setMoreOpen((o) => !o);
          }}
        >
          <span className="idx-mbar-ico">{moreOpen ? <X className="i" aria-hidden /> : <Menu className="i" aria-hidden />}</span>
          <span className="idx-mbar-label">Mehr</span>
        </button>
      </nav>
      {moreOpen && <div className="idx-more-backdrop" aria-hidden style={{ top: panelTop }} onClick={() => setMoreOpen(false)} />}

      <nav
        id={navId}
        className={`app-nav idx-nav${moreOpen ? ' open' : ''}`}
        aria-label="Hauptmenü"
        style={moreOpen ? ({ '--idx-panel-top': `${panelTop}px` } as CSSProperties) : undefined}
      >
        {(bereit ? groups : []).map((g) => {
          if (g.items.length === 0) return null;
          if (!g.collapsible) {
            return (
              <div key={g.id} className="idx-nav-group" role="group" aria-label={g.title ?? 'Start'}>
                {g.title && (
                  <div className="idx-nav-title" aria-hidden>
                    {g.title}
                  </div>
                )}
                {g.items.map(link)}
              </div>
            );
          }
          const listId = `${navId}-${g.id}`;
          const auf = !!offen[g.id];
          return (
            <div key={g.id} className="idx-nav-group">
              <button
                type="button"
                className="idx-nav-title idx-nav-toggle"
                aria-expanded={auf}
                aria-controls={listId}
                onClick={() => toggleGruppe(g.id)}
              >
                {g.title}
                {!auf && g.items.some((i) => i.count) && n > 0 && (
                  <span className="idx-nav-count" title={`${n} neue Anfragen`}>
                    {n}
                  </span>
                )}
                <ChevronDown className={`i idx-nav-chev${auf ? ' up' : ''}`} aria-hidden />
              </button>
              <div id={listId} className="idx-nav-sub" hidden={!auf}>
                {g.items.map(link)}
                {g.id === 'werkstatt' && (
                  <button type="button" className="idx-nav-help" onClick={openIntro}>
                    <CircleHelp className="i" aria-hidden /> Einführung ansehen
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div className="idx-nav-spacer" aria-hidden />
        {bereit && (
          // Wie „Anlagen & Wartung“ unter Mehr in der App: je Browser gemerkt, nichts geht verloren, alle Adressen bleiben
          <button
            type="button"
            className="idx-nav-help idx-nav-modus"
            onClick={() => {
              setMoreOpen(false);
              setWerkstatt(!werkstatt);
            }}
            title={werkstatt ? 'Den Zusatz „Anlagen & Wartung“ im Menü ausblenden (nichts wird gelöscht)' : 'Anlagen, Wartungen, Anfragen, Plantafel und Berichte im Menü zeigen'}
          >
            <Wrench className="i" aria-hidden /> {werkstatt ? 'Anlagen & Wartung ausblenden' : 'Anlagen & Wartung einblenden'}
          </button>
        )}
        <div className="nav-footer">
          <b>{org.name}</b>
          <br />
          Rolle: {role === 'owner' ? 'Inhaber' : deputy ? 'Stellvertreter' : 'Mitarbeiter'}
        </div>
      </nav>
      <main className="app-main">
        <Outlet />
      </main>
      {introOpen && <Einfuehrung onClose={closeIntro} />}
    </div>
  );
}
