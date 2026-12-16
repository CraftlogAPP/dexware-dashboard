// Übersicht aller aktiven Kunden-Links des Betriebs (Inhaber + Verwalter): wer hat zuletzt geöffnet, Einstellungen,
// kopieren, widerrufen. Erzeugt wird ein Link auf der Objekt-Seite (KundenLinkKarte). Server: kunden_link_liste().

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Link2, XCircle } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import {
  NAMEN_TEXT,
  abrufText,
  datumText,
  kundenLinkKurz,
  kundenLinkApi,
  kundenLinkUrl,
  kopieren,
  type KundenLinkApi,
  type KundenLinkZeile,
} from '../kundenLink';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

export function KundenLinks() {
  const { client } = useAppAuth();
  const role = useOrg().data?.role;
  const api = useMemo(() => kundenLinkApi(client), [client]);
  return <KundenLinksInhalt darf={role === 'owner' || role === 'admin'} api={api} />;
}

/** Inhalt ohne Kontext — auch für die Vorschau mit Beispieldaten (src/dev/KundenLinkVorschau.tsx). */
export function KundenLinksInhalt({ darf, api }: { darf: boolean; api: KundenLinkApi }) {
  const state = useAsync<KundenLinkZeile[]>(() => (darf ? api.liste() : Promise.resolve([])), [api, darf]);
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (!darf) {
    return (
      <>
        <h1>{$t('wd.pages.KundenLinks.kundenLinks')}</h1>
        <div className="info-box">{$t('wd.pages.KundenLinks.kundenLinksVerwaltenInhaber')}</div>
      </>
    );
  }

  const widerrufen = async (z: KundenLinkZeile) => {
    if (!window.confirm($t('wd.pages.KundenLinks.kundenLinkFuerWiderrufen', { objekt: z.objekt }))) return;
    setBusy(z.propertyId);
    setMsg(null);
    try {
      await api.widerrufen(z.propertyId);
      setMsg({ tone: 'info', text: $t('wd.pages.KundenLinks.linkFuerWiderrufen', { objekt: z.objekt }) });
      state.reload();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <h1>{$t('wd.pages.KundenLinks.kundenLinks')}</h1>
      <p className="muted">
        {$t('wd.pages.KundenLinks.ueberEinenKundenLink')}
      </p>
      {msg && <div className={msg.tone === 'error' ? 'error-box' : 'info-box'}>{msg.text}</div>}
      <LoadGuard state={state}>
        {(liste) =>
          liste.length === 0 ? (
            <div className="card empty">
              <Link2 className="i" aria-hidden />{$t('wd.pages.KundenLinks.nochKeinAktiverKunden')}<Link to="../objekte">{$t('wd.pages.KundenLinks.objekte')}</Link>{$t('wd.pages.KundenLinks.einObjektUndErstelle')}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{$t('wd.pages.KundenLinks.objekt')}</th>
                    <th>{$t('wd.pages.KundenLinks.geoeffnet')}</th>
                    <th>{$t('wd.pages.KundenLinks.einstellungen')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {liste.map((z) => (
                    <tr key={z.propertyId}>
                      <td>
                        <Link to={`../objekte/${z.propertyId}`}>{z.objekt}</Link>
                        <div className="muted small">{z.adresse}</div>
                        <div className="mono small muted" title={$t('wd.pages.KundenLinks.derVollstaendigeLinkWird')}>
                          {kundenLinkKurz(z.token)}
                          {z.abgelaufen && (
                            <>
                              {' '}
                              <span className="badge red">{$t('wd.pages.KundenLinks.abgelaufen')}</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="small">{abrufText(z).replace('Zuletzt geöffnet: ', '')}</td>
                      <td className="small">
                        {$tj('wd.pages.KundenLinks.namen', { w: NAMEN_TEXT[z.namen] })}
                        <div className="muted">{z.gueltigBis ? $t('wd.pages.KundenLinks.gueltigBis', { datumText: datumText(z.gueltigBis) }) : $t('wd.pages.KundenLinks.ohneAblauf')}</div>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          <button
                            className="btn ghost small"
                            title={$t('wd.pages.KundenLinks.linkKopieren')}
                            onClick={() =>
                              void kopieren(kundenLinkUrl(z.token)).then((ok) =>
                                setMsg(ok ? { tone: 'info', text: $t('wd.pages.KundenLinks.linkFuerKopiert', { objekt: z.objekt }) } : { tone: 'error', text: $t('wd.pages.KundenLinks.kopierenGingNicht') }),
                              )
                            }
                          >
                            <Copy className="i" aria-hidden />
                          </button>
                          <button className="btn ghost small" title={$t('wd.pages.KundenLinks.widerrufen')} disabled={busy === z.propertyId} onClick={() => void widerrufen(z)}>
                            <XCircle className="i" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>
    </>
  );
}
