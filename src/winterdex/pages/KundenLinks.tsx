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
        <h1>Kunden-Links</h1>
        <div className="info-box">Kunden-Links verwalten Inhaber und Verwalter des Betriebs.</div>
      </>
    );
  }

  const widerrufen = async (z: KundenLinkZeile) => {
    if (!window.confirm(`Kunden-Link für „${z.objekt}“ widerrufen? Der Auftraggeber sieht die Nachweise dann nicht mehr.`)) return;
    setBusy(z.propertyId);
    setMsg(null);
    try {
      await api.widerrufen(z.propertyId);
      setMsg({ tone: 'info', text: `Link für „${z.objekt}“ widerrufen.` });
      state.reload();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <h1>Kunden-Links</h1>
      <p className="muted">
        Über einen Kunden-Link sieht dein Auftraggeber (z. B. die Hausverwaltung) ohne Konto die dokumentierten Einsätze eines
        Objekts und speichert den Nachweis als PDF. Einen Link erstellst du auf der Seite des Objekts.
      </p>
      {msg && <div className={msg.tone === 'error' ? 'error-box' : 'info-box'}>{msg.text}</div>}
      <LoadGuard state={state}>
        {(liste) =>
          liste.length === 0 ? (
            <div className="card empty">
              <Link2 className="i" aria-hidden /> Noch kein aktiver Kunden-Link. Öffne unter <Link to="../objekte">Objekte</Link> ein Objekt und
              erstelle dort den Link.
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Objekt</th>
                    <th>Geöffnet</th>
                    <th>Einstellungen</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {liste.map((z) => (
                    <tr key={z.propertyId}>
                      <td>
                        <Link to={`../objekte/${z.propertyId}`}>{z.objekt}</Link>
                        <div className="muted small">{z.adresse}</div>
                        <div className="mono small muted" title="Der vollständige Link wird beim Kopieren übernommen">
                          {kundenLinkKurz(z.token)}
                          {z.abgelaufen && (
                            <>
                              {' '}
                              <span className="badge red">abgelaufen</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="small">{abrufText(z).replace('Zuletzt geöffnet: ', '')}</td>
                      <td className="small">
                        Namen: {NAMEN_TEXT[z.namen]}
                        <div className="muted">{z.gueltigBis ? `gültig bis ${datumText(z.gueltigBis)}` : 'ohne Ablauf'}</div>
                      </td>
                      <td>
                        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                          <button
                            className="btn ghost small"
                            title="Link kopieren"
                            onClick={() =>
                              void kopieren(kundenLinkUrl(z.token)).then((ok) =>
                                setMsg(ok ? { tone: 'info', text: `Link für „${z.objekt}“ kopiert.` } : { tone: 'error', text: 'Kopieren ging nicht.' }),
                              )
                            }
                          >
                            <Copy className="i" aria-hidden />
                          </button>
                          <button className="btn ghost small" title="Widerrufen" disabled={busy === z.propertyId} onClick={() => void widerrufen(z)}>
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
