// Rechtstexte von WinterDex (winterdex.dexware.app) in der passenden Sprache — EINE Regel, Zeichen für Zeichen gleich in
// der App (mobile/src/lib/rechtsUrl.ts), in der Edge Function „auftraggeber-bericht“ (supabase/functions/_shared/rechtsUrl.ts)
// und im Dashboard (src/lib/rechtsUrl.ts). Änderungen nur in allen Kopien zugleich (die Tests prüfen den Fingerabdruck).
//   Deutsch (de, de-AT …) oder ohne Sprache → die deutsche Seite, Adresse genau wie bisher.
//   Jede andere Sprache → die englische Fassung unter /en/ (weitere Sprachen haben die Rechtstexte nicht).
// Die Anker (#kunden-link, #pruefseite, #auftraggeber-bericht, #streuprotokoll-online, #gemeinde-mail) stehen in
// datenschutz.html und en/privacy.html mit derselben ID am selben Abschnitt.

export const RECHT_WEB = 'https://winterdex.dexware.app';

export type RechtsSeite = 'datenschutz' | 'impressum' | 'agb' | 'avv' | 'konto-loeschung';

/** Englische Fassung (unter /en/) zu jeder deutschen Seite */
export const RECHT_EN: Readonly<Record<RechtsSeite, string>> = {
  datenschutz: 'privacy',
  impressum: 'imprint',
  agb: 'terms',
  avv: 'dpa',
  'konto-loeschung': 'delete-account',
};

/** Deutsch oder ohne Angabe? (de, DE, de-AT, de_CH; leer, null, undefined) */
export function rechtDeutsch(sprache?: string | null): boolean {
  const s = typeof sprache === 'string' ? sprache.trim().toLowerCase() : '';
  return s === '' || s === 'de' || s.startsWith('de-') || s.startsWith('de_');
}

/** Adresse eines Rechtstexts in der Sprache `sprache`, optional mit Anker (ohne „#“). */
export function rechtsUrl(seite: RechtsSeite, sprache?: string | null, anker?: string): string {
  const pfad = rechtDeutsch(sprache) ? `${seite}.html` : `en/${RECHT_EN[seite]}.html`;
  return `${RECHT_WEB}/${pfad}${anker ? `#${anker}` : ''}`;
}
