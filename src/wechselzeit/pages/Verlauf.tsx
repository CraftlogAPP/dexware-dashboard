// Wechselzeit Web — Verlauf (für alle, wie die App) und Auszug als PDF (Familie Pro): Plan, Anfragen, Nachrichten,
// Ausgaben und Verlauf für einen Zeitraum — z. B. für Beratung oder Mediation. Zeiträume wie der Verlauf-Bildschirm der App.
import { Fragment, useMemo, useState } from 'react';
import { FileDown, Lock } from 'lucide-react';
import { useWz } from '../context';
import { Fehler, ProHinweis, Segmented } from '../parts';
import { buildHtml } from '../pdf';
import { exportRange, logMatch, nameOf, proOffen, type ExportPeriod, type LogFilter } from '../lib/web';
import { addDays, localDay } from '../lib/plan';
import { dayLabel, dayOf, fmtDay, fmtTime } from '../lib/format';
import { logText } from '../lib/describe';
import { openReportWindow, pdfSaveHint } from '../../lib/print';

export function VerlaufPage() {
  const { db, parents, pro } = useWz();
  const today = localDay();
  const [period, setPeriod] = useState<ExportPeriod>('90');
  const [from, setFrom] = useState(addDays(today, -90));
  const [to, setTo] = useState(today);
  const [filter, setFilter] = useState<LogFilter>('all');
  const [limit, setLimit] = useState(80);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const names = { a: parents.a.name, b: parents.b.name };
  const logs = useMemo(() => [...db.logs].filter((l) => logMatch(l.kind, filter)).sort((a, b) => b.at.localeCompare(a.at)), [db, filter]);
  const shown = logs.slice(0, limit);
  const open = proOffen(pro);

  function exportPdf() {
    setError(null);
    setHint(null);
    if (!open) return;
    const range = exportRange(period, today, { from, to });
    if (!range) return setError('Bitte Von und Bis wählen — Bis darf nicht vor Von liegen.');
    const ok = openReportWindow(buildHtml(db, range));
    if (!ok) return setError('Der Browser hat das Fenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
    setHint(`Auszug ${fmtDay(range.from)} bis ${fmtDay(range.to)} geöffnet. ${pdfSaveHint()}`);
  }

  let lastDay = '';
  return (
    <div className="wz-page wz-narrow">
      <header className="wz-head">
        <div>
          <h1>Verlauf &amp; PDF</h1>
          <p className="muted">Alles, was passiert ist — nicht änderbar, Zeiten vom Server.</p>
        </div>
      </header>

      <section className="wz-card wz-export" aria-label="Auszug als PDF">
        <h2>Auszug als PDF</h2>
        <p className="muted small">Plan, Anfragen, Nachrichten, Ausgaben und Verlauf — z. B. für Beratung oder Mediation. Ohne rechtliche Bewertung.</p>
        <Segmented
          label="Zeitraum"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '30', label: '30 Tage' },
            { value: '90', label: '3 Monate' },
            { value: '365', label: '12 Monate' },
            { value: 'own', label: 'Eigener' },
          ]}
        />
        {period === 'own' && (
          <div className="wz-form-row">
            <label className="field">
              Von
              <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="field">
              Bis
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
        )}
        {open ? (
          <button type="button" className="btn" onClick={exportPdf}>
            <FileDown className="i" aria-hidden /> PDF erstellen
          </button>
        ) : (
          <>
            <button type="button" className="btn ghost" disabled>
              <Lock className="i" aria-hidden /> PDF erstellen (Familie Pro)
            </button>
            <ProHinweis text="Der Auszug als PDF gehört zu Familie Pro." />
          </>
        )}
        <Fehler text={error} onClose={() => setError(null)} />
        {hint && <p className="info-box">{hint}</p>}
      </section>

      <h2 className="wz-section">Verlauf</h2>
      <Segmented
        label="Verlauf filtern"
        value={filter}
        onChange={(v) => {
          setFilter(v);
          setLimit(80);
        }}
        options={[
          { value: 'all', label: 'Alles' },
          { value: 'plan', label: 'Plan' },
          { value: 'message', label: 'Nachrichten' },
          { value: 'expense', label: 'Ausgaben' },
        ]}
      />
      {!shown.length ? (
        <p className="muted wz-none">Noch nichts im Verlauf.</p>
      ) : (
        <div className="wz-card wz-log">
          {shown.map((l) => {
            const day = dayOf(l.at) ?? '';
            const head = day !== lastDay;
            lastDay = day;
            return (
              <Fragment key={l.id}>
                {head && <div className="wz-log-day">{day ? dayLabel(day) : ''}</div>}
                <div className="wz-log-row">
                  <span className="wz-time">{fmtTime(l.at)}</span>
                  <span>{logText(l, names, l.actor_id ? nameOf(db, l.actor_id) : 'System')}</span>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {logs.length > limit && (
        <button type="button" className="btn ghost small wz-older" onClick={() => setLimit(limit + 100)}>
          Ältere anzeigen
        </button>
      )}
    </div>
  );
}
