// Wechselzeit Web — Plan (Startseite): „Heute bei …“, nächste Übergabe, Monatskalender je Kind und das Tagesblatt.
// Rechnung wie die App (lib/plan.ts): Ein Tag gehört dem Elternteil, bei dem das Kind die Nacht verbringt.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Clock, MapPin, Repeat } from 'lucide-react';
import { useWz } from '../context';
import { ParentDot, Segmented } from '../parts';
import { addDays, holderAt, isHandoverDay, localDay, makeResolver, monthGrid, nextHandover, nightsShare, shiftMonth, splitDay, handoverTimeOn } from '../lib/plan';
import { dayLabel, dayOf, fmtTime, longDay, monthTitle, shortDay, WD_SHORT } from '../lib/format';
import { eventsOfChild, eventsOn, monthRange, swapGroups } from '../lib/web';
import type { WpEvent } from '../types';

const OVERRIDE_KIND = { holiday: 'Ferien', swap: 'Tausch', other: 'Ausnahme' } as const;

export function PlanPage() {
  const { db, kids, parents, userId, base, bezug } = useWz();
  const now = new Date();
  const today = localDay(now);
  const [childSel, setChildSel] = useState<string | null>(null);
  const childId = childSel && kids.some((k) => k.id === childSel) ? childSel : (kids[0]?.id ?? null);
  const kid = kids.find((k) => k.id === childId);
  const [ym, setYm] = useState<[number, number]>([now.getFullYear(), now.getMonth() + 1]);
  const [picked, setPicked] = useState<string>(today);

  const resolve = useMemo(() => makeResolver(db.patterns, db.overrides, childId), [db, childId]);
  const events = useMemo(() => eventsOfChild(db.events, childId), [db, childId]);
  const eventDays = useMemo(() => new Set(events.map((e) => dayOf(e.starts_at)).filter(Boolean)), [events]);
  const hasPlan = db.patterns.some((p) => p.child_id === null || p.child_id === childId);
  const holder = holderAt(now, childId, db.patterns, db.overrides);
  const next = nextHandover(now, childId, db.patterns, db.overrides);
  const toMe = swapGroups(db.swaps, userId).toMe;
  const holderP = holder ? parents[holder] : null;
  const range = monthRange(ym[0], ym[1]);
  const share = nightsShare(range.from, range.to, resolve);

  return (
    <div className="wz-page">
      <header className="wz-head">
        <div>
          <h1>Plan</h1>
          {kids.length === 1 && kid ? <p className="muted">für {kid.name}</p> : null}
        </div>
        {kids.length > 1 && (
          <Segmented label="Kind wählen" value={childId ?? ''} onChange={(v) => setChildSel(v)} options={kids.map((k) => ({ value: k.id, label: k.name }))} />
        )}
      </header>

      {!hasPlan ? (
        <div className="wz-card wz-empty-card">
          <h2>Noch kein Betreuungsplan</h2>
          <p className="muted">{bezug ? 'Die Eltern haben noch keinen Betreuungsplan eingetragen.' : 'Wähle in der App unter Plan ein Muster wie „Woche / Woche“ — dann siehst du hier jeden Tag in der Farbe des Elternteils.'}</p>
        </div>
      ) : (
        <section className={`wz-hero${holderP ? ` wz-tint-${holderP.slot}` : ''}`} aria-label="Heute">
          <div className="wz-hero-row">
            {holderP && <ParentDot p={holderP} size={52} />}
            <div>
              <div className="wz-label">{kids.length > 1 ? `${kid?.name ?? ''} ist heute bei` : 'Heute bei'}</div>
              <div className="wz-display">{holderP ? holderP.name : 'Offen'}</div>
            </div>
          </div>
          {next && (
            <button type="button" className="wz-hero-next" onClick={() => jumpTo(next.day)}>
              <Clock className="i" aria-hidden />
              <span>
                Nächste Übergabe:{' '}
                <b>
                  {dayLabel(next.day) === 'Heute' || dayLabel(next.day) === 'Morgen' ? dayLabel(next.day) : shortDay(next.day)}, {next.time} Uhr
                </b>{' '}
                zu {parents[next.to].name}
                {next.place ? ` · ${next.place}` : ''}
              </span>
            </button>
          )}
        </section>
      )}

      {toMe.length > 0 && (
        <Link to={`${base}/anfragen`} className="wz-banner">
          <Repeat className="i" aria-hidden />
          <span>{toMe.length === 1 ? '1 Anfrage wartet auf deine Antwort' : `${toMe.length} Anfragen warten auf deine Antwort`}</span>
          <b>Ansehen</b>
        </Link>
      )}

      <div className="wz-plan-grid">
        <section className="wz-card wz-cal-card" aria-label="Monatskalender">
          <div className="wz-cal-head">
            <button type="button" className="btn ghost small" onClick={() => setYm(shiftMonth(ym[0], ym[1], -1))} aria-label="Monat zurück">
              <ChevronLeft className="i" aria-hidden />
            </button>
            <h2>{monthTitle(ym[0], ym[1])}</h2>
            <button type="button" className="btn ghost small" onClick={() => setYm(shiftMonth(ym[0], ym[1], 1))} aria-label="Monat vor">
              <ChevronRight className="i" aria-hidden />
            </button>
            <button type="button" className="btn ghost small wz-today-btn" onClick={() => jumpTo(today)}>
              Heute
            </button>
          </div>
          <div className="wz-cal" role="grid" aria-label={monthTitle(ym[0], ym[1])}>
            <div className="wz-cal-row wz-cal-wd" role="row">
              {WD_SHORT.map((w) => (
                <span key={w} role="columnheader">
                  {w}
                </span>
              ))}
            </div>
            {monthGrid(ym[0], ym[1]).map((week, wi) => (
              <div className="wz-cal-row" role="row" key={wi}>
                {week.map((d, di) => {
                  if (!d) return <span key={di} className="wz-day wz-day-empty" role="gridcell" />;
                  const r = resolve(d);
                  const p = r ? parents[r.slot] : null;
                  const handover = isHandoverDay(d, resolve);
                  const cls = [
                    'wz-day',
                    p ? `wz-tint-${p.slot}` : 'wz-day-open',
                    d === today ? 'is-today' : '',
                    d === picked ? 'is-picked' : '',
                    d < today ? 'is-past' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  const label = `${longDay(d)}: ${p ? `Nacht bei ${p.name}` : 'offen'}${r?.source === 'override' ? ', Ausnahme' : ''}${handover ? ', Übergabe' : ''}${eventDays.has(d) ? ', mit Termin' : ''}`;
                  return (
                    <button key={d} type="button" role="gridcell" className={cls} onClick={() => setPicked(d)} aria-label={label} aria-pressed={d === picked}>
                      <span className="wz-day-n">{splitDay(d)![2]}</span>
                      {p && (
                        <span className="wz-day-l">
                          {p.letter.slice(0, 2)}
                          {r?.source === 'override' ? '*' : ''}
                        </span>
                      )}
                      {handover && <span className="wz-day-hand" aria-hidden />}
                      {eventDays.has(d) && <span className="wz-day-ev" aria-hidden />}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="wz-legend">
            <span>
              <ParentDot p={parents.a} size={18} /> {parents.a.name}
            </span>
            <span>
              <ParentDot p={parents.b} size={18} /> {parents.b.name}
            </span>
            <span className="muted">* Ausnahme/Tausch</span>
            <span className="muted">
              <span className="wz-legend-ev" aria-hidden /> Termin
            </span>
            <span className="muted">
              <span className="wz-legend-hand" aria-hidden /> Übergabe
            </span>
          </div>
          <div className="wz-share" aria-label={`Nächte im ${monthTitle(ym[0], ym[1])}`}>
            <div className="wz-label">Nächte im {monthTitle(ym[0], ym[1])}</div>
            {share.a + share.b > 0 ? (
              <>
                <div className="wz-bar" aria-hidden>
                  <span className="wz-bar-a" style={{ flex: share.a }} />
                  <span className="wz-bar-b" style={{ flex: share.b }} />
                </div>
                <div className="wz-share-nums">
                  <span>
                    {parents.a.name}: <b>{share.a}</b>
                  </span>
                  <span>
                    {parents.b.name}: <b>{share.b}</b>
                  </span>
                  {share.open > 0 && <span className="muted">ohne Plan: {share.open}</span>}
                </div>
              </>
            ) : (
              <p className="muted small">In diesem Monat gibt es noch keinen Plan.</p>
            )}
          </div>
        </section>

        <DaySheet day={picked} childId={childId} events={eventsOn(events, picked)} />
      </div>
    </div>
  );

  function jumpTo(day: string) {
    const p = splitDay(day);
    if (p) setYm([p[0], p[1]]);
    setPicked(day);
  }
}

/** Tagesblatt: wer hat die Nacht, Übergabe, Ausnahme mit Notiz, Termine des Tages. */
function DaySheet({ day, childId, events }: { day: string; childId: string | null; events: WpEvent[] }) {
  const { db, parents, kids, bezug } = useWz();
  const resolve = makeResolver(db.patterns, db.overrides, childId);
  const r = resolve(day);
  const y = resolve(addDays(day, -1));
  const p = r ? parents[r.slot] : null;
  const handover = !!r && !!y && r.slot !== y.slot;
  const time = handoverTimeOn(day, childId, db.patterns);
  const place = r?.pattern?.handover_place ?? null;
  const o = r?.override ?? null;
  const kidName = (id: string | null) => (id ? kids.find((k) => k.id === id)?.name : null);
  return (
    <aside className="wz-card wz-daysheet" aria-label={`Tag ${longDay(day)}`}>
      <div className="wz-label">{dayLabel(day)}</div>
      <h2 className="wz-day-title">{longDay(day)}</h2>
      <div className={`wz-night${p ? ` wz-tint-${p.slot}` : ''}`}>
        {p ? <ParentDot p={p} size={34} /> : null}
        <div>
          <b>{p ? `Nacht bei ${p.name}` : 'Für diesen Tag gibt es keinen Plan.'}</b>
          {handover && y && (
            <div className="small">
              Übergabe {time} Uhr von {parents[y.slot].name} zu {parents[r!.slot].name}
              {place ? (
                <>
                  {' '}
                  · <MapPin className="i wz-inline-i" aria-hidden /> {place}
                </>
              ) : null}
            </div>
          )}
        </div>
      </div>
      {o && (
        <div className="wz-override">
          <b>{OVERRIDE_KIND[o.kind] ?? 'Ausnahme'}</b>
          {o.from_date !== o.to_date ? ` ${shortDay(o.from_date)} – ${shortDay(o.to_date)}` : ''}
          {o.note ? <div className="small">„{o.note}“</div> : null}
        </div>
      )}
      <h3 className="wz-sub">Termine</h3>
      {events.length ? (
        <ul className="wz-list">
          {events.map((e) => (
            <li key={e.id}>
              <span className="wz-time">{fmtTime(e.starts_at)}</span>
              <div>
                <b>{e.title}</b>
                {kids.length > 1 && kidName(e.child_id) ? <span className="muted"> · {kidName(e.child_id)}</span> : null}
                {e.place ? <div className="small muted">{e.place}</div> : null}
                {(e.bring_slot || e.pickup_slot) && (
                  <div className="small muted">
                    {e.bring_slot ? `bringt: ${parents[e.bring_slot].name}` : ''}
                    {e.bring_slot && e.pickup_slot ? ' · ' : ''}
                    {e.pickup_slot ? `holt: ${parents[e.pickup_slot].name}` : ''}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">Keine Termine an diesem Tag.</p>
      )}
      {bezug ? null : <p className="muted small wz-hint">Tausch oder Ferien anfragen: in der App diesen Tag im Kalender antippen.</p>}
    </aside>
  );
}
