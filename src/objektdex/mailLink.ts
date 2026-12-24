// ObjektDex — der Auftraggeber-Link, den der Server für die Nachweis-Mails anlegt (NACHTRAG-AUFTRAGGEBER-BERICHT). Wie in der App
// (lib/auftraggeberBerichtText.ts: istMailLink, linkName).
import type { OdShareLink } from './types.ts';
import { $t } from '../i18n/index.ts';
import '../i18n/de/od-pages.ts';

/** So nennt ihn der Server, in jeder Sprache gleich. Nur zum Erkennen, nie zum Anzeigen */
const SERVER_BEZEICHNUNG = 'Nachweis per Mail';
export const istMailLink = (l: Pick<OdShareLink, 'label'>): boolean => l.label === SERVER_BEZEICHNUNG;
/** Bezeichnung zum Anzeigen, leer = keine */
export const linkName = (l: Pick<OdShareLink, 'label'>): string => (istMailLink(l) ? $t('od.pages.Links.nachweisPerMail') : l.label || '');
