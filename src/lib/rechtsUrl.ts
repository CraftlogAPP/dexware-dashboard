// Rechtstexte von WinterDex (winterdex.dexware.app) in der passenden Sprache — EINE Regel, Zeichen für Zeichen gleich in
// der App (mobile/src/lib/rechtsUrl.ts), in der Edge Function „auftraggeber-bericht“ (supabase/functions/_shared/rechtsUrl.ts)
// und im Dashboard (src/lib/rechtsUrl.ts). Änderungen nur in allen Kopien zugleich (die Tests prüfen den Fingerabdruck).
//   Deutsch (de, de-AT …) oder ohne Sprache → die deutsche Seite, Adresse genau wie bisher.
//   Sprache mit eigenen Rechtstexten (RECHT_EIGEN; auch mit Region wie fr-CH, no/nn = nb) → /<sprache>/… (Dateinamen wie /en/).
//   Jede andere Sprache (en, en-US, es …) → die englische Fassung unter /en/.
// Die Anker (#kunden-link, #pruefseite, #auftraggeber-bericht, #streuprotokoll-online, #gemeinde-mail) stehen in
// datenschutz.html, en/privacy.html und <sprache>/privacy.html mit derselben ID am selben Abschnitt.

export const RECHT_WEB = 'https://winterdex.dexware.app';

export type RechtsSeite = 'datenschutz' | 'impressum' | 'agb' | 'avv' | 'konto-loeschung';

/** Englische Fassung (unter /en/) zu jeder deutschen Seite; die Sprachfassungen unter /<sprache>/ heißen genauso */
export const RECHT_EN: Readonly<Record<RechtsSeite, string>> = {
  datenschutz: 'privacy',
  impressum: 'imprint',
  agb: 'terms',
  avv: 'dpa',
  'konto-loeschung': 'delete-account',
};

/** Sprachen mit eigenen Rechtstexten unter /<sprache>/ (seit 18.12.2026) */
export const RECHT_EIGEN: readonly string[] = ['fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da'];

/** Deutsch oder ohne Angabe? (de, DE, de-AT, de_CH; leer, null, undefined) */
export function rechtDeutsch(sprache?: string | null): boolean {
  const s = typeof sprache === 'string' ? sprache.trim().toLowerCase() : '';
  return s === '' || s === 'de' || s.startsWith('de-') || s.startsWith('de_');
}

/** Ordner der Fassung für eine nicht-deutsche Sprache: fr, fr-CH, FR_be → 'fr'; no, nn → 'nb'; sonst 'en' */
export function rechtOrdner(sprache?: string | null): string {
  const roh = typeof sprache === 'string' ? sprache.trim().toLowerCase().split(/[-_]/)[0] : '';
  const s = roh === 'no' || roh === 'nn' ? 'nb' : roh;
  return RECHT_EIGEN.includes(s) ? s : 'en';
}

/** Adresse eines Rechtstexts in der Sprache `sprache`, optional mit Anker (ohne „#“). */
export function rechtsUrl(seite: RechtsSeite, sprache?: string | null, anker?: string): string {
  const pfad = rechtDeutsch(sprache) ? `${seite}.html` : `${rechtOrdner(sprache)}/${RECHT_EN[seite]}.html`;
  return `${RECHT_WEB}/${pfad}${anker ? `#${anker}` : ''}`;
}
