// Pro (und Team-Stufen) einer Einzel-App direkt hier im Browser kaufen — Paddle über RevenueCat (Alex-Go 02.12.2026).
//  · EinzelKasse: Kasse mit den verkaufbaren Stufen (Schalter je App/Stufe, Nachtrag, Sandbox — lib/einzelKasse.ts), nur
//    wenn der Suite-Server den Web-Kauf kennt und kein Abo läuft (kein Doppelkauf, lib/einzelKasseStand.ts).
//  · EinzelWebHinweis: im Browser gekauftes Abo → wo es verwaltet wird (Paddle), statt „Google Play“.
// Entscheidungen: src/lib/einzelKasse.ts (Test tests/einzel-kasse.test.mjs).
import { useCallback, type ReactNode } from 'react';
import type { AppConfig } from '../apps/registry';
import { fmtAboDatum } from '../lib/aboAnzeige';
import {
  berechtigung,
  einzelWebAngebot,
  stufenName,
  plaeneDerStufe,
  paketeDerStufe,
  stufeDesPakets,
  stufenZumVerkauf,
  type EinzelKasse as EinzelKasseDaten,
} from '../lib/einzelKasse';
import { ladeEinzelStand, type EinzelWebKauf } from '../lib/einzelKasseStand';
import type { KasseKonfig } from '../lib/paddleKasse';
import { PaddleKasse, type GekauftInfo, type KasseRecht } from './PaddleKasse';
import { useAsync } from './ui';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Kauf-Karte der Einzel-App (nur, wenn die Kasse an ist und dieses Konto hier kaufen darf) — sonst Hinweis oder nichts */
export function EinzelKasse({
  app,
  kasse,
  konf,
  dexId,
  email,
  onGekauft,
  intro,
  recht,
  land = null,
}: {
  app: AppConfig;
  kasse: EinzelKasseDaten;
  konf: KasseKonfig;
  dexId: string;
  email: string;
  onGekauft: (info: GekauftInfo) => void;
  /** Satz unter „Direkt hier kaufen“ (Standard: gilt für Konto und Betrieb) — Wechselzeit: für beide Eltern */
  intro?: ReactNode;
  /** Rechtstexte unter der Kasse (Standard dexware.app) — Apps mit eigener Marke: ihre Website */
  recht?: KasseRecht;
  /** Land des Betriebs (ISO) für den Hinweis „Abrechnung in deiner Landeswährung“ (Update 2, U24) */
  land?: string | null;
}) {
  const stand = useAsync(() => ladeEinzelStand(dexId, app, kasse), [dexId, app.id, kasse.kuerzel]);
  const e = einzelWebAngebot(app.name, stand.data);
  const stufen = stufenZumVerkauf(kasse, konf.modus);
  const gruppen = stufen.map((s) => ({ titel: `${app.name} ${s.titel}`, lead: s.lead, pakete: paketeDerStufe(s.stufe) }));
  const plaene = stufen.flatMap((s) => plaeneDerStufe(s.stufe));
  const berFuer = useCallback((pkg: string) => berechtigung(kasse, stufeDesPakets(pkg) ?? 'pro'), [kasse]);
  const gekauft = useCallback(
    (info: GekauftInfo) => {
      const name = stufenName(app, kasse, stufeDesPakets(info.paket.pkg));
      onGekauft({
        ...info,
        produkt: name,
        okText: $t('rahmen.components.EinzelKaufweg.istFreigeschaltetImBrowser', { name, name2: app.name, email }),
        webKuerzel: kasse.kuerzel,
      });
    },
    [app, kasse, email, onGekauft],
  );
  if (stufen.length === 0) return null;
  if (!e.zeigen) return e.text ? <div className="info-box">{e.text}</div> : null;
  return (
    <PaddleKasse
      appName={app.name}
      gruppe={app.name}
      lead=""
      gruppen={gruppen}
      plaene={plaene}
      konf={konf}
      dexId={dexId}
      email={email}
      onGekauft={gekauft}
      land={land}
      berechtigungFuer={berFuer}
      recht={recht}
      intro={
        intro ?? (
          <>
            {$t('rahmen.components.EinzelKaufweg.ohneAppStoreZum')}<b>{email}</b>{$tj('rahmen.components.EinzelKaufweg.undDamitFuerDeinen', { name: app.name })}
          </>
        )
      }
    />
  );
}

/** Im Browser gekauft: Hinweis statt „Abos laufen über Google Play“ */
export function EinzelWebHinweis({
  app,
  kasse,
  kauf,
  stufe,
  bis,
}: {
  app: Pick<AppConfig, 'name'>;
  kasse: EinzelKasseDaten;
  /** Details aus RevenueCat (Projekt winterdex) — kann fehlen, dann nur der Stand des Suite-Servers */
  kauf: EinzelWebKauf | null;
  stufe: string | null;
  bis: string | null;
}) {
  const name = stufenName(app, kasse, kauf?.stufe ?? stufe);
  const ablauf = kauf?.bis ?? bis;
  return (
    <div className="info-box">
      {$t('rahmen.components.EinzelKaufweg.deinAbo')}<b>{name}</b>{$t('rahmen.components.EinzelKaufweg.hastDu')}<b>{$t('rahmen.components.EinzelKaufweg.imBrowser')}</b>{$t('rahmen.components.EinzelKaufweg.gekauftZahlungspartnerPaddle')}
      {ablauf && (
        <>
          {' '}
          — {kauf?.gekuendigt ? $t('rahmen.components.EinzelKaufweg.gekuendigtLaeuftAusAm') : $t('rahmen.components.EinzelKaufweg.giltBis')} <b>{fmtAboDatum(ablauf)}</b>
          {kauf && !kauf.gekuendigt ? $t('rahmen.components.EinzelKaufweg.undVerlaengertSichAutomatisch') : ''}
        </>
      )}
      {$t('rahmen.components.EinzelKaufweg.verwaltenUndKuendigenUnten')}
      {kauf?.sandbox && <span className="badge amber" style={{ marginLeft: 8 }}>{$t('rahmen.components.EinzelKaufweg.sandboxTestkauf')}</span>}
    </div>
  );
}
