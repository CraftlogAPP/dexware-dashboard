// ERZEUGT von scripts/tour-vorlagen-erzeugen.js — nicht von Hand ändern (Quelle: strassen.tour.strasse, strassen.tour.zusatzStrasse, strassen.tour.neuTag).
//
// Vorlagen der Ersatznamen und des Zusatzes „neu …“ aller Sprachen: [Straße {{n}}, Zusätzliche Straße {{n}}, neu {{tag}}].
// kopien/strassenTour.ts baut daraus die Muster für Platzhalter-Namen — ohne beim Start alle Wörterbücher zu laden.
export const TOUR_VORLAGEN: Readonly<Record<string, readonly [string, string, string]>> = {
  de: ['Straße {{n}}', 'Zusätzliche Straße {{n}}', 'neu {{tag}}'],
  en: ['Street {{n}}', 'Extra street {{n}}', 'new {{tag}}'],
  cs: ['Ulice {{n}}', 'Ulice navíc {{n}}', 'nová {{tag}}'],
  da: ['Vej {{n}}', 'Ekstra vej {{n}}', 'ny {{tag}}'],
  fr: ['Rue {{n}}', 'Rue supplémentaire {{n}}', 'créée le {{tag}}'],
  it: ['Strada {{n}}', 'Strada aggiuntiva {{n}}', 'nuovo {{tag}}'],
  hu: ['{{n}}. utca', '{{n}}. kiegészítő utca', 'új, {{tag}}'],
  nl: ['Straat {{n}}', 'Extra straat {{n}}', 'nieuw {{tag}}'],
  nb: ['Vei {{n}}', 'Ekstra vei {{n}}', 'ny {{tag}}'],
  pl: ['Ulica {{n}}', 'Dodatkowa ulica {{n}}', 'nowa {{tag}}'],
  ro: ['Strada {{n}}', 'Stradă suplimentară {{n}}', 'nou {{tag}}'],
  fi: ['Katu {{n}}', 'Lisäkatu {{n}}', 'uusi {{tag}}'],
  sv: ['Gata {{n}}', 'Extra gata {{n}}', 'ny {{tag}}'],
  bg: ['Улица {{n}}', 'Допълнителна улица {{n}}', 'нов {{tag}}'],
};
