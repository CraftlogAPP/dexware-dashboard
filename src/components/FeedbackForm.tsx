import { useEffect, useState } from 'react';
import { Bug, Check, Lightbulb } from 'lucide-react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAppAuth } from '../auth/AppAuthContext';
import { useAsync } from './ui';
import { fmtDate } from '../lib/format';
import { zentralMeine, zentralNichtDa, zentralSenden } from '../lib/feedbackZentral';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/**
 * „Fehler melden“ / „Verbesserung vorschlagen“ im Browser — dasselbe wie in der App (Einstellungen → Support).
 * Server: <App>/supabase/NACHTRAG-FEEDBACK-2026-11-20.sql (send_feedback, my_feedback). Fehlt die Funktion am Server
 * (App noch nicht umgestellt), bleibt nur der Weg per E-Mail.
 */
type Kind = 'fehler' | 'idee';
const MIN = 10;
const MAX = 4000;
const SUPPORT = 'support@dexware.app';

interface Mine {
  id: string;
  kind: Kind;
  body: string;
  created_at: string;
  thanked_at: string | null;
  reward_days: number | null;
  reward_until: string | null;
  reply: string | null;
  resolved_at?: string | null;
  resolved_note?: string | null;
}

const missing = (e: { code?: string; message: string }) => /PGRST202|42883|could not find the function|does not exist/i.test(`${e.code ?? ''} ${e.message}`);

/** Kennt der Server dieser App die Rückmeldungen schon? Sonst bleibt der Menüpunkt verborgen (nur E-Mail wäre irreführend). */
export async function fetchFeedbackAvailable(sb: SupabaseClient): Promise<boolean> {
  const { error } = await sb.rpc('my_feedback');
  return !error || !missing(error);
}

async function fetchMine(sb: SupabaseClient): Promise<Mine[] | 'fehlt'> {
  const { data, error } = await sb.rpc('my_feedback');
  if (error) {
    if (missing(error)) return 'fehlt';
    throw new Error(error.message);
  }
  return (data ?? []) as Mine[];
}

function errorText(message: string): string {
  if (/feedback limit/i.test(message)) return $t('rahmen.components.FeedbackForm.duHastHeuteSchon');
  if (/feedback too short/i.test(message)) return $t('rahmen.components.FeedbackForm.bitteBeschreibEsIn', { MIN });
  if (/feedback too long/i.test(message)) return $t('rahmen.components.FeedbackForm.derTextIstZu', { MAX });
  return $t('rahmen.components.FeedbackForm.dieMeldungKonnteGerade');
}

/** `zentral`: Apps ohne eigenen Nachtrag (KfzDex, SchutzDex, CraftDex, DokuDex, TourDex) — gemeinsame Funktion app-feedback, ohne Pro-Tage */
export function FeedbackForm({ zentral = false }: { zentral?: boolean } = {}) {
  const { app, client, session } = useAppAuth();
  const draftKey = `dex-feedback-${app.id}-${session?.user.id ?? ''}`;
  const [kind, setKind] = useState<Kind>('fehler');
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(draftKey) ?? '';
    } catch {
      return '';
    }
  });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = useAsync<Mine[] | 'fehlt'>(() => (zentral ? zentralMeine(client, app.id) : fetchMine(client)), [client, zentral, app.id]);
  const mailOnly = mine.data === 'fehlt';

  // Entwurf auf diesem Gerät merken (Seite verlassen, Handy gesperrt)
  useEffect(() => {
    try {
      if (text.trim()) localStorage.setItem(draftKey, text);
      else localStorage.removeItem(draftKey);
    } catch {
      /* Entwurf ist nur Komfort */
    }
  }, [text, draftKey]);

  const trimmed = text.trim();
  const tooShort = trimmed.length < MIN;
  const mailto = `mailto:${SUPPORT}?subject=${encodeURIComponent(`${app.name}: ${kind === 'fehler' ? 'Fehler melden' : 'Verbesserungsvorschlag'}`)}${trimmed ? `&body=${encodeURIComponent(trimmed)}` : ''}`;

  const submit = async () => {
    if (busy || tooShort) return;
    setBusy(true);
    setError(null);
    if (zentral) {
      try {
        await zentralSenden(client, app.id, kind, trimmed);
        setSent(true);
        setText('');
        mine.refresh();
      } catch (e) {
        setError(zentralNichtDa(e) ? $t('rahmen.components.FeedbackForm.bitteSchreibUnsPer', { SUPPORT }) : errorText(e instanceof Error ? e.message : ''));
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      const { error: e } = await client.rpc('send_feedback', {
        p_kind: kind,
        p_text: trimmed,
        p_meta: { version: 'Browser', platform: 'web', device: navigator.userAgent.slice(0, 120) },
      });
      if (e) {
        setError(missing(e) ? $t('rahmen.components.FeedbackForm.bitteSchreibUnsPer', { SUPPORT }) : errorText(e.message));
        return;
      }
      setSent(true);
      setText('');
      mine.refresh();
    } catch {
      setError(errorText(''));
    } finally {
      setBusy(false);
    }
  };

  const list = Array.isArray(mine.data) ? mine.data : [];

  return (
    <div className="feedback-form">
      <h1>{$t('rahmen.components.FeedbackForm.rueckmeldung')}</h1>
      <p className="muted">
        {zentral
          ? $t('rahmen.components.FeedbackForm.wirLesenJedeMeldung')
          : $t('rahmen.components.FeedbackForm.wirLesenJedeMeldung2')}
      </p>

      {sent ? (
        <div className="card feedback-done">
          <Check className="i" aria-hidden />
          <b>{$t('rahmen.components.FeedbackForm.dankeIstAngekommen')}</b>
          <p className="muted">
            {zentral
              ? $t('rahmen.components.FeedbackForm.unsereAntwortSiehstDu')
              : $t('rahmen.components.FeedbackForm.obWirUnsMit')}
          </p>
          <button className="btn ghost small" onClick={() => setSent(false)}>
            {$t('rahmen.components.FeedbackForm.nochEtwasMelden')}
          </button>
        </div>
      ) : (
        <>
          <div className="feedback-kinds" role="group" aria-label={$t('rahmen.components.FeedbackForm.artDerMeldung')}>
            <button type="button" className={`feedback-kind fehler ${kind === 'fehler' ? 'active' : ''}`} aria-pressed={kind === 'fehler'} onClick={() => setKind('fehler')}>
              <Bug className="i" aria-hidden />
              <b>{$t('rahmen.components.FeedbackForm.fehlerMelden')}</b>
              <small>{$t('rahmen.components.FeedbackForm.etwasGehtNichtOder')}</small>
            </button>
            <button type="button" className={`feedback-kind idee ${kind === 'idee' ? 'active' : ''}`} aria-pressed={kind === 'idee'} onClick={() => setKind('idee')}>
              <Lightbulb className="i" aria-hidden />
              <b>{$t('rahmen.components.FeedbackForm.verbesserungVorschlagen')}</b>
              <small>{$t('rahmen.components.FeedbackForm.wasFehltDirWas')}</small>
            </button>
          </div>
          {mailOnly ? (
            <a className="btn" href={mailto}>
              {$t('rahmen.components.FeedbackForm.eMailSchreiben')}
            </a>
          ) : (
            <>
              <textarea
                rows={7}
                maxLength={MAX}
                value={text}
                disabled={busy}
                aria-label={kind === 'fehler' ? $t('rahmen.components.FeedbackForm.fehlerBeschreiben') : $t('rahmen.components.FeedbackForm.verbesserungBeschreiben')}
                placeholder={
                  kind === 'fehler'
                    ? $t('rahmen.components.FeedbackForm.wasIstPassiertUnd')
                    : $t('rahmen.components.FeedbackForm.wasWuerdeDirDie')
                }
                onChange={(e) => {
                  setText(e.target.value);
                  if (error) setError(null);
                }}
              />
              <div className="muted small feedback-count">
                {tooShort && trimmed.length > 0 ? $t('rahmen.components.FeedbackForm.nochZeichen', { w: MIN - trimmed.length }) : ''}
                {trimmed.length}/{MAX}
              </div>
              {error && <div className="error-box">{error}</div>}
              <button className="btn" style={{ width: '100%' }} disabled={busy || tooShort} onClick={() => void submit()}>
                {busy ? $t('rahmen.components.FeedbackForm.wirdGesendet') : $t('rahmen.components.FeedbackForm.senden')}
              </button>
              <p className="muted small">
                {$t('rahmen.components.FeedbackForm.mitgesendetWirdNurDer')}<a href={mailto}>{SUPPORT}</a>
              </p>
            </>
          )}
        </>
      )}

      {list.length > 0 && (
        <>
          <h2 style={{ marginTop: 24 }}>{$t('rahmen.components.FeedbackForm.deineMeldungen')}</h2>
          <div className="feedback-list">
            {list.map((m) => (
              <div className="card feedback-item" key={m.id}>
                <div className="feedback-head">
                  <span className={`badge ${m.kind === 'fehler' ? 'red' : 'amber'}`}>{m.kind === 'fehler' ? $t('rahmen.components.FeedbackForm.fehler') : $t('rahmen.components.FeedbackForm.verbesserung')}</span>
                  <span className="muted small">{fmtDate(m.created_at)}</span>
                  <span className={`badge ${m.thanked_at ? 'green' : ''}`}>
                    {m.thanked_at ? (m.reward_days ? $t('rahmen.components.FeedbackForm.dankeTagePro', { reward_days: m.reward_days }) : $t('rahmen.components.FeedbackForm.danke')) : $t('rahmen.components.FeedbackForm.gesendet')}
                  </span>
                </div>
                <p className="feedback-body">{m.body}</p>
                {m.thanked_at && m.reward_days && m.reward_until ? (
                  <div className="small">{$tj('rahmen.components.FeedbackForm.proFuerDeinenBetrieb', { fmtDate: fmtDate(m.reward_until) })}</div>
                ) : null}
                {m.reply && <div className="muted small">{$t('rahmen.components.FeedbackForm.dexware')}{m.reply}</div>}
                {m.resolved_at && (
                  <div>
                    <span className="badge green">
                      <Check className="i" aria-hidden /> {m.kind === 'fehler' ? $t('rahmen.components.FeedbackForm.behoben') : $t('rahmen.components.FeedbackForm.umgesetzt')}
                      {m.resolved_note ? ` – ${m.resolved_note}` : ''}{$t('rahmen.components.FeedbackForm.danke2')}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
