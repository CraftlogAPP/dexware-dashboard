import { $sprache } from '../i18n/index.ts';

// Hilfe zum Nachlesen: die WinterDex-Einführung als PDF (21 Folien, alle Funktionen mit Bildern) — dieselbe Datei wie in
// der App (Einstellungen → „App & Hilfe“) und auf der Startseite (FAQ). Liegt im Repo winterdex-web unter assets/.
export const EINFUEHRUNG_URL = 'https://winterdex.dexware.app/assets/einfuehrung.pdf';

// Anleitung für Fahrer (12.12.2026): kurz, in Du-Form, zum Ausdrucken fürs Fahrzeug – eine Strecke kann die ganze Runde
// sein, Strecke oder Freie Fahrt, wenn etwas schiefgeht. Dieselbe Datei wie in der App (Einstellungen → „App & Hilfe“).
export const FAHRER_URL = 'https://winterdex.dexware.app/assets/fahrer.pdf';

// Beide Anleitungen gibt es in allen 14 Sprachen der Oberfläche: einfuehrung-en.pdf, fahrer-fi.pdf … (Deutsch ohne Kürzel).
const inSprache = (url: string) => ($sprache() === 'de' ? url : url.replace(/\.pdf$/, `-${$sprache()}.pdf`));
export const einfuehrungUrl = () => inSprache(EINFUEHRUNG_URL);
export const fahrerUrl = () => inSprache(FAHRER_URL);
