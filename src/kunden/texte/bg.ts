// Bulgarisch (bg) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Протокол за зимно поддържане',
  'nachweis.titelObjekt': 'Протокол за зимно поддържане – {{objekt}}',
  'nachweis.laden': 'Протоколите се зареждат …',
  'nachweis.flaechen': 'Площи: {{flaechen}}',
  'nachweis.zeitraumAria': 'Период',
  'nachweis.pdf': 'Запазете като PDF',
  'nachweis.von': 'от',
  'nachweis.bis': 'до',
  'nachweis.anzeigen': 'Покажете',
  'nachweis.zahl.einsatz': 'обслужване',
  'nachweis.zahl.einsaetze': 'обслужвания',
  'nachweis.zahl.tag': 'ден с обслужване',
  'nachweis.zahl.tage': 'дни с обслужвания',
  'nachweis.zahl.vonGesamt': '{{n}} от {{gesamt}}',
  'nachweis.zahl.vorOrt': 'потвърдени на място чрез GPS',
  'nachweis.zahl.letzter': 'последно обслужване',
  'nachweis.zeitraum': 'Период: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'плюс {{n}} анулиран запис (отбелязан)',
  'nachweis.zeitraum.storniertN': 'плюс {{n}} анулирани записа (отбелязани)',
  'nachweis.zeitraum.laedt': 'зарежда се …',
  'nachweis.gekuerzt': 'Показани са последните 1000 обслужвания за този период — за по-стари, моля, изберете по-кратък период.',
  'nachweis.fotosGekuerzt':
    'Снимките на по-старите обслужвания за този период не са включени тук (най-много 300 снимки на заявка) — моля, изберете по-кратък период.',
  'nachweis.leer': 'За избрания период няма документирани обслужвания.',
  'nachweis.fotoDialog': 'Снимка',
  'nachweis.fotoGross': 'Снимка към обслужването',

  'zeitraum.saison': 'Сезон {{saison}}',
  'zeitraum.eigen': 'Друг период',

  'einsatz.storniert': 'Анулирано — оттеглено от фирмата, не се брои за обслужване',
  'einsatz.nachgetragen': 'Въведено впоследствие',
  'einsatz.fotoAria': 'Покажете снимка {{n}} в голям размер',
  'einsatz.fotoAlt': 'Снимка {{n}} към обслужването',
  'einsatz.weitereFoto1': 'Още {{n}} снимка е налична при фирмата',
  'einsatz.weitereFotoN': 'Още {{n}} снимки са налични при фирмата',
  'einsatz.pruefcode': 'Код за проверка {{code}}',
  'einsatz.eingang': 'Получено от сървъра {{zeit}}',

  'massnahme.cleared': 'Почистено',
  'massnahme.gritted': 'Посипано',
  'massnahme.cleared_gritted': 'Почистено + посипано',
  'massnahme.checked_no_action': 'Проверено — не са нужни мерки',

  'gps.vor_ort': 'Потвърдено на място чрез GPS',
  'gps.gps': 'Има GPS печат, но не е потвърден при обекта',
  'gps.ohne': 'Без GPS печат',

  'streumittel.Splitt': 'Чакъл',
  'streumittel.Salz': 'Сол',
  'streumittel.Sole': 'Саламура',
  'streumittel.Granulat': 'Гранулат',
  'streumittel.Sonstiges': 'Друго',

  'wetter.schneefall': 'Снеговалеж {{wert}}',
  'wetter.niederschlag': 'Валежи {{wert}}',
  'wetter.wind': 'Вятър {{wert}}',

  'zeit.alleOrtszeit': 'Всички часове са в местно време{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Всички часове са в UTC',

  'pdf.ios':
    'За PDF: в прозореца за печат докоснете символа за споделяне горе → „Запазване във Файлове“ (или изпратете директно по имейл/WhatsApp).',
  'pdf.android': 'За PDF: в диалоговия прозорец за печат изберете горе като принтер „Запазване като PDF“.',
  'pdf.sonst': 'В диалоговия прозорец за печат изберете „Запазване като PDF“.',

  'fuss.titel': 'Протокол на документираните обслужвания.',
  'fuss.text':
    'Данните са от документацията на обслужванията на {{betrieb}}. Часът на получаване и сравнението на GPS печата с местоположението на обекта се записват от сървъра при получаването; всеки запис носи код за проверка и след това не може да бъде променян — анулираните записи остават видими и отбелязани. Метеоусловията са извлечени автоматично към момента на обслужването.',
  'fuss.ohneGps': 'GPS координатите не се показват тук.',
  'fuss.ohneGpsNamen': 'GPS координатите и имената на служителите не се показват тук.',
  'fuss.stand': 'Актуално към {{zeit}}',
  'fuss.gueltigBis': 'Този линк е валиден до {{tag}}.',
  'fuss.marke': 'Протоколът е създаден с {{winterdex}} – приложението за зимно поддържане · winterdex.dexware.app',
  'fuss.mehr': 'Още приложения за поддръжка на обекти и задължителни проверки:',
  'fuss.datenschutz': 'Поверителност',
  'fuss.impressum': 'Правна информация',

  'ruht.titel': 'Протоколите са на пауза',
  'ruht.text': 'Онлайн протоколите за {{objekt}} в момента не са активирани.',
  'ruht.objektLeer': 'този обект',
  'ruht.kontakt': 'За протоколи, моля, обърнете се директно към {{betrieb}}.',
  'ruht.betriebLeer': 'вашата фирма за зимно поддържане',
  'ungueltig.titel': 'Този линк не е валиден',
  'ungueltig.text': 'Линкът може да е бил оттеглен от фирмата за зимно поддържане, да е изтекъл или да е копиран непълно.',
  'ungueltig.tipp': 'Моля, поискайте актуален линк от фирмата.',
  'keinLink.titel': 'Непълен линк',
  'keinLink.text':
    'Моля, отворете пълния линк от съобщението на вашата фирма за зимно поддържане — той завършва с дълга поредица от знаци след „#“.',
  'gedrosselt.titel': 'Моля, изчакайте малко',
  'gedrosselt.text1': 'От тази връзка дойдоха много заявки за кратко време. Моля, опитайте отново след около {{n}} минута.',
  'gedrosselt.textN': 'От тази връзка дойдоха много заявки за кратко време. Моля, опитайте отново след около {{n}} минути.',
  'fehler.titel': 'В момента не е достъпно',
  'fehler.text': 'Протоколите не могат да бъдат заредени в момента. Моля, опитайте отново след няколко минути.',
  'fehler.knopf': 'Опитайте отново',

  'abm.seitenTitel': 'Отписване от имейлите с протоколи',
  'abm.keinLink.titel': 'Непълен линк',
  'abm.keinLink.text': 'Моля, отворете пълния линк за отписване от имейла (най-долу в имейла с протокола).',
  'abm.start.titel': 'Отписване от имейлите с протоколи',
  'abm.start.text':
    'След всеки ден с обслужване по зимното поддържане автоматично получавате протокол по имейл. Искате ли да спрете да получавате тези имейли?',
  'abm.knopf': 'Отпишете се',
  'abm.moment': 'Един момент …',
  'abm.ab.titel': 'Отписани сте',
  'abm.ab.text': 'Вече няма да получавате имейли с протоколи{{vonBetrieb}}{{anAdresse}}. Самите протоколи остават запазени при фирмата.',
  'abm.vonBetrieb': ' от {{betrieb}}',
  'abm.anAdresse': ' (на {{email}})',
  'abm.wieder': 'Абонирайте се отново',
  'abm.aktiv.titel': 'Абонирани сте отново',
  'abm.aktiv.text': 'Отново ще получавате имейлите с протоколи{{vonBetrieb}} – по един имейл след всеки ден с обслужване.',
  'abm.gesperrt.titel': 'Без повече имейли с протоколи',
  'abm.gesperrt.text':
    'На този адрес вече не се изпращат имейли с протоколи{{vonBetrieb}}. При въпроси, моля, обърнете се директно към фирмата.',
  'abm.ungueltig.titel': 'Този линк не е валиден',
  'abm.ungueltig.text': 'Линкът за отписване е непълен или вече не е активен.',
  'abm.fehler.titel': 'В момента не е възможно',
  'abm.fehler.text': 'Моля, опитайте отново след няколко минути.',
  'abm.zurueck': 'Назад',
  'abm.fuss': 'Протоколът е създаден с WinterDex',
  'abm.od.start.text': 'Автоматично получавате по имейл протокола за услугите за даден обект. Искате ли да спрете да получавате тези имейли?',
  'abm.od.aktiv.text': 'Отново ще получавате имейлите с протоколи{{vonBetrieb}}.',
  'abm.od.fuss': 'Протоколът за услугите е създаден с ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Източник на данни: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Основа на данните: Deutscher Wetterdienst, собствени изчисления (CC BY 4.0)',
  meteoschweiz: 'Източник: MeteoSwiss (CC BY 4.0)',
  'open-meteo': 'Метеоданни: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Обработено от WinterDex; посочените организации не участват в това.',
};
