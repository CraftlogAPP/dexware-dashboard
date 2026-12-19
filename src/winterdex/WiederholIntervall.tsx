// „Wieder fällig nach Räumen/Streuen“ (Alex 19.12.2026: „man soll einstellen können, in welchem Intervall die Objekte bei
// Glätte/Schnee befahren werden müssen“). Einstellung des Betriebs (org.wiederhol_std, nur Inhaber/Verwalter über
// set_wiederhol_std); gerechnet wird am Server (tf_objekte, NACHTRAG-WIEDERHOLUNG-2026-12-19) — App, iPhone-Browser und
// Dashboard zeigen „wieder fällig“ damit ohne eigenes Zutun. Steht in der Einsatz-Steuerung neben „nur auf Anweisung“.
import { useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAsync } from '../components/ui';
import { fehlerText } from './einsatzDaten';
import { ACTION_LABELS } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const WIEDERHOL_STUFEN = [1, 2, 3, 4, 6, 8, 12, 24] as const;

/** Stand des Betriebs: Stunden, null = aus, 'fehlt' = Datenbank ohne die Spalte (Nachtrag nicht eingespielt) */
export async function ladeWiederhol(sb: SupabaseClient, org: string): Promise<number | null | 'fehlt'> {
  const { data, error } = await sb.from('org').select('wiederhol_std').eq('id', org).maybeSingle();
  if (error) return 'fehlt';
  const v = (data as { wiederhol_std?: unknown } | null)?.wiederhol_std;
  return typeof v === 'number' && v >= 1 && v <= 24 ? v : null;
}

export function WiederholIntervall({ client, orgId, onNeu }: { client: SupabaseClient; orgId: string; onNeu: () => void }) {
  const st = useAsync(() => ladeWiederhol(client, orgId), [client, orgId]);
  const [laeuft, setLaeuft] = useState(false);
  const [meldung, setMeldung] = useState<{ text: string; fehler: boolean } | null>(null);
  if (st.data === undefined || st.data === 'fehlt') return null;
  const wert = st.data ?? 0;
  const setzen = async (std: number) => {
    setLaeuft(true);
    setMeldung(null);
    try {
      const r = await client.rpc('set_wiederhol_std', { p_org: orgId, p_std: std });
      const d = r.data as { ok?: boolean; fehler?: string } | null;
      if (r.error || !d?.ok) {
        setMeldung({ text: fehlerText(d?.fehler === 'keine_rechte' ? 'keine_rechte' : r.error ? 'netz' : 'server'), fehler: true });
        return;
      }
      st.refresh();
      onNeu();
      setMeldung({ text: $t('wd.WiederholIntervall.gespeichert'), fehler: false });
    } catch {
      setMeldung({ text: fehlerText('netz'), fehler: true });
    } finally {
      setLaeuft(false);
    }
  };
  return (
    <div style={{ marginTop: 12 }}>
      <label className="field" style={{ marginBottom: 4 }}>
        <span>{$t('wd.WiederholIntervall.titel')}</span>
        <select value={wert} disabled={laeuft} onChange={(e) => void setzen(Number(e.target.value))}>
          <option value={0}>{$t('wd.WiederholIntervall.aus')}</option>
          {WIEDERHOL_STUFEN.map((n) => (
            <option key={n} value={n}>
              {$t('wd.WiederholIntervall.nachStd', { n })}
            </option>
          ))}
        </select>
      </label>
      <p className="muted small" style={{ margin: 0 }}>
        {$t('wd.WiederholIntervall.erklaerung', { kontrolle: ACTION_LABELS.checked_no_action })}
      </p>
      {meldung && (
        <p className={meldung.fehler ? 'error-box' : 'muted small'} role="status" style={{ marginTop: 6 }}>
          {meldung.text}
        </p>
      )}
    </div>
  );
}
