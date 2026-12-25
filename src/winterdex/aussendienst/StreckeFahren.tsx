// Fahrt aufzeichnen im Browser — wie „Freie Fahrt“ / „Strecke fahren“ / „Einmal abfahren“ in der App
// (mobile/src/screens/RouteRunScreen.tsx). Gespeichert wird dieselbe route_run-Zeile wie aus der App;
// Länge, Abdeckung und Prüfcode rechnet der Server beim Eingang.
//   …/strecken/frei                     Freie Fahrt (ohne Vorlage)
//   …/strecken/<id>/fahren              Fahrt auf einer gespeicherten Strecke (Abdeckung in %)
//   …/strecken/frei?plan=1&name=…       Strecke einmal abfahren → wird als Vorlage gespeichert (nur Inhaber)
//   …/strecken/frei?plan=1&replace=<id> Linie einer Strecke neu aufnehmen
//   …?weiter=1                          unterbrochene Aufzeichnung fortsetzen/abschließen
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CirclePause, CloudOff, MapPinOff, Play, Square, SunMedium, TriangleAlert } from 'lucide-react';
import { useUnsavedGuard } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtTime, fmtUhrzeit } from '../../lib/format';
import { RouteSketch } from '../RouteSketch';
import { fmtDistance, type LatLng, type Route } from '../routes';
import { weatherLabel } from '../labels';
import type { WeatherSnapshot } from '../types';
import { formToRecord, initialForm } from '../einsatz/amount';
import { useStreumittelAus } from '../einsatz/useStreumittel';
import { startStreumittel } from '../streumittel';
import { isNetworkError, type RunRow } from '../einsatz/backend';
import { useEinsatz } from '../einsatz/context';
import { getPerformerName, newId, setPerformerName } from '../einsatz/data';
import type { FormValues } from '../einsatz/store';
import { Felder } from './Felder';
import { FREE_ROUTES, PRO_HOW, istGratisGrenze } from '../pro';
import { GratisFehler } from '../GratisHinweise';
import { gratisArt } from '../gratisLage';
import { coverage, flatTrack, fmtDur, simplify, thinTrack, type Coverage } from './geo';
import { useRecorder } from './recorder';
import { isIOS } from '../../lib/pwa';
import { deleteActiveRun, offeneAufzeichnung, saveActiveRun, submitRun, type ActiveRun, type RunMode, type RunResult } from './runStore';
// Straßen-Tour: dieselbe Rechnung wie die App (Kopie von mobile/src/lib/strassenTour.ts + geo.ts, tests/tour-gleich prüft)
import type { Track as TourTrack } from './tour/geo';
import {
  STATUS_TEXT,
  abschnitteFuerNachweis,
  durchfahreneStrassen,
  fortschrittText,
  leseMarken,
  leseOhne,
  leseStreuModus,
  ohneBeenden,
  ohneStarten,
  tourAuswerten,
  tourBild,
  tourLiveNeu,
  tourLiveWeiter,
  tourPct,
  tourRechner,
  zusatzAusStreuZeit,
  zusatzEntfernen,
  type OhneMarke,
  type StreuModus,
  type TourAbschnitt,
  type TourBild,
  type TourLive,
  type TourMarke,
  type TourRechner,
} from './tour/strassenTour';
import './tourTexte';
import { $t, $tj, $tDe, $gebiet } from '../../i18n/index.ts';
import { laengeWert } from '../../lib/masse.ts';
import '../../i18n/de/wd-aussendienst.ts';

export function StreckeFahren() {
  const { id } = useParams();
  const [q] = useSearchParams();
  return <Fahren key={`${id ?? 'frei'}?${q.toString()}`} routeId={id ?? null} q={q} />;
}

interface Sess {
  id: string;
  mode: RunMode;
  routeId: string | null;
  routeName: string | null;
  plan: LatLng[] | null;
  planName?: string;
  planNotes?: string;
  replaceRouteId?: string;
  /** Straßen-Tour: Straßen der Vorlage (nur Modus run) */
  abschnitte?: TourAbschnitt[] | null;
}

/** Streu-Schalter (App: RouteRunScreen STREU_FELDER) — die eigene Angabe geht der Automatik vor */
const STREU_FELDER: { m: StreuModus; titel: string }[] = [
  { m: 'auto', get titel() { return $t('wd.aussendienst.StreckeFahren.automatisch'); } },
  { m: 'an', get titel() { return $t('wd.aussendienst.StreckeFahren.jaIchStreue'); } },
  { m: 'aus', get titel() { return $t('wd.aussendienst.StreckeFahren.nurDurchfahren'); } },
];
/** Zeichen je Straßen-Status (wie die Fahrt-Ansicht im Büro, strassenTour.ts STATUS_ZEICHEN) */
const ZEICHEN = { gefahren: '✓', teilweise: '◐', offen: '✗', ausgelassen: '–' } as const;

type Phase = 'loading' | 'old' | 'ready' | 'recording' | 'finish' | 'plansave' | 'done';
type Ask = null | 'stop' | 'empty' | 'discard';

const SAVE_EVERY_MS = 10000;
const COARSE_HINT_MS = 20000; // so lange nur sehr ungenaue Ortung (> ±100 m) → Anleitung „Genauer Standort“

function Fahren({ routeId, q }: { routeId: string | null; q: URLSearchParams }) {
  const { be, userId, orgId, base, owner } = useEinsatz();
  const navigate = useNavigate();
  const list = `${base}/strecken`;

  const [phase, setPhase] = useState<Phase>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sess, setSess] = useState<Sess | null>(null);
  const [old, setOld] = useState<ActiveRun | null>(null);
  const [stoppedAt, setStoppedAt] = useState<string | null>(null);
  // Vorauswahl Streumittel: Splitt, außer der Betrieb hat es ausgeblendet (Team-Seite)
  const streumittelAus = useStreumittelAus();
  const [form, setForm] = useState<FormValues>(() => initialForm(getPerformerName(userId), startStreumittel(streumittelAus)));
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const weatherRef = useRef<WeatherSnapshot | null>(null);
  const [cov, setCov] = useState<Coverage | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [result, setResult] = useState<{ result: RunResult; onDevice: boolean; lengthM: number; tour?: string | null } | null>(null);
  const [savedRouteId, setSavedRouteId] = useState<string | null>(null);
  const ios = useMemo(() => isIOS(), []); // Anleitungen mit den Wegen am iPhone bzw. an Android
  // Straßen-Tour (wie die App): Streu-Schalter, Zeiträume, zusätzliche Straßen, „nicht geräumt“
  const [streuModus, setStreuModus] = useState<StreuModus>('auto');
  const [ohne, setOhne] = useState<OhneMarke[]>([]);
  const [an, setAn] = useState<OhneMarke[]>([]);
  const [marken, setMarken] = useState<TourMarke[]>([]);
  const [ausgelassen, setAusgelassen] = useState<number[]>([]);
  const [vorbelegt, setVorbelegt] = useState(false);
  const [bild, setBild] = useState<TourBild | null>(null);
  const [zusatzFrage, setZusatzFrage] = useState<{ von: number; name: string } | null>(null);

  const rec = useRecorder((lat, lng) => {
    if (weatherRef.current) return;
    void be.weather(lat, lng).then((r) => {
      if (r.weather && !weatherRef.current) {
        weatherRef.current = r.weather;
        setWeather(r.weather);
      }
    });
  });

  // --- Laden: Strecke (Vorlage) + evtl. unterbrochene Aufzeichnung ---------------------------
  const adopt = useCallback(
    (a: ActiveRun, cont: boolean) => {
      setSess({ id: a.id, mode: a.mode, routeId: a.routeId, routeName: a.routeName, plan: a.plan, planName: a.planName, planNotes: a.planNotes, replaceRouteId: a.replaceRouteId, abschnitte: a.abschnitte ?? null });
      // Straßen-Tour: Schalter und Angaben zurück (ältere Sicherungen haben nichts davon)
      const t = a.tour;
      setStreuModus(leseStreuModus(t?.streuModus));
      setOhne(leseOhne(t?.ohne));
      setAn(leseOhne(t?.an));
      setMarken(leseMarken(t?.marken));
      const ag: unknown = t?.ausgelassen;
      setAusgelassen(Array.isArray(ag) ? ag.filter((n): n is number => Number.isInteger(n) && n >= 0) : []);
      setVorbelegt(t?.vorbelegt === true);
      weatherRef.current = a.weather;
      setWeather(a.weather);
      if (a.form) setForm(a.form);
      setPhotos(a.photos);
      const data = { startedAt: a.startedAt, track: a.track, gaps: a.gaps, lengthM: a.lengthM };
      if (a.stoppedAt || !cont) {
        // schon beendet (oder „Jetzt abschließen“): Ende = Stopp bzw. letzte Sicherung
        rec.load(data);
        setStoppedAt(a.stoppedAt ?? a.savedAt);
        setPhase(a.mode === 'plan' ? 'plansave' : 'finish');
      } else {
        rec.resume(data, a.savedAt);
        setPhase('recording');
      }
    },
    [rec],
  );
  const adoptRef = useRef(adopt);
  adoptRef.current = adopt;

  useEffect(() => {
    let alive = true;
    (async () => {
      const active = await offeneAufzeichnung(be, userId);
      if (!alive) return;
      if (!active && q.has('weiter')) return navigate(list, { replace: true }); // inzwischen gespeichert
      if (active && q.has('weiter')) return adoptRef.current(active, q.get('weiter') !== 'ende');
      const planMode = q.has('plan');
      const replace = q.get('replace') ?? undefined;
      let route: Route | null = null;
      const wanted = routeId ?? replace;
      if (wanted) {
        route = await be.getRoute(wanted);
        if (!alive) return;
        if (!route) return setLoadError($t('wd.aussendienst.StreckeFahren.dieseStrassenTourGibt'));
      }
      if (planMode && !owner) return setLoadError($t('wd.aussendienst.StreckeFahren.strassenTourenAnlegenUnd'));
      // Straßen-Tour neu aufnehmen ohne Straßen-Marken nähme ihr die Straßen (Server: route_tour_bi) → nur in der App
      if (planMode && replace && route?.abschnitte?.length)
        return setLoadError($t('wd.aussendienst.StreckeFahren.dieLinieEinerStrassen'));
      setSess({
        id: newId(),
        mode: planMode ? 'plan' : 'run',
        routeId: planMode ? null : routeId,
        routeName: planMode ? null : (route?.name ?? null),
        plan: planMode ? null : (route?.path ?? null),
        planName: planMode ? (replace ? route?.name : q.get('name') ?? undefined) : undefined,
        planNotes: planMode ? (q.get('notes') ?? undefined) : undefined,
        replaceRouteId: planMode ? replace : undefined,
        abschnitte: planMode ? null : (route?.abschnitte ?? null),
      });
      if (active) {
        setOld(active);
        setPhase('old');
      } else setPhase('ready');
    })().catch((e) => {
      if (alive) setLoadError(isNetworkError(e) ? $t('wd.aussendienst.StreckeFahren.keineVerbindungZumServer') : e instanceof Error ? e.message : String(e));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Sicherung der laufenden Aufzeichnung ---------------------------------------------------
  const finishedRef = useRef(false);
  const snap = useRef<() => void>(() => undefined);
  snap.current = () => {
    if (!sess || finishedRef.current || !rec.data.startedAt) return;
    if (phase !== 'recording' && phase !== 'finish' && phase !== 'plansave') return;
    void saveActiveRun({
      userId,
      ...sess,
      startedAt: rec.data.startedAt,
      stoppedAt,
      track: rec.data.track,
      gaps: rec.data.gaps,
      lengthM: rec.data.lengthM,
      weather: weatherRef.current,
      form: phase === 'finish' ? form : null,
      photos: phase === 'finish' ? photos : [],
      ...(sess.mode === 'run' && sess.abschnitte?.length ? { tour: { streuModus, ohne, an, marken, ausgelassen, vorbelegt } } : {}),
    });
  };
  useEffect(() => {
    if (phase !== 'recording') return;
    snap.current();
    // Im Hintergrund ruht die Aufzeichnung (Pause). Dort NICHT weiter sichern: jede Sicherung stempelt eine frische Zeit,
    // und nach einem Neuladen würde die Unterbrechung dann zu kurz (oder gar nicht) im Nachweis stehen (20.11.2026).
    // Die Sicherung beim Verlassen (onHide unten) hält den Stand vom Moment des Verlassens fest.
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') snap.current();
    }, SAVE_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') snap.current();
    };
    const onPageHide = () => snap.current();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      snap.current(); // Seite wird verlassen: letzten Stand sofort sichern
    };
  }, [phase]);
  useEffect(() => {
    if (phase !== 'finish' && phase !== 'plansave') return;
    const t = setTimeout(() => snap.current(), 800);
    return () => clearTimeout(t);
  }, [phase, form, photos, stoppedAt, marken, ausgelassen, vorbelegt, an]);
  // Streu-Schalter sofort sichern (kein Takt nötig — es sind nur Zeitmarken)
  useEffect(() => {
    if (phase === 'recording') snap.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [streuModus]);

  // --- Live-Abdeckung gegen die Vorlage (nur Vorschau, maßgeblich ist der Server) -----------------
  const plan = sess?.plan && sess.plan.length >= 2 ? sess.plan : null;
  // Straßen-Tour (Vorlage mit Straßen): die App-Rechnung hakt jede Straße ab, alles dazwischen ist Anfahrt
  const strassen = sess?.mode === 'run' && plan && sess.abschnitte?.length ? sess.abschnitte : null;
  const rechner = useMemo<TourRechner | null>(() => (plan && strassen ? tourRechner(plan, strassen) : null), [plan, strassen]);
  const mehrereStrassen = (strassen?.length ?? 0) > 1;
  const recRef = useRef(rec);
  recRef.current = rec;
  const spur = () => recRef.current.data.track.filter((s) => s.length) as unknown as TourTrack;
  const sekSeitStart = (ms = Date.now()) => Math.max(0, Math.round((ms - Date.parse(recRef.current.data.startedAt)) / 1000));
  // Live-Stand: je Straße nur die neuen Punkte (tourLiveWeiter) — „3 von 7 Straßen“, „Als Nächstes“, Karte
  const liveRef = useRef<{ R: TourRechner; L: TourLive } | null>(null);
  const tourNachziehen = useCallback((): TourBild | null => {
    if (!rechner) return null;
    const alt = liveRef.current;
    const L = tourLiveWeiter(rechner, alt && alt.R === rechner ? alt.L : tourLiveNeu(rechner), recRef.current.data.track as unknown as TourTrack);
    liveRef.current = { R: rechner, L };
    const b = tourBild(rechner, L);
    setBild((x) => (x && x.schluessel === b.schluessel ? x : b));
    return b;
  }, [rechner]);
  useEffect(() => {
    if (!rechner || (phase !== 'ready' && phase !== 'recording')) return;
    tourNachziehen(); // Bereit: „Als Nächstes“ = erste Straße; Fortsetzen: Stand der Spur
    if (phase !== 'recording') return;
    const t = setInterval(tourNachziehen, 4000);
    return () => clearInterval(t);
  }, [rechner, phase, tourNachziehen]);
  useEffect(() => {
    if (!plan || rechner || (phase !== 'recording' && phase !== 'finish')) return;
    const calc = () => setCov(coverage(plan, rec.data.track));
    calc();
    if (phase !== 'recording') return;
    const t = setInterval(calc, 4000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, phase]);

  // --- Straßen-Tour: Abschluss (wie App RouteRunScreen) ------------------------------------------
  // „Ja, ich streue“ → zusätzliche Straßen aus den Punkten abseits der Tour (einmal; danach stehen sie als Marken in der
  // Sicherung). „Nur durchfahren“ → betroffene Straßen einmal als „nicht geräumt“ vorbelegen — danach entscheidet der Fahrer.
  useEffect(() => {
    if (phase !== 'finish' || !rechner || !rec.data.startedAt) return;
    if (an.length) {
      const neu = zusatzAusStreuZeit(rechner, spur(), an, marken);
      setAn([]);
      if (neu.length) setMarken(leseMarken([...marken, ...neu]));
    }
    if (vorbelegt) return;
    setVorbelegt(true);
    if (!ohne.length) return;
    const d = durchfahreneStrassen(rechner, spur(), ohne);
    if (d.length) setAusgelassen((a) => [...new Set([...a, ...d])].sort((x, y) => x - y));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, rechner]);
  /** Je Straße Status, Zeitraum, Abdeckung; zusätzliche Straßen; Anfahrt — wie der Server es nachrechnet */
  const tourErgebnis = useMemo(
    () => (phase === 'finish' && rechner && rec.data.startedAt ? tourAuswerten(rechner, spur(), rec.data.startedAt, marken, new Set(ausgelassen)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, rechner, marken, ausgelassen, rec.data, rec.points],
  );
  /** Streu-Schalter: nur Zeitmarken (Sekunden ab Start), sofort gesichert */
  const streuWaehlen = (neu: StreuModus) => {
    if (neu === streuModus || phase !== 'recording' || !rec.data.startedAt) return;
    const t = sekSeitStart();
    let o = ohne;
    let a = an;
    if (streuModus === 'an') a = ohneBeenden(a, t);
    if (streuModus === 'aus') o = ohneBeenden(o, t);
    if (neu === 'an') a = ohneStarten(a, t);
    if (neu === 'aus') o = ohneStarten(o, t);
    setAn(a);
    setOhne(o);
    setStreuModus(neu);
  };
  /** „nicht geräumt“ umschalten (z. B. nur durchgefahren) — zählt dann 0 %, steht so im Nachweis */
  const ausgelassenUmschalten = (nr: number) =>
    setAusgelassen((a) => (a.includes(nr) ? a.filter((x) => x !== nr) : [...a, nr].sort((x, y) => x - y)));
  const uhrAb = (sek: number) => fmtUhrzeit(new Date(Date.parse(rec.data.startedAt) + sek * 1000).toISOString());

  useUnsavedGuard(
    phase === 'recording',
    $t('wd.aussendienst.StreckeFahren.dieAufzeichnungLaeuftSeite'),
  );

  // --- Aktionen ---------------------------------------------------------------------------------
  const start = () => {
    rec.start();
    setStoppedAt(null);
    // Straßen-Tour: frisch (Schalter auf Automatisch, keine Marken, Live-Stand von vorn)
    setStreuModus('auto');
    setOhne([]);
    setAn([]);
    setMarken([]);
    setAusgelassen([]);
    setVorbelegt(false);
    liveRef.current = null;
    setPhase('recording');
  };

  /** „Fahrt beenden“: bei einer Straßen-Tour den Stand jetzt (nicht den vom letzten Takt) in der Frage nennen */
  const [stopText, setStopText] = useState('');
  const beendenFragen = () => {
    if (rec.points < 2) return setAsk('empty');
    const tb = rechner ? tourNachziehen() : null;
    if (rechner && tb) {
      // „Nur durchfahren“: diese Straßen nicht als gefahren melden
      const durch = ohne.length ? new Set(durchfahreneStrassen(rechner, spur(), ohne)) : null;
      const durchN = durch ? tb.strassen.filter((x) => x.gefahren && durch.has(x.nr)).length : 0;
      const pct = durch && durchN ? tourPct(tb.strassen.map((x) => (durch.has(x.nr) ? 0 : x.pct)), rechner.strassen.map((x) => x.laengeM)) : tb.pct;
      const offen = tb.strassen.filter((s) => !s.gefahren).map((s) => s.name);
      setStopText(
        $t('wd.aussendienst.StreckeFahren.gefahren', { fortschrittText: fortschrittText(tb.gefahren - durchN, tb.gesamt, pct) }) +
          (durchN ? $t('wd.aussendienst.StreckeFahren.nurDurchgefahrenImNaechsten', { w: durchN === 1 ? $t('wd.aussendienst.StreckeFahren.t1Strasse') : $t('wd.aussendienst.StreckeFahren.strassen', { durchN, '#': durchN }) }) : '') +
          (offen.length && tb.gesamt > 1 ? $t('wd.aussendienst.StreckeFahren.nochNichtGefahren', { join: offen.slice(0, 5).join(', '), w: offen.length > 5 ? ' …' : '' }) : '') +
          $t('wd.aussendienst.StreckeFahren.danachSiehstDuJede'),
      );
    } else setStopText('');
    setAsk('stop');
  };

  const discard = async () => {
    finishedRef.current = true;
    rec.stop();
    await deleteActiveRun(userId);
    navigate(list, { replace: true });
  };

  const savePlan = useCallback(
    async (s: Sess) => {
      setSaving(true);
      setSaveError(null);
      try {
        const path = simplify(flatTrack(rec.data.track), 4);
        if (path.length < 2) throw new Error($t('wd.aussendienst.StreckeFahren.esWurdeKeineStrecke'));
        const existing = s.replaceRouteId ? await be.getRoute(s.replaceRouteId) : null;
        if (s.replaceRouteId && !existing) throw new Error($t('wd.aussendienst.StreckeFahren.dieStrassenTourGibt'));
        if (!existing) {
          // Gratis-Paket: 1 aktive Strecke (wie in der App). Die Aufnahme bleibt in jedem Fall gesichert.
          // Erst zählen, Pro nur fragen, wenn die Grenze sonst überschritten würde: die erste Strecke speichert auch,
          // wenn der Abo-Dienst gerade gestört ist (Tagescheck 26.11.2026, Fund 36 — wie der Server-Auslöser).
          const routes = await be.listRoutes();
          if (routes.filter((r) => r.active && r.id !== s.id).length >= FREE_ROUTES && !(await be.isPro())) {
            throw new Error(
              $t('wd.aussendienst.StreckeFahren.imGratisPaketIst', { PRO_HOW }),
            );
          }
        }
        // Neu aufgenommen: nur die Linie. Alte Straßen sind Stellen auf dem alten Weg und passen nicht mehr dazu.
        if (existing) await be.aendereRoute(existing.id, { path, source: 'recorded', ...(existing.abschnitte?.length ? { abschnitte: null } : {}) });
        else await be.saveRoute({ id: s.id, org_id: orgId, name: s.planName?.trim() || $tDe('wd.aussendienst.StreckeFahren.neueStrassenTour'), notes: s.planNotes?.trim() || null, path, source: 'recorded', property_ids: [], active: true });
        finishedRef.current = true;
        await deleteActiveRun(userId);
        setSavedRouteId(existing?.id ?? s.id);
        setPhase('done');
      } catch (e) {
        setSaveError(
          isNetworkError(e)
            ? $t('wd.aussendienst.StreckeFahren.zumSpeichernEinerStrassen')
            : /row-level security|permission denied/i.test(String((e as Error)?.message))
              ? $t('wd.aussendienst.StreckeFahren.strassenTourenAnlegenUnd')
              : istGratisGrenze(e) // Server-Grenze — Aufnahme bleibt gesichert
                ? $t('wd.aussendienst.StreckeFahren.imGratisPaketIst', { PRO_HOW })
                : e instanceof Error
                ? e.message
                : String(e),
        );
      } finally {
        setSaving(false);
      }
    },
    [be, orgId, rec.data, userId],
  );

  const confirmStop = () => {
    if (!sess) return;
    const stopAt = Date.now();
    setStoppedAt(new Date(stopAt).toISOString());
    // GPS-Loch bis zum Beenden als Unterbrechung — nur bei Fahrten (eine aufgenommene Strecke hat keinen Nachweis)
    rec.stop(sess.mode === 'run' ? stopAt : undefined);
    // Straßen-Tour: laufende Streu-Zeiträume enden mit der Fahrt
    if (rechner) {
      const t = sekSeitStart(stopAt);
      setAn((x) => ohneBeenden(x, t));
      setOhne((x) => ohneBeenden(x, t));
    }
    setAsk(null);
    if (sess.mode === 'plan') {
      setPhase('plansave');
      void savePlan(sess);
    } else {
      setPhase('finish');
      window.scrollTo({ top: 0 });
    }
  };

  const saveRun = async () => {
    if (!sess || saving) return;
    // Ohne aufgezeichnete Strecke gibt es nichts zu belegen: über „Abschließen“ in der Streckenliste kam man bisher
    // auch mit 0 Punkten zum Speichern und bekam einen Prüfcode für eine Fahrt über 0 m (20.11.2026).
    if (rec.data.track.reduce((n, seg) => n + seg.length, 0) < 2) {
      setSaveError($t('wd.aussendienst.StreckeFahren.esWurdeKeineStrecke2'));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const now = new Date().toISOString();
      const row: RunRow = {
        id: sess.id,
        org_id: orgId,
        route_id: sess.routeId,
        started_at: rec.data.startedAt,
        ended_at: stoppedAt ?? now, // Stopp-Zeitpunkt, nicht Speicher-Zeitpunkt
        track: thinTrack(rec.data.track.filter((s) => s.length)),
        gaps: rec.data.gaps,
        gps_mocked: null, // der Browser meldet kein Fake-GPS
        ...formToRecord(form),
        weather: weatherRef.current,
        performed_by: userId,
        created_at: now,
        // Straßen-Tour: Straßenliste wie aus der App (Server rechnet die Straßen-% nach; ohne Spalte → Kurzfassung in der Notiz)
        ...(tourErgebnis ? { abschnitte: abschnitteFuerNachweis(tourErgebnis) } : {}),
      };
      finishedRef.current = true;
      const res = await submitRun(be, { userId, routeName: sess.routeName, row, photos });
      setPerformerName(userId, form.performerName.trim());
      // Die Aufzeichnung ging schon beim Einreihen (submitRun). Nahm das Gerät die Fahrt nicht an, bleibt sie als letzte Sicherung, bis der Server sie hat.
      if (res.result === 'synced' && !res.onDevice) await deleteActiveRun(userId);
      setResult({ ...res, lengthM: rec.data.lengthM, tour: tourErgebnis ? fortschrittText(tourErgebnis.gefahren, tourErgebnis.gesamt, tourErgebnis.pct) : null });
      setPhase('done');
      window.scrollTo({ top: 0 });
    } catch (e) {
      finishedRef.current = false;
      setSaveError($t('wd.aussendienst.StreckeFahren.dieFahrtBleibtGesichert', { w: e instanceof Error ? e.message : String(e) }));
    } finally {
      setSaving(false);
    }
  };

  // --- Anzeige ----------------------------------------------------------------------------------
  // Straßen-Tour: rot = offene Stücke angefangener Straßen (bzw. ganze „nicht geräumt“-Straßen im Abschluss)
  const tourMissed = rechner ? (tourErgebnis?.missed ?? bild?.missed ?? null) : null;
  const sketch = useMemo(
    () => (
      <div className="sr-map">
        <RouteSketch
          plan={plan}
          track={rec.data.track}
          missed={rechner ? (tourMissed?.length ? tourMissed : null) : cov && cov.pct > 0 ? cov.missed : null}
          label={rechner ? $t('wd.aussendienst.StreckeFahren.gefahreneStrassenTour') : $t('wd.aussendienst.StreckeFahren.gefahreneStrecke')}
          mapLink={phase !== 'recording'}
        />
      </div>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, phase === 'recording' ? Math.floor(Date.now() / 3000) : rec.points, cov, phase, tourMissed],
  );

  const back = (
    <Link to={list} className="ez-back">
      <ArrowLeft className="i" aria-hidden />{$t('wd.aussendienst.StreckeFahren.fahrten')}
    </Link>
  );
  if (loadError) {
    return (
      <div className="ez">
        {back}
        <div className="error-box">{loadError}</div>
      </div>
    );
  }
  if (phase === 'loading' || !sess) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }

  const isPlan = sess.mode === 'plan';
  const title = isPlan ? $t('wd.aussendienst.StreckeFahren.neueStrassenTour2', { w: sess.planName?.trim() || $tDe('wd.aussendienst.StreckeFahren.neueStrassenTour') }) : (sess.routeName ?? $t('wd.aussendienst.StreckeFahren.freieFahrt'));

  if (phase === 'old' && old) {
    return (
      <div className="ez">
        {back}
        <h1>{$t('wd.aussendienst.StreckeFahren.unterbrocheneAufzeichnung')}</h1>
        <div className="card">
          <p style={{ marginTop: 0 }}>
            {$t('wd.aussendienst.StreckeFahren.aufDiesemGeraetLiegt')}{old.stoppedAt ? $t('wd.aussendienst.StreckeFahren.nichtGespeicherteFahrt') : $t('wd.aussendienst.StreckeFahren.unterbrocheneAufzeichnung2')}:
            <br />
            <b>
              {old.mode === 'plan' ? $t('wd.aussendienst.StreckeFahren.neueStrassenTour2', { w: old.planName ?? '' }) : (old.routeName ?? $t('wd.aussendienst.StreckeFahren.freieFahrt'))}{$tj('wd.aussendienst.StreckeFahren.beginn', { fmtTime: fmtTime(old.startedAt), w: ' ', fmtDistance: fmtDistance(old.lengthM) })}
            </b>
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => adopt(old, true)}>
              {$t('wd.aussendienst.StreckeFahren.dieAlteFortsetzen')}
            </button>
            <button type="button" className="btn ghost ez-big" onClick={() => setAsk('discard')}>
              {$t('wd.aussendienst.StreckeFahren.alteVerwerfenNeuStarten')}
            </button>
            <Link to={list} className="btn ghost ez-big">
              {$t('wd.aussendienst.StreckeFahren.abbrechen')}
            </Link>
          </div>
        </div>
        {/* Ein Fehlgriff hätte eine ganze, noch nicht gesendete Fahrt gelöscht → erst nachfragen */}
        {ask === 'discard' && (
          <DiscardDialog
            onClose={() => setAsk(null)}
            onDiscard={() => {
              setAsk(null);
              void deleteActiveRun(userId);
              setOld(null);
              setPhase('ready');
            }}
          />
        )}
      </div>
    );
  }

  if (phase === 'done') {
    const rejected = result && typeof result.result === 'object' ? result.result.rejected : null;
    const queued = !!result && result.result !== 'synced';
    return (
      <div className="ez ez-done">
        <div className={`ez-done-icon${queued ? ' wait' : ''}`} aria-hidden>
          {queued ? <CloudOff /> : <Check />}
        </div>
        <h1>{isPlan ? $t('wd.aussendienst.StreckeFahren.strassenTourGespeichert') : queued ? $t('wd.aussendienst.StreckeFahren.aufDemGeraetGesichert') : $t('wd.aussendienst.StreckeFahren.fahrtGesichert')}</h1>
        <p className="muted">{title}</p>
        {isPlan ? (
          <p>{$t('wd.aussendienst.StreckeFahren.dieStrassenTourIst')}</p>
        ) : rejected && gratisArt(rejected) ? (
          // Gratis nach Ablauf von Pro: Strecke wählen/tauschen bzw. Pro statt des rohen Server-Texts
          <div style={{ textAlign: 'left' }}>
            <GratisFehler
              art={gratisArt(rejected) ?? 'auswahl_strecken'}
              zielId={sess?.routeId ?? null}
              aboUrl={`${base}/abo`}
              zusatz={$t('wd.aussendienst.StreckeFahren.dieFahrtIstAuf')}
            />
          </div>
        ) : rejected ? (
          <div className="error-box" style={{ textAlign: 'left' }}>
            <TriangleAlert className="i" aria-hidden />{$tj('wd.aussendienst.StreckeFahren.vomServerNichtAngenommen', { rejected })}
            <br />
            {$t('wd.aussendienst.StreckeFahren.dieFahrtIstAuf2')}
          </div>
        ) : queued ? (
          <div className="info-box" style={{ textAlign: 'left' }}>
            {result?.onDevice
              ? $t('wd.aussendienst.StreckeFahren.geradeKeineVerbindungDie')
              : $t('wd.aussendienst.StreckeFahren.geradeKeineVerbindungUnd')}
          </div>
        ) : (
          <p>
            {fmtDistance(result?.lengthM)}
            {result?.tour ? $t('wd.aussendienst.StreckeFahren.gefahren2', { tour: result.tour }) : cov ? $t('wd.aussendienst.StreckeFahren.derStrecke', { replace: String(cov.pct).replace('.', ',') }) : ''}{$t('wd.aussendienst.StreckeFahren.pruefcodeVergeben')}
          </p>
        )}
        <div className="ez-actions">
          {isPlan && savedRouteId && (
            <Link to={`${list}/${savedRouteId}`} className="btn ez-big">
              {$t('wd.aussendienst.StreckeFahren.zurStrassenTour')}
            </Link>
          )}
          <Link to={list} className={`btn ez-big${isPlan ? ' ghost' : ''}`}>
            {$t('wd.aussendienst.StreckeFahren.fertig')}
          </Link>
        </div>
      </div>
    );
  }

  const elapsed = rec.data.startedAt ? (stoppedAt ? Date.parse(stoppedAt) : Date.now()) - Date.parse(rec.data.startedAt) : 0;
  const stats = (
    <div className="sr-stats">
      <div className="sr-stat">
        <b>{fmtDistance(rec.data.lengthM)}</b>
        <span>{$t('wd.aussendienst.StreckeFahren.strecke')}</span>
      </div>
      <div className="sr-stat">
        <b>{fmtDur(elapsed)}</b>
        <span>{$t('wd.aussendienst.StreckeFahren.zeit')}</span>
      </div>
      {rechner ? (
        <div className="sr-stat">
          <b>
            {tourErgebnis ? `${tourErgebnis.gefahren}/${tourErgebnis.gesamt}` : bild ? `${bild.gefahren}/${bild.gesamt}` : `0/${strassen?.length ?? 0}`}
          </b>
          <span>{$t('wd.aussendienst.StreckeFahren.strassenGefahren')}</span>
        </div>
      ) : (
        plan && (
          <div className="sr-stat">
            <b>{cov ? `${String(cov.pct).replace('.', ',')} %` : '—'}</b>
            <span>{$t('wd.aussendienst.StreckeFahren.abgedeckt')}</span>
          </div>
        )
      )}
    </div>
  );
  // Straßen-Tour: wo bin ich, was kommt als Nächstes (Bildschirmleser sagt es bei Änderung an)
  const strassenName = (nr: number) => strassen?.[nr]?.name ?? $t('wd.aussendienst.StreckeFahren.strasse', { w: nr + 1 });
  const naechsteZeile =
    mehrereStrassen && bild && phase !== 'finish'
      ? [
          bild.jetzt != null ? $t('wd.aussendienst.StreckeFahren.jetzt', { strassenName: strassenName(bild.jetzt) }) : null,
          bild.naechste != null
            ? $t('wd.aussendienst.StreckeFahren.alsNaechstes', { strassenName: strassenName(bild.naechste) })
            : bild.gefahren === bild.gesamt
              ? ohne.length
                ? $t('wd.aussendienst.StreckeFahren.alleStrassenBefahren')
                : $t('wd.aussendienst.StreckeFahren.alleStrassenGefahren')
              : null,
        ]
          .filter(Boolean)
          .join('  ·  ')
      : '';
  const naechste = naechsteZeile ? (
    <p className="sr-naechste" aria-live="polite">
      {naechsteZeile}
    </p>
  ) : null;
  // Streu-Schalter (App: „immer live“, fest über „Tour beenden“) — ersetzt beim Fahren „▶ Straße starten / ■ Straße fertig“
  const offenSeit = (o: OhneMarke[]) => (o.length && o[o.length - 1].bis == null ? o[o.length - 1].von : null);
  const streuSchalter = rechner ? (
    <div className="sr-streu">
      <p className="sr-streu-frage" id="sr-streu-frage">
        {$t('wd.aussendienst.StreckeFahren.streustOderRaeumstDu')}
      </p>
      <div className="sr-streu-felder" role="radiogroup" aria-labelledby="sr-streu-frage">
        {STREU_FELDER.map((x) => (
          <button
            key={x.m}
            type="button"
            role="radio"
            aria-checked={streuModus === x.m}
            className={`ez-chip${streuModus === x.m ? ` on ${x.m === 'aus' ? 'amber' : x.m === 'an' ? 'green' : ''}` : ''}`}
            onClick={() => streuWaehlen(x.m)}
          >
            {x.titel}
          </button>
        ))}
      </div>
      <p className="sr-streu-satz" aria-live="polite">
        {streuModus === 'aus'
          ? $t('wd.aussendienst.StreckeFahren.durchfahrenStrassenDerStrassen', { w: offenSeit(ohne) != null ? $t('wd.aussendienst.StreckeFahren.seitUhrNur', { uhrAb: uhrAb(offenSeit(ohne)!) }) : $t('wd.aussendienst.StreckeFahren.nur') })
          : streuModus === 'an'
            ? $t('wd.aussendienst.StreckeFahren.zaehltAuchAbseitsDer', { w: offenSeit(an) != null ? $t('wd.aussendienst.StreckeFahren.seitUhrAlles', { uhrAb: uhrAb(offenSeit(an)!) }) : $t('wd.aussendienst.StreckeFahren.alles') })
            : $t('wd.aussendienst.StreckeFahren.dieAppHaktDie')}
      </p>
    </div>
  ) : null;
  const g = rec.gps;
  const gpsLine =
    g.state === 'ok'
      ? { tone: '', dot: 'green', text: $t('wd.aussendienst.StreckeFahren.gpsGutM', { acc: laengeWert(g.acc) }) }
      : g.state === 'weak'
        ? { tone: 'warn', dot: 'amber', text: $t('wd.aussendienst.StreckeFahren.gpsSchwachMUngenaue', { acc: laengeWert(g.acc) }) }
        : g.state === 'lost'
          ? {
              tone: 'bad',
              dot: 'red',
              text: $t('wd.aussendienst.StreckeFahren.keinGpsSignalSeit', { round: Math.round((Date.now() - g.since) / 1000), w: phase === 'recording' ? $t('wd.aussendienst.StreckeFahren.ab45SSteht') : '' }),
            }
          : g.state === 'denied'
            ? { tone: 'bad', dot: 'red', text: $t('wd.aussendienst.StreckeFahren.standortNichtErlaubtBitte') }
            : g.state === 'unsupported'
              ? { tone: 'bad', dot: 'red', text: $t('wd.aussendienst.StreckeFahren.dieserBrowserKannKeinen') }
              : { tone: '', dot: 'amber', text: $t('wd.aussendienst.StreckeFahren.warteAufGpsSignal') };
  // „07:38–07:42“; liegt beides in derselben Minute, nur „07:38“ (nicht „07:38–07:38“)
  const spanne = (a: string, b: string) => {
    const [von, bis] = [fmtUhrzeit(a), fmtUhrzeit(b)];
    return von === bis ? von : `${von}–${bis}`;
  };
  // Pause (Seite verlassen/gesperrt) oder GPS-Loch über 45 s — beides steht so im Nachweis (wie in der App), seit
  // 12/2026 mit Grund (ältere, auf dem Gerät gesicherte Aufzeichnungen ohne Grund: wie bisher „Pause oder kein GPS“)
  const gapsN = rec.data.gaps.length;
  const mitGrund = rec.data.gaps.some((g) => g[2]);
  const gapText = rec.data.gaps
    .map(([a, b, grund]) => `${spanne(a, b)}${grund === 'hidden' ? $t('wd.aussendienst.StreckeFahren.bildschirmAusOderAndere') : grund === 'gps' ? $t('wd.aussendienst.StreckeFahren.keinGps') : ''}`)
    .join(', ');
  const gapLine = $t('wd.aussendienst.StreckeFahren.derAufzeichnungWirdIm', { w: gapsN === 1 ? $t('wd.aussendienst.StreckeFahren.t1Unterbrechung') : $t('wd.aussendienst.StreckeFahren.unterbrechungen', { gapsN, '#': gapsN }), w2: mitGrund ? '' : $t('wd.aussendienst.StreckeFahren.pauseOderKeinGps'), gapText });

  if (phase === 'finish') {
    return (
      <div className="ez">
        <h1>{$t('wd.aussendienst.StreckeFahren.fahrtAbschliessen')}</h1>
        <p className="muted" style={{ marginTop: -6 }}>
          {title} · {fmtUhrzeit(rec.data.startedAt)}–{fmtTime(stoppedAt)}
          {weather && weatherLabel(weather) !== '—' ? ` · ${weatherLabel(weather)}` : ''}
        </p>
        {sketch}
        {stats}
        {plan && <p className="muted small">{rechner ? $t('wd.aussendienst.StreckeFahren.beimUebertragenRechnetDer') : $t('wd.aussendienst.StreckeFahren.dieAbdeckungWirdBeim')}</p>}
        {rec.data.gaps.length > 0 && <p className="ez-warn small">{gapLine}</p>}
        {/* Straßen-Tour: jede Straße mit Uhrzeit bzw. „nicht gefahren“ — so steht es im Nachweis; „nicht geräumt“ für nur Durchgefahrenes */}
        {tourErgebnis && (tourErgebnis.gesamt > 1 || tourErgebnis.zusatz.length > 0) && (
          <div className="card sr-tour">
            <b>{fortschrittText(tourErgebnis.gefahren, tourErgebnis.gesamt, tourErgebnis.pct)}</b>
            <ul className="sr-strassen">
              {tourErgebnis.strassen.map((s) => {
                const aus = ausgelassen.includes(s.nr);
                return (
                  <li key={`s${s.nr}`} className={`sr-strasse ${s.status}`}>
                    <span className="sr-strasse-zeichen" aria-hidden>
                      {ZEICHEN[s.status]}
                    </span>
                    <span className="sr-strasse-text">
                      <b>{s.name}</b>
                      <span>
                        {s.beginn && s.ende && !aus ? $t('wd.aussendienst.StreckeFahren.uhr', { spanne: spanne(s.beginn, s.ende) }) : ''}
                        {STATUS_TEXT[s.status]}
                        {s.status === 'teilweise' ? ` (${s.pct.toLocaleString($gebiet('de-DE'))} %)` : ''}
                      </span>
                    </span>
                    {/* nur befahrene Straßen: eine nicht gefahrene bleibt „nicht gefahren“ (wie die App, Prüfbericht Punkt 8) */}
                    {s.status !== 'offen' && (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={aus}
                        aria-label={$t('wd.aussendienst.StreckeFahren.nichtGeraeumt2', { name: s.name })}
                        className={`ez-chip${aus ? ' on' : ''}`}
                        onClick={() => ausgelassenUmschalten(s.nr)}
                      >
                        {$t('wd.aussendienst.StreckeFahren.nichtGeraeumt')}
                      </button>
                    )}
                  </li>
                );
              })}
              {tourErgebnis.zusatz.map((z, i) => (
                <li key={`z${i}`} className="sr-strasse zusatz">
                  <span className="sr-strasse-zeichen" aria-hidden>
                    +
                  </span>
                  <span className="sr-strasse-text">
                    <b>{z.name}</b>
                    <span>{$t('wd.aussendienst.StreckeFahren.uhrZusaetzlich', { spanne: spanne(z.beginn, z.ende), fmtDistance: fmtDistance(z.m) })}</span>
                  </span>
                  <button
                    type="button"
                    className="ez-chip"
                    aria-label={$t('wd.aussendienst.StreckeFahren.entfernen2', { name: z.name })}
                    onClick={() => setZusatzFrage({ von: tourErgebnis.zusatzMarke[i], name: z.name })}
                  >
                    {$t('wd.aussendienst.StreckeFahren.entfernen')}
                  </button>
                </li>
              ))}
            </ul>
            {tourErgebnis.anfahrt.length > 0 && (
              <p className="muted small">
                {$t('wd.aussendienst.StreckeFahren.anfahrtZaehltNichtIn', { fmtDistance: fmtDistance(tourErgebnis.anfahrtM), w: tourErgebnis.anfahrt.length === 1 ? $t('wd.aussendienst.StreckeFahren.t1Stueck') : $t('wd.aussendienst.StreckeFahren.stuecken', { length: tourErgebnis.anfahrt.length, '#': tourErgebnis.anfahrt.length }) })}
              </p>
            )}
            <p className="muted small">
              {ohne.length
                ? $t('wd.aussendienst.StreckeFahren.strassenDieDuMit')
                : $t('wd.aussendienst.StreckeFahren.nurDurchgefahrenNichtGeraeumt')}
            </p>
          </div>
        )}
        <Felder form={form} photos={photos} onForm={setForm} onPhotos={setPhotos} onBusy={setPhotoBusy} />
        {saveError && <div className="error-box">{$t('wd.aussendienst.StreckeFahren.fahrtNichtGespeichert')}{saveError}</div>}
        <button type="button" className="btn ez-save" onClick={() => void saveRun()} disabled={saving || photoBusy}>
          <Check className="i" aria-hidden /> {saving ? $t('wd.aussendienst.StreckeFahren.speichern') : rechner ? $t('wd.aussendienst.StreckeFahren.tourSpeichern') : $t('wd.aussendienst.StreckeFahren.fahrtSpeichern')}
        </button>
        {zusatzFrage && (
          <Modal title={$t('wd.aussendienst.StreckeFahren.zusaetzlicheStrasseEntfernen')} onClose={() => setZusatzFrage(null)} dirty={false}>
            <p>{$tj('wd.aussendienst.StreckeFahren.stehtDannNichtIm', { name: zusatzFrage.name })}</p>
            <div className="ez-actions">
              <button type="button" className="btn ghost ez-big" onClick={() => setZusatzFrage(null)}>
                {$t('wd.aussendienst.StreckeFahren.abbrechen')}
              </button>
              <button
                type="button"
                className="btn ez-big ez-danger"
                onClick={() => {
                  setMarken((m) => zusatzEntfernen(m, zusatzFrage.von));
                  setZusatzFrage(null);
                }}
              >
                {$t('wd.aussendienst.StreckeFahren.entfernen3')}
              </button>
            </div>
          </Modal>
        )}
        <p className="muted small">
          {$t('wd.aussendienst.StreckeFahren.hinweisFahrtenSindNach')}
        </p>
        <button type="button" className="btn ghost small" onClick={() => setAsk('discard')}>
          {$t('wd.aussendienst.StreckeFahren.aufzeichnungVerwerfen')}
        </button>
        {ask === 'discard' && <DiscardDialog onClose={() => setAsk(null)} onDiscard={() => void discard()} />}
      </div>
    );
  }

  if (phase === 'plansave') {
    return (
      <div className="ez">
        <h1>{title}</h1>
        {sketch}
        {stats}
        {saveError && <div className="error-box">{$t('wd.aussendienst.StreckeFahren.strassenTourNichtGespeichert')}{saveError}</div>}
        <button type="button" className="btn ez-save" onClick={() => void savePlan(sess)} disabled={saving}>
          <Check className="i" aria-hidden /> {saving ? $t('wd.aussendienst.StreckeFahren.speichern') : $t('wd.aussendienst.StreckeFahren.strassenTourSpeichern')}
        </button>
        <button type="button" className="btn ghost small" onClick={() => setAsk('discard')}>
          {$t('wd.aussendienst.StreckeFahren.aufzeichnungVerwerfen')}
        </button>
        {ask === 'discard' && <DiscardDialog onClose={() => setAsk(null)} onDiscard={() => void discard()} />}
      </div>
    );
  }

  // bereit / Aufzeichnung läuft
  const recording = phase === 'recording';
  const status = (
    <div className={`sr-status ${gpsLine.tone}`} role="status">
      <span className={`ez-dot ${gpsLine.dot}${recording && g.state === 'ok' ? ' pulse' : ''}`} aria-hidden />
      <p>{gpsLine.text}</p>
    </div>
  );
  // „Genauer Standort“ aus (iPhone) bzw. nur WLAN-/Mobilfunk-Ortung: Mit ±1–3 km kommt kein einziger Punkt durch
  // (Grenze ±35 m) — nach 20 s dieselbe Anleitung wie beim Einsatz erfassen, auch schon vor dem Start.
  const coarse = g.state === 'weak' && g.acc > 100 && Date.now() - g.since > COARSE_HINT_MS && (
    <div className="sr-alert" role="alert">
      <b>
        <MapPinOff className="i" aria-hidden />{$tj('wd.aussendienst.StreckeFahren.ortungSehrUngenauM', { acc: laengeWert(g.acc) })}
      </b>
      <p>
        {ios
          ? $t('wd.aussendienst.StreckeFahren.meistIstGenauerStandort')
          : $t('wd.aussendienst.StreckeFahren.meistIstDieGenaue')}{' '}
        {$t('wd.aussendienst.StreckeFahren.unterFreiemHimmelKommt')}
      </p>
    </div>
  );
  const dialogs = (
    <>
      {ask === 'stop' && (
        <Modal title={isPlan ? $t('wd.aussendienst.StreckeFahren.strassenTourFertigAbgefahren') : rechner ? $t('wd.aussendienst.StreckeFahren.strassenTourBeenden') : $t('wd.aussendienst.StreckeFahren.fahrtBeenden')} onClose={() => setAsk(null)} dirty={false}>
          <p style={{ whiteSpace: 'pre-line' }}>
            {rechner && stopText
              ? stopText
              : plan && cov
              ? $t('wd.aussendienst.StreckeFahren.derStreckeAbgedeckt', { replace: String(cov.pct).replace('.', ','), w: cov.missed.length ? $t('wd.aussendienst.StreckeFahren.nochNichtBefahrenRot', { length: cov.missed.length, w: cov.missed.length === 1 ? $t('wd.aussendienst.StreckeFahren.abschnitt') : $t('wd.aussendienst.StreckeFahren.abschnitte', { '#': cov.missed.length }) }) : '.' })
              : $t('wd.aussendienst.StreckeFahren.aufgezeichnet', { fmtDistance: fmtDistance(rec.data.lengthM), w: isPlan ? '' : $t('wd.aussendienst.StreckeFahren.danachTraegstDuMassnahme') })}
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ghost ez-big" onClick={() => setAsk(null)}>
              {$t('wd.aussendienst.StreckeFahren.weiterFahren')}
            </button>
            <button type="button" className="btn ez-big" onClick={confirmStop}>
              {isPlan ? $t('wd.aussendienst.StreckeFahren.jaStrassenTourSpeichern') : $t('wd.aussendienst.StreckeFahren.jaBeenden')}
            </button>
          </div>
        </Modal>
      )}
      {ask === 'empty' && (
        <Modal title={$t('wd.aussendienst.StreckeFahren.nochKeineStreckeAufgezeichnet')} onClose={() => setAsk(null)} dirty={false}>
          <p>{$t('wd.aussendienst.StreckeFahren.bisherWurdeKeineBewegung')}</p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => setAsk(null)}>
              {$t('wd.aussendienst.StreckeFahren.weiterAufzeichnen')}
            </button>
            <button type="button" className="btn ghost ez-big" onClick={() => void discard()}>
              {$t('wd.aussendienst.StreckeFahren.verwerfen')}
            </button>
          </div>
        </Modal>
      )}
      {ask === 'discard' && <DiscardDialog onClose={() => setAsk(null)} onDiscard={() => void discard()} />}
    </>
  );

  if (recording) {
    // Zurück nach einer Pause (Handy gesperrt, andere App, Seite neu geladen): deutlich sagen, dass und wie lange
    // nichts aufgezeichnet wurde — bleibt stehen, bis „Verstanden“ (der Tipp holt gleich die Wachhalte-Sperre zurück).
    const p = rec.pause;
    const pauseHinweis = p && (
      <div className="sr-alert sr-pause" role="alert">
        <b>
          <CirclePause className="i" aria-hidden />{$tj('wd.aussendienst.StreckeFahren.aufzeichnungWarUnterbrochen', { fmtDur: fmtDur(Date.parse(p.bis) - Date.parse(p.von)) })}
        </b>
        <p>
          {$tj('wd.aussendienst.StreckeFahren.uhrBildschirmAusOder', { spanne: spanne(p.von, p.bis) })}
        </p>
        <p>
          {plan ? $t('wd.aussendienst.StreckeFahren.rotMarkierteAbschnitteZaehlen') : ''}{$t('wd.aussendienst.StreckeFahren.bitteWaehrendDerFahrt')}
        </p>
        <button type="button" className="btn ez-big" onClick={rec.pauseGesehen}>
          {$t('wd.aussendienst.StreckeFahren.verstanden')}
        </button>
      </div>
    );
    // Fahrt-Ansicht (Handy in der Halterung): Kennzahlen oben, Skizze in der Höhe begrenzt, GPS-Status und
    // „Fahrt beenden“ in einer festen Leiste unten — hochkant auch unter Safaris Leisten, quer zweispaltig (index.css).
    return (
      <div className="ez sr-rec">
        <div className="sr-rec-head">
          <h1>{title}</h1>
          <p className="muted">{$t('wd.aussendienst.StreckeFahren.aufzeichnungLaeuftSeit')}{fmtTime(rec.data.startedAt)}</p>
          {rec.awake === true && (
            <p className="sr-wach">
              <SunMedium className="i" aria-hidden />{$t('wd.aussendienst.StreckeFahren.bildschirmBleibtWaehrendDer')}
            </p>
          )}
        </div>
        <div className="sr-rec-map">{sketch}</div>
        <div className="sr-rec-side">
          {pauseHinweis}
          {stats}
          {naechste}
          {rec.awake === false && (
            <div className="sr-alert" role="alert">
              <b>
                <SunMedium className="i" aria-hidden />{$t('wd.aussendienst.StreckeFahren.bildschirmBleibtNichtVon')}
              </b>
              <p>
                {ios
                  ? $t('wd.aussendienst.StreckeFahren.bitteFuerDieFahrt')
                  : $t('wd.aussendienst.StreckeFahren.bitteFuerDieFahrt2')}{' '}
                {$t('wd.aussendienst.StreckeFahren.gehtDerBildschirmAus')}
              </p>
              <button type="button" className="btn ghost small" onClick={() => void rec.keepAwake()}>
                {$t('wd.aussendienst.StreckeFahren.erneutVersuchen')}
              </button>
            </div>
          )}
          {coarse}
          {gapsN > 0 && <p className="ez-warn small sr-gaps">{gapLine}</p>}
          <div className="sr-dock">
            {status}
            {streuSchalter}
            <button type="button" className="btn ez-big sr-stop" onClick={beendenFragen}>
              <Square className="i" aria-hidden /> {isPlan ? $t('wd.aussendienst.StreckeFahren.tourFertig') : rechner ? $t('wd.aussendienst.StreckeFahren.tourBeenden') : $t('wd.aussendienst.StreckeFahren.fahrtBeenden2')}
            </button>
          </div>
          <button type="button" className="btn ghost small sr-discard" onClick={() => setAsk('discard')}>
            {$t('wd.aussendienst.StreckeFahren.aufzeichnungVerwerfen')}
          </button>
          <p className="muted small sr-hint">
            {$t('wd.aussendienst.StreckeFahren.seiteOffenUndBildschirm')}
            {rec.awake === true &&
              ios &&
              $t('wd.aussendienst.StreckeFahren.gehtDerBildschirmTrotzdem')}
          </p>
        </div>
        {dialogs}
      </div>
    );
  }

  return (
    <div className="ez">
      {back}
      <h1>{title}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.aussendienst.StreckeFahren.bereit')}
      </p>
      {stats}
      {naechste}
      {sketch}
      {status}
      {coarse}
      {g.state !== 'ok' && !coarse && g.state !== 'denied' && g.state !== 'unsupported' && (
        <p className="muted small">
          {$t('wd.aussendienst.StreckeFahren.nochKeineGenauePosition')}
        </p>
      )}
      <p className="muted">
        {isPlan
          ? $t('wd.aussendienst.StreckeFahren.fahreDieTourEinmal')
          : rechner
            ? $t('wd.aussendienst.StreckeFahren.tippeAufStartSobald')
            : $t('wd.aussendienst.StreckeFahren.tippeAufStartSobald2')}
      </p>
      <button type="button" className="btn ez-save" onClick={start} disabled={g.state === 'denied' || g.state === 'unsupported'}>
        <Play className="i" aria-hidden />{$t('wd.aussendienst.StreckeFahren.start')}
      </button>
      <p className="muted small">
        {$t('wd.aussendienst.StreckeFahren.wichtigImBrowserWaehrend')}
      </p>
      {dialogs}
    </div>
  );
}

function DiscardDialog({ onClose, onDiscard }: { onClose: () => void; onDiscard: () => void }) {
  return (
    <Modal title={$t('wd.aussendienst.StreckeFahren.aufzeichnungVerwerfen2')} onClose={onClose} dirty={false}>
      <p>{$t('wd.aussendienst.StreckeFahren.dieBisherGefahreneStrecke')}</p>
      <div className="ez-actions">
        <button type="button" className="btn ghost ez-big" onClick={onClose}>
          {$t('wd.aussendienst.StreckeFahren.abbrechen')}
        </button>
        <button type="button" className="btn ez-big ez-danger" onClick={onDiscard}>
          {$t('wd.aussendienst.StreckeFahren.verwerfen')}
        </button>
      </div>
    </Modal>
  );
}
