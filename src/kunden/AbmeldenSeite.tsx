// Abmelde-Seite der Nachweis-Mails (Auftraggeber-Bericht): dashboard.dexware.app/abmelden#<Schlüssel> (WinterDex) bzw.
// #o=<Schlüssel> (ObjektDex) — ohne Konto. Abgemeldet wird erst mit dem Knopf (nicht beim Öffnen: Link-Prüfer öffnen Links). Danach „Doch wieder anmelden“.
// Schlicht im Look der Nachweis-Seite (nachweis.css), noindex + no-referrer (auch als statische Seite abmelden.html).
// Daten + Abruf: abmeldenDaten.ts. Die Seite nennt den Betrieb und die Adresse nur maskiert („v…@firma.at“).

import { useEffect, useMemo, useState } from 'react';
import { getApp } from '../apps/registry';
import { ABMELDEN_TEXT, abmeldenSenden, abmeldenZiel, type AbmeldenAntwort, type AbmeldenApp } from './abmeldenDaten';
import './nachweis.css';

function useSeitenRahmen() {
  useEffect(() => {
    const html = document.documentElement;
    html.classList.add('kl-seite');
    const metas = [
      ['robots', 'noindex, nofollow, noarchive'],
      ['referrer', 'no-referrer'],
    ].map(([name, content]) => {
      const m = document.createElement('meta');
      m.name = name;
      m.content = content;
      document.head.appendChild(m);
      return m;
    });
    const canonical = document.head.querySelector('link[rel="canonical"]');
    canonical?.remove();
    const vorher = document.title;
    document.title = 'Nachweis-Mails abbestellen';
    return () => {
      html.classList.remove('kl-seite');
      metas.forEach((m) => m.remove());
      if (canonical) document.head.appendChild(canonical);
      document.title = vorher;
    };
  }, []);
}

function Fuss({ app }: { app: AbmeldenApp }) {
  const t = ABMELDEN_TEXT[app];
  return (
    <footer className="kl-fuss">
      <p>{t.marke}</p>
      <p className="kl-recht">
        <a href={t.datenschutz} target="_blank" rel="noopener noreferrer">
          Datenschutz
        </a>
        {' · '}
        <a href={t.impressum} target="_blank" rel="noopener noreferrer">
          Impressum
        </a>
      </p>
    </footer>
  );
}

const vonBetrieb = (b: string) => (b ? ` von ${b}` : '');

export default function AbmeldenSeite() {
  useSeitenRahmen();
  const ziel = useMemo(() => abmeldenZiel(window.location.hash), []);
  const token = ziel?.token ?? null;
  // ohne gültigen Anhang: WinterDex-Fuß (wie bisher)
  const appId: AbmeldenApp = ziel?.app ?? 'winterdex';
  const app = getApp(appId);
  const text = ABMELDEN_TEXT[appId];
  const [antwort, setAntwort] = useState<AbmeldenAntwort | null>(null);
  const [laeuft, setLaeuft] = useState(false);

  const senden = async (wieder: boolean) => {
    if (!token || !app?.supabase || laeuft) return;
    setLaeuft(true);
    setAntwort(await abmeldenSenden({ supabaseUrl: app.supabase.url, anonKey: app.supabase.anonKey, token, wieder }));
    setLaeuft(false);
  };

  let inhalt;
  if (!token) {
    inhalt = (
      <>
        <h1>Link unvollständig</h1>
        <p>Bitte den Abmelde-Link vollständig aus der Mail öffnen (ganz unten in der Nachweis-Mail).</p>
      </>
    );
  } else if (!antwort) {
    inhalt = (
      <>
        <h1>Nachweis-Mails abbestellen</h1>
        <p>{text.frage}</p>
        <button type="button" className="kl-btn kl-btn-haupt" onClick={() => void senden(false)} disabled={laeuft}>
          {laeuft ? 'Einen Moment …' : 'Abbestellen'}
        </button>
      </>
    );
  } else if (antwort.status === 'abgemeldet') {
    inhalt = (
      <>
        <h1>Abbestellt</h1>
        <p>
          Sie bekommen keine Nachweis-Mails{vonBetrieb(antwort.betrieb)} mehr{antwort.email ? ` (an ${antwort.email})` : ''}. Die Nachweise selbst bleiben beim Betrieb
          gespeichert.
        </p>
        <button type="button" className="kl-btn" onClick={() => void senden(true)} disabled={laeuft}>
          {laeuft ? 'Einen Moment …' : 'Doch wieder anmelden'}
        </button>
      </>
    );
  } else if (antwort.status === 'aktiv') {
    inhalt = (
      <>
        <h1>Wieder angemeldet</h1>
        <p>
          Sie bekommen die Nachweis-Mails{vonBetrieb(antwort.betrieb)} wieder{text.wieder}
        </p>
      </>
    );
  } else if (antwort.status === 'gesperrt') {
    inhalt = (
      <>
        <h1>Keine Nachweis-Mails mehr</h1>
        <p>An diese Adresse gehen keine Nachweis-Mails{vonBetrieb(antwort.betrieb)} mehr. Bei Fragen wenden Sie sich bitte direkt an den Betrieb.</p>
      </>
    );
  } else if (antwort.status === 'ungueltig') {
    inhalt = (
      <>
        <h1>Dieser Link ist nicht gültig</h1>
        <p>Der Abmelde-Link ist unvollständig oder nicht mehr aktiv.</p>
      </>
    );
  } else {
    inhalt = (
      <>
        <h1>Gerade nicht möglich</h1>
        <p>Bitte versuchen Sie es in ein paar Minuten noch einmal.</p>
        <button type="button" className="kl-btn" onClick={() => setAntwort(null)}>
          Zurück
        </button>
      </>
    );
  }

  return (
    <div className="kl">
      <div className="kl-zustand" role="status" aria-live="polite">
        {inhalt}
      </div>
      <Fuss app={appId} />
    </div>
  );
}
