// Dänisch (da) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Dokumentation for vintertjeneste',
  'nachweis.titelObjekt': 'Dokumentation for vintertjeneste – {{objekt}}',
  'nachweis.laden': 'Dokumentationen indlæses …',
  'nachweis.flaechen': 'Arealer: {{flaechen}}',
  'nachweis.zeitraumAria': 'Periode',
  'nachweis.pdf': 'Gem som PDF',
  'nachweis.von': 'fra',
  'nachweis.bis': 'til',
  'nachweis.anzeigen': 'Vis',
  'nachweis.zahl.einsatz': 'opgave',
  'nachweis.zahl.einsaetze': 'opgaver',
  'nachweis.zahl.tag': 'dag med opgave',
  'nachweis.zahl.tage': 'dage med opgaver',
  'nachweis.zahl.vonGesamt': '{{n}} af {{gesamt}}',
  'nachweis.zahl.vorOrt': 'bekræftet på stedet via GPS',
  'nachweis.zahl.letzter': 'seneste opgave',
  'nachweis.zeitraum': 'Periode: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'plus {{n}} annulleret registrering (markeret)',
  'nachweis.zeitraum.storniertN': 'plus {{n}} annullerede registreringer (markeret)',
  'nachweis.zeitraum.laedt': 'indlæses …',
  'nachweis.gekuerzt': 'Viser de seneste 1.000 opgaver i denne periode – vælg en kortere periode for at se ældre opgaver.',
  'nachweis.fotosGekuerzt':
    'Fotos fra ældre opgaver i denne periode er ikke med her (højst 300 fotos pr. forespørgsel) – vælg en kortere periode.',
  'nachweis.leer': 'Ingen opgaver er dokumenteret i den valgte periode.',
  'nachweis.fotoDialog': 'Foto',
  'nachweis.fotoGross': 'Foto fra opgaven',

  'zeitraum.saison': 'Sæson {{saison}}',
  'zeitraum.eigen': 'Egen periode',

  'einsatz.storniert': 'Annulleret – trukket tilbage af virksomheden, tæller ikke som opgave',
  'einsatz.nachgetragen': 'Registreret efterfølgende',
  'einsatz.fotoAria': 'Vis foto {{n}} i stor størrelse',
  'einsatz.fotoAlt': 'Foto {{n}} fra opgaven',
  'einsatz.weitereFoto1': '{{n}} yderligere foto ligger hos virksomheden',
  'einsatz.weitereFotoN': '{{n}} yderligere fotos ligger hos virksomheden',
  'einsatz.pruefcode': 'Kontrolkode {{code}}',
  'einsatz.eingang': 'Servermodtagelse {{zeit}}',

  'massnahme.cleared': 'Ryddet',
  'massnahme.gritted': 'Strøet',
  'massnahme.cleared_gritted': 'Ryddet + strøet',
  'massnahme.checked_no_action': 'Kontrolleret – ingen indsats nødvendig',

  'gps.vor_ort': 'Bekræftet på stedet via GPS',
  'gps.gps': 'GPS-stempel findes, ikke bekræftet ved ejendommen',
  'gps.ohne': 'Uden GPS-stempel',

  'streumittel.Splitt': 'Grus',
  'streumittel.Salz': 'Salt',
  'streumittel.Sole': 'Saltlage',
  'streumittel.Granulat': 'Granulat',
  'streumittel.Sonstiges': 'Andet',

  'wetter.schneefall': 'Snefald {{wert}}',
  'wetter.niederschlag': 'Nedbør {{wert}}',
  'wetter.wind': 'Vind {{wert}}',

  'zeit.alleOrtszeit': 'Alle klokkeslæt i lokal tid{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Alle klokkeslæt i UTC',

  'pdf.ios': 'Som PDF: Tryk på del-ikonet øverst i udskriftsvinduet → »Gem i Arkiver« (eller send direkte via mail/WhatsApp).',
  'pdf.android': 'Som PDF: Vælg »Gem som PDF« som printer øverst i udskriftsdialogen.',
  'pdf.sonst': 'Vælg »Gem som PDF« i udskriftsdialogen.',

  'fuss.titel': 'Dokumentation af de registrerede opgaver.',
  'fuss.text':
    'Oplysningerne stammer fra opgavedokumentationen hos {{betrieb}}. Ved modtagelsen registrerer serveren tidspunktet for modtagelsen og sammenligningen af GPS-stemplet med ejendommens placering; hver registrering har en kontrolkode og kan ikke ændres bagefter – annullerede registreringer forbliver synlige og markerede. Vejrforholdene blev hentet automatisk på tidspunktet for opgaven.',
  'fuss.ohneGps': 'GPS-koordinater vises ikke her.',
  'fuss.ohneGpsNamen': 'GPS-koordinater og medarbejdernes navne vises ikke her.',
  'fuss.stand': 'Opdateret: {{zeit}}',
  'fuss.gueltigBis': 'Dette link er gyldigt til {{tag}}.',
  'fuss.marke': 'Dokumentation oprettet med {{winterdex}} – appen til vintertjeneste · winterdex.dexware.app',
  'fuss.mehr': 'Flere apps til ejendomsservice og eftersynspligter:',
  'fuss.datenschutz': 'Privatlivspolitik',
  'fuss.impressum': 'Juridisk info',

  'ruht.titel': 'Dokumentationen hviler i øjeblikket',
  'ruht.text': 'Onlinedokumentationen for {{objekt}} er ikke aktiveret i øjeblikket.',
  'ruht.objektLeer': 'denne ejendom',
  'ruht.kontakt': 'Kontakt {{betrieb}} direkte for at få dokumentation.',
  'ruht.betriebLeer': 'din vintertjenestevirksomhed',
  'ungueltig.titel': 'Dette link er ikke gyldigt',
  'ungueltig.text': 'Linket er muligvis trukket tilbage af vintertjenestevirksomheden, udløbet eller ikke kopieret helt.',
  'ungueltig.tipp': 'Bed virksomheden om et aktuelt link.',
  'keinLink.titel': 'Link ufuldstændigt',
  'keinLink.text': 'Åbn hele linket fra beskeden fra din vintertjenestevirksomhed – det slutter med en lang række tegn efter »#«.',
  'gedrosselt.titel': 'Vent venligst et øjeblik',
  'gedrosselt.text1': 'Denne forbindelse har sendt rigtig mange forespørgsler på kort tid. Prøv igen om ca. {{n}} minut.',
  'gedrosselt.textN': 'Denne forbindelse har sendt rigtig mange forespørgsler på kort tid. Prøv igen om ca. {{n}} minutter.',
  'fehler.titel': 'Ikke tilgængelig lige nu',
  'fehler.text': 'Dokumentationen kan ikke indlæses i øjeblikket. Prøv igen om et par minutter.',
  'fehler.knopf': 'Prøv igen',

  'abm.seitenTitel': 'Afmeld dokumentationsmails',
  'abm.keinLink.titel': 'Link ufuldstændigt',
  'abm.keinLink.text': 'Åbn hele afmeldingslinket fra mailen (helt nederst i dokumentationsmailen).',
  'abm.start.titel': 'Afmeld dokumentationsmails',
  'abm.start.text':
    'Efter hver dag med en vintertjenesteopgave får du automatisk dokumentationen tilsendt pr. mail. Vil du ikke længere modtage disse mails?',
  'abm.knopf': 'Afmeld',
  'abm.moment': 'Et øjeblik …',
  'abm.ab.titel': 'Afmeldt',
  'abm.ab.text':
    'Du modtager ikke længere dokumentationsmails{{vonBetrieb}}{{anAdresse}}. Selve dokumentationen forbliver gemt hos virksomheden.',
  'abm.vonBetrieb': ' fra {{betrieb}}',
  'abm.anAdresse': ' (til {{email}})',
  'abm.wieder': 'Tilmeld igen',
  'abm.aktiv.titel': 'Tilmeldt igen',
  'abm.aktiv.text': 'Du modtager igen dokumentationsmails{{vonBetrieb}} – én mail efter hver dag med en opgave.',
  'abm.gesperrt.titel': 'Ikke flere dokumentationsmails',
  'abm.gesperrt.text':
    'Til denne adresse sendes ikke længere dokumentationsmails{{vonBetrieb}}. Kontakt virksomheden direkte, hvis du har spørgsmål.',
  'abm.ungueltig.titel': 'Dette link er ikke gyldigt',
  'abm.ungueltig.text': 'Afmeldingslinket er ufuldstændigt eller ikke længere aktivt.',
  'abm.fehler.titel': 'Ikke muligt lige nu',
  'abm.fehler.text': 'Prøv igen om et par minutter.',
  'abm.zurueck': 'Tilbage',
  'abm.fuss': 'Dokumentation oprettet med WinterDex',
  'abm.od.start.text': 'Du får automatisk ydelsesrapporten for en ejendom tilsendt pr. mail. Vil du ikke længere modtage disse mails?',
  'abm.od.aktiv.text': 'Du modtager igen dokumentationsmails{{vonBetrieb}}.',
  'abm.od.fuss': 'Ydelsesrapport oprettet med ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Datakilde: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Datagrundlag: Deutscher Wetterdienst, egne beregninger (CC BY 4.0)',
  meteoschweiz: 'Kilde: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Vejrdata: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Analyseret af WinterDex; de nævnte organisationer er ikke involveret.',
};
