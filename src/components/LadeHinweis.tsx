// Ein Teil der Seite ließ sich nicht laden, der Rest steht da: ein Satz dazu und „Erneut versuchen“ statt „—“ ohne Erklärung.
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import type { AsyncState } from './ui';

export function LadeHinweis({ state, text }: { state: Pick<AsyncState<unknown>, 'error' | 'data' | 'reload'>; text: string }) {
  if (!state.error || state.data) return null;
  return (
    <div className="info-box" role="status">
      {text}{' '}
      <button type="button" className="btn ghost small" onClick={state.reload}>
        {$t('rahmen.components.ui.erneutVersuchen')}
      </button>
    </div>
  );
}
