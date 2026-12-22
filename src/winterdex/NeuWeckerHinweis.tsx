// Einmaliger Hinweis „Neu: Einsatz-Wecker und „Wecken bei““ (10.12.2026) auf der Übersicht — nur Inhaber/Verwalter (nur
// sie ordnen Einsätze an und stellen „Wecken bei“ ein). Merker je Konto in diesem Browser (mitteilungenDaten.ts:
// neuWeckerFaellig/neuWeckerMerken), schon beim Zeigen gesetzt — EINMAL heißt einmal. Gleiche Optik wie der Hinweis
// „Neu: Heute Nacht und Mitteilungen“ (MitteilungsCenter.tsx).
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAppAuthOptional } from '../auth/AppAuthContext';
import { useOrgOptional } from '../components/OrgContext';
import { neuWeckerFaellig, neuWeckerMerken } from './mitteilungenDaten';
import { einfuehrungUrl } from './hilfeLinks';
import { WECK_TITEL } from './weckEmpfindlichkeit';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export function NeuWeckerHinweisKarte({ team, onZu }: { team: string; onZu: () => void }) {
  const titelId = useId();
  return (
    <section className="card mt-neu-hinweis" aria-labelledby={titelId}>
      <h2 id={titelId}>
        <Sparkles className="i" aria-hidden />{$tj('wd.NeuWeckerHinweis.neuEinsatzWeckerUnd', { WECK_TITEL })}
      </h2>
      <ul className="neu-wecker-liste">
        <li>
          <b>{$t('wd.NeuWeckerHinweis.einsatzAnordnen')}</b>{$t('wd.NeuWeckerHinweis.obenInDerEinsatz')}
        </li>
        <li>
          <b>{WECK_TITEL}</b>{$t('wd.NeuWeckerHinweis.seiteTeamKarteWetter')}
        </li>
      </ul>
      <div className="mt-neu-knoepfe">
        <button type="button" className="btn" onClick={onZu}>
          {$t('wd.NeuWeckerHinweis.allesKlar')}
        </button>
        <Link className="btn ghost" to={`${team}#wecken`}>
          {$tj('wd.NeuWeckerHinweis.zu', { WECK_TITEL })}
        </Link>
        <a className="btn ghost" href={einfuehrungUrl()} target="_blank" rel="noopener noreferrer">
          {$t('wd.NeuWeckerHinweis.einfuehrungPdf')}
        </a>
      </div>
    </section>
  );
}

export function NeuWeckerHinweis({ team }: { team: string }) {
  const uid = useAppAuthOptional()?.session?.user.id ?? null;
  const angelegt = useOrgOptional()?.data?.org.created_at ?? null;
  // beim ersten Zeichnen entscheiden (kein Flackern, kein zweiter Hinweis im selben Besuch)
  const [stand, setStand] = useState<'offen' | 'zu'>(() => (neuWeckerFaellig(uid, angelegt, Date.now()) ? 'offen' : 'zu'));
  useEffect(() => {
    if (stand === 'offen') neuWeckerMerken(uid);
  }, [stand, uid]);
  if (stand !== 'offen') return null;
  return <NeuWeckerHinweisKarte team={team} onZu={() => setStand('zu')} />;
}
