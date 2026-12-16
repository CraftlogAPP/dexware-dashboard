// Impressum + Datenschutz auf jeder öffentlich erreichbaren Seite (§ 5 ECG:
// „leicht und unmittelbar zugänglich“). Die Texte liegen zentral auf dexware.app — bei Verbraucher-Apps mit eigener
// Marke (registry privatApp: Wechselzeit, Mietzeuge) auf deren Website (`base`, z. B. https://wechselzeit.dexware.app).
// Verbraucher-Apps mit Kauf im Browser (Wechselzeit, DokuDex, TourDex, CraftDex — lib/einzelKasse.ts kuendigenUrl): zusätzlich
// „Verträge hier kündigen“ (§ 312k BGB).
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export function LegalLinks({ base = 'https://dexware.app', kuendigen }: { base?: string; kuendigen?: string } = {}) {
  return (
    <p className="muted small" style={{ textAlign: 'center', margin: '18px 0 8px' }}>
      <a href={`${base}/impressum.html`} target="_blank" rel="noreferrer">
        {$t('rahmen.components.LegalLinks.impressum')}
      </a>
      {' · '}
      <a href={`${base}/datenschutz.html`} target="_blank" rel="noreferrer">
        {$t('rahmen.components.LegalLinks.datenschutz')}
      </a>
      {' · '}
      <a href={`${base}/agb.html`} target="_blank" rel="noreferrer">
        {$t('rahmen.components.LegalLinks.agb')}
      </a>
      {kuendigen && (
        <>
          {' · '}
          <a href={kuendigen} target="_blank" rel="noreferrer">
            {$t('rahmen.components.LegalLinks.vertraegeHierKuendigen')}
          </a>
        </>
      )}
    </p>
  );
}
