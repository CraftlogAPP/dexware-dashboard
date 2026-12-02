// Wechselzeit — Familie Pro im Browser kaufen (Runde 2 „Paddle für alle Einzel-Apps“, 02.12.2026). Verbraucher-App: Rechtstexte
// auf wechselzeit.dexware.app (AGB Abschnitt 4–6, Datenschutz „Kauf im Browser“), Kündigung auch über „Vertrag hier
// kündigen“ (kuendigen.html). Familie Pro gilt für beide Eltern — läuft es schon (App oder Browser, egal welcher Elternteil:
// family_pro_active), gibt es keine Kasse. Nur Eltern (Bezugspersonen landen beim Plan). Im Menü erst mit dem Schalter
// (lib/einzelKasse.ts RUNDE2 → wechselzeit). Der App-Server erkennt den Kauf erst mit dem App-DB-Nachtrag.
import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { EinzelKaufseite } from '../../components/EinzelKaufseite';
import { einzelKasseFuer, einzelKonfig } from '../../lib/einzelKasse';
import { useWz } from '../context';
import { familyPro } from '../data';

export function AboPage() {
  const { app, client, pro, refreshPro, base } = useWz();
  const { search } = useLocation();
  const kasse = einzelKasseFuer(app.id);
  const konf = einzelKonfig(app.id, { env: import.meta.env, search });
  const nachKauf = useCallback(async () => {
    const r = await familyPro(client);
    refreshPro();
    return r;
  }, [client, refreshPro]);
  return (
    <div className="wz-page wz-narrow">
      <header className="wz-head">
        <div>
          <h1>Familie Pro</h1>
          <p className="muted">Ein Abo für die ganze Familie — es gilt für beide Eltern.</p>
        </div>
      </header>
      <section className="wz-card" aria-label="Stand">
        <h2>{pro === true ? 'Familie Pro ist aktiv' : pro === false ? 'Gratis-Version' : 'Familie Pro: wird geprüft'}</h2>
        <p className="muted small" style={{ marginBottom: 0 }}>
          {pro === true
            ? 'Familie Pro gilt für eure ganze Familie — egal, welcher Elternteil es wo gekauft hat.'
            : 'Familie Pro gilt für beide Eltern. Es reicht, wenn einer von euch es kauft.'}
        </p>
      </section>
      {kasse && (
        <EinzelKaufseite
          app={app}
          kasse={kasse}
          konf={konf}
          sperre={
            pro === true ? (
              <>Familie Pro läuft für eure Familie schon. Ein zweites Abo braucht ihr nicht.</>
            ) : pro === null ? (
              <>Ob Familie Pro für eure Familie schon läuft, konnten wir gerade nicht prüfen. Bitte lade die Seite gleich neu, bevor du kaufst.</>
            ) : null
          }
          intro={
            <>
              Ohne App-Store — zum Beispiel am iPhone. Familie Pro gilt für eure Familie, also für beide Eltern, im Browser und in der{' '}
              {app.name}-App. Gekauft wird mit deinem Konto.
            </>
          }
          recht={{ agb: `${app.landingUrl}/agb.html`, datenschutz: `${app.landingUrl}/datenschutz.html`, erstattung: `${app.landingUrl}/agb.html#widerruf` }}
          fuer="eure Familie"
          kuendigen={`${app.landingUrl}/kuendigen.html`}
          weiter={base}
          nachKauf={nachKauf}
        />
      )}
    </div>
  );
}
