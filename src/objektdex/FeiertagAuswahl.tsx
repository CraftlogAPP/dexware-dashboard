// ObjektDex — „Welche Feiertage gelten?“ (Abfuhrkalender): Auswahl zu „Am letzten Arbeitstag davor“ und die Frage „Termine anpassen?“.
// Gleiche Regeln wie in der App (FeiertagAuswahl, AbfuhrkalenderScreen); gerechnet wird in feiertagWahl.ts. Vorgeschlagen wird nichts.
import { useMemo, useState } from 'react';
import { landName } from '../lib/landName';
import type { Umstellung } from './abfuhrkalender';
import { GEBIETE, istGebiet, type Gebiet, type Zusatz } from './feiertage';
import { frageZeilen, gebietListe, type Frage } from './feiertagWahl';
import { ObjektWahl } from './ObjektWahl';
import { formatDay, isoDow, WEEKDAY_SHORT, type Day } from './turnus';
import type { OdProperty } from './types';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od-pages.ts';

const mitTag = (d: Day) => `${WEEKDAY_SHORT[isoDow(d)]} ${formatDay(d)}`;

const ZUSATZ: Record<Zusatz, string> = {
  mitHimmelfahrt: 'od.pages.Feiertage.mitHimmelfahrt',
  ohneHimmelfahrt: 'od.pages.Feiertage.ohneHimmelfahrt',
  augsburg: 'od.pages.Feiertage.augsburg',
  mitFronleichnam: 'od.pages.Feiertage.mitFronleichnam',
  ohneFronleichnam: 'od.pages.Feiertage.ohneFronleichnam',
};
/** „Bayern: Gemeinde mit Mariä Himmelfahrt (15. August)“. Bundesländer heißen in jeder Sprache wie auf dem Ortsschild. */
export function gebietText(g: Gebiet): string {
  if (!istGebiet(g)) return $t('od.pages.Feiertage.nur');
  const { name, zusatz } = GEBIETE[g];
  return [g === 'AT' ? landName(g) : name, ...(zusatz ? [$t(ZUSATZ[zusatz])] : [])].join(': ');
}
/** Der neue Tag wäre schon vorbei: Es bleibt beim bisherigen */
export const vorbeiText = (x: Umstellung & { name: string }): string => $t('od.pages.Feiertage.vorbei', { name: x.name, abfuhr: mitTag(x.abfuhr), bisher: mitTag(x.bisher) });

/** Auswahl „Feiertage“. Gelten an den gewählten Objekten verschiedene, stehen alle da, bis hier eine gewählt wird. */
export function FeiertagFeld({ gebiete, land, disabled, onChange }: { gebiete: Gebiet[]; land: string; disabled?: boolean; onChange: (g: Gebiet) => void }) {
  const eins = gebiete.length === 1;
  const text = gebiete.map(gebietText).join(' · ');
  return (
    <label className="field">
      {$t('od.pages.Feiertage.titel')}
      <select value={eins ? gebiete[0] : 'mehrere'} disabled={disabled} aria-label={$t('od.pages.Feiertage.frage')} onChange={(e) => onChange(e.target.value)}>
        {!eins && (
          <option value="mehrere" disabled>
            {text}
          </option>
        )}
        {['', ...gebietListe(land)].map((g) => (
          <option key={g} value={g}>
            {gebietText(g)}
          </option>
        ))}
      </select>
      {/* im Auswahlfeld abgeschnitten: „Gemeinde mit“ und „Gemeinde ohne“ wären nicht zu unterscheiden */}
      {(!eins || GEBIETE[gebiete[0]]?.zusatz) && <div className={`od-hinweis od-feiertage-voll${text.length > 56 ? ' lang' : ''}`}>{text}</div>}
    </label>
  );
}

/** „Termine anpassen?“: zeigt jede Änderung, geändert wird erst nach dem Ja */
export function TermineAnpassen({ fragen, objekte, busy, onFertig }: { fragen: Frage[]; objekte: OdProperty[]; busy: boolean; /** die Tonnen, die angepasst werden sollen; leer = so lassen */ onFertig: (ja: Frage[]) => void }) {
  const betroffen = useMemo(() => objekte.filter((p) => fragen.some((f) => f.tage.length && f.service.propertyId === p.id)), [objekte, fragen]);
  const [fuer, setFuer] = useState<ReadonlySet<string>>(() => new Set(betroffen.map((p) => p.id)));
  const ja = fragen.filter((f) => f.tage.length && fuer.has(f.service.propertyId));
  const vorbei = frageZeilen(fragen, 'vorbei');
  return (
    <>
      <h3 style={{ marginTop: 0 }}>{$t('od.pages.Feiertage.anpassenTitel')}</h3>
      <p>{$t('od.pages.Feiertage.anpassenText')}</p>
      <div className="od-termine od-termine-lang">
        {frageZeilen(ja).map((x) => (
          <div key={`${x.name}|${x.abfuhr}|${x.bisher}|${x.jetzt}`} className="od-termin">
            <span>
              <b>{x.name}</b>
              <br />
              {$t('od.pages.TerminKalender.rausUndAbfuhr', { raus: mitTag(x.jetzt), abfuhr: mitTag(x.abfuhr) })}
              <br />
              <span className="muted small">{[$t('od.pages.Feiertage.bisher', { tag: mitTag(x.bisher) }), ...(x.n > 1 ? [$t('od.pages.Feiertage.objekte', { n: x.n })] : [])].join(' · ')}</span>
            </span>
          </div>
        ))}
      </div>
      {vorbei.length > 0 && (
        <div className="info-box od-andere-tage">
          {vorbei.map((x) => (
            <p key={`${x.name}|${x.abfuhr}|${x.bisher}`}>{vorbeiText(x)}</p>
          ))}
        </div>
      )}
      {betroffen.length > 1 && <ObjektWahl objekte={betroffen} wahl={fuer} disabled={busy} hinweis={false} onChange={setFuer} />}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => onFertig([])}>
          {$t('od.pages.Feiertage.lassen')}
        </button>
        <button type="button" className="btn" disabled={busy || !ja.length} onClick={() => onFertig(ja)}>
          {busy ? $t('od.pages.PropertyDetail.speichern2') : $t('od.pages.Feiertage.anpassen')}
        </button>
      </div>
    </>
  );
}

const MERKER = 'od.feiertage.gelassen';
/** Antworten „So lassen“ (frageKey), nur in diesem Browser. Vergangene Abfuhren fallen von selbst weg. */
export function gelasseneLesen(heute: Day): Set<string> {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(MERKER) ?? '[]');
    return new Set(Array.isArray(l) ? l.filter((k): k is string => typeof k === 'string' && (k.split('|')[1] ?? '') >= heute) : []);
  } catch {
    return new Set();
  }
}
export function gelasseneMerken(keys: ReadonlySet<string>): void {
  try {
    localStorage.setItem(MERKER, JSON.stringify([...keys]));
  } catch {
    // ohne Browserspeicher wird beim nächsten Mal wieder gefragt
  }
}
