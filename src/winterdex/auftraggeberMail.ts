// Auftraggeber-Bericht (15.12.2026): Inhalt der Nachweis-Mail an den Auftraggeber eines Objekts (Hausverwaltung, Firma,
// Eigentümer). EINE Quelle für alle Seiten:
//   · Server: Edge Function „auftraggeber-bericht“ (supabase/functions/auftraggeber-bericht, gebaut mit
//     `cd backend && npm run edge:bericht` — bündelt GENAU diese Datei hinein)
//   · App: Vorschau „So sieht die Mail aus“ (KundenLinkScreen) zeigt dieselben Texte aus berichtModell()
//   · Dashboard: wortgleiche Kopie in dexware-dashboard src/winterdex/auftraggeberMail.ts (Vorschau als echte Mail-HTML).
//     Beide Tests prüfen den Fingerabdruck — nach jeder Änderung hier die Kopie mitziehen und die sha in beiden eintragen.
// Darum OHNE Abhängigkeiten (kein React Native, kein Supabase) und ohne Gerätezeit: Uhrzeiten immer in der Zeitzone des
// Betriebs (zone), nie über toISOString (UTC-Tag).
//
// Grundsätze (Prüfbericht-Regel „exakt“): nur was der Server gespeichert hat — Beginn/Ende, Maßnahme, Streumittel, GPS nur
// als Zustand (wie die Nachweis-Seite), „Nachgetragen“, verspäteter Server-Eingang, Prüfcode. Nichts geschönt, keine
// Koordinaten, keine Notizen. Ton: „Sie“ (der Empfänger ist der Auftraggeber, nicht der Betrieb). Keine Werbung — einzige
// Markenzeile „Nachweis erstellt mit WinterDex“ (ohne Link).
// Getestet in scripts/test-auftraggeber-bericht.js und supabase/tests/auftraggeber-bericht-edge.test.mjs.
// Mehrsprachigkeit (16.12.2026): BerichtDaten.sprache = Sprache des Betriebs (Server: betrieb_sprache). Leer oder 'de' →
// Deutsch, Zeichen für Zeichen wie bisher (Tabelle DE); die 13 weiteren App-Sprachen haben je eine eigene Tabelle (Wörter
// wie die Kunden-Link-Seite des Dashboards, Anrede an den Auftraggeber wie dort: höflich, nur sv/nb/da duzen); jede
// andere Sprache → Englisch. Englische Daten mit Monatsnamen („15 Dec 2026“): eindeutig für Empfänger in den USA und in
// Europa; die übrigen Sprachen schreiben Daten und Uhrzeiten wie im Land üblich (ohne Intl — gleiche Ausgabe auf Server,
// Handy und im Dashboard).
// Englisch für Betriebe in den USA (17.12.2026, Update 2): BerichtDaten.region = Land des Betriebs, ohne Land vom Server
// entscheidet seine Zeitzone (US_ZONEN). Dann Wörter wie App, Dashboard und Kunden-Seite in en-US („Treated“, „Sand“,
// „canceled“), Datum „Dec 15, 2026“, Uhrzeit 12 h („6:42 AM“) und Wetter in °F/in/mph (Tabelle EN_US). Britisches Englisch
// (alle anderen Länder) und Deutsch bleiben Zeichen für Zeichen, wie sie waren.
// Streumengen in den USA (17.12.2026, Update 2, lb/gal): gespeichert bleibt metrisch („4,536 kg“); die US-Mail zeigt jede
// lesbare Menge in lb, gal bzw. lb/1000 ft² wie App und Dashboard („10 lb“, „~22.05 lb“), nicht Lesbares unverändert.

export type BerichtGps = 'vor_ort' | 'gps' | 'ohne';

export interface BerichtWetter {
  temp_c?: number | null;
  snowfall_cm?: number | null;
  precip_mm?: number | null;
  wind_kmh?: number | null;
  source?: string | null;
}

export interface BerichtEinsatz {
  id: string;
  /** ISO-Zeitpunkt */
  beginn: string;
  ende?: string | null;
  /** cleared | gritted | cleared_gritted | checked_no_action */
  massnahme: string;
  streumittel?: string | null;
  menge?: string | null;
  /** hand | geraet | fahrzeug */
  ausfuehrung?: string | null;
  /** trocken | nass | glaette | schnee | eisregen */
  zustand?: string | null;
  gps: BerichtGps;
  nachgetragen?: boolean | null;
  /** Server-Eingang (ISO) */
  eingang?: string | null;
  pruefcode?: string | null;
  fotos?: number | null;
  /** nur wenn der Betrieb Namen/Kürzel für den Kunden-Link eingeschaltet hat */
  mitarbeiter?: string | null;
  wetter?: BerichtWetter | null;
}

/** Ein schon gemeldeter Einsatz, den der Betrieb danach storniert hat (Korrektur in der nächsten Mail). */
export interface BerichtStorno {
  beginn: string;
  massnahme: string;
}

export interface BerichtObjekt {
  name: string;
  adresse?: string | null;
  auftraggeber?: string | null;
  /** volle Adresse der Nachweis-Seite (Kunden-Link) oder null */
  link?: string | null;
  einsaetze: BerichtEinsatz[];
  stornos?: BerichtStorno[];
  /** Einsätze über der Obergrenze je Mail — kommen mit dem nächsten Bericht */
  weitere?: number;
}

export interface BerichtDaten {
  betrieb: { name: string; farbe?: string | null };
  /** IANA-Zone des Betriebs (Europe/Vienna …); leer = Gerätezeit (nur App-Vorschau) */
  zone?: string | null;
  /** Sprache des Betriebs (ISO 639-1): leer/'de' = Deutsch wie bisher, sonst eine der 14 Mail-Sprachen, unbekannt = Englisch (mailSprache) */
  sprache?: string | null;
  /** Land des Betriebs (ISO 3166-1, z. B. 'US'): Englisch in den USA mit amerikanischen Wörtern, Datum, 12 h und °F/in/mph.
   *  Fehlt es (Server-Daten ohne Land), entscheidet die Zeitzone des Betriebs (US_ZONEN). */
  region?: string | null;
  objekte: BerichtObjekt[];
  abmeldenUrl: string;
  datenschutzUrl: string;
}

export interface ModellZeile {
  zeit: string;
  was: string;
  details: string[];
  gps: { art: BerichtGps; text: string };
  merk: string[];
  pruefcode: string | null;
}

export interface ModellTag {
  tag: string;
  ueberschrift: string;
  zeilen: ModellZeile[];
}

export interface ModellObjekt {
  name: string;
  adresse: string | null;
  zusammenfassung: string;
  tage: ModellTag[];
  weitere: string | null;
  korrekturen: string[];
  link: string | null;
  linkText: string;
}

export interface BerichtModell {
  betreff: string;
  /** unsichtbare Vorschauzeile im Postfach */
  vorschauzeile: string;
  betrieb: string;
  farbe: string;
  titel: string;
  zeitraum: string;
  anrede: string;
  einleitung: string;
  objekte: ModellObjekt[];
  antwort: string;
  warum: string;
  wetterHinweis: string | null;
  abmeldenText: string;
  abmeldenUrl: string;
  datenschutzUrl: string;
  marke: string;
  einsaetze: number;
  stornos: number;
  /** Sprache der Mail — für HTML/Text und den Absender-Namen */
  sprache: MailSprache;
  /** 'en-US': Englisch für einen Betrieb in den USA (sprache bleibt 'en' — Absender, Vorschau); sonst fehlt das Feld */
  variante?: 'en-US';
}

export const MARKE = 'Nachweis erstellt mit WinterDex';
export const STANDARD_FARBE = '#1d4ed8';

// Absender (Entscheidung 15.12.2026): Name „{Betrieb} über WinterDex“, Adresse support@dexware.app; Antworten gehen per
// Reply-To an den Betrieb. Hier, damit Server und Vorschau (App, Dashboard) denselben Namen zeigen.
export const ABSENDER_ADRESSE = 'support@dexware.app';
export const ABSENDER_VORLAGE = '{betrieb} über WinterDex';
/** Absender-Vorlage der englischen Mail */
export const ABSENDER_VORLAGE_EN = '{betrieb} via WinterDex';
/** Ohne Betriebsnamen (oder wenn er nur aus gesperrten Zeichen besteht). */
export const ABSENDER_ERSATZ = 'Dexware Support';
export const ABSENDER_MAX = 70;

/** Sprachen der Mail = Sprachen der App. */
export type MailSprache = 'de' | 'en' | 'cs' | 'da' | 'fr' | 'it' | 'hu' | 'nl' | 'nb' | 'pl' | 'ro' | 'fi' | 'sv' | 'bg';
export const MAIL_SPRACHEN: readonly MailSprache[] = ['de', 'en', 'cs', 'da', 'fr', 'it', 'hu', 'nl', 'nb', 'pl', 'ro', 'fi', 'sv', 'bg'];
/** Sprache der Mail: Deutsch (leer/'de', wie bisher), eine der 14 Sprachen (no/nn → nb) oder Englisch (unbekannte Sprache). */
export function mailSprache(sprache: string | null | undefined): MailSprache {
  // nur ein echter Sprach-Code schaltet um (z. B. nicht der Index aus liste.map(massnahmeText))
  if (typeof sprache !== 'string' || !/^[a-z]{2}$/.test(sprache) || sprache === 'de') return 'de';
  if (sprache === 'no' || sprache === 'nn') return 'nb';
  return (MAIL_SPRACHEN as readonly string[]).includes(sprache) ? (sprache as MailSprache) : 'en';
}

/** Absender-Vorlage je Sprache („{Betrieb} über WinterDex“; Deutsch und Englisch wie bisher). */
export const ABSENDER_VORLAGEN: Readonly<Record<MailSprache, string>> = {
  de: ABSENDER_VORLAGE,
  en: ABSENDER_VORLAGE_EN,
  cs: '{betrieb} přes WinterDex',
  da: '{betrieb} via WinterDex',
  fr: '{betrieb} via WinterDex',
  it: '{betrieb} tramite WinterDex',
  hu: '{betrieb} (WinterDex)',
  nl: '{betrieb} via WinterDex',
  nb: '{betrieb} via WinterDex',
  pl: '{betrieb} przez WinterDex',
  ro: '{betrieb} prin WinterDex',
  fi: '{betrieb} WinterDexin kautta',
  sv: '{betrieb} via WinterDex',
  bg: '{betrieb} чрез WinterDex',
};

function kopfSauber(s: string): string {
  return s.replace(/["<>\r\n\t\\]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Name im Absender: „{betrieb}“ wird ersetzt; ohne Anführungszeichen, spitze Klammern, Zeilenumbrüche (Kopfzeilen-Schutz).
 *  Zu lang → der Betriebsname wird gekürzt, „über WinterDex“ bleibt stehen. Ohne Vorlage: die der Sprache (de wie bisher). */
export function absenderName(betrieb: string | null | undefined, vorlage?: string | null, sprache?: string | null): string {
  const v = kopfSauber(vorlage ?? '') || ABSENDER_VORLAGEN[mailSprache(sprache)];
  const teile = v.split('{betrieb}');
  if (teile.length === 1) return v.length > ABSENDER_MAX ? v.slice(0, ABSENDER_MAX - 1).trimEnd() + '…' : v;
  const b = kopfSauber(betrieb ?? '');
  if (!b) return ABSENDER_ERSATZ;
  const platz = Math.max(8, Math.floor((ABSENDER_MAX - teile.join('').length) / (teile.length - 1)));
  const kurz = b.length <= platz ? b : b.slice(0, platz - 1).trimEnd() + '…';
  return kopfSauber(teile.join(kurz));
}

/** „Von:“ wie im Postfach des Auftraggebers. */
export function absenderAnzeige(betrieb: string | null | undefined, vorlage?: string | null, adresse: string = ABSENDER_ADRESSE, sprache?: string | null): string {
  return `${absenderName(betrieb, vorlage, sprache)} <${adresse}>`;
}
/** Höchstens so viele Einsätze je Mail (Rest im nächsten Bericht; der Link zeigt immer alle). */
export const MAX_EINSAETZE_JE_MAIL = 300;

export const MASSNAHME_TEXT: Record<string, string> = {
  cleared: 'Geräumt',
  gritted: 'Gestreut',
  cleared_gritted: 'Geräumt + gestreut',
  checked_no_action: 'Kontrolliert – keine Maßnahme nötig',
};
export const GPS_TEXT: Record<BerichtGps, string> = {
  vor_ort: 'Vor Ort per GPS bestätigt',
  gps: 'GPS-Stempel vorhanden, am Objekt nicht bestätigt',
  ohne: 'Ohne GPS-Stempel',
};

/** Alle Wörter und Sätze einer Mail-Sprache. */
interface MailTexte {
  massnahme: Record<string, string>;
  massnahmeSonst: string;
  ausfuehrung: Record<string, string>;
  zustand: Record<string, string>;
  /** Streumittel sind deutsch gespeichert (Entscheidung D): bekannte Namen übersetzt, eigene Eingaben unverändert */
  streumittel: Record<string, string>;
  gps: Record<BerichtGps, string>;
  /** Wochentage, Sonntag zuerst */
  wochentag: string[];
  wtKurz: string[];
  /** Zahl mit einer Nachkommastelle („−2,5“ / „−2.5“) */
  komma: string;
  datumKurz: (j: string, m: string, t: string) => string;
  /** Spanne im selben Jahr: Tage im selben Monat bzw. über die Monatsgrenze */
  spanneMonat: (vt: string, bt: string, m: string, j: string) => string;
  spanneJahr: (vt: string, vm: string, bt: string, bm: string, j: string) => string;
  spanneUeberJahr: (von: string, bis: string) => string;
  uhrSpanne: (a: string, b: string) => string;
  uhrAb: (a: string) => string;
  /** über Mitternacht: „(bis Mi 16.12.)“ */
  uhrBis: (a: string, b: string, wt: string, t: string, m: string) => string;
  zeitpunktKurz: (t: string, m: string, uhr: string) => string;
  schneefall: string;
  niederschlag: string;
  wind: string;
  zustandVorOrt: string;
  wetter: string;
  fotos: (n: number) => string;
  erfasstVon: string;
  nachgetragen: string;
  serverEingang: string;
  einsaetze: (n: number) => string;
  storniert: (wt: string, t: string, m: string, j: string, uhr: string, massnahme: string) => string;
  korrektur: string;
  alleVorOrt: string;
  einigeVorOrt: (n: number) => string;
  objektErsatz: string;
  betriebErsatz: string;
  weitere: (n: number) => string;
  linkText: string;
  objekteZahl: (n: number) => string;
  betreffKorrektur: (betrieb: string, objekt: string) => string;
  betreff: (betrieb: string, datum: string, objekt: string) => string;
  einleitungKorrektur: (betrieb: string) => string;
  einleitung: (betrieb: string) => string;
  vorschauKorrektur: (n: number) => string;
  titel: string;
  anrede: string;
  antwort: (betrieb: string) => string;
  warum: (betrieb: string, einObjekt: boolean) => string;
  wetterHinweis: string;
  abmelden: string;
  marke: string;
  // HTML/Text
  lang: string;
  pruefcode: string;
  korrekturMarke: string;
  /** Link-Text zur Datenschutzerklärung; außer Deutsch/Englisch mit Hinweis, dass die Seite englisch ist (es gibt sie nur
   *  deutsch und englisch, rechtsUrl) */
  datenschutz: string;
  /** Trennzeichen der Uhrzeit (fehlt = „:“; Finnisch/Dänisch „.“) */
  uhrTrenner?: string;
  /** Uhrzeit mit 12 Stunden („6:42 AM“, USA); fehlt = 24 h mit führender Null */
  zwoelfStunden?: boolean;
  /** Wetter in °F, Zoll und mph, Streumengen in lb/gal (USA); fehlt = °C, cm, mm, km/h, kg/l */
  imperial?: boolean;
  /** Tag mit Wochentag (fehlt = „Dienstag, 15.12.2026“) */
  tagForm?: (wochentag: string, datum: string) => string;
  /** Doppelpunkt vor Links in der Text-Mail (fehlt = „:“; Französisch mit geschütztem Leerzeichen davor) */
  doppelpunkt?: string;
}

const DE: MailTexte = {
  massnahme: MASSNAHME_TEXT,
  massnahmeSonst: 'Einsatz',
  ausfuehrung: { hand: 'von Hand', geraet: 'mit Gerät', fahrzeug: 'mit Fahrzeug' },
  zustand: { trocken: 'trocken', nass: 'nass', glaette: 'Reif/Glätte', schnee: 'Schnee', eisregen: 'Eisregen' },
  streumittel: {},
  gps: GPS_TEXT,
  wochentag: ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'],
  wtKurz: ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}.–${bt}.${m}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm}.–${bt}.${bm}.${j}`,
  spanneUeberJahr: (von, bis) => `${von}–${bis}`,
  uhrSpanne: (a, b) => `${a}–${b} Uhr`,
  uhrAb: (a) => `ab ${a} Uhr`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} Uhr (bis ${wt} ${t}.${m}.)`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}. ${uhr} Uhr`,
  schneefall: 'Schneefall',
  niederschlag: 'Niederschlag',
  wind: 'Wind',
  zustandVorOrt: 'Zustand vor Ort: ',
  wetter: 'Wetter: ',
  fotos: (n) => (n === 1 ? '1 Foto' : `${n} Fotos`),
  erfasstVon: 'Erfasst von ',
  nachgetragen: 'Nachgetragen',
  serverEingang: 'Server-Eingang ',
  einsaetze: (n) => (n === 1 ? '1 Einsatz' : `${n} Einsätze`),
  storniert: (wt, t, m, j, uhr, massnahme) => `Der Einsatz vom ${wt} ${t}.${m}.${j}, ${uhr} Uhr (${massnahme}) wurde vom Betrieb storniert und gilt nicht mehr.`,
  korrektur: 'Korrektur',
  alleVorOrt: ' · alle vor Ort per GPS bestätigt',
  einigeVorOrt: (n) => ` · ${n} vor Ort per GPS bestätigt`,
  objektErsatz: 'Objekt',
  betriebErsatz: 'Ihr Winterdienst',
  weitere: (n) => `+ ${n === 1 ? '1 Einsatz' : `${n} Einsätze`} mehr – kommen mit dem nächsten Bericht und stehen schon jetzt im Nachweis.`,
  linkText: 'Nachweis mit Fotos ansehen (als PDF speicherbar)',
  objekteZahl: (n) => `${n} Objekte`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: Korrektur zum Winterdienst-Nachweis – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: Winterdienst-Nachweis ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} hat einen schon gemeldeten Einsatz storniert:`,
  einleitung: (betrieb) => `${betrieb} hat diese Winterdienst-Einsätze dokumentiert:`,
  vorschauKorrektur: (n) => `Korrektur: ${n === 1 ? '1 Einsatz storniert' : `${n} Einsätze storniert`}`,
  titel: 'Winterdienst-Nachweis',
  anrede: 'Guten Tag,',
  antwort: (betrieb) => `Fragen zu einem Einsatz? Antworten Sie einfach auf diese Mail – die Antwort geht direkt an ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Sie bekommen diese Mail automatisch nach Tagen mit Einsatz, weil ${betrieb} Ihnen die Nachweise für ${einObjekt ? 'dieses Objekt' : 'diese Objekte'} schickt. An Tagen ohne Einsatz kommt keine Mail.`,
  wetterHinweis: 'Die Wetterangaben wurden zum Einsatzzeitpunkt automatisch abgerufen (Wetterdienst-Daten, keine Messung vor Ort).',
  abmelden: 'Keine Nachweis-Mails mehr? Hier abmelden',
  marke: MARKE,
  lang: 'de',
  pruefcode: 'Prüfcode',
  korrekturMarke: 'Korrektur: ',
  datenschutz: 'Datenschutz',
};

const MONAT_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** „05“ → „5“, Monat „12“ → „Dec“ */
const tagEn = (t: string) => String(Number(t));
const monatEn = (m: string) => MONAT_EN[Number(m) - 1] ?? m;

const EN: MailTexte = {
  massnahme: { cleared: 'Cleared', gritted: 'Gritted', cleared_gritted: 'Cleared + gritted', checked_no_action: 'Checked – no action needed' },
  massnahmeSonst: 'Job',
  ausfuehrung: { hand: 'by hand', geraet: 'with machine', fahrzeug: 'with vehicle' },
  zustand: { trocken: 'dry', nass: 'wet', glaette: 'frost/ice', schnee: 'snow', eisregen: 'freezing rain' },
  streumittel: { Splitt: 'Grit', Salz: 'Salt', Sole: 'Brine', Granulat: 'Granules', Sonstiges: 'Other' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Confirmed on site by GPS', gps: 'GPS stamp present, not confirmed at the property', ohne: 'No GPS stamp' },
  wochentag: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  wtKurz: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  komma: '.',
  datumKurz: (j, m, t) => `${tagEn(t)} ${monatEn(m)} ${j}`,
  spanneMonat: (vt, bt, m, j) => `${tagEn(vt)}–${tagEn(bt)} ${monatEn(m)} ${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${tagEn(vt)} ${monatEn(vm)} – ${tagEn(bt)} ${monatEn(bm)} ${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `from ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (until ${wt} ${tagEn(t)} ${monatEn(m)})`,
  zeitpunktKurz: (t, m, uhr) => `${tagEn(t)} ${monatEn(m)} ${uhr}`,
  schneefall: 'Snowfall',
  niederschlag: 'Precipitation',
  wind: 'Wind',
  zustandVorOrt: 'Condition on site: ',
  wetter: 'Weather: ',
  fotos: (n) => (n === 1 ? '1 photo' : `${n} photos`),
  erfasstVon: 'Logged by ',
  nachgetragen: 'Added later',
  serverEingang: 'Received by server ',
  einsaetze: (n) => (n === 1 ? '1 job' : `${n} jobs`),
  storniert: (wt, t, m, j, uhr, massnahme) => `The job on ${wt} ${tagEn(t)} ${monatEn(m)} ${j}, ${uhr} (${massnahme}) was cancelled by the company and no longer applies.`,
  korrektur: 'Correction',
  alleVorOrt: ' · all confirmed on site by GPS',
  einigeVorOrt: (n) => ` · ${n} confirmed on site by GPS`,
  objektErsatz: 'Property',
  betriebErsatz: 'Your winter service',
  weitere: (n) => `+ ${n} more ${n === 1 ? 'job' : 'jobs'} – coming with the next report and already in the record.`,
  linkText: 'View the record with photos (can be saved as PDF)',
  objekteZahl: (n) => `${n} properties`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: Correction to the winter service record – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: Winter service record ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} has cancelled a job that was already reported:`,
  einleitung: (betrieb) => `${betrieb} has documented these winter service jobs:`,
  vorschauKorrektur: (n) => `Correction: ${n === 1 ? '1 job cancelled' : `${n} jobs cancelled`}`,
  titel: 'Winter service record',
  anrede: 'Hello,',
  antwort: (betrieb) => `Questions about a job? Just reply to this email – your reply goes directly to ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `You receive this email automatically after days with jobs because ${betrieb} sends you the records for ${einObjekt ? 'this property' : 'these properties'}. No email is sent on days without jobs.`,
  wetterHinweis: 'The weather details were retrieved automatically at the time of the job (weather service data, not measured on site).',
  abmelden: 'No more record emails? Unsubscribe here',
  marke: 'Record created with WinterDex',
  lang: 'en',
  pruefcode: 'Verification code',
  korrekturMarke: 'Correction: ',
  datenschutz: 'Privacy',
};

/** Englisch für Betriebe in den USA: Abweichungen von EN (Wörter wie App/Dashboard/Kunden-Seite en-US, US-Datum, 12 h, °F). */
const EN_US: MailTexte = {
  ...EN,
  massnahme: { ...EN.massnahme, gritted: 'Treated', cleared_gritted: 'Cleared + treated' },
  streumittel: { ...EN.streumittel, Splitt: 'Sand' }, // i18n-ok: gespeicherte deutsche Werte
  datumKurz: (j, m, t) => `${monatEn(m)} ${tagEn(t)}, ${j}`,
  spanneMonat: (vt, bt, m, j) => `${monatEn(m)} ${tagEn(vt)}–${tagEn(bt)}, ${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${monatEn(vm)} ${tagEn(vt)} – ${monatEn(bm)} ${tagEn(bt)}, ${j}`,
  // „6:12–6:38 AM“; über Mittag/Mitternacht beide mit AM/PM („11:50 AM–12:20 PM“)
  uhrSpanne: (a, b) => (a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`),
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (until ${wt} ${monatEn(m)} ${tagEn(t)})`,
  zeitpunktKurz: (t, m, uhr) => `${monatEn(m)} ${tagEn(t)} ${uhr}`,
  storniert: (wt, t, m, j, uhr, massnahme) => `The job on ${wt} ${monatEn(m)} ${tagEn(t)}, ${j}, ${uhr} (${massnahme}) was canceled by the company and no longer applies.`,
  einleitungKorrektur: (betrieb) => `${betrieb} has canceled a job that was already reported:`,
  vorschauKorrektur: (n) => `Correction: ${n === 1 ? '1 job canceled' : `${n} jobs canceled`}`,
  lang: 'en-US',
  zwoelfStunden: true,
  imperial: true,
};

/** Zeitzonen der USA (tzdb zone1970.tab und ältere Namen) — Betrieb in den USA, wenn der Server das Land nicht mitschickt. */
const US_ZONEN: ReadonlySet<string> = new Set([
  'America/New_York', 'America/Detroit', 'America/Kentucky/Louisville', 'America/Kentucky/Monticello', 'America/Indiana/Indianapolis',
  'America/Indiana/Vincennes', 'America/Indiana/Winamac', 'America/Indiana/Marengo', 'America/Indiana/Petersburg', 'America/Indiana/Vevay',
  'America/Chicago', 'America/Indiana/Tell_City', 'America/Indiana/Knox', 'America/Menominee', 'America/North_Dakota/Center',
  'America/North_Dakota/New_Salem', 'America/North_Dakota/Beulah', 'America/Denver', 'America/Boise', 'America/Phoenix',
  'America/Los_Angeles', 'America/Anchorage', 'America/Juneau', 'America/Sitka', 'America/Metlakatla', 'America/Yakutat',
  'America/Nome', 'America/Adak', 'Pacific/Honolulu', 'America/Indianapolis', 'America/Fort_Wayne', 'America/Louisville',
  'America/Knox_IN', 'America/Atka', 'America/Shiprock', 'Navajo', 'US/Eastern', 'US/Central', 'US/Mountain', 'US/Pacific',
  'US/Alaska', 'US/Hawaii', 'US/Arizona', 'US/Michigan', 'US/East-Indiana', 'US/Indiana-Starke', 'US/Aleutian',
]);

/** Betrieb in den USA? Land des Betriebs, sonst seine Zeitzone. */
function inDenUsa(d: BerichtDaten): boolean {
  const r = typeof d.region === 'string' ? d.region.trim().toUpperCase() : '';
  if (/^[A-Z]{2}$/.test(r)) return r === 'US';
  return typeof d.zone === 'string' && US_ZONEN.has(d.zone);
}

// ---------------------------------------------------------------------------------------- weitere Sprachen (16.12.2026)
// Wörter wie die Kunden-Link-Seite (dexware-dashboard src/kunden/texte/<code>.ts: Maßnahmen, GPS, Streumittel, Wetter,
// „Nachgetragen“, Server-Eingang, Prüfcode, Datenschutz, Marke) und die App-Wörterbücher (Zustand, Ausführung).
// Anrede an den Auftraggeber wie dort: fr/it/nl/pl/cs/hu/ro/bg/fi höflich, sv/nb/da „du“. Der Betriebsname wird nie
// gebeugt (pl/cs/fi mit Bezugswort „firma“/„yritys“ davor, sonst als Satzsubjekt oder nach Doppelpunkt).

/** ohne führende Null („05“ → „5“) */
const oz = (s: string) => String(Number(s));
/** Mehrzahl Polnisch: 1 · 2–4 (nicht 12–14) · sonst */
const mzPl = (n: number, eins: string, wenige: string, viele: string) =>
  n === 1 ? eins : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? wenige : viele;
/** Mehrzahl Tschechisch: 1 · 2–4 · sonst */
const mzCs = (n: number, eins: string, wenige: string, viele: string) => (n === 1 ? eins : n >= 2 && n <= 4 ? wenige : viele);
/** Mehrzahl Rumänisch: 1 · 0 und …01–…19 · sonst („20 de …“) */
const mzRo = (n: number, eins: string, wenige: string, viele: string) =>
  n === 1 ? eins : n === 0 || (n % 100 >= 1 && n % 100 <= 19) ? wenige : viele;
/** geschütztes Leerzeichen (französische Typografie vor : und ?) */
const NB = ' ';

const FR: MailTexte = {
  massnahme: { cleared: 'Déneigé', gritted: 'Traité', cleared_gritted: 'Déneigé + traité', checked_no_action: 'Contrôlé — aucune mesure nécessaire' },
  massnahmeSonst: 'Intervention',
  ausfuehrung: { hand: 'à la main', geraet: 'avec machine', fahrzeug: 'avec véhicule' },
  zustand: { trocken: 'sec', nass: 'mouillé', glaette: 'givre/verglas', schnee: 'neige', eisregen: 'pluie verglaçante' },
  streumittel: { Splitt: 'Gravillons', Salz: 'Sel', Sole: 'Saumure', Granulat: 'Granulés', Sonstiges: 'Autre' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Confirmé sur place par GPS', gps: 'Tampon GPS présent, non confirmé sur le site', ohne: 'Sans tampon GPS' },
  wochentag: ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
  wtKurz: ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}/${m}/${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}–${bt}/${m}/${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}/${vm}–${bt}/${bm}/${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `à partir de ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (jusqu’au ${wt} ${t}/${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}/${m} à ${uhr}`,
  schneefall: 'Chute de neige',
  niederschlag: 'Précipitations',
  wind: 'Vent',
  zustandVorOrt: `État sur place${NB}: `,
  wetter: `Météo${NB}: `,
  fotos: (n) => (n === 1 ? '1 photo' : `${n} photos`),
  erfasstVon: 'Saisi par ',
  nachgetragen: 'Saisie a posteriori',
  serverEingang: 'Réception serveur ',
  einsaetze: (n) => (n === 1 ? '1 intervention' : `${n} interventions`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `L’intervention du ${wt} ${t}/${m}/${j} à ${uhr} (${massnahme}) a été annulée par l’entreprise et ne compte plus.`,
  korrektur: 'Correction',
  alleVorOrt: ' · toutes confirmées sur place par GPS',
  einigeVorOrt: (n) => ` · ${n} confirmée${n === 1 ? '' : 's'} sur place par GPS`,
  objektErsatz: 'Site',
  betriebErsatz: 'Votre entreprise de service hivernal',
  weitere: (n) =>
    n === 1
      ? '+ 1 intervention de plus – elle arrivera avec le prochain rapport et figure déjà dans le relevé.'
      : `+ ${n} interventions de plus – elles arriveront avec le prochain rapport et figurent déjà dans le relevé.`,
  linkText: 'Voir le relevé avec photos (enregistrable en PDF)',
  objekteZahl: (n) => `${n} sites`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}${NB}: correction du relevé de service hivernal – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}${NB}: relevé de service hivernal ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} a annulé une intervention déjà signalée${NB}:`,
  einleitung: (betrieb) => `${betrieb} a documenté ces interventions de service hivernal${NB}:`,
  vorschauKorrektur: (n) => `Correction${NB}: ${n === 1 ? '1 intervention annulée' : `${n} interventions annulées`}`,
  titel: 'Relevé de service hivernal',
  anrede: 'Bonjour,',
  antwort: (betrieb) =>
    `Une question sur une intervention${NB}? Répondez simplement à cet e-mail – votre réponse est transmise directement à ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Vous recevez cet e-mail automatiquement après les jours avec intervention, car ${betrieb} vous envoie les justificatifs pour ${einObjekt ? 'ce site' : 'ces sites'}. Aucun e-mail n’est envoyé les jours sans intervention.`,
  wetterHinweis:
    'Les données météo ont été récupérées automatiquement au moment de l’intervention (données d’un service météo, pas de mesure sur place).',
  abmelden: `Vous ne souhaitez plus recevoir ces e-mails${NB}? Se désabonner ici`,
  marke: 'Justificatif créé avec WinterDex',
  lang: 'fr',
  pruefcode: 'Code de vérification',
  korrekturMarke: `Correction${NB}: `,
  datenschutz: 'Confidentialité (en anglais)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
  doppelpunkt: `${NB}:`,
};

const IT: MailTexte = {
  massnahme: { cleared: 'Sgombero', gritted: 'Spargimento', cleared_gritted: 'Sgombero + spargimento', checked_no_action: 'Controllo — nessun intervento necessario' },
  massnahmeSonst: 'Intervento',
  ausfuehrung: { hand: 'a mano', geraet: 'con macchina', fahrzeug: 'con mezzo' },
  zustand: { trocken: 'asciutto', nass: 'bagnato', glaette: 'brina/ghiaccio', schnee: 'neve', eisregen: 'gelicidio' },
  streumittel: { Splitt: 'Graniglia', Salz: 'Sale', Sole: 'Salamoia', Granulat: 'Granulato', Sonstiges: 'Altro' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Confermato sul posto via GPS', gps: 'Timbro GPS presente, non confermato presso l’immobile', ohne: 'Senza timbro GPS' },
  wochentag: ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'],
  wtKurz: ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}/${m}/${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}–${bt}/${m}/${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}/${vm}–${bt}/${bm}/${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `dalle ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (fino a ${wt} ${t}/${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}/${m} alle ${uhr}`,
  schneefall: 'Nevicata',
  niederschlag: 'Precipitazioni',
  wind: 'Vento',
  zustandVorOrt: 'Condizioni sul posto: ',
  wetter: 'Meteo: ',
  fotos: (n) => `${n} foto`,
  erfasstVon: 'Registrato da ',
  nachgetragen: 'Registrato a posteriori',
  serverEingang: 'Ricezione server ',
  einsaetze: (n) => (n === 1 ? '1 intervento' : `${n} interventi`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `L’intervento del ${wt} ${t}/${m}/${j} alle ${uhr} (${massnahme}) è stato annullato dall’azienda e non vale più.`,
  korrektur: 'Correzione',
  alleVorOrt: ' · tutti confermati sul posto via GPS',
  einigeVorOrt: (n) => ` · ${n} confermat${n === 1 ? 'o' : 'i'} sul posto via GPS`,
  objektErsatz: 'Immobile',
  betriebErsatz: 'La Sua azienda di servizio invernale',
  weitere: (n) =>
    n === 1
      ? '+ 1 altro intervento – arriverà con il prossimo rapporto ed è già nel registro.'
      : `+ altri ${n} interventi – arriveranno con il prossimo rapporto e sono già nel registro.`,
  linkText: 'Visualizza il registro con le foto (salvabile in PDF)',
  objekteZahl: (n) => `${n} immobili`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: correzione al registro del servizio invernale – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: registro del servizio invernale ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} ha annullato un intervento già comunicato:`,
  einleitung: (betrieb) => `${betrieb} ha documentato questi interventi di servizio invernale:`,
  vorschauKorrektur: (n) => `Correzione: ${n === 1 ? '1 intervento annullato' : `${n} interventi annullati`}`,
  titel: 'Registro del servizio invernale',
  anrede: 'Buongiorno,',
  antwort: (betrieb) => `Domande su un intervento? Risponda semplicemente a questa e-mail – la risposta arriva direttamente a ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Riceve questa e-mail automaticamente dopo i giorni con interventi, perché ${betrieb} Le invia i registri per ${einObjekt ? 'questo immobile' : 'questi immobili'}. Nei giorni senza interventi non arriva nessuna e-mail.`,
  wetterHinweis:
    'I dati meteo sono stati rilevati automaticamente al momento dell’intervento (dati di un servizio meteo, nessuna misurazione sul posto).',
  abmelden: 'Non desidera più ricevere queste e-mail? Annulli l’iscrizione qui',
  marke: 'Registro creato con WinterDex',
  lang: 'it',
  pruefcode: 'Codice di verifica',
  korrekturMarke: 'Correzione: ',
  datenschutz: 'Privacy (in inglese)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const NL: MailTexte = {
  massnahme: { cleared: 'Geruimd', gritted: 'Gestrooid', cleared_gritted: 'Geruimd + gestrooid', checked_no_action: 'Gecontroleerd — geen maatregel nodig' },
  massnahmeSonst: 'Inzet',
  ausfuehrung: { hand: 'handmatig', geraet: 'met machine', fahrzeug: 'met voertuig' },
  zustand: { trocken: 'droog', nass: 'nat', glaette: 'rijp/gladheid', schnee: 'sneeuw', eisregen: 'ijzel' },
  streumittel: { Splitt: 'Split', Salz: 'Zout', Sole: 'Pekel', Granulat: 'Granulaat', Sonstiges: 'Overig' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Ter plaatse bevestigd via GPS', gps: 'GPS-stempel aanwezig, niet bevestigd bij het object', ohne: 'Zonder GPS-stempel' },
  wochentag: ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag'],
  wtKurz: ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}-${m}-${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}-${m}-${j} – ${bt}-${m}-${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}-${vm}-${j} – ${bt}-${bm}-${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `vanaf ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (tot ${wt} ${t}-${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}-${m} ${uhr}`,
  schneefall: 'Sneeuwval',
  niederschlag: 'Neerslag',
  wind: 'Wind',
  zustandVorOrt: 'Toestand ter plaatse: ',
  wetter: 'Weer: ',
  fotos: (n) => (n === 1 ? '1 foto' : `${n} foto’s`),
  erfasstVon: 'Vastgelegd door ',
  nachgetragen: 'Achteraf vastgelegd',
  serverEingang: 'Serverontvangst ',
  einsaetze: (n) => (n === 1 ? '1 inzet' : `${n} inzetten`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `De inzet van ${wt} ${t}-${m}-${j} om ${uhr} (${massnahme}) is door het bedrijf geannuleerd en telt niet meer.`,
  korrektur: 'Correctie',
  alleVorOrt: ' · alle ter plaatse bevestigd via GPS',
  einigeVorOrt: (n) => ` · ${n} ter plaatse bevestigd via GPS`,
  objektErsatz: 'Object',
  betriebErsatz: 'Uw winterdienstbedrijf',
  weitere: (n) =>
    n === 1
      ? '+ 1 inzet meer – volgt met het volgende verslag en staat al in het online verslag.'
      : `+ ${n} inzetten meer – volgen met het volgende verslag en staan al in het online verslag.`,
  linkText: 'Verslag met foto’s bekijken (op te slaan als PDF)',
  objekteZahl: (n) => `${n} objecten`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: correctie op het winterdienstverslag – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: winterdienstverslag ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} heeft een al gemelde inzet geannuleerd:`,
  einleitung: (betrieb) => `${betrieb} heeft deze winterdienstinzetten vastgelegd:`,
  vorschauKorrektur: (n) => `Correctie: ${n === 1 ? '1 inzet geannuleerd' : `${n} inzetten geannuleerd`}`,
  titel: 'Winterdienstverslag',
  anrede: 'Goedendag,',
  antwort: (betrieb) => `Vragen over een inzet? Beantwoord deze e-mail gewoon – uw antwoord gaat rechtstreeks naar ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `U ontvangt deze e-mail automatisch na dagen met een inzet, omdat ${betrieb} u de verslagen voor ${einObjekt ? 'dit object' : 'deze objecten'} stuurt. Op dagen zonder inzet komt er geen e-mail.`,
  wetterHinweis:
    'De weergegevens zijn op het moment van de inzet automatisch opgehaald (gegevens van een weerdienst, geen meting ter plaatse).',
  abmelden: 'Geen verslagmails meer ontvangen? Hier afmelden',
  marke: 'Verslag gemaakt met WinterDex',
  lang: 'nl',
  pruefcode: 'Controlecode',
  korrekturMarke: 'Correctie: ',
  datenschutz: 'Privacyverklaring (Engelstalig)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const PL: MailTexte = {
  massnahme: { cleared: 'Odśnieżono', gritted: 'Posypano', cleared_gritted: 'Odśnieżono + posypano', checked_no_action: 'Sprawdzono — działania zbędne' },
  massnahmeSonst: 'Zlecenie',
  ausfuehrung: { hand: 'ręcznie', geraet: 'maszyną', fahrzeug: 'pojazdem' },
  zustand: { trocken: 'sucho', nass: 'mokro', glaette: 'szron/lód', schnee: 'śnieg', eisregen: 'marznący deszcz' },
  streumittel: { Splitt: 'Grys', Salz: 'Sól', Sole: 'Solanka', Granulat: 'Granulat', Sonstiges: 'Inne' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Potwierdzone na miejscu przez GPS', gps: 'Jest pieczątka GPS, bez potwierdzenia przy obiekcie', ohne: 'Bez pieczątki GPS' },
  wochentag: ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'],
  wtKurz: ['niedz.', 'pon.', 'wt.', 'śr.', 'czw.', 'pt.', 'sob.'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}–${bt}.${m}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm}–${bt}.${bm}.${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `od ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (do ${wt} ${t}.${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}, godz. ${uhr}`,
  schneefall: 'Opady śniegu',
  niederschlag: 'Opady',
  wind: 'Wiatr',
  zustandVorOrt: 'Stan na miejscu: ',
  wetter: 'Pogoda: ',
  fotos: (n) => `${n} ${mzPl(n, 'zdjęcie', 'zdjęcia', 'zdjęć')}`,
  erfasstVon: 'Zapisane przez ',
  nachgetragen: 'Wpisano później',
  serverEingang: 'Odebrano na serwerze ',
  einsaetze: (n) => `${n} ${mzPl(n, 'zlecenie', 'zlecenia', 'zleceń')}`,
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Zlecenie z dnia ${wt} ${t}.${m}.${j}, godz. ${uhr} (${massnahme}), zostało anulowane przez firmę i nie jest już ważne.`,
  korrektur: 'Korekta',
  alleVorOrt: ' · wszystkie potwierdzone na miejscu przez GPS',
  einigeVorOrt: (n) => ` · ${n} ${mzPl(n, 'potwierdzone', 'potwierdzone', 'potwierdzonych')} na miejscu przez GPS`,
  objektErsatz: 'Obiekt',
  betriebErsatz: 'Zimowe utrzymanie',
  weitere: (n) =>
    `+ ${n} ${mzPl(n, 'kolejne zlecenie', 'kolejne zlecenia', 'kolejnych zleceń')} – ${mzPl(n, 'przyjdzie', 'przyjdą', 'przyjdzie')} z następnym raportem, a w raporcie online ${mzPl(n, 'jest', 'są', 'jest')} już teraz.`,
  linkText: 'Zobacz raport ze zdjęciami (można zapisać jako PDF)',
  objekteZahl: (n) => `${n} ${mzPl(n, 'obiekt', 'obiekty', 'obiektów')}`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: korekta raportu z zimowego utrzymania – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: raport z zimowego utrzymania ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `Firma ${betrieb} anulowała zlecenie, które zostało już zgłoszone:`,
  einleitung: (betrieb) => `Firma ${betrieb} udokumentowała te zlecenia zimowego utrzymania:`,
  vorschauKorrektur: (n) => `Korekta: ${n} ${mzPl(n, 'zlecenie anulowane', 'zlecenia anulowane', 'zleceń anulowanych')}`,
  titel: 'Raport z zimowego utrzymania',
  anrede: 'Dzień dobry,',
  antwort: (betrieb) =>
    `Pytania dotyczące zlecenia? Wystarczy odpowiedzieć na tę wiadomość – odpowiedź trafi bezpośrednio do firmy ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Otrzymują Państwo tę wiadomość automatycznie po dniach ze zleceniami, ponieważ firma ${betrieb} przesyła Państwu raporty dla ${einObjekt ? 'tego obiektu' : 'tych obiektów'}. W dni bez zleceń wiadomość nie jest wysyłana.`,
  wetterHinweis: 'Dane pogodowe zostały pobrane automatycznie w chwili wykonania zlecenia (dane serwisu pogodowego, nie pomiar na miejscu).',
  abmelden: 'Nie chcą Państwo więcej otrzymywać tych e-maili? Rezygnacja tutaj',
  marke: 'Raport utworzony w WinterDex',
  lang: 'pl',
  pruefcode: 'Kod weryfikacyjny',
  korrekturMarke: 'Korekta: ',
  datenschutz: 'Polityka prywatności (po angielsku)',
};

const CS: MailTexte = {
  massnahme: { cleared: 'Odklizeno', gritted: 'Posypáno', cleared_gritted: 'Odklizeno + posypáno', checked_no_action: 'Zkontrolováno – zásah není nutný' },
  massnahmeSonst: 'Zásah',
  ausfuehrung: { hand: 'ručně', geraet: 'strojem', fahrzeug: 'vozidlem' },
  zustand: { trocken: 'sucho', nass: 'mokro', glaette: 'námraza/náledí', schnee: 'sníh', eisregen: 'mrznoucí déšť' },
  streumittel: { Splitt: 'Drť', Salz: 'Sůl', Sole: 'Solanka', Granulat: 'Granulát', Sonstiges: 'Jiné' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Potvrzeno na místě pomocí GPS', gps: 'Razítko GPS je k dispozici, u objektu nepotvrzeno', ohne: 'Bez razítka GPS' },
  wochentag: ['Neděle', 'Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota'],
  wtKurz: ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'],
  komma: ',',
  datumKurz: (j, m, t) => `${oz(t)}. ${oz(m)}. ${j}`,
  spanneMonat: (vt, bt, m, j) => `${oz(vt)}.–${oz(bt)}. ${oz(m)}. ${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${oz(vt)}. ${oz(vm)}. – ${oz(bt)}. ${oz(bm)}. ${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `od ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (do ${wt} ${oz(t)}. ${oz(m)}.)`,
  zeitpunktKurz: (t, m, uhr) => `${oz(t)}. ${oz(m)}. v ${uhr}`,
  schneefall: 'Sněžení',
  niederschlag: 'Srážky',
  wind: 'Vítr',
  zustandVorOrt: 'Stav na místě: ',
  wetter: 'Počasí: ',
  fotos: (n) => `${n} ${mzCs(n, 'fotka', 'fotky', 'fotek')}`,
  erfasstVon: 'Zaznamenal(a): ',
  nachgetragen: 'Zaznamenáno dodatečně',
  serverEingang: 'Přijato serverem ',
  einsaetze: (n) => `${n} ${mzCs(n, 'zásah', 'zásahy', 'zásahů')}`,
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Zásah ze dne ${wt} ${oz(t)}. ${oz(m)}. ${j} v ${uhr} (${massnahme}) firma zrušila a již neplatí.`,
  korrektur: 'Oprava',
  alleVorOrt: ' · všechny potvrzeny na místě pomocí GPS',
  einigeVorOrt: (n) => ` · ${n} ${mzCs(n, 'potvrzen', 'potvrzeny', 'potvrzeno')} na místě pomocí GPS`,
  objektErsatz: 'Objekt',
  betriebErsatz: 'Zimní údržba',
  weitere: (n) =>
    `+ ${n} ${mzCs(n, 'další zásah', 'další zásahy', 'dalších zásahů')} – ${mzCs(n, 'přijde', 'přijdou', 'přijde')} s příští zprávou a už teď ${mzCs(n, 'je', 'jsou', 'je')} v dokladu online.`,
  linkText: 'Zobrazit doklad s fotkami (lze uložit jako PDF)',
  objekteZahl: (n) => `${n} ${mzCs(n, 'objekt', 'objekty', 'objektů')}`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: oprava dokladu o zimní údržbě – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: doklad o zimní údržbě ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `Firma ${betrieb} zrušila již nahlášený zásah:`,
  einleitung: (betrieb) => `Firma ${betrieb} zdokumentovala tyto zásahy zimní údržby:`,
  vorschauKorrektur: (n) => `Oprava: ${n} ${mzCs(n, 'zásah zrušen', 'zásahy zrušeny', 'zásahů zrušeno')}`,
  titel: 'Doklad o zimní údržbě',
  anrede: 'Dobrý den,',
  antwort: (betrieb) => `Máte dotaz k zásahu? Stačí odpovědět na tento e-mail – odpověď půjde přímo firmě ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Tento e-mail dostáváte automaticky po dnech se zásahem, protože vám firma ${betrieb} posílá doklady k ${einObjekt ? 'tomuto objektu' : 'těmto objektům'}. Ve dnech bez zásahu žádný e-mail nepřijde.`,
  wetterHinweis: 'Údaje o počasí byly načteny automaticky v době zásahu (data meteorologické služby, ne měření na místě).',
  abmelden: 'Nechcete už dostávat e-maily s doklady? Odhlásit zde',
  marke: 'Doklad vytvořen v aplikaci WinterDex',
  lang: 'cs',
  pruefcode: 'Ověřovací kód',
  korrekturMarke: 'Oprava: ',
  datenschutz: 'Ochrana osobních údajů (anglicky)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const HU: MailTexte = {
  massnahme: { cleared: 'Eltakarítva', gritted: 'Leszórva', cleared_gritted: 'Eltakarítva + leszórva', checked_no_action: 'Ellenőrizve – nincs teendő' },
  massnahmeSonst: 'Munka',
  ausfuehrung: { hand: 'kézzel', geraet: 'géppel', fahrzeug: 'járművel' },
  zustand: { trocken: 'száraz', nass: 'nedves', glaette: 'dér/síkosság', schnee: 'hó', eisregen: 'ónos eső' },
  streumittel: { Splitt: 'Zúzalék', Salz: 'Só', Sole: 'Sólé', Granulat: 'Granulátum', Sonstiges: 'Egyéb' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Helyszínen GPS-szel megerősítve', gps: 'GPS-bélyegző megvan, az ingatlannál nincs megerősítve', ohne: 'GPS-bélyegző nélkül' },
  wochentag: ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'],
  // Abkürzungen (V, H, K …) wären mehrdeutig — mitten im Satz steht der volle Name
  wtKurz: ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'],
  komma: ',',
  datumKurz: (j, m, t) => `${j}. ${m}. ${t}.`,
  spanneMonat: (vt, bt, m, j) => `${j}. ${m}. ${vt}–${bt}.`,
  spanneJahr: (vt, vm, bt, bm, j) => `${j}. ${vm}. ${vt}. – ${bm}. ${bt}.`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `kezdés: ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (vége: ${m}. ${t}., ${wt})`,
  zeitpunktKurz: (t, m, uhr) => `${m}. ${t}. ${uhr}`,
  schneefall: 'Havazás',
  niederschlag: 'Csapadék',
  wind: 'Szél',
  zustandVorOrt: 'Helyszíni állapot: ',
  wetter: 'Időjárás: ',
  fotos: (n) => `${n} fotó`,
  erfasstVon: 'Rögzítette: ',
  nachgetragen: 'Utólag rögzítve',
  serverEingang: 'Szerverre érkezés: ',
  einsaetze: (n) => `${n} munka`,
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `A ${j}. ${m}. ${t}. (${wt}) ${uhr} órakor végzett munkát (${massnahme}) a cég sztornózta, így már nem érvényes.`,
  korrektur: 'Javítás',
  alleVorOrt: ' · mind helyszínen GPS-szel megerősítve',
  einigeVorOrt: (n) => ` · ${n} helyszínen GPS-szel megerősítve`,
  objektErsatz: 'Ingatlan',
  betriebErsatz: 'Téli üzemeltetés',
  weitere: (n) => `+ még ${n} munka – a következő jelentéssel érkezik, és már most szerepel az online igazolásban.`,
  linkText: 'Igazolás megtekintése fotókkal (PDF-ként menthető)',
  objekteZahl: (n) => `${n} ingatlan`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: javítás a téli üzemeltetési igazoláshoz – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: téli üzemeltetési igazolás ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} sztornózott egy már bejelentett munkát:`,
  einleitung: (betrieb) => `${betrieb} az alábbi téli üzemeltetési munkákat rögzítette:`,
  vorschauKorrektur: (n) => `Javítás: ${n} munka sztornózva`,
  titel: 'Téli üzemeltetési igazolás',
  anrede: 'Jó napot kívánunk!',
  antwort: (betrieb) =>
    `Kérdése van egy munkával kapcsolatban? Egyszerűen válaszoljon erre az e-mailre – a válasz közvetlenül ide érkezik: ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Ezt az e-mailt automatikusan kapja azokon a napokon, amikor munka történt, mert ${betrieb} küldi Önnek ${einObjekt ? 'ennek az ingatlannak' : 'ezeknek az ingatlanoknak'} az igazolásait. Munka nélküli napokon nem érkezik e-mail.`,
  wetterHinweis:
    'Az időjárási adatok a munka időpontjában automatikus lekérdezésből származnak (időjárási szolgálat adatai, nem helyszíni mérés).',
  abmelden: 'Nem szeretne több igazoló e-mailt? Leiratkozás itt',
  marke: 'Az igazolás a WinterDexszel készült',
  lang: 'hu',
  pruefcode: 'Ellenőrző kód:',
  korrekturMarke: 'Javítás: ',
  datenschutz: 'Adatvédelem (angol nyelvű)',
  tagForm: (wt, datum) => `${datum}, ${wt}`,
};

const RO: MailTexte = {
  massnahme: { cleared: 'Deszăpezit', gritted: 'Antiderapant', cleared_gritted: 'Deszăpezit + antiderapant', checked_no_action: 'Verificat – nicio măsură necesară' },
  massnahmeSonst: 'Intervenție',
  ausfuehrung: { hand: 'manual', geraet: 'cu utilaj', fahrzeug: 'cu vehicul' },
  zustand: { trocken: 'uscat', nass: 'umed', glaette: 'brumă/polei', schnee: 'zăpadă', eisregen: 'ploaie înghețată' },
  streumittel: { Splitt: 'Criblură', Salz: 'Sare', Sole: 'Saramură', Granulat: 'Granule', Sonstiges: 'Altele' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Confirmat la fața locului prin GPS', gps: 'Ștampilă GPS prezentă, neconfirmată la obiectiv', ohne: 'Fără ștampilă GPS' },
  wochentag: ['Duminică', 'Luni', 'Marți', 'Miercuri', 'Joi', 'Vineri', 'Sâmbătă'],
  wtKurz: ['dum.', 'lun.', 'mar.', 'mie.', 'joi', 'vin.', 'sâm.'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}–${bt}.${m}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm}–${bt}.${bm}.${j}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `de la ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (până ${wt}, ${t}.${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}, ora ${uhr}`,
  schneefall: 'Ninsoare',
  niederschlag: 'Precipitații',
  wind: 'Vânt',
  zustandVorOrt: 'Stare pe teren: ',
  wetter: 'Vreme: ',
  fotos: (n) => `${n} ${mzRo(n, 'fotografie', 'fotografii', 'de fotografii')}`,
  erfasstVon: 'Înregistrat de ',
  nachgetragen: 'Înregistrat ulterior',
  serverEingang: 'Primit de server ',
  einsaetze: (n) => `${n} ${mzRo(n, 'intervenție', 'intervenții', 'de intervenții')}`,
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Intervenția din ${wt} ${t}.${m}.${j}, ora ${uhr} (${massnahme}), a fost anulată de firmă și nu mai este valabilă.`,
  korrektur: 'Corectură',
  alleVorOrt: ' · toate confirmate la fața locului prin GPS',
  einigeVorOrt: (n) => ` · ${n} ${n === 1 ? 'confirmată' : 'confirmate'} la fața locului prin GPS`,
  objektErsatz: 'Obiectiv',
  betriebErsatz: 'Firma de deszăpezire',
  weitere: (n) =>
    n === 1
      ? '+ încă o intervenție – vine cu următorul raport și apare deja în evidența online.'
      : `+ încă ${n} ${mzRo(n, 'intervenție', 'intervenții', 'de intervenții')} – vin cu următorul raport și apar deja în evidența online.`,
  linkText: 'Vedeți evidența cu fotografii (se poate salva ca PDF)',
  objekteZahl: (n) => `${n} ${mzRo(n, 'obiectiv', 'obiective', 'de obiective')}`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: corectură la evidența deszăpezirii – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: evidența deszăpezirii ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} a anulat o intervenție deja raportată:`,
  einleitung: (betrieb) => `${betrieb} a documentat aceste intervenții de deszăpezire:`,
  vorschauKorrektur: (n) =>
    `Corectură: ${n === 1 ? '1 intervenție anulată' : `${n} ${mzRo(n, 'intervenție', 'intervenții', 'de intervenții')} anulate`}`,
  titel: 'Evidența deszăpezirii',
  anrede: 'Bună ziua,',
  antwort: (betrieb) => `Aveți întrebări despre o intervenție? Răspundeți simplu la acest e-mail – răspunsul ajunge direct la ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Primiți acest e-mail automat după zilele cu intervenții, deoarece ${betrieb} vă trimite evidențele pentru ${einObjekt ? 'acest obiectiv' : 'aceste obiective'}. În zilele fără intervenții nu primiți e-mail.`,
  wetterHinweis:
    'Datele meteo au fost preluate automat la momentul intervenției (date ale unui serviciu meteo, nu măsurători la fața locului).',
  abmelden: 'Nu mai doriți e-mailuri cu evidențe? Dezabonare aici',
  marke: 'Evidență creată cu WinterDex',
  lang: 'ro',
  pruefcode: 'Cod de verificare',
  korrekturMarke: 'Corectură: ',
  datenschutz: 'Confidențialitate (în limba engleză)',
};

const BG: MailTexte = {
  massnahme: { cleared: 'Почистено', gritted: 'Посипано', cleared_gritted: 'Почистено + посипано', checked_no_action: 'Проверено — не са нужни мерки' },
  massnahmeSonst: 'Обслужване',
  ausfuehrung: { hand: 'ръчно', geraet: 'с машина', fahrzeug: 'с превозно средство' },
  zustand: { trocken: 'сухо', nass: 'мокро', glaette: 'скреж/заледяване', schnee: 'сняг', eisregen: 'леден дъжд' },
  streumittel: { Splitt: 'Чакъл', Salz: 'Сол', Sole: 'Саламура', Granulat: 'Гранулат', Sonstiges: 'Друго' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Потвърдено на място чрез GPS', gps: 'Има GPS печат, но не е потвърден при обекта', ohne: 'Без GPS печат' },
  wochentag: ['Неделя', 'Понеделник', 'Вторник', 'Сряда', 'Четвъртък', 'Петък', 'Събота'],
  wtKurz: ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j} г.`,
  spanneMonat: (vt, bt, m, j) => `${vt}–${bt}.${m}.${j} г.`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm} – ${bt}.${bm}.${j} г.`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `от ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (до ${wt}, ${t}.${m})`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}, ${uhr} ч.`,
  schneefall: 'Снеговалеж',
  niederschlag: 'Валежи',
  wind: 'Вятър',
  zustandVorOrt: 'Състояние на място: ',
  wetter: 'Време: ',
  fotos: (n) => (n === 1 ? '1 снимка' : `${n} снимки`),
  erfasstVon: 'Въведено от ',
  nachgetragen: 'Въведено впоследствие',
  serverEingang: 'Получено от сървъра ',
  einsaetze: (n) => (n === 1 ? '1 обслужване' : `${n} обслужвания`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Обслужването от ${wt}, ${t}.${m}.${j} г., ${uhr} ч. (${massnahme}) е анулирано от фирмата и вече не важи.`,
  korrektur: 'Корекция',
  alleVorOrt: ' · всички потвърдени на място чрез GPS',
  einigeVorOrt: (n) => ` · ${n} ${n === 1 ? 'потвърдено' : 'потвърдени'} на място чрез GPS`,
  objektErsatz: 'Обект',
  betriebErsatz: 'Зимно поддържане',
  weitere: (n) =>
    n === 1
      ? '+ още 1 обслужване – ще дойде със следващия отчет и вече е в протокола онлайн.'
      : `+ още ${n} обслужвания – ще дойдат със следващия отчет и вече са в протокола онлайн.`,
  linkText: 'Вижте протокола със снимки (може да се запази като PDF)',
  objekteZahl: (n) => `${n} обекта`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: корекция на протокола за зимно поддържане – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: протокол за зимно поддържане ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} анулира вече съобщено обслужване:`,
  einleitung: (betrieb) => `${betrieb} документира следните обслужвания по зимното поддържане:`,
  vorschauKorrektur: (n) => `Корекция: ${n === 1 ? '1 анулирано обслужване' : `${n} анулирани обслужвания`}`,
  titel: 'Протокол за зимно поддържане',
  anrede: 'Здравейте,',
  antwort: (betrieb) => `Въпроси за обслужване? Просто отговорете на този имейл – отговорът отива директно до ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Получавате този имейл автоматично след дни с обслужване, защото ${betrieb} ви изпраща протоколите за ${einObjekt ? 'този обект' : 'тези обекти'}. В дни без обслужване не се изпраща имейл.`,
  wetterHinweis:
    'Данните за времето са получени автоматично към момента на обслужването (данни от метеорологична служба, не измерване на място).',
  abmelden: 'Не искате повече имейли с протоколи? Отпишете се тук',
  marke: 'Протоколът е създаден с WinterDex',
  lang: 'bg',
  pruefcode: 'Код за проверка',
  korrekturMarke: 'Корекция: ',
  datenschutz: 'Поверителност (на английски)',
};

const FI: MailTexte = {
  massnahme: { cleared: 'Aurattu', gritted: 'Liukkaudentorjunta', cleared_gritted: 'Aurattu + liukkaudentorjunta', checked_no_action: 'Tarkastettu — ei toimenpidetarvetta' },
  massnahmeSonst: 'Käynti',
  ausfuehrung: { hand: 'käsin', geraet: 'koneella', fahrzeug: 'ajoneuvolla' },
  zustand: { trocken: 'kuiva', nass: 'märkä', glaette: 'kuura/liukkaus', schnee: 'lumi', eisregen: 'jäätävä sade' },
  streumittel: { Splitt: 'Sepeli', Salz: 'Suola', Sole: 'Suolaliuos', Granulat: 'Granulaatti', Sonstiges: 'Muu' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Vahvistettu paikan päällä GPS:llä', gps: 'GPS-leima tallessa, ei vahvistettu kohteessa', ohne: 'Ei GPS-leimaa' },
  wochentag: ['Sunnuntai', 'Maanantai', 'Tiistai', 'Keskiviikko', 'Torstai', 'Perjantai', 'Lauantai'],
  wtKurz: ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la'],
  komma: ',',
  datumKurz: (j, m, t) => `${oz(t)}.${oz(m)}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${oz(vt)}.–${oz(bt)}.${oz(m)}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${oz(vt)}.${oz(vm)}.–${oz(bt)}.${oz(bm)}.${j}`,
  spanneUeberJahr: (von, bis) => `${von}–${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `${a} alkaen`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (päättyi ${wt} ${oz(t)}.${oz(m)}.)`,
  zeitpunktKurz: (t, m, uhr) => `${oz(t)}.${oz(m)}. klo ${uhr}`,
  schneefall: 'Lumisade',
  niederschlag: 'Sademäärä',
  wind: 'Tuuli',
  zustandVorOrt: 'Olosuhteet paikalla: ',
  wetter: 'Sää: ',
  fotos: (n) => (n === 1 ? '1 kuva' : `${n} kuvaa`),
  erfasstVon: 'Kirjaaja: ',
  nachgetragen: 'Kirjattu jälkikäteen',
  serverEingang: 'Palvelimen vastaanotto ',
  einsaetze: (n) => (n === 1 ? '1 käynti' : `${n} käyntiä`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Yritys on perunut käynnin ${wt} ${oz(t)}.${oz(m)}.${j} klo ${uhr} (${massnahme}), eikä se ole enää voimassa.`,
  korrektur: 'Korjaus',
  alleVorOrt: ' · kaikki vahvistettu paikan päällä GPS:llä',
  einigeVorOrt: (n) => ` · ${n} vahvistettu paikan päällä GPS:llä`,
  objektErsatz: 'Kohde',
  betriebErsatz: 'Talvihoito',
  weitere: (n) =>
    n === 1
      ? '+ 1 käynti lisää – tulee seuraavan raportin mukana ja näkyy jo verkkoraportissa.'
      : `+ ${n} käyntiä lisää – tulevat seuraavan raportin mukana ja näkyvät jo verkkoraportissa.`,
  linkText: 'Avaa raportti kuvineen (tallennettavissa PDF:nä)',
  objekteZahl: (n) => `${n} kohdetta`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: korjaus talvihoitoraporttiin – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: talvihoitoraportti ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `Yritys ${betrieb} on perunut jo ilmoitetun käynnin:`,
  einleitung: (betrieb) => `Yritys ${betrieb} on kirjannut nämä talvihoitokäynnit:`,
  vorschauKorrektur: (n) => `Korjaus: ${n === 1 ? '1 käynti peruttu' : `${n} käyntiä peruttu`}`,
  titel: 'Talvihoitoraportti',
  anrede: 'Hyvää päivää,',
  antwort: (betrieb) => `Kysyttävää käynnistä? Vastatkaa vain tähän sähköpostiin – vastaus menee suoraan yritykselle ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Saatte tämän sähköpostin automaattisesti käyntipäivien jälkeen, koska yritys ${betrieb} lähettää teille ${einObjekt ? 'tämän kohteen' : 'näiden kohteiden'} raportit. Päivinä, joina käyntejä ei ole, sähköpostia ei tule.`,
  wetterHinweis: 'Säätiedot haettiin automaattisesti käynnin aikaan (sääpalvelun tietoja, ei mittausta paikan päällä).',
  abmelden: 'Ettekö halua enää raporttisähköposteja? Peruminen tästä',
  marke: 'Raportti luotu WinterDexillä',
  lang: 'fi',
  pruefcode: 'Tarkistuskoodi',
  korrekturMarke: 'Korjaus: ',
  datenschutz: 'Tietosuoja (englanniksi)',
  uhrTrenner: '.',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const SV: MailTexte = {
  massnahme: { cleared: 'Snöröjt', gritted: 'Halkbekämpat', cleared_gritted: 'Snöröjt + halkbekämpat', checked_no_action: 'Kontrollerat – ingen åtgärd behövs' },
  massnahmeSonst: 'Insats',
  ausfuehrung: { hand: 'för hand', geraet: 'med maskin', fahrzeug: 'med fordon' },
  zustand: { trocken: 'torrt', nass: 'vått', glaette: 'rimfrost/halka', schnee: 'snö', eisregen: 'isregn' },
  streumittel: { Splitt: 'Grus', Salz: 'Salt', Sole: 'Saltlösning', Granulat: 'Granulat', Sonstiges: 'Övrigt' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Bekräftad på plats via GPS', gps: 'GPS-stämpel finns, inte bekräftad vid fastigheten', ohne: 'Ingen GPS-stämpel' },
  wochentag: ['Söndag', 'Måndag', 'Tisdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lördag'],
  wtKurz: ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'],
  komma: ',',
  datumKurz: (j, m, t) => `${j}-${m}-${t}`,
  spanneMonat: (vt, bt, m, j) => `${j}-${m}-${vt} – ${j}-${m}-${bt}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${j}-${vm}-${vt} – ${j}-${bm}-${bt}`,
  spanneUeberJahr: (von, bis) => `${von} – ${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `från ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (till ${wt} ${oz(t)}/${oz(m)})`,
  zeitpunktKurz: (t, m, uhr) => `${oz(t)}/${oz(m)} kl. ${uhr}`,
  schneefall: 'Snöfall',
  niederschlag: 'Nederbörd',
  wind: 'Vind',
  zustandVorOrt: 'Underlag på plats: ',
  wetter: 'Väder: ',
  fotos: (n) => (n === 1 ? '1 foto' : `${n} foton`),
  erfasstVon: 'Registrerad av ',
  nachgetragen: 'Registrerad i efterhand',
  serverEingang: 'Mottagen av servern ',
  einsaetze: (n) => (n === 1 ? '1 insats' : `${n} insatser`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Insatsen ${wt} ${j}-${m}-${t} kl. ${uhr} (${massnahme}) har makulerats av företaget och gäller inte längre.`,
  korrektur: 'Rättelse',
  alleVorOrt: ' · alla bekräftade på plats via GPS',
  einigeVorOrt: (n) => ` · ${n} ${n === 1 ? 'bekräftad' : 'bekräftade'} på plats via GPS`,
  objektErsatz: 'Fastighet',
  betriebErsatz: 'Ditt snöröjningsföretag',
  weitere: (n) => `+ ${n === 1 ? '1 insats' : `${n} insatser`} till – kommer med nästa rapport och finns redan i rapporten online.`,
  linkText: 'Visa rapporten med foton (kan sparas som PDF)',
  objekteZahl: (n) => `${n} fastigheter`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: rättelse av vinterunderhållsrapport – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: vinterunderhållsrapport ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} har makulerat en insats som redan rapporterats:`,
  einleitung: (betrieb) => `${betrieb} har dokumenterat de här insatserna för vinterunderhåll:`,
  vorschauKorrektur: (n) => `Rättelse: ${n === 1 ? '1 insats makulerad' : `${n} insatser makulerade`}`,
  titel: 'Vinterunderhållsrapport',
  anrede: 'Hej,',
  antwort: (betrieb) => `Frågor om en insats? Svara bara på det här mejlet – svaret går direkt till ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Du får det här mejlet automatiskt efter dagar med insatser, eftersom ${betrieb} skickar dig rapporterna för ${einObjekt ? 'den här fastigheten' : 'de här fastigheterna'}. Dagar utan insats skickas inget mejl.`,
  wetterHinweis: 'Väderuppgifterna hämtades automatiskt vid tidpunkten för insatsen (data från en vädertjänst, ingen mätning på plats).',
  abmelden: 'Vill du inte längre få rapportmejl? Avsluta här',
  marke: 'Rapport skapad med WinterDex',
  lang: 'sv',
  pruefcode: 'Verifieringskod',
  korrekturMarke: 'Rättelse: ',
  datenschutz: 'Integritetspolicy (på engelska)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const NB_TEXTE: MailTexte = {
  massnahme: { cleared: 'Brøytet', gritted: 'Strødd', cleared_gritted: 'Brøytet + strødd', checked_no_action: 'Kontrollert – ingen tiltak nødvendig' },
  massnahmeSonst: 'Oppdrag',
  ausfuehrung: { hand: 'for hånd', geraet: 'med maskin', fahrzeug: 'med kjøretøy' },
  zustand: { trocken: 'tørt', nass: 'vått', glaette: 'rim/glatte', schnee: 'snø', eisregen: 'isregn' },
  streumittel: { Splitt: 'Strøsand', Salz: 'Salt', Sole: 'Saltlake', Granulat: 'Granulat', Sonstiges: 'Annet' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Bekreftet på stedet med GPS', gps: 'GPS-stempel finnes, ikke bekreftet ved eiendommen', ohne: 'Uten GPS-stempel' },
  wochentag: ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'],
  wtKurz: ['søn.', 'man.', 'tir.', 'ons.', 'tor.', 'fre.', 'lør.'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}.–${bt}.${m}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm}.–${bt}.${bm}.${j}`,
  spanneUeberJahr: (von, bis) => `${von}–${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `fra ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (til ${wt} ${t}.${m}.)`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}. kl. ${uhr}`,
  schneefall: 'Snøfall',
  niederschlag: 'Nedbør',
  wind: 'Vind',
  zustandVorOrt: 'Forhold på stedet: ',
  wetter: 'Vær: ',
  fotos: (n) => (n === 1 ? '1 bilde' : `${n} bilder`),
  erfasstVon: 'Registrert av ',
  nachgetragen: 'Registrert i ettertid',
  serverEingang: 'Mottatt av server ',
  einsaetze: (n) => `${n} oppdrag`,
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Oppdraget ${wt} ${t}.${m}.${j} kl. ${uhr} (${massnahme}) er annullert av firmaet og gjelder ikke lenger.`,
  korrektur: 'Rettelse',
  alleVorOrt: ' · alle bekreftet på stedet med GPS',
  einigeVorOrt: (n) => ` · ${n} bekreftet på stedet med GPS`,
  objektErsatz: 'Eiendom',
  betriebErsatz: 'Brøyte- og strøfirmaet ditt',
  weitere: (n) => `+ ${n} oppdrag til – kommer med neste rapport og står allerede i dokumentasjonen på nett.`,
  linkText: 'Se dokumentasjonen med bilder (kan lagres som PDF)',
  objekteZahl: (n) => `${n} eiendommer`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: rettelse av dokumentasjon av vinterdrift – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: dokumentasjon av vinterdrift ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} har annullert et oppdrag som allerede var meldt:`,
  einleitung: (betrieb) => `${betrieb} har dokumentert disse vinterdriftsoppdragene:`,
  vorschauKorrektur: (n) => `Rettelse: ${n} oppdrag annullert`,
  titel: 'Dokumentasjon av vinterdrift',
  anrede: 'Hei,',
  antwort: (betrieb) => `Spørsmål om et oppdrag? Bare svar på denne e-posten – svaret går direkte til ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Du får denne e-posten automatisk etter dager med oppdrag, fordi ${betrieb} sender deg dokumentasjonen for ${einObjekt ? 'denne eiendommen' : 'disse eiendommene'}. På dager uten oppdrag kommer det ingen e-post.`,
  wetterHinweis: 'Værdataene ble hentet automatisk på tidspunktet for oppdraget (data fra en værtjeneste, ikke målt på stedet).',
  abmelden: 'Vil du ikke lenger få e-post med dokumentasjon? Meld deg av her',
  marke: 'Dokumentasjon laget med WinterDex',
  lang: 'nb',
  pruefcode: 'Kontrollkode',
  korrekturMarke: 'Rettelse: ',
  datenschutz: 'Personvern (på engelsk)',
  tagForm: (wt, datum) => `${wt} ${datum}`,
};

const DA: MailTexte = {
  massnahme: { cleared: 'Ryddet', gritted: 'Strøet', cleared_gritted: 'Ryddet + strøet', checked_no_action: 'Kontrolleret – ingen indsats nødvendig' },
  massnahmeSonst: 'Opgave',
  ausfuehrung: { hand: 'manuelt', geraet: 'med maskine', fahrzeug: 'med køretøj' },
  zustand: { trocken: 'tørt', nass: 'vådt', glaette: 'rimfrost/is', schnee: 'sne', eisregen: 'isslag' },
  streumittel: { Splitt: 'Grus', Salz: 'Salt', Sole: 'Saltlage', Granulat: 'Granulat', Sonstiges: 'Andet' }, // i18n-ok: gespeicherte deutsche Werte
  gps: { vor_ort: 'Bekræftet på stedet via GPS', gps: 'GPS-stempel findes, ikke bekræftet ved ejendommen', ohne: 'Uden GPS-stempel' },
  wochentag: ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag'],
  wtKurz: ['søn.', 'man.', 'tirs.', 'ons.', 'tors.', 'fre.', 'lør.'],
  komma: ',',
  datumKurz: (j, m, t) => `${t}.${m}.${j}`,
  spanneMonat: (vt, bt, m, j) => `${vt}.–${bt}.${m}.${j}`,
  spanneJahr: (vt, vm, bt, bm, j) => `${vt}.${vm}.–${bt}.${bm}.${j}`,
  spanneUeberJahr: (von, bis) => `${von}–${bis}`,
  uhrSpanne: (a, b) => `${a}–${b}`,
  uhrAb: (a) => `fra kl. ${a}`,
  uhrBis: (a, b, wt, t, m) => `${a}–${b} (til ${wt} d. ${t}.${m}.)`,
  zeitpunktKurz: (t, m, uhr) => `${t}.${m}. kl. ${uhr}`,
  schneefall: 'Snefald',
  niederschlag: 'Nedbør',
  wind: 'Vind',
  zustandVorOrt: 'Forhold på stedet: ',
  wetter: 'Vejr: ',
  fotos: (n) => (n === 1 ? '1 foto' : `${n} fotos`),
  erfasstVon: 'Registreret af ',
  nachgetragen: 'Registreret efterfølgende',
  serverEingang: 'Servermodtagelse ',
  einsaetze: (n) => (n === 1 ? '1 opgave' : `${n} opgaver`),
  storniert: (wt, t, m, j, uhr, massnahme) =>
    `Opgaven ${wt} d. ${t}.${m}.${j} kl. ${uhr} (${massnahme}) er annulleret af virksomheden og gælder ikke længere.`,
  korrektur: 'Rettelse',
  alleVorOrt: ' · alle bekræftet på stedet via GPS',
  einigeVorOrt: (n) => ` · ${n} bekræftet på stedet via GPS`,
  objektErsatz: 'Ejendom',
  betriebErsatz: 'Din vintertjeneste',
  weitere: (n) => `+ ${n === 1 ? '1 opgave' : `${n} opgaver`} mere – kommer med næste rapport og står allerede i dokumentationen online.`,
  linkText: 'Se dokumentationen med fotos (kan gemmes som PDF)',
  objekteZahl: (n) => `${n} ejendomme`,
  betreffKorrektur: (betrieb, objekt) => `${betrieb}: rettelse til dokumentation for vintertjeneste – ${objekt}`,
  betreff: (betrieb, datum, objekt) => `${betrieb}: dokumentation for vintertjeneste ${datum} – ${objekt}`,
  einleitungKorrektur: (betrieb) => `${betrieb} har annulleret en opgave, der allerede var meldt:`,
  einleitung: (betrieb) => `${betrieb} har dokumenteret disse vintertjenesteopgaver:`,
  vorschauKorrektur: (n) => `Rettelse: ${n === 1 ? '1 opgave annulleret' : `${n} opgaver annulleret`}`,
  titel: 'Dokumentation for vintertjeneste',
  anrede: 'Hej,',
  antwort: (betrieb) => `Spørgsmål til en opgave? Svar blot på denne mail – svaret går direkte til ${betrieb}.`,
  warum: (betrieb, einObjekt) =>
    `Du får denne mail automatisk efter dage med opgaver, fordi ${betrieb} sender dig dokumentationen for ${einObjekt ? 'denne ejendom' : 'disse ejendomme'}. På dage uden opgaver kommer der ingen mail.`,
  wetterHinweis: 'Vejroplysningerne blev hentet automatisk på tidspunktet for opgaven (data fra en vejrtjeneste, ikke målt på stedet).',
  abmelden: 'Vil du ikke længere modtage dokumentationsmails? Afmeld her',
  marke: 'Dokumentation oprettet med WinterDex',
  lang: 'da',
  pruefcode: 'Kontrolkode',
  korrekturMarke: 'Rettelse: ',
  datenschutz: 'Privatlivspolitik (på engelsk)',
  uhrTrenner: '.',
  tagForm: (wt, datum) => `${wt} d. ${datum}`,
};

const TEXTE: Record<MailSprache, MailTexte> = {
  de: DE,
  en: EN,
  cs: CS,
  da: DA,
  fr: FR,
  it: IT,
  hu: HU,
  nl: NL,
  nb: NB_TEXTE,
  pl: PL,
  ro: RO,
  fi: FI,
  sv: SV,
  bg: BG,
};
/** Texte der Sprache; 'en-US' = Englisch für einen Betrieb in den USA (sonst wie bisher über mailSprache). */
const texte = (sprache?: string | null): MailTexte => (sprache === 'en-US' ? EN_US : TEXTE[mailSprache(sprache)]);
/** Ab so viel Abstand zwischen Ende und Server-Eingang wird der Eingang genannt (Funkloch, spät übertragen). */
const EINGANG_SPAET_MS = 2 * 3600 * 1000;

// ------------------------------------------------------------------------------------------------------------ Zeit
const zwei = (n: number) => String(n).padStart(2, '0');

interface Teile {
  j: number;
  m: number;
  t: number;
  h: number;
  min: number;
}

/** Kalenderteile eines Zeitpunkts in der Zone (ohne Zone: Gerätezeit). null bei ungültigem Zeitpunkt. */
export function zeitTeile(iso: string, zone?: string | null): Teile | null {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  if (zone) {
    try {
      const p: Record<string, string> = {};
      for (const x of new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(d)) p[x.type] = x.value;
      const h = Number(p.hour) % 24;
      return { j: Number(p.year), m: Number(p.month), t: Number(p.day), h, min: Number(p.minute) };
    } catch {
      /* unbekannte Zone → Gerätezeit */
    }
  }
  return { j: d.getFullYear(), m: d.getMonth() + 1, t: d.getDate(), h: d.getHours(), min: d.getMinutes() };
}

const tagSchluessel = (x: Teile) => `${x.j}-${zwei(x.m)}-${zwei(x.t)}`;
const uhr = (x: Teile, T: MailTexte = DE) =>
  T.zwoelfStunden ? `${x.h % 12 || 12}:${zwei(x.min)} ${x.h < 12 ? 'AM' : 'PM'}` : `${zwei(x.h)}${T.uhrTrenner ?? ':'}${zwei(x.min)}`;
const wochentag = (x: Teile) => new Date(Date.UTC(x.j, x.m - 1, x.t, 12)).getUTCDay();

/** JJJJ-MM-TT → „15.12.2026“ (Englisch „15 Dec 2026“) */
export function datumKurz(tag: string, sprache?: string | null): string {
  const m = tag.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? texte(sprache).datumKurz(m[1], m[2], m[3]) : tag;
}

/** JJJJ-MM-TT → „Dienstag, 15.12.2026“ (Englisch „Tuesday, 15 Dec 2026“) */
export function tagLang(tag: string, sprache?: string | null): string {
  const [j, m, t] = tag.split('-').map(Number);
  const T = texte(sprache);
  const wt = T.wochentag[new Date(Date.UTC(j, m - 1, t, 12)).getUTCDay()];
  return T.tagForm ? T.tagForm(wt, datumKurz(tag, sprache)) : `${wt}, ${datumKurz(tag, sprache)}`;
}

/** Spanne zweier Kalendertage: „15.12.2026“ · „14.–15.12.2026“ · „30.11.–01.12.2026“ · „31.12.2026–01.01.2027“
 *  (Englisch „14–15 Dec 2026“ · „30 Nov – 1 Dec 2026“ · „31 Dec 2026 – 1 Jan 2027“) */
export function tagSpanne(von: string, bis: string, sprache?: string | null): string {
  if (von === bis) return datumKurz(von, sprache);
  const T = texte(sprache);
  const [vj, vm, vt] = von.split('-');
  const [bj, bm, bt] = bis.split('-');
  if (vj !== bj) return T.spanneUeberJahr(datumKurz(von, sprache), datumKurz(bis, sprache));
  if (vm !== bm) return T.spanneJahr(vt, vm, bt, bm, bj);
  return T.spanneMonat(vt, bt, bm, bj);
}

/** „04:12–04:38 Uhr“ · „ab 04:12 Uhr“ · „23:50–00:20 Uhr (bis Mi 16.12.)“ (Englisch „04:12–04:38“ · „from 04:12“ · …) */
export function zeitSpanne(beginn: string, ende: string | null | undefined, zone?: string | null, sprache?: string | null): string {
  const T = texte(sprache);
  const a = zeitTeile(beginn, zone);
  if (!a) return '';
  const b = ende ? zeitTeile(ende, zone) : null;
  if (!b) return T.uhrAb(uhr(a, T));
  if (tagSchluessel(a) === tagSchluessel(b)) return T.uhrSpanne(uhr(a, T), uhr(b, T));
  return T.uhrBis(uhr(a, T), uhr(b, T), T.wtKurz[wochentag(b)], zwei(b.t), zwei(b.m));
}

/** „15.12. 09:14 Uhr“ */
function zeitpunktKurz(iso: string, zone: string | null | undefined, T: MailTexte): string {
  const x = zeitTeile(iso, zone);
  return x ? T.zeitpunktKurz(zwei(x.t), zwei(x.m), uhr(x, T)) : '';
}

// ------------------------------------------------------------------------------------------------------------ Texte
function zahl(n: number, T: MailTexte = DE): string {
  const r = Math.round(n * 10) / 10;
  return (Object.is(r, -0) ? 0 : r).toString().replace('.', T.komma).replace('-', '−');
}

/** Wetter wie im Dashboard/auf der Nachweis-Seite: „−2,5 °C · Schneefall 1,5 cm“ (leer = keine Angabe). */
export function wetterText(w: BerichtWetter | null | undefined, sprache?: string | null): string {
  if (!w) return '';
  const T = texte(sprache);
  const t: string[] = [];
  if (T.imperial) {
    // USA wie App/Kunden-Seite: °F und Zoll auf eine Stelle, Niederschlag auf zwei, Wind ganz (Grenze bleibt 20 km/h)
    if (typeof w.temp_c === 'number' && Number.isFinite(w.temp_c)) t.push(`${zahl((w.temp_c * 9) / 5 + 32, T)} °F`);
    if (typeof w.snowfall_cm === 'number' && w.snowfall_cm > 0) t.push(`${T.schneefall} ${zahl(w.snowfall_cm / 2.54, T)} in`);
    else if (typeof w.precip_mm === 'number' && w.precip_mm > 0) t.push(`${T.niederschlag} ${String(Math.round((w.precip_mm / 25.4) * 100) / 100)} in`);
    if (typeof w.wind_kmh === 'number' && w.wind_kmh >= 20) t.push(`${T.wind} ${Math.round(w.wind_kmh / 1.609344)} mph`);
    return t.join(' · ');
  }
  if (typeof w.temp_c === 'number' && Number.isFinite(w.temp_c)) t.push(`${zahl(w.temp_c, T)} °C`);
  if (typeof w.snowfall_cm === 'number' && w.snowfall_cm > 0) t.push(`${T.schneefall} ${zahl(w.snowfall_cm, T)} cm`);
  else if (typeof w.precip_mm === 'number' && w.precip_mm > 0) t.push(`${T.niederschlag} ${zahl(w.precip_mm, T)} mm`);
  if (typeof w.wind_kmh === 'number' && w.wind_kmh >= 20) t.push(`${T.wind} ${zahl(w.wind_kmh, T)} km/h`);
  return t.join(' · ');
}

const sauber = (s: string | null | undefined) => (s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------------------------------------ Streumenge (USA)
// Kleine Kopie der Lese-Regel (App lib/monatsRueckblick.ts rbLeseStreumenge = Dashboard streumenge.ts leseStreumenge;
// diese Datei darf keine Importe haben — scripts/test-auftraggeber-bericht.js prüft beide Leser mit denselben Beispielen)
// und der US-Umrechnung (App lib/streuUS.ts, Dashboard src/lib/masse.ts): 1 lb = 0,45359237 kg, 1 gal = 3,785411784 l.
type MengeEinheit = 'kg' | 'l' | 'g/m²';
const MENGE_EINHEITEN: Record<string, [MengeEinheit, number]> = {
  kg: ['kg', 1], kilo: ['kg', 1], kilos: ['kg', 1], kilogramm: ['kg', 1], t: ['kg', 1000], to: ['kg', 1000], tonne: ['kg', 1000],
  tonnen: ['kg', 1000], g: ['kg', 0.001], gramm: ['kg', 0.001], l: ['l', 1], ltr: ['l', 1], liter: ['l', 1], ml: ['l', 0.001],
  'g/m²': ['g/m²', 1], 'g/m2': ['g/m²', 1], 'g/qm': ['g/m²', 1], 'g/m^2': ['g/m²', 1], 'gr/m²': ['g/m²', 1], 'gr/m2': ['g/m²', 1],
};
const MENGE_US: Record<MengeEinheit, [number, string]> = { kg: [0.45359237, 'lb'], l: [3.785411784, 'gal'], 'g/m²': [453.59237 / 92.90304, 'lb/1000 ft²'] };

function mengeZahl(s: string): number | null {
  const t = s.trim();
  let n: number;
  if (/^\d+(,\d+)?$/.test(t)) n = Number(t.replace(',', '.'));
  else if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
  else if (/^\d+\.\d{1,2}$/.test(t)) n = Number(t);
  else if (/^0\.\d+$/.test(t)) n = Number(t);
  else return null;
  return Number.isFinite(n) ? n : null;
}

/** „12,5 kg“ → { menge: 12.5, einheit: 'kg' }; nicht eindeutig lesbar → null (Regeln wie rbLeseStreumenge) */
export function mengeLesen(text: string | null | undefined): { menge: number; einheit: MengeEinheit } | null {
  if (typeof text !== 'string') return null;
  let t = text.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  t = t.replace(/^(ca\.?|circa|etwa|rund|ungefähr|~)\s*/i, '');
  const m = /^(\d[\d.,]*)\s*([a-zA-Zäöü²^/0-9.]+)$/.exec(t);
  if (!m) return null;
  const zahl = mengeZahl(m[1]);
  if (zahl === null || zahl < 0) return null;
  const e = MENGE_EINHEITEN[m[2].toLowerCase().replace(/\.$/, '')];
  if (!e) return null;
  return { menge: Math.round(zahl * e[1] * 1000) / 1000, einheit: e[0] };
}

/** Streumenge der Zeile: USA lesbare Menge in lb/gal/lb/1000 ft² („ca. 10 kg“ → „~22.05 lb“, „1,5 t“ → „3,306.93 lb“) */
function mengeText(menge: string, T: MailTexte): string {
  if (!T.imperial || !menge) return menge;
  const ca = /^(ca\.?|circa|etwa|rund|ungefähr|approx\.?|approximately|about|around|~)\s*/i;
  const g = mengeLesen(menge.replace(ca, ''));
  if (!g) return menge;
  const [faktor, einheit] = MENGE_US[g.einheit];
  const w = Math.round((g.menge / faktor) * 100) / 100;
  const [ganz, rest] = w.toFixed(2).replace(/\.?0+$/, '').split('.');
  return `${ca.test(menge) ? '~' : ''}${ganz.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${rest ? '.' + rest : ''} ${einheit}`;
}
const kuerzen = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);

export function massnahmeText(a: string, sprache?: string | null): string {
  const T = texte(sprache);
  return T.massnahme[a] ?? T.massnahmeSonst;
}

function zeile(e: BerichtEinsatz, zone: string | null | undefined, T: MailTexte): ModellZeile {
  const details: string[] = [];
  const streuRoh = sauber(e.streumittel);
  const streu = Object.prototype.hasOwnProperty.call(T.streumittel, streuRoh) ? T.streumittel[streuRoh] : streuRoh;
  const menge = mengeText(sauber(e.menge), T);
  if (streu && e.massnahme !== 'checked_no_action') details.push(menge ? `${streu} (${menge})` : streu);
  const aus = e.ausfuehrung ? T.ausfuehrung[e.ausfuehrung] : undefined;
  if (aus) details.push(aus);
  const zu = e.zustand ? T.zustand[e.zustand] : undefined;
  if (zu) details.push(`${T.zustandVorOrt}${zu}`);
  const w = wetterText(e.wetter, T.lang);
  if (w) details.push(`${T.wetter}${w}`);
  const fotos = Math.max(0, Math.floor(Number(e.fotos) || 0));
  if (fotos > 0) details.push(T.fotos(fotos));
  const ma = sauber(e.mitarbeiter);
  if (ma) details.push(`${T.erfasstVon}${kuerzen(ma, 40)}`);

  const merk: string[] = [];
  if (e.nachgetragen) merk.push(T.nachgetragen);
  if (e.eingang) {
    const bezug = Date.parse(e.ende || e.beginn);
    const ein = Date.parse(e.eingang);
    if (Number.isFinite(bezug) && Number.isFinite(ein) && ein - bezug > EINGANG_SPAET_MS) merk.push(`${T.serverEingang}${zeitpunktKurz(e.eingang, zone, T)}`);
  }
  const gps: BerichtGps = e.gps === 'vor_ort' || e.gps === 'gps' ? e.gps : 'ohne';
  const code = sauber(e.pruefcode);
  return {
    zeit: zeitSpanne(e.beginn, e.ende, zone, T.lang),
    was: massnahmeText(e.massnahme, T.lang),
    details,
    gps: { art: gps, text: T.gps[gps] },
    merk,
    pruefcode: /^[0-9a-f]{6,64}$/i.test(code) ? code.slice(0, 12) : null,
  };
}

/** Mail-Inhalt aus den Daten (Server: Edge Function; App: Vorschau). Wirft nie. */
export function berichtModell(d: BerichtDaten): BerichtModell {
  const sprache = mailSprache(d.sprache);
  // Englisch in den USA: eigene Tabelle (für die Hilfen unter dem Namen 'en-US'), Modell-Sprache bleibt 'en'
  const us = sprache === 'en' && inDenUsa(d);
  const sp = us ? 'en-US' : sprache;
  const T = texte(sp);
  const zone = d.zone || null;
  const betrieb = kuerzen(sauber(d.betrieb.name) || T.betriebErsatz, 80);
  const farbe = /^#[0-9a-f]{6}$/i.test(d.betrieb.farbe ?? '') ? (d.betrieb.farbe as string) : STANDARD_FARBE;
  const alleTage = new Set<string>();
  /** Tage der Korrekturen — zählen für Zeitraum/Betreff nur, wenn die Mail sonst nichts enthält */
  const korrekturTage = new Set<string>();
  let nEins = 0;
  let nStorno = 0;

  const objekte: ModellObjekt[] = d.objekte
    .filter((o) => o.einsaetze.length > 0 || (o.stornos?.length ?? 0) > 0)
    .map((o) => {
      const sortiert = [...o.einsaetze].sort((a, b) => Date.parse(a.beginn) - Date.parse(b.beginn) || a.id.localeCompare(b.id));
      const tage = new Map<string, ModellZeile[]>();
      for (const e of sortiert) {
        const x = zeitTeile(e.beginn, zone);
        if (!x) continue;
        const k = tagSchluessel(x);
        alleTage.add(k);
        if (!tage.has(k)) tage.set(k, []);
        tage.get(k)!.push(zeile(e, zone, T));
        nEins++;
      }
      const korrekturen = (o.stornos ?? [])
        .map((s) => {
          const x = zeitTeile(s.beginn, zone);
          if (!x) return '';
          korrekturTage.add(tagSchluessel(x));
          nStorno++;
          return T.storniert(T.wtKurz[wochentag(x)], zwei(x.t), zwei(x.m), String(x.j), uhr(x, T), massnahmeText(s.massnahme, sp));
        })
        .filter(Boolean);
      const weitere = Math.max(0, Math.floor(Number(o.weitere) || 0));
      const n = sortiert.length;
      const vorOrt = sortiert.filter((e) => e.gps === 'vor_ort').length;
      const zusammenfassung =
        n === 0 ? T.korrektur : `${T.einsaetze(n)}${vorOrt === n ? T.alleVorOrt : vorOrt > 0 ? T.einigeVorOrt(vorOrt) : ''}`;
      return {
        name: kuerzen(sauber(o.name) || T.objektErsatz, 120),
        adresse: sauber(o.adresse) || null,
        zusammenfassung,
        tage: [...tage.entries()].map(([tag, zeilen]) => ({ tag, ueberschrift: tagLang(tag, sp), zeilen })),
        weitere: weitere > 0 ? T.weitere(weitere) : null,
        korrekturen,
        link: o.link && /^https:\/\//.test(o.link) ? o.link : null,
        linkText: T.linkText,
      };
    });

  const tage = [...(alleTage.size ? alleTage : korrekturTage)].sort();
  const zeitraum = tage.length === 0 ? '' : tage.length === 1 ? tagLang(tage[0], sp) : tagSpanne(tage[0], tage[tage.length - 1], sp);
  const datum = tage.length === 0 ? '' : tagSpanne(tage[0], tage[tage.length - 1], sp);
  const objektTeil = objekte.length === 1 ? kuerzen(objekte[0].name, 60) : T.objekteZahl(objekte.length);
  const nurKorrektur = nEins === 0 && nStorno > 0;
  const betreff = sauber(nurKorrektur ? T.betreffKorrektur(betrieb, objektTeil) : T.betreff(betrieb, datum, objektTeil));
  const einleitung = nurKorrektur ? T.einleitungKorrektur(betrieb) : T.einleitung(betrieb);
  const vorschauzeile = nurKorrektur
    ? T.vorschauKorrektur(nStorno)
    : `${T.einsaetze(nEins)} · ${objekte.length === 1 ? objekte[0].name : T.objekteZahl(objekte.length)} · ${datum}`;
  const mitWetter = d.objekte.some((o) => o.einsaetze.some((e) => wetterText(e.wetter)));

  return {
    betreff,
    vorschauzeile: kuerzen(sauber(vorschauzeile), 140),
    betrieb,
    farbe,
    titel: T.titel,
    zeitraum,
    anrede: T.anrede,
    einleitung,
    objekte,
    antwort: T.antwort(betrieb),
    warum: T.warum(betrieb, objekte.length === 1),
    wetterHinweis: mitWetter ? T.wetterHinweis : null,
    abmeldenText: T.abmelden,
    abmeldenUrl: d.abmeldenUrl,
    datenschutzUrl: d.datenschutzUrl,
    marke: T.marke,
    einsaetze: nEins,
    stornos: nStorno,
    sprache,
    ...(us ? { variante: 'en-US' as const } : {}),
  };
}

// ------------------------------------------------------------------------------------------------------------ HTML
export function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const GPS_FARBE: Record<BerichtGps, string> = { vor_ort: '#15803d', gps: '#b45309', ohne: '#6b7280' };
const SCHRIFT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

/**
 * Mail als HTML: Tabellen + Inline-Stile (Outlook, Gmail, Apple Mail), höchstens 600 px breit, ohne Bilder, ohne
 * Zählpixel, ohne externe Schriften. Jeder Text geht durch esc().
 */
export function berichtHtml(m: BerichtModell): string {
  const T = texte(m.variante ?? m.sprache);
  const f = esc(m.farbe);
  const objekte = m.objekte
    .map((o) => {
      const tage = o.tage
        .map(
          (t) =>
            `<tr><td style="padding:14px 0 4px;${SCHRIFT}font-size:13px;font-weight:700;color:#374151;">${esc(t.ueberschrift)}</td></tr>` +
            t.zeilen
              .map(
                (z) =>
                  `<tr><td style="padding:8px 0 10px;border-top:1px solid #e5e7eb;${SCHRIFT}">` +
                  `<div style="font-size:15px;color:#111827;"><strong>${esc(z.zeit)}</strong> &nbsp;${esc(z.was)}</div>` +
                  (z.details.length ? `<div style="font-size:13px;color:#4b5563;margin-top:3px;">${z.details.map(esc).join(' · ')}</div>` : '') +
                  `<div style="font-size:13px;margin-top:3px;color:${GPS_FARBE[z.gps.art]};">${z.gps.art === 'vor_ort' ? '&#10003; ' : ''}${esc(z.gps.text)}` +
                  (z.merk.length ? ` <span style="color:#b45309;">· ${z.merk.map(esc).join(' · ')}</span>` : '') +
                  `</div>` +
                  (z.pruefcode ? `<div style="font-size:11px;color:#9ca3af;margin-top:3px;">${T.pruefcode} ${esc(z.pruefcode)}</div>` : '') +
                  `</td></tr>`,
              )
              .join(''),
        )
        .join('');
      const korrekturen = o.korrekturen
        .map(
          (k) =>
            `<tr><td style="padding:10px 12px;background:#fef3c7;border-radius:6px;${SCHRIFT}font-size:13px;color:#92400e;">&#9888; ${esc(T.korrekturMarke)}${esc(k)}</td></tr>`,
        )
        .join('<tr><td style="height:6px;"></td></tr>');
      return (
        `<tr><td style="padding:0 0 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e5e7eb;border-radius:10px;">` +
        `<tr><td style="padding:16px 18px 6px;${SCHRIFT}">` +
        `<div style="font-size:17px;font-weight:700;color:#111827;">${esc(o.name)}</div>` +
        (o.adresse ? `<div style="font-size:13px;color:#6b7280;margin-top:2px;">${esc(o.adresse)}</div>` : '') +
        `<div style="font-size:13px;color:#374151;margin-top:6px;">${esc(o.zusammenfassung)}</div>` +
        `</td></tr>` +
        `<tr><td style="padding:0 18px;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${tage}</table></td></tr>` +
        (o.weitere ? `<tr><td style="padding:4px 18px 0;${SCHRIFT}font-size:13px;color:#6b7280;">${esc(o.weitere)}</td></tr>` : '') +
        (korrekturen ? `<tr><td style="padding:10px 18px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${korrekturen}</table></td></tr>` : '') +
        (o.link
          ? `<tr><td style="padding:14px 18px 18px;"><a href="${esc(o.link)}" style="display:inline-block;background:${f};color:#ffffff;text-decoration:none;${SCHRIFT}font-size:14px;font-weight:700;padding:11px 18px;border-radius:8px;">${esc(o.linkText)}</a></td></tr>`
          : `<tr><td style="height:14px;"></td></tr>`) +
        `</table></td></tr>`
      );
    })
    .join('');

  return (
    `<!DOCTYPE html><html lang="${T.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light"><title>${esc(m.betreff)}</title></head>` +
    `<body style="margin:0;padding:0;background:#f3f4f6;">` +
    `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(m.vorschauzeile)}</div>` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">` +
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:12px;border-top:5px solid ${f};">` +
    `<tr><td style="padding:22px 24px 4px;${SCHRIFT}">` +
    `<div style="font-size:13px;font-weight:700;color:${f};text-transform:uppercase;letter-spacing:.04em;">${esc(m.betrieb)}</div>` +
    `<div style="font-size:22px;font-weight:800;color:#111827;margin-top:4px;">${esc(m.titel)}</div>` +
    (m.zeitraum ? `<div style="font-size:14px;color:#4b5563;margin-top:2px;">${esc(m.zeitraum)}</div>` : '') +
    `</td></tr>` +
    `<tr><td style="padding:16px 24px 8px;${SCHRIFT}font-size:15px;color:#111827;line-height:1.5;">${esc(m.anrede)}<br>${esc(m.einleitung)}</td></tr>` +
    `<tr><td style="padding:8px 24px 0;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${objekte}</table></td></tr>` +
    `<tr><td style="padding:0 24px 18px;${SCHRIFT}font-size:14px;color:#374151;line-height:1.5;">${esc(m.antwort)}</td></tr>` +
    `<tr><td style="padding:16px 24px 22px;border-top:1px solid #e5e7eb;${SCHRIFT}font-size:12px;color:#6b7280;line-height:1.5;">` +
    `${esc(m.warum)}` +
    (m.wetterHinweis ? `<br>${esc(m.wetterHinweis)}` : '') +
    `<br><a href="${esc(m.abmeldenUrl)}" style="color:#6b7280;">${esc(m.abmeldenText)}</a> · <a href="${esc(m.datenschutzUrl)}" style="color:#6b7280;">${esc(T.datenschutz)}</a>` +
    `<br><span style="color:#9ca3af;">${esc(m.marke)}</span>` +
    `</td></tr></table></td></tr></table></body></html>`
  );
}

/** Dieselbe Mail als reiner Text (zweiter Teil der Mail — für Programme ohne HTML und für Spamfilter). */
export function berichtText(m: BerichtModell): string {
  const T = texte(m.variante ?? m.sprache);
  const z: string[] = [m.betrieb, m.titel + (m.zeitraum ? ` – ${m.zeitraum}` : ''), '', m.anrede, m.einleitung, ''];
  for (const o of m.objekte) {
    z.push(`■ ${o.name}`);
    if (o.adresse) z.push(`  ${o.adresse}`);
    z.push(`  ${o.zusammenfassung}`);
    for (const t of o.tage) {
      z.push('', `  ${t.ueberschrift}`);
      for (const r of t.zeilen) {
        z.push(`  • ${r.zeit}  ${r.was}`);
        if (r.details.length) z.push(`    ${r.details.join(' · ')}`);
        z.push(`    ${r.gps.art === 'vor_ort' ? '✓ ' : ''}${r.gps.text}${r.merk.length ? ' · ' + r.merk.join(' · ') : ''}`);
        if (r.pruefcode) z.push(`    ${T.pruefcode} ${r.pruefcode}`);
      }
    }
    if (o.weitere) z.push('', `  ${o.weitere}`);
    for (const k of o.korrekturen) z.push('', `  ⚠ ${T.korrekturMarke}${k}`);
    if (o.link) z.push('', `  ${o.linkText}${T.doppelpunkt ?? ':'}`, `  ${o.link}`);
    z.push('');
  }
  z.push(m.antwort, '', '—', m.warum);
  if (m.wetterHinweis) z.push(m.wetterHinweis);
  const dp = T.doppelpunkt ?? ':';
  z.push(`${m.abmeldenText}${dp} ${m.abmeldenUrl}`, `${T.datenschutz}${dp} ${m.datenschutzUrl}`, m.marke);
  return z.join('\n');
}
