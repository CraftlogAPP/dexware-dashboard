// Texte der öffentlichen Kunden-Seiten (/nachweis, /abmelden) auf Deutsch und Englisch — kleine Text-Tabelle ohne
// Zusatzpaket: flache Schlüssel, Platzhalter {{name}} wie in der App (WinterDex mobile/src/i18n). Deutsch ist Zeichen für
// Zeichen der bisherige Wortlaut der Seiten (geprüft in tests/kunden-sprache.test.mjs); Englisch nach dem Glossar der App
// (Nachweis = record, Einsatz = job, Objekt = property, Betrieb = business, Prüfcode = verification code).
// Keine Rechtsaussagen und keine Werbeversprechen — die Seiten zeigen nur, was dokumentiert ist.

import { ACTION_LABELS } from '../winterdex/types';

export type Sprache = 'de' | 'en';

const de = {
  // ---------------------------------------------------------------- Nachweis-Seite
  'nachweis.titel': 'Winterdienst-Nachweis',
  'nachweis.titelObjekt': 'Winterdienst-Nachweis – {{objekt}}',
  'nachweis.laden': 'Nachweise werden geladen …',
  'nachweis.flaechen': 'Flächen: {{flaechen}}',
  'nachweis.zeitraumAria': 'Zeitraum',
  'nachweis.pdf': 'Als PDF speichern',
  'nachweis.von': 'von',
  'nachweis.bis': 'bis',
  'nachweis.anzeigen': 'Anzeigen',
  'nachweis.zahl.einsatz': 'Einsatz',
  'nachweis.zahl.einsaetze': 'Einsätze',
  'nachweis.zahl.tag': 'Tag mit Einsatz',
  'nachweis.zahl.tage': 'Tage mit Einsatz',
  'nachweis.zahl.vonGesamt': '{{n}} von {{gesamt}}',
  'nachweis.zahl.vorOrt': 'vor Ort per GPS bestätigt',
  'nachweis.zahl.letzter': 'letzter Einsatz',
  'nachweis.zeitraum': 'Zeitraum: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'zzgl. {{n}} stornierter Eintrag (gekennzeichnet)',
  'nachweis.zeitraum.storniertN': 'zzgl. {{n}} stornierte Einträge (gekennzeichnet)',
  'nachweis.zeitraum.laedt': 'wird geladen …',
  'nachweis.gekuerzt': 'Gezeigt werden die neuesten 1.000 Einsätze dieses Zeitraums — für ältere bitte einen kürzeren Zeitraum wählen.',
  'nachweis.fotosGekuerzt': 'Fotos älterer Einsätze dieses Zeitraums sind hier nicht enthalten (höchstens 300 Fotos je Abruf) — bitte einen kürzeren Zeitraum wählen.',
  'nachweis.leer': 'Im gewählten Zeitraum sind keine Einsätze dokumentiert.',
  'nachweis.fotoDialog': 'Foto',
  'nachweis.fotoGross': 'Foto zum Einsatz',

  'zeitraum.saison': 'Saison {{saison}}',
  'zeitraum.eigen': 'Eigener Zeitraum',

  'einsatz.storniert': 'Storniert — vom Betrieb zurückgenommen, zählt nicht als Einsatz',
  'einsatz.nachgetragen': 'Nachgetragen',
  'einsatz.fotoAria': 'Foto {{n}} groß anzeigen',
  'einsatz.fotoAlt': 'Foto {{n}} zum Einsatz',
  'einsatz.weitereFoto1': '{{n}} weiteres Foto liegt beim Betrieb vor',
  'einsatz.weitereFotoN': '{{n}} weitere Fotos liegen beim Betrieb vor',
  'einsatz.pruefcode': 'Prüfcode {{code}}',
  'einsatz.eingang': 'Server-Eingang {{zeit}}',

  'massnahme.cleared': ACTION_LABELS.cleared,
  'massnahme.gritted': ACTION_LABELS.gritted,
  'massnahme.cleared_gritted': ACTION_LABELS.cleared_gritted,
  'massnahme.checked_no_action': ACTION_LABELS.checked_no_action,

  'gps.vor_ort': 'Vor Ort per GPS bestätigt',
  'gps.gps': 'GPS-Stempel vorhanden, am Objekt nicht bestätigt',
  'gps.ohne': 'Ohne GPS-Stempel',

  // gespeicherte Werte der App (GRIT_MATERIALS) — Deutsch zeigt sie unverändert
  'streumittel.Splitt': 'Splitt',
  'streumittel.Salz': 'Salz',
  'streumittel.Sole': 'Sole',
  'streumittel.Granulat': 'Granulat',
  'streumittel.Sonstiges': 'Sonstiges',

  'wetter.schneefall': 'Schneefall {{wert}}',
  'wetter.niederschlag': 'Niederschlag {{wert}}',
  'wetter.wind': 'Wind {{wert}}',

  'zeit.alleOrtszeit': 'Alle Uhrzeiten in Ortszeit{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Alle Uhrzeiten in UTC',

  'pdf.ios': 'Als PDF: im Druckfenster oben auf das Teilen-Symbol tippen → „In Dateien sichern“ (oder direkt per Mail/WhatsApp senden).',
  'pdf.android': 'Als PDF: im Druckdialog oben als Drucker „Als PDF speichern“ wählen.',
  'pdf.sonst': 'Im Druckdialog „Als PDF speichern“ wählen.',

  'fuss.titel': 'Nachweis der dokumentierten Einsätze.',
  'fuss.text':
    'Die Angaben stammen aus der Einsatz-Dokumentation von {{betrieb}}. Server-Eingang und den Abgleich des GPS-Stempels mit dem Objekt-Standort hält der Server beim Eingang fest; jeder Eintrag trägt einen Prüfcode und lässt sich danach nicht mehr ändern — stornierte Einträge bleiben gekennzeichnet sichtbar. Die Wetterlage wurde zum Einsatzzeitpunkt automatisch abgerufen.',
  'fuss.ohneGps': 'GPS-Koordinaten werden hier nicht gezeigt.',
  'fuss.ohneGpsNamen': 'GPS-Koordinaten und Namen der Mitarbeitenden werden hier nicht gezeigt.',
  'fuss.stand': 'Stand: {{zeit}}',
  'fuss.gueltigBis': 'Dieser Link ist gültig bis {{tag}}.',
  'fuss.marke': 'Nachweis erstellt mit {{winterdex}} – die App für den Winterdienst · winterdex.dexware.app',
  'fuss.mehr': 'Weitere Apps für Objektbetreuung und Prüfpflichten:',
  'fuss.datenschutz': 'Datenschutz',
  'fuss.impressum': 'Impressum',

  'ruht.titel': 'Nachweise ruhen derzeit',
  'ruht.text': 'Die Online-Nachweise für {{objekt}} sind im Moment nicht freigeschaltet.',
  'ruht.objektLeer': 'dieses Objekt',
  'ruht.kontakt': 'Bitte wenden Sie sich für Nachweise direkt an {{betrieb}}.',
  'ruht.betriebLeer': 'Ihren Winterdienst-Betrieb',
  'ungueltig.titel': 'Dieser Link ist nicht gültig',
  'ungueltig.text': 'Der Link wurde möglicherweise vom Winterdienst-Betrieb zurückgezogen, ist abgelaufen oder unvollständig kopiert.',
  'ungueltig.tipp': 'Bitte fragen Sie beim Betrieb nach einem aktuellen Link.',
  'keinLink.titel': 'Link unvollständig',
  'keinLink.text': 'Bitte öffnen Sie den vollständigen Link aus der Nachricht Ihres Winterdienst-Betriebs — er endet mit einer langen Zeichenfolge nach „#“.',
  'gedrosselt.titel': 'Bitte kurz warten',
  // Deutsch unverändert auch bei 1 („etwa 1 Minuten“, bisheriger Wortlaut)
  'gedrosselt.text1': 'Von diesem Anschluss kamen sehr viele Abrufe in kurzer Zeit. Bitte versuchen Sie es in etwa {{n}} Minuten erneut.',
  'gedrosselt.textN': 'Von diesem Anschluss kamen sehr viele Abrufe in kurzer Zeit. Bitte versuchen Sie es in etwa {{n}} Minuten erneut.',
  'fehler.titel': 'Gerade nicht erreichbar',
  'fehler.text': 'Die Nachweise können im Moment nicht geladen werden. Bitte versuchen Sie es in einigen Minuten erneut.',
  'fehler.knopf': 'Erneut versuchen',

  // ---------------------------------------------------------------- Abmelde-Seite der Nachweis-Mails
  'abm.seitenTitel': 'Nachweis-Mails abbestellen',
  'abm.keinLink.titel': 'Link unvollständig',
  'abm.keinLink.text': 'Bitte den Abmelde-Link vollständig aus der Mail öffnen (ganz unten in der Nachweis-Mail).',
  'abm.start.titel': 'Nachweis-Mails abbestellen',
  'abm.start.text': 'Sie bekommen nach Tagen mit Winterdienst-Einsatz automatisch einen Nachweis per Mail. Möchten Sie diese Mails nicht mehr bekommen?',
  'abm.knopf': 'Abbestellen',
  'abm.moment': 'Einen Moment …',
  'abm.ab.titel': 'Abbestellt',
  'abm.ab.text': 'Sie bekommen keine Nachweis-Mails{{vonBetrieb}} mehr{{anAdresse}}. Die Nachweise selbst bleiben beim Betrieb gespeichert.',
  'abm.vonBetrieb': ' von {{betrieb}}',
  'abm.anAdresse': ' (an {{email}})',
  'abm.wieder': 'Doch wieder anmelden',
  'abm.aktiv.titel': 'Wieder angemeldet',
  'abm.aktiv.text': 'Sie bekommen die Nachweis-Mails{{vonBetrieb}} wieder – nach jedem Tag mit Einsatz eine Mail.',
  'abm.gesperrt.titel': 'Keine Nachweis-Mails mehr',
  'abm.gesperrt.text': 'An diese Adresse gehen keine Nachweis-Mails{{vonBetrieb}} mehr. Bei Fragen wenden Sie sich bitte direkt an den Betrieb.',
  'abm.ungueltig.titel': 'Dieser Link ist nicht gültig',
  'abm.ungueltig.text': 'Der Abmelde-Link ist unvollständig oder nicht mehr aktiv.',
  'abm.fehler.titel': 'Gerade nicht möglich',
  'abm.fehler.text': 'Bitte versuchen Sie es in ein paar Minuten noch einmal.',
  'abm.zurueck': 'Zurück',
  'abm.fuss': 'Nachweis erstellt mit WinterDex',
} as const;

export type TextSchluessel = keyof typeof de;

const en: Record<TextSchluessel, string> = {
  'nachweis.titel': 'Winter service record',
  'nachweis.titelObjekt': 'Winter service record – {{objekt}}',
  'nachweis.laden': 'Loading records …',
  'nachweis.flaechen': 'Areas: {{flaechen}}',
  'nachweis.zeitraumAria': 'Period',
  'nachweis.pdf': 'Save as PDF',
  'nachweis.von': 'from',
  'nachweis.bis': 'to',
  'nachweis.anzeigen': 'Show',
  'nachweis.zahl.einsatz': 'job',
  'nachweis.zahl.einsaetze': 'jobs',
  'nachweis.zahl.tag': 'day with a job',
  'nachweis.zahl.tage': 'days with jobs',
  'nachweis.zahl.vonGesamt': '{{n}} of {{gesamt}}',
  'nachweis.zahl.vorOrt': 'confirmed on site by GPS',
  'nachweis.zahl.letzter': 'latest job',
  'nachweis.zeitraum': 'Period: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'plus {{n}} cancelled entry (marked)',
  'nachweis.zeitraum.storniertN': 'plus {{n}} cancelled entries (marked)',
  'nachweis.zeitraum.laedt': 'loading …',
  'nachweis.gekuerzt': 'Showing the latest 1,000 jobs in this period — for older ones, please choose a shorter period.',
  'nachweis.fotosGekuerzt': 'Photos of older jobs in this period are not included here (at most 300 photos per request) — please choose a shorter period.',
  'nachweis.leer': 'No jobs are documented for the selected period.',
  'nachweis.fotoDialog': 'Photo',
  'nachweis.fotoGross': 'Photo of the job',

  'zeitraum.saison': 'Season {{saison}}',
  'zeitraum.eigen': 'Custom period',

  'einsatz.storniert': 'Cancelled — withdrawn by the business, does not count as a job',
  'einsatz.nachgetragen': 'Recorded afterwards',
  'einsatz.fotoAria': 'Show photo {{n}} full size',
  'einsatz.fotoAlt': 'Photo {{n}} of the job',
  'einsatz.weitereFoto1': '{{n}} more photo is held by the business',
  'einsatz.weitereFotoN': '{{n}} more photos are held by the business',
  'einsatz.pruefcode': 'Verification code {{code}}',
  'einsatz.eingang': 'Received by server {{zeit}}',

  'massnahme.cleared': 'Cleared',
  'massnahme.gritted': 'Gritted',
  'massnahme.cleared_gritted': 'Cleared + gritted',
  'massnahme.checked_no_action': 'Checked — no action needed',

  'gps.vor_ort': 'Confirmed on site by GPS',
  'gps.gps': 'GPS stamp present, not confirmed at the property',
  'gps.ohne': 'No GPS stamp',

  'streumittel.Splitt': 'Grit',
  'streumittel.Salz': 'Salt',
  'streumittel.Sole': 'Brine',
  'streumittel.Granulat': 'Granules',
  'streumittel.Sonstiges': 'Other',

  'wetter.schneefall': 'Snowfall {{wert}}',
  'wetter.niederschlag': 'Precipitation {{wert}}',
  'wetter.wind': 'Wind {{wert}}',

  'zeit.alleOrtszeit': 'All times in local time{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'All times in UTC',

  'pdf.ios': 'To save as PDF: in the print window, tap the share icon at the top → “Save to Files” (or send it directly by email/WhatsApp).',
  'pdf.android': 'To save as PDF: in the print dialog, choose “Save as PDF” as the printer at the top.',
  'pdf.sonst': 'In the print dialog, choose “Save as PDF”.',

  'fuss.titel': 'Record of documented jobs.',
  'fuss.text':
    'The information comes from the job records of {{betrieb}}. On receipt, the server records the time received and the comparison of the GPS stamp with the property location; each entry carries a verification code and cannot be changed afterwards — cancelled entries remain visible and marked. The weather conditions were retrieved automatically at the time of the job.',
  'fuss.ohneGps': 'GPS coordinates are not shown here.',
  'fuss.ohneGpsNamen': 'GPS coordinates and names of team members are not shown here.',
  'fuss.stand': 'As of: {{zeit}}',
  'fuss.gueltigBis': 'This link is valid until {{tag}}.',
  'fuss.marke': 'Record created with {{winterdex}} – the app for winter service · winterdex.dexware.app',
  'fuss.mehr': 'More apps for property care and inspection duties:',
  'fuss.datenschutz': 'Privacy policy',
  'fuss.impressum': 'Legal notice',

  'ruht.titel': 'Records are currently paused',
  'ruht.text': 'Online records for {{objekt}} are not enabled at the moment.',
  'ruht.objektLeer': 'this property',
  'ruht.kontakt': 'For records, please contact {{betrieb}} directly.',
  'ruht.betriebLeer': 'your winter service provider',
  'ungueltig.titel': 'This link is not valid',
  'ungueltig.text': 'The link may have been withdrawn by the winter service provider, may have expired or may have been copied incompletely.',
  'ungueltig.tipp': 'Please ask the business for a current link.',
  'keinLink.titel': 'Link incomplete',
  'keinLink.text': 'Please open the complete link from your winter service provider’s message — it ends with a long string of characters after “#”.',
  'gedrosselt.titel': 'Please wait a moment',
  'gedrosselt.text1': 'There were a lot of requests from this connection in a short time. Please try again in about {{n}} minute.',
  'gedrosselt.textN': 'There were a lot of requests from this connection in a short time. Please try again in about {{n}} minutes.',
  'fehler.titel': 'Currently unavailable',
  'fehler.text': 'The records cannot be loaded at the moment. Please try again in a few minutes.',
  'fehler.knopf': 'Try again',

  'abm.seitenTitel': 'Unsubscribe from record emails',
  'abm.keinLink.titel': 'Link incomplete',
  'abm.keinLink.text': 'Please open the complete unsubscribe link from the email (at the very bottom of the record email).',
  'abm.start.titel': 'Unsubscribe from record emails',
  'abm.start.text': 'After each day with a winter service job, you automatically receive a record by email. Would you like to stop receiving these emails?',
  'abm.knopf': 'Unsubscribe',
  'abm.moment': 'One moment …',
  'abm.ab.titel': 'Unsubscribed',
  'abm.ab.text': 'You will no longer receive record emails{{vonBetrieb}}{{anAdresse}}. The records themselves remain stored with the business.',
  'abm.vonBetrieb': ' from {{betrieb}}',
  'abm.anAdresse': ' (to {{email}})',
  'abm.wieder': 'Subscribe again',
  'abm.aktiv.titel': 'Subscribed again',
  'abm.aktiv.text': 'You will receive the record emails{{vonBetrieb}} again – one email after each day with a job.',
  'abm.gesperrt.titel': 'No more record emails',
  'abm.gesperrt.text': 'No more record emails{{vonBetrieb}} will be sent to this address. If you have any questions, please contact the business directly.',
  'abm.ungueltig.titel': 'This link is not valid',
  'abm.ungueltig.text': 'The unsubscribe link is incomplete or no longer active.',
  'abm.fehler.titel': 'Not possible right now',
  'abm.fehler.text': 'Please try again in a few minutes.',
  'abm.zurueck': 'Back',
  'abm.fuss': 'Record created with WinterDex',
};

export const KUNDEN_TEXTE: Readonly<Record<Sprache, Readonly<Record<TextSchluessel, string>>>> = { de, en };

/** Text nachschlagen und {{platzhalter}} füllen. Platzhalter ohne Wert bleiben stehen (für Fettdruck in der Seite). */
export function kundenText(sprache: Sprache, schluessel: TextSchluessel, werte?: Readonly<Record<string, string | number>>): string {
  const vorlage = KUNDEN_TEXTE[sprache][schluessel] ?? KUNDEN_TEXTE.de[schluessel];
  if (!werte) return vorlage;
  return vorlage.replace(/\{\{(\w+)\}\}/g, (ganz, k: string) => (k in werte ? String(werte[k]) : ganz));
}

/** Kurzform für eine Seite: const t = texteIn(sprache); t('nachweis.titel'). */
export function texteIn(sprache: Sprache) {
  return (schluessel: TextSchluessel, werte?: Readonly<Record<string, string | number>>) => kundenText(sprache, schluessel, werte);
}
