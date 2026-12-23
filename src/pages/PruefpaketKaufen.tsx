// Einstieg „Prüf-Paket im Browser kaufen“ (dashboard.dexware.app/pruefpaket, Knopf auf dexware.app erst mit
// suite.pruefpaketWebLive). Das Prüf-Paket hängt an der E-Mail-Adresse (Dexware-ID), angemeldet wird mit dem Konto einer
// Prüf-App — deshalb hier die Auswahl der App, weiter auf deren Abo-Seite (dort Anmeldung bzw. Registrierung und die Kasse).
// Solange die Kasse aus ist (src/lib/pruefpaket.ts), nennt die Seite den Weg über Google Play und auf Rechnung.
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Mail, Smartphone } from 'lucide-react';
import { SUITE_APPS, appIcon } from '../apps/registry';
import { LegalLinks } from '../components/LegalLinks';
import { paketKuendigenUrl } from '../lib/einzelKasse';
import { PRUEFPAKET_PREISE, playAdresse, pruefpaketKonfig } from '../lib/pruefpaket';

export function PruefpaketKaufen() {
  const { search } = useLocation();
  const konf = pruefpaketKonfig({ env: import.meta.env, search });
  // ?kasse=sandbox an die Abo-Seite weiterreichen (Probekauf), sonst nichts anhängen
  const zusatz = konf?.modus === 'sandbox' ? '?kasse=sandbox' : '';
  const n = SUITE_APPS.length;
  return (
    <>
      <header className="site-header">
        <Link className="brand" to="/" aria-label="Dexware Dashboard">
          <img src="/dexware.webp" alt="" width="28" height="28" />
          <span className="wm">
            Dex<span>ware</span>
          </span>
          <span className="brand-sub">Dashboard</span>
        </Link>
        <div className="spacer" />
        <a className="btn ghost small" href="https://dexware.app/#suite" target="_blank" rel="noreferrer">
          dexware.app
          <ArrowUpRight className="i" aria-hidden />
        </a>
      </header>
      <main className="page pp-kaufen">
        <section className="hero">
          <div className="kicker">Prüf-Paket (Dexware Suite)</div>
          <h1>
            Alle {n} Prüf-Apps. <em>Ein Abo.</em>
          </h1>
          <p>
            {PRUEFPAKET_PREISE.monat} im Monat oder {PRUEFPAKET_PREISE.jahr} im Jahr, inkl. MwSt. — Pro in allen {n} Prüf-Apps,
            in den Apps und hier im Browser.
            {konf
              ? ' Im Browser bezahlst du mit Karte oder PayPal über unseren Zahlungspartner Paddle (Verkäufer).'
              : ' Abschluss in jeder Prüf-App über Google Play oder auf Rechnung.'}
          </p>
        </section>

        <section className="card pp-schritt">
          <h2>{konf ? '1. Mit dem Konto einer Prüf-App anmelden' : 'In welcher Prüf-App bist du angemeldet?'}</h2>
          <p className="muted">
            Das Prüf-Paket gilt für deine <b>E-Mail-Adresse</b>: in jeder Prüf-App, in der du mit dieser Adresse angemeldet bist.
            Wähle die App, mit der du dich anmelden möchtest — noch kein Konto? Dort kannst du dich mit E-Mail und Passwort
            registrieren.
          </p>
          <div className="pp-apps">
            {SUITE_APPS.map((a) => (
              <Link key={a.id} className="pp-app" to={`/app/${a.id}/abo${zusatz}`} style={{ ['--c' as string]: a.theme.accent }}>
                <img src={appIcon(a.id)} alt="" width={36} height={36} />
                <span>{a.name}</span>
                <ArrowRight className="i" aria-hidden />
              </Link>
            ))}
          </div>
          {konf && (
            <p className="muted small" style={{ marginBottom: 0 }}>
              2. Auf der Abo-Seite der App „Prüf-Paket“ wählen — die Kasse von Paddle öffnet sich über der Seite. Läuft schon ein
              Abo einer Prüf-App bei Google Play, zeigen wir den Kauf im Browser nicht an (sonst würdest du doppelt zahlen).
            </p>
          )}
        </section>

        <section className="pp-wege">
          <div className="card">
            <h3>
              <Smartphone className="i" aria-hidden /> In der App (Android)
            </h3>
            <p className="muted">App laden, anmelden, unter „Mehr“ die Kaufseite (Pro) öffnen und „Prüf-Paket (Dexware Suite)“ wählen — bezahlt wird über Google Play.</p>
            <div className="pp-play">
              {SUITE_APPS.filter((a) => playAdresse(a)).map((a) => (
                <a key={a.id} href={playAdresse(a)!} target="_blank" rel="noreferrer" title={`${a.name} bei Google Play`}>
                  <img src={appIcon(a.id)} alt={`${a.name} bei Google Play`} width={30} height={30} />
                </a>
              ))}
            </div>
          </div>
          <div className="card">
            <h3>
              <Mail className="i" aria-hidden /> Auf Rechnung
            </h3>
            <p className="muted">
              Für Betriebe und Gemeinden: Jahresrechnung direkt von Dexware ({PRUEFPAKET_PREISE.jahr} Endbetrag).
            </p>
            <a className="btn ghost small" href="mailto:support@dexware.app?subject=Pr%C3%BCf-Paket%20(Dexware%20Suite)%20auf%20Jahresrechnung">
              Angebot anfordern
            </a>
          </div>
        </section>
        <LegalLinks kuendigen={paketKuendigenUrl('dexware')} />
      </main>
    </>
  );
}

export default PruefpaketKaufen;
