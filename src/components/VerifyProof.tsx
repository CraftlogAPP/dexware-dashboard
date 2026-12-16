import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAppAuth } from '../auth/AppAuthContext';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/**
 * „Prüfcode prüfen“: fragt den Server, ob der gespeicherte Prüfcode (SHA-256) noch zum
 * Inhalt des Eintrags passt — Nachweis gegenüber Gutachter/Versicherung, dass nichts
 * nachträglich verändert wurde. rpc = verify_inspection (Prüf-Apps) bzw. verify_operation / verify_route_run / verify_wetter_beleg (WinterDex).
 */
export function VerifyProof({ id, hash, rpc = 'verify_inspection' }: { id: string; hash?: string | null; rpc?: string }) {
  const { client } = useAppAuth();
  const [state, setState] = useState<'idle' | 'busy' | 'ok' | 'bad' | 'err'>('idle');
  if (!hash) return null;
  async function check() {
    setState('busy');
    const arg =
      rpc === 'verify_operation'
        ? { p_operation: id }
        : rpc === 'verify_route_run'
          ? { p_run: id }
          : rpc === 'verify_wetter_beleg'
            ? { p_id: Number(id) }
            : { p_inspection: id };
    const { data, error } = await client.rpc(rpc, arg);
    if (error) return setState('err');
    const r = Array.isArray(data) ? data[0] : data;
    setState(r?.ok ? 'ok' : 'bad');
  }
  return (
    <div className="small" style={{ marginTop: 6 }}>
      <button className="btn ghost small" onClick={() => void check()} disabled={state === 'busy'}>
        <ShieldCheck className="i" aria-hidden /> {state === 'busy' ? $t('rahmen.components.VerifyProof.pruefe') : $t('rahmen.components.VerifyProof.pruefcodePruefen')}
      </button>{' '}
      {state === 'ok' && <b style={{ color: 'var(--ok, #15803D)' }}>{$t('rahmen.components.VerifyProof.unveraendertPruefcodeStimmtMit')}</b>}
      {state === 'bad' && <b style={{ color: 'var(--danger, #DC2626)' }}>{$t('rahmen.components.VerifyProof.pruefcodePasstNichtZum')}</b>}
      {state === 'err' && <span className="muted">{$t('rahmen.components.VerifyProof.pruefungGeradeNichtMoeglich')}</span>}
    </div>
  );
}
