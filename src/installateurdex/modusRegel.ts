// AngebotDex-Portal: Regel Angebotsmodus/Werkstatt-Modus als reine Funktionen (getestet in tests/angebotdex-portal.test.mjs).
// Gleiche Regel wie die App (lib/werkstatt.ts): Werkstatt nur mit echten Anlagen oder Einsätzen; gemerkte Wahl geht vor;
// nicht prüfbar → Werkstatt (nichts verschwindet).

export type PortalModus = 'angebot' | 'werkstatt';

/**
 * @param gemerkt  '1' = Werkstatt gewählt, '0' = Angebote gewählt, null = nie umgeschaltet
 * @param spuren   undefined = wird noch geladen, null = nicht prüfbar, sonst Ergebnis aus den Daten
 */
export function modusAus(gemerkt: string | null, spuren: { werkstatt: boolean } | null | undefined): PortalModus {
  if (gemerkt === '1') return 'werkstatt';
  if (gemerkt === '0') return 'angebot';
  if (spuren == null) return 'werkstatt';
  return spuren.werkstatt ? 'werkstatt' : 'angebot';
}

/** Merk-Schlüssel je Betrieb (wie die App je Gerät) */
export const modusKey = (orgId: string) => `idx-werkstatt:${orgId}`;

/** Gratis-Grenze für Angebote (Server: invoice_free_quotes_left, NACHTRAG-ANGEBOT-GRATIS-2026-11-10) — wie App FREE_QUOTES_PER_MONTH */
export const GRATIS_ANGEBOTE_JE_MONAT = 2;
/** KI-Proben einmalig (App FREE_LIMITS.dictationTrial) und KI-Minuten mit Pro (App DICTATION_MINUTES.pro) */
export const KI_PROBEN = 5;
export const KI_MINUTEN_PRO = 300;
/** Anlagen im Gratis-Tarif (nur Werkstatt-Modus, App FREE_LIMITS.items) */
export const GRATIS_ANLAGEN = 3;

/**
 * Darf das Portal das Ausstellen schon vorab ablehnen? Rechnungen brauchen Pro; Angebote entscheidet der Server
 * (2 je Kalendermonat ohne Pro, neue Versionen zählen bis 5 nicht) — wie die App, die nicht vorab sperrt.
 */
export function ausstellenVorabGesperrt(kind: 'invoice' | 'quote' | 'credit', pro: boolean): boolean {
  return !pro && kind !== 'quote';
}

/** Meldung, wenn der Server „pro“ meldet — für Angebote heißt das: Gratis-Angebote des Monats verbraucht. */
export function proFehlerText(kind: 'invoice' | 'quote' | 'credit', appName: string): string {
  return kind === 'quote'
    ? `Diesen Monat sind deine ${GRATIS_ANGEBOTE_JE_MONAT} kostenlosen Angebote verschickt. Mit ${appName} Pro verschickst du so viele, wie du brauchst – dein Entwurf bleibt gespeichert.`
    : `Rechnungen ausstellen gibt es mit ${appName} Pro — der Server sieht für deinen Betrieb gerade kein aktives Abo. Falls du gerade gekauft hast: kurz warten und noch einmal versuchen.`;
}

/** Gratis-/Pro-Umfang für die Abo-Seite — gleiche Aussagen wie die Kaufseite der App (lib/kaufAnlass angebotVorteile). */
export function aboTexte(modus: PortalModus, appName: string): { gratis: string; pro: string } {
  const gratisAngebot = `Kostenlos: ${GRATIS_ANGEBOTE_JE_MONAT} Angebote im Monat (neue Versionen eines Angebots zählen nicht), ${KI_PROBEN} KI-Proben, dein Logo auf dem Angebot, Annahme-Link für den Kunden und deine Preisliste. Rechnungen bleiben Entwürfe.`;
  const proAngebot = `unbegrenzt Angebote, Rechnungen aus dem Angebot mit einem Klick, die KI schreibt Angebote aus Sprache, Text oder Foto (${KI_MINUTEN_PRO} Minuten im Monat) und Team-Stufen für Mitarbeiter`;
  if (modus === 'angebot')
    return {
      gratis: gratisAngebot,
      pro: `${appName} Pro ist für deinen Betrieb aktiv: ${proAngebot} — für alle im Team.`,
    };
  return {
    gratis: `${gratisAngebot} Werkstatt: ${GRATIS_ANLAGEN} Anlagen, PDFs mit Wasserzeichen; Erinnerungsmails und eigene Prüfpunkte gibt es mit Pro.`,
    pro: `${appName} Pro ist für deinen Betrieb aktiv: ${proAngebot}; dazu unbegrenzt Anlagen, PDFs ohne Wasserzeichen im Firmen-Look, Erinnerungsmails an Kunden, eigene Prüfpunkte, Messwerte und Pflichtfelder je Einsatzart — für alle im Team.`,
  };
}
