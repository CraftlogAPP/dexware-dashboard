// Reiter „Mehr“ im Außendienst — entspricht „Einstellungen“ in der App: Nachweis-PDF, Team, Abo, Objekte verwalten,
// der eigene Name für „Dokumentiert von“ und Abmelden. Die Zielseiten sind dieselben wie im Dashboard (eine Quelle),
// nur im Handy-Rahmen des Außendienstes.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, ChevronRight, CreditCard, FileDown, LogOut, MessageSquare, Monitor, Users } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { roleLabel } from '../../lib/orgApi';
import { useEinsatz } from '../einsatz/context';
import { getPerformerName, setPerformerName } from '../einsatz/data';
import { MehrZusatz } from './MehrZusatz';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

export function Mehr() {
  const { base, dashboardUrl, userId, owner } = useEinsatz();
  const { session, signOut } = useAppAuth();
  const { data } = useOrg();
  const [name, setName] = useState(() => getPerformerName(userId));
  const [saved, setSaved] = useState(false);

  const saveName = () => {
    setPerformerName(userId, name.trim());
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <>
      <h1>{$t('wd.aussendienst.Mehr.mehr')}</h1>
      {data && (
        <p className="muted" style={{ marginTop: 4 }}>
          {data.org.name} · {roleLabel(data.role)}
          {session?.user.email ? ` · ${session.user.email}` : ''}
        </p>
      )}

      <div className="ad-menu">
        <Link to={`${base}/bericht`}>
          <FileDown className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.Mehr.nachweisPdf')}</b>
            <small>{$t('wd.aussendienst.Mehr.jeObjektDieserMonat')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/objekte`}>
          <Building2 className="i" aria-hidden />
          <span>
            <b>{owner ? $t('wd.aussendienst.Mehr.objekteVerwalten') : $t('wd.aussendienst.Mehr.objekte')}</b>
            <small>{owner ? $t('wd.aussendienst.Mehr.anlegenBearbeitenPausierenStando') : $t('wd.aussendienst.Mehr.adressenPflichtzeitenEinsatzHist')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/team`}>
          <Users className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.Mehr.team')}</b>
            <small>{owner || data?.role === 'admin' ? $t('wd.aussendienst.Mehr.mitarbeiterEinladenTeamCode') : $t('wd.aussendienst.Mehr.werGehoertZumBetrieb')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/abo`}>
          <CreditCard className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.Mehr.aboTarif')}</b>
            <small>{$t('wd.aussendienst.Mehr.gratisOderProLaufzeit')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <MehrZusatz base={base} chef={owner || data?.role === 'admin'} />
        <Link to={`${base}/rueckmeldung`}>
          <MessageSquare className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.Mehr.fehlerMeldenVerbesserungVorschla')}</b>
            <small>{$t('wd.aussendienst.Mehr.fuerHilfreicheHinweiseGibt')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={dashboardUrl}>
          <Monitor className="i" aria-hidden />
          <span>
            <b>{$t('wd.aussendienst.Mehr.dashboardFuersBuero')}</b>
            <small>{$t('wd.aussendienst.Mehr.uebersichtUndAuswertungAm')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
      </div>

      <div className="card" style={{ marginTop: 18 }}>
        <label className="field">
          <span>{$t('wd.aussendienst.Mehr.deinNameFuerDokumentiert')}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={$t('wd.aussendienst.Mehr.vorUndNachname')}
            maxLength={80}
            autoComplete="name"
          />
        </label>
        <p className="muted small" style={{ margin: '6px 0 12px' }}>
          {$t('wd.aussendienst.Mehr.wirdBeiJedemNeuen')}
        </p>
        <button className="btn small" onClick={saveName} disabled={name.trim() === getPerformerName(userId) && !saved}>
          {saved ? $t('wd.aussendienst.Mehr.gespeichert') : $t('wd.aussendienst.Mehr.namenSpeichern')}
        </button>
      </div>

      <button className="btn ghost" style={{ marginTop: 18, width: '100%' }} onClick={() => void signOut()}>
        <LogOut className="i" aria-hidden />{$t('wd.aussendienst.Mehr.abmelden')}
      </button>
    </>
  );
}
