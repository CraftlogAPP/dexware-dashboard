// Weihnachtsgeschenk 2026 im Browser (Alex 26.12.2026) — Seite /app/<app>/weihnachten und Hinweis über der Übersicht, für alle Bereiche
// an EINER Stelle eingebaut (components/AppArea.tsx). Aufbau, Regeln und Sätze wie in den Apps (Vorlage ObjektDex: WeihnachtenScreen.tsx):
// 1 Woche Pro, persönlicher Code, „Einlösen“ mit Rückfrage, danach „Pro bis …“. Nur für die Inhaberin oder den Inhaber (oder ein Konto
// noch ohne Betrieb). Andere Dexware-Apps stehen nur in deutscher Oberfläche dabei (DE/AT/CH/LI), darum sind diese Sätze hier direkt Deutsch.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CircleCheck, Copy, Gift, Loader2, X } from 'lucide-react';
import { appIcon, getApp, type AppConfig } from '../apps/registry';
import { useAppAuth } from '../auth/AppAuthContext';
import { geschenkPfad, GESCHENK_ENDE } from '../lib/weihnachtenWeg.ts';
import { BAUMDEX_CODE_FELD, NUTZEN, einloesungFuer, hinweisZeigen, laeuftNoch, sichtbareApps, wDatum, wocheBis, type WFehler, type WStand } from '../lib/weihnachten.ts';
import { geschenkApi, hatTeam, type GeschenkApi, type GeschenkBetrieb } from '../lib/weihnachtenApi';
import { dexwareAngeboteSichtbar } from '../winterdex/wetterFaehig';
import { meldeGratisAenderung } from '../winterdex/gratisLage';
import { Modal } from './form';
import { $sprache, $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import '../i18n/de/wg.ts';
import './weihnachten.css';

const tag = (iso: string | number | null | undefined): string => wDatum(iso, $sprache());
const appName = (id: string): string => getApp(id)?.name ?? id;
/** Ein neues Konto gibt es dort nur in der App — wer ohne Konto einlöst, soll das vorher wissen (BaumDex: Konto im eigenen Portal) */
const kontoNurInDerApp = (id: string): boolean => id !== 'baumdex' && !getApp(id)?.webSignup;

function fehlerSatz(f: WFehler, name: string, stand: WStand | null): string {
  switch (f) {
    case 'schon_eingeloest':
      return $t('wg.Weihnachten.fehlerSchonEingeloest', { name });
    case 'nicht_dabei':
      return $t('wg.Weihnachten.fehlerNichtDabei');
    case 'abgelaufen':
      return $t('wg.Weihnachten.fehlerAbgelaufen', { datum: tag(stand?.ende ?? GESCHENK_ENDE - 1000) });
    case 'noch_nicht':
      return $t('wg.Weihnachten.fehlerNochNicht', { datum: tag(stand?.start) });
    case 'anmeldung_ungueltig':
    case 'nicht_dein_code':
      return $t('wg.Weihnachten.fehlerAnmeldung');
    case 'zu_viele_versuche':
      return $t('wg.Weihnachten.fehlerZuViele');
    case 'offline':
      return $t('wg.Weihnachten.fehlerOffline');
    default:
      return $t('wg.Weihnachten.fehlerServer');
  }
}

/** Eigene Sätze der Bereiche ohne Team (nur Deutsch, wie in der App); alle anderen: „Pro für dich und dein Team“ */
const OHNE_TEAM: Readonly<Record<string, { nutzen: string; zusatz: string }>> = {
  craftdex: { nutzen: 'Diese App – unbegrenzt viele Projekte', zusatz: ': unbegrenzt viele Projekte' },
  tourdex: { nutzen: 'Diese App – Pro für dein Konto', zusatz: '' },
  schutzdex: { nutzen: 'Diese App – Pro für deinen Betrieb', zusatz: ' für deinen Betrieb' },
};

// ---------------------------------------------------------------------------------------------------- Seite

/** Seite im Bereich: Verbindung mit der Anmeldung dieses Bereichs. */
export function WeihnachtenSeite() {
  const { app, client, session } = useAppAuth();
  const [api] = useState(() => (session ? geschenkApi(app, session, client) : null));
  if (!api) return null;
  return <WeihnachtenInhalt app={app} api={api} email={session?.user.email ?? null} />;
}

type Phase = { art: 'laden' } | { art: 'fehler'; fehler: WFehler } | { art: 'mitarbeiter' } | { art: 'stand'; stand: WStand; betrieb: GeschenkBetrieb; pro: boolean };
type Freischaltung = 'pruefe' | 'ok' | 'spaeter';

export function WeihnachtenInhalt({ app, api, email }: { app: AppConfig; api: GeschenkApi; email: string | null }) {
  const [phase, setPhase] = useState<Phase>({ art: 'laden' });
  const [frage, setFrage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [erfolg, setErfolg] = useState<{ app: string; proBis: string } | null>(null);
  const [frei, setFrei] = useState<Freischaltung>('ok');
  const [kopiert, setKopiert] = useState(false);
  const lebt = useRef(true);
  const oben = useRef<HTMLDivElement>(null);
  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);

  const laden = useCallback(async () => {
    setPhase({ art: 'laden' });
    try {
      const betrieb = await api.betrieb();
      // Mitarbeiter und Verwalter: nichts abholen, sonst bekäme jedes Teammitglied einen Code, der dem Betrieb nichts bringt
      if (betrieb.rolle === 'andere') return void (lebt.current && setPhase({ art: 'mitarbeiter' }));
      const [r, pro] = await Promise.all([api.stand(true), api.pro().catch(() => null)]);
      if (!lebt.current) return;
      setPhase(r.ok ? { art: 'stand', stand: r.wert, betrieb, pro: pro === true } : { art: 'fehler', fehler: r.fehler });
    } catch {
      if (lebt.current) setPhase({ art: 'fehler', fehler: 'server' });
    }
  }, [api]);
  useEffect(() => {
    void laden();
  }, [laden]);

  const stand = phase.art === 'stand' ? phase.stand : null;
  const andereApps = phase.art === 'stand' ? dexwareAngeboteSichtbar(phase.betrieb.land) : $sprache() === 'de';
  const apps = sichtbareApps(stand, app.id, andereApps);
  const ohneWebKonto = apps.filter((a) => a !== app.id && kontoNurInDerApp(a)).map(appName);
  const nurDieseApp = stand ? !apps.some((a) => a !== app.id) : !andereApps;
  const uebersicht = `/app/${app.id}`;

  const einloesen = async (ziel: string) => {
    if (phase.art !== 'stand' || !phase.stand.code || busy) return;
    const { betrieb } = phase;
    setFrage(null);
    setFehler(null);
    setBusy(ziel);
    const r = await api.einloesen(phase.stand.code, ziel);
    const neu = r.ok || r.fehler === 'schon_eingeloest' ? await api.stand(true) : null;
    if (!lebt.current) return;
    setBusy(null);
    if (neu?.ok) setPhase((p) => (p.art === 'stand' ? { ...p, stand: neu.wert } : p));
    if (!r.ok) return setFehler(fehlerSatz(r.fehler, appName(ziel), phase.stand));
    // Ließ sich der neue Stand nicht laden, zeigt die Liste trotzdem, was gerade eingelöst wurde
    if (!neu?.ok) {
      const e = { app: r.wert.app, eingeloestAm: new Date().toISOString(), proBis: r.wert.proBis };
      setPhase((p) => (p.art === 'stand' ? { ...p, stand: { ...p.stand, einloesungen: [...p.stand.einloesungen, e] } } : p));
    }
    setErfolg({ app: ziel, proBis: r.wert.proBis });
    oben.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    // Der Bereich selbst: warten, bis seine eigene Pro-Prüfung Pro meldet (ohne Betrieb gibt es noch nichts freizuschalten)
    if (ziel !== app.id || betrieb.rolle === null) return setFrei('ok');
    setFrei('pruefe');
    const ok = await api.warteAufPro(() => !lebt.current);
    meldeGratisAenderung();
    if (lebt.current) setFrei(ok ? 'ok' : 'spaeter');
  };

  const kopieren = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setKopiert(true);
      setTimeout(() => lebt.current && setKopiert(false), 2200);
    } catch {
      /* der Code steht lesbar da und lässt sich markieren */
    }
  };

  const fuer = hatTeam(app.id) || app.id === 'schutzdex' ? $t('rahmen.components.PaddleKasse.deinenBetrieb') : 'dein Konto';
  return (
    <div className="page gk-page" ref={oben}>
      <span className="gk-zeichen" aria-hidden key={erfolg ? erfolg.app : 'geschenk'}>
        {erfolg ? <Check className="i" /> : <Gift className="i" />}
      </span>
      <p className="gk-schild">{$t('wg.Weihnachten.schild')}</p>
      <h1>{$t('wg.Weihnachten.titel')}</h1>
      {phase.art !== 'mitarbeiter' && stand?.aktiv !== false && (
        <p className="gk-lead">
          {nurDieseApp
            ? $t('wg.Weihnachten.textNurDieseApp', { name: app.name })
            : 'Zu Weihnachten möchten wir dir die Chance geben, unsere Apps in Ruhe zu testen: 1 Woche Pro gratis – in jeder App unten einmal.'}
        </p>
      )}

      {phase.art === 'laden' && (
        <div className="empty" role="status">
          <span className="spinner" />
          <p className="muted">{$t('wg.Weihnachten.auspacken')}</p>
        </div>
      )}
      {phase.art === 'mitarbeiter' && <div className="info-box">{$t('wg.Weihnachten.nurInhaber')}</div>}
      {phase.art === 'fehler' && (
        <>
          <div className="error-box" role="alert">
            {fehlerSatz(phase.fehler, app.name, null)}
          </div>
          <button type="button" className="btn ghost" onClick={() => void laden()}>
            {$t('wg.Weihnachten.nochmal')}
          </button>
        </>
      )}

      {stand && !stand.aktiv && (
        <div className="card">
          <h2 className="gk-h2">{stand.grund === 'noch_nicht' ? $t('wg.Weihnachten.nochNichtTitel') : $t('wg.Weihnachten.vorbeiTitel')}</h2>
          <p className="muted">{stand.grund === 'noch_nicht' ? $t('wg.Weihnachten.nochNichtText', { datum: tag(stand.start) }) : $t('wg.Weihnachten.vorbeiText')}</p>
          {stand.einloesungen.map((e) => (
            <p key={e.app}>
              <b>{appName(e.app)}</b>: {laeuftNoch(e, Date.now()) ? $t('wg.Weihnachten.proBis', { datum: tag(e.proBis) }) : $t('wg.Weihnachten.wocheVorbei')}
            </p>
          ))}
        </div>
      )}

      {stand?.aktiv && stand.code && phase.art === 'stand' && (
        <>
          {erfolg && (
            <div className="gk-erfolg" role="status">
              <CircleCheck className="i" aria-hidden />
              <div>
                <p>
                  {erfolg.app === app.id ? (
                    <b>{$t('wg.Weihnachten.erfolgDieseApp', { name: app.name, datum: tag(erfolg.proBis) })}</b>
                  ) : (
                    <>
                      <b>
                        {appName(erfolg.app)} Pro ist bis {tag(erfolg.proBis)} freigeschaltet.
                      </b>{' '}
                      Melde dich in {appName(erfolg.app)} {email ? <>mit <span className="gk-mail">{email}</span></> : 'mit derselben E-Mail-Adresse'} an – hier im Browser oder in der App.
                    </>
                  )}
                </p>
                {erfolg.app === app.id && frei === 'pruefe' && (
                  <p className="muted small">
                    <Loader2 className="i kasse-spin" aria-hidden />
                    {$tj('rahmen.components.PaddleKasse.freischaltungFuerWirdBestaetigt', { fuer })}
                  </p>
                )}
                {erfolg.app === app.id && frei === 'spaeter' && <p className="muted small">{$tj('rahmen.components.PaddleKasse.dieFreischaltungFuerKann', { fuer })}</p>}
                {erfolg.app === app.id ? (
                  <Link className="btn small" to={uebersicht}>
                    {$t('rahmen.components.PaddleKasse.zurUebersicht')}
                  </Link>
                ) : (
                  <Link className="btn small" to={`/app/${erfolg.app}`}>
                    {appName(erfolg.app)} öffnen
                  </Link>
                )}
              </div>
            </div>
          )}
          {fehler && (
            <div className="error-box" role="alert">
              <b>{$t('wg.Weihnachten.fehlerTitel')}.</b> {fehler}
            </div>
          )}

          {!nurDieseApp && (
            <div className="card gk-code-karte">
              <p className="muted small">Dein persönlicher Code</p>
              <div className="gk-code-zeile">
                <span className="gk-code">{stand.code}</span>
                <button type="button" className="btn ghost small" onClick={() => void kopieren(stand.code!)}>
                  {kopiert ? <Check className="i" aria-hidden /> : <Copy className="i" aria-hidden />}
                  {kopiert ? 'Kopiert' : 'Kopieren'}
                </button>
              </div>
              <p className="small">
                <b>{$t('wg.Weihnachten.gueltig', { datum: tag(stand.ende) })}</b>
              </p>
              <p className="muted small">{$t('wg.Weihnachten.ohneAbo')}</p>
            </div>
          )}
          {!nurDieseApp && (
            <>
              <h2 className="gk-h2">Wo möchtest du Pro testen?</h2>
              <p className="muted small">Du kannst dein Geschenk in jeder App einmal einlösen.</p>
            </>
          )}

          <ul className="gk-liste">
            {apps.map((a) => {
              const e = einloesungFuer(stand, a);
              const laeuft = laeuftNoch(e, Date.now());
              const eigen = a === app.id;
              return (
                <li key={a} className={laeuft ? 'gk-app gk-an' : 'gk-app'}>
                  <img src={appIcon(a)} alt="" width="44" height="44" />
                  <div className="gk-app-text">
                    <b>{appName(a)}</b>
                    <span className="muted small">{eigen ? (OHNE_TEAM[a]?.nutzen ?? $t('wg.Weihnachten.dieseAppNutzen')) : NUTZEN[a]}</span>
                  </div>
                  {e || (eigen && phase.pro) ? (
                    <span className={laeuft ? 'badge green' : 'badge'}>
                      {!e ? $t('wg.Weihnachten.hastDuSchon') : laeuft ? $t('wg.Weihnachten.proBis', { datum: tag(e.proBis) }) : $t('wg.Weihnachten.wocheVorbei')}
                    </span>
                  ) : a === 'baumdex' ? (
                    <a className="btn ghost small" href={BAUMDEX_CODE_FELD} target="_blank" rel="noopener noreferrer">
                      Code eingeben
                    </a>
                  ) : (
                    <button type="button" className="btn small" disabled={!!busy} onClick={() => setFrage(a)} aria-label={`${appName(a)}: ${$t('wg.Weihnachten.einloesen')}`}>
                      {busy === a && <span className="spinner" />}
                      {$t('wg.Weihnachten.einloesen')}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {nurDieseApp ? (
            <>
              <p className="small">
                <b>{$t('wg.Weihnachten.gueltig', { datum: tag(stand.ende) })}</b>
              </p>
              <p className="muted small">{$t('wg.Weihnachten.ohneAbo')}</p>
            </>
          ) : (
            <>
              <h2 className="gk-h2">So funktioniert’s</h2>
              <ol className="gk-schritte">
                <li>Tippe bei einer App auf „Einlösen“.</li>
                <li>
                  Melde dich dort mit derselben E-Mail-Adresse an wie hier{email ? <>: <span className="gk-mail">{email}</span></> : null}. Noch kein Konto? Registriere dich
                  einfach mit dieser Adresse{ohneWebKonto.length ? ` (bei ${new Intl.ListFormat('de').format(ohneWebKonto)} geht das nur in der App auf dem Android-Handy)` : ''}.
                </li>
                <li>Pro ist dort 7 Tage freigeschaltet und endet danach von selbst.</li>
              </ol>
              <p className="muted small">HausDex, AngebotDex und DokuDex machen auch mit: Dort löst du dein Geschenk in der App auf dem Android-Handy ein.</p>
            </>
          )}
        </>
      )}

      {phase.art !== 'laden' && !(erfolg && erfolg.app === app.id) && (
        <Link className="btn ghost gk-weiter" to={uebersicht}>
          {stand?.einloesungen.length ? $t('wg.Weihnachten.fertig') : stand?.aktiv ? $t('wg.Weihnachten.spaeter') : $t('wg.Weihnachten.schliessen')}
        </Link>
      )}

      {frage && stand && (
        <Modal title={$t('wg.Weihnachten.bestaetigenTitel', { name: appName(frage) })} onClose={() => setFrage(null)} dirty={false}>
          <p>
            {frage !== app.id
              ? `Pro gilt ab jetzt bis ${tag(wocheEnde(stand))}. Melde dich in ${appName(frage)} mit ${email ?? 'derselben E-Mail-Adresse wie hier'} an – dort ist Pro dann freigeschaltet.`
              : OHNE_TEAM[frage]
                ? `Pro gilt ab jetzt bis ${tag(wocheEnde(stand))}${OHNE_TEAM[frage].zusatz}. Danach endet es von selbst.`
                : $t('wg.Weihnachten.bestaetigenDieseApp', { datum: tag(wocheEnde(stand)) })}
          </p>
          {frage !== app.id && kontoNurInDerApp(frage) && (
            <p>Noch kein Konto in {appName(frage)}? Lege es zuerst in der App auf dem Android-Handy an, im Browser geht das dort nicht.</p>
          )}
          <div className="gk-frage-knoepfe">
            <button type="button" className="btn ghost" onClick={() => setFrage(null)}>
              {$t('wg.Weihnachten.abbrechen')}
            </button>
            <button type="button" className="btn" onClick={() => void einloesen(frage)}>
              {$t('wg.Weihnachten.jaEinloesen')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

const wocheEnde = (s: WStand): number => wocheBis(Date.now(), s.tage);

// ---------------------------------------------------------------------------------------------------- Hinweis in der Übersicht

const ZU = 'dexware.geschenk.zu.';
const heute = (): string => wDatum(Date.now(), 'de');
function heuteZu(appId: string): boolean {
  try {
    return localStorage.getItem(ZU + appId) === heute();
  } catch {
    return false;
  }
}

/** Hinweis über der Übersicht, solange noch nichts eingelöst ist (Schließen gilt bis morgen). Fehler: einfach kein Hinweis. */
export function WeihnachtenHinweis() {
  const { app, client, session } = useAppAuth();
  const [api] = useState(() => (session ? geschenkApi(app, session, client) : null));
  if (!api || heuteZu(app.id)) return null;
  return <HinweisInhalt app={app} api={api} />;
}

export function HinweisInhalt({ app, api }: { app: AppConfig; api: GeschenkApi }) {
  const [ende, setEnde] = useState<string | null>(null);
  useEffect(() => {
    let lebt = true;
    void (async () => {
      const b = await api.betrieb();
      if (b.rolle === 'andere') return;
      const r = await api.stand(false);
      if (!r.ok) return;
      const andere = dexwareAngeboteSichtbar(b.land);
      // Eigenes Pro zählt nur, wenn es sonst nichts einzulösen gibt; unklar → kein Hinweis (wie in der App)
      const pro = andere ? false : (await api.pro().catch(() => null)) !== false;
      if (lebt && hinweisZeigen(r.wert, app.id, andere, pro)) setEnde(r.wert.ende);
    })().catch(() => undefined);
    return () => {
      lebt = false;
    };
  }, [api, app.id]);
  if (!ende) return null;
  return (
    <div className="gk-hinweis">
      <Link to={geschenkPfad(app.id)} className="gk-hinweis-link">
        <span className="gk-zeichen klein" aria-hidden>
          <Gift className="i" />
        </span>
        <span className="gk-hinweis-text">
          <b>{$t('wg.Weihnachten.hinweisTitel')}</b>
          <span>{$t('wg.Weihnachten.hinweisText', { datum: tag(ende) })}</span>
        </span>
      </Link>
      <button
        type="button"
        className="confirm-x"
        aria-label={$t('rahmen.components.AppArea.meldungSchliessen')}
        onClick={() => {
          setEnde(null);
          try {
            localStorage.setItem(ZU + app.id, heute());
          } catch {
            /* dann kommt er beim nächsten Laden wieder */
          }
        }}
      >
        <X className="i" aria-hidden />
      </button>
    </div>
  );
}
