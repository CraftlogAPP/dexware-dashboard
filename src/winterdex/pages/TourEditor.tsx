// Straßen-Tour im Büro anlegen und bearbeiten (14.12.2026, Wunsch Alex: „die Leute im Dashboard sitzen im Büro — dort
// anlegen, nicht abfahren“). Auf der Karte je Straße Anfang und Ende anklicken; die Linie folgt dem Wegenetz aus
// OpenStreetMap (tourEditor/strassenNetz.ts), der Straßenname kommt mit. Gespeichert wird genau das Format der App
// (route.path + route.abschnitte) — fahren, Nachweis, PDF und Büro-Ansicht rechnen damit wie mit einer abgefahrenen Tour.
// Nur Inhaber und Verwalter (Server-Regel route_insert/route_update). Eigener Chunk (Leaflet), erst beim Öffnen geladen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowDown, ArrowLeftRight, ArrowUp, Check, Trash2, Undo2, X } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync, useUnsavedGuard } from '../../components/ui';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { einmalAnlegen, neuerVersuch } from '../../lib/einmal';
import { fetchProperties } from '../api';
import { fetchRoute, fetchRoutes, fmtDistance, type Route } from '../routes';
import { TourInzwischenGeaendert, aendereTour, speichereTour, type TourDaten } from '../tourAendern';
import { FREE_ROUTES, PRO_HOW, istGratisGrenze, orgProStand } from '../pro';
import { TOUR_NAME_MAX, strassenWort } from '../strassenTour';
import { TOUR_GRATIS_MAX_STRASSEN, tourStrassenGrenzeText } from '../aussendienst/tour/tourGratis';
import '../aussendienst/tourTexte';
import { NETZ_MAX_ZELLEN, NetzLader, abstandM, glatt, nameVorschlag, zelleVon, zellenInBox, zellenUm, type Fang, type LL } from '../tourEditor/strassenNetz';
import {
  STRASSE_MIN_M,
  bauFehler,
  neuerKey,
  streckeM,
  strassenAusVorlage,
  tourBauen,
  tourFehler,
  vorlageLesen,
  type BueroStrasse,
} from '../tourEditor/tourBau';
import { $t, $tj, $modulText } from '../../i18n/index.ts';
import { laengeWert } from '../../lib/masse.ts';
import '../../i18n/de/wd-pages.ts';

// gleich wie aussendienst/Karte.tsx und FahrtKarte.tsx
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const $ATTRIBUTION = () => `© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">${$t('wd.pages.TourEditor.openstreetmap')}</a>`;
let ATTRIBUTION = $ATTRIBUTION();
$modulText(() => (ATTRIBUTION = $ATTRIBUTION()));
const LAND_MITTE: Record<string, { c: LL; z: number }> = {
  AT: { c: [47.6, 13.8], z: 7 },
  DE: { c: [51.1, 10.4], z: 6 },
  CH: { c: [46.8, 8.2], z: 8 },
};
const FARBE = { strasse: '#2563EB', gewaehlt: '#EA580C', neu: '#16A34A', anfahrt: '#64748B' };

/** Ein Klick der Straße, die gerade entsteht: Stelle, Einrast-Stelle und Weg vom vorigen Klick hierher */
interface Teil {
  punkt: LL;
  fang: Fang | null;
  bein: LL[];
  meter: Map<string, number>;
}

const linieAus = (teile: readonly Teil[]): LL[] => glatt(teile.flatMap((t, i) => (i === 0 ? [t.punkt] : t.bein.slice(1))));

export function TourEditor() {
  const { id } = useParams<{ id?: string }>();
  const { client } = useAppAuth();
  const { data: org } = useOrg();
  // Wegenetz-Kacheln aus dem gemeinsamen Server-Speicher (WinterDex NACHTRAG-STRASSEN-NETZ-BUERO-2026-12-15) — Fehler
  // (Nachtrag fehlt, keine Rechte, Netz) → der Lader nimmt für diese Seite nur noch Overpass
  const netzSpeicher = useCallback(
    async (zellen: string[]) => {
      const { data, error } = await client.rpc('strassen_netz_buero', { p_zellen: zellen });
      if (error) throw error;
      return data as unknown;
    },
    [client],
  );
  const navigate = useNavigate();
  // Neue Tour: Kennung bleibt bei jedem Tippen auf „Speichern“ gleich — geht nur die Antwort verloren, entsteht keine zweite
  const [versuch] = useState(neuerVersuch);
  const [pro, setPro] = useState<boolean | null>(null);
  useEffect(() => {
    let weg = false;
    orgProStand(client)
      .then((p) => !weg && setPro(p))
      .catch(() => !weg && setPro(null));
    return () => {
      weg = true;
    };
  }, [client]);
  const state = useAsync(async () => {
    const [objekte, routen, route] = await Promise.all([
      fetchProperties(client).catch(() => []),
      fetchRoutes(client).catch(() => [] as Route[]),
      id ? fetchRoute(client, id) : Promise.resolve(null),
    ]);
    if (id && !route) throw new Error($t('wd.pages.TourEditor.dieseStrassenTourWurde'));
    return {
      route,
      objektPunkte: objekte.filter((p) => p.lat != null && p.lng != null).map((p) => [p.lat!, p.lng!] as LL),
      aktiveAndere: routen.filter((r) => r.active && r.id !== id).length,
      // schon gesendet, aber ohne Antwort — kann trotzdem gespeichert sein (tourAendern.ts)
      versucht: [] as TourDaten[],
    };
  }, [client, id]);

  if (!isOwnerOrAdmin(org?.role)) {
    return (
      <div className="card empty">
        {$t('wd.pages.TourEditor.strassenTourenAnlegenUnd')}<Link to="../strecken">{$t('wd.pages.TourEditor.zurueckZuDenFahrten')}</Link>
      </div>
    );
  }
  return (
    <LoadGuard state={state}>
      {(d) => (
        <TourZeichnen
          key={id ?? 'neu'}
          route={d.route}
          objektPunkte={d.objektPunkte}
          aktiveAndere={d.aktiveAndere}
          land={org?.org.land ?? 'AT'}
          pro={pro}
          netzSpeicher={netzSpeicher}
          speichern={async (t) => {
            if (d.route) {
              const vorher = d.versucht.slice();
              d.versucht.push(t);
              await speichereTour(client, d.route, t, vorher);
              return d.route.id;
            }
            // Neue Tour, die beim ersten Versuch schon angekommen war: Sie ist von hier, also ganz überschreiben
            const aendern = (rid: string) => aendereTour(client, rid, { name: t.name, path: t.path, abschnitte: t.abschnitte });
            const anlegen = async (rid: string) => {
              const { error } = await client.from('route').insert({
                id: rid,
                org_id: org!.org.id,
                name: t.name,
                notes: null,
                path: t.path,
                source: 'recorded',
                property_ids: [],
                active: true,
                abschnitte: t.abschnitte,
              });
              if (error) throw error;
            };
            await einmalAnlegen(client, 'route', versuch, [t.name, t.path, t.abschnitte], anlegen, aendern);
            return versuch.id;
          }}
          fertig={(rid) => navigate(`../strecken/${rid}`, { replace: true })}
        />
      )}
    </LoadGuard>
  );
}

function fehlerText(e: unknown): string {
  if (e instanceof TourInzwischenGeaendert) return e.message;
  const msg = typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
  if (/row-level security|permission denied/i.test(msg)) return $t('wd.pages.TourEditor.strassenTourenAnlegenUnd2');
  if (istGratisGrenze(e)) {
    return /Straßen je Tour/.test(msg)
      ? `${tourStrassenGrenzeText(TOUR_GRATIS_MAX_STRASSEN ?? 3)} ${PRO_HOW}`
      : $t('wd.pages.TourEditor.imGratisPaketIst', { PRO_HOW });
  }
  if (/failed to fetch|networkerror|load failed|network request failed|timeout/i.test(msg)) {
    return $t('wd.pages.TourEditor.keineVerbindungZumServer');
  }
  if (/abschnitte/i.test(msg)) return $t('wd.pages.TourEditor.dieStrassenWurdenNicht', { replace: msg.replace(/^.*route\.abschnitte:\s*/i, '') });
  return $t('wd.pages.TourEditor.nichtGespeichert', { msg });
}

/** Die Zeichen-Seite selbst — Laden/Speichern kommen von außen (Dashboard bzw. Beispieldaten im Dev-Server). */
export function TourZeichnen({
  route,
  objektPunkte,
  aktiveAndere,
  land,
  pro,
  speichern: speichernDb,
  fertig: nachSpeichern,
  netzSpeicher,
}: {
  route: Route | null;
  objektPunkte: LL[];
  aktiveAndere: number;
  land: string;
  /** Pro des Betriebs (null = unklar — dann entscheidet der Server) */
  pro: boolean | null;
  /** speichert und liefert die Kennung der Tour */
  speichern: (t: TourDaten) => Promise<string>;
  fertig: (id: string) => void;
  /** Kacheln aus dem Server-Speicher (RPC strassen_netz_buero); fehlt → nur Overpass (Beispieldaten im Dev-Server) */
  netzSpeicher?: (zellen: string[]) => Promise<unknown>;
}) {
  const vorlage = useMemo(() => (route ? vorlageLesen(route.path, route.abschnitte) : null), [route]);
  const [name, setName] = useState(route?.name ?? '');
  const [strassen, setStrassen] = useState<BueroStrasse[]>(() => (vorlage ? strassenAusVorlage(vorlage) : []));
  const [teile, setTeile] = useState<Teil[]>([]);
  const [einrasten, setEinrasten] = useState(true);
  const [auswahl, setAuswahl] = useState<string | null>(null);
  const [netzTick, setNetzTick] = useState(0);
  const [zoomOk, setZoomOk] = useState(true);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  useUnsavedGuard(dirty || teile.length > 0);

  // Wegenetz zuerst aus dem Server-Speicher (netzSpeicher), fehlende Kacheln von Overpass — siehe strassenNetz.ts
  const lader = useMemo(() => new NetzLader(undefined, undefined, netzSpeicher ?? null), [netzSpeicher]);
  // nur im Dev-Server: Netz für Klick-Tests erreichbar (fehlt im Produktions-Build)
  if (import.meta.env.DEV) (window as unknown as { __tourNetz?: NetzLader }).__tourNetz = lader;
  useEffect(() => {
    lader.onAenderung = () => setNetzTick((t) => t + 1);
    return () => {
      lader.onAenderung = null;
    };
  }, [lader]);

  // aktueller Stand für die Karten-Ereignisse (einmal angemeldet)
  // Klick-Punkte: die Ref ist die Quelle (Klicks, Enter, Rücktaste laufen der Reihe nach — auch wenn ein Klick noch auf
  // das Straßennetz wartet), der State nur fürs Zeichnen
  const teileRef = useRef(teile);
  const setzeTeile = useCallback((n: Teil[]) => {
    teileRef.current = n;
    setTeile(n);
  }, []);
  const reihe = useRef<Promise<void>>(Promise.resolve());
  const inReihe = useCallback((f: () => void | Promise<void>) => {
    reihe.current = reihe.current.then(f).catch(() => undefined);
  }, []);
  const einrastenRef = useRef(einrasten);
  einrastenRef.current = einrasten;

  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const gruppen = useRef<{ anfahrt: L.LayerGroup; strassen: L.LayerGroup; aktiv: L.LayerGroup; geist: L.LayerGroup } | null>(null);

  /** Einrast-Abstand: ~28 Bildschirm-Pixel, 6–60 m (die nächste Straße gewinnt; der Vorschau-Punkt zeigt, wohin es geht) */
  const fangRadius = useCallback(() => {
    const m = map.current;
    if (!m) return 25;
    const lat = m.getCenter().lat;
    const mpp = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / 2 ** (m.getZoom() + 8);
    return Math.max(6, Math.min(60, mpp * 28));
  }, []);

  const vorladen = useCallback(() => {
    const m = map.current;
    if (!m || !einrastenRef.current) return;
    if (m.getZoom() < 15) {
      setZoomOk(false);
      return;
    }
    const b = m.getBounds();
    const z = zellenInBox(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
    if (z.length > NETZ_MAX_ZELLEN) {
      setZoomOk(false);
      return;
    }
    setZoomOk(true);
    const c = m.getCenter();
    void lader.sichern(z, { mitte: [c.lat, c.lng] });
  }, [lader]);

  /** Klicks, die noch auf das Straßennetz warten (Enter/Rücktaste gelten dann auch schon) */
  const wartend = useRef(0);
  const klick = useCallback(
    (roh: LL) => {
      wartend.current++;
      inReihe(async () => {
        setHinweis(null);
        let fang: Fang | null = null;
        if (einrastenRef.current) {
          const z = zellenUm(roh[0], roh[1]);
          if (!z.every((c) => lader.hat(c))) await lader.sichern(z, { vorne: true, mitte: roh });
          fang = lader.netz.fangen(roh, fangRadius());
        }
        wartend.current--;
        const punkt = fang?.punkt ?? roh;
        const vor = teileRef.current;
        if (!vor.length) {
          setzeTeile([{ punkt, fang, bein: [punkt], meter: new Map() }]);
          return;
        }
        const l = vor[vor.length - 1];
        if (abstandM(l.punkt, punkt) < 0.5) return;
        const w = einrastenRef.current ? lader.netz.verbindenPunkte(l.punkt, punkt, l.fang, fang) : null;
        setzeTeile([...vor, { punkt, fang, bein: w ? w.punkte : [l.punkt, punkt], meter: w ? w.meterJeName : new Map() }]);
      });
    },
    [lader, fangRadius, inReihe, setzeTeile],
  );
  const zurueck = useCallback(() => inReihe(() => setzeTeile(teileRef.current.slice(0, -1))), [inReihe, setzeTeile]);
  const verwerfen = useCallback(() => inReihe(() => setzeTeile([])), [inReihe, setzeTeile]);

  const fertigJetzt = useCallback(() => {
    const t = teileRef.current;
    if (t.length < 2) {
      setHinweis($t('wd.pages.TourEditor.fuerEineStrasseMindestens'));
      return;
    }
    const punkte = linieAus(t);
    const m = streckeM(punkte);
    if (punkte.length < 2 || m < STRASSE_MIN_M) {
      setHinweis($t('wd.pages.TourEditor.dieStrasseIstKuerzer', { STRASSE_MIN_M: laengeWert(STRASSE_MIN_M) }));
      return;
    }
    const meter = new Map<string, number>();
    for (const x of t) for (const [n, v] of x.meter) meter.set(n, (meter.get(n) ?? 0) + v);
    // Name der Wege selbst; ohne (Rad-/Gehweg neben der Fahrbahn) der Name der Straße direkt daneben
    const vorschlag = nameVorschlag(meter, m) ?? lader.netz.nameNahe(punkte);
    setStrassen((s) => [...s, { key: neuerKey(), name: vorschlag ?? '', punkte, orig: null }]);
    setzeTeile([]);
    setHinweis(null);
    setDirty(true);
  }, [setzeTeile, lader]);
  const fertig = useCallback(() => inReihe(fertigJetzt), [inReihe, fertigJetzt]);

  const klickRef = useRef(klick);
  klickRef.current = klick;
  const fertigRef = useRef(fertig);
  fertigRef.current = fertig;
  const zurueckRef = useRef(zurueck);
  zurueckRef.current = zurueck;
  const verwerfenRef = useRef(verwerfen);
  verwerfenRef.current = verwerfen;

  // Karte einmal anlegen
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { doubleClickZoom: false, zoomControl: true, attributionControl: true });
    L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(m);
    const start = vorlage?.path ?? objektPunkte;
    if (start.length >= 2) m.fitBounds(L.latLngBounds(start), { padding: [30, 30], maxZoom: 17 });
    else if (start.length === 1) m.setView(start[0], 17);
    else {
      const lm = LAND_MITTE[land] ?? LAND_MITTE.AT;
      m.setView(lm.c, lm.z);
    }
    gruppen.current = {
      anfahrt: L.layerGroup().addTo(m),
      strassen: L.layerGroup().addTo(m),
      aktiv: L.layerGroup().addTo(m),
      geist: L.layerGroup().addTo(m),
    };
    map.current = m;
    if (import.meta.env.DEV) (window as unknown as { __tourKarte?: L.Map }).__tourKarte = m;
    m.on('click', (e: L.LeafletMouseEvent) => void klickRef.current([e.latlng.lat, e.latlng.lng]));
    // Vorschau: wohin der nächste Klick einrastet und welchen Weg die Linie nimmt (höchstens einmal je Bild)
    let bild = 0;
    let letzte: L.LatLng | null = null;
    m.on('mousemove', (e: L.LeafletMouseEvent) => {
      letzte = e.latlng;
      if (bild) return;
      bild = requestAnimationFrame(() => {
        bild = 0;
        const g = gruppen.current;
        if (!g || !letzte) return;
        g.geist.clearLayers();
        const p: LL = [letzte.lat, letzte.lng];
        const fang = einrastenRef.current ? lader.netz.fangen(p, fangRadius()) : null;
        const ziel = fang?.punkt ?? p;
        const t = teileRef.current;
        if (t.length) {
          const l = t[t.length - 1];
          const w = einrastenRef.current ? lader.netz.verbindenPunkte(l.punkt, ziel, l.fang, fang) : null;
          L.polyline(w?.punkte ?? [l.punkt, ziel], { color: FARBE.neu, weight: 4, opacity: 0.55, dashArray: '4 6', interactive: false }).addTo(g.geist);
        }
        if (fang) L.circleMarker(ziel, { radius: 6, color: FARBE.neu, weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(g.geist);
      });
    });
    m.on('mouseout', () => {
      letzte = null;
      gruppen.current?.geist.clearLayers();
    });
    let warte = 0;
    m.on('moveend', () => {
      window.clearTimeout(warte);
      warte = window.setTimeout(vorladen, 500);
    });
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => m.invalidateSize());
    ro?.observe(el.current);
    vorladen();
    return () => {
      window.clearTimeout(warte);
      if (bild) cancelAnimationFrame(bild);
      ro?.disconnect();
      m.remove();
      map.current = null;
      gruppen.current = null;
    };
    // nur beim ersten Anzeigen: Start-Ausschnitt aus Vorlage/Objekten; Ereignisse lesen den Stand über Refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Einrasten eingeschaltet → Netz für den Ausschnitt laden; ausgeschaltet → Vorschau-Punkt weg
  useEffect(() => {
    if (einrasten) vorladen();
    else gruppen.current?.geist.clearLayers();
  }, [einrasten, vorladen]);

  // Tasten: Enter = Straße fertig, Esc = verwerfen, Rücktaste/Strg+Z = letzter Punkt zurück (nicht in Eingabefeldern)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName) || t.isContentEditable)) return;
      if (!teileRef.current.length && !wartend.current) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        fertigRef.current();
      } else if (e.key === 'Escape') {
        verwerfenRef.current();
      } else if (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        zurueckRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Anfahrt zwischen zwei Straßen: entlang der Straßen, wenn das Netz dort geladen ist, sonst gerade
  const verbinden = useCallback(
    (a: LL, b: LL) => lader.netz.verbindenPunkte(a, b, lader.netz.fangen(a, 3), lader.netz.fangen(b, 3))?.punkte ?? null,
    [lader],
  );
  // Kacheln zwischen den Straßen im Hintergrund laden, damit die Anfahrt den Straßen folgt (nicht quer über Häuser)
  useEffect(() => {
    if (!einrasten || strassen.length < 2) return;
    const z = new Set<string>();
    for (let i = 1; i < strassen.length; i++) {
      const a = strassen[i - 1].punkte[strassen[i - 1].punkte.length - 1];
      const b = strassen[i].punkte[0];
      const n = Math.max(1, Math.ceil(abstandM(a, b) / 300));
      for (let k = 0; k <= n; k++) z.add(zelleVon(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n));
    }
    const fehlen = [...z].filter((c) => !lader.hat(c));
    if (fehlen.length && fehlen.length <= NETZ_MAX_ZELLEN) void lader.sichern(fehlen);
  }, [strassen, einrasten, lader]);

  const bau = useMemo(
    () => (strassen.length ? tourBauen(strassen, vorlage, verbinden) : null),
    // netzTick: neue Wege geladen → Anfahrt neu verbinden
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [strassen, vorlage, verbinden, netzTick],
  );

  if (import.meta.env.DEV) (window as unknown as { __tourStand?: unknown }).__tourStand = { strassen, bau, vorlage };

  // Zeichnen: Anfahrt (gestrichelt), Straßen mit Nummer am Anfang, die Straße im Entstehen mit ihren Klick-Punkten
  useEffect(() => {
    const g = gruppen.current;
    if (!g) return;
    g.anfahrt.clearLayers();
    g.strassen.clearLayers();
    g.aktiv.clearLayers();
    for (const a of bau?.anfahrten ?? []) {
      L.polyline(a, { color: FARBE.anfahrt, weight: 3, opacity: 0.9, dashArray: '6 8', interactive: false }).addTo(g.anfahrt);
    }
    strassen.forEach((s, i) => {
      const sel = s.key === auswahl;
      L.polyline(s.punkte, { color: sel ? FARBE.gewaehlt : FARBE.strasse, weight: sel ? 8 : 6, opacity: 0.9, interactive: false }).addTo(g.strassen);
      L.marker(s.punkte[0], {
        icon: L.divIcon({ className: 'te-nr-icon', html: `<span class="te-nr${sel ? ' sel' : ''}">${i + 1}</span>`, iconSize: [22, 22], iconAnchor: [11, 11] }),
        interactive: false,
        keyboard: false,
      }).addTo(g.strassen);
    });
    if (teile.length) {
      const linie = linieAus(teile);
      if (linie.length >= 2) L.polyline(linie, { color: FARBE.neu, weight: 6, opacity: 0.95, interactive: false }).addTo(g.aktiv);
      for (const t of teile) {
        L.circleMarker(t.punkt, { radius: 5, color: FARBE.neu, weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(g.aktiv);
      }
    }
  }, [strassen, bau, auswahl, teile]);

  const aendern = (f: (s: BueroStrasse[]) => BueroStrasse[]) => {
    setStrassen(f);
    setDirty(true);
    setFehler(null);
  };
  const tauschen = (i: number, j: number) =>
    aendern((s) => {
      if (j < 0 || j >= s.length) return s;
      const n = s.slice();
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const zeigen = (s: BueroStrasse) => {
    setAuswahl(s.key);
    map.current?.fitBounds(L.latLngBounds(s.punkte), { padding: [40, 40], maxZoom: 18 });
  };

  const max = TOUR_GRATIS_MAX_STRASSEN;
  const bisher = route?.abschnitte?.length ?? 0;
  const zuVieleStrassen = pro === false && max != null && strassen.length > max && (!route || strassen.length > bisher);
  const keineFreieTour = pro === false && !route && aktiveAndere >= FREE_ROUTES;
  const laengeM = strassen.reduce((m, s) => m + streckeM(s.punkte), 0);
  const neuLaenge = teile.length ? streckeM(linieAus(teile)) : 0;

  async function speichern() {
    setFehler(null);
    if (teile.length) {
      setFehler($t('wd.pages.TourEditor.erstDieStrasseFertig'));
      return;
    }
    const f = tourFehler(name, strassen);
    if (f) {
      setFehler(f);
      return;
    }
    const b = tourBauen(strassen, vorlage, verbinden);
    const bf = bauFehler(b);
    if (bf) {
      setFehler(bf);
      return;
    }
    // „quelle“ nimmt der Server-Auslöser nicht mit (er speichert nur name/von/bis). Sie sorgt aber dafür, dass die
    // Straßenliste nie wortgleich mit der alten ist: neue Linie + gleiche Liste hieße für den Server „alte App nimmt neu
    // auf“ und er leerte die Straßen (route_tour_bi) — hier passen Linie und Liste immer zusammen.
    const abschnitte = b.abschnitte.map((a) => ({ name: a.name, von: a.von, bis: a.bis, quelle: 'buero' as const }));
    setSaving(true);
    try {
      const rid = await speichernDb({ name: name.trim(), path: b.path, abschnitte, strassen: strassen.map((s) => ({ nr: s.nr ?? null, orig: s.orig, name: s.name })) });
      setDirty(false);
      nachSpeichern(rid);
    } catch (e) {
      setFehler(fehlerText(e));
    } finally {
      setSaving(false);
    }
  }

  const netzText = !einrasten
    ? $t('wd.pages.TourEditor.einrastenAusPunkteWerden')
    : lader.zustand === 'gestoert'
      ? $t('wd.pages.TourEditor.strassennetzGeradeNichtErreichba')
      : lader.zustand === 'laedt'
        ? $t('wd.pages.TourEditor.strassennetzWirdGeladen')
        : !zoomOk
          ? $t('wd.pages.TourEditor.zumEinrastenAnStrassen')
          : null;

  return (
    <>
      <p className="small" style={{ marginBottom: 4 }}>
        {route ? <Link to={`../strecken/${route.id}`}>{$t('wd.pages.TourEditor.zurueckZurStrassenTour')}</Link> : <Link to="../strecken">{$t('wd.pages.TourEditor.alleFahrten')}</Link>}
      </p>
      <h1 style={{ marginBottom: 4 }}>{route ? $t('wd.pages.TourEditor.strassenTourBearbeiten') : $t('wd.pages.TourEditor.neueStrassenTour')}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {$t('wd.pages.TourEditor.aufDerKarteAn')}<b>{$t('wd.pages.TourEditor.anfang')}</b>{$t('wd.pages.TourEditor.einerStrasseKlickenDann')}<b>{$t('wd.pages.TourEditor.ende')}</b>{$t('wd.pages.TourEditor.dieLinieFolgtDer')}<b>{$t('wd.pages.TourEditor.strasseFertig')}</b>{$t('wd.pages.TourEditor.enterSchliesstSieAb')}
      </p>
      {keineFreieTour && (
        <div className="info-box" role="status">
          {$tj('wd.pages.TourEditor.imGratisPaketIst2', { PRO_HOW })}
        </div>
      )}

      <div className="te-layout">
        <div className="te-karte">
          <div className="te-leiste" role="toolbar" aria-label={$t('wd.pages.TourEditor.strasseZeichnen')}>
            {teile.length ? (
              <>
                <span className="te-status">
                  <b>{$t('wd.pages.TourEditor.strasse')}{strassen.length + 1}</b> · {teile.length === 1 ? $t('wd.pages.TourEditor.anfangGesetztJetztDas') : $t('wd.pages.TourEditor.punkte', { length: teile.length, fmtDistance: fmtDistance(neuLaenge), '#': teile.length })}
                </span>
                <button type="button" className="btn ghost small" onClick={zurueck} title={$t('wd.pages.TourEditor.letztenPunktZurueckRuecktaste')}>
                  <Undo2 className="i" aria-hidden />{$t('wd.pages.TourEditor.zurueck')}
                </button>
                <button type="button" className="btn small" onClick={fertig} disabled={teile.length < 2} title={$t('wd.pages.TourEditor.strasseFertigEnter')}>
                  <Check className="i" aria-hidden />{$t('wd.pages.TourEditor.strasseFertig2')}
                </button>
                <button type="button" className="btn ghost small" onClick={verwerfen} title={$t('wd.pages.TourEditor.dieseStrasseVerwerfenEsc')}>
                  <X className="i" aria-hidden />{$t('wd.pages.TourEditor.verwerfen')}
                </button>
              </>
            ) : (
              <span className="te-status">
                {strassen.length ? $t('wd.pages.TourEditor.klickeAnDenAnfang', { w: strassen.length + 1 }) : $t('wd.pages.TourEditor.klickeAnDenAnfang2')}
              </span>
            )}
            <label className="te-einrasten">
              <input type="checkbox" checked={einrasten} onChange={(e) => setEinrasten(e.target.checked)} />{$t('wd.pages.TourEditor.anStrassenEinrasten')}
            </label>
          </div>
          <div ref={el} className="te-map" role="application" aria-label={$t('wd.pages.TourEditor.karteZumZeichnenDer')} />
          <div className="small muted te-netz" role="status">
            {hinweis ? <span className="te-hinweis">{hinweis}</span> : netzText}
            <span className="te-quelle">{$t('wd.pages.TourEditor.strassenOpenstreetmapMitwirkende')}</span>
          </div>
        </div>

        <aside className="card te-seite">
          <label className="field">
            {$t('wd.pages.TourEditor.nameDerStrassenTour')}
            <input
              value={name}
              maxLength={TOUR_NAME_MAX}
              placeholder={$t('wd.pages.TourEditor.zBOrtskernFrueh')}
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
            />
          </label>
          <div className="te-kopf">
            <b>{strassen.length ? strassenWort(strassen.length) : $t('wd.pages.TourEditor.strassen')}</b>
            {strassen.length > 0 && <span className="muted small">{fmtDistance(laengeM)}{$t('wd.pages.TourEditor.ohneAnfahrt')}</span>}
          </div>
          {strassen.length === 0 ? (
            <p className="muted small">{$t('wd.pages.TourEditor.nochKeineStrasseKlicke')}</p>
          ) : (
            <ol className="te-liste">
              {strassen.map((s, i) => (
                <li
                  key={s.key}
                  className={s.key === auswahl ? 'sel' : undefined}
                  onMouseEnter={() => setAuswahl(s.key)}
                  onMouseLeave={() => setAuswahl((a) => (a === s.key ? null : a))}
                >
                  <button type="button" className="te-nr-knopf" onClick={() => zeigen(s)} title={$t('wd.pages.TourEditor.aufDerKarteZeigen')}>
                    {i + 1}
                  </button>
                  <div className="te-name">
                    <input
                      value={s.name}
                      maxLength={TOUR_NAME_MAX}
                      placeholder={$t('wd.pages.TourEditor.strasse2', { w: i + 1 })}
                      aria-label={$t('wd.pages.TourEditor.nameVonStrasse', { w: i + 1 })}
                      onFocus={() => setAuswahl(s.key)}
                      onChange={(e) => {
                        const v = e.target.value;
                        aendern((x) => x.map((y) => (y.key === s.key ? { ...y, name: v } : y)));
                      }}
                    />
                    <div className="te-unter">
                      <span className="small muted">{fmtDistance(streckeM(s.punkte))}</span>
                      <div className="te-knoepfe">
                    <button type="button" className="btn ghost small" onClick={() => tauschen(i, i - 1)} disabled={i === 0} title={$t('wd.pages.TourEditor.nachVorne')} aria-label={$t('wd.pages.TourEditor.nachVorne')}>
                      <ArrowUp className="i" aria-hidden />
                    </button>
                    <button type="button" className="btn ghost small" onClick={() => tauschen(i, i + 1)} disabled={i === strassen.length - 1} title={$t('wd.pages.TourEditor.nachHinten')} aria-label={$t('wd.pages.TourEditor.nachHinten')}>
                      <ArrowDown className="i" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() => aendern((x) => x.map((y) => (y.key === s.key ? { ...y, punkte: y.punkte.slice().reverse(), orig: null } : y)))}
                      title={$t('wd.pages.TourEditor.fahrtrichtungUmdrehen')}
                      aria-label={$t('wd.pages.TourEditor.fahrtrichtungUmdrehen')}
                    >
                      <ArrowLeftRight className="i" aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn ghost small"
                      style={{ color: 'var(--red)' }}
                      onClick={() => {
                        if (window.confirm($t('wd.pages.TourEditor.ausDerTourEntfernen', { w: s.name.trim() || $t('wd.pages.TourEditor.strasse2', { w: i + 1 }) }))) aendern((x) => x.filter((y) => y.key !== s.key));
                      }}
                      title={$t('wd.pages.TourEditor.entfernen')}
                      aria-label={$t('wd.pages.TourEditor.entfernen')}
                    >
                      <Trash2 className="i" aria-hidden />
                    </button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          {zuVieleStrassen && max != null && (
            <div className="info-box" role="status">
              {tourStrassenGrenzeText(max)} {PRO_HOW}
            </div>
          )}
          {fehler && <div className="error-box">{fehler}</div>}
          <div className="row" style={{ marginTop: 12 }}>
            <button type="button" className="btn" onClick={speichern} disabled={saving || zuVieleStrassen || keineFreieTour || !strassen.length}>
              {saving ? $t('wd.pages.TourEditor.wirdGespeichert') : $t('wd.pages.TourEditor.strassenTourSpeichern')}
            </button>
            <Link className="btn ghost" to={route ? `../strecken/${route.id}` : '../strecken'}>
              {$t('wd.pages.TourEditor.abbrechen')}
            </Link>
          </div>
          <p className="small muted" style={{ marginBottom: 0 }}>
            {route
              ? $t('wd.pages.TourEditor.bisherigeFahrtenUndNachweise')
              : $t('wd.pages.TourEditor.gefahrenWirdDieTour')}
          </p>
        </aside>
      </div>
    </>
  );
}
