// Laufzettel — Wochen-Pinnwand im Web (Alex 02.12.2026: „richtige, schöne, einfach gehaltene, aber virtuelle Pinnwand
// mit getrennten Tagen, wo der Chef oder der Einteiler die Aufträge einfach auf die Tage zieht … mit Klick bearbeiten“).
// Spalten = Tage (Sa/So schmal, solange leer), oben die Ablage „Noch nicht eingeplant“. Umschalter „nach Personen“:
// Zeilen je Person × Tage (wie eine Plantafel). Ziehen = Tag und/oder Person ändern (Board.tsx → data.moveJob, gleiche
// Server-Wege wie die App). Ohne Ziehen: Menü „⋯“ an jeder Karte (Taste M) und Alt+←/→ = einen Tag früher/später.
// Logik (Verteilen, Ziel → Änderung, Sperren) steht in ../wochenwand.ts und ist per node-Test geprüft.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { AlertTriangle, ArrowRight, Ban, CalendarX2, Check, ChevronDown, ChevronUp, ChevronsLeftRight, CircleDot, Eye, Inbox, MoreHorizontal, Pause, Pencil, Play, Plus, Siren, SquareArrowOutUpRight, UserRound, UserRoundX } from 'lucide-react';
import type { DropSpot, usePointerDrag } from '../../installateurdex/planung/ziehen';
import type { JobPreset } from '../JobSheet';
import { WD_LONG, WD_SHORT, addDays, dayKey, dayShort, ddmm, fmtClock, fmtDuration, hhmm, isOpen, memberColor, memberName, workSecondsNow } from '../logic';
import { Avatar } from '../parts';
import { STATUS_LABEL, type Job, type JobStatus, type PinnMember } from '../types';
import {
  NIEMAND,
  OHNE_TERMIN,
  TAG_BLEIBT,
  eingeklappt,
  inZeile,
  lastText,
  nachbarTag,
  tagesLast,
  ueberfaellig,
  verteile,
  wochenTage,
  ziehSperre,
  zuweisbar,
  type PersonZeile,
  type WochenTag,
  type Ziel,
} from '../wochenwand';
import '../wochenwand.css';

export type WochenModus = 'tage' | 'personen';

/** Ablage „Noch nicht eingeplant“ zugeklappt (je Browser) */
const ABLAGE_KEY = 'pinn-board-ablage';

type Drag = ReturnType<typeof usePointerDrag<Job>>;

export interface BoardWeekProps {
  jobs: Job[];
  /** Montag der Woche (lokale Mitternacht) */
  from: Date;
  modus: WochenModus;
  /** Personen-Zeilen (Personen-Filter schon angewandt) */
  zeilen: PersonZeile[];
  /** 'all' | NIEMAND | user_id */
  person: string;
  shown: (j: Job) => boolean;
  canManage: boolean;
  members: PinnMember[];
  since: Record<string, string>;
  now: number;
  pd: Drag;
  drag: { job: Job; over: DropSpot | null } | null;
  wochenendeAuf: boolean;
  setWochenendeAuf: (v: boolean) => void;
  onOpen: (id: string) => void;
  onEdit: (job: Job) => void;
  onNew: (preset: JobPreset) => void;
  /** viaTastatur: danach den Fokus wieder auf die Karte setzen */
  onMove: (job: Job, ziel: Ziel, viaTastatur?: boolean) => void;
  boardRef: RefObject<HTMLDivElement | null>;
  /** Hinweis anzeigen (z. B. warum eine Karte nicht bewegt werden darf) */
  onHint: (text: string) => void;
}

interface Menue {
  job: Job;
  rect: DOMRect;
}

export function BoardWeek(p: BoardWeekProps) {
  const { jobs, from, modus, canManage, members, drag } = p;
  const tage = useMemo(() => wochenTage(from), [from]);
  // Personen-Filter: Karten der Person (auch als Helfer) bzw. „Nicht zugewiesen“
  const sichtbar = useMemo(
    () => jobs.filter((j) => p.shown(j) && (p.person === 'all' || inZeile(j, p.person) || (p.person !== NIEMAND && (j.helper_ids ?? []).includes(p.person)))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jobs, p.shown, p.person],
  );
  const v = useMemo(() => verteile(sichtbar, tage), [sichtbar, tage]);

  // Name/Farbe je Person (Index wie personenZeilen → gleiche Rückfall-Farben)
  const personen = useMemo(() => {
    const m = new Map<string, { name: string; color: string }>();
    members.forEach((x, i) => m.set(x.user_id, { name: memberName(x), color: memberColor(x, i) }));
    return m;
  }, [members]);

  const [menue, setMenue] = useState<Menue | null>(null);
  // Nach Verschieben per Tastatur/Menü: Fokus zurück auf die Karte (sie steht dann in einer anderen Spalte)
  const fokus = useRef<string | null>(null);
  const wandRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const id = fokus.current;
    if (!id) return;
    const el = wandRef.current?.querySelector<HTMLElement>(`[data-job-id="${CSS.escape(id)}"]`);
    if (el) {
      el.focus({ preventScroll: false });
      fokus.current = null;
    }
  });

  const bewegen = (job: Job, ziel: Ziel) => {
    fokus.current = job.id;
    p.onMove(job, ziel, true);
  };

  const overDay = drag?.over?.day ?? null;
  const overLane = drag?.over?.lane ?? null;

  const spalten = tage.map((t) => ({ t, eng: eingeklappt(t, v.proTag[t.key].length, p.wochenendeAuf) }));
  const vorlage = spalten.map((s) => (s.eng ? '44px' : 'minmax(148px, 1fr)')).join(' ');

  const zettel = (j: Job, opts: { zeigeTag?: boolean; ohnePerson?: boolean; ablage?: boolean } = {}) => (
    <Zettel
      key={j.id}
      job={j}
      person={j.assignee_id ? (personen.get(j.assignee_id) ?? { name: 'Ohne Namen', color: 'var(--muted)' }) : null}
      since={p.since[j.id]}
      now={p.now}
      zeigeTag={opts.zeigeTag}
      ohnePerson={opts.ohnePerson}
      ablage={opts.ablage}
      canManage={canManage}
      pd={p.pd}
      gezogen={drag?.job.id === j.id}
      onOpen={() => p.onOpen(j.id)}
      onMenu={(rect) => setMenue({ job: j, rect })}
      onStep={(schritt) => {
        const sperre = ziehSperre(j, canManage);
        if (sperre) p.onHint(sperre);
        else bewegen(j, { tag: nachbarTag(j, schritt), person: '' });
      }}
    />
  );

  const ablageLeer = v.ohneTermin.length + v.liegengeblieben.length === 0;
  const zeigeAblage = canManage || !ablageLeer;
  // Ablage zuklappbar (mehr Platz für die Woche) — der Browser merkt es sich
  const [ablageZu, setAblageZuState] = useState(() => {
    try {
      return localStorage.getItem(ABLAGE_KEY) === 'zu';
    } catch {
      return false;
    }
  });
  const setAblageZu = (zu: boolean) => {
    setAblageZuState(zu);
    try {
      localStorage.setItem(ABLAGE_KEY, zu ? 'zu' : 'auf');
    } catch {
      /* privates Fenster */
    }
  };

  return (
    <div className="pw-wand" ref={wandRef}>
      {zeigeAblage && (
        <section
          className={`pw-ablage${overDay === OHNE_TERMIN ? ' over' : ''}${ablageLeer ? ' leer' : ''}`}
          data-drop-day={OHNE_TERMIN}
          data-drop-lane=""
          aria-label="Noch nicht eingeplant"
        >
          <header className="pw-ablage-kopf">
            <Inbox className="i" aria-hidden />
            <b>{canManage ? 'Noch nicht eingeplant' : 'Ohne Termin'}</b>
            {!ablageLeer && <span className="pw-zahl">{v.ohneTermin.length + v.liegengeblieben.length}</span>}
            {v.liegengeblieben.length > 0 && (
              <span className="pw-ablage-warn" title="Termin vorbei, noch offen">
                <AlertTriangle className="i" aria-hidden /> {v.liegengeblieben.length} liegen geblieben
              </span>
            )}
            {canManage && !ablageLeer && !ablageZu && <span className="muted small pw-ablage-tipp">– auf einen Tag ziehen oder über „⋯“ einplanen</span>}
            <span className="pw-ablage-knoepfe">
            {canManage && (
              <button type="button" className="btn ghost small pt-link" onClick={() => p.onNew({ day: '' })} aria-label="Auftrag ohne Termin anlegen" title="Auftrag ohne Termin anlegen">
                <Plus className="i" aria-hidden /> <span className="hide-sm">Ohne Termin</span>
              </button>
            )}
            {!ablageLeer && (
              <button
                type="button"
                className="btn ghost small pt-link pw-ablage-auf"
                aria-expanded={!ablageZu}
                onClick={() => setAblageZu(!ablageZu)}
                title={ablageZu ? 'Ablage aufklappen' : 'Ablage zuklappen (mehr Platz für die Woche)'}
              >
                {ablageZu ? <ChevronDown className="i" aria-hidden /> : <ChevronUp className="i" aria-hidden />}
                <span className="sr-only">{ablageZu ? 'Aufklappen' : 'Zuklappen'}</span>
              </button>
            )}
            </span>
          </header>
          {!ablageLeer && !ablageZu && (
            <div className="pw-ablage-karten">
              {v.ohneTermin.map((j) => zettel(j, { ablage: true }))}
              {v.liegengeblieben.length > 0 && (
                <div className="pw-ablage-trenner" role="separator" aria-label="Liegen geblieben – Termin vorbei, noch offen">
                  <AlertTriangle className="i" aria-hidden />
                  <span>Liegen geblieben</span>
                </div>
              )}
              {v.liegengeblieben.map((j) => zettel(j, { zeigeTag: true, ablage: true }))}
            </div>
          )}
          {ablageLeer && (
            <div className="pw-ablage-leer">
              {drag ? (
                <>
                  <CalendarX2 className="i" aria-hidden /> Hier ablegen = Termin entfernen
                </>
              ) : (
                <>
                  <Check className="i" aria-hidden /> Alles eingeplant
                </>
              )}
            </div>
          )}
        </section>
      )}

      {modus === 'tage' ? (
        <div ref={p.boardRef as RefObject<HTMLDivElement>} className={`pw-tage${drag ? ' dragging' : ''}`} style={{ gridTemplateColumns: vorlage }}>
          {spalten.map(({ t, eng }) => {
            const liste = v.proTag[t.key];
            const over = overDay === t.key;
            if (eng)
              return (
                <EngerTag key={t.key} t={t} over={over} lane="" onAuf={() => p.setWochenendeAuf(true)} />
              );
            const last = tagesLast(liste);
            return (
              <section
                key={t.key}
                className={`pw-spalte${t.heute ? ' heute' : ''}${t.vergangen ? ' vorbei' : ''}${t.wochenende ? ' we' : ''}${over ? ' over' : ''}`}
                data-drop-day={t.key}
                data-drop-lane=""
                aria-label={`${WD_LONG[t.date.getDay()]}, ${ddmm(t.date)} – ${lastText(last)}`}
              >
                <TagKopf t={t} last={lastText(last)} canManage={canManage} onNew={() => p.onNew({ day: t.key })} />
                <div className="pw-spalte-karten">
                  {liste.map((j) => zettel(j))}
                  {liste.length === 0 && <div className="pw-frei">{canManage ? (over ? 'Hier ablegen' : 'frei') : 'frei'}</div>}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div
          ref={p.boardRef as RefObject<HTMLDivElement>}
          className={`pw-plan${drag ? ' dragging' : ''}`}
          style={{ gridTemplateColumns: `minmax(176px, 210px) ${vorlage}` }}
          role="grid"
          aria-label="Woche nach Personen"
        >
          <div className="pw-ecke" role="columnheader">
            <span className="muted small">Person</span>
          </div>
          {spalten.map(({ t, eng }) =>
            eng ? (
              <button key={t.key} type="button" className={`pw-plan-kopf eng${t.heute ? ' heute' : ''}`} role="columnheader" onClick={() => p.setWochenendeAuf(true)} title={`${dayShort(t.date)} aufklappen`}>
                {WD_SHORT[t.date.getDay()]}
              </button>
            ) : (
              <div key={t.key} className={`pw-plan-kopf${t.heute ? ' heute' : ''}${t.vergangen ? ' vorbei' : ''}`} role="columnheader">
                <TagKopf t={t} last={lastText(tagesLast(v.proTag[t.key]))} canManage={false} onNew={() => undefined} />
              </div>
            ),
          )}
          {p.zeilen.map((z) => {
            const offen = jobs.filter((j) => inZeile(j, z.id) && isOpen(j.status) && terminInWoche(j, tage)).length;
            return (
              <Zeile key={z.id}>
                <div
                  className={`pw-plan-person${z.id === NIEMAND ? ' niemand' : ''}${overLane === z.id && overDay === TAG_BLEIBT ? ' over' : ''}`}
                  style={{ '--pc': z.color } as CSSProperties}
                  data-drop-day={TAG_BLEIBT}
                  data-drop-lane={z.id}
                  role="rowheader"
                >
                  {z.member ? <Avatar name={z.name} color={z.color} size={30} /> : <span className="pinn-avatar none" aria-hidden><UserRoundX className="i" /></span>}
                  <span className="pw-plan-name">
                    <b>{z.name}</b>
                    <span className="muted small">{offen === 1 ? '1 offen' : `${offen} offen`}</span>
                  </span>
                </div>
                {spalten.map(({ t, eng }) => {
                  const liste = v.proTag[t.key].filter((j) => inZeile(j, z.id));
                  const over = overDay === t.key && overLane === z.id;
                  return (
                    <div
                      key={t.key}
                      className={`pw-zelle${eng ? ' eng' : ''}${t.heute ? ' heute' : ''}${t.vergangen ? ' vorbei' : ''}${over ? ' over' : ''}`}
                      data-drop-day={t.key}
                      data-drop-lane={z.id}
                      role="gridcell"
                      aria-label={`${z.name}, ${dayShort(t.date)}`}
                    >
                      {!eng && liste.map((j) => zettel(j, { ohnePerson: true }))}
                      {!eng && canManage && liste.length === 0 && (
                        <button type="button" className="pw-zelle-neu pt-link" onClick={() => p.onNew({ day: t.key, assignee_id: z.id === NIEMAND ? null : z.id })} aria-label={`Auftrag für ${z.name} am ${dayShort(t.date)} anlegen`}>
                          <Plus className="i" aria-hidden />
                        </button>
                      )}
                    </div>
                  );
                })}
              </Zeile>
            );
          })}
        </div>
      )}

      {spalten.some((s) => s.t.wochenende) && (
        <div className="pw-wochenende">
          <button type="button" className="btn ghost small" onClick={() => p.setWochenendeAuf(!p.wochenendeAuf)} aria-pressed={p.wochenendeAuf}>
            <ChevronsLeftRight className="i" aria-hidden /> {p.wochenendeAuf ? 'Leeres Wochenende schmal' : 'Wochenende aufklappen'}
          </button>
          {canManage && <span className="muted small hide-sm">Tipp: Karte anklicken = öffnen · Taste M oder „⋯“ = einplanen · Alt + ←/→ = Tag früher/später</span>}
        </div>
      )}

      {menue && (
        <VerschiebeMenue
          job={menue.job}
          rect={menue.rect}
          tage={tage}
          members={members}
          canManage={canManage}
          onClose={() => setMenue(null)}
          onOpen={() => {
            setMenue(null);
            p.onOpen(menue.job.id);
          }}
          onEdit={() => {
            setMenue(null);
            p.onEdit(menue.job);
          }}
          onMove={(ziel) => {
            setMenue(null);
            bewegen(menue.job, ziel);
          }}
        />
      )}
    </div>
  );
}

const terminInWoche = (j: Job, tage: WochenTag[]) => !!j.scheduled_at && tage.some((t) => t.key === dayKey(new Date(j.scheduled_at!)));

/** Fragment mit display: contents (eine Zeile des Rasters) */
function Zeile({ children }: { children: ReactNode }) {
  return (
    <div className="pw-plan-zeile" role="row">
      {children}
    </div>
  );
}

function TagKopf({ t, last, canManage, onNew }: { t: WochenTag; last: string; canManage: boolean; onNew: () => void }) {
  return (
    <header className="pw-kopf">
      <div className="pw-kopf-tag">
        <span className="pw-wt">{WD_SHORT[t.date.getDay()]}</span>
        <span className="pw-dat">{ddmm(t.date)}</span>
      </div>
      <span className="pw-last">
        {t.heute && <span className="sr-only">heute · </span>}
        {last}
      </span>
      {canManage && (
        <button type="button" className="pw-neu pt-link" onClick={onNew} aria-label={`Auftrag am ${WD_LONG[t.date.getDay()]}, ${ddmm(t.date)} anlegen`} title="Auftrag an diesem Tag anlegen">
          <Plus className="i" aria-hidden />
        </button>
      )}
    </header>
  );
}

/** Schmaler (leerer) Wochenend-Tag — bleibt Ablagefläche; Klick klappt das Wochenende auf. */
function EngerTag({ t, over, lane, onAuf }: { t: WochenTag; over: boolean; lane: string; onAuf: () => void }) {
  return (
    <button
      type="button"
      className={`pw-eng${t.heute ? ' heute' : ''}${over ? ' over' : ''}`}
      data-drop-day={t.key}
      data-drop-lane={lane}
      onClick={onAuf}
      title={`${WD_LONG[t.date.getDay()]}, ${ddmm(t.date)} – frei. Klicken zum Aufklappen.`}
      aria-label={`${WD_LONG[t.date.getDay()]}, ${ddmm(t.date)}, frei – Wochenende aufklappen`}
    >
      <span className="pw-wt">{WD_SHORT[t.date.getDay()]}</span>
      <span className="pw-eng-dat">{ddmm(t.date)}</span>
    </button>
  );
}

/** Vorname immer, Nachname nur, wenn der Zettel breit genug ist (CSS-Container-Abfrage) */
function NameKurz({ name }: { name: string }) {
  const i = name.indexOf(' ');
  return (
    <span className="pw-z-name">
      {i > 0 ? name.slice(0, i) : name}
      {i > 0 && <span className="pw-z-nach">{name.slice(i)}</span>}
    </span>
  );
}

const ZUSTAND_ICON: Record<JobStatus, typeof Play> = { new: CircleDot, seen: Eye, running: Play, paused: Pause, done: Check, canceled: Ban };

function Zettel({
  job,
  person,
  since,
  now,
  zeigeTag,
  ohnePerson,
  ablage,
  canManage,
  pd,
  gezogen,
  onOpen,
  onMenu,
  onStep,
}: {
  job: Job;
  person: { name: string; color: string } | null;
  since: string | undefined;
  now: number;
  zeigeTag?: boolean;
  ohnePerson?: boolean;
  /** in der Ablage oben: „ohne Termin“ und leere Fußzeile weglassen (flacher) */
  ablage?: boolean;
  canManage: boolean;
  pd: Drag;
  gezogen: boolean;
  onOpen: () => void;
  onMenu: (rect: DOMRect) => void;
  onStep: (schritt: number) => void;
}) {
  const offen = isOpen(job.status);
  const ziehbar = canManage && !ziehSperre(job, true);
  const spaet = ueberfaellig(job);
  const zeit = job.scheduled_at ? `${zeigeTag ? `${dayShort(new Date(job.scheduled_at))} · ` : ''}${hhmm(job.scheduled_at)}` : null;
  const helfer = (job.helper_ids ?? []).length;
  const ref = useRef<HTMLElement>(null);

  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return; // Taste im Menü-Knopf
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onOpen();
    } else if (canManage && (e.key === 'm' || e.key === 'M' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) {
      e.preventDefault();
      onMenu(e.currentTarget.getBoundingClientRect());
    } else if (canManage && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      onStep(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };

  const Icon = ZUSTAND_ICON[job.status];
  const label = [
    job.title,
    STATUS_LABEL[job.status],
    job.urgent && offen ? 'dringend' : '',
    zeit ? `${zeit} Uhr` : 'ohne Termin',
    spaet ? 'überfällig' : '',
    !ohnePerson ? (person ? person.name : 'nicht zugewiesen') : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <article
      ref={ref}
      data-job-id={job.id}
      className={`pw-zettel st-${job.status}${job.urgent && offen ? ' urgent' : ''}${gezogen ? ' lifted' : ''}${ziehbar ? ' draggable' : ''}`}
      style={{ '--pc': person?.color ?? 'var(--border-strong)' } as CSSProperties}
      tabIndex={0}
      role="button"
      aria-label={label}
      aria-keyshortcuts={canManage ? 'M Alt+ArrowLeft Alt+ArrowRight' : undefined}
      onClick={onOpen}
      onKeyDown={onKey}
      {...(ziehbar ? pd.bind(job) : {})}
    >
      <span className="pw-nadel" aria-hidden />
      <div className="pw-z-kopf">
        {zeit ? <span className={`pw-z-zeit${spaet ? ' spaet' : ''}`}>{zeit}</span> : ablage ? null : <span className="pw-z-zeit ohne">ohne Termin</span>}
        {job.duration_min ? <span className="pw-z-dauer">{fmtDuration(job.duration_min)}</span> : null}
        <span className="spacer" />
        {job.urgent && offen && (
          <span className="pw-z-dringend" title="Dringend">
            <Siren className="i" aria-hidden />
          </span>
        )}
        {canManage && (
          <button
            type="button"
            className="pw-z-menu pt-link"
            aria-label={`„${job.title}“ einplanen oder zuweisen`}
            aria-haspopup="menu"
            title="Einplanen, zuweisen, bearbeiten (Taste M)"
            onClick={(e) => {
              e.stopPropagation();
              onMenu((ref.current ?? e.currentTarget).getBoundingClientRect());
            }}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="i" aria-hidden />
          </button>
        )}
      </div>
      <h4>{job.title}</h4>
      {(job.customer_name || job.address) && (
        <div className="pw-z-ort">
          {job.customer_name && <b>{job.customer_name}</b>}
          {job.address && <span>{job.address}</span>}
        </div>
      )}
      {!(ablage && !person && job.status === 'new' && !helfer) && (
      <div className="pw-z-fuss">
        {!ohnePerson &&
          (person ? (
            <span className="pw-z-person" title={person.name}>
              <Avatar name={person.name} color={person.color} size={20} />
              <NameKurz name={person.name} />
            </span>
          ) : (
            <span className="pw-z-niemand">
              <UserRound className="i" aria-hidden /> niemand
            </span>
          ))}
        {helfer > 0 && <span className="pw-z-helfer" title={`${helfer} Helfer`}>+{helfer}</span>}
        <span className="spacer" />
        <span className="pw-z-zustand" title={STATUS_LABEL[job.status]}>
          <Icon className="i" aria-hidden />
          {job.status === 'running' ? (
            fmtClock(workSecondsNow(job, since, now))
          ) : (
            <span className="pw-z-zustand-text">{job.status === 'done' && job.finished_at ? `fertig ${hhmm(job.finished_at)}` : STATUS_LABEL[job.status]}</span>
          )}
        </span>
      </div>
      )}
    </article>
  );
}

// ---------------------------------------------------------------- Menü „Einplanen“ (ohne Ziehen)

function VerschiebeMenue({
  job,
  rect,
  tage,
  members,
  canManage,
  onClose,
  onOpen,
  onEdit,
  onMove,
}: {
  job: Job;
  rect: DOMRect;
  tage: WochenTag[];
  members: PinnMember[];
  canManage: boolean;
  onClose: () => void;
  onOpen: () => void;
  onEdit: () => void;
  onMove: (ziel: Ziel) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Erst unsichtbar messen (opacity statt visibility: so kann der Fokus schon hinein)
  const [pos, setPos] = useState<CSSProperties>({ opacity: 0 });
  const sperre = ziehSperre(job, canManage);
  const aktTag = job.scheduled_at ? dayKey(new Date(job.scheduled_at)) : null;
  const naechsteWoche = addDays(tage[0].date, 7);
  const leute = zuweisbar(members);

  // Lage: unter der Karte, sonst darüber; innerhalb des Fensters
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 760) {
      setPos({});
      return;
    }
    let left = Math.min(Math.max(8, rect.left), vw - w - 8);
    let top = rect.bottom + 6;
    if (top + h > vh - 8) top = Math.max(8, rect.top - h - 6);
    if (top + h > vh - 8) top = Math.max(8, vh - h - 8);
    left = Math.max(8, left);
    setPos({ left, top });
  }, [rect]);

  // Nur beim Öffnen: Fokus hinein + Schließen bei Klick daneben/Größenänderung. onClose über eine Referenz — die Wand
  // zeichnet sich live neu (Realtime, laufende Uhr), das darf den Fokus im Menü nicht zurücksetzen.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const first = ref.current?.querySelector<HTMLElement>('[data-erst]') ?? ref.current?.querySelector<HTMLElement>('button');
    first?.focus({ preventScroll: true });
    const weg = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) closeRef.current();
    };
    const zu = () => closeRef.current();
    window.addEventListener('pointerdown', weg, true);
    window.addEventListener('resize', zu);
    return () => {
      window.removeEventListener('pointerdown', weg, true);
      window.removeEventListener('resize', zu);
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !ref.current) return;
    const items = [...ref.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <>
      <div className="pw-menue-schleier" aria-hidden onClick={onClose} />
      <div ref={ref} className="pw-menue" style={pos} role="dialog" aria-modal="true" aria-label={`„${job.title}“ einplanen`} onKeyDown={onKeyDown}>
        <div className="pw-menue-titel">
          <b>{job.title}</b>
          <span className="muted small">{job.scheduled_at ? `${dayShort(new Date(job.scheduled_at))} · ${hhmm(job.scheduled_at)}` : 'ohne Termin'}</span>
        </div>
        {sperre ? (
          <p className="pw-menue-sperre">{sperre}</p>
        ) : (
          <>
            <div className="pw-menue-abschnitt">Auf Tag legen (Uhrzeit bleibt)</div>
            <div className="pw-menue-tage">
              {tage.map((t, i) => (
                <button
                  key={t.key}
                  type="button"
                  className={`${t.key === aktTag ? 'akt' : ''}${t.heute ? ' heute' : ''}`}
                  aria-current={t.key === aktTag ? 'date' : undefined}
                  disabled={t.key === aktTag}
                  data-erst={i === 0 ? '' : undefined}
                  onClick={() => onMove({ tag: t.key, person: '' })}
                >
                  <b>{WD_SHORT[t.date.getDay()]}</b>
                  <span>{ddmm(t.date)}</span>
                </button>
              ))}
            </div>
            <div className="pw-menue-reihe">
              <button type="button" className="btn ghost small" onClick={() => onMove({ tag: dayKey(naechsteWoche), person: '' })}>
                <ArrowRight className="i" aria-hidden /> Nächste Woche ({dayShort(naechsteWoche)})
              </button>
              {job.scheduled_at && (
                <button type="button" className="btn ghost small" onClick={() => onMove({ tag: OHNE_TERMIN, person: '' })}>
                  <CalendarX2 className="i" aria-hidden /> Ohne Termin
                </button>
              )}
            </div>
            <div className="pw-menue-abschnitt">Zuweisen an</div>
            <div className="pw-menue-leute">
              {leute.map((m) => {
                const i = members.indexOf(m);
                const akt = job.assignee_id === m.user_id;
                return (
                  <button key={m.user_id} type="button" className={akt ? 'akt' : ''} disabled={akt} aria-current={akt ? 'true' : undefined} onClick={() => onMove({ tag: '', person: m.user_id })}>
                    <Avatar name={memberName(m)} color={memberColor(m, i)} size={22} />
                    <span>{memberName(m)}</span>
                  </button>
                );
              })}
              <button type="button" className={!job.assignee_id ? 'akt' : ''} disabled={!job.assignee_id} onClick={() => onMove({ tag: '', person: NIEMAND })}>
                <span className="pinn-avatar none" style={{ width: 22, height: 22 }} aria-hidden>
                  <UserRoundX className="i" style={{ width: 13, height: 13 }} />
                </span>
                <span>Niemand</span>
              </button>
            </div>
          </>
        )}
        <div className="pw-menue-fuss">
          <button type="button" className="btn ghost small" onClick={onOpen} data-erst={sperre ? '' : undefined}>
            <SquareArrowOutUpRight className="i" aria-hidden /> Öffnen
          </button>
          {canManage && (
            <button type="button" className="btn ghost small" onClick={onEdit}>
              <Pencil className="i" aria-hidden /> Bearbeiten
            </button>
          )}
          <span className="spacer" />
          <button type="button" className="btn ghost small" onClick={onClose}>
            Schließen
          </button>
        </div>
      </div>
    </>
  );
}
