// „Zustand vor Ort“ beim Erfassen im Außendienst — wie die App (components/ZustandZeile, NACHTRAG-BEWEISKRAFT-2026-12-11):
// eine optionale Chip-Zeile ganz unten vor „Speichern“, kein Pflichtfeld, keine Vorbelegung, nochmal tippen = keine Angabe.
// Steht im Nachweis neben dem Wetter (Einsatz-Ansicht, PDF, Prüfcode Fassung 2 — den setzt der Server).
import { ZUSTAENDE, ZUSTAND_LABELS, type Zustand } from '../types';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-aussendienst.ts';

export function ZustandWahl({ value, onChange }: { value: Zustand | null | undefined; onChange: (z: Zustand | null) => void }) {
  return (
    <>
      <h2 className="ez-section">{$t('wd.aussendienst.ZustandWahl.titel')}</h2>
      <div className="ez-chips" role="group" aria-label={$t('wd.aussendienst.ZustandWahl.titel')}>
        {ZUSTAENDE.map((z) => (
          <button
            key={z}
            type="button"
            className={`ez-chip${value === z ? ' on' : ''}`}
            aria-pressed={value === z}
            onClick={() => onChange(value === z ? null : z)}
          >
            {ZUSTAND_LABELS[z]}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ marginTop: 6 }}>
        {$t('wd.aussendienst.ZustandWahl.hinweis')}
      </p>
    </>
  );
}
