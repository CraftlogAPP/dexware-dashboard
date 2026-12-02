// Wechselzeit Web — Anfragen (Tausch, Ferien/Ausnahme, neues Muster): beantworten, eigene zurückziehen, Erledigtes ansehen.
// Annehmen/Ablehnen nur über RPC swap_answer (nur der ANDERE, nur offen; bei Annahme ändert der Server den Plan),
// Zurückziehen über swap_withdraw. Neue Anfragen stellt man in der App (Tage im Kalender antippen).
import { useState } from 'react';
import { Check, Undo2, X } from 'lucide-react';
import { Modal } from '../../components/form';
import { useWz } from '../context';
import { Fehler } from '../parts';
import { answerSwap, withdrawSwap } from '../data';
import { swapGroups } from '../lib/web';
import { STATUS_TEXT, swapSummary, swapTitle } from '../lib/describe';
import { ago, fmtStamp } from '../lib/format';
import { errorText } from '../lib/errors';
import { nameOf } from '../lib/web';
import type { SwapRequest } from '../types';

export function AnfragenPage() {
  const { db, userId, parents, alone, client, refresh } = useWz();
  const g = swapGroups(db.swaps, userId);
  const names = { a: parents.a.name, b: parents.b.name };
  const [answer, setAnswer] = useState<{ s: SwapRequest; accept: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function withdraw(s: SwapRequest) {
    if (!window.confirm(`„${swapTitle(s)}“ zurückziehen? Die Anfrage bleibt im Verlauf sichtbar.`)) return;
    setBusy(s.id);
    setError(null);
    try {
      await withdrawSwap(client, s.id);
      refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  }

  const card = (s: SwapRequest, actions: 'answer' | 'withdraw' | null) => (
    <article key={s.id} className={`wz-card wz-req${s.status !== 'open' ? ' is-done' : ''}`}>
      <div className="wz-req-top">
        <b className="wz-req-title">{swapTitle(s)}</b>
        <span className={`wz-pill wz-pill-${s.status}`}>{STATUS_TEXT[s.status]}</span>
      </div>
      <p className="wz-req-sum">{swapSummary(s, names)}</p>
      {s.reason ? <p className="wz-quote">„{s.reason}“</p> : null}
      <p className="muted small">
        von {nameOf(db, s.requested_by)} · {ago(s.created_at)}
        {s.answered_at ? ` · ${s.status === 'withdrawn' ? 'zurückgezogen' : 'beantwortet'} ${fmtStamp(s.answered_at)}${s.answered_by && s.status !== 'withdrawn' ? ` von ${nameOf(db, s.answered_by)}` : ''}` : ''}
      </p>
      {s.answer_note ? <p className="wz-quote">„{s.answer_note}“</p> : null}
      {actions === 'answer' && (
        <div className="wz-actions">
          <button type="button" className="btn" disabled={busy === s.id} onClick={() => setAnswer({ s, accept: true })}>
            <Check className="i" aria-hidden /> Annehmen
          </button>
          <button type="button" className="btn ghost" disabled={busy === s.id} onClick={() => setAnswer({ s, accept: false })}>
            <X className="i" aria-hidden /> Ablehnen
          </button>
        </div>
      )}
      {actions === 'withdraw' && (
        <div className="wz-actions">
          <button type="button" className="btn ghost small" disabled={busy === s.id} onClick={() => void withdraw(s)}>
            <Undo2 className="i" aria-hidden /> Zurückziehen
          </button>
        </div>
      )}
    </article>
  );

  return (
    <div className="wz-page wz-narrow">
      <header className="wz-head">
        <div>
          <h1>Anfragen</h1>
          <p className="muted">Tausch, Ferien und neue Muster — angenommen ändert sich der Plan für beide.</p>
        </div>
      </header>
      <Fehler text={error} onClose={() => setError(null)} />
      {alone && (
        <div className="info-box">
          Du nutzt Wechselzeit gerade allein — Änderungen am Plan gelten in der App sofort, Anfragen gibt es erst zu zweit.
        </div>
      )}

      <h2 className="wz-section">Wartet auf dich</h2>
      {g.toMe.length ? g.toMe.map((s) => card(s, 'answer')) : <p className="muted wz-none">Nichts offen.</p>}

      {g.mine.length > 0 && (
        <>
          <h2 className="wz-section">Deine offenen Anfragen</h2>
          {g.mine.map((s) => card(s, 'withdraw'))}
        </>
      )}

      <h2 className="wz-section">Erledigt</h2>
      {g.done.length ? g.done.slice(0, 60).map((s) => card(s, null)) : <p className="muted wz-none">Noch keine.</p>}
      {g.done.length > 60 && <p className="muted small">Ältere Anfragen stehen im Verlauf und im Auszug (PDF).</p>}

      <p className="muted small wz-hint">Eine neue Anfrage stellst du in der App: im Kalender einen Tag antippen → „Tausch für diesen Tag anfragen“ bzw. „Ferien / Ausnahme ab diesem Tag“.</p>

      {answer && (
        <AnswerDialog
          s={answer.s}
          accept={answer.accept}
          summary={swapSummary(answer.s, names)}
          onClose={() => setAnswer(null)}
          onDone={() => {
            setAnswer(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function AnswerDialog({ s, accept, summary, onClose, onDone }: { s: SwapRequest; accept: boolean; summary: string; onClose: () => void; onDone: () => void }) {
  const { client } = useWz();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    try {
      await answerSwap(client, s.id, accept, note);
      onDone();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }
  return (
    <Modal title={accept ? `${swapTitle(s)} annehmen?` : `${swapTitle(s)} ablehnen?`} onClose={onClose} dirty={note.trim().length > 0}>
      <p>{summary}</p>
      <p className="muted small">
        {accept
          ? 'Mit dem Annehmen ändert sich der Plan für euch beide. Die Antwort lässt sich danach nicht mehr ändern.'
          : 'Der Plan bleibt, wie er ist. Die Antwort lässt sich danach nicht mehr ändern.'}
      </p>
      <label className="field">
        Kurze Notiz (freiwillig)
        <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={accept ? 'z. B. Passt, danke!' : 'z. B. Da habe ich schon etwas vor.'} />
      </label>
      {error && <div className="error-box">{error}</div>}
      <div className="wz-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => void go()}>
          {busy ? 'Wird gesendet …' : accept ? 'Annehmen' : 'Ablehnen'}
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Abbrechen
        </button>
      </div>
    </Modal>
  );
}
