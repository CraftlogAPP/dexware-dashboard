// ObjektDex — feste Termine auswählen: Jahresübersicht zum Antippen, „ab hier weiter ausfüllen“ für Pläne ohne Datei, und die
// Wahl, wann die Arbeit zu tun ist. Gewählt wird immer der Tag, der im Plan steht (Abfuhrtag).
import { useMemo, useState, type ReactNode } from 'react';
import { paare, rausVerschieben, vorausfuellen, type Rausstellart, type TerminListe } from './abfuhrkalender';
import { addDays, addMonths, daysInMonth, formatDay, formatTagKurz, isoDow, WEEKDAY_SHORT, type Day } from './turnus';
import { $t, $gebiet } from '../i18n/index.ts';
import '../i18n/de/od-pages.ts';

/** so viele Monate stehen immer da (dieser und zwölf weitere) — reicht der Plan weiter, entsprechend mehr */
const MONATE = 13;
const MONATE_MAX = 37;

const WANN_TEXT: Record<Rausstellart, string> = { tag: 'od.pages.TerminKalender.amAbfuhrtag', vortag: 'od.pages.TerminKalender.amVortag', arbeitstag: 'od.pages.TerminKalender.amArbeitstag' };
/** So heißt die Einstellung im Knopf (bei Tonnen) */
export const wannText = (w: Rausstellart): string => $t(WANN_TEXT[w]);

/** „Am Abfuhrtag · Am Tag davor · Am letzten Arbeitstag davor“ (Arbeitstag = Montag bis Freitag) */
export function WannWahl({ titel, amTag, hinweis, tonnen, wert, feiertage, onChange }: { titel: string; amTag: string; /** was „Arbeitstag“ heißt und welche Feiertage zählen */ hinweis: string; /** es geht um Tonnen: Manche Orte erlauben das Rausstellen erst am Vorabend */ tonnen: boolean; wert: Rausstellart; /** Auswahl der Feiertage, steht nur beim letzten Arbeitstag */ feiertage?: ReactNode; onChange: (w: Rausstellart) => void }) {
  const wahl: [Rausstellart, string][] = [
    ['tag', amTag],
    ['vortag', $t('od.pages.TerminKalender.amVortag')],
    ['arbeitstag', $t('od.pages.TerminKalender.amArbeitstag')],
  ];
  return (
    <div className="field">
      {titel}
      <div className="od-chips">
        {wahl.map(([w, text]) => (
          <button key={w} type="button" aria-pressed={wert === w} className={`od-chip ${wert === w ? 'on' : ''}`} onClick={() => onChange(w)}>
            {text}
          </button>
        ))}
      </div>
      {wert === 'arbeitstag' && feiertage && <div className="od-feiertage">{feiertage}</div>}
      {wert !== 'tag' && <div className="od-hinweis">{hinweis}</div>}
      {wert === 'arbeitstag' && tonnen && <div className="od-hinweis">{$t('od.pages.TerminKalender.fruehRaus')}</div>}
    </div>
  );
}

const mitTag = (d: Day) => `${WEEKDAY_SHORT[isoDow(d)]} ${formatTagKurz(d)}`;

/** Kommende Termine mit beiden Tagen; ein einzelner Rausstelltag lässt sich verschieben (Feiertag). */
export function NaechsteTermine({ liste, tonnen, heute, heuteErledigt, onChange }: { liste: TerminListe; /** sonst neutral: Eine Reinigung wird nicht „rausgestellt“ */ tonnen: boolean; heute: Day; heuteErledigt: boolean; onChange: (l: TerminListe) => void }) {
  const kommend = paare(liste).filter(([, abfuhr]) => abfuhr >= heute);
  if (!kommend.length) return null;
  const frueher = tonnen ? $t('od.pages.TerminKalender.frueher') : $t('od.pages.TerminKalender.tagFrueher');
  const spaeter = tonnen ? $t('od.pages.TerminKalender.spaeter') : $t('od.pages.TerminKalender.tagSpaeter');
  const knopf = (raus: Day, n: 1 | -1) => {
    const neu = rausVerschieben(liste, raus, n, heute, heuteErledigt);
    const text = n < 0 ? frueher : spaeter;
    return (
      <button type="button" className="btn ghost small" disabled={!neu} title={text} aria-label={text} onClick={() => neu && onChange(neu)}>
        {n < 0 ? '−' : '+'}
      </button>
    );
  };
  return (
    <div className="field">
      {$t('od.pages.TerminKalender.naechste')}
      <div className="od-hinweis">
        <b>−</b> {frueher} · <b>+</b> {spaeter}
      </div>
      <div className="od-termine">
        {kommend.map(([raus, abfuhr], i) => (
          // Stelle statt Tag als Kennung: So bleibt der Knopf beim Verschieben unter dem Finger
          <div key={i} className="od-termin">
            <span>{tonnen ? $t('od.pages.TerminKalender.rausUndAbfuhr', { raus: mitTag(raus), abfuhr: mitTag(abfuhr) }) : $t('od.pages.TerminKalender.zuTunUndTermin', { raus: mitTag(raus), abfuhr: mitTag(abfuhr) })}</span>
            {knopf(raus, -1)}
            {knopf(raus, 1)}
          </div>
        ))}
      </div>
    </div>
  );
}

export function TerminKalender({ tage, fest, heute, onChange }: { tage: Day[]; /** nicht mehr änderbar */ fest: ReadonlySet<Day>; heute: Day; onChange: (tage: Day[]) => void }) {
  const gewaehlt = useMemo(() => new Set(tage), [tage]);
  const letzter = tage.at(-1) ?? heute;
  const monate = useMemo(() => {
    const erster = `${heute.slice(0, 8)}01`;
    const out: Day[] = [];
    for (let i = 0; i < MONATE_MAX; i++) {
      const m = addMonths(erster, i);
      if (i >= MONATE && m > letzter) break;
      out.push(m);
    }
    return out;
  }, [heute, letzter]);
  const kuenftig = tage.some((d) => d >= heute && !fest.has(d));
  /** Ausfüllen und Abwählen ändern viele Tage mit einem Klick: sagen, was dazukam, und einmal zurücknehmen lassen */
  const [zurueck, setZurueck] = useState<{ vorher: Day[]; jetzt: Day[]; dazu: number } | null>(null);
  const viele = (jetzt: Day[]) => {
    setZurueck({ vorher: tage, jetzt, dazu: jetzt.length - tage.length });
    onChange(jetzt);
  };
  // danach einzeln weitergewählt: Zurücknehmen würde auch das verwerfen
  const letzterSchritt = zurueck && zurueck.jetzt.join() === tage.join() ? zurueck : null;
  // ab dem letzten gewählten Tag bis Jahresende; ist das schon fast erreicht, bis Ende des nächsten Jahres
  const jahr = Number(letzter.slice(0, 4));
  const bis = letzter > `${jahr}-12-03` ? `${jahr + 1}-12-31` : `${jahr}-12-31`;

  return (
    <div className="field">
      {$t('od.pages.PropertyDetail.anWelchenTagen')}
      <div className="od-hinweis">{$t('od.pages.TerminKalender.tageAuswaehlen')}</div>
      <div className="od-kalender">
        {monate.map((m) => (
          <div key={m} className="od-kal-monat">
            <b>{new Date(`${m.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString($gebiet('de-DE'), { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
            <div className="od-kal-tage">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <span key={`w${d}`} className="muted" aria-hidden>
                  {WEEKDAY_SHORT[d]}
                </span>
              ))}
              {Array.from({ length: daysInMonth(m) }, (_, i) => {
                const tag = addDays(m, i);
                const an = gewaehlt.has(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`od-kal-tag${an ? ' on' : ''}${tag === heute ? ' od-kal-heute' : ''}`}
                    style={i === 0 ? { gridColumnStart: isoDow(tag) } : undefined}
                    disabled={tag < heute || fest.has(tag)}
                    aria-pressed={an}
                    aria-label={`${WEEKDAY_SHORT[isoDow(tag)]} ${formatDay(tag)}`}
                    onClick={() => onChange(an ? tage.filter((d) => d !== tag) : [...tage, tag].sort())}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {kuenftig && (
        <>
          <div className="od-hinweis">
            {$t('od.pages.TerminKalender.weiterAusfuellen', { tag: formatDay(letzter), bis: formatDay(bis) })}
          </div>
          <div className="od-chips">
            {[1, 2, 3, 4].map((n) => (
              <button key={n} type="button" className="od-chip" onClick={() => viele([...new Set([...tage, ...vorausfuellen(letzter, n, bis)])].sort())}>
                {n === 1 ? $t('od.turnus.woechentlich') : n === 2 ? $t('od.turnus.alle14Tage') : n === 3 ? $t('od.pages.TerminKalender.alle3Wochen') : $t('od.pages.TerminKalender.alle4Wochen')}
              </button>
            ))}
            <button type="button" className="btn ghost small" onClick={() => viele(tage.filter((d) => d < heute || fest.has(d)))}>
              {$t('od.pages.TerminKalender.alleAbwaehlen')}
            </button>
          </div>
        </>
      )}
      {letzterSchritt && letzterSchritt.dazu !== 0 && (
        <div className="od-kal-zurueck" role="status">
          {letzterSchritt.dazu > 0 && <span>{$t('od.pages.TerminKalender.dazugekommen', { n: letzterSchritt.dazu, tag: formatDay(letzter) })}</span>}
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              setZurueck(null);
              onChange(letzterSchritt.vorher);
            }}
          >
            {$t('od.pages.TerminKalender.rueckgaengig')}
          </button>
        </div>
      )}
    </div>
  );
}
