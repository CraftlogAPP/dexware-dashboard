// Straßen-Touren „Heute ✓“ (25.12.2026): Hinweis mit „Erneut versuchen“, solange die Straßenliste einer Fahrt fehlt, und der
// Tageswechsel. Der Haken gilt nur für heute: Eine offen gelassene Seite zeigte ohne Netz nach Mitternacht noch den von gestern.
import { useEffect, useState } from 'react';
import { strassenNichtGeladenText } from './strassenTour';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** „Straßen gerade nicht geladen. Es können noch welche fehlen.“ mit Knopf */
export function StrassenHinweis({ onNeu }: { onNeu: () => void }) {
  // Beim stillen Nachladen bleibt die Seite stehen: Der Knopf ist so lange grau, wie auf die Antwort gewartet wird
  const [wartet, setWartet] = useState(false);
  useEffect(() => {
    if (!wartet) return;
    const uhr = setTimeout(() => setWartet(false), 6000);
    return () => clearTimeout(uhr);
  }, [wartet]);
  return (
    <div className="info-box" role="status">
      {strassenNichtGeladenText()}{' '}
      <button
        type="button"
        className="btn ghost small"
        disabled={wartet}
        onClick={() => {
          setWartet(true);
          onNeu();
        }}
      >
        {$t('rahmen.components.ui.erneutVersuchen')}
      </button>
    </div>
  );
}

const tag = () => new Date().toDateString();

/** Der heutige Tag; wechselt er, zeichnet sich die Seite neu, auch ohne neue Daten */
export function useHeute(): string {
  const [heute, setHeute] = useState(tag);
  useEffect(() => {
    const pruefen = () => setHeute(tag());
    const uhr = setInterval(pruefen, 30_000);
    document.addEventListener('visibilitychange', pruefen);
    return () => {
      clearInterval(uhr);
      document.removeEventListener('visibilitychange', pruefen);
    };
  }, []);
  return heute;
}
