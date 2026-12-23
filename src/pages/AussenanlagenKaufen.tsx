// Einstieg „Außenanlagen-Paket im Browser kaufen“ (dashboard.dexware.app/aussenanlagen, Knopf auf dexware.app erst mit
// suite.aussenanlagenPaketLive). Das Paket hängt an der E-Mail-Adresse (Dexware-ID). Angemeldet wird mit dem SpielDex-Konto
// (BaumDex hat sein eigenes Portal) — wer nur BaumDex nutzt, registriert sich in SpielDex mit derselben E-Mail-Adresse.
// Solange die Kasse aus ist (src/lib/aussenPaket.ts), nennt die Seite den Weg auf Rechnung.
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Mail } from 'lucide-react';
import { appIcon, getApp } from '../apps/registry';
import { LegalLinks } from '../components/LegalLinks';
import { paketKuendigenUrl } from '../lib/einzelKasse';
import { AUSSEN_PREISE, aussenKonfig } from '../lib/aussenPaket';

const RECHNUNG_MAIL = 'mailto:support@dexware.app?subject=Au%C3%9Fenanlagen-Paket%20(SpielDex%20%2B%20BaumDex)%20auf%20Jahresrechnung';

export function AussenanlagenKaufen() {
  const { search } = useLocation();
  const konf = aussenKonfig({ env: import.meta.env, search });
  const zusatz = konf?.modus === 'sandbox' ? '?kasse=sandbox' : '';
  const sd = getApp('spieldex');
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
        <a className="btn ghost small" href="https://dexware.app/#aussenanlagen" target="_blank" rel="noreferrer">
          dexware.app
          <ArrowUpRight className="i" aria-hidden />
        </a>
      </header>
      <main className="page pp-kaufen">
        <section className="hero">
          <div className="kicker">Außenanlagen-Paket</div>
          <h1>
            SpielDex + BaumDex. <em>Ein Abo.</em>
          </h1>
          <p>
            Pro {AUSSEN_PREISE.pro.jahr} im Jahr oder {AUSSEN_PREISE.pro.monat} im Monat, Team (SpielDex bis 50 Mitarbeiter){' '}
            {AUSSEN_PREISE.team.jahr} bzw. {AUSSEN_PREISE.team.monat}, inkl. MwSt. — einzeln kosten beide zusammen{' '}
            {AUSSEN_PREISE.pro.einzelJahr} im Jahr.
            {konf
              ? ' Im Browser bezahlst du mit Karte oder PayPal über unseren Zahlungspartner Paddle (Verkäufer).'
              : ' Für Gemeinden und Betriebe auch auf Rechnung.'}
          </p>
        </section>

        {konf && sd && (
          <section className="card pp-schritt">
            <h2>1. Mit deinem SpielDex-Konto anmelden</h2>
            <p className="muted">
              Das Paket gilt für deine <b>E-Mail-Adresse</b>: in SpielDex und in BaumDex, wenn du dort mit derselben Adresse
              angemeldet bist. Du nutzt bisher nur BaumDex? Dann registriere dich in SpielDex mit derselben E-Mail-Adresse — das
              ist kostenlos.
            </p>
            <div className="pp-apps">
              <Link className="pp-app" to={`/app/spieldex/abo${zusatz}`} style={{ ['--c' as string]: sd.theme.accent }}>
                <img src={appIcon('spieldex')} alt="" width={36} height={36} />
                <span>SpielDex</span>
                <ArrowRight className="i" aria-hidden />
              </Link>
            </div>
            <p className="muted small" style={{ marginBottom: 0 }}>
              2. Auf der Abo-Seite „Außenanlagen-Paket“ wählen — die Kasse von Paddle öffnet sich über der Seite. Läuft schon ein
              Abo von SpielDex oder BaumDex, zeigen wir den Kauf nicht an (sonst würdest du doppelt zahlen).
            </p>
          </section>
        )}

        <section className="pp-wege">
          <div className="card">
            <h3>
              <Mail className="i" aria-hidden /> Auf Rechnung
            </h3>
            <p className="muted">
              Für Gemeinden, Hausverwaltungen und Betriebe: Jahresrechnung direkt von Dexware ({AUSSEN_PREISE.pro.jahr} bzw. Team{' '}
              {AUSSEN_PREISE.team.jahr} Endbetrag), ohne automatische Verlängerung.
            </p>
            <a className="btn ghost small" href={RECHNUNG_MAIL}>
              Angebot anfordern
            </a>
          </div>
        </section>
        <LegalLinks kuendigen={paketKuendigenUrl('aussen')} />
      </main>
    </>
  );
}

export default AussenanlagenKaufen;
