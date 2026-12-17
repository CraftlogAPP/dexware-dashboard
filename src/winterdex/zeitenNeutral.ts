// Keine erfundene Pflicht außerhalb DE/AT/CH (17.12.2026, wie die WinterDex-App).
// Die Zeiten eines Objekts heißen bisher „Pflichtzeiten“ (Required hours, Heures obligatoires …). Rechtliche Räumzeiten mit
// Quelle gibt es nur für DE/AT/CH (App lib/laender.ts „raeumzeiten“); anderswo schlägt das Dashboard neutrale Zeiten vor
// (types.ts dutyVorgabe/dutyHinweis) und darf sie darum auch nicht „Pflicht“ nennen.
// Regel: Betrieb in DE/AT/CH oder ohne Land → Wortlaut wie bisher, Zeichen für Zeichen (kein Ersatz). Sonst (auch LI)
// gelten in jeder Sprache — auch auf Deutsch — die neutralen Texte wd.zeitenNeutral.* („Räumzeiten“, Service hours …).
// Gesetzt wird beim Laden des Betriebs (WinterdexArea.tsx BerichtsspracheLaden, Handänderung), wirksam über den Ersatz im
// Übersetzungskern (src/i18n/index.ts textErsatzSetzen). Prüfung: tests/zeiten-neutral.test.mjs.
import { $t, textErsatzSetzen } from '../i18n/index.ts';
import '../i18n/de/wd.ts'; // die neutralen Texte stehen im Teil „wd“

/** Original-Schlüssel → neutraler Text (keine Platzhalter) */
export const ZEITEN_NEUTRAL: Readonly<Record<string, () => string>> = {
  'wd.aussendienst.Mehr.adressenPflichtzeitenEinsatzHist': () => $t('wd.zeitenNeutral.aussendienst.Mehr.adressenPflichtzeitenEinsatzHist'),
  'wd.pages.Properties.alleLiegenschaftenMitPflichtzeit': () => $t('wd.zeitenNeutral.pages.Properties.alleLiegenschaftenMitPflichtzeit'),
  'wd.pages.Properties.pflichtzeiten': () => $t('wd.zeitenNeutral.pages.Properties.pflichtzeiten'),
  'wd.pages.PropertyDetail.pflichtzeiten': () => $t('wd.zeitenNeutral.pages.PropertyDetail.pflichtzeiten'),
  'wd.pages.PropertyImport.pflichtzeitenWoInDer': () => $t('wd.zeitenNeutral.pages.PropertyImport.pflichtzeitenWoInDer'),
  'wd.pages.PropertyImport.pflichtzeiten': () => $t('wd.zeitenNeutral.pages.PropertyImport.pflichtzeiten'),
  'wd.dialogs.pflichtzeitenMoFr': () => $t('wd.zeitenNeutral.dialogs.pflichtzeitenMoFr'),
  'wd.dialogs.pflichtzeitenSamstag': () => $t('wd.zeitenNeutral.dialogs.pflichtzeitenSamstag'),
  'wd.dialogs.pflichtzeitenSonnFeiertag': () => $t('wd.zeitenNeutral.dialogs.pflichtzeitenSonnFeiertag'),
  'wd.exportLists.pflichtzeitenMoFr': () => $t('wd.zeitenNeutral.exportLists.pflichtzeitenMoFr'),
  'wd.exportLists.pflichtzeitenSa': () => $t('wd.zeitenNeutral.exportLists.pflichtzeitenSa'),
  'wd.exportLists.pflichtzeitenSoFeiertag': () => $t('wd.zeitenNeutral.exportLists.pflichtzeitenSoFeiertag'),
  'wd.importObjects.pflichtzeitenAlleTage': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenAlleTage'),
  'wd.importObjects.pflichtzeitenMoFr': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenMoFr'),
  'wd.importObjects.pflichtzeitenSamstag': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenSamstag'),
  'wd.importObjects.pflichtzeitenSonnFeiertag': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenSonnFeiertag'),
  'wd.importObjects.pflichtzeitenSa': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenSa'),
  'wd.importObjects.pflichtzeitenSoFeiertag': () => $t('wd.zeitenNeutral.importObjects.pflichtzeitenSoFeiertag'),
};

/** Darf das Dashboard die Zeiten „Pflicht“ nennen? Nur DE/AT/CH und Betriebe ohne (gültiges) Land — wie bisher, gleiche
 *  Lesart wie winterdex/wetterFaehig.ts faehigLand. */
export function pflichtZeitenLand(land: string | null | undefined): boolean {
  const c = String(land ?? '').toUpperCase();
  return !/^[A-Z]{2}$/.test(c) || c === 'DE' || c === 'AT' || c === 'CH';
}

/** Ersatz für den Betrieb setzen (idempotent; beim Wechsel des Betriebs neu) */
export function zeitenFuerBetrieb(land: string | null | undefined): void {
  textErsatzSetzen(pflichtZeitenLand(land) ? null : ZEITEN_NEUTRAL);
}
