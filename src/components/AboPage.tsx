import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { useAppAuth } from '../auth/AppAuthContext';
import {
  loadAboInfo,
  PLAY_SUBSCRIPTIONS_URL,
  dexwareId,
  type AboInfo,
  type EntitlementInfo,
  periodLabel,
  SUITE_ANON,
  SUITE_URL,
} from '../lib/abo';
import { LoadGuard, useAsync } from './ui';
import { WebBuy, type WebBuyGroup } from './WebBuy';
import { WEB_OFFERS } from '../apps/webOffers';
import { getApp, inSuite } from '../apps/registry';
import { KaufwegApp, PruefpaketKaufweg, PruefpaketWebHinweis } from './PruefpaketKaufweg';
import { ladePruefpaketWebKauf } from '../lib/pruefpaketStand';
import { aboAnzeige, fmtAboDatum as fmtDate, suiteLead } from '../lib/aboAnzeige';
import { useOrgOptional } from './OrgContext';
import { KaufDanke, PaddleKasse, type GekauftInfo } from './PaddleKasse';
import { betriebOhneProKlar, darfKaufen, kasseKonfig, warteAufPro, type KasseKonfig } from '../lib/paddleKasse';
import { pruefpaketKonfig } from '../lib/pruefpaket';
import { einzelKasseFuer, einzelKonfig, kuendigenUrl, stufenName } from '../lib/einzelKasse';
import { ladeEinzelServer, ladeEinzelWebKauf } from '../lib/einzelKasseStand';
import { EinzelKasse, EinzelWebHinweis } from './EinzelKaufweg';
import { AUSSEN_ABO_APPS, aussenKonfig, ladeAussenStand } from '../lib/aussenPaket';
import { AussenPaketHinweis, AussenPaketKasse } from './AussenPaketKaufweg';
import { orgProRpc, orgProStand } from '../lib/proStand';
import { meldeGratisAenderung } from '../winterdex/gratisLage';
import { paketInfoText } from '../lib/ganzjahr';
import { GanzjahrKasse } from './GanzjahrKasse';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Pro des BETRIEBS laut Server (org_pro_active: Abo des Inhabers, Team-Stufen, Suite, Kommunal-Lizenz, Freischaltung auf
 * Rechnung, Empfehlungs-/Dank-Bonus). Streng: nur ein klares Ja zählt; fehlt die Funktion (App ohne Betriebs-Pro) oder ist
 * die Antwort unklar → null (dann zeigt die Seite wie bisher nur das eigene Store-Abo).
 */
async function fetchOrgProStrict(sb: SupabaseClient, appId: string): Promise<boolean | null> {
  try {
    const { data, error } = await sb.rpc(orgProRpc(appId));
    if (error) return null;
    return data === true ? true : data === false ? false : null;
  } catch {
    return null;
  }
}

/**
 * Abo-Verwaltung (generisch für alle App-Bereiche): aktueller Tarif
 * (Free / Pro / Suite), Ablauf-/Verlängerungsdatum und der Weg zur
 * Kündigung. Store-Abos laufen über Google Play — das Dashboard zeigt an und
 * verlinkt dorthin. WinterDex (seit 26.11.2026): Kauf auch direkt hier über die
 * Paddle-Kasse; solche Abos verwaltet der Kunde bei Paddle. Einzel-Apps (seit 02.12.2026, hinter Schaltern):
 * Pro/Team der App ebenfalls hier im Browser (lib/einzelKasse.ts, components/EinzelKaufweg.tsx).
 *
 * Suite-Umstellung 26.11.2026: Das Suite-Abo umfasst nur noch die Apps aus SUITE_APPS (registry). In Apps mit
 * suiteNurBestand gilt eine Suite nur noch als Bestand (Abo vom Stichtag, ohne Unterbrechung) — die Seite sagt das so,
 * verkauft dort keine Suite und wirbt dort nicht mit ihr.
 */
export function AboPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { app, session, client } = useAppAuth();
  const orgCtx = useOrgOptional()?.data;
  const state = useAsync(
    () => loadAboInfo(app, session!),
    [app.id, session?.user.id],
  );
  // Kauf direkt hier (Paddle-Kasse, src/lib/paddleKasse.ts): null = Schalter aus → Seite wie bisher. Sandbox nur mit
  // ?kasse=sandbox und eigenem Sandbox-Schlüssel.
  const { search } = useLocation();
  const kasse = embedded ? null : kasseKonfig(app.paddleKasse, { env: import.meta.env, search });
  // Einzel-App im Browser (02.12.2026): Schalter je App/Stufe, Sandbox nur mit ?kasse=sandbox — auch eingebettet (AngebotDex)
  const einzelKonf = einzelKonfig(app.id, { env: import.meta.env, search });
  const [kauf, setKauf] = useState<{ info: GekauftInfo; status: 'pruefe' | 'ok' | 'spaeter' } | null>(null);
  const [kaufNr, setKaufNr] = useState(0);
  const { refresh } = state;
  const lebt = useRef(true);
  // Beim (Wieder-)Einhängen auf true setzen: StrictMode (Dev-Server, Sandbox-Probekauf) hängt einmal aus und wieder ein —
  // ohne das bliebe lebt false und die Danke-Ansicht stünde für immer auf „wird bestätigt …“.
  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);

  // Nach checkout.completed: Abo-Anzeige still neu laden (RevenueCat kennt den Kauf schon) und warten, bis die
  // vorhandene Pro-Prüfung des Betriebs (Server org_pro_active, gemerkt in proStand) Pro meldet — vorher frischt
  // pro_status_auffrischen() den Server-Speicher auf (fehlt die Funktion noch, schadet der Aufruf nicht).
  const gekauft = useCallback(
    (info: GekauftInfo) => {
      setKauf({ info, status: 'pruefe' });
      setKaufNr((n) => n + 1);
      refresh();
      void (async () => {
        const ok = await warteAufPro(
          async () => {
            try {
              await client.rpc('pro_status_auffrischen');
            } catch {
              /* Funktion fehlt/gestört: die Prüfung unten fragt trotzdem */
            }
            // Einzel-App im Browser: der Suite-Server kennt den Kauf (app_web) — Pro des Betriebs folgt beim nächsten Abgleich
            if (info.webKuerzel && session?.user.email) {
              const s = await ladeEinzelServer(await dexwareId(session.user.email), { kuerzel: info.webKuerzel });
              if (s?.webAktiv) return true;
            }
            if (orgCtx) return orgProStand(client, app.id, true);
            // Ohne Betrieb: eigenes Pro — oder (Prüf-Paket im Browser, 02.12.2026) die Suite laut Suite-Server
            const i = await loadAboInfo(app, session!);
            return !!(i.pro?.active || i.suite?.active || i.suiteBackendActive);
          },
          { versuche: 8, pauseMs: 5000 },
        );
        // Auch wenn die Abo-Seite schon verlassen wurde („Zur Übersicht“): Der frische Stand steckt jetzt im Pro-Speicher,
        // Banner und Listen im WinterDex-Bereich fragen auf das Ereignis hin neu.
        meldeGratisAenderung();
        if (!lebt.current) return;
        setKauf((k) => (k ? { ...k, status: ok ? 'ok' : 'spaeter' } : k));
        setKaufNr((n) => n + 1);
        refresh();
      })();
    },
    [app, client, orgCtx, refresh, session],
  );

  return (
    <>
      {/* embedded: unter dem Betriebs-Tarif (InstallateurDex) — hier nur das eigene Store-Abo. Sonst eine echte
          Seitenüberschrift wie auf allen anderen Seiten (vorher ein kleines h2 — die Abo-Seite fiel aus der Reihe). */}
      {embedded ? (
        <div className="section-head">
          <h2>Dein Store-Abo</h2>
        </div>
      ) : (
        <h1>Abo &amp; Tarif</h1>
      )}
      {kauf && session?.user.email && (
        <KaufDanke appName={app.name} info={kauf.info} email={session.user.email} status={kauf.status} weiter={`/app/${app.id}`} />
      )}
      <LoadGuard state={state}>
        {(info) => (
          <AboContent info={info} kasse={kasse} einzelKonf={einzelKonf} kaufNr={kaufNr} kaufFertig={!!kauf} onGekauft={gekauft} />
        )}
      </LoadGuard>
    </>
  );
}

function AboContent({
  info,
  kasse = null,
  einzelKonf = null,
  kaufNr = 0,
  kaufFertig = false,
  onGekauft,
}: {
  info: AboInfo;
  /** Paddle-Kasse eingeschaltet (sonst null → Kacheln wie bisher) */
  kasse?: KasseKonfig | null;
  /** Einzel-App im Browser eingeschaltet (lib/einzelKasse.ts), sonst null */
  einzelKonf?: KasseKonfig | null;
  /** Zähler nach einem Kauf → Pro des Betriebs neu fragen */
  kaufNr?: number;
  /** Gerade hier gekauft (Danke-Ansicht oben) → keine Kauf-Karte mehr, auch bevor die Anzeige nachgeladen ist */
  kaufFertig?: boolean;
  onGekauft?: (info: GekauftInfo) => void;
}) {
  const { app, session } = useAppAuth();
  const { search: suche } = useLocation();
  // Kauf im Browser (nur wenn für die App eingerichtet): Adressen vorab bauen, damit der Knopf ein echter Link ist.
  const email = session?.user.email;
  // Pro gilt für den Betrieb und hängt am Konto des INHABERS (Server: org_pro_active). Ein Kauf mit dem Konto eines
  // Mitarbeiters/Verwalters würde den Betrieb nicht freischalten → dort keine Kauf-Kacheln, stattdessen ein Hinweis.
  const orgCtx = useOrgOptional()?.data;
  const role = orgCtx?.role;
  const notOwner = !!role && role !== 'owner';
  const { client } = useAppAuth();
  // Ein Betrieb mit Pro auf Rechnung/Kommunal-Lizenz/Bonus sah hier bisher „Free“ und Kauf-Kacheln (21.11.2026).
  const orgProState = useAsync(async () => (orgCtx ? fetchOrgProStrict(client, app.id) : null), [client, app.id, orgCtx?.org.id, kaufNr]);
  const orgPro = orgProState.data === true;
  // Nur für die Kasse (echter Kauf): erst nach einem klaren „kein Pro über den Betrieb“ vom Server (paddleKasse.ts)
  const kasseBetriebKlar = betriebOhneProKlar(!!orgCtx, orgProState.data);
  const bonusUntil = (orgCtx?.org as { pro_bonus_until?: string | null } | undefined)?.pro_bonus_until ?? null;
  const dexId = useAsync(async () => (email ? dexwareId(email) : null), [email]).data;
  // Einzel-App im Browser gekauft? (02.12.2026) Suite-Server mit &app=<kürzel> (app_web) — auch bei ausgeschalteter Kasse,
  // damit ein Käufer seinen Tarif sieht. Details (Stufe, gekündigt, Verwalten-Link) aus dem RevenueCat-Projekt winterdex.
  const einzel = einzelKasseFuer(app.id);
  const einzelServerState = useAsync(
    async () => (einzel && dexId ? ladeEinzelServer(dexId, einzel) : null),
    [einzel?.kuerzel, dexId, kaufNr],
  );
  const einzelServer = einzelServerState.data;
  const einzelWebAktiv = !!einzelServer?.webAktiv;
  const einzelKauf = useAsync(
    async () => (einzel && einzelWebAktiv && dexId ? ladeEinzelWebKauf(dexId, getApp('winterdex')?.revenueCat, einzel) : null),
    [einzel?.kuerzel, einzelWebAktiv, dexId, kaufNr],
  ).data;
  const webPro =
    einzel && einzelWebAktiv
      ? { name: stufenName(app, einzel, einzelKauf?.stufe ?? einzelServer?.webStufe), bis: einzelKauf?.bis ?? einzelServer?.bis ?? null }
      : null;
  // Außenanlagen-Paket (04.12.2026, nur SpielDex-Abo-Seite): Lage beim Suite-Server (SpielDex + BaumDex) — für den Hinweis
  // „Paket läuft“ immer, für die Kasse nur mit Schalter bzw. Sandbox (lib/aussenPaket.ts)
  const aussenApp = AUSSEN_ABO_APPS.includes(app.id);
  const aussenKonf = aussenApp ? aussenKonfig({ env: import.meta.env, search: suche }) : null;
  const aussenStand = useAsync(
    async () => (aussenApp && dexId ? ladeAussenStand(dexId, { url: SUITE_URL, anon: SUITE_ANON }) : null),
    [aussenApp, dexId, kaufNr],
  ).data;
  // Solange offen ist, ob schon im Browser gekauft wurde: keine Kauf-Karte (kein kurzes Aufblitzen einer Kasse)
  const einzelLaedt = !!einzel && !!dexId && einzelServerState.loading;
  const groups: WebBuyGroup[] = [];
  // Angebot aus der registry (WinterDex) oder aus den vorbereiteten Angeboten (webOffers); ohne Kauf-Link ausgegraut.
  const prepared = WEB_OFFERS[app.id];
  const proOffer = app.webCheckout?.pro ?? prepared?.pro;
  if (proOffer) groups.push({ title: `${app.name} Pro`, lead: app.webCheckoutLead ?? prepared?.lead ?? 'Alle Pro-Funktionen dieser App', offer: proOffer });
  // Die Suite wird nur in Apps des Suite-Abos angeboten (nicht bei notInSuite/suiteNurBestand).
  if (app.webCheckout?.suite && inSuite(app)) groups.push({ title: 'Prüf-Paket (Dexware Suite)', lead: suiteLead(), offer: app.webCheckout.suite });
  // Tarif, Text und Suite-Hinweis (Entscheidung in src/lib/aboAnzeige.ts, geprüft in tests/suite-bestand.test.mjs und
  // tests/paddle-kasse.test.mjs). kasseAn: Kasse eingeschaltet und dieses Konto darf dort kaufen (nicht als Teammitglied) —
  // dann nennt der Free-Text den Kauf hier im Browser und der Verwalten-Block bleibt neutral.
  const { suiteActive, proActive, viaOrg, current, planName, text, suiteNichtHierText, suiteUnklarText, verwalten } = aboAnzeige(app, info, {
    orgPro,
    bonusUntil,
    // Kasse nur mit Pro-Angebot dieser App (ObjektDex hat im Browser nur Paket/Kombi, kein eigenes Pro) oder Einzel-Kasse
    kasseAn: ((!!kasse?.offering && !!proOffer) || !!einzelKonf) && !notOwner,
    // Prüf-Apps: Prüf-Paket auch hier im Browser (Schalter bzw. Sandbox, lib/pruefpaket.ts) — nur für Konten, die kaufen dürfen
    pruefpaketImBrowser: inSuite(app) && !notOwner && !!pruefpaketKonfig({ env: import.meta.env, search: suche }),
    webPro,
    // Außenanlagen-Paket (SpielDex): Herkunft „über das Paket“ statt „über die Dexware-App“, Verwalten nennt Play und Paddle
    aussenPaket: aussenApp ? (aussenStand?.spieldex?.paket ?? null) : null,
  });
  // Prüf-Paket im Browser gekauft (02.12.2026)? Nur in Prüf-Apps mit Suite vom Suite-Server (nicht aus dem eigenen Projekt):
  // Details aus dem RevenueCat-Projekt winterdex (dort hängt Paddle) — für den Hinweis und „Abo bei Paddle verwalten“.
  const suiteVonAussen = inSuite(app) && suiteActive && !info.suite?.active;
  const webKauf = useAsync(
    async () => (suiteVonAussen && dexId ? ladePruefpaketWebKauf(dexId, getApp('winterdex')?.revenueCat) : null),
    [suiteVonAussen, dexId],
  ).data;
  const webPaket = webKauf?.aktiv ? webKauf : null;
  const paddleUrl =
    verwalten === 'paddle'
      ? current?.store === 'paddle'
        ? (info.managementUrl ?? 'https://paddle.net')
        : (einzelKauf?.verwaltenUrl ?? 'https://paddle.net')
      : webPaket
        ? (webPaket.verwaltenUrl ?? 'https://paddle.net')
        : null;
  // Vorbereitete Web-Tarife ohne Kauf-Link (z. B. KfzDex, SpielDex): statt ausgegrauter Preis-Kacheln der Weg in der App
  const nurPreise = groups.length > 0 && !groups.some((g) => g.offer.link.startsWith('https://'));
  // Paket/Kombi im Browser (GanzjahrKasse) möglich? Dieselbe Bedingung steuert die Kasse unten und den Info-Text
  // („… oder hier im Browser“, 01.12.2026) — sonst nennt der Text nur die Apps.
  const paketImBrowser = !!(
    !kaufFertig && kasse && (kasse.paket || kasse.kombi) && onGekauft && dexId && email && kasseBetriebKlar &&
    darfKaufen({ notOwner, suiteActive, proActive, viaOrg, suiteUnklar: !!suiteUnklarText, dexId, email })
  );
  const paketInfo = paketInfoText(app.id, { suiteActive, proActive, viaOrg }, undefined, paketImBrowser);

  return (
    <div className="abo-stack">
      <div className="card">
        <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
          <h3 style={{ margin: 0 }}>{planName}</h3>
          {suiteActive || proActive || viaOrg ? (
            <span className="badge green">aktiv</span>
          ) : (
            <span className="badge">kostenlose Version</span>
          )}
          {current?.sandbox && <span className="badge amber">Sandbox-/Testkauf</span>}
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          {text}
        </p>
      </div>

      {suiteNichtHierText && <div className="info-box">{suiteNichtHierText}</div>}

      {/* Ganzjahres-Paket WinterDex + ObjektDex (28.11.2026) — erst mit GANZJAHR_PAKET_LIVE + OBJEKTDEX_OEFFENTLICH
          (src/lib/ganzjahr.ts); Kauf in den Apps (Google Play) und, mit eingetragenem Angebot, unten im Browser (Paddle) */}
      {paketInfo && <div className="info-box">{paketInfo}</div>}

      {/* Suite-Server gestört: „Free“ ist nur geraten — Hinweis statt Kauf-Kacheln (Bestandskunden nicht zum Neukauf drängen) */}
      {suiteUnklarText && <div className="info-box">{suiteUnklarText}</div>}

      {notOwner && groups.length > 0 && !viaOrg && (
        <div className="info-box">
          Der Tarif gehört zum Betrieb und läuft über das Konto des <b>Inhabers</b>. Als Teammitglied arbeitest du unter
          seinem Tarif mit — ein eigenes Abo brauchst du nicht (es würde den Betrieb auch nicht freischalten). Diese Seite
          zeigt nur, ob an <b>deinem eigenen</b> Konto ein Abo hängt.
        </div>
      )}

      {/* Kauf-Karte: dieselbe Regel wie bisher (darfKaufen) — bestehende Tarife sehen nie eine. Kasse an → Paddle-Fenster
          direkt hier (nur das Pro der App; Preise aus RevenueCat), sonst die Kacheln wie bisher. */}
      {!kaufFertig &&
        !einzelLaedt &&
        darfKaufen({ notOwner, suiteActive, proActive, viaOrg, suiteUnklar: !!suiteUnklarText, dexId, email }) &&
        dexId &&
        email &&
        (kasse?.offering && proOffer && onGekauft ? (
          kasseBetriebKlar ? (
            <PaddleKasse
              appName={app.name}
              lead={groups[0]?.lead ?? 'Alle Pro-Funktionen dieser App'}
              plaene={proOffer.plans}
              konf={kasse}
              dexId={dexId}
              email={email}
              onGekauft={onGekauft}
            />
          ) : orgProState.loading ? null : (
            // Server-Antwort zum Pro des Betriebs unklar: lieber nicht verkaufen (wie beim gestörten Suite-Server)
            <div className="info-box">
              Ob für deinen Betrieb schon Pro freigeschaltet ist (z. B. auf Rechnung), konnten wir gerade nicht prüfen. Bitte
              lade die Seite später neu, bevor du ein Abo abschließt.
            </div>
          )
        ) : einzel && einzelKonf && onGekauft && !kasseBetriebKlar ? (
          orgProState.loading ? null : (
            // Server-Antwort zum Pro des Betriebs unklar: lieber nicht verkaufen (wie oben)
            <div className="info-box">
              Ob für deinen Betrieb schon Pro freigeschaltet ist (z. B. auf Rechnung), konnten wir gerade nicht prüfen. Bitte
              lade die Seite später neu, bevor du ein Abo abschließt.
            </div>
          )
        ) : inSuite(app) ? (
          // Prüf-Apps (02.12.2026): Pro der App im Browser (Einzel-Kasse, wenn an) + Prüf-Paket im Browser (Schalter, Server,
          // kein Doppelkauf) + Weg über Google Play/Rechnung
          <>
            {einzel && einzelKonf && onGekauft && (
              <EinzelKasse app={app} kasse={einzel} konf={einzelKonf} dexId={dexId} email={email} onGekauft={onGekauft} />
            )}
            <PruefpaketKaufweg app={app} offer={proOffer} dexId={dexId} email={email} onGekauft={onGekauft} />
          </>
        ) : einzel && einzelKonf && onGekauft ? (
          // Einzel-Apps außerhalb der Suite (02.12.2026): Kasse der App + Weg in der App über Google Play
          <>
            <EinzelKasse app={app} kasse={einzel} konf={einzelKonf} dexId={dexId} email={email} onGekauft={onGekauft} />
            {aussenApp && <AussenPaketKasse konf={aussenKonf} stand={aussenStand} dexId={dexId} email={email} onGekauft={onGekauft} />}
            {proOffer && <KaufwegApp app={app} offer={proOffer} />}
          </>
        ) : nurPreise ? (
          <KaufwegApp app={app} offer={proOffer} />
        ) : (
          <WebBuy groups={groups} dexId={dexId} email={email} />
        ))}

      {/* Ganzjahres-Paket / Kombi im Browser (28.11.2026): gleiche Grundregel wie oben (darfKaufen, Betrieb ohne Pro klar),
          dazu entscheidet die Suite-Funktion paket, was für DIESES Konto passt — sonst nichts (src/lib/ganzjahr.ts). */}
      {paketImBrowser && kasse && onGekauft && dexId && email && (
          <GanzjahrKasse appId={app.id} appName={app.name} konf={kasse} dexId={dexId} email={email} session={session} onGekauft={onGekauft} />
        )}

      {current && <EntitlementDetails info={current} />}

      {suiteVonAussen && webPaket && <PruefpaketWebHinweis kauf={webPaket} />}

      {aussenApp && <AussenPaketHinweis stand={aussenStand} />}

      {einzel && einzelWebAktiv && !suiteActive && !info.pro?.active && (
        <EinzelWebHinweis
          app={app}
          kasse={einzel}
          kauf={einzelKauf ?? null}
          stufe={einzelServer?.webStufe ?? null}
          bis={einzelServer?.bis ?? null}
        />
      )}

      {suiteActive && !info.suite?.active && !webPaket && (
        <div className="info-box">
          {inSuite(app) ? (
            <>
              Dein Prüf-Paket (Dexware Suite) wurde in einer <b>anderen Prüf-App</b> abgeschlossen
            </>
          ) : (
            <>
              Dein Suite-Abo wurde in einer <b>anderen Dexware-App</b> abgeschlossen
            </>
          )}
          {info.suiteBackendExpires && (
            <>
              {' '}
              und gilt bis <b>{fmtDate(info.suiteBackendExpires)}</b>
            </>
          )}
          . Details &amp; Kündigung findest du bei Google Play (Button unten) — dort steht
          das Abo unter der App, in der du es gekauft hast.
        </div>
      )}

      {paddleUrl ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Abo verwalten oder kündigen</h3>
          <p className="muted">
            Dieses Abo hast du <b>im Browser</b> gekauft; Verkäufer ist unser Zahlungspartner <b>Paddle</b>. Kündigen oder
            die Zahlungsart ändern kannst du über den Link in der Kaufbestätigung (E-Mail von Paddle) oder hier:
          </p>
          <a className="btn" href={paddleUrl} target="_blank" rel="noreferrer">
            Abo bei Paddle verwalten ↗
          </a>
          <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>
            Nach einer Kündigung bleibt der Tarif bis zum Ende des bezahlten Zeitraums aktiv. Widerruf und Erstattung
            laufen über Paddle (Link in der Kaufbestätigung) nach dem gesetzlichen Widerrufsrecht und den Kaufbedingungen
            von Paddle; Hilfe: support@dexware.app.{' '}
            {/* Verbraucher-Apps mit Kündigungsseite (DokuDex, TourDex, CraftDex; § 312k BGB) */}
            {kuendigenUrl(app) && (
              <>
                <a href={kuendigenUrl(app)} target="_blank" rel="noreferrer">
                  Verträge hier kündigen
                </a>
                {' · '}
              </>
            )}
            <a href="https://dexware.app/erstattung.html" target="_blank" rel="noreferrer">Widerruf &amp; Erstattung</a>
            {' · '}
            <a href="https://dexware.app/agb.html" target="_blank" rel="noreferrer">AGB</a>
          </p>
        </div>
      ) : verwalten === 'neutral' ? (
        <VerwaltenNeutral appName={app.name} />
      ) : verwalten === 'paket' ? (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Abo verwalten oder kündigen</h3>
          <p className="muted">
            Das Außenanlagen-Paket verwaltest und kündigst du dort, wo du es abgeschlossen hast: <b>im Browser</b> gekauft
            über unseren Zahlungspartner <b>Paddle</b> (Link in der Kaufbestätigung per E-Mail oder hier), in der SpielDex- oder
            BaumDex-App gekauft in deinem <b>Google-Play-Konto</b>.
          </p>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <a className="btn" href="https://paddle.net" target="_blank" rel="noreferrer">
              Abo bei Paddle verwalten ↗
            </a>
            <a className="btn ghost" href={PLAY_SUBSCRIPTIONS_URL} target="_blank" rel="noreferrer">
              Abos bei Google Play öffnen ↗
            </a>
          </div>
          <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>
            Nach einer Kündigung bleibt das Paket bis zum Ende des bezahlten Zeitraums aktiv. Widerruf und Erstattung bei einem
            Kauf im Browser laufen über Paddle nach dem gesetzlichen Widerrufsrecht und den Kaufbedingungen von Paddle; Hilfe:
            support@dexware.app.{' '}
            <a href="https://dexware.app/erstattung.html" target="_blank" rel="noreferrer">Widerruf &amp; Erstattung</a>
            {' · '}
            <a href="https://dexware.app/agb.html" target="_blank" rel="noreferrer">AGB</a>
          </p>
        </div>
      ) : (
        <div className="card">
          <h3 style={{ marginTop: 0 }}>Abo verwalten oder kündigen</h3>
          <p className="muted">
            Abos laufen über <b>Google Play</b> — kündigen, pausieren oder Zahlungsdaten
            ändern geht daher nicht direkt hier, sondern in deinem Play-Konto: am Handy
            über <i>Play Store → Profilbild → Zahlungen &amp; Abos → Abos</i> oder direkt im
            Browser (mit demselben Google-Konto angemeldet):
          </p>
          <a
            className="btn"
            href={info.managementUrl ?? PLAY_SUBSCRIPTIONS_URL}
            target="_blank"
            rel="noreferrer"
          >
            Abos bei Google Play öffnen ↗
          </a>
          <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>
            Nach einer Kündigung bleibt der Tarif bis zum Ende des bezahlten Zeitraums
            aktiv und läuft dann automatisch aus.
          </p>
        </div>
      )}

      {/* Jahresabo-Dankeschön aus WinterDex (25.11.2026): Einlösen in ObjektDex/SpielDex (BaumDex im eigenen Portal) */}
      {(app.id === 'objektdex' || app.id === 'spieldex') && (
        <p className="muted small" style={{ margin: 0 }}>
          <Ticket className="i" aria-hidden style={{ width: 15, height: 15, verticalAlign: '-2px' }} /> Du hast einen
          Dankeschön-Code aus WinterDex (WD-…)? <Link to={`/app/${app.id}/code-einloesen`}>Code einlösen</Link>
        </p>
      )}
    </div>
  );
}

/**
 * Verwalten-Hinweis für Free bei eingeschalteter Kasse (aboAnzeige → verwalten 'neutral'): kein „Abos laufen über Google
 * Play“ direkt unter „Direkt hier kaufen“. Auch in der Dev-Vorschau /vorschau-kauf zu sehen.
 */
export function VerwaltenNeutral({ appName }: { appName: string }) {
  return (
    <p className="muted small" style={{ margin: 0 }}>
      Ein hier im Browser gekauftes Abo verwaltest und kündigst du später auf dieser Seite, ein Abo aus der{' '}
      {`${appName}-App`} in deinem{' '}
      <a href={PLAY_SUBSCRIPTIONS_URL} target="_blank" rel="noreferrer">
        Google-Play-Konto ↗
      </a>
      .
    </p>
  );
}

function EntitlementDetails({ info }: { info: EntitlementInfo }) {
  return (
    <div className="kpi-grid">
      <div className="kpi">
        <div className="kpi-label">Abrechnung</div>
        <div className="kpi-value">{periodLabel(info.periodType, info.productId)}</div>
        {/* Stufe in Worten; die Produkt-Kennung nur klein für Rückfragen beim Support */}
        {info.productId && info.store !== 'paddle' && (
          <div className="kpi-sub">
            {tierLabel(info.productId) || 'Pro · '}
            <span className="mono" title="Produkt-Kennung (für den Support)">{info.productId}</span>
          </div>
        )}
      </div>
      <div className="kpi">
        <div className="kpi-label">
          {info.willRenew ? 'Verlängert sich am' : 'Läuft ab am'}
        </div>
        <div className="kpi-value">
          {info.expiresDate ? fmtDate(info.expiresDate) : 'unbegrenzt'}
        </div>
      </div>
      <div className="kpi">
        <div className="kpi-label">Status</div>
        <div className="kpi-value">
          {info.willRenew ? (
            <span className="badge green">verlängert sich automatisch</span>
          ) : info.unsubscribed && info.active ? (
            <span className="badge amber">gekündigt — läuft aus</span>
          ) : info.active ? (
            <span className="badge green">aktiv</span>
          ) : (
            <span className="badge red">abgelaufen</span>
          )}
        </div>
      </div>
      <div className="kpi">
        <div className="kpi-label">Bezogen über</div>
        <div className="kpi-value">{storeLabel(info.store)}</div>
      </div>
    </div>
  );
}

/** Teamgrößen-Stufe aus der Produkt-ID (seit 03.11.2026: *_team_* bis 50, *_teamxl_* bis 100). */
function tierLabel(productId: string): string {
  // InstallateurDex: *_team3_* / *_team5_* / *_team10_* = bis 3/5/10 Monteure (Inhaber eingerechnet).
  const n = /_team(\d+)_/i.exec(productId);
  if (n) return `Team ${n[1]} · bis ${n[1]} Monteure · `;
  if (/teamxl/i.test(productId)) return 'Team XL · bis 100 Mitarbeiter · ';
  if (/_team_/i.test(productId)) return 'Team · bis 50 Mitarbeiter · ';
  if (/suite/i.test(productId)) return '';
  return '';
}


function storeLabel(store: string | null): string {
  switch (store) {
    case 'play_store':
      return 'Google Play';
    case 'app_store':
      return 'Apple App Store';
    case 'promotional':
      return 'Freischaltung/Promo';
    case 'stripe':
      return 'Web (Stripe)';
    case 'paddle':
      return 'Web (Paddle)';
    default:
      return store ?? '—';
  }
}
