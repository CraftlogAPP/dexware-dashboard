// Einsatz erfassen — Objektliste fürs Handy (Übergang fürs iPhone, solange es die App dort nicht gibt).
// Wie die Objektliste der App: heute noch offene Objekte zuerst, erledigte mit Uhrzeit. Antippen → erfassen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronRight, CloudOff, Search, Smartphone } from 'lucide-react';
import { LoadGuard, useAsync, useLiveRefresh } from '../../components/ui';
import { Modal } from '../../components/form';
import { fmtDateTime, fmtTime } from '../../lib/format';
import { useEinsatz, usePendingSync } from '../einsatz/context';
import { loadEinsatzData } from '../einsatz/data';
import { deletePending, emitPendingChanged, listDraftPropertyIds, type Pending } from '../einsatz/store';
import { nextTryLabel as nextLabel } from '../../lib/retryLater';
import { isIOS, isStandalone } from '../../lib/pwa';
import { GratisFehler } from '../GratisHinweise';
import { aufGratisAenderung, gratisArt } from '../gratisLage';
import { nachTour } from '../tour';
import { tourAktiv } from '../aussendienst/objektTourRechnung';
import { listenLage, listenRang } from '../aussendienst/objektListeLage';
import { ListenKopf, ListenVon, ListenZusatz, RuhigListe, useListenStand } from '../aussendienst/ObjektListeStand';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

const HOME_HINT_KEY = 'wd-home-hinweis-weg';

export function Einsatz() {
  const { be, userId, orgId, base, owner } = useEinsatz();
  const state = useAsync(() => loadEinsatzData(be, userId, orgId), [be, userId, orgId]);
  useLiveRefresh([state.refresh]);
  // Nach „Objekte wählen“ (Gratis nach Ablauf von Pro) sind Objekte stillgelegt → Liste auffrischen
  useEffect(() => aufGratisAenderung(state.refresh), [state.refresh]);
  const { pending, sending, sendNow } = usePendingSync();
  const [draftPropIds, setDraftPropIds] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  // Team-Stand vom Server wie in der App (19.12.2026): erledigt von wem, wieder fällig, gerade dort, kein Einsatz angeordnet
  const liste = useListenStand(orgId);
  const [nurMeine, setNurMeine] = useState(true);
  const [discard, setDiscard] = useState<Pending | null>(null);
  const standalone = useMemo(() => isStandalone(), []);
  const iosSafari = useMemo(() => isIOS() && !standalone, [standalone]);
  const [homeHintGone, setHomeHintGone] = useState(() => {
    try {
      return localStorage.getItem(HOME_HINT_KEY) === '1';
    } catch {
      return false;
    }
  });
  const hideHomeHint = () => {
    setHomeHintGone(true);
    try {
      localStorage.setItem(HOME_HINT_KEY, '1');
    } catch {
      /* nur Komfort */
    }
  };

  useEffect(() => {
    let alive = true;
    // nur die Schlüssel lesen (keine Fotos) — reicht für die Markierung „Angefangen“
    void listDraftPropertyIds(userId).then((ids) => {
      if (alive) setDraftPropIds(ids);
    });
    return () => {
      alive = false;
    };
  }, [userId]);

  // Nach dem Nachsenden die Liste auffrischen (sonst bliebe „heute offen“ stehen)
  const pendingCount = pending.length;
  const lastCount = useRef(0);
  useEffect(() => {
    const fewer = pendingCount < lastCount.current;
    lastCount.current = pendingCount;
    if (fewer) state.refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCount]);

  const draftIds = useMemo(() => new Set(draftPropIds), [draftPropIds]);

  return (
    <div className="ez">
      <h1>{$t('wd.pages.Einsatz.einsatzErfassen')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.Einsatz.objektAntippenUhrzeitStandort')}
      </p>

      {/* Objekt-Tour (19.12.2026, Kundenanruf iPhone/Safari): der Reihe nach von Objekt zu Objekt — wie „Tour starten“ in der App */}
      <div className="card" style={{ marginBottom: 14 }}>
        <Link to={`${base}/objekt-tour`} className="btn ez-big" style={{ width: '100%' }}>
          {tourAktiv(userId) ? $t('wd.pages.Einsatz.objektTourFortsetzen') : $t('wd.pages.Einsatz.objektTourStarten')}
        </Link>
        <p className="muted small" style={{ margin: '8px 0 0' }}>{$t('wd.pages.Einsatz.objektTourText')}</p>
      </div>

      {/* iPhone in Safari: einmal auffällig empfehlen, den Außendienst auf den Home-Bildschirm zu legen (Feldtest 24.11.) */}
      {iosSafari && !homeHintGone && (
        <div className="ez-home-card" role="note">
          <b>
            <Smartphone className="i" aria-hidden />{$t('wd.pages.Einsatz.tippWinterdexAufDen')}
          </b>
          <p>
            {$t('wd.pages.Einsatz.dannOeffnetWinterdexWie')}
          </p>
          <ol>
            <li>{$t('wd.pages.Einsatz.untenAufTeilenTippen')}</li>
            <li>{$t('wd.pages.Einsatz.zumHomeBildschirmHinzufuegen')}</li>
            <li>{$t('wd.pages.Einsatz.winterdexUeberDasNeue')}</li>
          </ol>
          <p className={pending.length > 0 ? 'ez-warn small' : 'muted small'}>
            {$t('wd.pages.Einsatz.vorherHierAllesWartende')}
            {pending.length > 0 ? $t('wd.pages.Einsatz.gerade', { w: pending.length === 1 ? $t('wd.pages.Einsatz.wartet1Einsatz') : $t('wd.pages.Einsatz.wartenEinsaetze', { length: pending.length, '#': pending.length }) }) : ''}{$t('wd.pages.Einsatz.wasInSafariWartet')}
          </p>
          <button type="button" className="btn ghost small" onClick={hideHomeHint}>
            {$t('wd.pages.Einsatz.verstanden')}
          </button>
        </div>
      )}

      {pending.length > 0 && (
        <div className="ez-pending" role="status">
          <div className="ez-pending-head">
            <CloudOff className="i" aria-hidden />
            <b>
              {pending.length === 1 ? $t('wd.pages.Einsatz.t1EinsatzWartet') : $t('wd.pages.Einsatz.einsaetzeWarten', { length: pending.length, '#': pending.length })}{$t('wd.pages.Einsatz.aufDieUebertragung')}
            </b>
          </div>
          <p className="small">
            {$t('wd.pages.Einsatz.sicherAufDiesemGeraet')}
          </p>
          <ul>
            {pending.map((p) => (
              <li key={p.key}>
                <span>
                  {p.propertyName} · {fmtDateTime(p.row.started_at)}
                  {p.lastError && (
                    <span className="ez-pending-err">
                      {$tj('wd.pages.Einsatz.vomServerNichtAngenommen', { lastError: p.lastError, nextLabel: nextLabel(p) })}
                    </span>
                  )}
                </span>
                {p.lastError && (
                  <button type="button" className="btn ghost small" onClick={() => setDiscard(p)}>
                    {$t('wd.pages.Einsatz.verwerfen')}
                  </button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className="btn small" onClick={sendNow} disabled={sending}>
            {sending ? $t('wd.pages.Einsatz.sendet') : $t('wd.pages.Einsatz.jetztSenden')}
          </button>
          {/* Gratis nach Ablauf von Pro: statt nur „nicht angenommen“ gleich wählen/tauschen bzw. Pro holen */}
          {(() => {
            const g = pending.find((p) => p.lastError && gratisArt(p.lastError));
            const art = g ? gratisArt(g.lastError) : null;
            return g && art ? (
              <GratisFehler
                art={art}
                zielId={g.row.property_id}
                aboUrl={`${base}/abo`}
                zusatz={$t('wd.pages.Einsatz.dieWartendenEinsaetzeBleiben')}
                onGewaehlt={sendNow}
              />
            ) : null;
          })()}
        </div>
      )}

      <LoadGuard state={state}>
        {({ properties, todayOps, offline }) => {
          // Team-Stand vom Server wie in der App (gibt es ihn dort nicht: Einsätze seit Mitternacht; lädt er noch oder gerade nicht:
          // nichts behaupten); vom Server abgelehnte Einsätze zählen nicht
          // als „heute erledigt“ (20.11.2026), noch wartende eigene schon
          const ohneStand = liste.laedt || liste.unbekannt;
          const lage = listenLage(properties, offline ? null : liste.stand, ohneStand ? [] : todayOps, pending.filter((p) => !p.lastError).map((p) => p.row), userId, nurMeine, new Date(), liste.altSeit !== null);
          const active = lage.anzeigen;
          const doneAt = lage.doneAt;
          const q = query.trim().toLowerCase();
          const shown = active
            .filter((p) => !q || `${p.name} ${p.address} ${p.customer_name ?? ''}`.toLowerCase().includes(q))
            // heute offene zuerst, darin in Tour-Reihenfolge (teamweit, leere zuletzt), dann Name
            .sort((a, b) => listenRang(lage.info.get(a.id)) - listenRang(lage.info.get(b.id)) || nachTour(a, b));

          if (active.length === 0 && lage.ruhigListe.length === 0) {
            return (
              <div className="card empty">
                {owner ? (
                  <>
                    {$t('wd.pages.Einsatz.nochKeineAktivenObjekte')}<Link to={`${base}/objekte`}>{$t('wd.pages.Einsatz.objekte')}</Link>{$t('wd.pages.Einsatz.einObjektAnDanach')}
                  </>
                ) : (
                  $t('wd.pages.Einsatz.nochKeineAktivenObjekte2')
                )}
              </div>
            );
          }
          return (
            <>
              {offline && (
                <div className="info-box">
                  {$t('wd.pages.Einsatz.keineVerbindungObjektlisteVom')}
                </div>
              )}
              <ListenKopf
                lage={lage}
                objekte={properties}
                stand={offline ? null : liste.stand}
                laedt={liste.laedt}
                unbekannt={liste.unbekannt}
                altSeit={liste.altSeit}
                offline={offline}
                nurMeine={nurMeine}
                setNurMeine={setNurMeine}
                onStandNeu={liste.refresh}
                onObjekteNeu={state.refresh}
              />

              {active.length > 6 && (
                <label className="ez-search">
                  <Search className="i" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={$t('wd.pages.Einsatz.objektSuchen')}
                    aria-label={$t('wd.pages.Einsatz.objektSuchen')}
                  />
                </label>
              )}

              {shown.length === 0 && (!!q || lage.ruhigListe.length === 0) ? (
                <div className="card empty">{$t('wd.pages.Einsatz.keinObjektGefunden')}</div>
              ) : (
                <ul className="ez-list">
                  {shown.map((p) => {
                    const at = doneAt.get(p.id);
                    return (
                      <li key={p.id}>
                        <Link to={`${base}/objekt/${p.id}`} className={`ez-prop${at ? ' done' : ''}`}>
                          <span className="ez-prop-text">
                            <b>{p.name}</b>
                            <span className="muted">{p.address}</span>
                            <ListenVon info={lage.info.get(p.id)} />
                          </span>
                          <span className="ez-prop-side">
                            {draftIds.has(p.id) && <span className="badge amber">{$t('wd.pages.Einsatz.angefangen')}</span>}
                            <ListenZusatz info={lage.info.get(p.id)} />
                            {at ? (
                              <span className="badge green">
                                <Check className="i" aria-hidden /> {fmtTime(at)}
                              </span>
                            ) : (
                              // ohne Netz bzw. Team-Stand ist unbekannt, was heute schon erledigt wurde → dann lieber nichts behaupten
                              !offline && !ohneStand && <span className="badge">{$t('wd.pages.Einsatz.heuteOffen')}</span>
                            )}
                            <ChevronRight className="i" aria-hidden />
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              <RuhigListe liste={lage.ruhigListe} base={base} />
            </>
          );
        }}
      </LoadGuard>

      {!standalone && (
        <details className="ez-home">
          <summary>
            <Smartphone className="i" aria-hidden />{$t('wd.pages.Einsatz.wieEineAppAuf')}
          </summary>
          <p>
            <b>{$t('wd.pages.Einsatz.iphoneSafari')}</b>{$t('wd.pages.Einsatz.aufTeilenTippenNeuere')}
            <br />
            <b>{$t('wd.pages.Einsatz.androidChrome')}</b>{$t('wd.pages.Einsatz.obenRechtsAufApp')}
          </p>
          <p className="muted small">
            {$t('wd.pages.Einsatz.dasSymbolOeffnetDirekt')}
          </p>
        </details>
      )}

      {discard && (
        <Modal title={$t('wd.pages.Einsatz.einsatzVerwerfen')} onClose={() => setDiscard(null)} dirty={false}>
          <p>
            {discard.propertyName} · {fmtDateTime(discard.row.started_at)}
          </p>
          <p className="muted">
            {$t('wd.pages.Einsatz.derServerHatDiesen')}
          </p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="btn ghost" onClick={() => setDiscard(null)}>
              {$t('wd.pages.Einsatz.behalten')}
            </button>
            <button
              type="button"
              className="btn ez-danger"
              onClick={() => {
                void deletePending(discard.row.id).then(emitPendingChanged);
                setDiscard(null);
              }}
            >
              {$t('wd.pages.Einsatz.endgueltigVerwerfen')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

