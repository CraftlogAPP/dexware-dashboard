// Niederländisch (nl) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Winterdienstverslag',
  'nachweis.titelObjekt': 'Winterdienstverslag – {{objekt}}',
  'nachweis.laden': 'Verslagen worden geladen …',
  'nachweis.flaechen': 'Zones: {{flaechen}}',
  'nachweis.zeitraumAria': 'Periode',
  'nachweis.pdf': 'Opslaan als PDF',
  'nachweis.von': 'van',
  'nachweis.bis': 'tot',
  'nachweis.anzeigen': 'Tonen',
  'nachweis.zahl.einsatz': 'inzet',
  'nachweis.zahl.einsaetze': 'inzetten',
  'nachweis.zahl.tag': 'dag met inzet',
  'nachweis.zahl.tage': 'dagen met inzet',
  'nachweis.zahl.vonGesamt': '{{n}} van {{gesamt}}',
  'nachweis.zahl.vorOrt': 'ter plaatse bevestigd via GPS',
  'nachweis.zahl.letzter': 'laatste inzet',
  'nachweis.zeitraum': 'Periode: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'plus {{n}} geannuleerde registratie (gemarkeerd)',
  'nachweis.zeitraum.storniertN': 'plus {{n}} geannuleerde registraties (gemarkeerd)',
  'nachweis.zeitraum.laedt': 'wordt geladen …',
  'nachweis.gekuerzt': 'De nieuwste 1.000 inzetten van deze periode worden getoond — kies voor oudere inzetten een kortere periode.',
  'nachweis.fotosGekuerzt':
    'Foto’s van oudere inzetten in deze periode staan hier niet bij (hoogstens 300 foto’s per opvraging) — kies een kortere periode.',
  'nachweis.leer': 'In de gekozen periode zijn geen inzetten vastgelegd.',
  'nachweis.fotoDialog': 'Foto',
  'nachweis.fotoGross': 'Foto bij de inzet',

  'zeitraum.saison': 'Seizoen {{saison}}',
  'zeitraum.eigen': 'Eigen periode',

  'einsatz.storniert': 'Geannuleerd — door het bedrijf ingetrokken, telt niet als inzet',
  'einsatz.nachgetragen': 'Achteraf vastgelegd',
  'einsatz.fotoAria': 'Foto {{n}} groot tonen',
  'einsatz.fotoAlt': 'Foto {{n}} bij de inzet',
  'einsatz.weitereFoto1': 'Het bedrijf heeft nog {{n}} foto',
  'einsatz.weitereFotoN': 'Het bedrijf heeft nog {{n}} foto’s',
  'einsatz.pruefcode': 'Controlecode {{code}}',
  'einsatz.eingang': 'Serverontvangst {{zeit}}',

  'massnahme.cleared': 'Geruimd',
  'massnahme.gritted': 'Gestrooid',
  'massnahme.cleared_gritted': 'Geruimd + gestrooid',
  'massnahme.checked_no_action': 'Gecontroleerd — geen maatregel nodig',

  'gps.vor_ort': 'Ter plaatse bevestigd via GPS',
  'gps.gps': 'GPS-stempel aanwezig, niet bevestigd bij het object',
  'gps.ohne': 'Zonder GPS-stempel',

  'streumittel.Splitt': 'Split',
  'streumittel.Salz': 'Zout',
  'streumittel.Sole': 'Pekel',
  'streumittel.Granulat': 'Granulaat',
  'streumittel.Sonstiges': 'Overig',

  'wetter.schneefall': 'Sneeuwval {{wert}}',
  'wetter.niederschlag': 'Neerslag {{wert}}',
  'wetter.wind': 'Wind {{wert}}',

  'zeit.alleOrtszeit': 'Alle tijden in lokale tijd{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Alle tijden in UTC',

  'pdf.ios':
    'Als PDF: tik in het afdrukvenster bovenaan op het deelsymbool → ‘Bewaar in Bestanden’ (of stuur het direct per e-mail/WhatsApp).',
  'pdf.android': 'Als PDF: kies in het afdrukvenster bovenaan ‘Opslaan als PDF’ als printer.',
  'pdf.sonst': 'Kies in het afdrukvenster ‘Opslaan als PDF’.',

  'fuss.titel': 'Verslag van de vastgelegde inzetten.',
  'fuss.text':
    'De gegevens komen uit de inzetdocumentatie van {{betrieb}}. De serverontvangst en de vergelijking van het GPS-stempel met de locatie van het object legt de server vast bij ontvangst; elke registratie heeft een controlecode en kan daarna niet meer worden gewijzigd — geannuleerde registraties blijven gemarkeerd zichtbaar. De weersituatie is op het tijdstip van de inzet automatisch opgehaald.',
  'fuss.ohneGps': 'GPS-coördinaten worden hier niet getoond.',
  'fuss.ohneGpsNamen': 'GPS-coördinaten en namen van medewerkers worden hier niet getoond.',
  'fuss.stand': 'Stand: {{zeit}}',
  'fuss.gueltigBis': 'Deze link is geldig tot {{tag}}.',
  'fuss.marke': 'Verslag gemaakt met {{winterdex}} – de app voor de winterdienst · winterdex.dexware.app',
  'fuss.mehr': 'Meer apps voor objectbeheer en keuringsverplichtingen:',
  'fuss.datenschutz': 'Privacyverklaring',
  'fuss.impressum': 'Colofon',

  'ruht.titel': 'Verslagen momenteel gepauzeerd',
  'ruht.text': 'De online verslagen voor {{objekt}} zijn op dit moment niet vrijgegeven.',
  'ruht.objektLeer': 'dit object',
  'ruht.kontakt': 'Neem voor verslagen rechtstreeks contact op met {{betrieb}}.',
  'ruht.betriebLeer': 'uw winterdienstbedrijf',
  'ungueltig.titel': 'Deze link is niet geldig',
  'ungueltig.text': 'De link is mogelijk door het winterdienstbedrijf ingetrokken, verlopen of onvolledig gekopieerd.',
  'ungueltig.tipp': 'Vraag het bedrijf om een actuele link.',
  'keinLink.titel': 'Link onvolledig',
  'keinLink.text': 'Open de volledige link uit het bericht van uw winterdienstbedrijf — hij eindigt met een lange reeks tekens na ‘#’.',
  'gedrosselt.titel': 'Even geduld',
  'gedrosselt.text1':
    'Vanaf deze verbinding kwamen er in korte tijd heel veel opvragingen. Probeer het over ongeveer {{n}} minuut opnieuw.',
  'gedrosselt.textN':
    'Vanaf deze verbinding kwamen er in korte tijd heel veel opvragingen. Probeer het over ongeveer {{n}} minuten opnieuw.',
  'fehler.titel': 'Momenteel niet bereikbaar',
  'fehler.text': 'De verslagen kunnen op dit moment niet worden geladen. Probeer het over een paar minuten opnieuw.',
  'fehler.knopf': 'Opnieuw proberen',

  'abm.seitenTitel': 'Afmelden voor verslagmails',
  'abm.keinLink.titel': 'Link onvolledig',
  'abm.keinLink.text': 'Open de afmeldlink volledig vanuit de e-mail (helemaal onderaan in de verslagmail).',
  'abm.start.titel': 'Afmelden voor verslagmails',
  'abm.start.text':
    'U krijgt na dagen met een winterdienstinzet automatisch een verslag per e-mail. Wilt u deze e-mails niet meer ontvangen?',
  'abm.knopf': 'Afmelden',
  'abm.moment': 'Een moment …',
  'abm.ab.titel': 'Afgemeld',
  'abm.ab.text': 'U krijgt geen verslagmails{{vonBetrieb}} meer{{anAdresse}}. De verslagen zelf blijven bij het bedrijf opgeslagen.',
  'abm.vonBetrieb': ' van {{betrieb}}',
  'abm.anAdresse': ' (op {{email}})',
  'abm.wieder': 'Toch weer aanmelden',
  'abm.aktiv.titel': 'Weer aangemeld',
  'abm.aktiv.text': 'U krijgt de verslagmails{{vonBetrieb}} weer – na elke dag met een inzet één e-mail.',
  'abm.gesperrt.titel': 'Geen verslagmails meer',
  'abm.gesperrt.text': 'Naar dit adres gaan geen verslagmails{{vonBetrieb}} meer. Neem bij vragen rechtstreeks contact op met het bedrijf.',
  'abm.ungueltig.titel': 'Deze link is niet geldig',
  'abm.ungueltig.text': 'De afmeldlink is onvolledig of niet meer actief.',
  'abm.fehler.titel': 'Momenteel niet mogelijk',
  'abm.fehler.text': 'Probeer het over een paar minuten nog eens.',
  'abm.zurueck': 'Terug',
  'abm.fuss': 'Verslag gemaakt met WinterDex',
  'abm.od.start.text': 'U krijgt het dienstenverslag van een object automatisch per e-mail. Wilt u deze e-mails niet meer ontvangen?',
  'abm.od.aktiv.text': 'U krijgt de verslagmails{{vonBetrieb}} weer.',
  'abm.od.fuss': 'Dienstenverslag gemaakt met ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Gegevensbron: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Gegevensbasis: Deutscher Wetterdienst, eigen berekeningen (CC BY 4.0)',
  meteoschweiz: 'Bron: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Weergegevens: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Geanalyseerd door WinterDex; de genoemde organisaties zijn hier niet bij betrokken.',
};
