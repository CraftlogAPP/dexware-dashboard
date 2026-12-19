// Finnisch (fi) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Talvihoitoraportti',
  'nachweis.titelObjekt': 'Talvihoitoraportti – {{objekt}}',
  'nachweis.laden': 'Ladataan raportteja …',
  'nachweis.flaechen': 'Alueet: {{flaechen}}',
  'nachweis.zeitraumAria': 'Aikaväli',
  'nachweis.pdf': 'Tallenna PDF:nä',
  'nachweis.von': 'alkupäivä',
  'nachweis.bis': 'loppupäivä',
  'nachweis.anzeigen': 'Näytä',
  'nachweis.zahl.einsatz': 'käynti',
  'nachweis.zahl.einsaetze': 'käyntiä',
  'nachweis.zahl.tag': 'käyntipäivä',
  'nachweis.zahl.tage': 'käyntipäivää',
  'nachweis.zahl.vonGesamt': '{{n}}/{{gesamt}}',
  'nachweis.zahl.vorOrt': 'vahvistettu paikan päällä GPS:llä',
  'nachweis.zahl.letzter': 'viimeisin käynti',
  'nachweis.zeitraum': 'Aikaväli: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'lisäksi {{n}} peruttu merkintä (merkitty näkyviin)',
  'nachweis.zeitraum.storniertN': 'lisäksi {{n}} peruttua merkintää (merkitty näkyviin)',
  'nachweis.zeitraum.laedt': 'ladataan …',
  'nachweis.gekuerzt': 'Näytetään tämän aikavälin uusimmat 1000 käyntiä – vanhempia varten valitkaa lyhyempi aikaväli.',
  'nachweis.fotosGekuerzt':
    'Tämän aikavälin vanhempien käyntien kuvat eivät ole tässä mukana (enintään 300 kuvaa hakua kohden) – valitkaa lyhyempi aikaväli.',
  'nachweis.leer': 'Valitulla aikavälillä ei ole dokumentoituja käyntejä.',
  'nachweis.fotoDialog': 'Kuva',
  'nachweis.fotoGross': 'Käynnin kuva',

  'zeitraum.saison': 'Kausi {{saison}}',
  'zeitraum.eigen': 'Oma aikaväli',

  'einsatz.storniert': 'Peruttu – yritys on vetänyt merkinnän takaisin, ei lasketa käynniksi',
  'einsatz.nachgetragen': 'Kirjattu jälkikäteen',
  'einsatz.fotoAria': 'Näytä kuva {{n}} suurena',
  'einsatz.fotoAlt': 'Käynnin kuva {{n}}',
  'einsatz.weitereFoto1': '{{n}} lisäkuva on yrityksen hallussa',
  'einsatz.weitereFotoN': '{{n}} lisäkuvaa on yrityksen hallussa',
  'einsatz.pruefcode': 'Tarkistuskoodi {{code}}',
  'einsatz.eingang': 'Palvelimen vastaanotto {{zeit}}',

  'massnahme.cleared': 'Aurattu',
  'massnahme.gritted': 'Liukkaudentorjunta',
  'massnahme.cleared_gritted': 'Aurattu + liukkaudentorjunta',
  'massnahme.checked_no_action': 'Tarkastettu — ei toimenpidetarvetta',

  'gps.vor_ort': 'Vahvistettu paikan päällä GPS:llä',
  'gps.gps': 'GPS-leima tallessa, ei vahvistettu kohteessa',
  'gps.ohne': 'Ei GPS-leimaa',

  'streumittel.Splitt': 'Sepeli',
  'streumittel.Salz': 'Suola',
  'streumittel.Sole': 'Suolaliuos',
  'streumittel.Granulat': 'Granulaatti',
  'streumittel.Sonstiges': 'Muu',

  'wetter.schneefall': 'Lumisade {{wert}}',
  'wetter.niederschlag': 'Sademäärä {{wert}}',
  'wetter.wind': 'Tuuli {{wert}}',

  'zeit.alleOrtszeit': 'Kaikki kellonajat paikallista aikaa{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Kaikki kellonajat UTC-aikaa',

  'pdf.ios':
    'PDF-tiedostoksi: napauttakaa tulostusikkunan yläreunassa jakokuvaketta → ”Tallenna Tiedostoihin” (tai lähettäkää suoraan sähköpostilla/WhatsAppilla).',
  'pdf.android': 'PDF-tiedostoksi: valitkaa tulostusikkunan yläreunasta tulostimeksi ”Tallenna PDF-tiedostona”.',
  'pdf.sonst': 'Valitkaa tulostusikkunassa ”Tallenna PDF-tiedostona”.',

  'fuss.titel': 'Raportti dokumentoiduista käynneistä.',
  'fuss.text':
    'Tiedot ovat peräisin yrityksen {{betrieb}} käyntikirjauksista. Palvelin tallentaa vastaanotettaessa vastaanottoajan ja GPS-leiman vertailun kohteen sijaintiin; jokaisella merkinnällä on tarkistuskoodi, eikä merkintää voi sen jälkeen enää muuttaa – perutut merkinnät pysyvät näkyvissä merkittyinä. Säätila haettiin automaattisesti käynnin ajankohtana.',
  'fuss.ohneGps': 'GPS-koordinaatteja ei näytetä tässä.',
  'fuss.ohneGpsNamen': 'GPS-koordinaatteja ja työntekijöiden nimiä ei näytetä tässä.',
  'fuss.stand': 'Tilanne: {{zeit}}',
  'fuss.gueltigBis': 'Tämä linkki on voimassa {{tag}} asti.',
  'fuss.marke': 'Raportti luotu sovelluksella {{winterdex}} – sovellus talvihoitoon · winterdex.dexware.app',
  'fuss.mehr': 'Lisää sovelluksia kiinteistönhoitoon ja tarkastusvelvoitteisiin:',
  'fuss.datenschutz': 'Tietosuoja',
  'fuss.impressum': 'Julkaisutiedot',

  'ruht.titel': 'Raportit ovat tällä hetkellä tauolla',
  'ruht.text': '{{objekt}}: verkkoraportit eivät ole tällä hetkellä käytössä.',
  'ruht.objektLeer': 'Tämä kohde',
  'ruht.kontakt': 'Raporttiasioissa ottakaa yhteyttä suoraan: {{betrieb}}.',
  'ruht.betriebLeer': 'talvihoitoyrityksenne',
  'ungueltig.titel': 'Tämä linkki ei ole voimassa',
  'ungueltig.text': 'Talvihoitoyritys on ehkä poistanut linkin käytöstä, linkki on vanhentunut tai se on kopioitu vajaana.',
  'ungueltig.tipp': 'Pyytäkää yritykseltä ajantasainen linkki.',
  'keinLink.titel': 'Linkki on vajaa',
  'keinLink.text': 'Avatkaa koko linkki talvihoitoyrityksenne viestistä – se päättyy pitkään merkkijonoon ”#”-merkin jälkeen.',
  'gedrosselt.titel': 'Odottakaa hetki',
  'gedrosselt.text1': 'Tästä yhteydestä tuli lyhyessä ajassa hyvin paljon hakuja. Yrittäkää uudelleen noin {{n}} minuutin kuluttua.',
  'gedrosselt.textN': 'Tästä yhteydestä tuli lyhyessä ajassa hyvin paljon hakuja. Yrittäkää uudelleen noin {{n}} minuutin kuluttua.',
  'fehler.titel': 'Ei juuri nyt saatavilla',
  'fehler.text': 'Raportteja ei voi juuri nyt ladata. Yrittäkää uudelleen muutaman minuutin kuluttua.',
  'fehler.knopf': 'Yritä uudelleen',

  'abm.seitenTitel': 'Raporttisähköpostien peruminen',
  'abm.keinLink.titel': 'Linkki on vajaa',
  'abm.keinLink.text': 'Avatkaa peruutuslinkki kokonaisena sähköpostista (raporttisähköpostin aivan alareunassa).',
  'abm.start.titel': 'Raporttisähköpostien peruminen',
  'abm.start.text':
    'Saatte jokaisen talvihoitokäyntipäivän jälkeen automaattisesti raportin sähköpostitse. Haluatteko lopettaa näiden sähköpostien vastaanottamisen?',
  'abm.knopf': 'Peru tilaus',
  'abm.moment': 'Hetkinen …',
  'abm.ab.titel': 'Tilaus peruttu',
  'abm.ab.text': 'Ette saa enää raporttisähköposteja{{vonBetrieb}}{{anAdresse}}. Itse raportit säilyvät tallessa yrityksellä.',
  'abm.vonBetrieb': ' lähettäjältä {{betrieb}}',
  'abm.anAdresse': ' (osoitteeseen {{email}})',
  'abm.wieder': 'Tilaa sittenkin uudelleen',
  'abm.aktiv.titel': 'Tilattu uudelleen',
  'abm.aktiv.text': 'Saatte taas raporttisähköpostit{{vonBetrieb}} – yhden sähköpostin jokaisen käyntipäivän jälkeen.',
  'abm.gesperrt.titel': 'Ei enää raporttisähköposteja',
  'abm.gesperrt.text':
    'Tähän osoitteeseen ei enää lähetetä raporttisähköposteja{{vonBetrieb}}. Kysymyksissä ottakaa yhteyttä suoraan yritykseen.',
  'abm.ungueltig.titel': 'Tämä linkki ei ole voimassa',
  'abm.ungueltig.text': 'Peruutuslinkki on vajaa tai ei ole enää käytössä.',
  'abm.fehler.titel': 'Ei juuri nyt mahdollista',
  'abm.fehler.text': 'Yrittäkää uudelleen muutaman minuutin kuluttua.',
  'abm.zurueck': 'Takaisin',
  'abm.fuss': 'Raportti luotu WinterDexillä',
  'abm.od.start.text': 'Saatte kohteen tehtäväraportin automaattisesti sähköpostitse. Haluatteko lopettaa näiden sähköpostien vastaanottamisen?',
  'abm.od.aktiv.text': 'Saatte taas raporttisähköpostit{{vonBetrieb}}.',
  'abm.od.fuss': 'Tehtäväraportti luotu ObjektDexillä',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Tietolähde: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Tietopohja: Deutscher Wetterdienst, omat laskelmat (CC BY 4.0)',
  meteoschweiz: 'Lähde: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Säätiedot: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Arvioinut WinterDex; mainitut tahot eivät ole osallisina.',
};
