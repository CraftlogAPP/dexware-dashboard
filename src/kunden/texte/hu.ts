// Ungarisch (hu) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Téli üzemeltetési igazolás',
  'nachweis.titelObjekt': 'Téli üzemeltetési igazolás – {{objekt}}',
  'nachweis.laden': 'Igazolások betöltése …',
  'nachweis.flaechen': 'Felületek: {{flaechen}}',
  'nachweis.zeitraumAria': 'Időszak',
  'nachweis.pdf': 'Mentés PDF-ként',
  'nachweis.von': 'ettől:',
  'nachweis.bis': 'eddig:',
  'nachweis.anzeigen': 'Megjelenítés',
  'nachweis.zahl.einsatz': 'munka',
  'nachweis.zahl.einsaetze': 'munka',
  'nachweis.zahl.tag': 'nap munkával',
  'nachweis.zahl.tage': 'nap munkával',
  'nachweis.zahl.vonGesamt': '{{n}}/{{gesamt}}',
  'nachweis.zahl.vorOrt': 'helyszínen GPS-szel megerősítve',
  'nachweis.zahl.letzter': 'utolsó munka',
  'nachweis.zeitraum': 'Időszak: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'továbbá {{n}} sztornózott bejegyzés (megjelölve)',
  'nachweis.zeitraum.storniertN': 'továbbá {{n}} sztornózott bejegyzés (megjelölve)',
  'nachweis.zeitraum.laedt': 'betöltés …',
  'nachweis.gekuerzt': 'Az időszak legutóbbi 1000 munkája látható – a korábbiakhoz kérjük, válasszon rövidebb időszakot.',
  'nachweis.fotosGekuerzt':
    'Az időszak korábbi munkáinak fotói itt nem szerepelnek (lekérésenként legfeljebb 300 fotó) – kérjük, válasszon rövidebb időszakot.',
  'nachweis.leer': 'A kiválasztott időszakban nincs dokumentált munka.',
  'nachweis.fotoDialog': 'Fotó',
  'nachweis.fotoGross': 'Fotó a munkáról',

  'zeitraum.saison': 'Szezon {{saison}}',
  'zeitraum.eigen': 'Egyéni időszak',

  'einsatz.storniert': 'Sztornózva – a szolgáltató visszavonta, nem számít munkának',
  'einsatz.nachgetragen': 'Utólag rögzítve',
  'einsatz.fotoAria': '{{n}}. fotó megjelenítése teljes méretben',
  'einsatz.fotoAlt': '{{n}}. fotó a munkáról',
  'einsatz.weitereFoto1': '{{n}} további fotó a szolgáltatónál található',
  'einsatz.weitereFotoN': '{{n}} további fotó a szolgáltatónál található',
  'einsatz.pruefcode': 'Ellenőrző kód: {{code}}',
  'einsatz.eingang': 'Szerverre érkezés: {{zeit}}',

  'massnahme.cleared': 'Eltakarítva',
  'massnahme.gritted': 'Leszórva',
  'massnahme.cleared_gritted': 'Eltakarítva + leszórva',
  'massnahme.checked_no_action': 'Ellenőrizve – nincs teendő',

  'gps.vor_ort': 'Helyszínen GPS-szel megerősítve',
  'gps.gps': 'GPS-bélyegző megvan, az ingatlannál nincs megerősítve',
  'gps.ohne': 'GPS-bélyegző nélkül',

  'streumittel.Splitt': 'Zúzalék',
  'streumittel.Salz': 'Só',
  'streumittel.Sole': 'Sólé',
  'streumittel.Granulat': 'Granulátum',
  'streumittel.Sonstiges': 'Egyéb',

  'wetter.schneefall': 'Havazás {{wert}}',
  'wetter.niederschlag': 'Csapadék {{wert}}',
  'wetter.wind': 'Szél {{wert}}',

  'zeit.alleOrtszeit': 'Minden időpont helyi idő szerint{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Minden időpont UTC szerint',

  'pdf.ios':
    'PDF-ként: a nyomtatási ablakban koppintson felül a megosztás ikonra → „Mentés a Fájlok appba” (vagy küldje el közvetlenül e-mailben/WhatsAppon).',
  'pdf.android': 'PDF-ként: a nyomtatási párbeszédablakban felül nyomtatóként válassza a „Mentés PDF-ként” lehetőséget.',
  'pdf.sonst': 'A nyomtatási párbeszédablakban válassza a „Mentés PDF-ként” lehetőséget.',

  'fuss.titel': 'A dokumentált munkák igazolása.',
  'fuss.text':
    'Az adatok a szolgáltató ({{betrieb}}) munkadokumentációjából származnak. A szerverre érkezés idejét és a GPS-bélyegző összevetését az ingatlan helyével a szerver a beérkezéskor rögzíti; minden bejegyzés ellenőrző kódot kap, és utána már nem módosítható – a sztornózott bejegyzések megjelölve láthatók maradnak. Az időjárási helyzetet a rendszer a munka időpontjában automatikusan lekérte.',
  'fuss.ohneGps': 'A GPS-koordináták itt nem láthatók.',
  'fuss.ohneGpsNamen': 'A GPS-koordináták és a munkatársak neve itt nem láthatók.',
  'fuss.stand': 'Állapot: {{zeit}}',
  'fuss.gueltigBis': 'Ez a link eddig érvényes: {{tag}}.',
  'fuss.marke': 'Az igazolás készült: {{winterdex}} – az app a téli üzemeltetéshez · winterdex.dexware.app',
  'fuss.mehr': 'További appok az ingatlanüzemeltetéshez és a felülvizsgálati kötelezettségekhez:',
  'fuss.datenschutz': 'Adatvédelem',
  'fuss.impressum': 'Impresszum',

  'ruht.titel': 'Az igazolások jelenleg szünetelnek',
  'ruht.text': 'Az online igazolások {{objekt}} esetében jelenleg nincsenek engedélyezve.',
  'ruht.objektLeer': 'ezen ingatlan',
  'ruht.kontakt': 'Igazolásokért kérjük, forduljon közvetlenül a szolgáltatóhoz: {{betrieb}}.',
  'ruht.betriebLeer': 'az Ön téli üzemeltetési szolgáltatója',
  'ungueltig.titel': 'Ez a link nem érvényes',
  'ungueltig.text': 'Lehet, hogy a téli üzemeltetési szolgáltató visszavonta a linket, a link lejárt, vagy csak részben másolták ki.',
  'ungueltig.tipp': 'Aktuális linkért kérjük, forduljon a szolgáltatóhoz.',
  'keinLink.titel': 'Hiányos link',
  'keinLink.text':
    'Kérjük, nyissa meg a teljes linket a téli üzemeltetési szolgáltatója üzenetéből – a link a „#” jel utáni hosszú karaktersorral végződik.',
  'gedrosselt.titel': 'Kérjük, várjon egy kicsit',
  'gedrosselt.text1': 'Erről a kapcsolatról rövid idő alatt nagyon sok lekérés érkezett. Kérjük, kb. {{n}} perc múlva próbálja újra.',
  'gedrosselt.textN': 'Erről a kapcsolatról rövid idő alatt nagyon sok lekérés érkezett. Kérjük, kb. {{n}} perc múlva próbálja újra.',
  'fehler.titel': 'Jelenleg nem érhető el',
  'fehler.text': 'Az igazolások jelenleg nem tölthetők be. Kérjük, néhány perc múlva próbálja újra.',
  'fehler.knopf': 'Próbálja újra',

  'abm.seitenTitel': 'Leiratkozás az igazoló e-mailekről',
  'abm.keinLink.titel': 'Hiányos link',
  'abm.keinLink.text': 'Kérjük, a leiratkozási linket teljes egészében nyissa meg az e-mailből (az igazoló e-mail legalján található).',
  'abm.start.titel': 'Leiratkozás az igazoló e-mailekről',
  'abm.start.text':
    'Minden olyan nap után, amelyen téli üzemeltetési munka történt, automatikusan igazolást kap e-mailben. Nem szeretné többé megkapni ezeket az e-maileket?',
  'abm.knopf': 'Leiratkozás',
  'abm.moment': 'Egy pillanat …',
  'abm.ab.titel': 'Leiratkozva',
  'abm.ab.text':
    'Többé nem kap igazoló e-maileket{{vonBetrieb}}{{anAdresse}}. Maguk az igazolások továbbra is a szolgáltatónál vannak tárolva.',
  'abm.vonBetrieb': ' {{betrieb}} részéről',
  'abm.anAdresse': ' (címzett: {{email}})',
  'abm.wieder': 'Újbóli feliratkozás',
  'abm.aktiv.titel': 'Újra feliratkozva',
  'abm.aktiv.text': 'Ismét megkapja az igazoló e-maileket{{vonBetrieb}} – minden olyan nap után egyet, amelyen munka történt.',
  'abm.gesperrt.titel': 'Nincs több igazoló e-mail',
  'abm.gesperrt.text':
    'Erre a címre{{vonBetrieb}} több igazoló e-mail nem megy. Kérdés esetén kérjük, forduljon közvetlenül a szolgáltatóhoz.',
  'abm.ungueltig.titel': 'Ez a link nem érvényes',
  'abm.ungueltig.text': 'A leiratkozási link hiányos, vagy már nem aktív.',
  'abm.fehler.titel': 'Jelenleg nem lehetséges',
  'abm.fehler.text': 'Kérjük, néhány perc múlva próbálja újra.',
  'abm.zurueck': 'Vissza',
  'abm.fuss': 'Az igazolás a WinterDexszel készült',
  'abm.od.start.text': 'Egy ingatlan munkaigazolását automatikusan megkapja e-mailben. Nem szeretné többé megkapni ezeket az e-maileket?',
  'abm.od.aktiv.text': 'Ismét megkapja az igazoló e-maileket{{vonBetrieb}}.',
  'abm.od.fuss': 'A munkaigazolás az ObjektDexszel készült',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Adatforrás: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Adatalap: Deutscher Wetterdienst, saját számítások (CC BY 4.0)',
  meteoschweiz: 'Forrás: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Időjárási adatok: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'A kiértékelést a WinterDex végezte; a megnevezett szervezetek ebben nem vesznek részt.',
};
