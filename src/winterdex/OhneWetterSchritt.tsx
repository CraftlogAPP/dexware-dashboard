// Nach dem Anlegen eines Betriebs ohne Wetter-Dienste (wetterFaehig.ts wie die App, 17.12.2026): kein Schritt
// „Wetter-Guide & Mitteilungen“ — ohne abgelehnten Empfehlungs-Code gleich weiter ins Dashboard, sonst nur dieser Hinweis
// (Texte des Onboardings, kein Wetter-Versprechen).
import { useEffect, useRef } from 'react';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export function OhneWetterSchritt({ refNote, onWeiter }: { refNote: string | null; onWeiter: () => void }) {
  const los = useRef(false);
  useEffect(() => {
    if (refNote || los.current) return;
    los.current = true;
    onWeiter();
  }, [refNote, onWeiter]);
  if (!refNote) return null;
  return (
    <div className="page ez" style={{ margin: '0 auto', paddingTop: 24 }}>
      <h1>{$t('wd.Onboarding.willkommenBeiWinterdex')}</h1>
      <div className="info-box">{$t('wd.Onboarding.empfehlungsCodeNichtEingetragen')}{refNote}</div>
      <button type="button" className="btn ez-big" onClick={onWeiter}>
        {$t('wd.Onboarding.weiterZumDashboard')}
      </button>
    </div>
  );
}
