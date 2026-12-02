// Mietzeuge Web — Mängel während der Mietzeit (gewählte Wohnung): Status, gefunden/gemeldet, Frist mit Ampel, Fotos.
// Nur ansehen — Mängelanzeige (Brief) und Status ändern in der App.
import { useMz } from '../context';
import { Photos, Pill } from '../parts';
import { defectsOf } from '../lib/akte';
import { dueTone, fmtDay, relDays, daysUntil } from '../lib/util';
import { DEFECT_STATUS } from '../types';

export function MaengelPage() {
  const { flat, akte, app } = useMz();
  if (!flat) return <p className="muted">Noch keine Wohnung — leg sie in der {app.name}-App an.</p>;
  const list = defectsOf(akte, flat.id);
  const roomName = (id?: string | null) => (id ? akte.rooms.find((r) => r.id === id)?.name : null);
  const open = list.filter((d) => d.status !== 'fixed');
  const fixed = list.filter((d) => d.status === 'fixed');
  return (
    <div className="mz-page mz-narrow">
      <header className="mz-head">
        <div>
          <h1>Mängel</h1>
          <p className="muted">{flat.name} — Mängel während der Mietzeit. Melden und Status ändern in der App.</p>
        </div>
      </header>
      {!list.length && (
        <div className="mz-card mz-empty-card">
          <h2>Keine Mängel eingetragen</h2>
          <p className="muted">Tropft der Hahn oder klemmt das Fenster? In der App festhalten — mit Foto und Frist für den Vermieter.</p>
        </div>
      )}
      {(
        [
          ['Offen', open],
          ['Behoben', fixed],
        ] as const
      ).map(([title, items]) =>
        items.length ? (
          <section key={title}>
            <h2 className="mz-section">{title}</h2>
            <div className="mz-list">
              {items.map((d) => {
                const st = DEFECT_STATUS[d.status] ?? DEFECT_STATUS.open;
                const tone = d.status === 'fixed' ? 'green' : d.deadline ? dueTone(d.deadline) : st.tone;
                return (
                  <article key={d.id} className="mz-card mz-defect">
                    <div className="mz-item-head">
                      <b>{d.title}</b>
                      <Pill tone={st.tone}>{st.label}</Pill>
                    </div>
                    <div className="small muted mz-defect-meta">
                      {roomName(d.room_id) ? <span>{roomName(d.room_id)}</span> : null}
                      <span>gefunden {fmtDay(d.found_on)}</span>
                      {d.reported_on ? <span>gemeldet {fmtDay(d.reported_on)}</span> : null}
                      {d.fixed_on ? <span>behoben {fmtDay(d.fixed_on)}</span> : null}
                    </div>
                    {d.deadline && d.status !== 'fixed' ? (
                      <div className="small">
                        <Pill tone={tone === 'muted' ? 'muted' : tone}>
                          Frist {fmtDay(d.deadline)} · {relDays(daysUntil(d.deadline))}
                        </Pill>
                      </div>
                    ) : null}
                    {d.description ? <p className="mz-notes">{d.description}</p> : null}
                    <Photos files={d.files} />
                  </article>
                );
              })}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}
