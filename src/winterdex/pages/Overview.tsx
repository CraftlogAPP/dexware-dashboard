import { Link, useLocation } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import {
  fetchOperationMeta,
  fetchOperations,
  fetchProperties,
  type OpMeta,
} from '../api';
import { ActionBadge, LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { ErsteSchritte } from '../../components/ErsteSchritte';
import type { ErsteSchritteAdapter } from '../../lib/ersteSchritte';
import { fmtDateTime } from '../../lib/format';
import { lastOpByProperty, propertyNameMap, quelleListe, weatherLabel } from '../labels';
import { HeuteNacht } from '../HeuteNacht';
import { MorgenKopf } from '../MorgenKopf';
import { RueckblickHinweis } from '../RueckblickHinweis';
import { NeuHinweis } from '../MitteilungsCenter';
import { NeuWeckerHinweis } from '../NeuWeckerHinweis';
import { faehigFuer } from '../wetterFaehig';
import { KARTE_ANKER, weckerFrei } from '../mitteilungenDaten';
import { useMitteilungen } from '../mitteilungenKontext';
import { betriebsZone } from '../nachweisZeit';
import type { Operation, Property } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

interface OverviewData {
  properties: Property[];
  /** schmale Metadaten (bis 2000 jüngste Einsätze) für KPIs + Fälligkeit */
  meta: OpMeta[];
  /** die 10 jüngsten Einsätze in voller Breite für die Tabelle */
  recentOps: Operation[];
}

/** „Erste Schritte“ für neue Betriebe: Objekte einlesen, App, Team, erster Einsatz */
const START: ErsteSchritteAdapter = {
  stock: { get what() { return $t('wd.pages.Overview.objekte'); }, importTo: 'objekte/import', listTo: 'objekte' },
  first: {
    get title() { return $t('wd.pages.Overview.ersterEinsatz'); },
    get text() { return $t('wd.pages.Overview.raeumenUndStreuenIn'); },
    fieldTo: 'aussendienst',
    get fieldLabel() { return $t('wd.pages.Overview.aussendienst'); },
  },
  teamTo: 'team',
};

export function Overview() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  // „Zur Karte“ aus der Box einer Mitteilung (…/winterdex#heute-nacht): Karte aufgeklappt, ins Bild — bei jedem Sprung neu
  const { hash, key } = useLocation();
  const zurKarte = hash === `#${KARTE_ANKER}` ? key : null;
  // „Alle Mitteilungen ›“ in der Karte nur, wenn der Server Mitteilungen anbietet (sonst zeigt die Seite nur „noch nicht verfügbar“)
  const mt = useMitteilungen();
  // Monatsrückblick (Alex 02.12.2026): Karte am Monatsanfang und Link nur für Inhaber/Verwalter (Betriebszahlen; in der App
  // sehen Außendienst-Mitarbeiter ihn gar nicht mehr)
  const chef = orgCtx?.role === 'owner' || orgCtx?.role === 'admin';

  const state = useAsync<OverviewData>(async () => {
    const [properties, meta, recentOps] = await Promise.all([
      fetchProperties(client),
      fetchOperationMeta(client),
      fetchOperations(client, { limit: 10 }),
    ]);
    return { properties, meta, recentOps };
  }, [client]);
  // Live: neue Einsätze aus der App erscheinen ohne Neuladen.
  useLiveRefresh([state.refresh]);

  return (
    <>
      <h1>{$t('wd.pages.Overview.uebersicht')}</h1>
      {orgCtx && (
        <p className="muted" style={{ marginTop: -6 }}>
          {$tj('wd.pages.Overview.saisonImBlickLive', { name: orgCtx.org.name })}{chef && <> <Link to="rueckblick">{$t('wd.pages.Overview.monatsrueckblick')}</Link></>}
        </p>
      )}
      {/* neuer Betrieb: Wegweiser ganz oben (stand bis 22.12.2026 unter der Wetterkarte, am Handy 3000 px tief) */}
      {state.data && (
        <ErsteSchritte
          adapter={START}
          stock={state.data.properties.length}
          first={state.data.meta.some((o) => !o.canceled) || state.data.recentOps.some((o) => !o.canceled)}
        />
      )}
      {/* Morgen-Übersicht (Alex 02.12.2026): der Tag auf einen Blick — Lage, Fortschritt, EIN Knopf (gleich wie die App) */}
      {orgCtx && (
        <MorgenKopf
          client={client}
          orgId={orgCtx.org.id}
          tz={betriebsZone(orgCtx.org)}
          rolle={orgCtx.role}
          objekte={state.data ? state.data.properties.filter((p) => p.active) : null}
          ops={state.data?.meta}
          links={{ aussendienst: 'aussendienst', objekt: (id) => `objekte/${id}` }}
          onObjekteNeu={state.refresh}
          rechts={state.data && state.data.properties.length > 0 && <Kennzahlen properties={state.data.properties} meta={state.data.meta} />}
        >
          {(team) => (<>
          {/* Monatsrückblick „Dein November“ — nur vom 1. bis 7. des Folgemonats, nur Inhaber/Verwalter */}
          {chef && <RueckblickHinweis client={client} orgId={orgCtx.org.id} tz={betriebsZone(orgCtx.org)} rolle={orgCtx.role} />}
          {/* EINMAL „Neu: Einsatz-Wecker und „Wecken bei““ — nur Inhaber/Verwalter, erst nach dem Hinweis „Neu: Heute Nacht“;
              „Wecken bei“ gehört zur Glätte-Frühwarnung → nur Betriebe mit Wetter-Funktionen (wetterFaehig.ts) */}
          {chef && (state.data?.properties.length ?? 0) > 0 && faehigFuer(orgCtx.org.land).glaetteWeckung && <NeuWeckerHinweis team="team" />}
          {/* Wetter-Guide: Karte „Heute Nacht“ über den Kennzahlen — nur wenn der Server sie für den Betrieb freigibt;
              darüber EINMAL der Hinweis „Neu: Heute Nacht und Mitteilungen“ (nur Bestand, nur wenn die Karte zu sehen ist) */}
          <HeuteNacht
            client={client}
            orgId={orgCtx.org.id}
            land={orgCtx.org.land}
            rolle={orgCtx.role}
            tz={betriebsZone(orgCtx.org)}
            ops={state.data?.meta}
            team={team}
            links={{ objekte: 'objekte', team: 'team', abo: 'abo', mitteilungen: mt?.da ? 'mitteilungen' : null }}
            aufklappen={zurKarte}
            davor={(d) => <NeuHinweis wecker={weckerFrei(d.guide_live_arten)} />}
          />
          </>)}
        </MorgenKopf>
      )}

      <LoadGuard state={state}>
        {({ properties, meta, recentOps }) => {
          const names = propertyNameMap(properties);
          const { lastByProp, staleProps } = zahlen(properties, meta);

          return (
            <>
              {staleProps.length > 0 && (
                <>
                  <div className="section-head">
                    <h2>{$t('wd.pages.Overview.langeNichtDokumentiert')}</h2>
                    <Link to="objekte" className="small">
                      {$t('wd.pages.Overview.alleObjekte')}
                    </Link>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{$t('wd.pages.Overview.objekt')}</th>
                          <th>{$t('wd.pages.Overview.adresse')}</th>
                          <th>{$t('wd.pages.Overview.letzterEinsatz')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {staleProps.slice(0, 8).map((p) => {
                          const last = lastByProp.get(p.id);
                          return (
                            <tr key={p.id}>
                              <td>
                                <Link to={`objekte/${p.id}`}>{p.name}</Link>
                              </td>
                              <td className="wrap muted">{p.address}</td>
                              <td>
                                {last ? (
                                  fmtDateTime(last.started_at)
                                ) : (
                                  <span className="badge amber">{$t('wd.pages.Overview.nochNie')}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="section-head">
                <h2>{$t('wd.pages.Overview.letzteEinsaetze')}</h2>
                <Link to="einsaetze" className="small">
                  {$t('wd.pages.Overview.alleEinsaetze')}
                </Link>
              </div>
              {recentOps.length === 0 ? (
                <div className="card empty">
                  {$t('wd.pages.Overview.nochKeineEinsaetzeDokumentiert')}
                </div>
              ) : (
                <div className="table-wrap karten-kurz">
                  <table>
                    <thead>
                      <tr>
                        <th>{$t('wd.pages.Overview.zeitpunkt')}</th>
                        <th className="titel">{$t('wd.pages.Overview.objekt')}</th>
                        <th className="st">{$t('wd.pages.Overview.massnahme')}</th>
                        <th>{$t('wd.pages.Overview.wetter')}</th>
                        <th>{$t('wd.pages.Overview.dokumentiertVon')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentOps.map((op) => (
                        <tr key={op.id}>
                          <td>
                            <Link to={`einsaetze/${op.id}`}>
                              {fmtDateTime(op.started_at)}
                            </Link>
                          </td>
                          <td className="wrap">{names.get(op.property_id) ?? '—'}</td>
                          <td>
                            <ActionBadge action={op.action} canceled={op.canceled} />
                          </td>
                          <td className="muted">{weatherLabel(op.weather)}</td>
                          <td className="muted">{op.performer_name ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {quelleListe(recentOps.map((op) => op.weather), orgCtx?.org.land) && <p className="table-source muted small">{quelleListe(recentOps.map((op) => op.weather), orgCtx?.org.land)}</p>}
                </div>
              )}
            </>
          );
        }}
      </LoadGuard>
    </>
  );
}

/** Zahlen der Übersicht aus den schmalen Metadaten (Stornos zählen nicht) */
function zahlen(properties: Property[], meta: OpMeta[]) {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const activeProps = properties.filter((p) => p.active);
  const valid = meta.filter((o) => !o.canceled);
  const ops7 = valid.filter((o) => now - new Date(o.started_at).getTime() <= 7 * dayMs);
  const ops24 = ops7.filter((o) => now - new Date(o.started_at).getTime() <= dayMs);
  const lastByProp = lastOpByProperty(meta);
  const staleProps = activeProps.filter((p) => {
    const last = lastByProp.get(p.id);
    return !last || now - new Date(last.started_at).getTime() > 2 * dayMs;
  });
  return { activeProps, valid, ops7, ops24, lastByProp, staleProps };
}

function Kennzahlen({ properties, meta }: { properties: Property[]; meta: OpMeta[] }) {
  const { activeProps, ops7, ops24, staleProps } = zahlen(properties, meta);
  return (
    <div className="kpi-grid">
      <div className="kpi">
        <div className="kpi-label">{$t('wd.pages.Overview.aktiveObjekte')}</div>
        <div className="kpi-value">{activeProps.length}</div>
        <div className="kpi-sub">{properties.length}{$t('wd.pages.Overview.insgesamt')}</div>
      </div>
      <div className="kpi">
        <div className="kpi-label">{$t('wd.pages.Overview.einsaetze24H')}</div>
        <div className="kpi-value">{ops24.length}</div>
        <div className="kpi-sub">{$t('wd.pages.Overview.ohneStornos')}</div>
      </div>
      <div className="kpi">
        <div className="kpi-label">{$t('wd.pages.Overview.einsaetze7Tage')}</div>
        <div className="kpi-value">{ops7.length}</div>
        <div className="kpi-sub">{$t('wd.pages.Overview.ohneStornos')}</div>
      </div>
      <div className="kpi">
        <div className="kpi-label">{$t('wd.pages.Overview.t48HOhneEinsatz')}</div>
        <div className="kpi-value">{staleProps.length}</div>
        <div className="kpi-sub">{$tj('wd.pages.Overview.vonAktivenObjekten', { length: activeProps.length })}</div>
      </div>
    </div>
  );
}
