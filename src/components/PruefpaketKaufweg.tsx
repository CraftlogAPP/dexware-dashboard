// Kaufwege auf der Abo-Seite statt ausgegrauter Preis-Kacheln (02.12.2026, Alex: „Man sieht nur die Preise“).
//  · PruefpaketKaufweg (9 Prüf-Apps): Prüf-Paket direkt hier über Paddle (nur mit Schalter bzw. Sandbox, Server bereit und ohne
//    laufendes Abo in einer Prüf-App — kein Doppelkauf), darunter immer der Weg in der App über Google Play und auf Rechnung.
//  · KaufwegApp (andere Apps mit vorbereiteten Web-Tarifen, aber ohne Kauf-Link, z. B. KfzDex/SpielDex): Weg in der App.
//  · PruefpaketWebHinweis: Prüf-Paket wurde im Browser gekauft → wo es verwaltet wird (Paddle), statt „Google Play“.
// Entscheidungen: src/lib/pruefpaket.ts (Test tests/pruefpaket-kauf.test.mjs).
import { useLocation } from 'react-router-dom';
import { ExternalLink, Mail, Smartphone } from 'lucide-react';
import { SUITE_APPS, getApp, suiteAppNamen, type AppConfig, type WebOffer } from '../apps/registry';
import { berechtigung, einzelKasseFuer } from '../lib/einzelKasse';
import { fmtAboDatum } from '../lib/aboAnzeige';
import {
  PRUEFPAKET_BERECHTIGUNG,
  PRUEFPAKET_PLAENE,
  PRUEFPAKET_PREISE,
  playAdresse,
  pruefpaketKonfig,
  pruefpaketWebAngebot,
} from '../lib/pruefpaket';
import { ladePruefpaketStand, type PruefpaketWebKauf } from '../lib/pruefpaketStand';
import { PaddleKasse, type GekauftInfo } from './PaddleKasse';
import { useAsync } from './ui';

const RECHNUNG_MAIL = 'mailto:support@dexware.app?subject=Pr%C3%BCf-Paket%20(Dexware%20Suite)%20auf%20Jahresrechnung';

/** „9,99 € / Monat · 79,99 € / Jahr“ aus den vorbereiteten Tarifen (webOffers = Play-Preise der App) */
function preisZeile(offer: WebOffer | undefined): string | null {
  if (!offer) return null;
  const teile = offer.plans
    .filter((p) => p.price)
    .map((p) => `${p.price} ${p.per.replace(/^pro /, '/ ')}`);
  return teile.length ? teile.join(' · ') : null;
}

/** Weg in der App (Google Play) — für jede App mit Play-Eintrag; bei Prüf-Apps samt Prüf-Paket und Rechnung. */
export function KaufwegApp({ app, offer, pruefApp = false }: { app: AppConfig; offer?: WebOffer; pruefApp?: boolean }) {
  const play = playAdresse(app);
  const pro = preisZeile(offer);
  return (
    <div className="card buy kaufweg">
      <h3 style={{ marginTop: 0 }}>So schließt du ab</h3>
      <p className="muted" style={{ marginTop: 4 }}>
        In der <b>{app.name}-App</b> über Google Play: {pruefApp ? 'unter „Mehr“ die Kaufseite (Pro)' : 'die Kaufseite (Pro)'} öffnen und den Tarif wählen. Das Abo gilt danach auch
        hier im Browser — mit demselben Konto.
      </p>
      <ul className="kaufweg-tarife">
        <li>
          <b>{app.name} Pro</b>
          <span className="muted small">{pro ?? 'Preise in der App'}</span>
        </li>
        {pruefApp && (
          <li>
            <b>Prüf-Paket (Dexware Suite)</b>
            <span className="muted small">
              {PRUEFPAKET_PREISE.jahr} / Jahr · {PRUEFPAKET_PREISE.monat} / Monat — alle {SUITE_APPS.length} Prüf-Apps
            </span>
          </li>
        )}
      </ul>
      <div className="row kaufweg-knoepfe">
        {play && (
          <a className="btn" href={play} target="_blank" rel="noreferrer">
            <Smartphone className="i" aria-hidden /> {app.name} bei Google Play <ExternalLink className="i" aria-hidden />
          </a>
        )}
        {pruefApp && (
          <a className="btn ghost" href={RECHNUNG_MAIL}>
            <Mail className="i" aria-hidden /> Auf Rechnung anfragen
          </a>
        )}
      </div>
      {pruefApp && (
        <p className="muted small" style={{ marginBottom: 0 }}>
          Auf Rechnung: Jahresrechnung direkt von Dexware für Betriebe und Gemeinden ({PRUEFPAKET_PREISE.jahr} Endbetrag) —{' '}
          <a href="https://dexware.app/#preis" target="_blank" rel="noreferrer">
            Details auf dexware.app
          </a>
          .
        </p>
      )}
    </div>
  );
}

/** Berechtigungen der Einzel-Käufe im Browser je Prüf-App (Projekt winterdex) — ohne WinterDex-Schlüssel: keine Prüfung */
function einzelWebPruefung(): { key: string; apps: { name: string; berechtigungen: string[] }[] } | undefined {
  const key = getApp('winterdex')?.revenueCat;
  if (!key) return undefined;
  const apps = SUITE_APPS.flatMap((a) => {
    const k = einzelKasseFuer(a.id);
    return k ? [{ name: a.name, berechtigungen: k.stufen.map((s) => berechtigung(k, s.stufe)) }] : [];
  });
  return { key, apps };
}

/** Abo-Seite einer Prüf-App für ein Konto ohne Tarif: Prüf-Paket im Browser (wenn erlaubt) + Weg in der App */
export function PruefpaketKaufweg({
  app,
  offer,
  dexId,
  email,
  onGekauft,
}: {
  app: AppConfig;
  offer?: WebOffer;
  dexId: string;
  email: string;
  onGekauft?: (info: GekauftInfo) => void;
}) {
  const { search } = useLocation();
  const konf = pruefpaketKonfig({ env: import.meta.env, search });
  // Lage nur laden, wenn die Kasse überhaupt an ist (sonst keine Abfragen bei RevenueCat)
  // Auch Pro/Team einer Prüf-App aus dem Browser (Projekt winterdex, lib/einzelKasse.ts) zählt als laufendes Abo
  const stand = useAsync(
    async () => (konf ? ladePruefpaketStand(dexId, SUITE_APPS, { web: einzelWebPruefung() }) : null),
    [dexId, !!konf],
  );
  const e = konf ? pruefpaketWebAngebot(stand.data) : null;
  const n = SUITE_APPS.length;
  return (
    <>
      {konf && e?.zeigen && onGekauft && (
        <PaddleKasse
          appName={app.name}
          gruppe={`Prüf-Paket (Dexware Suite): alle ${n} Prüf-Apps`}
          lead={suiteAppNamen()}
          plaene={PRUEFPAKET_PLAENE}
          konf={konf}
          dexId={dexId}
          email={email}
          onGekauft={onGekauft}
          berechtigung={PRUEFPAKET_BERECHTIGUNG}
          produkt="Das Prüf-Paket (Dexware Suite)"
          okText={`Das Prüf-Paket ist freigeschaltet — in allen ${n} Prüf-Apps mit deinem Konto ${email}, im Browser und in den Apps (dort die App einmal neu öffnen).`}
          intro={
            <>
              Ohne App-Store — zum Beispiel am iPhone. Das Prüf-Paket gilt für dein Konto <b>{email}</b> in allen {n}{' '}
              Prüf-Apps (überall dieselbe E-Mail-Adresse), im Browser und in den Apps. Ein {app.name}-Pro-Abo brauchst du
              daneben nicht.
            </>
          }
        />
      )}
      {konf && e && !e.zeigen && e.text && <div className="info-box">{e.text}</div>}
      <KaufwegApp app={app} offer={offer} pruefApp />
    </>
  );
}

/** Prüf-Paket im Browser gekauft: Hinweis statt „in einer anderen Dexware-App abgeschlossen … Google Play“ */
export function PruefpaketWebHinweis({ kauf }: { kauf: PruefpaketWebKauf }) {
  return (
    <div className="info-box">
      Dein Prüf-Paket (Dexware Suite) hast du <b>im Browser</b> gekauft (Zahlungspartner Paddle)
      {kauf.bis && (
        <>
          {' '}
          — {kauf.gekuendigt ? 'gekündigt, läuft aus am' : 'gilt bis'} <b>{fmtAboDatum(kauf.bis)}</b>
          {kauf.gekuendigt ? '' : ' und verlängert sich automatisch'}
        </>
      )}
      . Es schaltet Pro in allen {SUITE_APPS.length} Prüf-Apps frei. Verwalten und kündigen: unten bei Paddle oder über den Link
      in der Kaufbestätigung.
      {kauf.sandbox && <span className="badge amber" style={{ marginLeft: 8 }}>Sandbox-/Testkauf</span>}
    </div>
  );
}
