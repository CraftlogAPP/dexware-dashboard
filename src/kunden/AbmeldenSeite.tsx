// Abmelde-Seite der Nachweis-Mails (Auftraggeber-Bericht): dashboard.dexware.app/abmelden#<Schlüssel> (WinterDex) bzw.
// #o=<Schlüssel> (ObjektDex, 19.12.2026: Projekt, Texte abm.od.* und Rechtstexte von objektdex.dexware.app) — ohne
// Konto. Abgemeldet wird erst mit dem Knopf (nicht beim Öffnen: Link-Prüfer öffnen Links). Danach „Doch wieder anmelden“.
// Schlicht im Look der Nachweis-Seite (nachweis.css), noindex + no-referrer (auch als statische Seite abmelden.html).
// Daten + Abruf: abmeldenDaten.ts. Die Seite nennt den Betrieb und die Adresse nur maskiert („v…@firma.at“).
// Sprache (16.12.2026): /abmelden?l=<code>#<Schlüssel> mit einer der 14 Sprachen (de, en, fr, it, nl, fi, sv, nb, da, pl, hu,
// cs, ro, bg); ohne „?l=“ (oder unbekannter Code) Deutsch wie bisher. Der Schlüssel steht weiter nur hinter „#“; der Teil
// hinter „?“ trägt nur die Sprache. Texte in kundenTexte.ts und texte/<code>.ts (Deutsch Zeichen für Zeichen gleich).

import { useEffect, useMemo, useState } from 'react';
import { getApp } from '../apps/registry';
import { DATENSCHUTZ_LINK, datenschutzBerichtLink, impressumLink } from './nachweisDaten';
import { abmeldenSenden, abmeldenZiel, objektdexRechtsUrl, type AbmeldenAntwort, type AbmeldenApp } from './abmeldenDaten';
import { spracheAusLink } from './kundenSprache';
import { texteIn, type Sprache } from './kundenTexte';
import './nachweis.css';

export const DATENSCHUTZ_BERICHT_LINK = DATENSCHUTZ_LINK.replace(/#.*$/, '#auftraggeber-bericht');

function useSeitenRahmen(sprache: Sprache, titel: string) {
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
    document.title = titel;
    // Sprache der Seite (lang) — Deutsch: unverändert
    const langVorher = html.getAttribute('lang');
    if (langVorher !== sprache) html.setAttribute('lang', sprache);
    return () => {
      html.classList.remove('kl-seite');
      metas.forEach((m) => m.remove());
      if (canonical) document.head.appendChild(canonical);
      document.title = vorher;
      if (langVorher !== sprache) {
        if (langVorher === null) html.removeAttribute('lang');
        else html.setAttribute('lang', langVorher);
      }
    };
  }, [sprache, titel]);
}

function Fuss({ t, sprache, app }: { t: ReturnType<typeof texteIn>; sprache: Sprache; app: AbmeldenApp }) {
  const od = app === 'objektdex';
  return (
    <footer className="kl-fuss">
      <p>{t(od ? 'abm.od.fuss' : 'abm.fuss')}</p>
      <p className="kl-recht">
        <a href={od ? objektdexRechtsUrl('datenschutz', sprache, 'auftraggeber-bericht') : datenschutzBerichtLink(sprache)} target="_blank" rel="noopener noreferrer">
          {t('fuss.datenschutz')}
        </a>
        {' · '}
        <a href={od ? objektdexRechtsUrl('impressum', sprache) : impressumLink(sprache)} target="_blank" rel="noopener noreferrer">
          {t('fuss.impressum')}
        </a>
      </p>
    </footer>
  );
}

export default function AbmeldenSeite() {
  // Sprache nur aus „?l=“ (die Mail baut den Link mit der Berichtssprache des Betriebs), ohne Angabe Deutsch
  const sprache: Sprache = useMemo(() => spracheAusLink(window.location.search) ?? 'de', []);
  const t = useMemo(() => texteIn(sprache), [sprache]);
  const vonBetrieb = (b: string) => (b ? t('abm.vonBetrieb', { betrieb: b }) : '');
  useSeitenRahmen(sprache, t('abm.seitenTitel'));
  const ziel = useMemo(() => abmeldenZiel(window.location.hash), []);
  const token = ziel?.token ?? null;
  // ohne gültigen Anhang: WinterDex wie bisher
  const appId: AbmeldenApp = ziel?.app ?? 'winterdex';
  const od = appId === 'objektdex';
  const app = getApp(appId);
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
        <h1>{t('abm.keinLink.titel')}</h1>
        <p>{t('abm.keinLink.text')}</p>
      </>
    );
  } else if (!antwort) {
    inhalt = (
      <>
        <h1>{t('abm.start.titel')}</h1>
        <p>{t(od ? 'abm.od.start.text' : 'abm.start.text')}</p>
        <button type="button" className="kl-btn kl-btn-haupt" onClick={() => void senden(false)} disabled={laeuft}>
          {laeuft ? t('abm.moment') : t('abm.knopf')}
        </button>
      </>
    );
  } else if (antwort.status === 'abgemeldet') {
    inhalt = (
      <>
        <h1>{t('abm.ab.titel')}</h1>
        <p>
          {t('abm.ab.text', {
            vonBetrieb: vonBetrieb(antwort.betrieb),
            anAdresse: antwort.email ? t('abm.anAdresse', { email: antwort.email }) : '',
          })}
        </p>
        <button type="button" className="kl-btn" onClick={() => void senden(true)} disabled={laeuft}>
          {laeuft ? t('abm.moment') : t('abm.wieder')}
        </button>
      </>
    );
  } else if (antwort.status === 'aktiv') {
    inhalt = (
      <>
        <h1>{t('abm.aktiv.titel')}</h1>
        <p>{t(od ? 'abm.od.aktiv.text' : 'abm.aktiv.text', { vonBetrieb: vonBetrieb(antwort.betrieb) })}</p>
      </>
    );
  } else if (antwort.status === 'gesperrt') {
    inhalt = (
      <>
        <h1>{t('abm.gesperrt.titel')}</h1>
        <p>{t('abm.gesperrt.text', { vonBetrieb: vonBetrieb(antwort.betrieb) })}</p>
      </>
    );
  } else if (antwort.status === 'ungueltig') {
    inhalt = (
      <>
        <h1>{t('abm.ungueltig.titel')}</h1>
        <p>{t('abm.ungueltig.text')}</p>
      </>
    );
  } else {
    inhalt = (
      <>
        <h1>{t('abm.fehler.titel')}</h1>
        <p>{t('abm.fehler.text')}</p>
        <button type="button" className="kl-btn" onClick={() => setAntwort(null)}>
          {t('abm.zurueck')}
        </button>
      </>
    );
  }

  return (
    <div className="kl">
      <div className="kl-zustand" role="status" aria-live="polite">
        {inhalt}
      </div>
      <Fuss t={t} sprache={sprache} app={appId} />
    </div>
  );
}
