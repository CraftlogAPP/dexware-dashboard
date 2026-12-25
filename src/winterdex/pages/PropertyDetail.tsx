import { useState } from 'react';
import { FileDown, MapPin } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { fetchOperations, fetchProperty, savePropertyLocation } from '../api';
import { ActionBadge, LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { fmtDateTime, gpsLabel } from '../../lib/format';
import { gritLabel, quelleListe, weatherLabel } from '../labels';
import { PropertyDialog } from '../dialogs';
import { hatOrt, locateAddress, standortSucheMoeglich } from '../geo';
import { ausfuehrungText, type Operation, type Property } from '../types';
import { dutyLabel } from './Properties';
import { KundenLinkKarte } from '../KundenLinkKarte';
import { KeinEinsatzKnopf } from '../KeinEinsatzKnopf';
import { betriebsZone } from '../nachweisZeit';
import { LOESCHEN_KNOPF, objektEntfernenWeb, objektLoeschenRpc } from '../objektLoeschen';
import { $t, $tj } from '../../i18n/index.ts';
import { laengeWert } from '../../lib/masse.ts';
import '../../i18n/de/wd-pages.ts';

interface Data {
  property: Property | null;
  ops: Operation[];
}

/** So viele Einsätze zeigt die Historie (ältere stehen im Nachweis-PDF bzw. unter „Einsätze“ mit Zeitraum). */
const HISTORY_LIMIT = 300;

export function PropertyDetail() {
  const { id } = useParams<{ id: string }>();
  const { client } = useAppAuth();
  // Objekte ändern darf am Server nur der Inhaber — für alle anderen keine Knöpfe, die dann scheitern.
  const org = useOrg().data;
  const owner = org?.role === 'owner';
  const [editing, setEditing] = useState(false);
  // Objekt löschen (11.12.2026): nur ohne Einsätze — sonst „bleibt als Nachweis erhalten“ + Deaktivieren (Server entscheidet)
  const navigate = useNavigate();
  const [loescht, setLoescht] = useState(false);

  const state = useAsync<Data>(async () => {
    const [property, ops] = await Promise.all([
      fetchProperty(client, id!),
      fetchOperations(client, { propertyId: id, limit: HISTORY_LIMIT }),
    ]);
    return { property, ops };
  }, [client, id]);

  return (
    <LoadGuard state={state}>
      {({ property, ops }) => {
        if (!property) {
          return <div className="error-box">{$t('wd.pages.PropertyDetail.objektNichtGefunden')}</div>;
        }
        return (
          <>
            <p className="small" style={{ marginBottom: 4 }}>
              <Link to="../objekte">{$t('wd.pages.PropertyDetail.alleObjekte')}</Link>
            </p>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                <h1 style={{ marginBottom: 0 }}>{property.name}</h1>
                {owner && (
                  <button className="btn ghost small" onClick={() => setEditing(true)}>
                    {$t('wd.pages.PropertyDetail.bearbeiten')}
                  </button>
                )}
              </div>
              <StatusBadge active={property.active} />
            </div>
            <p className="muted">{property.address}</p>

            {editing && (
              <PropertyDialog
                property={property}
                onClose={() => setEditing(false)}
                onSaved={() => {
                  setEditing(false);
                  state.reload();
                }}
              />
            )}

            <div className="kpi-grid">
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.PropertyDetail.auftraggeber')}</div>
                <div>{property.customer_name ?? '—'}</div>
                <div className="muted small">{property.customer_contact ?? ''}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.PropertyDetail.pflichtzeiten')}</div>
                <div>{dutyLabel(property.duty_times)}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.PropertyDetail.flaechen')}</div>
                <div className="small">{property.areas ?? '—'}</div>
              </div>
              <div className="card">
                <div className="kpi-label">{$t('wd.pages.PropertyDetail.notizen')}</div>
                <div className="small">{property.notes ?? '—'}</div>
              </div>
            </div>

            <Standort property={property} owner={owner} land={org?.org.land ?? null} onSaved={state.reload} onAdresse={() => setEditing(true)} />

            {/* Kunden-Link für den Auftraggeber (nur Inhaber/Verwalter; Karte blendet sich sonst selbst aus) — darin
                „Nachweis automatisch per Mail“; die Einsätze dienen der Vorschau (letzter Einsatztag) */}
            <KundenLinkKarte property={property} ops={ops} />

            {/* „Heute kein Einsatz nötig“ nur für dieses Objekt (Inhaber/Verwalter; Karte blendet sich sonst selbst aus) */}
            {org && property.active && (
              <KeinEinsatzKnopf client={client} orgId={org.org.id} tz={betriebsZone(org.org)} rolle={org.role} angeordnet={false} objektId={property.id} />
            )}

            <div className="section-head">
              <h2>
                {$t('wd.pages.PropertyDetail.einsatzHistorie')}{ops.length >= HISTORY_LIMIT ? $t('wd.pages.PropertyDetail.neueste', { HISTORY_LIMIT }) : ops.length})
              </h2>
              <Link className="btn small" to={`../bericht?objekt=${property.id}`}>
                <FileDown className="i" aria-hidden />{$t('wd.pages.PropertyDetail.nachweisPdfErstellen')}
              </Link>
            </div>
            {ops.length >= HISTORY_LIMIT && (
              <p className="muted small">
                {$t('wd.pages.PropertyDetail.aeltereEinsaetzeStehenIm')}
              </p>
            )}

            {ops.length === 0 ? (
              <div className="card empty">
                {$t('wd.pages.PropertyDetail.fuerDiesesObjektIst')}
              </div>
            ) : (
              <div className="table-wrap karten-kurz">
                <table>
                  <thead>
                    <tr>
                      <th>{$t('wd.pages.PropertyDetail.zeitpunkt')}</th>
                      <th className="st">{$t('wd.pages.PropertyDetail.massnahme')}</th>
                      <th>{$t('wd.pages.PropertyDetail.streumittel')}</th>
                      <th>{$t('wd.pages.PropertyDetail.wetterArchiviert')}</th>
                      <th>{$t('wd.pages.PropertyDetail.gps')}</th>
                      <th>{$t('wd.pages.PropertyDetail.dokumentiertVon')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ops.map((op) => (
                      <tr key={op.id}>
                        <td>
                          <Link to={`../einsaetze/${op.id}`}>
                            {fmtDateTime(op.started_at)}
                          </Link>
                        </td>
                        <td>
                          <ActionBadge action={op.action} canceled={op.canceled} />
                          {ausfuehrungText(op.ausfuehrung) && <div className="muted small">{ausfuehrungText(op.ausfuehrung)}</div>}
                        </td>
                        <td className="muted">
                          {gritLabel(op.grit_material, op.grit_amount)}
                        </td>
                        <td className="muted">{weatherLabel(op.weather)}</td>
                        <td className="muted mono small">
                          {gpsLabel(op.lat, op.lng, op.gps_accuracy_m)}
                        </td>
                        <td className="muted">{op.performer_name ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {quelleListe(ops.map((op) => op.weather), org?.org.land) && <p className="table-source muted small">{quelleListe(ops.map((op) => op.weather), org?.org.land)}</p>}
              </div>
            )}

            {owner && (
              <p style={{ marginTop: 24 }}>
                <button
                  type="button"
                  className="btn ghost small"
                  style={{ color: 'var(--red)' }}
                  disabled={loescht}
                  onClick={async () => {
                    setLoescht(true);
                    try {
                      await objektEntfernenWeb(
                        { id: property.id, name: property.name, active: property.active },
                        {
                          pruefen: (pid) => objektLoeschenRpc(client, pid, true),
                          loeschen: (pid) => objektLoeschenRpc(client, pid, false),
                          deaktivieren: async (pid) => {
                            const { data, error } = await client.from('property').update({ active: false }).eq('id', pid).select('id');
                            if (error || !data?.length) {
                              window.alert($t('wd.pages.PropertyDetail.nichtGespeichertBitteSpaeter'));
                              return false;
                            }
                            return true;
                          },
                          bestaetigen: (t) => window.confirm(t),
                          melden: (t) => window.alert(t),
                          fertig: (art) => (art === 'deaktiviert' ? state.reload() : navigate('../objekte')),
                        },
                      );
                    } finally {
                      setLoescht(false);
                    }
                  }}
                >
                  {loescht ? $t('wd.pages.PropertyDetail.wirdGeprueft') : LOESCHEN_KNOPF}
                </button>
              </p>
            )}
          </>
        );
      }}
    </LoadGuard>
  );
}

const LOC_OK_M = 50; // wie die App: genauer → direkt übernehmen
const LOC_MAX_M = 100; // ungenauer → nicht übernehmen
const LOC_WAIT_MS = 20000;

/**
 * Standort des Objekts — Grundlage für „… m vom Objekt“ im GPS-Nachweis, die Wetterlage und die Glätte-Frühwarnung.
 * Im Browser angelegte Objekte hatten bisher keinen (die App ermittelt ihn aus der Adresse oder per „Hier stehe ich“).
 * Hier wie in der App: vor Ort stehen, Position ermitteln (bis ±10 m oder 20 s), dann übernehmen.
 * Ohne Standort (24.12.2026): sagen, was dadurch fehlt, und gleich nachtragen — aus der Adresse, wenn PLZ und Ort darin stehen,
 * sonst zuerst die Adresse ergänzen.
 */
function Standort({
  property,
  owner,
  land,
  onSaved,
  onAdresse,
}: {
  property: Property;
  owner: boolean;
  land: string | null;
  onSaved: () => void;
  /** Formular öffnen (Adresse ergänzen) */
  onAdresse: () => void;
}) {
  const { client } = useAppAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [found, setFound] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const has = property.lat != null && property.lng != null;
  const dachLand = !land || land === 'DE' || land === 'AT' || land === 'CH';
  const suchbar = standortSucheMoeglich(land) && hatOrt(property.address, land);

  const ausAdresse = async () => {
    setMsg(null);
    setBusy($t('wd.pages.PropertyDetail.adresseWirdGesucht'));
    try {
      // Mit der Adresse von jetzt suchen: Die Seite kann schon länger offen sein. Ändert sie jemand während der Suche, noch einmal.
      let gesetzt = false;
      for (let i = 0; i < 2 && !gesetzt; i++) {
        const jetzt = await fetchProperty(client, property.id);
        if (!jetzt) throw new Error($t('wd.objektLoeschen.diesesObjektGibtEs'));
        const { point } = await locateAddress(jetzt.address, land);
        if (!point) return setMsg({ tone: 'error', text: $t('wd.pages.PropertyDetail.zuDieserAdresseLiess') });
        gesetzt = await savePropertyLocation(client, property.id, point.lat, point.lng, jetzt.address);
      }
      if (gesetzt) setMsg({ tone: 'info', text: $t('wd.pages.PropertyDetail.standortAusDerAdresse') });
      onSaved();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const locate = () => {
    if (!('geolocation' in navigator)) return setMsg({ tone: 'error', text: $t('wd.pages.PropertyDetail.dieserBrowserKannKeinen') });
    setMsg(null);
    setFound(null);
    setBusy($t('wd.pages.PropertyDetail.ortungLaeuft'));
    let best: GeolocationPosition | null = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      navigator.geolocation.clearWatch(id);
      clearTimeout(timer);
      setBusy(null);
      if (!best) return setMsg({ tone: 'error', text: $t('wd.pages.PropertyDetail.keinePositionBitteUnter') });
      const acc = Math.round(best.coords.accuracy ?? 9999);
      if (acc > LOC_MAX_M) {
        return setMsg({
          tone: 'error',
          text: $t('wd.pages.PropertyDetail.zuUngenauMKein', { acc: laengeWert(acc) }),
        });
      }
      setFound({ lat: best.coords.latitude, lng: best.coords.longitude, acc });
    };
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) best = pos;
        setBusy($t('wd.pages.PropertyDetail.ortungLaeuftM', { round: laengeWert(Math.round(best.coords.accuracy)) }));
        if (best.coords.accuracy <= 10) finish();
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED && !done) {
          done = true;
          navigator.geolocation.clearWatch(id);
          clearTimeout(timer);
          setBusy(null);
          setMsg({ tone: 'error', text: $t('wd.pages.PropertyDetail.standortNichtErlaubtBitte') });
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: LOC_WAIT_MS },
    );
    const timer = setTimeout(finish, LOC_WAIT_MS);
  };

  const take = async () => {
    if (!found) return;
    setBusy($t('wd.pages.PropertyDetail.speichern'));
    try {
      await savePropertyLocation(client, property.id, found.lat, found.lng);
      setFound(null);
      setMsg({ tone: 'info', text: $t('wd.pages.PropertyDetail.standortUebernommenM', { acc: laengeWert(found.acc) }) });
      onSaved();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card" style={{ margin: '16px 0' }}>
      <div className="karten-kopf">
        <MapPin className="i" aria-hidden />{$t('wd.pages.PropertyDetail.standortFuerDenGps')}
      </div>
      {has ? (
        <div className="mono small">{gpsLabel(property.lat, property.lng, null)}</div>
      ) : (
        <div className="small">
          {dachLand ? $t('wd.pages.PropertyDetail.nochKeinStandortFehlen') : $t('wd.pages.PropertyDetail.nochKeinStandortIm')}
          {!owner && $t('wd.pages.PropertyDetail.denStandortSetztDer')}
        </div>
      )}
      {owner && !has && !found && (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          {suchbar && (
            <button className="btn small" disabled={!!busy} onClick={() => void ausAdresse()}>
              {$t('wd.pages.PropertyDetail.ausDerAdresseBestimmen')}
            </button>
          )}
          <button className={suchbar ? 'btn ghost small' : 'btn small'} disabled={!!busy} onClick={onAdresse}>
            {suchbar || !standortSucheMoeglich(land) ? $t('wd.pages.PropertyDetail.adresseBearbeiten') : $t('wd.pages.PropertyDetail.plzUndOrtErgaenzen')}
          </button>
        </div>
      )}
      {owner && (
        <>
          <p className="muted small" style={{ margin: '6px 0' }}>
            {$t('wd.pages.PropertyDetail.amObjektStehenAm')}
          </p>
          {found ? (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="small">
                {$tj('wd.pages.PropertyDetail.gefundenM', { toFixed: found.lat.toFixed(5), toFixed2: found.lng.toFixed(5), acc: laengeWert(found.acc) })}
                {found.acc > LOC_OK_M ? $t('wd.pages.PropertyDetail.eherUngenau') : ''}
              </span>
              <button className="btn small" disabled={!!busy} onClick={() => void take()}>
                {$t('wd.pages.PropertyDetail.uebernehmen')}
              </button>
              <button className="btn ghost small" disabled={!!busy} onClick={() => setFound(null)}>
                {$t('wd.pages.PropertyDetail.verwerfen')}
              </button>
            </div>
          ) : (
            <button className="btn ghost small" disabled={!!busy} onClick={locate}>
              {busy ?? (has ? $t('wd.pages.PropertyDetail.standortNeuBestimmenHier') : $t('wd.pages.PropertyDetail.hierSteheIchStandort'))}
            </button>
          )}
        </>
      )}
      {msg && <div className={msg.tone === 'error' ? 'error-box' : 'info-box'} style={{ marginTop: 8 }}>{msg.text}</div>}
    </div>
  );
}
