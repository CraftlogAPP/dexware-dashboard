// Kauf-Karte „Direkt hier kaufen“ mit der Paddle-Kasse über der Seite (RevenueCat Web SDK, Weg A seit 26.11.2026).
// Erscheint nur, wenn die Kasse eingeschaltet ist (src/lib/paddleKasse.ts → kasseKonfig) und die Abo-Seite überhaupt
// eine Kauf-Karte zeigen darf (darfKaufen) — sonst bleibt alles wie bisher (WebBuy mit ausgegrauten Kacheln).
//
// Das SDK (~1,3 MB) wird erst hier nachgeladen (eigene Datei im Build, nicht in der Offline-Hülle des Service Workers);
// Paddle.js holt das SDK seinerseits erst beim Klick auf einen Tarif von cdn.paddle.com. Preise kommen aus dem RevenueCat-
// Angebot. Rechtliches: Paddle ist Verkäufer (Merchant of Record) und zeigt im Bestellfenster seine Kaufbedingungen samt
// Widerrufsbelehrung; hier stehen die Pflicht-Hinweise vor dem Klick (Preis, Laufzeit, Verlängerung, Kündigung, Händler).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, CreditCard, Loader2, Smartphone } from 'lucide-react';
import type { WebPlan } from '../apps/registry';
import {
  kasseEinrichten,
  kassePakete,
  kaufen,
  kasseEnglischStatt,
  landNichtEuro,
  proInKundenInfo,
  warteAufPro,
  AngebotFehltError,
  type KasseKonfig,
  type KassenPaket,
  type RcLader,
  type RcPurchases,
} from '../lib/paddleKasse';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Standard-Lader: das Paket erst bei Bedarf holen (Vite legt es in eine eigene Datei). */
const ladeRevenueCat: RcLader = () => import('@revenuecat/purchases-js');

export interface GekauftInfo {
  paket: Pick<KassenPaket, 'pkg' | 'titel' | 'preis' | 'per'>;
  /** RevenueCat hat Pro sofort nach dem Kauf bestätigt */
  proBestaetigt: boolean;
  sandbox: boolean;
  /** Was gekauft wurde, für die Danke-Ansicht (Standard „<App> Pro“) — z. B. „Ganzjahres-Paket“ (28.11.2026) */
  produkt?: string;
  /** Satz nach der Bestätigung (Standard: Pro für den Betrieb in dieser App) — Prüf-Paket: alle 9 Prüf-Apps (02.12.2026) */
  okText?: string;
  /**
   * Einzel-App im Browser (02.12.2026): Kürzel bei suite-status — die Abo-Seite bestätigt die Freischaltung dann über den
   * Web-Kauf dieser App (app_web) statt nur über Pro des Betriebs.
   */
  webKuerzel?: string;
}

const PADDLE_KAUFBEDINGUNGEN = 'https://www.paddle.com/legal/checkout-buyer-terms';

/** Rechtstexte unter der Kasse: Standard dexware.app; Apps mit eigener Marke (Laufzettel, Wechselzeit) ihre eigene Website */
export interface KasseRecht {
  agb: string;
  datenschutz: string;
  erstattung: string;
}
const RECHT_DEXWARE: KasseRecht = {
  agb: 'https://dexware.app/agb.html',
  datenschutz: 'https://dexware.app/datenschutz.html',
  erstattung: 'https://dexware.app/erstattung.html',
};

export function PaddleKasse({
  appName,
  lead,
  plaene,
  konf,
  dexId,
  email,
  onGekauft,
  lade = ladeRevenueCat,
  gruppe,
  produkt,
  nurPakete,
  hinweis,
  berechtigung = 'pro',
  intro,
  okText,
  gruppen,
  berechtigungFuer,
  recht = RECHT_DEXWARE,
  land = null,
}: {
  appName: string;
  lead: string;
  /** Tarif-Texte (Titel, Hinweis, Markierung) aus der registry — Preise daraus werden NICHT verwendet */
  plaene: WebPlan[];
  konf: KasseKonfig;
  dexId: string;
  email: string;
  onGekauft: (info: GekauftInfo) => void;
  /** Nur Vorschau/Test: anderer SDK-Lader */
  lade?: RcLader;
  /** Überschrift der Tarif-Gruppe (Standard „<App> Pro“) — Ganzjahres-Paket/Kombi (28.11.2026) */
  gruppe?: string;
  /** Produktname für die Danke-Ansicht (Standard „<App> Pro“) */
  produkt?: string;
  /** Nur diese Paket-Kennungen des Angebots zeigen (z. B. Kombi Pro ODER Kombi Team, wie der Server erlaubt) */
  nurPakete?: string[];
  /** Zusatz-Hinweis über den Tarifen (z. B. Kombi-Bedingung) */
  hinweis?: string;
  /** RevenueCat-Berechtigung des Kaufs (Standard 'pro'; Prüf-Paket im Browser: 'pruefpaket', 02.12.2026) */
  berechtigung?: string;
  /** Satz unter „Direkt hier kaufen“ (Standard: Tarif gilt für Konto und Betrieb, im Browser und in der App) */
  intro?: ReactNode;
  /** Satz nach der Bestätigung in der Danke-Ansicht (siehe GekauftInfo.okText) */
  okText?: string;
  /**
   * Mehrere Tarif-Gruppen aus EINEM Angebot (Einzel-Apps im Browser, 02.12.2026: Pro, Team, Team XL …): je Gruppe Titel,
   * Zeile und die Paket-Kennungen. Ersetzt gruppe/lead/nurPakete; Gruppen ohne Paket im Angebot entfallen.
   */
  gruppen?: { titel: string; lead: string; pakete: string[] }[];
  /** Berechtigung je Paket (Einzel-Apps: jede Stufe hat ihre eigene) — sonst gilt `berechtigung` */
  berechtigungFuer?: (pkg: string) => string;
  /** Links unter der Kasse (Standard dexware.app) */
  recht?: KasseRecht;
  /** Land des Betriebs (ISO): außerhalb des Euro-Raums der Hinweis „Abrechnung in deiner Landeswährung“ (Update 2, U24) */
  land?: string | null;
}) {
  const [phase, setPhase] = useState<'laden' | 'bereit' | 'ladefehler' | 'kauf'>('laden');
  const [pakete, setPakete] = useState<KassenPaket[]>([]);
  const [aktivPkg, setAktivPkg] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<{ art: 'abbruch' | 'fehler'; text: string } | null>(null);
  const [ladeVersuch, setLadeVersuch] = useState(0);
  const inst = useRef<RcPurchases | null>(null);
  const lebt = useRef(true);
  /** Nummer des laufenden Kaufs — eine Nachfrage im Hintergrund gilt nur, solange kein neuer Kauf gestartet wurde */
  const kaufLauf = useRef(0);
  const sandbox = konf.modus === 'sandbox';
  const filter = gruppen ? gruppen.flatMap((g) => g.pakete) : nurPakete;

  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);

  // Tarife des Angebots laden (nur Ansehen — gekauft wird erst beim Klick)
  useEffect(() => {
    let aktuell = true;
    setPhase('laden');
    kasseEinrichten(lade, konf, dexId)
      .then((i) => {
        inst.current = i;
        return kassePakete(i, konf, plaene);
      })
      .then((p) => {
        if (!aktuell) return;
        const gefiltert = filter ? p.filter((x) => filter.includes(x.pkg)) : p;
        if (gefiltert.length === 0) throw new AngebotFehltError(konf.offering);
        setPakete(gefiltert);
        setPhase('bereit');
      })
      .catch((e: unknown) => {
        if (!aktuell) return;
        console.warn('[Kasse] Angebot nicht geladen:', e instanceof AngebotFehltError ? e.message : e);
        setPhase('ladefehler');
      });
    return () => {
      aktuell = false;
    };
    // plaene kommen aus der registry (fest) — nicht als Abhängigkeit, sonst lädt jede Darstellung neu
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lade, konf.rcKey, konf.offering, dexId, ladeVersuch, (filter ?? []).join(',')]);

  const kauf = useCallback(
    async (p: KassenPaket) => {
      const i = inst.current;
      if (!i || phase === 'kauf') return;
      const lauf = ++kaufLauf.current;
      setPhase('kauf');
      setAktivPkg(p.pkg);
      setMeldung(null);
      const gekauft = (proBestaetigt: boolean) =>
        onGekauft({ paket: { pkg: p.pkg, titel: p.titel, preis: p.preis, per: p.per }, proBestaetigt, sandbox, produkt, okText });
      const ber = berechtigungFuer?.(p.pkg) ?? berechtigung;
      const r = await kaufen(i, p, email, { berechtigung: ber });
      if (!lebt.current) {
        if (r.art === 'erfolg') gekauft(r.proBestaetigt);
        return;
      }
      setPhase('bereit');
      setAktivPkg(null);
      if (r.art === 'erfolg') {
        gekauft(r.proBestaetigt);
        return;
      }
      if (r.art === 'fehler') {
        setMeldung({ art: 'fehler', text: r.text });
        return;
      }
      setMeldung({ art: 'abbruch', text: $t('rahmen.components.PaddleKasse.bestellfensterGeschlossenDuKanns') });
      // Sicherheitsnetz: Wurde das Fenster erst NACH der Zahlung geschlossen, meldet RevenueCat Pro ein paar Sekunden
      // später — dann doch die Danke-Ansicht zeigen (nie einem Zahlenden „abgebrochen“ stehen lassen).
      const spaeter = await warteAufPro(async () => proInKundenInfo(await i.getCustomerInfo(), ber), {
        versuche: 3,
        pauseMs: 6000,
        abbrechen: () => !lebt.current || lauf !== kaufLauf.current,
      });
      if (spaeter && lebt.current && lauf === kaufLauf.current) {
        setMeldung(null);
        gekauft(true);
      }
    },
    [email, onGekauft, phase, sandbox, produkt, okText, berechtigung, berechtigungFuer],
  );

  return (
    <div className="card buy">
      <h3 style={{ marginTop: 0 }}>
        {$t('rahmen.components.PaddleKasse.direktHierKaufen')}{sandbox && <span className="badge amber">{$t('rahmen.components.PaddleKasse.sandboxTestkauf')}</span>}
      </h3>
      <p className="muted" style={{ marginTop: 4 }}>
        {intro ?? (
          <>
            {$t('rahmen.components.PaddleKasse.ohneAppStoreZum')}<b>{email}</b>{$t('rahmen.components.PaddleKasse.undDamitFuerDeinen')}
          </>
        )}
      </p>
      {kasseEnglischStatt() && <p className="muted small" style={{ marginTop: 0 }}>{$t('rahmen.components.PaddleKasse.kasseAufEnglisch')}</p>}
      {sandbox && (
        <div className="info-box">
          <b>{$t('rahmen.components.PaddleKasse.testmodus')}</b>{$t('rahmen.components.PaddleKasse.bezahltWirdMitDer')}
        </div>
      )}
      {(gruppen && (phase === 'bereit' || phase === 'kauf')
        ? gruppen.map((g) => ({ ...g, liste: pakete.filter((p) => g.pakete.includes(p.pkg)) })).filter((g) => g.liste.length > 0)
        : [{ titel: gruppe ?? $t('rahmen.components.PaddleKasse.pro', { appName }), lead, pakete: [] as string[], liste: pakete }]
      ).map((g) => (
        <section className="buy-group" key={g.titel}>
          <div className="buy-head">
            <b>{g.titel}</b>
            <span className="muted small">{g.lead}</span>
          </div>
          {hinweis && <p className="muted small" style={{ margin: '4px 0 8px' }}>{hinweis}</p>}
          {phase === 'laden' && (
            <p className="muted kasse-laden" role="status">
              <Loader2 className="i kasse-spin" aria-hidden />{$t('rahmen.components.PaddleKasse.preiseWerdenGeladen')}
            </p>
          )}
          {phase === 'ladefehler' && (
            <div className="info-box" role="status">
              {$tj('rahmen.components.PaddleKasse.dieTarifeLassenSich', { w: ' ' })}
              <button type="button" className="btn ghost small" onClick={() => setLadeVersuch((n) => n + 1)}>
                {$t('rahmen.components.PaddleKasse.erneutVersuchen')}
              </button>
            </div>
          )}
          {(phase === 'bereit' || phase === 'kauf') && (
            <div className="buy-grid">
              {g.liste.map((p) => (
                <button
                  key={p.pkg}
                  type="button"
                  className={`buy-plan kasse-plan${p.best ? ' best' : ''}`}
                  disabled={phase === 'kauf'}
                  aria-busy={phase === 'kauf' && aktivPkg === p.pkg}
                  onClick={() => void kauf(p)}
                >
                  {p.best && <span className="buy-tag">{p.tag ?? $t('rahmen.components.PaddleKasse.beliebt')}</span>}
                  <span className="buy-title">{p.titel}</span>
                  <span className="buy-price">
                    {p.preis} {p.per && <small>{p.per}</small>}
                  </span>
                  {p.hinweis ? <span className="buy-note">{p.hinweis}</span> : <span className="buy-note" />}
                  <span className="btn buy-btn">{phase === 'kauf' && aktivPkg === p.pkg ? $t('rahmen.components.PaddleKasse.kasseOeffnet') : $t('rahmen.components.PaddleKasse.weiterZurKasse')}</span>
                </button>
              ))}
            </div>
          )}
        </section>
      ))}
      {landNichtEuro(land) && (phase === 'bereit' || phase === 'kauf') && (
        <p className="muted small" style={{ margin: '4px 0 0' }}>{$t('rahmen.components.PaddleKasse.abrechnungInLandeswaehrung')}</p>
      )}
      {meldung && (
        <div className={meldung.art === 'fehler' ? 'info-box' : 'muted small kasse-abbruch'} role="status">
          {meldung.text}
        </div>
      )}
      <ul className="buy-trust">
        <li>
          <CreditCard className="i" aria-hidden />{$t('rahmen.components.PaddleKasse.karteOderPaypalPreise')}
        </li>
        <li>
          <Smartphone className="i" aria-hidden />{$t('rahmen.components.PaddleKasse.jederzeitZumLaufzeitendeKuendbar')}
        </li>
      </ul>
      <p className="muted small" style={{ marginBottom: 0 }}>
        <b>{$t('rahmen.components.PaddleKasse.kaufUeberPaddleHaendler')}</b>{$t('rahmen.components.PaddleKasse.verkaeuferUndVertragspartnerFuer')}
      </p>
      <p className="muted small" style={{ marginBottom: 0, marginTop: 8 }}>
        <a href={recht.agb} target="_blank" rel="noreferrer">
          {$t('rahmen.components.PaddleKasse.agb')}
        </a>
        {' · '}
        <a href={recht.erstattung} target="_blank" rel="noreferrer">
          {$t('rahmen.components.PaddleKasse.widerrufErstattung')}
        </a>
        {' · '}
        <a href={recht.datenschutz} target="_blank" rel="noreferrer">
          {$t('rahmen.components.PaddleKasse.datenschutz')}
        </a>
        {' · '}
        <a href={PADDLE_KAUFBEDINGUNGEN} target="_blank" rel="noreferrer">
          {$t('rahmen.components.PaddleKasse.kaufbedingungenVonPaddle')}
        </a>
      </p>
    </div>
  );
}

/** Danke-Ansicht nach dem Kauf (oben auf der Abo-Seite). status: Server-Bestätigung für den Betrieb. */
export function KaufDanke({
  appName,
  info,
  email,
  status,
  weiter,
  fuer = $t('rahmen.components.PaddleKasse.deinenBetrieb'),
}: {
  appName: string;
  info: GekauftInfo;
  email: string;
  status: 'pruefe' | 'ok' | 'spaeter';
  /** Adresse „Zur Übersicht“ */
  weiter: string;
  /** Wem der Tarif gilt (Standard „deinen Betrieb“; Wechselzeit: „eure Familie“) */
  fuer?: string;
}) {
  return (
    <div className="card kasse-danke" role="status">
      <div className="row" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <CheckCircle2 className="i kasse-danke-i" aria-hidden />
        <h3 style={{ margin: 0 }}>{$t('rahmen.components.PaddleKasse.danke')}{info.produkt ?? $t('rahmen.components.PaddleKasse.pro', { appName })}{$t('rahmen.components.PaddleKasse.istGekauft')}</h3>
        {info.sandbox && <span className="badge amber">{$t('rahmen.components.PaddleKasse.sandboxTestkauf')}</span>}
      </div>
      <p style={{ marginBottom: 6 }}>
        {info.paket.titel}: <b>{info.paket.preis}</b>{$tj('rahmen.components.PaddleKasse.dieRechnungUndDen', { per: info.paket.per })}<span style={{ whiteSpace: 'nowrap' }}>{$t('rahmen.components.PaddleKasse.eMail')}</span>{$t('rahmen.components.PaddleKasse.an')}<b>{email}</b>.
      </p>
      <p className="muted" style={{ marginTop: 0 }}>
        {status === 'pruefe' && (
          <>
            <Loader2 className="i kasse-spin" aria-hidden style={{ width: 15, height: 15, verticalAlign: '-2px' }} />{$tj('rahmen.components.PaddleKasse.freischaltungFuerWirdBestaetigt', { fuer })}
          </>
        )}
        {status === 'ok' && (
          <>{info.okText ?? $t('rahmen.components.PaddleKasse.proIstFuerFreigeschaltet', { fuer, appName })}</>
        )}
        {status === 'spaeter' && (
          <>
            {$tj('rahmen.components.PaddleKasse.dieFreischaltungFuerKann', { fuer })}
          </>
        )}
      </p>
      {info.sandbox && (
        <p className="muted small" style={{ marginTop: 0 }}>
          {$t('rahmen.components.PaddleKasse.testkaufInDerSandbox')}
        </p>
      )}
      <Link className="btn small" to={weiter}>
        {$t('rahmen.components.PaddleKasse.zurUebersicht')}
      </Link>
    </div>
  );
}
