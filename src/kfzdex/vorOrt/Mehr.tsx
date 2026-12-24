// Reiter „Mehr“ (KfzDex) — entspricht „Mehr“ in der App: Nachweise und Verwaltung (Fahrzeuge, Fahrer), Team, Abo,
// der eigene Name für „Geprüft von“ und Abmelden. Die Zielseiten sind dieselben wie im Dashboard, nur im Handy-Rahmen.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, CreditCard, IdCard, LogOut, Monitor, Truck, Users } from 'lucide-react';
import { useKfz } from './context';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/kd.ts';

const nameKey = (userId: string) => `dexware-kfzdex-pruefername:${userId}`;

export function Mehr() {
  const { base, dashboardUrl, userId, owner, orgName, email, signOut } = useKfz();
  const stored = (() => {
    try {
      return localStorage.getItem(nameKey(userId)) ?? '';
    } catch {
      return '';
    }
  })();
  const [name, setName] = useState(stored);
  const [saved, setSaved] = useState(false);
  const save = () => {
    try {
      localStorage.setItem(nameKey(userId), name.trim());
    } catch {
      /* nur Komfort */
    }
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <>
      <h1>{$t('kd.vorOrt.Mehr.mehr')}</h1>
      <p className="muted" style={{ marginTop: 4 }}>
        {orgName} · {owner ? $t('kd.vorOrt.Mehr.inhaber') : $t('kd.vorOrt.Mehr.mitglied')}
        {email ? ` · ${email}` : ''}
      </p>

      <div className="ad-menu">
        <Link to={`${base}/fahrzeuge`}>
          <Truck className="i" aria-hidden />
          <span>
            <b>{$t('kd.vorOrt.Mehr.fahrzeugePruefHistorie')}</b>
            <small>{$t('kd.vorOrt.Mehr.fahrzeugeAnlegenUndBearbeiten')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/fahrer`}>
          <IdCard className="i" aria-hidden />
          <span>
            <b>{$t('kd.vorOrt.Mehr.fahrerKontrollHistorie')}</b>
            <small>{$t('kd.vorOrt.Mehr.fahrerAnlegenUndBearbeiten')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/team`}>
          <Users className="i" aria-hidden />
          <span>
            <b>{$t('kd.vorOrt.Mehr.team')}</b>
            <small>{$t('kd.vorOrt.Mehr.mitgliederEinladenEinladungscode')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={`${base}/abo`}>
          <CreditCard className="i" aria-hidden />
          <span>
            <b>{$t('kd.vorOrt.Mehr.aboTarif')}</b>
            <small>{$t('kd.vorOrt.Mehr.gratisOderProLaufzeit')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
        <Link to={dashboardUrl}>
          <Monitor className="i" aria-hidden />
          <span>
            <b>{$t('kd.vorOrt.Mehr.dashboardFuersBuero')}</b>
            <small>{$t('kd.vorOrt.Mehr.uebersichtUndAuswertungAm')}</small>
          </span>
          <ChevronRight className="i go" aria-hidden />
        </Link>
      </div>

      <div className="card ez" style={{ marginTop: 18 }}>
        <label className="field">
          <span>{$t('kd.vorOrt.Mehr.deinNameFuerGeprueft')}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={$t('kd.vorOrt.Mehr.vorUndNachname')} maxLength={80} autoComplete="name" />
        </label>
        <button className="btn small" onClick={save} disabled={name.trim() === stored && !saved}>
          {saved ? $t('kd.vorOrt.Mehr.gespeichert') : $t('kd.vorOrt.Mehr.namenSpeichern')}
        </button>
        <p className="muted small" style={{ margin: '10px 0 0' }}>
          {$t('kd.vorOrt.Mehr.derNameWirdBei')}
        </p>
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>
        {$t('kd.vorOrt.Mehr.dasPdfProtokollEiner')}
      </p>

      <button className="btn ghost" style={{ marginTop: 18, width: '100%' }} onClick={signOut}>
        <LogOut className="i" aria-hidden />{$t('kd.vorOrt.Mehr.abmelden')}
      </button>
    </>
  );
}
