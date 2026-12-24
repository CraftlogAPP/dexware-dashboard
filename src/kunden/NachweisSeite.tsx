// Öffentliche Nachweis-Seite des Kunden-Links: dashboard.dexware.app/nachweis#<Schlüssel> — ohne Konto, nur lesend.
// Zeigt die dokumentierten Einsätze EINES Objekts (Datum/Uhrzeit, Maßnahme, Streumittel, Wetterlage, „vor Ort per GPS
// bestätigt“, Fotos) für einen Zeitraum; „Als PDF speichern“ druckt genau diese Ansicht (Druck-CSS in nachweis.css).
// Datenschutz: keine Koordinaten, keine Notizen, Mitarbeiternamen nur, wenn der Betrieb sie eingeschaltet hat (Server).
// Sicherheit: Schlüssel nur hinter „#“, Seite mit noindex + no-referrer (auch als statische Seite, scripts/routen-seiten.mjs),
// Fotos als 15 Minuten gültige Links ohne Referrer. Ehrliche Texte: „Nachweis der dokumentierten Einsätze“.
// Sprache (16.12.2026): 14 Sprachen nach Berichtssprache/Land des Betriebs, „?l=<code>“ im Link erzwingt; Zeiten in der
// Zeitzone des Betriebs (kundenSprache.ts). Texte in kundenTexte.ts und texte/<code>.ts — Deutsch Zeichen für Zeichen wie
// bisher. Beschriftungen neben einer Zahl über f.tNebenZahl (Mehrzahl-Formen wie im Polnischen: 2 zlecenia, 5 zleceń).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CalendarDays, FileDown, ImageOff, MapPin, Snowflake, Thermometer, User } from 'lucide-react';
import { getApp } from '../apps/registry';
import { todayLocalISO } from '../lib/format';
import { pdfSaveHint } from '../lib/print';
import { isIOS } from '../lib/pwa';
import { isSafeImgSrc } from '../lib/imgSrc';
import { nachweisZone } from '../winterdex/nachweisZeit';
import { kundenFormat, kundenSprache, kundenZone, type KundenFormat, type Sprache } from './kundenSprache';
import { dexwareHinweisZeigen } from './dexwareHinweis';
import {
  DEXWARE_LINK,
  datenschutzLink,
  impressumLink,
  kennzahlen,
  ladeNachweis,
  nachTagen,
  tokenAusHash,
  winterdexLink,
  zeitraumWahl,
  type NachweisAntwort,
  type NachweisDaten,
  type NachweisEinsatz,
  type ZeitraumWahl,
} from './nachweisDaten';
import { nachAbruf, standAnfang, type Anfrage, type NachweisStand } from './nachweisStand';
import './nachweis.css';

/** noindex + kein Referrer + eigener Titel + Sprache (lang), solange die Seite offen ist (auch wenn sie über 404.html kam). */
function useSeitenRahmen(titel: string, sprache: Sprache) {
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
  useEffect(() => {
    const html = document.documentElement;
    const vorher = html.getAttribute('lang');
    if (vorher === sprache) return;
    html.setAttribute('lang', sprache);
    return () => {
      if (vorher === null) html.removeAttribute('lang');
      else html.setAttribute('lang', vorher);
    };
  }, [sprache]);
}

/** Text mit einem fett gedruckten Platzhalter („… für <b>{{objekt}}</b> …“). */
function mitFett(vorlage: string, platzhalter: string, fett: ReactNode): ReactNode {
  const marke = `{{${platzhalter}}}`;
  const i = vorlage.indexOf(marke);
  if (i < 0) return vorlage;
  return (
    <>
      {vorlage.slice(0, i)}
      <b>{fett}</b>
      {vorlage.slice(i + marke.length)}
    </>
  );
}

/** Hinweis zum Speichern als PDF: Deutsch wie bisher (pdfSaveHint), sonst dieselbe Unterscheidung übersetzt. */
function pdfHinweis(f: KundenFormat): string {
  if (f.sprache === 'de') return pdfSaveHint();
  if (isIOS()) return f.t('pdf.ios');
  if (/Android/i.test(navigator.userAgent)) return f.t('pdf.android');
  return f.t('pdf.sonst');
}

function Fuss({ d, f }: { d?: NachweisDaten; f: KundenFormat }) {
  return (
    <footer className="kl-fuss">
      {d && (
        <>
          <p>
            <b>{f.t('fuss.titel')}</b> {f.t('fuss.text', { betrieb: d.betrieb.name })}{' '}
            {f.t(d.link.namen === 'aus' || !d.link.namen ? 'fuss.ohneGpsNamen' : 'fuss.ohneGps')}
          </p>
          <p>
            {f.zonenHinweis(d.betrieb.land, d.einsaetze.map((e) => Date.parse(e.beginn)))}
            {d.einsaetze.some((e) => e.wetter) ? ` · ${f.quelle(d.einsaetze.map((e) => e.wetter))}` : ''}
          </p>
          <p>
            {f.t('fuss.stand', { zeit: f.datumZeit(d.stand) })}
            {d.link.gueltig_bis ? ` · ${f.t('fuss.gueltigBis', { tag: f.tag(d.link.gueltig_bis) })}` : ''}
          </p>
        </>
      )}
      {/* Dezenter Hinweis für Auftraggeber: Adresse ausgeschrieben, damit sie auch im gedruckten PDF lesbar ist. */}
      <a className="kl-marke" href={winterdexLink(f.sprache)} target="_blank" rel="noopener noreferrer">
        <Snowflake aria-hidden />
        <span>{mitFett(f.t('fuss.marke'), 'winterdex', 'WinterDex')}</span>
      </a>
      {dexwareHinweisZeigen(f.sprache, d?.betrieb.land) && (
        <p className="kl-mehr">
          {f.t('fuss.mehr')}{' '}
          <a href={DEXWARE_LINK} target="_blank" rel="noopener noreferrer">
            dexware.app
          </a>
        </p>
      )}
      <p className="kl-recht">
        <a href={datenschutzLink(f.sprache)} target="_blank" rel="noopener noreferrer">
          {f.t('fuss.datenschutz')}
        </a>
        {' · '}
        <a href={impressumLink(f.sprache)} target="_blank" rel="noopener noreferrer">
          {f.t('fuss.impressum')}
        </a>
      </p>
    </footer>
  );
}

function Zustand({ titel, f, children }: { titel: string; f: KundenFormat; children: ReactNode }) {
  return (
    <div className="kl">
      <div className="kl-zustand" role="status">
        <h1>{titel}</h1>
        {children}
      </div>
      <Fuss f={f} />
    </div>
  );
}

function Einsatz({ e, f, onFoto }: { e: NachweisEinsatz; f: KundenFormat; onFoto: (u: string) => void }) {
  const wetter = e.wetter ? f.wetter(e.wetter) : '—';
  const fotos = e.storniert ? [] : e.fotos.filter(isSafeImgSrc);
  const fehlen = e.storniert ? 0 : Math.max(0, e.fotos_gesamt - fotos.length);
  return (
    <article className={`kl-einsatz${e.storniert ? ' storniert' : ''}`}>
      {/* über Mitternacht das Ende mit Datum (sonst „23:50–00:20“ wie rückwärts) — kundenSprache.ts spanne */}
      <div className="kl-zeit">{f.spanne(e.beginn, e.ende)}</div>
      <div>
        <div className="kl-massnahme">
          {f.massnahme(e.massnahme)}
          {e.streumittel ? <span className="kl-mittel"> · {f.streumittel(e.streumittel, e.menge ?? null)}</span> : null}
        </div>
        {e.storniert ? (
          <div className="kl-storno">{f.t('einsatz.storniert')}</div>
        ) : (
          <div className="kl-merkmale">
            <span className={`kl-merk${e.gps === 'vor_ort' ? ' ok' : ''}`}>
              <MapPin aria-hidden /> {f.gps(e.gps)}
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
            {e.nachgetragen && <span className="kl-merk warn">{f.t('einsatz.nachgetragen')}</span>}
          </div>
        )}
        {fotos.length > 0 && (
          <div className="kl-fotos">
            {fotos.map((u, i) => (
              <button key={u} type="button" className="kl-foto" onClick={() => onFoto(u)} aria-label={f.t('einsatz.fotoAria', { n: i + 1 })}>
                <img src={u} alt={f.t('einsatz.fotoAlt', { n: i + 1 })} loading="lazy" referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
        )}
        {fehlen > 0 && (
          <div className="kl-klein" style={{ marginTop: 6 }}>
            <ImageOff size={13} aria-hidden style={{ verticalAlign: '-2px' }} /> {f.t(fehlen === 1 ? 'einsatz.weitereFoto1' : 'einsatz.weitereFotoN', { n: fehlen })}
          </div>
        )}
        {(e.pruefcode || e.eingang) && (
          <div className="kl-pruef">
            {e.pruefcode ? f.t('einsatz.pruefcode', { code: e.pruefcode }) : ''}
            {e.pruefcode && e.eingang ? ' · ' : ''}
            {e.eingang ? f.t('einsatz.eingang', { zeit: f.datumZeit(e.eingang) }) : ''}
          </div>
        )}
      </div>
    </article>
  );
}

function Daten({
  d,
  f,
  heute,
  wahl,
  wahlId,
  setWahl,
  laedt,
  drucken,
  nochmal,
}: {
  d: NachweisDaten;
  f: KundenFormat;
  heute: string;
  wahl: ZeitraumWahl[];
  wahlId: ZeitraumWahl['id'];
  setWahl: (w: ZeitraumWahl, von?: string, bis?: string) => void;
  laedt: boolean;
  drucken: () => void;
  /** der letzte Abruf ist gescheitert: noch einmal versuchen; null = der Nachweis unten ist der gewählte */
  nochmal: (() => void) | null;
}) {
  const tz = f.zone;
  const tage = useMemo(() => nachTagen(d.einsaetze, tz), [d.einsaetze, tz]);
  const wahlText = useMemo(() => new Map(f.zeitraumWahl(heute).map((w) => [w.id, w.label])), [f, heute]);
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
        <h1>{f.t('nachweis.titel')}</h1>
        <div className="kl-objekt">
          <b>{d.objekt.name}</b>
          {d.objekt.adresse ? <span> · {d.objekt.adresse}</span> : null}
        </div>
        {d.objekt.flaechen && <div className="kl-klein">{f.t('nachweis.flaechen', { flaechen: d.objekt.flaechen })}</div>}
      </header>

      <div className="kl-leiste">
        <div className="kl-chips" role="radiogroup" aria-label={f.t('nachweis.zeitraumAria')}>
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
              {wahlText.get(w.id) ?? w.label}
            </button>
          ))}
        </div>
        <button type="button" className="kl-btn kl-btn-haupt" onClick={drucken} disabled={laedt}>
          <FileDown aria-hidden /> {f.t('nachweis.pdf')}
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
              {f.t('nachweis.von')} <input type="date" value={eigenVon} max={eigenBis} onChange={(ev) => setEigenVon(ev.target.value)} required />
            </label>
            <label className="kl-klein">
              {f.t('nachweis.bis')} <input type="date" value={eigenBis} min={eigenVon} onChange={(ev) => setEigenBis(ev.target.value)} required />
            </label>
            <button type="submit" className="kl-btn" disabled={laedt}>
              {f.t('nachweis.anzeigen')}
            </button>
          </form>
        )}
      </div>
      <p className="kl-druckhinweis">{pdfHinweis(f)}</p>
      {nochmal && (
        <div className="kl-hinweis kl-nicht-druck" role="alert">
          <b>{f.t('fehler.titel')}</b> {f.t('fehler.text')}{' '}
          <button type="button" className="kl-btn" onClick={nochmal} disabled={laedt}>
            {f.t('fehler.knopf')}
          </button>
        </div>
      )}

      <div className="kl-zahlen">
        <div className="kl-zahl">
          <b>{k.einsaetze}</b>
          <span>{f.tNebenZahl(k.einsaetze === 1 ? 'nachweis.zahl.einsatz' : 'nachweis.zahl.einsaetze', k.einsaetze)}</span>
        </div>
        <div className="kl-zahl">
          <b>{k.tage}</b>
          <span>{f.tNebenZahl(k.tage === 1 ? 'nachweis.zahl.tag' : 'nachweis.zahl.tage', k.tage)}</span>
        </div>
        <div className="kl-zahl">
          <b>{f.t('nachweis.zahl.vonGesamt', { n: k.vorOrt, gesamt: k.einsaetze })}</b>
          <span>{f.t('nachweis.zahl.vorOrt')}</span>
        </div>
        <div className="kl-zahl">
          <b>{k.letzter ? f.letzter(k.letzter) : '—'}</b>
          <span>{f.t('nachweis.zahl.letzter')}</span>
        </div>
      </div>
      <div className="kl-zeitraum">
        {f.t('nachweis.zeitraum', { von: f.tag(d.zeitraum.von), bis: f.tag(d.zeitraum.bis) })}
        {k.storniert > 0 ? ` · ${f.t(k.storniert === 1 ? 'nachweis.zeitraum.storniert1' : 'nachweis.zeitraum.storniertN', { n: k.storniert })}` : ''}
        {laedt ? ` · ${f.t('nachweis.zeitraum.laedt')}` : ''}
      </div>
      {d.gekuerzt && <div className="kl-hinweis">{f.t('nachweis.gekuerzt')}</div>}
      {d.fotos_gekuerzt && <div className="kl-hinweis">{f.t('nachweis.fotosGekuerzt')}</div>}

      {tage.length === 0 ? (
        <div className="kl-leer">{f.t('nachweis.leer')}</div>
      ) : (
        tage.map((t) => (
          <section key={t.tag} className="kl-tag">
            <h2>{f.tagUeberschrift(t.tag)}</h2>
            {t.einsaetze.map((e) => (
              <Einsatz key={e.id} e={e} f={f} onFoto={setGross} />
            ))}
          </section>
        ))
      )}

      <Fuss d={d} f={f} />
      {gross && (
        <div className="kl-gross" role="dialog" aria-label={f.t('nachweis.fotoDialog')} onClick={() => setGross(null)}>
          <img src={gross} alt={f.t('nachweis.fotoGross')} referrerPolicy="no-referrer" />
        </div>
      )}
    </div>
  );
}

function wartenText(f: KundenFormat, wartenS: number): string {
  const n = Math.max(1, Math.round(wartenS / 60));
  return f.t(n === 1 ? 'gedrosselt.text1' : 'gedrosselt.textN', { n });
}

/** Beispieldaten für die Vorschau (nur Dev-Server): /nachweis?demo=ok|leer|ruht|ungueltig|gedrosselt|fehler */
const demoLaden = import.meta.env.DEV ? () => import('./nachweisDemo') : null;

export default function NachweisSeite() {
  const token = useMemo(() => tokenAusHash(window.location.hash), []);
  const demo = demoLaden ? new URLSearchParams(window.location.search).get('demo') : null;
  const heute = useMemo(() => todayLocalISO(), []);
  const wahl = useMemo(() => zeitraumWahl(heute), [heute]);
  // „?l=<code>“ (Sprache aus dem Link, eine der 14) — der Schlüssel steht weiter nur hinter „#“
  const suche = useMemo(() => window.location.search, []);
  const [stand, setStand] = useState<NachweisStand>(() => standAnfang(wahl[0]));
  // die angetippte Auswahl; nach dem Abruf gilt wieder die, deren Nachweis wirklich zu sehen ist (nachweisStand.ts)
  const [wahlId, setWahlId] = useState<ZeitraumWahl['id']>(wahl[0].id);
  const [laedt, setLaedt] = useState(true);
  const geladenAm = useRef(0);
  const standRef = useRef(stand);
  const antwort = stand.antwort;
  const app = getApp('winterdex');

  const laden = useCallback(
    async (anfrage: Anfrage): Promise<NachweisAntwort> => {
      const { von, bis } = anfrage;
      setLaedt(true);
      setWahlId(anfrage.id);
      let a: NachweisAntwort;
      if (demo && demoLaden) a = (await demoLaden()).demoAntwort(demo, von, bis);
      else if (!token) a = { status: 'kein_link' };
      else if (!app?.supabase) a = { status: 'fehler' };
      else a = await ladeNachweis({ supabaseUrl: app.supabase.url, anonKey: app.supabase.anonKey, token, von, bis });
      // Bei einem Zeitraum-Wechsel nicht die ganze Seite gegen eine Meldung tauschen, wenn nur das Nachladen scheitert:
      // der bisherige Nachweis bleibt unter SEINER Auswahl stehen, darüber ein Hinweis
      const neu = nachAbruf(standRef.current, anfrage, a);
      standRef.current = neu;
      setStand(neu);
      setWahlId(neu.gezeigt.id);
      if (a.status !== 'fehler') geladenAm.current = Date.now();
      setLaedt(false);
      return a;
    },
    [app, demo, token],
  );

  useEffect(() => {
    void laden(wahl[0]);
  }, [laden, wahl]);

  // Anderer Link in derselben Seite (z. B. zweite Nachricht geöffnet) → neu laden
  useEffect(() => {
    const neu = () => window.location.reload();
    window.addEventListener('hashchange', neu);
    return () => window.removeEventListener('hashchange', neu);
  }, []);

  const d = antwort?.status === 'ok' ? antwort : undefined;
  const betrieb = antwort?.status === 'ok' || antwort?.status === 'ruht' ? antwort.betrieb : undefined;
  const sprache = kundenSprache(betrieb, suche);
  const tz = d ? kundenZone(d.betrieb) : nachweisZone(undefined);
  const land = betrieb?.land;
  const f = useMemo(() => kundenFormat(sprache, land, tz), [sprache, land, tz]);
  useSeitenRahmen(d ? f.t('nachweis.titelObjekt', { objekt: d.objekt.name }) : f.t('nachweis.titel'), sprache);

  const setWahl = (w: ZeitraumWahl, von?: string, bis?: string) => {
    if (w.id === 'eigen') {
      if (von && bis) void laden({ id: w.id, von: von <= bis ? von : bis, bis: von <= bis ? bis : von });
      else setWahlId(w.id); // erst die Tage wählen
      return;
    }
    void laden(w);
  };

  // Fotos sind 15 Minuten abrufbar — vor dem Drucken frisch laden, wenn die Seite schon länger offen ist
  const drucken = async () => {
    if (Date.now() - geladenAm.current > 10 * 60 * 1000) {
      const a = await laden(standRef.current.gezeigt);
      if (a.status !== 'ok') return; // der Hinweis über dem Nachweis bzw. die Meldung sagt, warum nichts passiert
      await new Promise((r) => setTimeout(r, 900));
    }
    window.print();
  };

  if (!antwort) {
    return (
      <div className="kl">
        <div className="kl-laden" role="status">
          {f.t('nachweis.laden')}
        </div>
      </div>
    );
  }
  switch (antwort.status) {
    case 'ok':
      return <Daten d={antwort} f={f} heute={heute} wahl={wahl} wahlId={wahlId} setWahl={setWahl} laedt={laedt} drucken={() => void drucken()} nochmal={stand.offen ? () => void laden(stand.offen!) : null} />;
    case 'ruht':
      return (
        <Zustand titel={f.t('ruht.titel')} f={f}>
          <p>{mitFett(f.t('ruht.text'), 'objekt', antwort.objekt.name || f.t('ruht.objektLeer'))}</p>
          <p>{f.t('ruht.kontakt', { betrieb: antwort.betrieb.name || f.t('ruht.betriebLeer') })}</p>
        </Zustand>
      );
    case 'ungueltig':
      return (
        <Zustand titel={f.t('ungueltig.titel')} f={f}>
          <p>{f.t('ungueltig.text')}</p>
          <p>{f.t('ungueltig.tipp')}</p>
        </Zustand>
      );
    case 'kein_link':
      return (
        <Zustand titel={f.t('keinLink.titel')} f={f}>
          <p>{f.t('keinLink.text')}</p>
        </Zustand>
      );
    case 'gedrosselt':
      return (
        <Zustand titel={f.t('gedrosselt.titel')} f={f}>
          <p>{wartenText(f, antwort.warten_s)}</p>
        </Zustand>
      );
    default:
      return (
        <Zustand titel={f.t('fehler.titel')} f={f}>
          <p>{f.t('fehler.text')}</p>
          <button type="button" className="kl-btn" onClick={() => void laden(stand.gezeigt)}>
            {f.t('fehler.knopf')}
          </button>
        </Zustand>
      );
  }
}
