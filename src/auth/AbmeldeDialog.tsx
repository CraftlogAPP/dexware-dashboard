import { useEffect, useState } from 'react';
import { Modal } from '../components/form';
import type { AbmeldeStand } from './abmelden';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Erst nach dieser Zeit etwas zeigen: Mit Netz ist das Abmelden vorher fertig, und nichts blitzt auf. */
const RUHIG_MS = 600;

/** „Du wirst abgemeldet …“, und wenn der Server nicht antwortet, die Frage. Schließen heißt: angemeldet bleiben. */
export function AbmeldeDialog({ stand, onAntwort }: { stand: Exclude<AbmeldeStand, null>; onAntwort: (trotzdem: boolean) => void }) {
  const [gezeigt, setGezeigt] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGezeigt(true), RUHIG_MS);
    return () => clearTimeout(t);
  }, []);
  const frage = stand === 'frage';
  if (!gezeigt && !frage) return null;
  return (
    <Modal title={$t('rahmen.components.AppArea.abmelden')} onClose={() => frage && onAntwort(false)} dirty={false}>
      <p role="status" style={{ margin: 0 }}>
        {!frage && <span className="spinner" aria-hidden style={{ marginRight: 10, verticalAlign: 'middle' }} />}
        {frage ? $t('rahmen.auth.AbmeldeDialog.serverNichtErreichbar') : $t('rahmen.auth.AbmeldeDialog.duWirstAbgemeldet')}
      </p>
      {frage && (
        <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap', marginTop: 20 }}>
          <button type="button" className="btn ghost" onClick={() => onAntwort(false)}>
            {$t('rahmen.auth.AbmeldeDialog.angemeldetBleiben')}
          </button>
          <button type="button" className="btn" onClick={() => onAntwort(true)}>
            {$t('rahmen.auth.AbmeldeDialog.trotzdemAbmelden')}
          </button>
        </div>
      )}
    </Modal>
  );
}
