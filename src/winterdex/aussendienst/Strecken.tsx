// Fahrten im Außendienst — aufgebaut wie der Reiter „Fahrten“ der App (mobile/src/screens/RoutesScreen.tsx seit vc70,
// Rundgang 15.12.2026): große Kachel „Tour starten“ mit Auswahl, wegklickbare Hilfe „Was passt für dich?“, je eine farbige
// Karte für Straßen-Tour (blau) und Freie Fahrt (orange), darunter „Meine Straßen-Touren“ mit Fortschritt und „▶ Jetzt fahren“.
// Die Objekt-Tour (App) gibt es im Browser nicht — dafür der Hinweis auf den Reiter „Objekte“.
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Car, Check, ChevronRight, CloudOff, FastForward, FileText, HelpCircle, Map as MapIcon, Play, Plus, Route as RouteIcon, X } from 'lucide-react';
import { FAHRER_URL } from '../hilfeLinks';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDateTime, fmtTime } from '../../lib/format';
import { fmtDistance, RoutesMissingError, type LatLng, type Route, type RunMeta } from '../routes';
import { strassenWort } from '../strassenTour';
import type { Property } from '../types';
import { isToday } from '../einsatz/amount';
import { isNetworkError } from '../einsatz/backend';
import { useEinsatz, usePendingSync } from '../einsatz/context';
import { newId } from '../einsatz/data';
import { emitPendingChanged, onPendingChanged } from '../einsatz/store';
import { pathLengthM, round6 } from './geo';
import { nextTryLabel as nextLabel } from '../../lib/retryLater';
import { FREE_ROUTES, PRO_HOW, PRO_UNKLAR, ProUnklarError, istGratisGrenze } from '../pro';
import { deleteActiveRun, deletePendingRun, getActiveRun, listPendingRuns, type ActiveRun, type PendingRun } from './runStore';
import { GratisFehler } from '../GratisHinweise';
import { aufGratisAenderung, gratisArt } from '../gratisLage';

export { FREE_ROUTES };
export const FREE_ROUTES_TEXT = `Im Gratis-Paket ist 1 aktive Straßen-Tour möglich — mehr Straßen-Touren (Gehwege, Straßen, Radwege) gibt es mit Pro. ${PRO_HOW}`;

/** „Was passt für dich?“ ausgeblendet (je Gerät/Browser, wie in der App) */
const HILFE_KEY = 'wd-fahrten-hilfe-zu';
const hilfeGelesen = () => {
  try {
    return localStorage.getItem(HILFE_KEY) === '1';
  } catch {
    return false;
  }
};

/** Sätze wie in der App (lib/startAuswahl.ts) — eine Sprache in App und Browser */
const STRASSEN_TOUR_SATZ = 'Deine festen Straßen – WinterDex hakt jede Straße ab.';
const FREIE_FAHRT_SATZ = 'Einfach losfahren – für einmalige oder spontane Fahrten.';

/** Art einer Straßen-Tour wie in der App-Liste: „7 Straßen“ · „aus 4 Objekten“ · alte Aufzeichnung „eigene Strecke“ */
const tourArt = (r: Route) =>
  r.source === 'objects' ? `aus ${r.property_ids?.length ?? 0} Objekten` : (r.abschnitte?.length ?? 0) > 0 ? strassenWort(r.abschnitte!.length) : 'eigene Strecke';

interface StartWahl {
  key: string;
  art: 'strassen' | 'neu' | 'frei';
  titel: string;
  satz: string;
  los: () => void;
}

export function Strecken() {
  const { be, userId, base, owner } = useEinsatz();
  const navigate = useNavigate();
  const list = `${base}/strecken`;
  const state = useAsync(async () => {
    try {
      const [routes, runs] = await Promise.all([be.listRoutes(), be.listTodayRuns()]);
      return { routes, runs, missing: false };
    } catch (e) {
      if (e instanceof RoutesMissingError) return { routes: [] as Route[], runs: [] as RunMeta[], missing: true };
      if (isNetworkError(e)) throw new Error('Keine Verbindung zum Server. Bitte Internet prüfen und erneut versuchen.');
      throw e;
    }
  }, [be]);
  useLiveRefresh([state.refresh]);
  // Nach „Strecke wählen“ (Gratis nach Ablauf von Pro) sind Strecken stillgelegt → Liste auffrischen
  useEffect(() => aufGratisAenderung(state.refresh), [state.refresh]);
  // wartende Einsätze und Fahrten im Hintergrund nachsenden; „Jetzt senden“ versucht auch abgelehnte sofort
  const { sending, sendNow } = usePendingSync();

  const [active, setActive] = useState<ActiveRun | null>(null);
  const [pending, setPending] = useState<PendingRun[]>([]);
  const [creating, setCreating] = useState(false);
  const [gate, setGate] = useState<false | 'grenze' | 'unklar'>(false);
  const [discard, setDiscard] = useState<'active' | PendingRun | null>(null);
  const [query, setQuery] = useState('');
  const [hilfeZu, setHilfeZu] = useState(hilfeGelesen);
  const [wahl, setWahl] = useState<StartWahl[] | null>(null);
  const hilfeUmschalten = (zu: boolean) => {
    setHilfeZu(zu);
    try {
      if (zu) localStorage.setItem(HILFE_KEY, '1');
      else localStorage.removeItem(HILFE_KEY);
    } catch {
      /* privates Fenster: nur für diesen Besuch */
    }
  };
  const aktivName = active ? (active.mode === 'plan' ? `Neue Straßen-Tour „${active.planName ?? ''}“` : (active.routeName ?? 'Freie Fahrt')) : '';

  useEffect(() => {
    let alive = true;
    const read = () => {
      void getActiveRun(userId).then((a) => alive && setActive(a));
      void listPendingRuns(userId).then((p) => {
        if (!alive) return;
        setPending((prev) => {
          if (p.length < prev.length) state.refresh();
          return p;
        });
      });
    };
    read();
    const off = onPendingChanged(read);
    return () => {
      alive = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const newRoute = async (routes: Route[]) => {
    if (routes.filter((r) => r.active).length >= FREE_ROUTES) {
      // Pro unklar (Abo-Dienst gestört, kein letzter sicherer Stand) → Hinweis „gleich nochmal“ statt still erlauben
      const pro = await be.isPro().catch((e: unknown) => (e instanceof ProUnklarError ? null : Promise.reject(e)));
      if (pro === null) return setGate('unklar');
      if (!pro) return setGate('grenze');
    }
    setCreating(true);
  };

  return (
    <div className="ez">
      <h1>Fahrten</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Für Gehwege, Straßen und Radwege: jede Räumfahrt mit Karte, Uhrzeit und gefahrenen Metern nachweisen.
      </p>

      {active && (
        <div className="ez-pending" role="status">
          <div className="ez-pending-head">
            <RouteIcon className="i" aria-hidden />
            <b>{active.stoppedAt ? 'Fahrt noch nicht gespeichert' : 'Unterbrochene Aufzeichnung'}</b>
          </div>
          <p className="small">
            {active.mode === 'plan' ? `Neue Straßen-Tour: ${active.planName ?? ''}` : (active.routeName ?? 'Freie Fahrt')} · Beginn{' '}
            {fmtDateTime(active.startedAt)} · {fmtDistance(active.lengthM)}
          </p>
          <div className="ez-actions" style={{ marginTop: 8 }}>
            <Link to={`${list}/frei?weiter=1`} className="btn ez-big">
              <Play className="i" aria-hidden /> {active.stoppedAt ? 'Jetzt abschließen' : 'Fortsetzen'}
            </Link>
            {!active.stoppedAt && active.mode === 'run' && (
              <Link to={`${list}/frei?weiter=ende`} className="btn ghost ez-big">
                Abschließen (Ende {fmtTime(active.savedAt)})
              </Link>
            )}
            <button type="button" className="btn ghost small" onClick={() => setDiscard('active')}>
              Verwerfen
            </button>
          </div>
        </div>
      )}

      {pending.length > 0 && (
        <div className="ez-pending" role="status">
          <div className="ez-pending-head">
            <CloudOff className="i" aria-hidden />
            <b>{pending.length === 1 ? '1 Fahrt wartet' : `${pending.length} Fahrten warten`} auf die Übertragung</b>
          </div>
          <p className="small">Sicher auf diesem Gerät gespeichert, wird automatisch gesendet, sobald wieder Empfang da ist.</p>
          <ul>
            {pending.map((p) => (
              <li key={p.key}>
                <span>
                  {p.routeName ?? 'Freie Fahrt'} · {fmtDateTime(p.row.started_at)}
                  {p.lastError && (
                    <span className="ez-pending-err">
                      Vom Server nicht angenommen: {p.lastError}
                      {nextLabel(p)}
                    </span>
                  )}
                </span>
                {p.lastError && (
                  <button type="button" className="btn ghost small" onClick={() => setDiscard(p)}>
                    Verwerfen
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="btn small" onClick={sendNow} disabled={sending}>
            {sending ? 'Sendet …' : 'Jetzt senden'}
          </button>
          {/* Gratis nach Ablauf von Pro: statt nur „nicht angenommen“ gleich wählen/tauschen bzw. Pro holen */}
          {(() => {
            const g = pending.find((p) => p.lastError && gratisArt(p.lastError));
            const art = g ? gratisArt(g.lastError) : null;
            return g && art ? (
              <GratisFehler
                art={art}
                zielId={g.row.route_id}
                aboUrl={`${base}/abo`}
                zusatz="Die wartenden Fahrten bleiben auf diesem Gerät gesichert und gehen nach der Auswahl (oder mit Pro) raus."
                onGewaehlt={sendNow}
              />
            ) : null;
          })()}
        </div>
      )}

      <LoadGuard state={state}>
        {({ routes, runs, missing }) => {
          if (missing) {
            return (
              <div className="info-box">
                Diese Funktion wird für deinen Betrieb gerade freigeschaltet. Bitte später noch einmal vorbeischauen —
                deine Objekte und Einsätze funktionieren wie gewohnt.
              </div>
            );
          }
          const today = runs.filter((r) => !r.canceled && isToday(r.started_at));
          const doneAt = new Map<string, string>();
          for (const r of today) if (r.route_id && !doneAt.has(r.route_id)) doneAt.set(r.route_id, r.started_at);
          for (const p of pending) if (p.row.route_id && isToday(p.row.started_at)) doneAt.set(p.row.route_id, p.row.started_at);
          const freeToday = today.filter((r) => !r.route_id && !r.route_name).length;
          const act = routes.filter((r) => r.active);
          const paused = routes.filter((r) => !r.active);
          const q = query.trim().toLowerCase();
          const shown = act
            .filter((r) => !q || `${r.name} ${r.notes ?? ''}`.toLowerCase().includes(q))
            .sort((a, b) => Number(doneAt.has(a.id)) - Number(doneAt.has(b.id)) || a.name.localeCompare(b.name, 'de'));
          const doneCount = act.filter((r) => doneAt.has(r.id)).length;
          // Auswahl hinter „Tour starten“ (wie der Start-Dialog der App): offene Straßen-Touren zuerst, dann neue, Freie Fahrt
          const startWahl: StartWahl[] = [
            ...[...act]
              .sort((a, b) => Number(doneAt.has(a.id)) - Number(doneAt.has(b.id)) || a.name.localeCompare(b.name, 'de'))
              .map((r): StartWahl => {
                const at = doneAt.get(r.id);
                return {
                  key: r.id,
                  art: 'strassen',
                  titel: r.name,
                  satz: `Straßen-Tour · ${tourArt(r)}${at ? ` · heute schon gefahren (${fmtTime(at)} Uhr)` : ''}`,
                  los: () => navigate(`${list}/${r.id}/fahren`),
                };
              }),
            ...(owner
              ? [{ key: 'neu', art: 'neu' as const, titel: act.length ? 'Neue Straßen-Tour anlegen' : 'Erste Straßen-Tour anlegen', satz: 'Einmal abfahren – danach startest du sie mit einem Tipp.', los: () => void newRoute(routes) }]
              : []),
            { key: 'frei', art: 'frei', titel: 'Freie Fahrt', satz: FREIE_FAHRT_SATZ, los: () => navigate(`${list}/frei`) },
          ];
          const arten = [...(act.length || owner ? ['Straßen-Tour'] : []), 'Freie Fahrt'];
          const starten = () => {
            if (active) return navigate(`${list}/frei?weiter=1`);
            if (startWahl.length === 1) return startWahl[0].los();
            setWahl(startWahl);
          };
          const pct = act.length ? Math.round((doneCount / act.length) * 100) : 0;
          return (
            <>
              {/* Große Kachel wie in der App (TourStartKnopf): läuft etwas → grün „Weiter: …“ */}
              <button
                type="button"
                className={`fa-start${active ? ' weiter' : ''}`}
                onClick={starten}
                aria-label={active ? `Weiter: ${aktivName}` : `Tour starten. Wähle, was du fahren möchtest: ${arten.join(', ')}`}
              >
                <svg className="fa-start-zier" viewBox="0 0 112 56" aria-hidden>
                  <path d="M6 50 C 24 26, 40 50, 58 28 S 92 8, 106 8" />
                  <circle cx="6" cy="50" r="4" />
                  <circle cx="58" cy="28" r="4" />
                  <circle cx="106" cy="8" r="5" />
                </svg>
                <span className="fa-start-scheibe" aria-hidden>
                  {active ? <FastForward /> : <Play />}
                </span>
                <span className="fa-start-text">
                  <b>{active ? `Weiter: ${aktivName}` : 'Tour starten'}</b>
                  <span>{active ? 'Weitermachen oder abschließen' : 'Wähle, was du fahren möchtest'}</span>
                  {!active && (
                    <span className="fa-start-arten" aria-hidden>
                      {arten.map((a) => (
                        <span key={a}>
                          {a === 'Freie Fahrt' ? <Car /> : <MapIcon />} {a}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="fa-start-pfeil" aria-hidden>
                  <ChevronRight />
                </span>
              </button>

              {!hilfeZu && (
                <div className="card fa-karte">
                  <div className="fa-hilfe-kopf">
                    <b>Was passt für dich?</b>
                    <button type="button" className="fa-zu" onClick={() => hilfeUmschalten(true)} aria-label="Hilfe „Was passt für dich?“ ausblenden">
                      <X aria-hidden />
                    </button>
                  </div>
                  <p className="fa-faust">
                    Jeden Tag dieselben Straßen → Straßen-Tour.
                    <br />
                    Gehwege und Objekte der Reihe nach → Reiter „Objekte“.
                    <br />
                    Einmalig oder spontan → Freie Fahrt.
                  </p>
                  <details className="fa-klapp">
                    <summary>Wann nehme ich was?</summary>
                    <p>
                      <b>Straßen-Tour:</b> Du räumst regelmäßig dieselben Straßen. Einmal anlegen, dann jeden Tag mit einem Tipp starten.
                      WinterDex hakt jede Straße ab und zeigt, was noch fehlt.
                    </p>
                    <p>
                      <b>Freie Fahrt:</b> Einmaliger Auftrag, Notfall oder neue Gegend. Einfach losfahren – die Fahrt wird mit Karte und Uhrzeit
                      aufgezeichnet.
                    </p>
                  </details>
                  <details className="fa-klapp">
                    <summary>Was steht im Nachweis?</summary>
                    <p>
                      <b>Straßen-Tour:</b> Ein Nachweis für die ganze Straßen-Tour. Jede Straße mit Uhrzeit – gefahren oder nicht gefahren. Dazu
                      Karte, Abdeckung in %, Maßnahme, Fotos und Wetter. Die Anfahrt zwischen den Straßen steht grau dabei und zählt nicht.
                    </p>
                    <p>
                      <b>Freie Fahrt:</b> Karte der Fahrt, Uhrzeit, gefahrene Meter, Maßnahme, Fotos und Wetter.
                    </p>
                    <p>Beide mit Prüfcode – nachträglich nicht änderbar.</p>
                  </details>
                  <details className="fa-klapp">
                    <summary>Pause oder Seite verlassen?</summary>
                    <p>
                      Wird die Seite verlassen oder das Handy gesperrt, ruht die Aufzeichnung. Die Unterbrechung steht mit Uhrzeit im Nachweis
                      und zählt nicht als gefahren — weiter geht es hier unter „Fahrten“. Für lange Runden mit gesperrtem Handy ist die
                      WinterDex-App besser geeignet.
                    </p>
                  </details>
                  <a className="fa-link" href={FAHRER_URL} target="_blank" rel="noreferrer">
                    <FileText aria-hidden /> Anleitung für Fahrer (PDF) <ChevronRight aria-hidden />
                  </a>
                </div>
              )}

              <div className="card fa-karte fa-blau">
                <div className="fa-kopf">
                  <span className="fa-kachel" aria-hidden>
                    <MapIcon />
                  </span>
                  <span>
                    <b>Straßen-Tour</b>
                    <span>{STRASSEN_TOUR_SATZ}</span>
                  </span>
                </div>
                {act.length > 0 && <p className="muted small">Deine Straßen-Touren stehen unten – zum Losfahren „▶&nbsp;Jetzt&nbsp;fahren“.</p>}
                {owner ? (
                  <button type="button" className="btn ez-big" onClick={() => void newRoute(routes)}>
                    <Plus className="i" aria-hidden /> Neue Straßen-Tour anlegen
                  </button>
                ) : (
                  <p className="muted small">Straßen-Touren legt bei euch der Chef oder ein Verwalter an.</p>
                )}
                <details className="fa-klapp">
                  <summary>Wie geht das?</summary>
                  <ol>
                    <li>„Neue Straßen-Tour anlegen“ tippen und einen Namen geben.</li>
                    <li>
                      Am Anfang starten, die Runde fahren, am Ende beenden. Im Browser zählt die ganze Fahrt als eine Straße – mehrere Straßen
                      einzeln markieren geht in der App oder im Büro (Dashboard → Fahrten → „Neue Straßen-Tour“).
                    </li>
                    <li>Ab jetzt: bei der Straßen-Tour „▶ Jetzt fahren“. WinterDex hakt jede Straße von selbst ab.</li>
                  </ol>
                </details>
              </div>

              <div className="card fa-karte fa-orange">
                <div className="fa-kopf">
                  <span className="fa-kachel" aria-hidden>
                    <Car />
                  </span>
                  <span>
                    <b>Freie Fahrt</b>
                    <span>{FREIE_FAHRT_SATZ}</span>
                  </span>
                </div>
                {!active && (
                  <Link to={`${list}/frei`} className="btn ez-big fa-los">
                    <Play className="i" aria-hidden /> Freie Fahrt starten
                  </Link>
                )}
                <details className="fa-klapp">
                  <summary>Wie geht das?</summary>
                  <ol>
                    <li>„▶ Freie Fahrt starten“ – WinterDex zeichnet auf.</li>
                    <li>Fahren, räumen, streuen.</li>
                    <li>„■ Beenden“, Maßnahme wählen, speichern. Den Nachweis findest du unter „Einsätze“.</li>
                  </ol>
                </details>
                {freeToday > 0 && (
                  <p className="muted small">Heute {freeToday === 1 ? '1 freie Fahrt' : `${freeToday} freie Fahrten`} – zu finden unter „Einsätze“.</p>
                )}
              </div>

              <Link to={base} className="fa-hinweis">
                <Building2 aria-hidden /> Gehwege und Objekte abarbeiten? → Reiter „Objekte“
              </Link>
              {hilfeZu && (
                <button type="button" className="fa-link" onClick={() => hilfeUmschalten(false)}>
                  <HelpCircle aria-hidden /> Welche Fahrt passt? Hilfe einblenden
                </button>
              )}

              <h2 className="fa-titel">Meine Straßen-Touren</h2>
              {act.length > 0 ? (
                <div className="card fa-fortschritt">
                  <div>
                    <span>{doneCount === act.length ? 'Alle Straßen-Touren gefahren' : 'Heute gefahren'}</span>
                    <b>
                      {doneCount === act.length ? <Check className="i" aria-hidden /> : null}
                      {doneCount} <small>von {act.length}</small>
                    </b>
                  </div>
                  <div className="fa-balken" role="progressbar" aria-valuemin={0} aria-valuemax={act.length} aria-valuenow={doneCount} aria-label="Heute gefahrene Straßen-Touren">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                </div>
              ) : (
                <div className="card empty">
                  Noch keine Straßen-Tour.{' '}
                  {owner
                    ? 'Lege oben eine an – oder im Büro auf der Karte (Dashboard → Fahrten → „Neue Straßen-Tour“).'
                    : 'Sobald dein Betrieb Straßen-Touren angelegt hat, siehst du sie hier.'}
                </div>
              )}

              {act.length >= 6 && (
                <label className="ez-search">
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Straßen-Tour suchen" aria-label="Straßen-Tour suchen" style={{ paddingLeft: 14 }} />
                </label>
              )}
              <ul className="fa-liste">
                {shown.map((r) => {
                  const at = doneAt.get(r.id);
                  return (
                    <li key={r.id} className="card fa-tour">
                      <Link to={`${list}/${r.id}`} className="fa-tour-kopf">
                        <span className="fa-kachel" aria-hidden>
                          {r.source === 'objects' ? <Building2 /> : <MapIcon />}
                        </span>
                        <span className="fa-tour-text">
                          <b>{r.name}</b>
                          <span className="muted">
                            {tourArt(r)} · {fmtDistance(r.length_m)}
                          </span>
                        </span>
                        {at ? (
                          <span className="badge green">
                            <Check className="i" aria-hidden /> Heute
                          </span>
                        ) : (
                          <span className="badge">Heute offen</span>
                        )}
                      </Link>
                      <p className="muted small fa-status">{at ? `Heute gefahren um ${fmtTime(at)} Uhr` : 'Heute noch nicht gefahren'}</p>
                      {!at && !active && (
                        <Link to={`${list}/${r.id}/fahren`} className="btn ez-big fa-los">
                          <Play className="i" aria-hidden /> Jetzt fahren
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
              {q && shown.length === 0 && <div className="card empty">Keine Straßen-Tour gefunden für „{query.trim()}“.</div>}

              {owner && paused.length > 0 && (
                <details className="ez-home">
                  <summary>Pausierte Straßen-Touren ({paused.length})</summary>
                  <ul className="ez-list" style={{ marginTop: 10 }}>
                    {paused.map((r) => (
                      <li key={r.id}>
                        <Link to={`${list}/${r.id}`} className="sr-route off">
                          <span className="ez-prop-text">
                            <b>{r.name}</b>
                            <span className="muted">pausiert — antippen, um sie wieder zu aktivieren</span>
                          </span>
                          <ChevronRight className="i" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {creating && <NeueStrecke onClose={() => setCreating(false)} onSaved={(id) => navigate(`${list}/${id}`)} />}
            </>
          );
        }}
      </LoadGuard>

      {wahl && (
        <Modal title="Was möchtest du starten?" onClose={() => setWahl(null)} dirty={false}>
          <ul className="fa-wahl">
            {wahl.map((w) => (
              <li key={w.key}>
                <button
                  type="button"
                  className={`fa-wahl-zeile fa-${w.art}`}
                  onClick={() => {
                    setWahl(null);
                    w.los();
                  }}
                >
                  <span className="fa-kachel" aria-hidden>
                    {w.art === 'frei' ? <Car /> : w.art === 'neu' ? <Plus /> : <MapIcon />}
                  </span>
                  <span className="fa-tour-text">
                    <b>{w.titel}</b>
                    <span className="muted">{w.satz}</span>
                  </span>
                  <ChevronRight className="i" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {gate && (
        <Modal title={gate === 'unklar' ? 'Pro-Status wird geprüft' : 'Mehr Straßen-Touren mit Pro'} onClose={() => setGate(false)} dirty={false}>
          <p>{gate === 'unklar' ? PRO_UNKLAR : FREE_ROUTES_TEXT}</p>
          <div className="ez-actions">
            <button type="button" className="btn ez-big" onClick={() => setGate(false)}>
              Verstanden
            </button>
          </div>
        </Modal>
      )}
      {discard && (
        <Modal title={discard === 'active' ? 'Aufzeichnung verwerfen?' : 'Fahrt verwerfen?'} onClose={() => setDiscard(null)} dirty={false}>
          <p>
            {discard === 'active'
              ? 'Die bisher gefahrene Strecke wird nicht gespeichert.'
              : 'Der Server hat diese Fahrt nicht angenommen. Beim Verwerfen wird sie samt Fotos von diesem Gerät gelöscht und lässt sich nicht wiederherstellen.'}
          </p>
          <div className="ez-actions">
            <button type="button" className="btn ghost ez-big" onClick={() => setDiscard(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              className="btn ez-big ez-danger"
              onClick={() => {
                const d = discard;
                setDiscard(null);
                void (d === 'active' ? deleteActiveRun(userId) : deletePendingRun(d.row.id)).then(emitPendingChanged);
              }}
            >
              Verwerfen
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Neue Strecke: Name + Hinweis, dann „Einmal abfahren“ (empfohlen) oder „Aus Objekten verbinden“. */
function NeueStrecke({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const { be, userId, orgId, base } = useEinsatz();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [how, setHow] = useState<'drive' | 'objects'>('drive');
  const [props, setProps] = useState<Property[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [id] = useState(newId);

  useEffect(() => {
    if (how !== 'objects' || props) return;
    be.listProperties().then(
      (p) => setProps(p.filter((x) => x.active && x.lat != null && x.lng != null)),
      () => setError('Objekte konnten nicht geladen werden. Bitte Internet prüfen.'),
    );
  }, [how, props, be, userId]);

  const pickedProps = picked.map((pid) => props?.find((p) => p.id === pid)).filter((p): p is Property => !!p);
  const path: LatLng[] = pickedProps.map((p) => [round6(p.lat!), round6(p.lng!)]);

  const go = async () => {
    setError(null);
    if (!name.trim()) return setError('Bitte der Straßen-Tour einen Namen geben, z. B. „Gehweg Hauptstraße“.');
    if (how === 'drive') {
      const q = new URLSearchParams({ plan: '1', name: name.trim() });
      if (notes.trim()) q.set('notes', notes.trim());
      return navigate(`${base}/strecken/frei?${q.toString()}`);
    }
    if (picked.length < 2) return setError('Bitte mindestens zwei Objekte in der Reihenfolge antippen, in der die Tour gefahren wird.');
    setBusy(true);
    try {
      await be.saveRoute({ id, org_id: orgId, name: name.trim(), notes: notes.trim() || null, path, source: 'objects', property_ids: picked, active: true });
      onSaved(id);
    } catch (e) {
      setError(
        isNetworkError(e)
          ? 'Zum Speichern einer Straßen-Tour braucht es kurz Internet. Bitte bei Empfang erneut versuchen.'
          : istGratisGrenze(e) // Server-Grenze (zweites Gerät hat inzwischen eine Strecke aktiv)
            ? FREE_ROUTES_TEXT
            : `Nicht gespeichert: ${e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e)}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Neue Straßen-Tour" onClose={onClose}>
      <div className="ez">
        <label className="field">
          Name der Straßen-Tour *
          <input value={name} maxLength={120} placeholder="z. B. Gehweg Hauptstraße" onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Hinweis (optional)
          <input value={notes} maxLength={300} placeholder="z. B. beidseitig, inkl. Bushaltestelle" onChange={(e) => setNotes(e.target.value)} />
        </label>
        <h2 className="ez-section" style={{ marginTop: 6 }}>Wie soll die Straßen-Tour angelegt werden?</h2>
        <div className="ez-chips" role="group" aria-label="Art">
          <button type="button" className={`ez-chip${how === 'drive' ? ' on' : ''}`} aria-pressed={how === 'drive'} onClick={() => setHow('drive')}>
            Einmal abfahren (empfohlen)
          </button>
          <button type="button" className={`ez-chip${how === 'objects' ? ' on' : ''}`} aria-pressed={how === 'objects'} onClick={() => setHow('objects')}>
            Aus Objekten verbinden
          </button>
        </div>
        {how === 'drive' ? (
          <p className="muted small">Du fährst die Tour einmal ab — sie wird dabei genau aufgezeichnet. Tipp: Erst losfahren, wenn du am Anfang stehst. Im Browser zählt die ganze Fahrt als eine Straße; mehrere Straßen einzeln markieren („▶ Straße starten“) geht in der App.</p>
        ) : (
          <>
            <p className="muted small">Objekte in Fahrreihenfolge antippen. Die Linie verbindet sie zunächst gerade.</p>
            {props === null ? (
              <span className="spinner" />
            ) : props.length < 2 ? (
              <div className="info-box">Dafür braucht es mindestens zwei Objekte mit Standort. Lege Objekte an oder wähle „Einmal abfahren“.</div>
            ) : (
              <div className="ez-chips">
                {props.map((p) => {
                  const n = picked.indexOf(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`ez-chip${n >= 0 ? ' on' : ''}`}
                      aria-pressed={n >= 0}
                      onClick={() => setPicked((prev) => (prev.includes(p.id) ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                    >
                      {n >= 0 ? `${n + 1}. ` : ''}
                      {p.name}
                    </button>
                  );
                })}
              </div>
            )}
            {picked.length >= 2 && (
              <p className="muted small">
                {picked.length} Objekte · ca. {fmtDistance(pathLengthM(path))} Luftlinie
              </p>
            )}
          </>
        )}
        {error && <div className="error-box">{error}</div>}
        <div className="ez-actions">
          <button type="button" className="btn ez-big" onClick={() => void go()} disabled={busy}>
            {how === 'drive' ? 'Weiter zur Aufzeichnung' : busy ? 'Speichern …' : 'Straßen-Tour speichern'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
