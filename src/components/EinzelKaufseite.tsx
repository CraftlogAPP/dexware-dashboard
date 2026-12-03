// Kaufort für Einzel-Apps OHNE Abo-Seite (Runde 2, 02.12.2026): Laufzettel („Tarif“) und Wechselzeit („Familie Pro“).
// Dieselben Bausteine wie die Abo-Seite (EinzelKasse, EinzelWebHinweis, KaufDanke) — nur ohne Store-Abo-Anzeige. Kein
// Doppelkauf: läuft im Browser schon ein Tarif → Hinweis + Verwalten bei Paddle; sonst entscheidet EinzelKasse (Play-Abo am
// Konto, Suite-Server, unklar → nichts). Was die App selbst weiß (Plätze auf Rechnung, Familie Pro des anderen Elternteils),
// prüft die Seite der App vorher und gibt hier `sperre` mit.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { getApp, type AppConfig } from '../apps/registry';
import { useAppAuth } from '../auth/AppAuthContext';
import { dexwareId } from '../lib/abo';
import { stufenName, type EinzelKasse as EinzelKasseDaten } from '../lib/einzelKasse';
import { ladeEinzelServer, ladeEinzelWebKauf } from '../lib/einzelKasseStand';
import { warteAufPro, type KasseKonfig } from '../lib/paddleKasse';
import { EinzelKasse, EinzelWebHinweis } from './EinzelKaufweg';
import { KaufDanke, type GekauftInfo, type KasseRecht } from './PaddleKasse';
import { useAsync } from './ui';

export function EinzelKaufseite({
  app,
  kasse,
  konf,
  sperre,
  intro,
  recht,
  fuer,
  kuendigen,
  weiter,
  nachKauf,
}: {
  app: AppConfig;
  kasse: EinzelKasseDaten;
  /** Kasse an (Schalter bzw. Sandbox) — null: nur Anzeige eines Web-Kaufs */
  konf: KasseKonfig | null;
  /** Grund, warum hier nichts verkauft wird (z. B. Familie Pro läuft schon) — null: Kasse darf erscheinen */
  sperre: ReactNode | null;
  intro?: ReactNode;
  recht: KasseRecht;
  /** „deinen Betrieb“ / „eure Familie“ (Danke-Ansicht) */
  fuer: string;
  /** Kündigungsseite (Verbraucher, § 312k BGB) — wird unter „Abo verwalten“ verlinkt */
  kuendigen?: string;
  /** „Zur Übersicht“ */
  weiter: string;
  /** Nach dem Kauf: App-Server nachziehen lassen (Plätze, Familie Pro) — true, sobald die App ihn kennt */
  nachKauf?: () => Promise<boolean | null>;
}) {
  const { session } = useAppAuth();
  const email = session?.user.email ?? null;
  const dexId = useAsync(async () => (email ? dexwareId(email) : null), [email]).data;
  const [kaufNr, setKaufNr] = useState(0);
  const [kauf, setKauf] = useState<{ info: GekauftInfo; status: 'pruefe' | 'ok' | 'spaeter' } | null>(null);
  const server = useAsync(async () => (dexId ? ladeEinzelServer(dexId, kasse) : null), [dexId, kasse.kuerzel, kaufNr]);
  const webAktiv = !!server.data?.webAktiv;
  const webKauf = useAsync(
    async () => (webAktiv && dexId ? ladeEinzelWebKauf(dexId, getApp('winterdex')?.revenueCat, kasse) : null),
    [webAktiv, dexId, kasse.kuerzel, kaufNr],
  ).data;
  const lebt = useRef(true);
  useEffect(() => {
    lebt.current = true;
    return () => {
      lebt.current = false;
    };
  }, []);

  const gekauft = useCallback(
    (info: GekauftInfo) => {
      setKauf({ info, status: 'pruefe' });
      void (async () => {
        const ok = await warteAufPro(
          async () => {
            if (!dexId) return false;
            const s = await ladeEinzelServer(dexId, kasse);
            if (!s?.webAktiv) return false;
            return nachKauf ? ((await nachKauf()) ?? true) : true;
          },
          { versuche: 8, pauseMs: 5000 },
        );
        if (!lebt.current) return;
        setKauf((k) => (k ? { ...k, status: ok ? 'ok' : 'spaeter' } : k));
        setKaufNr((n) => n + 1);
      })();
    },
    [dexId, kasse, nachKauf],
  );

  if (!email) return null;
  return (
    <>
      {kauf && <KaufDanke appName={app.name} info={kauf.info} email={email} status={kauf.status} weiter={weiter} fuer={fuer} />}
      {webAktiv ? (
        <>
          <EinzelWebHinweis app={app} kasse={kasse} kauf={webKauf ?? null} stufe={server.data?.webStufe ?? null} bis={server.data?.bis ?? null} />
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Abo verwalten oder kündigen</h3>
            <p className="muted">
              {stufenName(app, kasse, webKauf?.stufe ?? server.data?.webStufe)} hast du <b>im Browser</b> gekauft; Verkäufer ist
              unser Zahlungspartner <b>Paddle</b>. Kündigen oder die Zahlungsart ändern kannst du über den Link in der
              Kaufbestätigung (E-Mail von Paddle) oder hier:
            </p>
            <a className="btn" href={webKauf?.verwaltenUrl ?? 'https://paddle.net'} target="_blank" rel="noreferrer">
              Abo bei Paddle verwalten ↗
            </a>
            <p className="muted small" style={{ marginBottom: 0, marginTop: 10 }}>
              Nach einer Kündigung bleibt der Tarif bis zum Ende des bezahlten Zeitraums aktiv. Widerruf und Erstattung laufen über
              Paddle nach dem gesetzlichen Widerrufsrecht und den Kaufbedingungen von Paddle; Hilfe: support@dexware.app.{' '}
              {kuendigen && (
                <>
                  <a href={kuendigen} target="_blank" rel="noreferrer">
                    Verträge hier kündigen
                  </a>
                  {' · '}
                </>
              )}
              <a href={recht.erstattung} target="_blank" rel="noreferrer">
                Widerruf &amp; Erstattung
              </a>
              {' · '}
              <a href={recht.agb} target="_blank" rel="noreferrer">
                AGB
              </a>
            </p>
          </div>
        </>
      ) : kauf || !konf || !dexId || server.loading ? null : sperre ? (
        <div className="info-box">{sperre}</div>
      ) : (
        <EinzelKasse app={app} kasse={kasse} konf={konf} dexId={dexId} email={email} onGekauft={gekauft} intro={intro} recht={recht} />
      )}
    </>
  );
}
