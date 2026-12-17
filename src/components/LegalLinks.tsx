// Impressum + Datenschutz auf jeder öffentlich erreichbaren Seite (§ 5 ECG:
// „leicht und unmittelbar zugänglich“). Die Texte liegen zentral auf dexware.app — bei Verbraucher-Apps mit eigener
// Marke (registry privatApp: Wechselzeit, Mietzeuge) auf deren Website (`base`, z. B. https://wechselzeit.dexware.app).
// Verbraucher-Apps mit Kauf im Browser (Wechselzeit, DokuDex, TourDex, CraftDex — lib/einzelKasse.ts kuendigenUrl): zusätzlich
// „Verträge hier kündigen“ (§ 312k BGB).
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';
import { dexwareRechtUrl } from '../lib/dexwareRecht';

// `seiten` (17.12.2026): eigene Adressen statt `${base}/<seite>.html` — WinterDex-Anmeldung in einer anderen Sprache als
// Deutsch nimmt die Rechtstexte der WinterDex-Seite (lib/rechtsUrl.ts) statt der deutschen Dexware-Seiten.
export function LegalLinks({
  base,
  kuendigen,
  seiten,
}: { base?: string; kuendigen?: string; seiten?: { impressum: string; datenschutz: string; agb: string } } = {}) {
  return (
    <p className="muted small" style={{ textAlign: 'center', margin: '18px 0 8px' }}>
      <a href={seiten?.impressum ?? (base ? `${base}/impressum.html` : dexwareRechtUrl('impressum'))} target="_blank" rel="noreferrer">
        {$t('rahmen.components.LegalLinks.impressum')}
      </a>
      {' · '}
      <a href={seiten?.datenschutz ?? (base ? `${base}/datenschutz.html` : dexwareRechtUrl('datenschutz'))} target="_blank" rel="noreferrer">
        {$t('rahmen.components.LegalLinks.datenschutz')}
      </a>
      {' · '}
      <a href={seiten?.agb ?? (base ? `${base}/agb.html` : dexwareRechtUrl('agb'))} target="_blank" rel="noreferrer">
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
