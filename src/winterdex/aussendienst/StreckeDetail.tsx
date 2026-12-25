// Eine gespeicherte Strecke im Außendienst — wie RouteDetailScreen/RouteFormScreen der App:
// Karte, „Strecke fahren“, letzte Fahrten; Inhaber: umbenennen, Linie neu aufnehmen, pausieren/aktivieren.
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Play } from 'lucide-react';
import { LoadGuard, useAsync } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDateTime } from '../../lib/format';
import { FahrtAnsicht } from '../FahrtAnsicht';
import { useStrassenNachladen } from '../strassenNachladen';
import { fmtDistance, fmtPct, type Route } from '../routes';
import { heuteTeilText, strassenWort, tourenHeute, tourHeuteGefahrenText } from '../strassenTour';
import { StrassenHinweis, useHeute } from '../StrassenHinweis';
import { ACTION_LABELS } from '../types';
import { isToday } from '../einsatz/amount';
import { isNetworkError } from '../einsatz/backend';
import { geaendertSeit } from '../../lib/nurGeaendert';
import { useEinsatz } from '../einsatz/context';
import { fmtDur } from './geo';
import { FREE_ROUTES, FREE_ROUTES_TEXT } from './Strecken';
import { ProUnklarError, istGratisGrenze } from '../pro';
import { useOrgOptional } from '../../components/OrgContext';
import { betriebsZone } from '../nachweisZeit';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

export function StreckeDetail() {
  const { id = '' } = useParams();
  const { be, base, owner } = useEinsatz();
  // Uhrzeiten der letzten Fahrt in der Zone des Betriebs (wie Nachweis/PDF), nie in der des Geräts
  const tz = betriebsZone(useOrgOptional()?.data?.org);
  const navigate = useNavigate();
  const list = `${base}/strecken`;
  const state = useAsync(async () => {
    const [route, runs] = await Promise.all([be.getRoute(id), be.listRouteRuns(id, 20)]);
    return { route, runs };
  }, [be, id]);
  useHeute();
  // Letzte gültige Fahrt mit Spur, Uhrzeiten und Straßenverlauf über der Vorlage (wie Dashboard-Strecke/Fahrt-Detail).
  // Scheitert das Laden (kein Netz), bleibt einfach die Vorlage stehen.
  const lastId = state.data?.runs.find((r) => !r.canceled)?.id ?? null;
  const lastState = useAsync(async () => {
    if (!lastId || !be.getRun) return null;
    const [run, strassen] = await Promise.all([be.getRun(lastId).catch(() => null), be.getStrassen ? be.getStrassen(lastId).catch(() => null) : null]);
    return run ? { run, strassen } : null;
  }, [be, lastId]);
  const last = lastState.data ?? null;
  // Straßenverlauf „wird ermittelt“ → alle 20 s selbst nachfragen (höchstens 10 min), ohne Neuladen
  const lastStr = useStrassenNachladen(last?.run.id, last?.strassen, be.getStrassen ? (rid) => be.getStrassen!(rid) : null, last?.run);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<null | 'reline' | 'gate'>(null);

  // Name und Hinweis, die schon gesendet wurden, ohne dass eine Antwort kam — sie können trotzdem gespeichert sein
  const versucht = useRef<{ name: string; notes: string | null }[]>([]);
  /**
   * Nur das Geänderte schicken (25.12.2026): Die Seite lädt einmal, der Stand kann Stunden alt sein. Mit der ganzen Tour kämen
   * der alte Weg zurück und die Straßen wären weg, wenn inzwischen jemand neu aufgenommen hat.
   */
  const save = async (route: Route, neu: { name: string; notes: string } | { active: boolean }) => {
    setBusy(true);
    setError(null);
    try {
      if ('active' in neu) await be.aendereRoute(route.id, neu);
      else {
        const zeile = { name: neu.name.trim(), notes: neu.notes.trim() || null };
        const felder = geaendertSeit([route, ...versucht.current], zeile);
        versucht.current.push(zeile);
        await be.aendereRoute(route.id, felder);
        versucht.current = [];
      }
      setEditing(false);
      state.reload();
    } catch (e) {
      // Server-Grenze (NACHTRAG-GRATIS-GRENZE-2026-11-25): wie die eigene Prüfung → Hinweis mit Pro-Weg
      if (istGratisGrenze(e)) return setAsk('gate');
      const m = String((e as { message?: string })?.message ?? e);
      setError(
        isNetworkError(e)
          ? $t('wd.aussendienst.StreckeDetail.zumSpeichernEinerStrassen')
          : /row-level security|permission denied/i.test(m)
            ? $t('wd.aussendienst.StreckeDetail.strassenTourenAendernKann')
            : $t('wd.aussendienst.StreckeDetail.nichtGespeichert', { m }),
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (route: Route) => {
    if (!route.active) {
      // Wieder aktivieren zählt gegen die Gratis-Grenze (wie in der App). Erst zählen, Pro nur fragen, wenn die Grenze
      // sonst überschritten würde — sonst brach eine Störung des Abo-Dienstes das Aktivieren ohne Grund ab (Tagescheck
      // 26.11.2026, Fund 36; wie Strecken.tsx/Properties.tsx und der Server-Auslöser).
      try {
        const routes = await be.listRoutes();
        if (routes.filter((r) => r.active && r.id !== route.id).length >= FREE_ROUTES && !(await be.isPro())) return setAsk('gate');
      } catch (e) {
        // ohne diese Meldung passierte beim Tippen ohne Netz einfach nichts
        return setError(
          isNetworkError(e)
            ? $t('wd.aussendienst.StreckeDetail.zumAendernEinerStrassen')
            : e instanceof ProUnklarError
              ? e.message
              : $t('wd.aussendienst.StreckeDetail.nichtGespeichert2', { String: String((e as Error)?.message ?? e) }),
        );
      }
    }
    await save(route, { active: !route.active });
  };

  return (
    <div className="ez">
      <Link to={list} className="ez-back">
        <ArrowLeft className="i" aria-hidden />{$t('wd.aussendienst.StreckeDetail.fahrten')}
      </Link>
      <LoadGuard state={state}>
        {({ route, runs }) => {
          if (!route) return <div className="error-box">{$t('wd.aussendienst.StreckeDetail.dieseStrassenTourGibt')}</div>;
          const stand = tourenHeute([route], runs, isToday).get(route.id);
          // Straßen-Tour (Straßen als Abschnitte der Linie, App 12/2026): fahren wie in der App, Linie neu nur in der App
          const tour = (route.abschnitte?.length ?? 0) > 0;
          return (
            <>
              <h1>{route.name}</h1>
              <p className="muted" style={{ marginTop: -6 }}>
                {(route.abschnitte?.length ?? 0) > 1 ? $t('wd.aussendienst.StreckeDetail.strassenTour', { strassenWort: strassenWort(route.abschnitte!.length) }) : ''}
                {fmtDistance(route.length_m)}
                {route.source === 'objects' ? $t('wd.aussendienst.StreckeDetail.ausObjektenLuftlinie') : ''}
                {!route.active ? $t('wd.aussendienst.StreckeDetail.pausiert') : ''}{' '}
                {route.active &&
                  (stand?.art === 'teil' ? (
                    <span className="badge amber">{heuteTeilText(stand)}</span>
                  ) : stand?.art === 'unbekannt' ? (
                    <span className="badge">{tourHeuteGefahrenText()}</span>
                  ) : stand ? (
                    <span className="badge green">
                      <Check className="i" aria-hidden />{$t('wd.aussendienst.StreckeDetail.heuteGefahren')}
                    </span>
                  ) : (
                    <span className="badge">{$t('wd.aussendienst.StreckeDetail.heuteOffen')}</span>
                  ))}
              </p>
              {route.active && stand?.art === 'unbekannt' && <StrassenHinweis onNeu={state.refresh} />}
              {route.notes && <p>{route.notes}</p>}

              {/* echte Karte der Vorlage + letzte Fahrt mit Uhrzeiten und Straßenverlauf (Skizze als Rückfall ohne Netz) */}
              <FahrtAnsicht
                key={last?.run.id ?? 'vorlage'}
                plan={route.path}
                track={last?.run.track}
                missed={last?.run.missed}
                gaps={last?.run.gaps}
                startedAt={last?.run.started_at}
                endedAt={last?.run.ended_at}
                zeit={!!last}
                strassen={lastStr}
                canceled={last?.run.canceled}
                timeZone={tz}
                gefahrenM={last?.run.track_length_m}
                label={$t('wd.aussendienst.StreckeDetail.karteDerStrassenTour', { name: route.name, w: last ? $t('wd.aussendienst.StreckeDetail.mitDerLetztenFahrt', { fmtDateTime: fmtDateTime(last.run.started_at, tz) }) : '' })}
              />
              {last && (
                <p className="small muted" style={{ marginTop: -8 }}>
                  {$tj('wd.aussendienst.StreckeDetail.gruenLetzteFahrtVom', { fmtDateTime: fmtDateTime(last.run.started_at, tz) })}
                  {last.run.performer_name ? ` (${last.run.performer_name})` : ''} —{' '}
                  <Link to={`${base}/strecken/fahrten/${last.run.id}`}>{$t('wd.aussendienst.StreckeDetail.nachweisMitPdfOeffnen')}</Link>
                </p>
              )}

              {route.active && (
                <Link to={`${list}/${route.id}/fahren`} className="btn ez-save">
                  <Play className="i" aria-hidden />{$t('wd.aussendienst.StreckeDetail.tourFahren')}
                </Link>
              )}

              {error && <div className="error-box">{error}</div>}
              {owner && (
                <div className="ez-actions" style={{ marginTop: 6 }}>
                  <button
                    type="button"
                    className="btn ghost ez-big"
                    onClick={() => {
                      setName(route.name);
                      setNotes(route.notes ?? '');
                      setEditing(true);
                    }}
                  >
                    {$t('wd.aussendienst.StreckeDetail.nameHinweisAendern')}
                  </button>
                  {tour ? (
                    // Neu aufnehmen ohne „▶ Straße starten / ■ Straße fertig“ nähme der Tour ihre Straßen (Server: route_tour_bi)
                    <p className="muted small" style={{ margin: 0 }}>
                      {$t('wd.aussendienst.StreckeDetail.linieEinerStrassenTour')}
                    </p>
                  ) : (
                    <button type="button" className="btn ghost ez-big" onClick={() => setAsk('reline')}>
                      {$t('wd.aussendienst.StreckeDetail.linieNeuAufnehmenAbfahren')}
                    </button>
                  )}
                  <button type="button" className="btn ghost ez-big" disabled={busy} onClick={() => void toggleActive(route)}>
                    {route.active ? $t('wd.aussendienst.StreckeDetail.strassenTourPausierenZ') : $t('wd.aussendienst.StreckeDetail.strassenTourWiederAktivieren')}
                  </button>
                  <p className="muted small" style={{ margin: 0 }}>
                    {$t('wd.aussendienst.StreckeDetail.pausierteStrassenTourenStehen')}
                  </p>
                </div>
              )}

              <h2 className="ez-section">{$t('wd.aussendienst.StreckeDetail.fahrten2')}{runs.length}{runs.length === 20 ? '+' : ''})</h2>
              {runs.length === 0 ? (
                <div className="card empty">{$t('wd.aussendienst.StreckeDetail.nochKeineFahrtenAuf')}</div>
              ) : (
                <ul className="ez-list">
                  {runs.map((r) => (
                    <li key={r.id}>
                      <Link to={`${base}/strecken/fahrten/${r.id}`} className="sr-route">
                        <span className="ez-prop-text">
                          <b>{fmtDateTime(r.started_at, tz)}</b>
                          <span className="muted">
                            {fmtDistance(r.track_length_m)} · {fmtDur(Date.parse(r.ended_at) - Date.parse(r.started_at))}
                            {r.coverage_pct != null ? $t('wd.aussendienst.StreckeDetail.abgedeckt', { fmtPct: fmtPct(r.coverage_pct) }) : ''}
                          </span>
                          <span className="muted">
                            {ACTION_LABELS[r.action]}
                            {r.performer_name ? ` · ${r.performer_name}` : ''}
                          </span>
                        </span>
                        <span className="ez-prop-side">
                          {r.canceled ? <span className="badge red">{$t('wd.aussendienst.StreckeDetail.storniert')}</span> : r.entry_hash ? <span className="badge green">{$t('wd.aussendienst.StreckeDetail.nachweis')}</span> : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted small">{$t('wd.aussendienst.StreckeDetail.antippenOeffnetDenNachweis')}</p>

              {editing && (
                <Modal title={$t('wd.aussendienst.StreckeDetail.strassenTourBearbeiten')} onClose={() => setEditing(false)}>
                  <div className="ez">
                    <label className="field">
                      {$t('wd.aussendienst.StreckeDetail.nameDerStrassenTour')}
                      <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
                    </label>
                    <label className="field">
                      {$t('wd.aussendienst.StreckeDetail.hinweisOptional')}
                      <input value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} />
                    </label>
                    {error && <div className="error-box">{error}</div>}
                    <div className="ez-actions">
                      <button
                        type="button"
                        className="btn ez-big"
                        disabled={busy}
                        onClick={() => (name.trim() ? void save(route, { name, notes }) : setError($t('wd.aussendienst.StreckeDetail.bitteDerStrassenTour')))}
                      >
                        {busy ? $t('wd.aussendienst.StreckeDetail.speichern') : $t('wd.aussendienst.StreckeDetail.speichern2')}
                      </button>
                    </div>
                  </div>
                </Modal>
              )}
              {ask === 'reline' && (
                <Modal title={$t('wd.aussendienst.StreckeDetail.linieNeuAufnehmen')} onClose={() => setAsk(null)} dirty={false}>
                  <p>
                    {$t('wd.aussendienst.StreckeDetail.duFaehrstDieTour')}
                  </p>
                  <div className="ez-actions">
                    <button type="button" className="btn ghost ez-big" onClick={() => setAsk(null)}>
                      {$t('wd.aussendienst.StreckeDetail.abbrechen')}
                    </button>
                    <button type="button" className="btn ez-big" onClick={() => navigate(`${list}/frei?plan=1&replace=${route.id}`)}>
                      {$t('wd.aussendienst.StreckeDetail.losGehtS')}
                    </button>
                  </div>
                </Modal>
              )}
              {ask === 'gate' && (
                <Modal title={$t('wd.aussendienst.StreckeDetail.mehrStrassenTourenMit')} onClose={() => setAsk(null)} dirty={false}>
                  <p>{FREE_ROUTES_TEXT}</p>
                  <div className="ez-actions">
                    <button type="button" className="btn ez-big" onClick={() => setAsk(null)}>
                      {$t('wd.aussendienst.StreckeDetail.verstanden')}
                    </button>
                  </div>
                </Modal>
              )}
            </>
          );
        }}
      </LoadGuard>
    </div>
  );
}
