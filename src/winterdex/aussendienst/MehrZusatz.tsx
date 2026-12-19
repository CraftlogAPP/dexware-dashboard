// Zusätzliche Einträge im Reiter „Mehr“ wie in den App-Einstellungen (19.12.2026): alle Mitteilungen, Monats-Rückblick und
// Kunden-Links (Rückblick und Kunden-Links nur Inhaber/Verwalter, wie in der App bzw. im Dashboard). Zielseiten sind
// dieselben wie im Dashboard, im Handy-Rahmen des Außendienstes (Routen in Aussendienst.tsx).
import { Link } from 'react-router-dom';
import { Bell, ChevronRight, Link2, Sparkles } from 'lucide-react';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

export function MehrZusatz({ base, chef }: { base: string; chef: boolean }) {
  return (
    <>
      <Link to={`${base}/mitteilungen`}>
        <Bell className="i" aria-hidden />
        <span>
          <b>{$t('wd.aussendienst.MehrZusatz.mitteilungen')}</b>
          <small>{$t('wd.aussendienst.MehrZusatz.mitteilungenText')}</small>
        </span>
        <ChevronRight className="i go" aria-hidden />
      </Link>
      {chef && (
        <Link to={`${base}/rueckblick`}>
          <Sparkles className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.MehrZusatz.rueckblick')}</b>
            <small>{$t('wd.aussendienst.MehrZusatz.rueckblickText')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
      )}
      {chef && (
        <Link to={`${base}/kunden-links`}>
          <Link2 className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.MehrZusatz.kundenLinks')}</b>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
      )}
    </>
  );
}
