// Rumänisch (ro) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Mehrzahl: „<Schlüssel>#few“ = Form nach Intl.PluralRules (Auswahl in kundenText); sonst gilt der Schlüssel selbst.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Evidența deszăpezirii',
  'nachweis.titelObjekt': 'Evidența deszăpezirii – {{objekt}}',
  'nachweis.laden': 'Se încarcă dovezile …',
  'nachweis.flaechen': 'Suprafețe: {{flaechen}}',
  'nachweis.zeitraumAria': 'Perioadă',
  'nachweis.pdf': 'Salvați ca PDF',
  'nachweis.von': 'de la',
  'nachweis.bis': 'până la',
  'nachweis.anzeigen': 'Afișați',
  'nachweis.zahl.einsatz': 'intervenție',
  'nachweis.zahl.einsaetze': 'de intervenții',
  'nachweis.zahl.einsaetze#few': 'intervenții',
  'nachweis.zahl.tag': 'zi cu intervenție',
  'nachweis.zahl.tage': 'de zile cu intervenții',
  'nachweis.zahl.tage#few': 'zile cu intervenții',
  'nachweis.zahl.vonGesamt': '{{n}} din {{gesamt}}',
  'nachweis.zahl.vorOrt': 'confirmate la fața locului prin GPS',
  'nachweis.zahl.letzter': 'ultima intervenție',
  'nachweis.zeitraum': 'Perioadă: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'plus {{n}} înregistrare anulată (marcată)',
  'nachweis.zeitraum.storniertN': 'plus {{n}} de înregistrări anulate (marcate)',
  'nachweis.zeitraum.storniertN#few': 'plus {{n}} înregistrări anulate (marcate)',
  'nachweis.zeitraum.laedt': 'se încarcă …',
  'nachweis.gekuerzt':
    'Sunt afișate cele mai recente 1.000 de intervenții din această perioadă – pentru cele mai vechi, vă rugăm să alegeți o perioadă mai scurtă.',
  'nachweis.fotosGekuerzt':
    'Fotografiile intervențiilor mai vechi din această perioadă nu sunt incluse aici (cel mult 300 de fotografii per accesare) – vă rugăm să alegeți o perioadă mai scurtă.',
  'nachweis.leer': 'În perioada selectată nu sunt documentate intervenții.',
  'nachweis.fotoDialog': 'Fotografie',
  'nachweis.fotoGross': 'Fotografie a intervenției',

  'zeitraum.saison': 'Sezonul {{saison}}',
  'zeitraum.eigen': 'Perioadă personalizată',

  'einsatz.storniert': 'Anulat – retras de firmă, nu contează ca intervenție',
  'einsatz.nachgetragen': 'Înregistrat ulterior',
  'einsatz.fotoAria': 'Afișați fotografia {{n}} la dimensiune mare',
  'einsatz.fotoAlt': 'Fotografia {{n}} a intervenției',
  'einsatz.weitereFoto1': '{{n}} fotografie suplimentară este păstrată la firmă',
  'einsatz.weitereFotoN': '{{n}} de fotografii suplimentare sunt păstrate la firmă',
  'einsatz.weitereFotoN#few': '{{n}} fotografii suplimentare sunt păstrate la firmă',
  'einsatz.pruefcode': 'Cod de verificare {{code}}',
  'einsatz.eingang': 'Primit de server {{zeit}}',

  'massnahme.cleared': 'Deszăpezit',
  'massnahme.gritted': 'Antiderapant',
  'massnahme.cleared_gritted': 'Deszăpezit + antiderapant',
  'massnahme.checked_no_action': 'Verificat – nicio măsură necesară',

  'gps.vor_ort': 'Confirmat la fața locului prin GPS',
  'gps.gps': 'Ștampilă GPS prezentă, neconfirmată la obiectiv',
  'gps.ohne': 'Fără ștampilă GPS',

  'streumittel.Splitt': 'Criblură',
  'streumittel.Salz': 'Sare',
  'streumittel.Sole': 'Saramură',
  'streumittel.Granulat': 'Granule',
  'streumittel.Sonstiges': 'Altele',

  'wetter.schneefall': 'Ninsoare {{wert}}',
  'wetter.niederschlag': 'Precipitații {{wert}}',
  'wetter.wind': 'Vânt {{wert}}',

  'zeit.alleOrtszeit': 'Toate orele sunt în ora locală{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Toate orele sunt în UTC',

  'pdf.ios':
    'Pentru PDF: în fereastra de imprimare, atingeți sus pictograma de distribuire → „Salvează în Fișiere” (sau trimiteți direct prin e-mail/WhatsApp).',
  'pdf.android': 'Pentru PDF: în dialogul de imprimare, alegeți sus ca imprimantă „Salvați ca PDF”.',
  'pdf.sonst': 'În dialogul de imprimare, alegeți „Salvați ca PDF”.',

  'fuss.titel': 'Evidența intervențiilor documentate.',
  'fuss.text':
    'Informațiile provin din documentația intervențiilor firmei {{betrieb}}. La primire, serverul înregistrează momentul primirii și compararea ștampilei GPS cu poziția obiectivului; fiecare înregistrare poartă un cod de verificare și nu mai poate fi modificată ulterior – înregistrările anulate rămân vizibile și marcate. Condițiile meteo au fost preluate automat la momentul intervenției.',
  'fuss.ohneGps': 'Coordonatele GPS nu sunt afișate aici.',
  'fuss.ohneGpsNamen': 'Coordonatele GPS și numele angajaților nu sunt afișate aici.',
  'fuss.stand': 'Situația de la {{zeit}}',
  'fuss.gueltigBis': 'Acest link este valabil până la {{tag}}.',
  'fuss.marke': 'Evidență creată cu {{winterdex}} – aplicația pentru deszăpezire · winterdex.dexware.app',
  'fuss.mehr': 'Alte aplicații pentru întreținerea imobilelor și verificările obligatorii:',
  'fuss.datenschutz': 'Confidențialitate',
  'fuss.impressum': 'Informații legale',

  'ruht.titel': 'Dovezi suspendate momentan',
  'ruht.text': 'Dovezile online pentru {{objekt}} nu sunt activate momentan.',
  'ruht.objektLeer': 'acest obiectiv',
  'ruht.kontakt': 'Pentru dovezi, vă rugăm să contactați direct {{betrieb}}.',
  'ruht.betriebLeer': 'firma dumneavoastră de deszăpezire',
  'ungueltig.titel': 'Acest link nu este valabil',
  'ungueltig.text': 'Este posibil ca linkul să fi fost retras de firma de deszăpezire, să fi expirat sau să fi fost copiat incomplet.',
  'ungueltig.tipp': 'Vă rugăm să cereți firmei un link actual.',
  'keinLink.titel': 'Link incomplet',
  'keinLink.text':
    'Vă rugăm să deschideți linkul complet din mesajul firmei dumneavoastră de deszăpezire – acesta se termină cu un șir lung de caractere după „#”.',
  'gedrosselt.titel': 'Vă rugăm să așteptați puțin',
  'gedrosselt.text1':
    'De la această conexiune au venit foarte multe accesări într-un timp scurt. Vă rugăm să încercați din nou în aproximativ {{n}} minut.',
  'gedrosselt.textN':
    'De la această conexiune au venit foarte multe accesări într-un timp scurt. Vă rugăm să încercați din nou în aproximativ {{n}} de minute.',
  'gedrosselt.textN#few':
    'De la această conexiune au venit foarte multe accesări într-un timp scurt. Vă rugăm să încercați din nou în aproximativ {{n}} minute.',
  'fehler.titel': 'Momentan indisponibil',
  'fehler.text': 'Dovezile nu pot fi încărcate momentan. Vă rugăm să încercați din nou în câteva minute.',
  'fehler.knopf': 'Încercați din nou',

  'abm.seitenTitel': 'Dezabonare de la e-mailurile cu dovezi',
  'abm.keinLink.titel': 'Link incomplet',
  'abm.keinLink.text': 'Vă rugăm să deschideți linkul de dezabonare complet din e-mail (în partea de jos a e-mailului cu dovada).',
  'abm.start.titel': 'Dezabonare de la e-mailurile cu dovezi',
  'abm.start.text':
    'După fiecare zi cu o intervenție de deszăpezire primiți automat o dovadă prin e-mail. Nu mai doriți să primiți aceste e-mailuri?',
  'abm.knopf': 'Dezabonați-vă',
  'abm.moment': 'Un moment …',
  'abm.ab.titel': 'V-ați dezabonat',
  'abm.ab.text': 'Nu veți mai primi e-mailuri cu dovezi{{vonBetrieb}}{{anAdresse}}. Dovezile în sine rămân stocate la firmă.',
  'abm.vonBetrieb': ' de la {{betrieb}}',
  'abm.anAdresse': ' (la adresa {{email}})',
  'abm.wieder': 'Abonați-vă din nou',
  'abm.aktiv.titel': 'V-ați abonat din nou',
  'abm.aktiv.text': 'Veți primi din nou e-mailurile cu dovezi{{vonBetrieb}} – câte un e-mail după fiecare zi cu intervenție.',
  'abm.gesperrt.titel': 'Fără e-mailuri cu dovezi',
  'abm.gesperrt.text':
    'Către această adresă nu se mai trimit e-mailuri cu dovezi{{vonBetrieb}}. Pentru întrebări, vă rugăm să vă adresați direct firmei.',
  'abm.ungueltig.titel': 'Acest link nu este valabil',
  'abm.ungueltig.text': 'Linkul de dezabonare este incomplet sau nu mai este activ.',
  'abm.fehler.titel': 'Momentan nu este posibil',
  'abm.fehler.text': 'Vă rugăm să încercați din nou peste câteva minute.',
  'abm.zurueck': 'Înapoi',
  'abm.fuss': 'Evidență creată cu WinterDex',
  'abm.od.start.text': 'Primiți automat prin e-mail dovada serviciilor pentru un obiectiv. Nu mai doriți să primiți aceste e-mailuri?',
  'abm.od.aktiv.text': 'Veți primi din nou e-mailurile cu dovezi{{vonBetrieb}}.',
  'abm.od.fuss': 'Dovada serviciilor creată cu ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Sursa datelor: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Baza de date: Deutscher Wetterdienst, calcule proprii (CC BY 4.0)',
  meteoschweiz: 'Sursa: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Date meteo: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Evaluat de WinterDex; organizațiile menționate nu sunt implicate.',
};
