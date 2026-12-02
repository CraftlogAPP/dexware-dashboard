// Wechselzeit Web — Termine des Kindes (Arzt, Schule, Training, Geburtstag): kommende und vergangene, nur lesen.
// Eintragen und Ändern bleibt in der App (mit Erinnerung am Handy).
import { useState } from 'react';
import { useWz } from '../context';
import { splitEvents } from '../lib/web';
import { dayLabel, dayOf, fmtTime, shortDay } from '../lib/format';
import type { WpEvent } from '../types';

export function TerminePage() {
  const { db, bezug } = useWz();
  const { upcoming, past } = splitEvents(db.events);
  const [showPast, setShowPast] = useState(false);
  return (
    <div className="wz-page wz-narrow">
      <header className="wz-head">
        <div>
          <h1>Termine</h1>
          <p className="muted">{bezug ? 'Arzt, Schule, Training, Geburtstage — nur lesen.' : 'Arzt, Schule, Training, Geburtstage — eintragen und ändern in der App.'}</p>
        </div>
      </header>
      <h2 className="wz-section">Demnächst</h2>
      {upcoming.length ? <EventList list={upcoming} /> : <p className="muted wz-none">Keine kommenden Termine.</p>}
      {past.length > 0 && (
        <>
          <h2 className="wz-section">Vergangen</h2>
          {showPast ? (
            <EventList list={past.slice(0, 100)} />
          ) : (
            <button type="button" className="btn ghost small" onClick={() => setShowPast(true)}>
              {past.length === 1 ? '1 vergangenen Termin anzeigen' : `${past.length} vergangene Termine anzeigen`}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function EventList({ list }: { list: WpEvent[] }) {
  const { parents, kids } = useWz();
  const kidName = (id: string | null) => (id ? kids.find((k) => k.id === id)?.name : null);
  return (
    <div className="wz-card wz-events">
      {list.map((e) => {
        const day = dayOf(e.starts_at) ?? '';
        const lbl = dayLabel(day);
        return (
          <div key={e.id} className="wz-event">
            <div className="wz-event-when">
              <b>{lbl === 'Heute' || lbl === 'Morgen' || lbl === 'Gestern' ? lbl : shortDay(day)}</b>
              <span>
                {fmtTime(e.starts_at)}
                {e.ends_at ? `–${fmtTime(e.ends_at)}` : ''} Uhr
              </span>
            </div>
            <div className="wz-event-what">
              <b>{e.title}</b>
              {kids.length > 1 && kidName(e.child_id) ? <span className="muted"> · {kidName(e.child_id)}</span> : null}
              {e.place ? <div className="small muted">{e.place}</div> : null}
              {(e.bring_slot || e.pickup_slot) && (
                <div className="small">
                  {e.bring_slot ? `bringt: ${parents[e.bring_slot].name}` : ''}
                  {e.bring_slot && e.pickup_slot ? ' · ' : ''}
                  {e.pickup_slot ? `holt: ${parents[e.pickup_slot].name}` : ''}
                </div>
              )}
              {e.note ? <div className="small muted wz-pre">{e.note}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
