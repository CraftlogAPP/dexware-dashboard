// Objekt-Tour im Außendienst (Browser, iPhone-Übergang) — 19.12.2026, Kundenanruf: „in Safari finde ich die Objekt-Tour
// nicht“. Ablauf wie der Tour-Modus der App: vor dem Start Reihenfolge wählen (kürzeste Strecke ab dem Standort oder die
// gespeicherte des Betriebs), dann je Ziel groß Name/Adresse/Luftlinie, „Navigieren“ (Apple Karten bzw. Google Maps, ein
// Ziel), „Dokumentieren“ (normale Erfassung; danach „Weiter mit der Objekt-Tour“), „Überspringen“ (kommt am Ende noch
// einmal dran). Erledigt = heute dokumentiert (auch von Kollegen) bzw. seit dem Start einer neuen Runde.
// Rechnung und Speicher: ./objektTourRechnung.ts (Node-Test tests/objekt-tour-browser.test.mjs).
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, CloudOff, MapPin } from 'lucide-react';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { useOrgOptional } from '../../components/OrgContext';
import { useEinsatz, usePendingSync } from '../einsatz/context';
import { loadEinsatzData, type EinsatzData } from '../einsatz/data';
import { fmtDistance } from '../routes';
import { isIOS } from '../../lib/pwa';
import type { Property } from '../types';
import {
  erledigtSeit,
  hatGespeicherteReihenfolge,
  luftlinieM,
  naviUrl,
  tourErledigt,
  tourLage,
  tourLesen,
  tourLoeschen,
  tourMerken,
  tourNeu,
  tourPlanen,
  tourSpeichern,
  tourUeberspringen,
  type OtReihenfolge,
  type OtStand,
} from './objektTourRechnung';
import { listenLage } from './objektListeLage';
import { ListenZusatz, useListenStand } from './ObjektListeStand';
import { betriebsZone } from '../nachweisZeit';
import { standHinweis } from '../useTeamStand';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';
import '../../i18n/de/wd-pages.ts';

type Pos = { lat: number; lng: number };

/** Standort einmal holen (für die Reihenfolge) — ohne Erlaubnis/Signal nach 8 s ohne Standort weiter */
function standortEinmal(): Promise<Pos | null> {
  return new Promise((res) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => res(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 },
    );
  });
}

/** Standort laufend (nur solange die Seite offen ist) — für „x km Luftlinie“ / „Du bist da“ */
function useStandort(an: boolean): Pos | null {
  const [pos, setPos] = useState<Pos | null>(null);
  useEffect(() => {
    if (!an || typeof navigator === 'undefined' || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(
      (p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [an]);
  return pos;
}

export function ObjektTour() {
  const { be, userId, orgId, base } = useEinsatz();
  const navigate = useNavigate();
  const state = useAsync(() => loadEinsatzData(be, userId, orgId), [be, userId, orgId]);
  useLiveRefresh([state.refresh]);
  const { pending } = usePendingSync();
  const [stand, setStand] = useState<OtStand | null>(() => tourLesen(userId));
  const [ende, setEnde] = useState<{ dokumentiert: number; offen: number; geschafft: boolean } | null>(null);
  const [wahl, setWahl] = useState<OtReihenfolge | null>(null);
  const [rechnet, setRechnet] = useState(false);
  // Team-Stand vom Server wie die App: erledigt (Runde, Neuschnee …), kein Einsatz angeordnet, Kollege dort; „Meine Objekt-Tour“
  const liste = useListenStand(orgId);
  const org = useOrgOptional()?.data?.org ?? null;
  const tz = org ? betriebsZone(org) : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [nurMeine, setNurMeine] = useState(true);
  const ios = useMemo(() => isIOS(), []);
  const hier = useStandort(stand !== null && ende === null);

  const merken = (t: OtStand | null) => {
    setStand(t);
    if (t) tourSpeichern(userId, t);
    else tourLoeschen(userId);
  };

  const ohneStand = liste.laedt || liste.unbekannt;
  const sicht = ({ properties, todayOps, offline }: EinsatzData) => {
    const objekte = properties as Property[];
    // noch wartend auf die Übertragung zählt auch (nicht, was der Server abgelehnt hat)
    const wartend = pending.filter((p) => !p.lastError).map((p) => p.row);
    const einsaetze = [...todayOps, ...wartend.map((r) => ({ property_id: r.property_id, started_at: r.started_at }))];
    const lage = listenLage(objekte, offline ? null : liste.stand, ohneStand ? [] : todayOps, wartend, userId, nurMeine, new Date(), liste.altSeit !== null);
    // ohne Team-Stand zählt, was seit dem Start dieser Tour dokumentiert ist
    const ab = stand && (stand.rundeAb ?? (ohneStand ? stand.startedAt : null));
    const erledigt = stand ? tourErledigt(stand, ab ? erledigtSeit(einsaetze, ab) : lage.doneAt, offline || ohneStand) : null;
    return { objekte, lage, erledigt };
  };
  // Erledigtes laufend merken: Bricht das Netz ab, geht die Tour am richtigen Ziel weiter
  useEffect(() => {
    const erledigt = state.data && !ende ? sicht(state.data).erledigt : null;
    const neu = stand && erledigt && tourMerken(stand, erledigt);
    if (neu) merken(neu);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.data, liste.stand, liste.laedt, liste.unbekannt, pending, stand, ende]);

  const zurueck = (
    <Link to={base} className="ez-back">
      <ArrowLeft className="i" aria-hidden />
      {$t('wd.aussendienst.ObjektTour.objekte')}
    </Link>
  );

  return (
    <div className="ez">
      {zurueck}
      <h1>{$t('wd.aussendienst.ObjektTour.titel')}</h1>
      {/* vor dem Start erst mit dem Team-Stand: Sonst fehlten wieder fällige Objekte in der Tour */}
      <LoadGuard state={{ ...state, loading: state.loading || (liste.laedt && !stand) }}>
        {(daten) => {
          const { offline } = daten;
          const { objekte, lage, erledigt } = sicht(daten);
          const name = (id: string) => objekte.find((p) => p.id === id);
          const hinweis = offline ? null : standHinweis(liste, tz);
          // ohne angeordneten Einsatz: in keiner Objekt-Tour (wie die App)
          const imSpiel = objekte.filter((p) => lage.info.get(p.id)?.status !== 'ruhig');

          // ---- Ende (beendet oder geschafft)
          if (ende) {
            return (
              <div className="card" style={{ textAlign: 'center', padding: 20 }}>
                <h2 style={{ marginTop: 0 }}>{ende.geschafft ? $t('wd.aussendienst.ObjektTour.geschafft') : $t('wd.aussendienst.ObjektTour.beendet')}</h2>
                <p>{$t('wd.aussendienst.ObjektTour.dokumentiertAnzahl', { n: ende.dokumentiert })}</p>
                {ende.offen > 0 && <p className="muted">{$t('wd.aussendienst.ObjektTour.nochOffen', { n: ende.offen })}</p>}
                <div className="ez-actions">
                  <button type="button" className="btn ez-big" onClick={() => navigate(base)}>
                    {$t('wd.aussendienst.ObjektTour.fertig')}
                  </button>
                </div>
              </div>
            );
          }

          // ---- Ohne Netz bzw. Team-Stand unbekannt, was erledigt ist → kein Start (eine laufende Tour geht weiter)
          if ((offline || liste.unbekannt) && !stand) {
            return (
              <div className="info-box">
                <CloudOff className="i" aria-hidden /> {$t('wd.aussendienst.ObjektTour.offline')}
              </div>
            );
          }

          // ---- Vor dem Start
          if (!stand || !erledigt) {
            const heute = lage.doneAt;
            const auswahl = lage.nurMeineAktiv ? lage.anzeigen : imSpiel;
            const aktive = auswahl.filter((p) => p.active);
            const offen = aktive.filter((p) => !heute.has(p.id));
            const gespeichertMoeglich = hatGespeicherteReihenfolge(aktive);
            const reihenfolge: OtReihenfolge = wahl ?? (gespeichertMoeglich ? 'gespeichert' : 'auto');
            const starten = async (neueRunde: boolean) => {
              setRechnet(true);
              const start = reihenfolge === 'auto' ? await standortEinmal() : null;
              const jetzt = new Date();
              const ids = tourPlanen(aktive, neueRunde ? new Set<string>() : heute, reihenfolge, start);
              setRechnet(false);
              if (ids.length > 0) merken(tourNeu(ids, reihenfolge, neueRunde ? jetzt.toISOString() : null, jetzt));
            };
            return (
              <>
                <p className="muted" style={{ marginTop: -6 }}>{$t('wd.aussendienst.ObjektTour.erklaerung')}</p>
                {hinweis && <p className="ez-warn small" role="status">{hinweis}</p>}
                {offen.length === 0 ? (
                  <div className="card">
                    <p style={{ marginTop: 0 }}>
                      {!hinweis && <Check className="i" aria-hidden />} {$t('wd.aussendienst.ObjektTour.keinOffenes')}
                    </p>
                    {aktive.length > 0 && (
                      <>
                        <p className="muted small">{$t('wd.aussendienst.ObjektTour.neueRundeText')}</p>
                        <button type="button" className="btn ez-big" disabled={rechnet} onClick={() => void starten(true)}>
                          {rechnet ? $t('wd.aussendienst.ObjektTour.berechnet') : $t('wd.aussendienst.ObjektTour.neueRunde')}
                        </button>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="card">
                    <p style={{ marginTop: 0 }}>
                      <b>{$t('wd.aussendienst.ObjektTour.offenAnzahl', { n: offen.length })}</b>
                    </p>
                    {lage.meineDa && (
                      <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: '4px 0 10px', textAlign: 'left', cursor: 'pointer' }}>
                        <input type="checkbox" style={{ width: 18, height: 18, flex: 'none', margin: '2px 0 0' }} checked={nurMeine} onChange={(e) => setNurMeine(e.target.checked)} />
                        <span>{$t('wd.aussendienst.ObjektTour.meine')}</span>
                      </label>
                    )}
                    <fieldset style={{ border: 0, padding: 0, margin: '0 0 14px' }}>
                      <legend className="muted small" style={{ marginBottom: 6 }}>{$t('wd.aussendienst.ObjektTour.reihenfolge')}</legend>
                      <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: '8px 0', textAlign: 'left', cursor: 'pointer' }}>
                        <input type="radio" style={{ width: 18, height: 18, flex: 'none', margin: '2px 0 0' }} name="ot-reihenfolge" checked={reihenfolge === 'auto'} onChange={() => setWahl('auto')} />
                        <span>{$t('wd.aussendienst.ObjektTour.auto')}</span>
                      </label>
                      {gespeichertMoeglich && (
                        <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: '8px 0', textAlign: 'left', cursor: 'pointer' }}>
                          <input type="radio" style={{ width: 18, height: 18, flex: 'none', margin: '2px 0 0' }} name="ot-reihenfolge" checked={reihenfolge === 'gespeichert'} onChange={() => setWahl('gespeichert')} />
                          <span>{$t('wd.aussendienst.ObjektTour.gespeichert')}</span>
                        </label>
                      )}
                    </fieldset>
                    <button type="button" className="btn ez-big" style={{ width: '100%' }} disabled={rechnet} onClick={() => void starten(false)}>
                      {rechnet ? $t('wd.aussendienst.ObjektTour.berechnet') : $t('wd.aussendienst.ObjektTour.starten')}
                    </button>
                  </div>
                )}
              </>
            );
          }

          // ---- Unterwegs
          const tl = tourLage(stand, imSpiel, erledigt);
          const beenden = (geschafft: boolean) => {
            setEnde({ dokumentiert: tl.erledigt.length, offen: tl.offen.length, geschafft });
            merken(null);
          };
          if (tl.offen.length === 0) {
            return (
              <div className="card" style={{ textAlign: 'center', padding: 20 }}>
                <h2 style={{ marginTop: 0 }}>{$t('wd.aussendienst.ObjektTour.geschafft')}</h2>
                <p>{$t('wd.aussendienst.ObjektTour.dokumentiertAnzahl', { n: tl.erledigt.length })}</p>
                <div className="ez-actions">
                  <button type="button" className="btn ez-big" onClick={() => { merken(null); navigate(base); }}>
                    {$t('wd.aussendienst.ObjektTour.fertig')}
                  </button>
                </div>
              </div>
            );
          }
          const ziel = name(tl.offen[0])!;
          const nr = tl.erledigt.length + 1;
          const mitPunkt = ziel.lat != null && ziel.lng != null;
          const entfernung = mitPunkt && hier ? luftlinieM(hier, { lat: ziel.lat!, lng: ziel.lng! }) : null;
          const rest = tl.offen.slice(1);
          return (
            <>
              <p className="muted" style={{ marginTop: -6 }}>
                <b>{$t('wd.aussendienst.ObjektTour.kopf', { nr, gesamt: tl.gesamt })}</b>
                {' · '}
                {$t('wd.aussendienst.ObjektTour.dokumentiertAnzahl', { n: tl.erledigt.length })}
              </p>
              {offline && (
                <div className="info-box">
                  <CloudOff className="i" aria-hidden /> {$t('wd.pages.Einsatz.keineVerbindungObjektlisteVom')}
                </div>
              )}
              {hinweis && <p className="ez-warn small" role="status">{hinweis}</p>}
              <div className="card" style={{ padding: 18 }}>
                <span className="muted small">{$t('wd.aussendienst.ObjektTour.naechstes')}</span>
                <h2 style={{ margin: '4px 0 2px', fontSize: 24 }}>{ziel.name}</h2>
                {ziel.address && <p style={{ margin: '0 0 6px' }}>{ziel.address}</p>}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  <ListenZusatz info={lage.info.get(ziel.id)} />
                </div>
                {(!mitPunkt || entfernung != null) && <p className="muted small" style={{ margin: '0 0 14px' }}>
                  <MapPin className="i" aria-hidden />{' '}
                  {!mitPunkt
                    ? $t('wd.aussendienst.ObjektTour.ohneKartenpunkt')
                    : entfernung == null
                      ? ''
                      : entfernung < 60
                        ? $t('wd.aussendienst.ObjektTour.duBistDa', { entfernung: fmtDistance(entfernung) })
                        : $t('wd.aussendienst.ObjektTour.luftlinie', { entfernung: fmtDistance(entfernung) })}
                </p>}
                {mitPunkt && entfernung == null && <div style={{ height: 8 }} />}
                <div className="ez-actions" style={{ flexDirection: 'column', gap: 10 }}>
                  <Link to={`${base}/objekt/${ziel.id}`} className="btn ez-big" style={{ width: '100%' }}>
                    {$t('wd.aussendienst.ObjektTour.dokumentieren')}
                  </Link>
                  <a href={naviUrl(ziel, ios)} target="_blank" rel="noopener noreferrer" className="btn ghost ez-big" style={{ width: '100%' }}>
                    {$t('wd.aussendienst.ObjektTour.navigieren')}
                  </a>
                  {tl.offen.length > 1 && (
                    <button type="button" className="btn ghost" style={{ width: '100%' }} onClick={() => merken(tourUeberspringen(stand, ziel.id))}>
                      {$t('wd.aussendienst.ObjektTour.ueberspringen')}
                    </button>
                  )}
                </div>
                {tl.offen.length > 1 && <p className="muted small" style={{ marginBottom: 0 }}>{$t('wd.aussendienst.ObjektTour.ueberspringenHinweis')}</p>}
              </div>

              {rest.length > 0 && (
                <details className="card">
                  <summary>{$t('wd.aussendienst.ObjektTour.danach', { n: rest.length })}</summary>
                  <ol style={{ margin: '10px 0 0', paddingLeft: 22 }}>
                    {rest.map((id) => {
                      const p = name(id);
                      return p ? (
                        <li key={id} style={{ padding: '4px 0' }}>
                          <b>{p.name}</b>
                          {p.address ? <span className="muted"> · {p.address}</span> : null}
                        </li>
                      ) : null;
                    })}
                  </ol>
                </details>
              )}

              <button type="button" className="btn ghost" style={{ width: '100%', marginTop: 8 }} onClick={() => beenden(false)}>
                {$t('wd.aussendienst.ObjektTour.beenden')}
              </button>
            </>
          );
        }}
      </LoadGuard>
    </div>
  );
}
