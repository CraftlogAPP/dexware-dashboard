// Polnisch (pl) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Mehrzahl: „<Schlüssel>#few|many“ = Form nach Intl.PluralRules (Auswahl in kundenText); sonst gilt der Schlüssel selbst.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Raport z zimowego utrzymania',
  'nachweis.titelObjekt': 'Raport z zimowego utrzymania – {{objekt}}',
  'nachweis.laden': 'Wczytywanie raportów …',
  'nachweis.flaechen': 'Powierzchnie: {{flaechen}}',
  'nachweis.zeitraumAria': 'Okres',
  'nachweis.pdf': 'Zapisz jako PDF',
  'nachweis.von': 'od',
  'nachweis.bis': 'do',
  'nachweis.anzeigen': 'Pokaż',
  'nachweis.zahl.einsatz': 'zlecenie',
  'nachweis.zahl.einsaetze': 'zleceń',
  'nachweis.zahl.einsaetze#few': 'zlecenia',
  'nachweis.zahl.einsaetze#many': 'zleceń',
  'nachweis.zahl.tag': 'dzień ze zleceniem',
  'nachweis.zahl.tage': 'dni ze zleceniami',
  'nachweis.zahl.tage#few': 'dni ze zleceniami',
  'nachweis.zahl.tage#many': 'dni ze zleceniami',
  'nachweis.zahl.vonGesamt': '{{n}} z {{gesamt}}',
  'nachweis.zahl.vorOrt': 'potwierdzone na miejscu przez GPS',
  'nachweis.zahl.letzter': 'ostatnie zlecenie',
  'nachweis.zeitraum': 'Okres: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'oraz {{n}} anulowany wpis (oznaczony)',
  'nachweis.zeitraum.storniertN': 'oraz {{n}} anulowanych wpisów (oznaczonych)',
  'nachweis.zeitraum.storniertN#few': 'oraz {{n}} anulowane wpisy (oznaczone)',
  'nachweis.zeitraum.storniertN#many': 'oraz {{n}} anulowanych wpisów (oznaczonych)',
  'nachweis.zeitraum.laedt': 'wczytywanie …',
  'nachweis.gekuerzt': 'Wyświetlono najnowsze 1000 zleceń z tego okresu — aby zobaczyć starsze, prosimy wybrać krótszy okres.',
  'nachweis.fotosGekuerzt':
    'Zdjęcia starszych zleceń z tego okresu nie są tu uwzględnione (najwyżej 300 zdjęć na jedno pobranie) — prosimy wybrać krótszy okres.',
  'nachweis.leer': 'W wybranym okresie nie udokumentowano żadnych zleceń.',
  'nachweis.fotoDialog': 'Zdjęcie',
  'nachweis.fotoGross': 'Zdjęcie do zlecenia',

  'zeitraum.saison': 'Sezon {{saison}}',
  'zeitraum.eigen': 'Własny okres',

  'einsatz.storniert': 'Anulowano — wycofane przez firmę, nie liczy się jako zlecenie',
  'einsatz.nachgetragen': 'Wpisano później',
  'einsatz.fotoAria': 'Pokaż zdjęcie {{n}} w pełnym rozmiarze',
  'einsatz.fotoAlt': 'Zdjęcie {{n}} do zlecenia',
  'einsatz.weitereFoto1': 'Firma posiada jeszcze {{n}} zdjęcie',
  'einsatz.weitereFotoN': 'Firma posiada jeszcze {{n}} zdjęć',
  'einsatz.weitereFotoN#few': 'Firma posiada jeszcze {{n}} zdjęcia',
  'einsatz.weitereFotoN#many': 'Firma posiada jeszcze {{n}} zdjęć',
  'einsatz.pruefcode': 'Kod weryfikacyjny {{code}}',
  'einsatz.eingang': 'Odebrano na serwerze {{zeit}}',

  'massnahme.cleared': 'Odśnieżono',
  'massnahme.gritted': 'Posypano',
  'massnahme.cleared_gritted': 'Odśnieżono + posypano',
  'massnahme.checked_no_action': 'Sprawdzono — działania zbędne',

  'gps.vor_ort': 'Potwierdzone na miejscu przez GPS',
  'gps.gps': 'Jest pieczątka GPS, bez potwierdzenia przy obiekcie',
  'gps.ohne': 'Bez pieczątki GPS',

  'streumittel.Splitt': 'Grys',
  'streumittel.Salz': 'Sól',
  'streumittel.Sole': 'Solanka',
  'streumittel.Granulat': 'Granulat',
  'streumittel.Sonstiges': 'Inne',

  'wetter.schneefall': 'Opady śniegu {{wert}}',
  'wetter.niederschlag': 'Opady {{wert}}',
  'wetter.wind': 'Wiatr {{wert}}',

  'zeit.alleOrtszeit': 'Wszystkie godziny w czasie lokalnym{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Wszystkie godziny w UTC',

  'pdf.ios':
    'Aby zapisać jako PDF: w oknie drukowania prosimy dotknąć u góry ikony udostępniania → „Zachowaj w Plikach” (albo wysłać bezpośrednio e-mailem/przez WhatsApp).',
  'pdf.android': 'Aby zapisać jako PDF: w oknie drukowania prosimy wybrać u góry jako drukarkę „Zapisz jako PDF”.',
  'pdf.sonst': 'W oknie drukowania prosimy wybrać „Zapisz jako PDF”.',

  'fuss.titel': 'Raport z udokumentowanych zleceń.',
  'fuss.text':
    'Dane pochodzą z dokumentacji zleceń firmy {{betrieb}}. Czas odbioru na serwerze i porównanie pieczątki GPS z lokalizacją obiektu serwer zapisuje przy odbiorze; każdy wpis ma kod weryfikacyjny i nie można go później zmienić — anulowane wpisy pozostają widoczne i oznaczone. Warunki pogodowe zostały pobrane automatycznie w czasie zlecenia.',
  'fuss.ohneGps': 'Współrzędne GPS nie są tu pokazywane.',
  'fuss.ohneGpsNamen': 'Współrzędne GPS i nazwiska pracowników nie są tu pokazywane.',
  'fuss.stand': 'Stan na: {{zeit}}',
  'fuss.gueltigBis': 'Ten link jest ważny do {{tag}}.',
  'fuss.marke': 'Raport utworzony w {{winterdex}} – aplikacji do zimowego utrzymania · winterdex.dexware.app',
  'fuss.mehr': 'Więcej aplikacji do obsługi obiektów i obowiązkowych kontroli:',
  'fuss.datenschutz': 'Polityka prywatności',
  'fuss.impressum': 'Nota prawna',

  'ruht.titel': 'Raporty są obecnie wstrzymane',
  'ruht.text': '{{objekt}}: raporty online nie są obecnie włączone.',
  'ruht.objektLeer': 'Ten obiekt',
  'ruht.kontakt': 'W sprawie raportów prosimy o bezpośredni kontakt z firmą {{betrieb}}.',
  'ruht.betriebLeer': 'zimowego utrzymania obsługującą Państwa obiekt',
  'ungueltig.titel': 'Ten link jest nieważny',
  'ungueltig.text': 'Link mógł zostać wycofany przez firmę zimowego utrzymania, wygasnąć lub zostać niekompletnie skopiowany.',
  'ungueltig.tipp': 'Prosimy zwrócić się do firmy o aktualny link.',
  'keinLink.titel': 'Niekompletny link',
  'keinLink.text': 'Prosimy otworzyć pełny link z wiadomości od firmy zimowego utrzymania — kończy się on długim ciągiem znaków po „#”.',
  'gedrosselt.titel': 'Prosimy chwilę poczekać',
  'gedrosselt.text1': 'Z tego połączenia przyszło w krótkim czasie bardzo wiele zapytań. Prosimy spróbować ponownie za ok. {{n}} minutę.',
  'gedrosselt.textN': 'Z tego połączenia przyszło w krótkim czasie bardzo wiele zapytań. Prosimy spróbować ponownie za ok. {{n}} minut.',
  'gedrosselt.textN#few':
    'Z tego połączenia przyszło w krótkim czasie bardzo wiele zapytań. Prosimy spróbować ponownie za ok. {{n}} minuty.',
  'gedrosselt.textN#many':
    'Z tego połączenia przyszło w krótkim czasie bardzo wiele zapytań. Prosimy spróbować ponownie za ok. {{n}} minut.',
  'fehler.titel': 'Chwilowo niedostępne',
  'fehler.text': 'Nie można teraz wczytać raportów. Prosimy spróbować ponownie za kilka minut.',
  'fehler.knopf': 'Spróbuj ponownie',

  'abm.seitenTitel': 'Rezygnacja z e-maili z raportami',
  'abm.keinLink.titel': 'Niekompletny link',
  'abm.keinLink.text': 'Prosimy otworzyć pełny link do wypisania się z e-maila (na samym dole e-maila z raportem).',
  'abm.start.titel': 'Rezygnacja z e-maili z raportami',
  'abm.start.text':
    'Po każdym dniu ze zleceniem zimowego utrzymania otrzymują Państwo automatycznie raport e-mailem. Czy chcą Państwo zrezygnować z tych e-maili?',
  'abm.knopf': 'Wypisz się',
  'abm.moment': 'Chwileczkę …',
  'abm.ab.titel': 'Wypisano',
  'abm.ab.text':
    'Nie będą już Państwo otrzymywać e-maili z raportami{{vonBetrieb}}{{anAdresse}}. Same raporty pozostają zapisane w firmie.',
  'abm.vonBetrieb': ' od firmy {{betrieb}}',
  'abm.anAdresse': ' (na adres {{email}})',
  'abm.wieder': 'Zapisz się ponownie',
  'abm.aktiv.titel': 'Zapisano ponownie',
  'abm.aktiv.text': 'Ponownie będą Państwo otrzymywać e-maile z raportami{{vonBetrieb}} – po każdym dniu ze zleceniem jeden e-mail.',
  'abm.gesperrt.titel': 'Bez dalszych e-maili z raportami',
  'abm.gesperrt.text':
    'Na ten adres nie są już wysyłane e-maile z raportami{{vonBetrieb}}. W razie pytań prosimy o bezpośredni kontakt z firmą.',
  'abm.ungueltig.titel': 'Ten link jest nieważny',
  'abm.ungueltig.text': 'Link do wypisania się jest niekompletny lub już nieaktywny.',
  'abm.fehler.titel': 'Chwilowo niemożliwe',
  'abm.fehler.text': 'Prosimy spróbować ponownie za kilka minut.',
  'abm.zurueck': 'Powrót',
  'abm.fuss': 'Raport utworzony w WinterDex',
  'abm.od.start.text': 'Raport z usług dla obiektu otrzymują Państwo automatycznie e-mailem. Czy chcą Państwo zrezygnować z tych e-maili?',
  'abm.od.aktiv.text': 'Ponownie będą Państwo otrzymywać e-maile z raportami{{vonBetrieb}}.',
  'abm.od.fuss': 'Raport z usług utworzony w ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Źródło danych: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Podstawa danych: Deutscher Wetterdienst, obliczenia własne (CC BY 4.0)',
  meteoschweiz: 'Źródło: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Dane pogodowe: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Opracowane przez WinterDex; wymienione instytucje nie biorą w tym udziału.',
};
