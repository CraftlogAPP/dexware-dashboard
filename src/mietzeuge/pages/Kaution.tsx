// Mietzeuge Web — Kaution der gewählten Wohnung: Stand und Zeitplan nach dem Auszug nach Landesregel (DE/AT/CH,
// Richtwerte, keine Rechtsberatung; andere Länder neutral) — dieselbe Rechnung wie die App (lib/deposit.ts). Eintragen/ändern in der App.
import { landName } from '../../lib/landName';
import { useMz } from '../context';
import { Pill } from '../parts';
import { protocolsOf } from '../lib/akte';
import { auszugLautProtokoll, depositRule, depositStatus } from '../lib/deposit';
import { hatLandesrecht } from '../lib/landRegeln';
import { daysUntil, fmtDay, money, relDays } from '../lib/util';
import { DEPOSIT_KINDS } from '../types';

export function KautionPage() {
  const { flat, akte, land, app } = useMz();
  if (!flat) return <p className="muted">Noch keine Wohnung — leg sie in der {app.name}-App an.</p>;
  const st = depositStatus(flat, land, undefined, auszugLautProtokoll(protocolsOf(akte, flat.id)));
  const rule = depositRule(land, flat.deposit_kind);
  return (
    <div className="mz-page mz-narrow">
      <header className="mz-head">
        <div>
          <h1>Kaution</h1>
          <p className="muted">{flat.name} — Betrag, Rückzahlung und wann du nachfragen solltest.</p>
        </div>
      </header>

      <section className={`mz-card mz-dep mz-tone-${st.tone}`} aria-label="Stand der Kaution">
        <div className="mz-label">Stand</div>
        <h2 className="mz-dep-title">{st.title}</h2>
        <p>{st.text}</p>
        {st.state === 'date_missing' && <p className="muted small">Das Datum trägst du in der {app.name}-App ein, bei der Kaution.</p>}
        <dl className="mz-dl">
          <dt>Kaution</dt>
          <dd>{flat.deposit_amount ? `${money(flat.deposit_amount, land, 2)} · ${(DEPOSIT_KINDS[flat.deposit_kind ?? 'cash'] ?? DEPOSIT_KINDS.cash).label}` : '–'}</dd>
          <dt>Gezahlt am</dt>
          <dd>{flat.deposit_paid_on ? fmtDay(flat.deposit_paid_on) : '–'}</dd>
          <dt>Auszug</dt>
          <dd>{flat.move_out ? fmtDay(flat.move_out) : 'noch nicht eingetragen'}</dd>
          <dt>Zurückgezahlt</dt>
          <dd>
            {flat.deposit_returned_amount != null ? money(flat.deposit_returned_amount, land, 2) : '–'}
            {flat.deposit_returned_on ? ` am ${fmtDay(flat.deposit_returned_on)}` : ''}
          </dd>
          {st.open !== null && (
            <>
              <dt>Noch offen</dt>
              <dd>
                <b>{money(st.open, land, 2)}</b>
              </dd>
            </>
          )}
        </dl>
      </section>

      {st.timeline.length > 0 && (
        <section className="mz-card" aria-label="Zeitplan">
          <h2>Zeitplan nach dem Auszug</h2>
          <ol className="mz-timeline">
            {st.timeline.map((t) => (
              <li key={t.day + t.title} className={t.done ? 'is-done' : undefined}>
                <div className="mz-tl-when">
                  <b>{fmtDay(t.day)}</b>
                  <span className="muted small">{relDays(daysUntil(t.day))}</span>
                </div>
                <div>
                  <b>{t.title}</b>
                  <div className="small muted">{t.text}</div>
                </div>
                {t.done ? <Pill tone="muted">fällig</Pill> : null}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="mz-card" aria-label={`Regeln ${land}`}>
        <h2>{hatLandesrecht(land) ? `Was gilt (${landName(land)})?` : 'Was gilt für die Kaution?'}</h2>
        <p>
          <b>Höhe:</b> {rule.max}
        </p>
        <p>
          <b>Rückzahlung:</b> {rule.returns}
        </p>
        <p className="muted small">{rule.source}</p>
      </section>
    </div>
  );
}
