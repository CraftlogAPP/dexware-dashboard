// Laufzettel — Tarif (Runde 2 „Paddle für alle Einzel-Apps“, 02.12.2026): Team 5, Team 15 und Team 40 auch hier im Browser
// kaufen (Paddle über RevenueCat, lib/einzelKasse.ts). Nur der Chef: der Tarif hängt am Konto des Inhabers, sync_seat_limit()
// fragt mit seiner Kennung beim Suite-Server nach (App-DB-Nachtrag NACHTRAG-WEB-KAUF). Im Menü erst mit dem Schalter
// (einzelKasse.ts RUNDE2 → pinndex). Plätze von uns freigeschaltet (seat_override, z. B. auf Rechnung) → keine Kasse.
import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { EinzelKaufseite } from '../../components/EinzelKaufseite';
import { useAsync } from '../../components/ui';
import { einzelKasseFuer, einzelKonfig } from '../../lib/einzelKasse';
import { usePinn } from '../context';

export function Tarif() {
  const { app, data, org, isOwner, base, refreshOrg, demo } = usePinn();
  const { search } = useLocation();
  const kasse = einzelKasseFuer(app.id);
  const konf = einzelKonfig(app.id, { env: import.meta.env, search });
  const plaetze = useAsync(async () => (isOwner && !demo ? data.seats() : null), [data, isOwner, demo]);
  const plaetzeNeu = plaetze.reload;
  // Nach dem Kauf: Abgleich anstoßen (sync_seat_limit liest den Web-Kauf) und den Betrieb neu laden
  const nachKauf = useCallback(async () => {
    const s = await data.seats();
    refreshOrg();
    plaetzeNeu();
    return s ? true : null;
  }, [data, refreshOrg, plaetzeNeu]);
  const p = plaetze.data;
  return (
    <>
      <h1>Tarif</h1>
      <div className="abo-stack">
        <div className="card">
          <h3 style={{ marginTop: 0 }}>{org.name}</h3>
          <p className="muted" style={{ marginBottom: 0 }}>
            {p ? (
              <>
                {p.members} von {p.limit} Monteur-Plätzen belegt (Büro zählt nicht mit).
              </>
            ) : isOwner ? (
              'Plätze werden geladen …'
            ) : (
              'Den Tarif bucht der Chef des Betriebs — als Teammitglied brauchst du kein eigenes Abo.'
            )}
          </p>
        </div>
        {isOwner && !demo && kasse && (
          <EinzelKaufseite
            app={app}
            kasse={kasse}
            konf={konf}
            sperre={
              org.seat_override != null ? (
                <>
                  Für euren Betrieb haben wir die Plätze freigeschaltet (zum Beispiel auf Rechnung). Mehr Plätze oder Fragen zum Tarif:
                  support@dexware.app
                </>
              ) : null
            }
            intro={
              <>
                Ohne App-Store — zum Beispiel am iPhone. Der Tarif gilt für deinen Betrieb mit deinem Konto als Chef, im Browser und
                in der {app.name}-App.
              </>
            }
            recht={{ agb: `${app.landingUrl}/agb.html`, datenschutz: `${app.landingUrl}/datenschutz.html`, erstattung: 'https://dexware.app/erstattung.html' }}
            fuer="deinen Betrieb"
            weiter={base}
            nachKauf={nachKauf}
          />
        )}
      </div>
    </>
  );
}
