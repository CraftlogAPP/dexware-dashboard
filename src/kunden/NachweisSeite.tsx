// Öffentliche Nachweis-Seite des Kunden-Links: dashboard.dexware.app/nachweis#<Schlüssel> — ohne Konto, nur lesend.
// Zeigt die dokumentierten Einsätze EINES Objekts (Datum/Uhrzeit, Maßnahme, Streumittel, Wetterlage, „vor Ort per GPS
// bestätigt“, Fotos) für einen Zeitraum; „Als PDF speichern“ druckt genau diese Ansicht (Druck-CSS in nachweis.css).
// Datenschutz: keine Koordinaten, keine Notizen, Mitarbeiternamen nur, wenn der Betrieb sie eingeschaltet hat (Server).
// Sicherheit: Schlüssel nur hinter „#“, Seite mit noindex + no-referrer (auch als statische Seite, scripts/routen-seiten.mjs),
// Fotos als 15 Minuten gültige Links ohne Referrer. Ehrliche Texte: „Nachweis der dokumentierten Einsätze“.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CalendarDays, FileDown, ImageOff, MapPin, Snowflake, Thermometer, User } from 'lucide-react';
import { getApp } from '../apps/registry';
import { fmtDate, fmtDateTime, fmtTime, todayLocalISO } from '../lib/format';
import { pdfSaveHint } from '../lib/print';
import { isSafeImgSrc } from '../lib/imgSrc';
import { quelleFuer, weatherLabel, gritLabel } from '../winterdex/labels';
import { nachweisZone, zonenHinweis } from '../winterdex/nachweisZeit';
import {
  GPS_TEXT,
  DATENSCHUTZ_LINK,
  DEXWARE_LINK,
  IMPRESSUM_LINK,
  WINTERDEX_LINK,
  kennzahlen,
  ladeNachweis,
  massnahmeText,
  nachTagen,
  tagText,
  tagUeberschrift,
  tokenAusHash,
  zeitraumWahl,
  type NachweisAntwort,
  type NachweisDaten,
  type NachweisEinsatz,
  type ZeitraumWahl,
} from './nachweisDaten';
import './nachweis.css';

/** noindex + kein Referrer + eigener Titel, solange die Seite offen ist (auch wenn sie über 404.html kam). */
function useSeitenRahmen(titel: string) {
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
    return () => {
      html.classList.remove('kl-seite');
      metas.forEach((m) => m.remove());
      if (canonical) document.head.appendChild(canonical);
    };
  }, []);
  useEffect(() => {
    const vorher = document.title;
    document.title = titel;
    return () => {
      document.title = vorher;
    };
  }, [titel]);
}

function Fuss({ d }: { d?: NachweisDaten }) {
  const tz = nachweisZone(d?.betrieb.land);
  return (
    <footer className="kl-fuss">
      {d && (
        <>
          <p>
            <b>Nachweis der dokumentierten Einsätze.</b> Die Angaben stammen aus der Einsatz-Dokumentation von {d.betrieb.name}.
            Server-Eingang und den Abgleich des GPS-Stempels mit dem Objekt-Standort hält der Server beim Eingang fest; jeder
            Eintrag trägt einen Prüfcode und lässt sich danach nicht mehr ändern — stornierte Einträge bleiben gekennzeichnet
            sichtbar. Die Wetterlage wurde zum Einsatzzeitpunkt automatisch abgerufen.
            {' '}GPS-Koordinaten{d.link.namen === 'aus' || !d.link.namen ? ' und Namen der Mitarbeitenden' : ''} werden hier nicht gezeigt.
          </p>
          <p>
            {zonenHinweis(tz, d.betrieb.land, d.einsaetze.map((e) => Date.parse(e.beginn)))}
            {d.einsaetze.some((e) => e.wetter) ? ` · ${quelleFuer(d.einsaetze.map((e) => e.wetter))}` : ''}
          </p>
          <p>
            Stand: {fmtDateTime(d.stand, tz)}
            {d.link.gueltig_bis ? ` · Dieser Link ist gültig bis ${tagText(d.link.gueltig_bis)}.` : ''}
          </p>
        </>
      )}
      {/* Dezenter Hinweis für Auftraggeber: Adresse ausgeschrieben, damit sie auch im gedruckten PDF lesbar ist. */}
      <a className="kl-marke" href={WINTERDEX_LINK} target="_blank" rel="noopener noreferrer">
        <Snowflake aria-hidden />
        <span>
          Nachweis erstellt mit <b>WinterDex</b> – die App für den Winterdienst · winterdex.dexware.app
        </span>
      </a>
      <p className="kl-mehr">
        Weitere Apps für Objektbetreuung und Prüfpflichten:{' '}
        <a href={DEXWARE_LINK} target="_blank" rel="noopener noreferrer">
          dexware.app
        </a>
      </p>
      <p className="kl-recht">
        <a href={DATENSCHUTZ_LINK} target="_blank" rel="noopener noreferrer">
          Datenschutz
        </a>
        {' · '}
        <a href={IMPRESSUM_LINK} target="_blank" rel="noopener noreferrer">
          Impressum
        </a>
      </p>
    </footer>
  );
}

function Zustand({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <div className="kl">
      <div className="kl-zustand" role="status">
        <h1>{titel}</h1>
        {children}
      </div>
      <Fuss />
    </div>
  );
}

function Einsatz({ e, tz, onFoto }: { e: NachweisEinsatz; tz: string; onFoto: (u: string) => void }) {
  const wetter = e.wetter ? weatherLabel(e.wetter) : '—';
  const fotos = e.storniert ? [] : e.fotos.filter(isSafeImgSrc);
  const fehlen = e.storniert ? 0 : Math.max(0, e.fotos_gesamt - fotos.length);
  return (
    <article className={`kl-einsatz${e.storniert ? ' storniert' : ''}`}>
      <div className="kl-zeit">
        {fmtTime(e.beginn, tz).replace(' Uhr', '')}
        {/* über Mitternacht das Ende mit Datum (sonst „23:50–00:20“ wie rückwärts) */}
        {e.ende ? `–${fmtDate(e.ende, tz) !== fmtDate(e.beginn, tz) ? `${fmtDate(e.ende, tz)}, ` : ''}${fmtTime(e.ende, tz)}` : ' Uhr'}
      </div>
      <div>
        <div className="kl-massnahme">
          {massnahmeText(e.massnahme)}
          {e.streumittel ? <span className="kl-mittel"> · {gritLabel(e.streumittel, e.menge ?? null)}</span> : null}
        </div>
        {e.storniert ? (
          <div className="kl-storno">Storniert — vom Betrieb zurückgenommen, zählt nicht als Einsatz</div>
        ) : (
          <div className="kl-merkmale">
            <span className={`kl-merk${e.gps === 'vor_ort' ? ' ok' : ''}`}>
              <MapPin aria-hidden /> {GPS_TEXT[e.gps]}
            </span>
            {wetter !== '—' && (
              <span className="kl-merk">
                <Thermometer aria-hidden /> {wetter}
              </span>
            )}
            {e.mitarbeiter && (
              <span className="kl-merk">
                <User aria-hidden /> {e.mitarbeiter}
              </span>
            )}
            {e.nachgetragen && <span className="kl-merk warn">Nachgetragen</span>}
          </div>
        )}
        {fotos.length > 0 && (
          <div className="kl-fotos">
            {fotos.map((u, i) => (
              <button key={u} type="button" className="kl-foto" onClick={() => onFoto(u)} aria-label={`Foto ${i + 1} groß anzeigen`}>
                <img src={u} alt={`Foto ${i + 1} zum Einsatz`} loading="lazy" referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
        )}
        {fehlen > 0 && (
          <div className="kl-klein" style={{ marginTop: 6 }}>
            <ImageOff size={13} aria-hidden style={{ verticalAlign: '-2px' }} /> {fehlen} {fehlen === 1 ? 'weiteres Foto liegt' : 'weitere Fotos liegen'} beim Betrieb vor
          </div>
        )}
        {(e.pruefcode || e.eingang) && (
          <div className="kl-pruef">
            {e.pruefcode ? `Prüfcode ${e.pruefcode}` : ''}
            {e.pruefcode && e.eingang ? ' · ' : ''}
            {e.eingang ? `Server-Eingang ${fmtDateTime(e.eingang, tz)}` : ''}
          </div>
        )}
      </div>
    </article>
  );
}

function Daten({
  d,
  wahl,
  wahlId,
  setWahl,
  laedt,
  drucken,
}: {
  d: NachweisDaten;
  wahl: ZeitraumWahl[];
  wahlId: ZeitraumWahl['id'];
  setWahl: (w: ZeitraumWahl, von?: string, bis?: string) => void;
  laedt: boolean;
  drucken: () => void;
}) {
  const tz = nachweisZone(d.betrieb.land);
  const tage = useMemo(() => nachTagen(d.einsaetze, tz), [d.einsaetze, tz]);
  const k = useMemo(() => kennzahlen(d.einsaetze, tz), [d.einsaetze, tz]);
  const [gross, setGross] = useState<string | null>(null);
  const [eigenVon, setEigenVon] = useState(d.zeitraum.von);
  const [eigenBis, setEigenBis] = useState(d.zeitraum.bis);
  useEffect(() => {
    if (!gross) return;
    const zu = (ev: KeyboardEvent) => ev.key === 'Escape' && setGross(null);
    window.addEventListener('keydown', zu);
    return () => window.removeEventListener('keydown', zu);
  }, [gross]);
  const farbe = d.betrieb.farbe ? ({ '--kl-farbe': d.betrieb.farbe } as CSSProperties) : undefined;
  return (
    <div className="kl" style={farbe}>
      <header className="kl-kopf">
        <div className="kl-kopf-zeile">
          {d.betrieb.logo && isSafeImgSrc(d.betrieb.logo) ? (
            <img className="kl-logo" src={d.betrieb.logo} alt="" />
          ) : (
            <div className="kl-logo kl-logo-leer" aria-hidden>
              {(d.betrieb.name.trim()[0] ?? 'W').toUpperCase()}
            </div>
          )}
          <div>
            <div className="kl-betrieb">{d.betrieb.name}</div>
            {d.betrieb.adresse && <div className="kl-klein">{d.betrieb.adresse}</div>}
          </div>
        </div>
        <h1>Winterdienst-Nachweis</h1>
        <div className="kl-objekt">
          <b>{d.objekt.name}</b>
          {d.objekt.adresse ? <span> · {d.objekt.adresse}</span> : null}
        </div>
        {d.objekt.flaechen && <div className="kl-klein">Flächen: {d.objekt.flaechen}</div>}
      </header>

      <div className="kl-leiste">
        <div className="kl-chips" role="radiogroup" aria-label="Zeitraum">
          {wahl.map((w) => (
            <button
              key={w.id}
              type="button"
              role="radio"
              aria-checked={w.id === wahlId}
              className="kl-chip"
              disabled={laedt}
              onClick={() => (w.id === 'eigen' ? setWahl(w, eigenVon, eigenBis) : setWahl(w))}
            >
              {w.label}
            </button>
          ))}
        </div>
        <button type="button" className="kl-btn kl-btn-haupt" onClick={drucken} disabled={laedt}>
          <FileDown aria-hidden /> Als PDF speichern
        </button>
        {wahlId === 'eigen' && (
          <form
            className="kl-eigen"
            onSubmit={(ev) => {
              ev.preventDefault();
              setWahl(wahl.find((w) => w.id === 'eigen')!, eigenVon, eigenBis);
            }}
          >
            <CalendarDays size={18} aria-hidden />
            <label className="kl-klein">
              von <input type="date" value={eigenVon} max={eigenBis} onChange={(ev) => setEigenVon(ev.target.value)} required />
            </label>
            <label className="kl-klein">
              bis <input type="date" value={eigenBis} min={eigenVon} onChange={(ev) => setEigenBis(ev.target.value)} required />
            </label>
            <button type="submit" className="kl-btn" disabled={laedt}>
              Anzeigen
            </button>
          </form>
        )}
      </div>
      <p className="kl-druckhinweis">{pdfSaveHint()}</p>

      <div className="kl-zahlen">
        <div className="kl-zahl">
          <b>{k.einsaetze}</b>
          <span>{k.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}</span>
        </div>
        <div className="kl-zahl">
          <b>{k.tage}</b>
          <span>{k.tage === 1 ? 'Tag mit Einsatz' : 'Tage mit Einsatz'}</span>
        </div>
        <div className="kl-zahl">
          <b>
            {k.vorOrt} von {k.einsaetze}
          </b>
          <span>vor Ort per GPS bestätigt</span>
        </div>
        <div className="kl-zahl">
          <b>{k.letzter ? `${fmtDate(k.letzter, tz).slice(0, 6)}, ${fmtTime(k.letzter, tz)}` : '—'}</b>
          <span>letzter Einsatz</span>
        </div>
      </div>
      <div className="kl-zeitraum">
        Zeitraum: {tagText(d.zeitraum.von)} – {tagText(d.zeitraum.bis)}
        {k.storniert > 0 ? ` · zzgl. ${k.storniert} ${k.storniert === 1 ? 'stornierter Eintrag' : 'stornierte Einträge'} (gekennzeichnet)` : ''}
        {laedt ? ' · wird geladen …' : ''}
      </div>
      {d.gekuerzt && <div className="kl-hinweis">Gezeigt werden die neuesten 1.000 Einsätze dieses Zeitraums — für ältere bitte einen kürzeren Zeitraum wählen.</div>}
      {d.fotos_gekuerzt && <div className="kl-hinweis">Fotos älterer Einsätze dieses Zeitraums sind hier nicht enthalten (höchstens 300 Fotos je Abruf) — bitte einen kürzeren Zeitraum wählen.</div>}

      {tage.length === 0 ? (
        <div className="kl-leer">Im gewählten Zeitraum sind keine Einsätze dokumentiert.</div>
      ) : (
        tage.map((t) => (
          <section key={t.tag} className="kl-tag">
            <h2>{tagUeberschrift(t.tag)}</h2>
            {t.einsaetze.map((e) => (
              <Einsatz key={e.id} e={e} tz={tz} onFoto={setGross} />
            ))}
          </section>
        ))
      )}

      <Fuss d={d} />
      {gross && (
        <div className="kl-gross" role="dialog" aria-label="Foto" onClick={() => setGross(null)}>
          <img src={gross} alt="Foto zum Einsatz" referrerPolicy="no-referrer" />
        </div>
      )}
    </div>
  );
}

/** Beispieldaten für die Vorschau (nur Dev-Server): /nachweis?demo=ok|leer|ruht|ungueltig|gedrosselt|fehler */
const demoLaden = import.meta.env.DEV ? () => import('./nachweisDemo') : null;

export default function NachweisSeite() {
  const token = useMemo(() => tokenAusHash(window.location.hash), []);
  const demo = demoLaden ? new URLSearchParams(window.location.search).get('demo') : null;
  const wahl = useMemo(() => zeitraumWahl(todayLocalISO()), []);
  const [wahlId, setWahlId] = useState<ZeitraumWahl['id']>('saison');
  const [antwort, setAntwort] = useState<NachweisAntwort | null>(null);
  const [laedt, setLaedt] = useState(true);
  const geladenAm = useRef(0);
  const zeitraum = useRef<{ von: string | null; bis: string | null }>({ von: wahl[0].von, bis: wahl[0].bis });
  const app = getApp('winterdex');

  const laden = useCallback(
    async (von: string | null, bis: string | null): Promise<NachweisAntwort> => {
      setLaedt(true);
      zeitraum.current = { von, bis };
      let a: NachweisAntwort;
      if (demo && demoLaden) a = (await demoLaden()).demoAntwort(demo, von, bis);
      else if (!token) a = { status: 'kein_link' };
      else if (!app?.supabase) a = { status: 'fehler' };
      else a = await ladeNachweis({ supabaseUrl: app.supabase.url, anonKey: app.supabase.anonKey, token, von, bis });
      // Bei einem Zeitraum-Wechsel nicht die ganze Seite gegen eine Meldung tauschen, wenn nur das Nachladen scheitert
      setAntwort((alt) => (alt?.status === 'ok' && a.status === 'fehler' ? alt : a));
      geladenAm.current = Date.now();
      setLaedt(false);
      return a;
    },
    [app, demo, token],
  );

  useEffect(() => {
    void laden(wahl[0].von, wahl[0].bis);
  }, [laden, wahl]);

  // Anderer Link in derselben Seite (z. B. zweite Nachricht geöffnet) → neu laden
  useEffect(() => {
    const neu = () => window.location.reload();
    window.addEventListener('hashchange', neu);
    return () => window.removeEventListener('hashchange', neu);
  }, []);

  const d = antwort?.status === 'ok' ? antwort : undefined;
  useSeitenRahmen(d ? `Winterdienst-Nachweis – ${d.objekt.name}` : 'Winterdienst-Nachweis');

  const setWahl = (w: ZeitraumWahl, von?: string, bis?: string) => {
    setWahlId(w.id);
    if (w.id === 'eigen') {
      if (von && bis) void laden(von <= bis ? von : bis, von <= bis ? bis : von);
      return;
    }
    void laden(w.von, w.bis);
  };

  // Fotos sind 15 Minuten abrufbar — vor dem Drucken frisch laden, wenn die Seite schon länger offen ist
  const drucken = async () => {
    if (Date.now() - geladenAm.current > 10 * 60 * 1000) {
      const a = await laden(zeitraum.current.von, zeitraum.current.bis);
      if (a.status !== 'ok') return;
      await new Promise((r) => setTimeout(r, 900));
    }
    window.print();
  };

  if (!antwort) {
    return (
      <div className="kl">
        <div className="kl-laden" role="status">
          Nachweise werden geladen …
        </div>
      </div>
    );
  }
  switch (antwort.status) {
    case 'ok':
      return <Daten d={antwort} wahl={wahl} wahlId={wahlId} setWahl={setWahl} laedt={laedt} drucken={() => void drucken()} />;
    case 'ruht':
      return (
        <Zustand titel="Nachweise ruhen derzeit">
          <p>
            Die Online-Nachweise für <b>{antwort.objekt.name || 'dieses Objekt'}</b> sind im Moment nicht freigeschaltet.
          </p>
          <p>Bitte wenden Sie sich für Nachweise direkt an {antwort.betrieb.name || 'Ihren Winterdienst-Betrieb'}.</p>
        </Zustand>
      );
    case 'ungueltig':
      return (
        <Zustand titel="Dieser Link ist nicht gültig">
          <p>Der Link wurde möglicherweise vom Winterdienst-Betrieb zurückgezogen, ist abgelaufen oder unvollständig kopiert.</p>
          <p>Bitte fragen Sie beim Betrieb nach einem aktuellen Link.</p>
        </Zustand>
      );
    case 'kein_link':
      return (
        <Zustand titel="Link unvollständig">
          <p>Bitte öffnen Sie den vollständigen Link aus der Nachricht Ihres Winterdienst-Betriebs — er endet mit einer langen Zeichenfolge nach „#“.</p>
        </Zustand>
      );
    case 'gedrosselt':
      return (
        <Zustand titel="Bitte kurz warten">
          <p>Von diesem Anschluss kamen sehr viele Abrufe in kurzer Zeit. Bitte versuchen Sie es in etwa {Math.max(1, Math.round(antwort.warten_s / 60))} Minuten erneut.</p>
        </Zustand>
      );
    default:
      return (
        <Zustand titel="Gerade nicht erreichbar">
          <p>Die Nachweise können im Moment nicht geladen werden. Bitte versuchen Sie es in einigen Minuten erneut.</p>
          <button type="button" className="kl-btn" onClick={() => void laden(zeitraum.current.von, zeitraum.current.bis)}>
            Erneut versuchen
          </button>
        </Zustand>
      );
  }
}
