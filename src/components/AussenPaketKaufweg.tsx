// Außenanlagen-Paket (SpielDex + BaumDex) auf der SpielDex-Abo-Seite (04.12.2026).
//  · AussenPaketKasse: Paddle-Kasse mit Paket Pro und Paket Team — nur mit Schalter bzw. Sandbox, Server bereit und ohne
//    laufendes Abo in SpielDex oder BaumDex (kein Doppelkauf).
//  · AussenPaketHinweis: Paket läuft → dass es beide Apps freischaltet und wo es verwaltet wird.
// Entscheidungen: src/lib/aussenPaket.ts (Test tests/aussen-paket.test.mjs).
import { fmtAboDatum } from '../lib/aboAnzeige';
import {
  AUSSEN_BERECHTIGUNG,
  AUSSEN_GRUPPEN,
  AUSSEN_PLAENE,
  AUSSEN_PREISE,
  aussenBerechtigungFuer,
  aussenWebAngebot,
  type AussenStand,
} from '../lib/aussenPaket';
import type { KasseKonfig } from '../lib/paddleKasse';
import { PaddleKasse, type GekauftInfo } from './PaddleKasse';

const RECHNUNG_MAIL = 'mailto:support@dexware.app?subject=Au%C3%9Fenanlagen-Paket%20(SpielDex%20%2B%20BaumDex)%20auf%20Jahresrechnung';

export function AussenPaketKasse({
  konf,
  stand,
  dexId,
  email,
  onGekauft,
}: {
  konf: KasseKonfig | null;
  stand: AussenStand | null | undefined;
  dexId: string;
  email: string;
  onGekauft?: (info: GekauftInfo) => void;
}) {
  if (!konf) return null;
  const e = aussenWebAngebot(stand);
  if (!e.zeigen) return e.text ? <div className="info-box">{e.text}</div> : null;
  if (!onGekauft) return null;
  return (
    <PaddleKasse
      appName="SpielDex"
      gruppe="Außenanlagen-Paket: SpielDex + BaumDex"
      lead=""
      gruppen={AUSSEN_GRUPPEN}
      plaene={AUSSEN_PLAENE}
      konf={konf}
      dexId={dexId}
      email={email}
      onGekauft={onGekauft}
      berechtigung={AUSSEN_BERECHTIGUNG}
      berechtigungFuer={aussenBerechtigungFuer}
      produkt="Das Außenanlagen-Paket (SpielDex + BaumDex)"
      okText={`Das Außenanlagen-Paket ist freigeschaltet — SpielDex und BaumDex mit deinem Konto ${email}, im Browser und in den Apps (dort die App einmal neu öffnen). In BaumDex meldest du dich mit derselben E-Mail-Adresse an.`}
      intro={
        <>
          Ein Abo für Spielplatz-Kontrollen und Baumkontrollen: SpielDex Pro und BaumDex für dein Konto <b>{email}</b> —
          in beiden Apps mit derselben E-Mail-Adresse, im Browser und in den Apps. Einzeln kosten beide zusammen{' '}
          {AUSSEN_PREISE.pro.einzelJahr} im Jahr. Für Gemeinden auch{' '}
          <a href={RECHNUNG_MAIL}>auf Rechnung</a>.
        </>
      }
    />
  );
}

/** Paket läuft (laut Suite-Server): Hinweis, dass es beide Apps freischaltet */
export function AussenPaketHinweis({ stand }: { stand: AussenStand | null | undefined }) {
  const paket = stand?.spieldex?.paket ?? stand?.baumdex?.paket ?? null;
  if (!paket) return null;
  const bis = stand?.spieldex?.bis ?? stand?.baumdex?.bis ?? null;
  return (
    <div className="info-box">
      An deinem Konto läuft das <b>Außenanlagen-Paket {paket === 'team' ? 'Team' : 'Pro'}</b> (SpielDex + BaumDex)
      {bis && (
        <>
          {' '}
          — gilt bis <b>{fmtAboDatum(bis)}</b>
        </>
      )}
      . Es schaltet SpielDex {paket === 'team' ? 'Team (bis 50 Mitarbeiter)' : 'Pro'} und BaumDex frei; in BaumDex meldest du dich
      mit derselben E-Mail-Adresse an. Verwalten und kündigen: dort, wo du es abgeschlossen hast (Google Play oder Paddle — Link
      in der Kaufbestätigung).
    </div>
  );
}
