// Land des Betriebs auf der Seite „Prüflisten-PDF“: Wer PrüfDex nur im Browser nutzt, konnte es sonst nirgends ändern.
// Leer heißt Deutschland, wie in der App. Ein Land außerhalb von DE, AT, CH stammt aus der App und wird nur angezeigt.
import { landName } from '../lib/landName';

const LAENDER = [['DE', 'Deutschland'], ['AT', 'Österreich'], ['CH', 'Schweiz']] as const;
export type PdLand = (typeof LAENDER)[number][0];

export function LandWahl({
  land,
  unterwegs,
  gesperrt,
  fehler,
  onWahl,
}: {
  /** Land am Betrieb, leer = Deutschland */
  land: string | null | undefined;
  /** Dieses Land geht gerade an den Server */
  unterwegs: PdLand | null;
  /** Gerade entsteht eine Prüfliste: Das Land soll sich nicht mittendrin ändern */
  gesperrt: boolean;
  fehler: string | null;
  onWahl: (land: PdLand) => void;
}) {
  const heute = land || 'DE';
  return (
    <div style={{ marginBottom: 18 }}>
      <div className="field" style={{ marginBottom: 6 }}>Land des Betriebs</div>
      {LAENDER.some(([l]) => l === heute) ? (
        <div className="ez-chips" role="group" aria-label="Land des Betriebs">
          {LAENDER.map(([l, name]) => {
            const an = (unterwegs ?? heute) === l;
            return (
              <button key={l} type="button" className={`ez-chip${an ? ' on' : ''}`} aria-pressed={an} disabled={gesperrt || !!unterwegs} onClick={() => l !== heute && onWahl(l)}>
                {name}
              </button>
            );
          })}
        </div>
      ) : (
        <b>{landName(heute)}</b>
      )}
      <p className="muted small" style={{ margin: '6px 0 0' }}>Danach richtet sich, welche Vorschrift auf der Prüfliste steht.</p>
      {fehler && <div className="error-box" style={{ marginTop: 8 }}>{fehler}</div>}
    </div>
  );
}
