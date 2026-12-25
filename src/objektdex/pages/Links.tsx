// Auftraggeber-Links (nur Inhaber): je Objekt ein Lese-Link für die Hausverwaltung — ohne Konto, widerrufbar.
// Der Server speichert nur den Hash: der Link ist GENAU EINMAL beim Erstellen sichtbar.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Modal } from '../../components/form';
import { LoadGuard, useAsync } from '../../components/ui';
import { useOd } from '../context';
import { CopyButton, fmtDateTimeB } from '../parts';
import { SHARE_BASE_URL, type OdShareLink } from '../types';
import { linkGrenzeText, proWeg } from '../grenze';
import { pauseHinweis } from '../linkPause';
import { dayOf, formatDay } from '../turnus';
import { istMailLink, linkName } from '../mailLink.ts';
import { useAusAdresse } from '../../lib/ausAdresse';
import { istGratisGrenze } from '../../lib/proStand';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/od-pages.ts';
import { imBericht } from '../betrieb.ts';

/** Mail an den Auftraggeber (Betreff + Text) — in der Berichtssprache des Betriebs (betrieb.ts), nicht der der Oberfläche */
const mailLink = (name: string, url: string) =>
  imBericht(() => `mailto:?subject=${encodeURIComponent($t('od.pages.Links.mailBetreff', { name }))}&body=${encodeURIComponent($t('od.pages.Links.mailText', { name, url }))}`);

export function Links() {
  const { data, role, base, demo } = useOd();
  const [params] = useSearchParams();
  const [propertyId, setPropertyId] = useAusAdresse(params.get('objekt') ?? '');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ url: string; name: string } | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);
  const state = useAsync(async () => {
    const [links, props] = await Promise.all([data.listShareLinks(), data.listProperties()]);
    return { links, props };
  }, [data]);

  // eigener Abruf: Der Server fragt dafür den Anbieter, darauf wartet die Liste nicht
  const pausen = useAsync(() => (role === 'owner' ? data.linkPausen() : Promise.resolve([])), [data, role]).data ?? [];

  if (role !== 'owner') return <div className="info-box">{$t('od.pages.Links.auftraggeberLinksVerwaltetNur')}</div>;

  async function onCreate(name: string) {
    if (!propertyId) return setError($t('od.pages.Links.bitteEinObjektWaehlen'));
    setBusy(true);
    setError(null);
    try {
      // Auftraggeber-Links sind Pro (wie ShareLinksScreen der App) — vorher prüfte das Dashboard das nicht.
      // Unklarer Pro-Status: letzter sicherer Stand, sonst „gleich nochmal“; der Server lehnt seit dem Nachtrag selbst ab.
      const sperre = linkGrenzeText(await data.proStatus());
      if (sperre) return setError(sperre);
      const token = await data.createShareLink(propertyId, label);
      setCreated({ url: SHARE_BASE_URL + token, name });
      setLabel('');
      state.reload();
    } catch (e) {
      setError(istGratisGrenze(e) ? linkGrenzeText(false) : e instanceof Error ? e.message : String(e));
      state.refresh(); // ging nur die Antwort verloren, steht der neue Link jetzt unten und lässt sich widerrufen
    } finally {
      setBusy(false);
    }
  }

  async function onRevoke(l: OdShareLink) {
    // Der Link aus den Nachweis-Mails: Ohne ihn verschickt der Server keine mehr
    const mails = istMailLink(l) ? `\n\n${$t('od.pages.Links.stehtInNachweisMails')}` : '';
    if (!window.confirm($t('od.pages.Links.linkWiderrufenWerIhn') + mails)) return;
    try {
      await data.revokeShareLink(l.id);
      state.reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <h1>{$t('od.pages.Links.auftraggeberLinks')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('od.pages.Links.dieHausverwaltungSiehtIm')}
      </p>
      <LoadGuard state={state}>
        {({ links, props }) => {
          const names = new Map(props.map((p) => [p.id, p.name]));
          const active = links.filter((l) => !l.revoked_at);
          const revoked = links.filter((l) => l.revoked_at);
          const chosenName = names.get(propertyId) ?? '';
          const offene = new Map(pausen.filter((p) => active.some((l) => l.id === p.id)).map((p) => [p.id, p]));
          const hinweis = pauseHinweis([...offene.values()]);
          return (
            <>
              {hinweis && (
                <div className="info-box" role="status">
                  {$t(hinweis.pausiert ? 'od.pages.Links.pauseJetzt' : 'od.pages.Links.pauseBald', { datum: formatDay(dayOf(hinweis.ab)) })}{' '}
                  {active.some((l) => istMailLink(l)) && `${$t('od.pages.Links.pauseMails')} `}
                  {proWeg()}
                </div>
              )}
              <div className="card od-filter" style={{ alignItems: 'flex-end' }}>
                <label className="field">
                  {$t('od.pages.Links.objekt')}
                  <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                    <option value="">{$t('od.pages.Links.objektWaehlen')}</option>
                    {props
                      .filter((p) => p.active)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  {$t('od.pages.Links.bezeichnungNurFuerDich')}
                  <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={$t('od.pages.Links.zBHausverwaltungMeier')} maxLength={80} />
                </label>
                <button className="btn" disabled={busy || !propertyId} onClick={() => void onCreate(chosenName)} style={{ marginBottom: 14 }}>
                  {busy ? $t('od.pages.Links.erstelle') : $t('od.pages.Links.linkErstellen')}
                </button>
              </div>
              {error && <div className="error-box">{error}</div>}

              <div className="section-head">
                <h2>{$tj('od.pages.Links.aktiveLinks', { length: active.length })}</h2>
              </div>
              {active.length === 0 ? (
                <div className="card empty">{$t('od.pages.Links.nochKeineLinks')}</div>
              ) : (
                <div className="table-wrap">
                  <table className="od-ops od-mit-text">
                    <thead>
                      <tr>
                        <th>{$t('od.pages.Links.objekt')}</th>
                        <th>{$t('od.pages.Links.bezeichnung')}</th>
                        <th>{$t('od.pages.Links.erstellt')}</th>
                        <th>{$t('od.pages.Links.zuletztAngesehen')}</th>
                        <th>{$t('od.pages.Links.aufrufe')}</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.map((l) => {
                        const pause = offene.get(l.id);
                        return (
                          <tr key={l.id}>
                            <td className="wrap">
                              <Link to={`${base}/objekte/${l.property_id}`}>{names.get(l.property_id) ?? '—'}</Link>
                            </td>
                            <td className={`wrap${l.label || pause ? '' : ' od-leer'}`}>
                              {linkName(l) || <span className="muted">—</span>}
                              {pause && <div className="muted small">{$t(pause.pausiert ? 'od.pages.Links.pausiertSeit' : 'od.pages.Links.pausiertAb', { datum: formatDay(dayOf(pause.ab)) })}</div>}
                            </td>
                            <td className="muted" data-l={$t('od.pages.Links.erstellt')}>{fmtDateTimeB(l.created_at)}</td>
                            <td className="muted" data-l={$t('od.pages.Links.zuletztAngesehen')}>{l.last_viewed_at ? fmtDateTimeB(l.last_viewed_at) : $t('od.pages.Links.nochNie')}</td>
                            <td data-l={$t('od.pages.Links.aufrufe')}>{l.view_count}</td>
                            <td className="od-knoepfe">
                              <button className="btn ghost small od-danger" onClick={() => void onRevoke(l)}>
                                {$t('od.pages.Links.widerrufen')}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="muted small">
                {$t('od.pages.Links.einenBestehendenLinkKann')}
              </p>
              {revoked.length > 0 && (
                <button className="btn ghost small" onClick={() => setShowRevoked((v) => !v)}>
                  {showRevoked ? $t('od.pages.Links.widerrufeneAusblenden') : $t('od.pages.Links.widerrufeneZeigen', { length: revoked.length })}
                </button>
              )}
              {showRevoked && (
                <div className="table-wrap" style={{ marginTop: 8 }}>
                  <table>
                    <tbody>
                      {revoked.map((l) => (
                        <tr key={l.id} className="od-canceled">
                          <td>{names.get(l.property_id) ?? '—'}</td>
                          <td>{linkName(l) || '—'}</td>
                          <td className="muted">{$t('od.pages.Links.widerrufen2')}{fmtDateTimeB(l.revoked_at)}</td>
                          <td className="muted">{l.view_count}{$t('od.pages.Links.aufrufe2')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          );
        }}
      </LoadGuard>
      {created && (
        <Modal title={$t('od.pages.Links.linkErstellt')} onClose={() => setCreated(null)} dirty={false}>
          <p>
            {$t('od.pages.Links.linkFuer')}<b>{created.name}</b> — <b>{$t('od.pages.Links.nurJetztSichtbar')}</b>{$t('od.pages.Links.kopierenUndAnDie')}
          </p>
          <div className="od-linkbox mono">{created.url}</div>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <CopyButton text={created.url} label={$t('od.pages.Links.linkKopieren')} />
            <a className="btn ghost small" href={mailLink(created.name, created.url)}>
              {$t('od.pages.Links.perEMail')}
            </a>
          </div>
          {demo && <p className="muted small">Beispieldaten: dieser Link funktioniert nicht.</p>}
        </Modal>
      )}
    </>
  );
}
