// Impressum + Datenschutz auf jeder öffentlich erreichbaren Seite (§ 5 ECG:
// „leicht und unmittelbar zugänglich“). Die Texte liegen zentral auf dexware.app — bei Verbraucher-Apps mit eigener
// Marke (registry privatApp: Wechselzeit, Mietzeuge) auf deren Website (`base`, z. B. https://wechselzeit.dexware.app).
export function LegalLinks({ base = 'https://dexware.app' }: { base?: string } = {}) {
  return (
    <p className="muted small" style={{ textAlign: 'center', margin: '18px 0 8px' }}>
      <a href={`${base}/impressum.html`} target="_blank" rel="noreferrer">
        Impressum
      </a>
      {' · '}
      <a href={`${base}/datenschutz.html`} target="_blank" rel="noreferrer">
        Datenschutz
      </a>
      {' · '}
      <a href={`${base}/agb.html`} target="_blank" rel="noreferrer">
        AGB
      </a>
    </p>
  );
}
