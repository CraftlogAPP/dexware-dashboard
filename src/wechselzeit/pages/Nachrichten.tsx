// Wechselzeit Web — Nachrichten: ein Verlauf je Familie, nicht änderbar und nicht löschbar (Server erzwingt es).
// Schreiben nur Text (Fotos gehören zu Familie Pro und kommen aus der App), Thema optional. Zeitstempel und Absender
// setzt der Server. Beim Ansehen werden Nachrichten des anderen als gelesen markiert (insert message_read wie die App).
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Lock, Send } from 'lucide-react';
import { useWz } from '../context';
import { Fehler, Photos } from '../parts';
import { kennungFuer, markRead, sendMessage, type Merker } from '../data';
import { readAt, unreadIds } from '../lib/web';
import { dayLabel, dayOf, fmtTime, TOPICS, topicLabel } from '../lib/format';
import { errorText } from '../lib/errors';
import type { Topic } from '../types';

const PAGE = 150;

export function NachrichtenPage() {
  const { db, userId, me, parents, client, refresh, alone } = useWz();
  const [text, setText] = useState('');
  const [topic, setTopic] = useState<Topic | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const endRef = useRef<HTMLDivElement>(null);
  const kennung: Merker = useRef<Merker['current']>(null);
  const list = db.messages;
  const shown = list.slice(Math.max(0, list.length - limit));
  const unread = useMemo(() => unreadIds(db, userId), [db, userId]);
  const unreadKey = unread.join(',');

  // Gelesen markieren, sobald die Seite offen und sichtbar ist (einmal je neuer Nachricht)
  useEffect(() => {
    if (!unread.length || document.visibilityState !== 'visible') return;
    let alive = true;
    markRead(client, userId, unread)
      .then(() => alive && refresh())
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, userId, unreadKey]);

  // Beim Öffnen und nach neuen Nachrichten ans Ende springen
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [list.length]);

  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const id = kennungFuer(kennung, [text.trim(), topic]);
      // Steht sie nach einem Versuch ohne Antwort schon im Verlauf, ist nichts mehr zu senden
      if (!db.messages.some((m) => m.id === id)) await sendMessage(client, db.family.id, text, topic || null, id);
      kennung.current = null;
      setText('');
      setTopic('');
      refresh();
    } catch (e) {
      setError(errorText(e));
      refresh(); // vielleicht kam sie an und nur die Antwort fehlt: dann steht sie jetzt im Verlauf
    } finally {
      setBusy(false);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void send();
    }
  }

  let lastDay = '';
  return (
    <div className="wz-page wz-narrow wz-chat-page">
      <header className="wz-head">
        <div>
          <h1>Nachrichten</h1>
          <p className="muted">
            <Lock className="i wz-inline-i" aria-hidden /> Nachrichten lassen sich nicht ändern oder löschen. Die Uhrzeit kommt vom Server.
          </p>
        </div>
      </header>
      {alone && <div className="info-box">Du nutzt Wechselzeit gerade allein — Nachrichten sind dann deine Notizen, bis der andere Elternteil beitritt.</div>}

      <section className="wz-card wz-chat" aria-label="Nachrichtenverlauf" aria-live="polite">
        {list.length > shown.length && (
          <button type="button" className="btn ghost small wz-older" onClick={() => setLimit(limit + PAGE)}>
            Ältere Nachrichten anzeigen ({list.length - shown.length})
          </button>
        )}
        {!list.length && <p className="muted wz-none">Noch keine Nachrichten. Schreib die erste — sie bleibt für euch beide nachvollziehbar.</p>}
        {shown.map((m) => {
          const day = dayOf(m.created_at) ?? '';
          const head = day !== lastDay;
          lastDay = day;
          const mine = m.sender_id === userId;
          const sender = db.members.find((x) => x.user_id === m.sender_id);
          const p = sender ? parents[sender.slot] : null;
          const read = mine ? readAt(db, m.id, m.sender_id) : null;
          return (
            <Fragment key={m.id}>
              {head && <div className="wz-chat-day">{day ? dayLabel(day) : ''}</div>}
              <div className={`wz-msg${mine ? ' mine' : ''}${p ? ` wz-tint-${p.slot}` : ' wz-msg-gone'}`}>
                <div className="wz-msg-meta">
                  <b>{mine ? 'Du' : (p?.name ?? 'Ehemaliges Mitglied')}</b>
                  {m.topic ? <span className="wz-topic">{topicLabel(m.topic)}</span> : null}
                  <span>{fmtTime(m.created_at)} Uhr</span>
                </div>
                <div className="wz-msg-body">{m.body}</div>
                {m.photos?.length ? <Photos paths={m.photos} label="Foto" /> : null}
                {mine && !alone && <div className="wz-msg-read">{read ? `gelesen ${dayOf(read) === day ? '' : `${dayLabel(dayOf(read) ?? '')}, `}${fmtTime(read)} Uhr` : 'noch nicht gelesen'}</div>}
              </div>
            </Fragment>
          );
        })}
        <div ref={endRef} />
      </section>

      <Fehler text={error} onClose={() => setError(null)} />
      <form
        className="wz-card wz-compose"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="wz-compose-row">
          <label className="field wz-topic-field">
            Thema
            <select value={topic} onChange={(e) => setTopic(e.target.value as Topic | '')}>
              <option value="">ohne Thema</option>
              {TOPICS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <span className="muted small wz-compose-as">als {parents[me.slot].name}</span>
        </div>
        <label className="field">
          Nachricht
          <textarea rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} placeholder="Sachlich und kurz — z. B. „Übergabe am Freitag erst um 18:30?“" />
        </label>
        <div className="wz-actions">
          <button type="submit" className="btn" disabled={busy || !text.trim()}>
            <Send className="i" aria-hidden /> {busy ? 'Wird gesendet …' : 'Senden'}
          </button>
          <span className="muted small">Strg + Enter sendet. Fotos schickst du aus der App (Familie Pro).</span>
        </div>
      </form>
    </div>
  );
}
