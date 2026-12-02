// PinnDex — die Pinnwand, live. Zwei Ansichten:
//  • „Woche“ (Standard): die Wochen-Pinnwand — Spalten = Tage, oben „Noch nicht eingeplant“, wahlweise Zeilen je Person
//    (BoardWeek.tsx, Logik in ../wochenwand.ts). Karten auf einen Tag ziehen = Termin verlegen (Uhrzeit bleibt).
//  • „Tag“: eine Spalte je Monteur + „Nicht zugewiesen“ für den gewählten Tag. Ablegen = Monteur ändern.
// Ziehen: Zeiger-Ereignisse aus der InstallateurDex-Plantafel (planung/ziehen.ts) — Maus, Stift, Finger (kurz halten),
// ohne Zusatzpaket. Ohne Ziehen: Menü „⋯“/Taste M an jeder Karte der Wochen-Pinnwand. Zustand ändert nur der Monteur.
// Schreiben nur über data.moveJob (job.assignee_id / job.scheduled_at wie die App); Verlauf + Mitteilungen erzeugt der
// Server (Trigger job_after_write → pinn-push). Aktualisierung: Realtime (context.tsx) + Rückfall alle 20 s + beim
// Zurückkehren in den Tab (useLiveRefresh).

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChevronLeft, ChevronRight, Inbox, Plus, Siren, Timer, Undo2, Users } from 'lucide-react';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { usePointerDrag, type DropSpot } from '../../installateurdex/planung/ziehen';
import { usePinn } from '../context';
import { useJobSheet } from '../JobSheet';
import {
  MONTHS,
  WD_LONG,
  addDays,
  dayKey,
  dayShort,
  ddmm,
  ddmmyyyy,
  fmtClock,
  fmtDuration,
  fmtWork,
  hhmm,
  isMine,
  isOpen,
  isoWeek,
  jobDay,
  sortJobs,
  startOfDay,
  weekStart,
  workSecondsNow,
} from '../logic';
import { Avatar, LiveDot, Segmented, StatusChip, useNow } from '../parts';
import { STATUS_LABEL, type Job, type JobStatus } from '../types';
import { NIEMAND, TAG_BLEIBT, personErlaubt, personenZeilen, verschiebePatch, ziehSperre, zielText, type Ziel } from '../wochenwand';
import { BoardWeek, type WochenModus } from './BoardWeek';

type View = 'day' | 'week';
const VIEW_KEY = 'pinn-board-view';
/** A4: gemerkter Personen-Filter der Pinnwand ('all' | 'none' | user_id) */
const PERSON_KEY = 'pinn-board-person';
/** Wochen-Pinnwand: nach Tagen / nach Personen */
const MODUS_KEY = 'pinn-board-woche';
/** Wochen-Pinnwand: leeres Wochenende aufgeklappt */
const WE_KEY = 'pinn-board-we';

function merke(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* privates Fenster — dann eben nicht gemerkt */
  }
}
function gemerkt(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readView(): View {
  // Direktlink …?ansicht=woche|tag (z. B. als Lesezeichen am Büro-Bildschirm)
  const q = new URLSearchParams(window.location.search).get('ansicht');
  if (q === 'woche') return 'week';
  if (q === 'tag') return 'day';
  const v = gemerkt(VIEW_KEY);
  if (v === 'day' || v === 'week') return v;
  return 'week';
}

/** Handy-Breite: Wochen-Pinnwand nur „nach Tagen“ (untereinander) */
function useSchmal(): boolean {
  const q = '(max-width: 760px)';
  const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

interface Notice {
  text: string;
  undo?: () => void;
  error?: boolean;
}

export function Board() {
  const { data, members, me, role, canManage, org, version, bump, live, changedAt } = usePinn();
  const sheet = useJobSheet();
  const [view, setViewState] = useState<View>(readView);
  const setView = (v: View) => {
    setViewState(v);
    merke(VIEW_KEY, v);
  };
  const [modusWahl, setModusState] = useState<WochenModus>(() => (gemerkt(MODUS_KEY) === 'personen' ? 'personen' : 'tage'));
  const setModus = (m: WochenModus) => {
    setModusState(m);
    merke(MODUS_KEY, m);
  };
  const schmal = useSchmal();
  // Monteure (nur eigene Karten) und Handy: immer nach Tagen
  const modus: WochenModus = schmal || role === 'worker' ? 'tage' : modusWahl;
  const [wochenendeAuf, setWeState] = useState(() => gemerkt(WE_KEY) === '1');
  const setWochenendeAuf = (v: boolean) => {
    setWeState(v);
    merke(WE_KEY, v ? '1' : '0');
  };
  const [anchor, setAnchor] = useState(() => startOfDay(new Date()));
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'urgent' | null>(null);

  const from = view === 'day' ? anchor : weekStart(anchor);
  const to = addDays(from, view === 'day' ? 1 : 7);
  const todayKey = dayKey(new Date());

  const board = useAsync(async () => {
    const jobs = await data.boardJobs(from, to);
    // Laufzeit kommt aus job.running_since; nur ältere Zeilen ohne den Wert brauchen den letzten Start aus dem Verlauf
    const running = jobs.filter((j) => j.status === 'running' && !j.running_since).map((j) => j.id);
    const ev = running.length ? await data.eventsOf(running, ['start', 'resume']) : [];
    const since: Record<string, string> = {};
    for (const e of ev) since[e.job_id] = e.at; // aufsteigend sortiert → der letzte Start gewinnt
    return { jobs, since };
  }, [data, from.getTime(), to.getTime()]);

  // Live: Realtime-/eigene Änderung → still neu laden; Rückfall alle 20 s + beim Zurückkehren in den Tab
  const firstVersion = useRef(version);
  useEffect(() => {
    if (version !== firstVersion.current) board.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);
  useLiveRefresh([board.refresh], 20000);

  // Sofort angezeigte Verschiebungen, bis der Server sie bestätigt
  const [pending, setPending] = useState<Record<string, Partial<Job>>>({});
  useEffect(() => {
    if (!board.data) return;
    setPending((p) => {
      const next: Record<string, Partial<Job>> = {};
      for (const [id, patch] of Object.entries(p)) {
        const j = board.data!.jobs.find((x) => x.id === id);
        if (j && Object.entries(patch).some(([k, v]) => !gleich(j[k as keyof Job], v))) next[id] = patch;
      }
      return Object.keys(next).length === Object.keys(p).length ? p : next;
    });
  }, [board.data]);

  const [notice, setNotice] = useState<Notice | null>(null);
  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), notice.undo ? 7000 : 4500);
    return () => window.clearTimeout(t);
  }, [notice]);

  const jobs = useMemo(() => {
    const list = (board.data?.jobs ?? []).map((j) => (pending[j.id] ? { ...j, ...pending[j.id] } : j));
    // Monteur sieht nur eigene Karten (+ offene, falls der Chef das erlaubt) — RLS filtert ohnehin
    return role === 'worker' ? list.filter((j) => isMine(j, me.user_id) || (org.allow_open_pool && !j.assignee_id)) : list;
  }, [board.data, pending, role, me.user_id, org.allow_open_pool]);

  const lanes = useMemo(() => personenZeilen(members, jobs, role, me.user_id, org.allow_open_pool), [members, jobs, role, me.user_id, org.allow_open_pool]);

  // A4 (Entscheid Team-Lead 01.12.2026): Personen-Filter wie in der App — „Alle“, „Nicht zugewiesen“, je Person; der
  // Browser merkt sich die Wahl. Gibt es die Person nicht mehr (ausgetreten), gilt wieder „Alle“.
  const [person, setPersonState] = useState<string>(() => gemerkt(PERSON_KEY) ?? 'all');
  const setPerson = (p: string) => {
    setPersonState(p);
    merke(PERSON_KEY, p);
  };
  const personAktiv = person !== 'all' && lanes.some((l) => l.id === person) ? person : 'all';
  const shownLanes = personAktiv === 'all' ? lanes : lanes.filter((l) => l.id === personAktiv);

  const hasRunning = jobs.some((j) => j.status === 'running');
  const now = useNow(hasRunning);
  const since = board.data?.since ?? {};

  const counts = useMemo(() => {
    const c: Record<string, number> = { new: 0, seen: 0, running: 0, paused: 0, done: 0, canceled: 0, urgent: 0 };
    for (const j of jobs) {
      c[j.status] += 1;
      if (j.urgent && isOpen(j.status)) c.urgent += 1;
    }
    return c;
  }, [jobs]);

  const shown = useCallback(
    (j: Job) => !statusFilter || (statusFilter === 'urgent' ? j.urgent && isOpen(j.status) : j.status === statusFilter),
    [statusFilter],
  );

  // ---------- Verschieben (Ziehen, Menü, Tastatur) ----------
  async function verschieben(job: Job, ziel: Ziel) {
    const sperre = ziehSperre(job, canManage);
    if (sperre) {
      setNotice({ text: sperre });
      return;
    }
    if (!personErlaubt(members, ziel.person)) {
      setNotice({ text: 'Büro-Mitglieder bekommen keine Aufträge. Aufträge gehen an Monteure oder an den Chef.', error: true });
      return;
    }
    const patch = verschiebePatch(job, ziel);
    if (!patch) return;
    const before: Partial<Job> = {};
    for (const k of Object.keys(patch) as (keyof typeof patch)[]) before[k] = job[k];
    setPending((p) => ({ ...p, [job.id]: { ...p[job.id], ...patch } }));
    const text = `„${job.title}“ → ${zielText(patch, members)}`;
    try {
      await data.moveJob(job.id, patch);
      bump();
      setNotice({
        text,
        undo: () => {
          setPending((p) => ({ ...p, [job.id]: { ...p[job.id], ...before } }));
          data.moveJob(job.id, before as typeof patch).then(bump, (e) => {
            setPending((p) => {
              const n = { ...p };
              delete n[job.id];
              return n;
            });
            setNotice({ text: e instanceof Error ? e.message : String(e), error: true });
          });
          setNotice(null);
        },
      });
    } catch (e) {
      setPending((p) => {
        const n = { ...p };
        delete n[job.id];
        return n;
      });
      setNotice({ text: e instanceof Error ? e.message : String(e), error: true });
    }
  }

  // ---------- Ziehen ----------
  const [drag, setDrag] = useState<{ job: Job; over: DropSpot | null } | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const pd = usePointerDrag<Job>({
    onStart: (job) => {
      if (!canManage) return false;
      const sperre = ziehSperre(job, true);
      if (sperre) {
        setNotice({ text: sperre });
        return false;
      }
      setDrag({ job, over: null });
      return true;
    },
    onOver: (spot) => setDrag((d) => (d ? { ...d, over: spot } : d)),
    onCancel: () => setDrag(null),
    onDrop: (spot) => {
      const d = drag;
      setDrag(null);
      if (!d || !spot) return;
      void verschieben(d.job, { tag: spot.day, person: spot.lane });
    },
    scrollEl: () => boardRef.current,
  });

  const overLane = drag?.over?.lane ?? null;
  const vorschau = drag?.over ? verschiebePatch(drag.job, { tag: drag.over.day, person: drag.over.lane }) : null;

  // ---------- Kopf ----------
  const step = (n: number) => setAnchor((a) => addDays(a, view === 'day' ? n : 7 * n));
  const isTodayView = view === 'day' ? dayKey(anchor) === todayKey : dayKey(weekStart(new Date())) === dayKey(from);
  const label =
    view === 'day'
      ? `${WD_LONG[anchor.getDay()]}, ${anchor.getDate()}. ${MONTHS[anchor.getMonth()]}`
      : `KW ${isoWeek(from)} · ${ddmm(from)}–${ddmmyyyy(addDays(to, -1))}`;
  const keineMonteure = members.filter((m) => m.role === 'worker' && m.active).length === 0;

  return (
    <div className="pinn-board-page">
      <div className="pinn-head">
        <div>
          <h1>Pinnwand</h1>
          <div className="pinn-sub">
            <LiveDot live={live} changedAt={changedAt} />
            {role === 'worker' && <span className="muted">Deine Karten</span>}
          </div>
        </div>
        {canManage && (
          <button
            type="button"
            className="btn pinn-add"
            onClick={() =>
              sheet.newJob({
                day: view === 'day' ? dayKey(anchor) : isTodayView ? todayKey : dayKey(from),
                // Personen-Filter aktiv → gleich dieser Person (nur wer Aufträge bekommen darf)
                assignee_id: personAktiv !== 'all' && personAktiv !== NIEMAND && personErlaubt(members, personAktiv) ? personAktiv : undefined,
              })
            }
          >
            <Plus className="i" aria-hidden /> Auftrag
          </button>
        )}
      </div>

      <div className="pinn-toolbar">
        <Segmented<View>
          label="Ansicht"
          value={view}
          onChange={setView}
          options={[
            { value: 'week', label: 'Woche' },
            { value: 'day', label: 'Tag' },
          ]}
        />
        <div className="pinn-datenav">
          <button type="button" className="btn ghost small" onClick={() => step(-1)} aria-label={view === 'day' ? 'Vorheriger Tag' : 'Vorherige Woche'}>
            <ChevronLeft className="i" aria-hidden />
          </button>
          <button type="button" className={`btn small ${isTodayView ? '' : 'ghost'}`} onClick={() => setAnchor(startOfDay(new Date()))}>
            {view === 'day' ? 'Heute' : 'Diese Woche'}
          </button>
          <button type="button" className="btn ghost small" onClick={() => step(1)} aria-label={view === 'day' ? 'Nächster Tag' : 'Nächste Woche'}>
            <ChevronRight className="i" aria-hidden />
          </button>
          <span className="pinn-datelabel">{label}</span>
        </div>
        {view === 'week' && !schmal && role !== 'worker' && (
          <Segmented<WochenModus>
            label="Wochen-Pinnwand ordnen"
            value={modus}
            onChange={setModus}
            options={[
              { value: 'tage', label: 'Nach Tagen' },
              { value: 'personen', label: 'Nach Personen' },
            ]}
          />
        )}
      </div>

      {role !== 'worker' && lanes.length > 1 && (
        <div className="pinn-chips pinn-person-filter" role="group" aria-label="Nach Person filtern">
          <button type="button" className={`pinn-chip${personAktiv === 'all' ? ' on' : ''}`} aria-pressed={personAktiv === 'all'} onClick={() => setPerson('all')}>
            Alle
          </button>
          {lanes.map((l) => (
            <button key={l.id} type="button" className={`pinn-chip${personAktiv === l.id ? ' on' : ''}`} aria-pressed={personAktiv === l.id} onClick={() => setPerson(personAktiv === l.id ? 'all' : l.id)}>
              {l.name}
            </button>
          ))}
        </div>
      )}

      <div className="pinn-counts" role="group" aria-label="Nach Zustand filtern">
        {(['new', 'seen', 'running', 'paused', 'done'] as JobStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            className={`pinn-count st-${s}${statusFilter === s ? ' on' : ''}`}
            aria-pressed={statusFilter === s}
            onClick={() => setStatusFilter((f) => (f === s ? null : s))}
          >
            <b>{counts[s]}</b> {STATUS_LABEL[s]}
          </button>
        ))}
        <button
          type="button"
          className={`pinn-count urgent${statusFilter === 'urgent' ? ' on' : ''}`}
          aria-pressed={statusFilter === 'urgent'}
          onClick={() => setStatusFilter((f) => (f === 'urgent' ? null : 'urgent'))}
        >
          <Siren className="i" aria-hidden />
          <b>{counts.urgent}</b> dringend
        </button>
      </div>

      <LoadGuard state={board}>
        {() =>
          view === 'week' ? (
            <>
              {keineMonteure && jobs.length === 0 && <EmptyTeam canManage={canManage} />}
              <BoardWeek
                jobs={jobs}
                from={from}
                modus={modus}
                zeilen={shownLanes}
                person={personAktiv}
                shown={shown}
                canManage={canManage}
                members={members}
                since={since}
                now={now}
                pd={pd}
                drag={drag}
                wochenendeAuf={wochenendeAuf}
                setWochenendeAuf={setWochenendeAuf}
                onOpen={sheet.openJob}
                onEdit={sheet.editJob}
                onNew={sheet.newJob}
                onMove={(job, ziel) => void verschieben(job, ziel)}
                onHint={(text) => setNotice({ text })}
                boardRef={boardRef}
              />
            </>
          ) : lanes.length === 0 || (lanes.length === 1 && lanes[0].id === NIEMAND && keineMonteure && jobs.length === 0) ? (
            <EmptyTeam canManage={canManage} />
          ) : (
            <div ref={boardRef} className={`pinn-board view-day${drag ? ' dragging' : ''}`} style={{ '--lanes': shownLanes.length } as React.CSSProperties}>
              {shownLanes.map((lane) => {
                // Eigene Spalte des Monteurs: auch Helfer-Aufträge (wie die App, isMine — Fund 2)
                const laneJobs = jobs.filter((j) => (lane.id === NIEMAND ? !j.assignee_id : role === 'worker' && lane.id === me.user_id ? isMine(j, me.user_id) : j.assignee_id === lane.id));
                const runningJob = laneJobs.find((j) => j.status === 'running');
                const open = laneJobs.filter((j) => isOpen(j.status)).length;
                const undatedOrOld = sortJobs(laneJobs.filter((j) => isOpen(j.status) && (!j.scheduled_at || Date.parse(j.scheduled_at) < from.getTime())));
                return (
                  <section key={lane.id} className={`pinn-lane${lane.id === NIEMAND ? ' none' : ''}${overLane === lane.id ? ' over' : ''}`} style={{ '--pc': lane.color } as React.CSSProperties} aria-label={lane.name}>
                    <header className="pinn-lane-head">
                      {lane.member ? <Avatar name={lane.name} color={lane.color} size={34} /> : <span className="pinn-avatar none" aria-hidden><Inbox className="i" /></span>}
                      <div className="pinn-lane-title">
                        <b>{lane.name}</b>
                        <span className="muted small">
                          {open} offen
                          {runningJob ? (
                            <span className="pinn-lane-run">
                              {' '}
                              · <Timer className="i" aria-hidden /> {fmtClock(workSecondsNow(runningJob, since[runningJob.id], now))}
                            </span>
                          ) : null}
                        </span>
                      </div>
                    </header>

                    <div className={`pinn-drop${overLane === lane.id ? ' on' : ''}`} data-drop-day={TAG_BLEIBT} data-drop-lane={lane.id}>
                      {undatedOrOld.filter(shown).length > 0 && (
                        <Group title={dayKey(anchor) === todayKey ? 'Ohne Termin / von früher offen' : 'Ohne Termin / früher offen'}>
                          {undatedOrOld.filter(shown).map((j) => (
                            <Card key={j.id} job={j} since={since[j.id]} now={now} showDay drag={pd} canDrag={canManage} onOpen={() => sheet.openJob(j.id)} dragging={drag?.job.id === j.id} />
                          ))}
                        </Group>
                      )}
                      {sortJobs(laneJobs.filter((j) => jobDay(j) === dayKey(anchor) && shown(j))).map((j) => (
                        <Card key={j.id} job={j} since={since[j.id]} now={now} drag={pd} canDrag={canManage} onOpen={() => sheet.openJob(j.id)} dragging={drag?.job.id === j.id} />
                      ))}
                      {laneJobs.filter(shown).length === 0 && <div className="pinn-lane-empty">{canManage ? 'Hierher ziehen oder + Auftrag' : 'Nichts geplant'}</div>}
                    </div>
                  </section>
                );
              })}
            </div>
          )
        }
      </LoadGuard>

      {drag && (
        <div ref={pd.ghostRef} className={`pinn-ghost st-${drag.job.status}${drag.job.urgent ? ' urgent' : ''}`} aria-hidden>
          <b>{drag.job.title}</b>
          <span>{drag.over ? (vorschau ? `→ ${zielText(vorschau, members)}` : 'bleibt hier') : view === 'week' ? 'auf einen Tag ziehen' : 'loslassen zum Zuweisen'}</span>
        </div>
      )}

      {notice && (
        <div className={`pinn-toast${notice.error ? ' error' : ''}`} role="status">
          <span>{notice.text}</span>
          {notice.undo && (
            <button type="button" className="btn ghost small" onClick={notice.undo}>
              <Undo2 className="i" aria-hidden /> Rückgängig
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Wert vom Server und sofort angezeigter Wert gleich? Zeitstempel kommen vom Server anders geschrieben zurück
 *  („…T07:30:00+00:00“ statt „…T07:30:00.000Z“) — dann zählt der Zeitpunkt. */
function gleich(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === 'string' && typeof b === 'string') {
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    return !Number.isNaN(ta) && !Number.isNaN(tb) && /\d{4}-\d\d-\d\dT/.test(a) && /\d{4}-\d\d-\d\dT/.test(b) && ta === tb;
  }
  return false;
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="pinn-group">
      <div className="pinn-day-head">{title}</div>
      {children}
    </div>
  );
}

function EmptyTeam({ canManage }: { canManage: boolean }) {
  return (
    <div className="card pinn-emptyteam">
      <Users className="i" aria-hidden />
      <div>
        <b>Noch keine Monteure im Team</b>
        <p className="muted">
          {canManage
            ? 'Monteure treten in der Laufzettel-App per Team-Code bei (unter „Team“). Aufträge kannst du trotzdem schon anlegen — sie landen in „Nicht zugewiesen“.'
            : 'Sobald dir Aufträge zugewiesen sind, erscheinen sie hier.'}
        </p>
      </div>
    </div>
  );
}

function Card({
  job,
  since,
  now,
  showDay,
  compact,
  drag,
  canDrag,
  onOpen,
  dragging,
}: {
  job: Job;
  since: string | undefined;
  now: number;
  showDay?: boolean;
  compact?: boolean;
  drag: ReturnType<typeof usePointerDrag<Job>>;
  canDrag: boolean;
  onOpen: () => void;
  dragging: boolean;
}) {
  const time = job.scheduled_at ? `${showDay ? `${dayShort(new Date(job.scheduled_at))} ` : ''}${hhmm(job.scheduled_at)}` : null;
  const overdue = isOpen(job.status) && !!job.scheduled_at && Date.parse(job.scheduled_at) < startOfDay(new Date()).getTime();
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    }
  };
  return (
    <article
      className={`pinn-card st-${job.status}${job.urgent ? ' urgent' : ''}${compact ? ' compact' : ''}${dragging ? ' lifted' : ''}${canDrag ? ' draggable' : ''}`}
      tabIndex={0}
      role="button"
      aria-label={`${job.title}, ${STATUS_LABEL[job.status]}${job.urgent ? ', dringend' : ''}${time ? `, ${time} Uhr` : ''}`}
      onClick={onOpen}
      onKeyDown={onKey}
      {...(canDrag ? drag.bind(job) : {})}
    >
      <div className="pinn-card-top">
        <StatusChip key={job.status} status={job.status} />
        {job.urgent && isOpen(job.status) && (
          <span className="pinn-urgent-tag small">
            <Siren className="i" aria-hidden /> Dringend
          </span>
        )}
        <span className="spacer" />
        {time && <span className={`pinn-card-time${overdue ? ' late' : ''}`}>{time}</span>}
      </div>
      <h4>{job.title}</h4>
      {(job.customer_name || job.address) && (
        <div className="pinn-card-meta">
          {job.customer_name}
          {job.customer_name && job.address ? ' · ' : ''}
          {job.address && <span className="muted">{job.address}</span>}
        </div>
      )}
      <CardFoot job={job} since={since} now={now} />
    </article>
  );
}

function CardFoot({ job, since, now }: { job: Job; since: string | undefined; now: number }) {
  if (job.status === 'running')
    return (
      <div className="pinn-card-foot run">
        <span className="pinn-timer">
          <Timer className="i" aria-hidden /> {fmtClock(workSecondsNow(job, since, now))}
        </span>
        {job.duration_min ? <span className="muted">geplant {fmtDuration(job.duration_min)}</span> : null}
      </div>
    );
  if (job.status === 'paused') return <div className="pinn-card-foot">Pause · bisher {fmtWork(job.work_seconds)}</div>;
  if (job.status === 'done')
    return (
      <div className="pinn-card-foot">
        fertig {job.finished_at ? hhmm(job.finished_at) : ''} · {fmtWork(job.work_seconds)}
        {job.outcome && job.outcome !== 'ok' ? <span className="pinn-flag"> · {job.outcome === 'problem' ? 'Problem' : job.outcome === 'follow_up' ? 'Folgetermin' : 'nicht angetroffen'}</span> : null}
      </div>
    );
  if (job.status === 'seen') return <div className="pinn-card-foot">gesehen {job.seen_at ? hhmm(job.seen_at) : ''}{job.duration_min ? ` · ${fmtDuration(job.duration_min)}` : ''}</div>;
  if (job.status === 'new') return <div className="pinn-card-foot muted">noch nicht gesehen{job.duration_min ? ` · ${fmtDuration(job.duration_min)}` : ''}</div>;
  return <div className="pinn-card-foot muted">abgesagt</div>;
}
