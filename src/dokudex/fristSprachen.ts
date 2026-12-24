// Wörter und Schreibweisen für das Fristdatum in den weiteren Sprachen (23.12.2026) — Daten für deadlineDate.ts,
// unverändert aus der App (DokuDex/src/services/fristSprachen.js; Vergleich in tests/dokudex-fristen.test.mjs).
// Deutsch und Englisch stehen dort und bleiben, wie sie sind. Das hier ist nur die zweite Quelle: Die KI liefert zu jeder
// Frist schon ein ISO-Datum (deadlineDates); der Text zählt, wenn es fehlt oder ein früheres Datum nennt.
//   monate   12 Einträge: volle Namen (auch gebeugt) | Abkürzungen — Abkürzungen gelten nur mit Jahr („5 set 2026“)
//   ende     davor: das Datum ist die Frist          anfang   davor: Beginn oder Briefdatum
//   nachEnde / nachAnfang   dasselbe HINTER dem Datum (ungarisch „május 6-ig“, finnisch „6.5. mennessä“)
//   vor / nachVor   „vor dem 15.“: Der 15. gehört nicht mehr zur Frist, letzter Tag ist der 14.   nicht   hebt „vor“ auf („nicht vor dem“)
//   bereich  Wort zwischen zwei Daten („du 1er au 6 mai“)
export interface FristWorte {
  monate: string[];
  ende: string;
  anfang: string;
  nicht: string;
  bereich: string;
  vor?: string;
  nachVor?: string;
  nachEnde?: string;
  nachAnfang?: string;
}
export const FRIST_SPRACHE: Record<string, FristWorte> = {
  fr: {
    monate: ['janvier|janv', 'février fevrier|févr fevr', 'mars', 'avril|avr', 'mai', 'juin', 'juillet|juil', 'août aout', 'septembre|sept', 'octobre|oct', 'novembre|nov', 'décembre decembre|déc dec'],
    ende: "jusqu['’]au|avant|au plus tard|d['’]ici|échéance|échoit|date limite|expire|délai",
    anfang: 'du|à partir du|à compter du|depuis|dès le|daté[e]? du|en date du|émise? le|reçue? le',
    vor: 'avant|antérieurement au',
    nicht: '(?:ne|pas|jamais)',
    bereich: 'au',
  },
  it: {
    monate: ['gennaio|gen', 'febbraio|feb', 'marzo|mar', 'aprile|apr', 'maggio|mag', 'giugno|giu', 'luglio|lug', 'agosto|ago', 'settembre|set sett', 'ottobre|ott', 'novembre|nov', 'dicembre|dic'],
    ende: "entro|fino al(?:l['’])?|non oltre|prima del(?:l['’])?|scadenza|scade|termine",
    anfang: "dal(?:l['’])?|del(?:l['’])?|a partire dal|a decorrere dal|emess[ao] il|ricevut[ao] il|datat[ao]",
    vor: "prima (?:del|di|dell['’])",
    nicht: 'non',
    bereich: "al(?:l['’])?",
  },
  nl: {
    monate: ['januari|jan', 'februari|feb', 'maart|mrt', 'april|apr', 'mei', 'juni|jun', 'juli|jul', 'augustus|aug', 'september|sep sept', 'oktober|okt', 'november|nov', 'december|dec'],
    ende: 'tot|tot en met|t/m|uiterlijk|vóór|voor|vervalt|vervaldatum|einddatum|deadline|termijn',
    anfang: 'van|vanaf|sinds|gedateerd|d\\.d\\.|ontvangen|afgegeven|factuurdatum|ingaande',
    vor: 'vóór|voor',
    nicht: '(?:niet|nooit)',
    bereich: 'tot|tot en met|t/m',
  },
  pl: {
    monate: ['stycznia styczeń|sty', 'lutego luty|lut', 'marca marzec|mar', 'kwietnia kwiecień|kwi', 'maja maj', 'czerwca czerwiec|cze', 'lipca lipiec|lip', 'sierpnia sierpień|sie', 'września wrzesień|wrz', 'października październik|paź', 'listopada listopad|lis', 'grudnia grudzień|gru'],
    ende: 'do|do dnia|najpóźniej|przed|termin|upływa|wygasa|płatn[ea]',
    anfang: 'od|od dnia|z dnia|wystawion[aeoy]|otrzyman[aeoy]|począwszy|data wystawienia',
    vor: 'przed',
    nicht: '(?:nie|nigdy)',
    bereich: 'do|do dnia',
  },
  cs: {
    monate: ['ledna leden lednem', 'února únor únorem', 'března březen březnem', 'dubna duben dubnem', 'května květen květnem', 'června červen červnem', 'července červenec červencem', 'srpna srpen srpnem', 'září zářím', 'října říjen říjnem', 'listopadu listopad listopadem', 'prosince prosinec prosincem'],
    ende: 'do|nejpozději|před|splatnost|splatn[éáý]|termín|lhůta|končí|vyprší',
    anfang: 'od|ode dne|ze dne|vystaven[oaý]|doručen[oaý]|přijat[oaý]|počínaje|datum vystavení',
    vor: 'před|přede',
    nicht: '(?:ne|nikdy)',
    bereich: 'do',
  },
  hu: {
    monate: ['január|jan', 'február|febr', 'március|márc', 'április|ápr', 'május|máj', 'június|jún', 'július|júl', 'augusztus|aug', 'szeptember|szept', 'október|okt', 'november|nov', 'december|dec'],
    ende: 'legkésőbb|határidő[a-zé]*|esedékes[a-zé]*|lejárat[a-zé]*|lejár',
    anfang: 'kelt|kelte|kiállítva|kiállítás|kezdete|érkezett|kezdve',
    nachEnde: '-?ig|előtt|-?á?ig',
    nachAnfang: '-?(?:tól|től|jától|jétől|étől|ától)|-?á?n kelt',
    nachVor: '\\s*-?(?:je|jé|ja|e|é|a|i)?',
    nicht: '(?:nem|ne)',
    bereich: '(?!)',
  },
  ro: {
    monate: ['ianuarie|ian', 'februarie|feb', 'martie|mar', 'aprilie|apr', 'mai', 'iunie|iun', 'iulie|iul', 'august|aug', 'septembrie|sept', 'octombrie|oct', 'noiembrie|nov noi', 'decembrie|dec'],
    ende: 'până la|până pe|până în|până|cel târziu|înainte de|scaden[țt][ăa]|scadent[ăe]?|termen|termenul|expiră',
    anfang: 'de la|din|din data de|începând cu|emis[ăe]?|primit[ăe]?|datat[ăe]?',
    vor: 'înainte de|înaintea',
    nicht: 'nu',
    bereich: 'la|până la|până pe|până în',
  },
  bg: {
    monate: ['януари|ян', 'февруари|фев', 'март|мар', 'април|апр', 'май', 'юни', 'юли', 'август|авг', 'септември|сеп септ', 'октомври|окт', 'ноември|ное ноем', 'декември|дек'],
    ende: 'до|най-късно|преди|краен срок|срок|срокът|падеж|изтича',
    anfang: 'от|считано от|издаден[ао]?|получен[ао]?|с дата|датиран[ао]?',
    vor: 'преди',
    nicht: '(?:не|никога)',
    bereich: 'до',
  },
  fi: {
    monate: ['tammikuuta tammikuu|tammi tammik', 'helmikuuta helmikuu|helmi helmik', 'maaliskuuta maaliskuu|maalis maalisk', 'huhtikuuta huhtikuu|huhti huhtik', 'toukokuuta toukokuu|touko toukok', 'kesäkuuta kesäkuu|kesä kesäk', 'heinäkuuta heinäkuu|heinä heinäk', 'elokuuta elokuu|elo elok', 'syyskuuta syyskuu|syys syysk', 'lokakuuta lokakuu|loka lokak', 'marraskuuta marraskuu|marras marrask', 'joulukuuta joulukuu|joulu jouluk'],
    ende: 'viimeistään|ennen|eräpäivä|määräaika|määräpäivä|erääntyy|päättyy',
    anfang: 'päivätty|alkaen|saatu|vastaanotettu|laskun päivä',
    nachEnde: 'mennessä|asti|saakka',
    nachAnfang: 'alkaen|lähtien',
    vor: 'ennen',
    nicht: '(?:ei|älä)',
    bereich: '(?!)',
  },
  sv: {
    monate: ['januari|jan', 'februari|feb', 'mars|mar', 'april|apr', 'maj', 'juni|jun', 'juli|jul', 'augusti|aug', 'september|sep sept', 'oktober|okt', 'november|nov', 'december|dec'],
    ende: 'senast|till och med|t\\.o\\.m\\.|till|före|förfaller|förfallodag|förfallodatum|sista dag|löper ut',
    anfang: 'från|från och med|fr\\.o\\.m\\.|sedan|daterat|daterad|utfärdat|utfärdad|mottaget|mottagen|fakturadatum',
    vor: 'före|innan',
    nicht: '(?:inte|ej|tidigast)',
    bereich: 'till|till och med|t\\.o\\.m\\.',
  },
  nb: {
    monate: ['januar|jan', 'februar|feb', 'mars|mar', 'april|apr', 'mai', 'juni|jun', 'juli|jul', 'august|aug', 'september|sep sept', 'oktober|okt', 'november|nov', 'desember|des'],
    ende: 'senest|innen|til og med|t\\.o\\.m\\.|til|før|forfall|forfaller|forfallsdato|frist|fristen|utløper',
    anfang: 'fra|fra og med|f\\.o\\.m\\.|siden|datert|utstedt|mottatt|fakturadato',
    vor: 'før',
    nicht: 'ikke',
    bereich: 'til|til og med|t\\.o\\.m\\.',
  },
  da: {
    monate: ['januar|jan', 'februar|feb', 'marts|mar', 'april|apr', 'maj', 'juni|jun', 'juli|jul', 'august|aug', 'september|sep sept', 'oktober|okt', 'november|nov', 'december|dec'],
    ende: 'senest|inden|til og med|t\\.o\\.m\\.|til|før|forfald|forfalder|forfaldsdato|frist|fristen|udløber',
    anfang: 'fra|fra og med|f\\.o\\.m\\.|siden|dateret|udstedt|modtaget|fakturadato',
    vor: 'før|inden',
    nicht: 'ikke',
    bereich: 'til|til og med|t\\.o\\.m\\.',
  },
};
