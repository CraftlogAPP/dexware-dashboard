// Norwegisch (Bokmål) (nb) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Dokumentasjon av vinterdrift',
  'nachweis.titelObjekt': 'Dokumentasjon av vinterdrift – {{objekt}}',
  'nachweis.laden': 'Laster inn dokumentasjonen …',
  'nachweis.flaechen': 'Arealer: {{flaechen}}',
  'nachweis.zeitraumAria': 'Periode',
  'nachweis.pdf': 'Lagre som PDF',
  'nachweis.von': 'fra',
  'nachweis.bis': 'til',
  'nachweis.anzeigen': 'Vis',
  'nachweis.zahl.einsatz': 'oppdrag',
  'nachweis.zahl.einsaetze': 'oppdrag',
  'nachweis.zahl.tag': 'dag med oppdrag',
  'nachweis.zahl.tage': 'dager med oppdrag',
  'nachweis.zahl.vonGesamt': '{{n}} av {{gesamt}}',
  'nachweis.zahl.vorOrt': 'bekreftet på stedet med GPS',
  'nachweis.zahl.letzter': 'siste oppdrag',
  'nachweis.zeitraum': 'Periode: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'i tillegg {{n}} annullert oppføring (merket)',
  'nachweis.zeitraum.storniertN': 'i tillegg {{n}} annullerte oppføringer (merket)',
  'nachweis.zeitraum.laedt': 'lastes inn …',
  'nachweis.gekuerzt': 'Viser de siste 1000 oppdragene i denne perioden – velg en kortere periode for å se eldre oppdrag.',
  'nachweis.fotosGekuerzt':
    'Bilder fra eldre oppdrag i denne perioden er ikke med her (høyst 300 bilder per henting) – velg en kortere periode.',
  'nachweis.leer': 'Ingen oppdrag er dokumentert i den valgte perioden.',
  'nachweis.fotoDialog': 'Bilde',
  'nachweis.fotoGross': 'Bilde fra oppdraget',

  'zeitraum.saison': 'Sesong {{saison}}',
  'zeitraum.eigen': 'Egen periode',

  'einsatz.storniert': 'Annullert – trukket tilbake av bedriften, teller ikke som oppdrag',
  'einsatz.nachgetragen': 'Registrert i ettertid',
  'einsatz.fotoAria': 'Vis bilde {{n}} i stort format',
  'einsatz.fotoAlt': 'Bilde {{n}} fra oppdraget',
  'einsatz.weitereFoto1': '{{n}} bilde til finnes hos bedriften',
  'einsatz.weitereFotoN': '{{n}} bilder til finnes hos bedriften',
  'einsatz.pruefcode': 'Kontrollkode {{code}}',
  'einsatz.eingang': 'Mottatt av server {{zeit}}',

  'massnahme.cleared': 'Brøytet',
  'massnahme.gritted': 'Strødd',
  'massnahme.cleared_gritted': 'Brøytet + strødd',
  'massnahme.checked_no_action': 'Kontrollert – ingen tiltak nødvendig',

  'gps.vor_ort': 'Bekreftet på stedet med GPS',
  'gps.gps': 'GPS-stempel finnes, ikke bekreftet ved eiendommen',
  'gps.ohne': 'Uten GPS-stempel',

  'streumittel.Splitt': 'Strøsand',
  'streumittel.Salz': 'Salt',
  'streumittel.Sole': 'Saltlake',
  'streumittel.Granulat': 'Granulat',
  'streumittel.Sonstiges': 'Annet',

  'wetter.schneefall': 'Snøfall {{wert}}',
  'wetter.niederschlag': 'Nedbør {{wert}}',
  'wetter.wind': 'Vind {{wert}}',

  'zeit.alleOrtszeit': 'Alle klokkeslett i lokal tid{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Alle klokkeslett i UTC',

  'pdf.ios': 'Som PDF: trykk på delingssymbolet øverst i utskriftsvinduet → «Arkiver i Filer» (eller send direkte på e-post/WhatsApp).',
  'pdf.android': 'Som PDF: velg «Lagre som PDF» som skriver øverst i utskriftsdialogen.',
  'pdf.sonst': 'Velg «Lagre som PDF» i utskriftsdialogen.',

  'fuss.titel': 'Dokumentasjon av registrerte oppdrag.',
  'fuss.text':
    'Opplysningene kommer fra oppdragsdokumentasjonen til {{betrieb}}. Mottakstidspunktet og sammenligningen av GPS-stempelet med eiendommens posisjon registreres av serveren ved mottak; hver oppføring har en kontrollkode og kan ikke endres i etterkant – annullerte oppføringer forblir synlige og merket. Værforholdene ble hentet automatisk på tidspunktet for oppdraget.',
  'fuss.ohneGps': 'GPS-koordinater vises ikke her.',
  'fuss.ohneGpsNamen': 'GPS-koordinater og navn på medarbeidere vises ikke her.',
  'fuss.stand': 'Per {{zeit}}',
  'fuss.gueltigBis': 'Denne lenken er gyldig til {{tag}}.',
  'fuss.marke': 'Dokumentasjon laget med {{winterdex}} – appen for vinterdrift · winterdex.dexware.app',
  'fuss.mehr': 'Flere apper for eiendomsdrift og kontrollplikter:',
  'fuss.datenschutz': 'Personvern',
  'fuss.impressum': 'Selskapsinformasjon',

  'ruht.titel': 'Dokumentasjonen er satt på pause',
  'ruht.text': 'Dokumentasjonen på nett for {{objekt}} er ikke aktivert for øyeblikket.',
  'ruht.objektLeer': 'denne eiendommen',
  'ruht.kontakt': 'Ta direkte kontakt med {{betrieb}} for å få dokumentasjon.',
  'ruht.betriebLeer': 'brøyte- og strøfirmaet ditt',
  'ungueltig.titel': 'Denne lenken er ikke gyldig',
  'ungueltig.text': 'Lenken kan ha blitt trukket tilbake av brøyte- og strøfirmaet, være utløpt eller ikke kopiert fullstendig.',
  'ungueltig.tipp': 'Be bedriften om en oppdatert lenke.',
  'keinLink.titel': 'Ufullstendig lenke',
  'keinLink.text': 'Åpne hele lenken i meldingen fra brøyte- og strøfirmaet ditt – den slutter med en lang rekke tegn etter «#».',
  'gedrosselt.titel': 'Vent litt',
  'gedrosselt.text1': 'Det kom svært mange forespørsler fra denne tilkoblingen på kort tid. Prøv igjen om ca. {{n}} minutt.',
  'gedrosselt.textN': 'Det kom svært mange forespørsler fra denne tilkoblingen på kort tid. Prøv igjen om ca. {{n}} minutter.',
  'fehler.titel': 'Ikke tilgjengelig akkurat nå',
  'fehler.text': 'Dokumentasjonen kan ikke lastes inn akkurat nå. Prøv igjen om noen minutter.',
  'fehler.knopf': 'Prøv igjen',

  'abm.seitenTitel': 'Meld deg av e-post med dokumentasjon',
  'abm.keinLink.titel': 'Ufullstendig lenke',
  'abm.keinLink.text': 'Åpne hele avmeldingslenken fra e-posten (helt nederst i e-posten med dokumentasjon).',
  'abm.start.titel': 'Meld deg av e-post med dokumentasjon',
  'abm.start.text': 'Etter dager med vinterdriftsoppdrag får du automatisk dokumentasjon på e-post. Vil du slutte å motta disse e-postene?',
  'abm.knopf': 'Meld av',
  'abm.moment': 'Et øyeblikk …',
  'abm.ab.titel': 'Avmeldt',
  'abm.ab.text':
    'Du får ikke lenger e-post med dokumentasjon{{vonBetrieb}}{{anAdresse}}. Selve dokumentasjonen forblir lagret hos bedriften.',
  'abm.vonBetrieb': ' fra {{betrieb}}',
  'abm.anAdresse': ' (til {{email}})',
  'abm.wieder': 'Meld meg på igjen',
  'abm.aktiv.titel': 'Påmeldt igjen',
  'abm.aktiv.text': 'Du får e-post med dokumentasjon{{vonBetrieb}} igjen – én e-post etter hver dag med oppdrag.',
  'abm.gesperrt.titel': 'Ingen flere e-poster med dokumentasjon',
  'abm.gesperrt.text':
    'Det sendes ikke lenger e-post med dokumentasjon{{vonBetrieb}} til denne adressen. Har du spørsmål, kan du ta direkte kontakt med bedriften.',
  'abm.ungueltig.titel': 'Denne lenken er ikke gyldig',
  'abm.ungueltig.text': 'Avmeldingslenken er ufullstendig eller ikke lenger aktiv.',
  'abm.fehler.titel': 'Ikke mulig akkurat nå',
  'abm.fehler.text': 'Prøv igjen om noen minutter.',
  'abm.zurueck': 'Tilbake',
  'abm.fuss': 'Dokumentasjon laget med WinterDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Datakilde: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Datagrunnlag: Deutscher Wetterdienst, egne beregninger (CC BY 4.0)',
  meteoschweiz: 'Kilde: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Værdata: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Analysert av WinterDex; de nevnte organisasjonene er ikke involvert.',
};
