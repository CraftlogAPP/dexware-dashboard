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
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

const RECHNUNG_MAIL = 'mailto:support@dexware.app?subject=Au%C3%9Fenanlagen-Paket%20(SpielDex%20%2B%20BaumDex)%20auf%20Jahresrechnung';

export function AussenPaketKasse({
  konf,
  stand,
  dexId,
  email,
  onGekauft,
  land = null,
}: {
  konf: KasseKonfig | null;
  stand: AussenStand | null | undefined;
  dexId: string;
  email: string;
  onGekauft?: (info: GekauftInfo) => void;
  /** Land des Betriebs (ISO) für den Hinweis „Abrechnung in deiner Landeswährung“ (Update 2, U24) */
  land?: string | null;
}) {
  if (!konf) return null;
  const e = aussenWebAngebot(stand);
  if (!e.zeigen) return e.text ? <div className="info-box">{e.text}</div> : null;
  if (!onGekauft) return null;
  return (
    <PaddleKasse
      appName="SpielDex"
      gruppe={$t('rahmen.components.AussenPaketKaufweg.aussenanlagenPaketSpieldexBaumde')}
      lead=""
      gruppen={AUSSEN_GRUPPEN}
      plaene={AUSSEN_PLAENE}
      konf={konf}
      dexId={dexId}
      email={email}
      onGekauft={onGekauft}
      land={land}
      berechtigung={AUSSEN_BERECHTIGUNG}
      berechtigungFuer={aussenBerechtigungFuer}
      produkt={$t('rahmen.components.AussenPaketKaufweg.dasAussenanlagenPaketSpieldex')}
      okText={$t('rahmen.components.AussenPaketKaufweg.dasAussenanlagenPaketIst', { email })}
      intro={
        <>
          {$t('rahmen.components.AussenPaketKaufweg.einAboFuerSpielplatz')}<b>{email}</b>{$tj('rahmen.components.AussenPaketKaufweg.inBeidenAppsMit', { w: ' ', einzelJahr: AUSSEN_PREISE.pro.einzelJahr, w2: ' ' })}
          <a href={RECHNUNG_MAIL}>{$t('rahmen.components.AussenPaketKaufweg.aufRechnung')}</a>.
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
      {$t('rahmen.components.AussenPaketKaufweg.anDeinemKontoLaeuft')}<b>{$t('rahmen.components.AussenPaketKaufweg.aussenanlagenPaket')}{paket === 'team' ? $t('rahmen.components.AussenPaketKaufweg.team') : $t('rahmen.components.AussenPaketKaufweg.pro')}</b>{$t('rahmen.components.AussenPaketKaufweg.spieldexBaumdex')}
      {bis && (
        <>
          {$tj('rahmen.components.AussenPaketKaufweg.giltBis', { w: ' ' })}<b>{fmtAboDatum(bis)}</b>
        </>
      )}
      {$t('rahmen.components.AussenPaketKaufweg.esSchaltetSpieldex')}{paket === 'team' ? $t('rahmen.components.AussenPaketKaufweg.teamBis50Mitarbeiter') : $t('rahmen.components.AussenPaketKaufweg.pro')}{$t('rahmen.components.AussenPaketKaufweg.undBaumdexFreiIn')}
    </div>
  );
}
