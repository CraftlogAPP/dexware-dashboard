// Fristen-Datum aus dem Fristen-Text — aus der DokuDex-App übernommen (DokuDex/src/services/deadlineDate.js), nur mit
// TypeScript-Typen. Das Dashboard zeigt so dieselben „nächsten Fristen“ wie die Startseite der App (HomeScreen: erkanntes
// Datum ab heute, früheste zuerst). Logik nur in der App ändern und hierher übernehmen; tests/dokudex-fristen.test.mjs
// vergleicht beide Fassungen an vielen Beispielen Wert für Wert. Regeln (Fristende, „vor dem 15.“, Bereiche): siehe App-Datei.
// Fristen ohne Jahr rund um den Jahreswechsel: tests/jahreswechsel.test.mjs.
import { FRIST_SPRACHE } from './fristSprachen.ts';

/** Ein gefundenes Datum im Text */
interface Fund {
  index: number;
  end: number;
  date: Date;
  guessed: boolean;
}
/** Muster einer Sprache aus fristSprachen.ts */
interface Muster {
  monate: Record<string, number>;
  kurz: Set<string>;
  tagMonat: RegExp;
  monatTag: RegExp | null;
  ende: RegExp;
  anfang: RegExp;
  vor: RegExp | null;
  nachVor: RegExp | null;
  nicht: RegExp;
  nachEnde: RegExp | null;
  nachAnfang: RegExp | null;
  bereich: RegExp;
}

const MONTHS: Record<string, number> = {
  januar: 1, january: 1, jänner: 1, jaenner: 1, jan: 1,
  februar: 2, february: 2, feber: 2, feb: 2,
  märz: 3, maerz: 3, march: 3, mrz: 3, mar: 3,
  april: 4, apr: 4,
  mai: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  juli: 7, july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sept: 9, sep: 9,
  oktober: 10, october: 10, okt: 10, oct: 10,
  november: 11, nov: 11,
  dezember: 12, december: 12, dez: 12, dec: 12,
};
const MONTH_ALT = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
const LETTER = /[a-zäöüß]/i;

const END_WORDS = /(\bbis\b|sp(?:ä|ae)testens|f(?:ä|ae)llig|\bendet\b|\bablauf|l(?:ä|ae)uft ab|\bstichtag|frist\b|\bvor dem\b|\buntil\b|\btill\b|\bby\b|\bbefore\b|\bdue\b|no later than|\bdeadline\b|\bexpir\w*|\bends?\b)[^0-9]{0,14}$/i;
const START_WORDS = /(\bvom\b|\bab\b|\bseit\b|\bbeginn\w*|\bdatiert\b|\bausgestellt\b|\beingegangen\b|\berhalten\b|rechnungsdatum|\bfrom\b|\bsince\b|\bdated\b|\bstart\w*|\breceived\b|\bissued\b|invoice date)[^0-9]{0,14}$/i;
const RANGE_BEFORE = /(?:[–—-]|\bbis\b|\bto\b|\buntil\b)\s*(?:zum\s+|the\s+)?$/i;

// Buchstaben Latein mit Akzenten und Kyrillisch (kein \p{L} wegen Hermes)
const BU = 'a-z\\u00C0-\\u024F\\u0400-\\u04FF';

// „vor dem 15.“: Der 15. selbst gehört nicht mehr zur Frist. Zwischen „vor“ und dem Datum dürfen nur Artikel und Wochentag
// stehen („vor Freitag, dem 15.“), sonst ist etwas anderes gemeint („vor Ort am 15.“, „14 Tage vor Ablauf am 15.“).
const VOR_DE_EN = 'vor|before|prior to';
const NICHT_DE_EN = 'nicht|nie|frühestens|not|never';
const ARTIKEL = "dem|den|the|le|il|l['’]|data de|la data de|dniem|dnem";
const WOCHENTAG = [
  'montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag', 'monday|tuesday|wednesday|thursday|friday|saturday|sunday',
  'lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche', 'lunedì|martedì|mercoledì|giovedì|venerdì|sabato|domenica',
  'maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag', 'poniedziałkiem|wtorkiem|środą|czwartkiem|piątkiem|sobotą|niedzielą',
  'pondělím|úterým|středou|čtvrtkem|pátkem|sobotou|nedělí', 'luni|marți|marţi|miercuri|joi|vineri|sâmbătă|duminică',
  'понеделник|вторник|сряда|четвъртък|петък|събота|неделя', 'maanantaita|tiistaita|keskiviikkoa|torstaita|perjantaita|lauantaita|sunnuntaita',
  '(?:mån|tis|ons|tors|fre|lör|sön)dag(?:en)?', '(?:man|tirs|ons|tors|fre|lør|søn)dag', 'hétfő|kedd|szerda|csütörtök|péntek|szombat|vasárnap',
].join('|');
const DAZWISCHEN = `(?:\\s*(?:${ARTIKEL})(?![${BU}]))?(?:\\s*(?:${WOCHENTAG}),?)?(?:\\s*(?:${ARTIKEL})(?![${BU}]))?\\s*$`;
// „drei Tage vor dem 15.“ ist eine andere Rechnung → bleibt beim genannten Tag
const ZEITRAUM = new RegExp(`(?:^|[^${BU}])(?:${[
  '(?:werk|arbeits|kalender)?tage?n?|wochen?|monate?n?|jahre?n?|stunden?', '(?:working |business )?days?|weeks?|months?|years?|hours?',
  'jours?|semaines?|mois|heures?', 'giorn[oi]|settiman[ae]|mes[ei]|or[ae]', '(?:werk)?dag(?:en)?|week|weken|maand(?:en)?|uur', 'dni|dzień|tydzień|tygodni[ae]?|miesiąc[ea]?|miesięcy|godzin[ayę]?',
  'dny|dní|den|týden|týdn[yů]|měsíc[eů]?|hodin[yu]?', 'zile?|săptămân[iă]|lun[iă]|or[eă]', 'дни|ден|дена|седмиц[аи]|месеца?|часа?',
  'päivää?|viikko[a]?|kuukau(?:tta|si)|tunti[a]?', 'dag(?:ar|er|e)?|vecka|veckor|uger?|uker?|månad(?:er)?|måned(?:er)?|timm?(?:ar|er|e)',
].join('|')})\\s*$`, 'i');
// „vor dem 15.01. um 12 Uhr“: der 15. zählt noch bis zu dieser Uhrzeit
const UHRZEIT = /^,?\s*(?:[^\s0-9]{1,8}\s+){0,2}\d{1,2}(?:[:.]\d{2}(?![.\d])|\s*(?:uhr|h|am|pm|a\.m|p\.m)(?![a-z]))/i;
// „Wenn du nicht vor dem 15. kündigst“ ist eine Frist, „nicht vor dem 15. bezahlen“ nicht
const WENN = new RegExp(`(?:^|[^${BU}])(?:wenn|falls|sofern|if|unless|si|se|als|indien|tenzij|jeśli|jeżeli|pokud|ha|dacă|ако|jos|om|hvis)(?![${BU}])`, 'i');
const vorMuster = (w: string) => new RegExp(`(?:^|[^${BU}])(?:${w})(?![${BU}])${DAZWISCHEN}`, 'i');
const nichtMuster = (w: string) => new RegExp(`(?:^|[^${BU}])(?:${w})\\s+(?:[^\\s0-9]+\\s+)?$`, 'i');
const VOR_STANDARD = [vorMuster(VOR_DE_EN), nichtMuster(NICHT_DE_EN)];

const pad = (n: number) => String(n).padStart(2, '0');

// Lokaler Kalendertag oder null (kein Rollen: 31.02. → null).
export function makeDate(y: number, m: number, d: number): Date | null {
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
}

export function isoOf(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 'YYYY-MM-DD' (streng) → lokaler Kalendertag oder null.
export function parseIsoDay(s: unknown): Date | null {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? makeDate(Number(m[1]), Number(m[2]), Number(m[3])) : null;
}

// „Jährlich kündbar bis 31.12.“: Der Termin kommt wieder, es zählt der nächste. In allen Sprachen der App, denn ältere Auswertungen
// können in einer anderen Sprache sein. „halbjährlich“ und „half-yearly“ gehören nicht dazu, „jährliche Gebühr“ auch nicht (das kann eine alte Rechnung sein).
const JAEHRLICH = new RegExp(`(?:^|[^a-z\\u00C0-\\u024F\\u0400-\\u04FF-])(?:${[
  'alljährlich|jährlich|jaehrlich|jede[sn] (?:kalender|vertrags)?jahre?s?|jahresende|ende (?:des|eines|jedes) (?:kalender|vertrags|versicherungs)?jahres', // i18n-ok Erkennungswörter
  'annually|yearly|(?:every|each) (?:calendar |contract )?year|year[- ]end|end of (?:the|each|every|a) (?:calendar |contract )?year', // i18n-ok Erkennungswörter
  "annuellement|chaque année|tous les ans|fin (?:de l['’]|d['’]|de chaque )année", "annualmente|ogni anno|tutti gli anni|fine (?:dell['’]|di ogni )?anno", // i18n-ok Erkennungswörter
  'jaarlijks|(?:elk|ieder) jaar|jaareinde|eind(?:e)? van (?:het|elk|ieder) (?:kalender|contract)?jaar', 'corocznie|rocznie|co roku?|każdego roku|koń(?:ca|cem|cu) (?:każdego )?roku|koniec (?:każdego )?roku', // i18n-ok Erkennungswörter
  'každoročně|ročně|každý rok|každého roku|kon(?:ce|ci|cem|ec) (?:každého )?(?:kalendářního )?roku', 'évente|évenként|minden év(?:ben)?|év vég(?:e|én|éig)', // i18n-ok Erkennungswörter
  'anual|în fiecare an|sf[âî]r[șş]itul(?:ui)? (?:anului|fiecărui an)', 'ежегодно|годишно|всяка година|края на (?:годината|всяка година|календарната година)', // i18n-ok Erkennungswörter
  'vuosittain|joka vuosi|(?:jokaisen |kunkin )?vuoden (?:loppuun|lopussa)', 'årligen|varje år|årets slut|slutet av (?:året|varje år|kalenderåret)|årsskiftet', // i18n-ok Erkennungswörter
  'årligt?|hvert år|årets (?:slutt|slutning|udgang)|(?:slutten|udgangen|slutningen) af (?:året|hvert år|kalenderåret)|(?:slutten|utgangen) av (?:året|hvert år|kalenderåret)|årsskiftet?', // i18n-ok Erkennungswörter
].join('|')})(?![a-z\\u00C0-\\u024F\\u0400-\\u04FF])`, 'i'); // i18n-ok Erkennungswörter, werden nie angezeigt
/** Kündigen, in allen Sprachen. „angekündigt“ gehört nicht dazu. */
const KUENDIGEN = new RegExp(`(?:^|[^a-z\\u00C0-\\u024F\\u0400-\\u04FF])(?:${[
  '(?!an)[a-zäöüß]*k(?:ü|ue)nd(?:ig|bar)', // i18n-ok Erkennungswörter
  'cancel|terminat|notice period|give notice|notice to quit|résili|dénonc|préavis|annul(?:er|é|ation|able)|disdett|disdir|disdic|reced|recess|rescind', // i18n-ok Erkennungswörter
  'wypowied|wypowiad|rezygn|rozwiąz|anulow|výpov|vypov|odstoup|rezili|den?un[țţ]|renun[țţ]|anul(?:are|a[țţ]i|ează)|прекрат|предизвест|разтрог|анулир', // i18n-ok Erkennungswörter
  '(?:säg(?:a|er|s)?|sag[td]s?|si(?:er|es)?|sig(?:e|er|es)?|zeg(?:t|gen)?)\\s(?:[^.]{0,40}\\s)?(?:upp|opp|op)(?![a-z\\u00C0-\\u024F\\u0400-\\u04FF])|mond(?:d|ja|juk|hatod|ható)? fel|sano\\S*\\s[^.]{0,40}irti', // i18n-ok Erkennungswörter
].join('|')})|${'opzeg|opgezegd|felmond|lemond|irtisan|uppsäg|uppsag|avbeställ|oppsig|oppsag|avbestill|opsig|opsag|afbestil'}`, 'i'); // i18n-ok Erkennungswörter
/** „Der Vertrag verlängert sich“, „Ende des Abos“: beides muss dastehen. „Fristverlängerung“ allein zählt nicht. */
const LAEUFT_WEITER = new RegExp([
  'verläng|beend|endet|renew|exten(?:d|sion)|prolong|expire|renouvel|recondu|prorog|échéance|rinnov|prolung|scad(?:e|enza)|verleng|beëindig', // i18n-ok Erkennungswörter
  'przedłuż|odnow|odnaw|zakończ|prodlouž|prodluž|obnov|ukonč|zruš|hosszabb|megúj|megszün|prelung|re[iî]nno|încet|удълж|поднов|продълж|изтич', // i18n-ok Erkennungswörter
  'jatku|uusiu|päätty|förläng|förny|avslut|upphör|forleng|forny|opphør|forlæng|afslut|ophør', // i18n-ok Erkennungswörter
].join('|'), 'i');
const VERTRAG = new RegExp([
  'vertrag|abos?(?![a-z])|abonn|mitglied|versicherung|poli[zc]|laufzeit|automat|contra(?:t|ct)|subscription|membership|insurance|agreement|tenancy|adhésion|assurance|tacit', // i18n-ok Erkennungswörter
  'iscrizion|assicuraz|lidmaatschap|verzekering|polis|overeenkomst|stilzwijgend|um[oó]w|abonament|subskryp|członkost|ubezpiecz|sml[ou]+v|předplat|členstv|pojiš|pojist', // i18n-ok Erkennungswörter
  'szerződés|előfizet|tagság|biztosít|asigur|poli[țţ]|договор|абонамент|членств|застрахов|полиц|автоматич|sopimu|tilau|jäseny|vakuutu', // i18n-ok Erkennungswörter
  'avtal|medlemskap|försäkring|prenumeration|kontrakt|forsikring|aftale|medlemskab', // i18n-ok Erkennungswörter
].join('|'), 'i');
/** Kommt der Termin wieder, zählt der nächste: Ein verpasster Kündigungstermin kostet ein ganzes Vertragsjahr, eine Erinnerung zu viel nichts. */
const kommtWieder = (text: string): boolean => JAEHRLICH.test(text) || KUENDIGEN.test(text) || (LAEUFT_WEITER.test(text) && VERTRAG.test(text));
const gleicherTag = (a: Date, b: Date) => a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Datum ohne Jahr: nächstes Vorkommen ab dem Bezugstag (bis 31 Tage zurück = selbes Jahr).
function withGuessedYear(m: number, d: number, ref: Date): Date | null {
  const floor = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() - 31);
  // ab dem Vorjahr: Am 5. Jänner gehört „bis 28.12.“ zum Dezember davor
  for (let y = ref.getFullYear() - 1; y <= ref.getFullYear() + 4; y++) {
    const dt = makeDate(y, m, d);
    if (dt && dt >= floor) return dt;
  }
  return null;
}

// Alle Datumsangaben im Text: [{ index, end, date, guessed }], nach Position sortiert, ohne Überlappung.
export function findDates(text: string, ref: Date = new Date()): Fund[] {
  if (typeof text !== 'string' || !text) return [];
  const found: Fund[] = [];
  const add = (index: number, len: number, date: Date | null, guessed = false) => {
    if (date) found.push({ index, end: index + len, date, guessed });
  };
  const digitBefore = (i: number) => i > 0 && /\d/.test(text[i - 1]);
  const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));
  let m: RegExpExecArray | null;

  // 2025-01-15
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
  while ((m = iso.exec(text))) {
    if (digitBefore(m.index)) continue;
    add(m.index, m[0].length, makeDate(Number(m[1]), Number(m[2]), Number(m[3])));
  }

  // 15.01.2025 · 15. 01. 2025 · 15.01.25 · 15.01. (ohne Jahr)
  const dmy = /(\d{1,2})\.\s?(\d{1,2})\.(?:(\s?\d{4})(?!\d)|(\d{2})(?![\d:.]))?/g;
  while ((m = dmy.exec(text))) {
    if (digitBefore(m.index)) continue;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = m[3] ? m[3].trim() : m[4];
    if (y) {
      add(m.index, m[0].length, makeDate(year(y), mo, d));
    } else {
      // Ohne Jahr nur, wenn danach keine weitere Ziffer klebt (sonst „1.2.3“-Gliederungsnummern).
      if (/\d/.test(text[m.index + m[0].length] || '')) continue;
      add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
    }
  }

  // 13/01/2025 bzw. 01/15/2025 — nur wenn eindeutig, was Tag und was Monat ist.
  const slash = /(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?!\d)/g;
  while ((m = slash.exec(text))) {
    if (digitBefore(m.index)) continue;
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = year(m[3]);
    if (a === b) add(m.index, m[0].length, makeDate(y, a, a));
    else if (a > 12 && b <= 12) add(m.index, m[0].length, makeDate(y, b, a));
    else if (b > 12 && a <= 12) add(m.index, m[0].length, makeDate(y, a, b));
    // sonst mehrdeutig → nicht erkannt
  }

  // 15. Januar 2025 · 15 January 2025 · 15th of January · 15. Jan.

  const dMonth = new RegExp(`(\\d{1,2})(?:\\.|st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH_ALT})(?![a-zäöüß])\\.?(?:,?\\s+(\\d{4})(?!\\d))?`, 'gi');
  while ((m = dMonth.exec(text))) {
    if (digitBefore(m.index)) continue;
    const mo = MONTHS[m[2].toLowerCase()];
    const d = Number(m[1]);
    if (m[3]) add(m.index, m[0].length, makeDate(Number(m[3]), mo, d));
    else add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
  }

  // January 15, 2025 · Jan 15th
  const monthD = new RegExp(`(${MONTH_ALT})\\.?\\s+(\\d{1,2})(?!\\d)(?:st|nd|rd|th)?(?:,?\\s+(\\d{4})(?!\\d))?`, 'gi');
  while ((m = monthD.exec(text))) {
    if (m.index > 0 && LETTER.test(text[m.index - 1])) continue; // Wortteil, kein Monatsname
    const mo = MONTHS[m[1].toLowerCase()];
    const d = Number(m[2]);
    if (m[3]) add(m.index, m[0].length, makeDate(Number(m[3]), mo, d));
    else add(m.index, m[0].length, withGuessedYear(mo, d, ref), true);
  }

  return ohneUeberlappung(found);
}

function ohneUeberlappung(found: Fund[]): Fund[] {
  found.sort((a, b) => a.index - b.index || b.end - a.end);
  const out: Fund[] = [];
  for (const f of found) {
    if (out.length && f.index < out[out.length - 1].end) continue; // überlappt mit dem vorherigen Treffer
    out.push(f);
  }
  return out;
}

// --- Weitere Sprachen ------------------------------------------------------------------------------------------------
const gebaut = new Map<string, Muster>();

/** Muster einer Sprache aus fristSprachen.js (einmal gebaut); null für Deutsch, Englisch und Unbekanntes. */
function muster(language: string | undefined): Muster | null {
  const L = language && Object.prototype.hasOwnProperty.call(FRIST_SPRACHE, language) ? FRIST_SPRACHE[language] : null;
  if (!L || !language) return null;
  const schon = gebaut.get(language);
  if (schon) return schon;
  // Deutsche und englische Monatsnamen gelten mit: Die KI zitiert manchmal wörtlich aus dem Dokument
  const monate: Record<string, number> = { ...MONTHS };
  const kurz = new Set(Object.keys(MONTHS).filter((k) => k.length <= 4 && !['juni', 'juli', 'june', 'july', 'mai', 'may', 'märz'].includes(k)));
  L.monate.forEach((z, i) => {
    const [voll, ab = ''] = z.split('|');
    for (const n of voll.split(' ')) { monate[n] = i + 1; kurz.delete(n); }
    for (const n of ab.split(' ').filter(Boolean)) if (!(n in monate) || kurz.has(n)) { monate[n] = i + 1; kurz.add(n); }
  });
  const alle = Object.keys(monate).sort((a, b) => b.length - a.length).join('|');
  const wort = (w: string) => `(?:^|[^${BU}])(?:${w})(?![${BU}])`;
  const m: Muster = {
    monate,
    kurz,
    // 6 mai 2026 · 1er mai · 6. toukokuuta 2026 · 6 de mai · 6 май 2026 г.
    tagMonat: new RegExp(`(\\d{1,2})(?:\\.|er|º|°)?\\s+(?:de\\s+|di\\s+)?(${alle})(?![${BU}])\\.?(?:,?\\s+(?:de\\s+)?(\\d{4})(?!\\d))?`, 'gi'),
    // ungarisch: 2026. május 6. · május 6-ig
    monatTag: language === 'hu' ? new RegExp(`(?:(\\d{4})\\.?\\s+)?(${alle})\\.?\\s+(\\d{1,2})(?!\\d)\\.?`, 'gi') : null,
    ende: new RegExp(`${wort(L.ende)}[^0-9]{0,24}$`, 'i'),
    anfang: new RegExp(`${wort(L.anfang)}[^0-9]{0,24}$`, 'i'),
    vor: L.vor ? vorMuster(L.vor) : null,
    nachVor: L.nachVor ? new RegExp(`^(?:${L.nachVor}),?\\s*(?:${WOCHENTAG})?\\s*előtti?(?![${BU}])`, 'i') : null,
    nicht: nichtMuster(L.nicht),
    nachEnde: L.nachEnde ? new RegExp(`^\\s?(?:${L.nachEnde})(?![${BU}])`, 'i') : null,
    nachAnfang: L.nachAnfang ? new RegExp(`^\\s?(?:${L.nachAnfang})(?![${BU}])`, 'i') : null,
    bereich: new RegExp(`(?:[–—-]|${wort(L.bereich)})[^0-9]{0,12}$`, 'i'),
  };
  gebaut.set(language, m);
  return m;
}

// Wie findDates, für die Sprachen aus fristSprachen.js: Tag immer vor Monat (ungarisch Jahr. Monat. Tag.).
function findDatesIntl(text: string, ref: Date, language: string): Fund[] {
  const M = muster(language);
  if (!M || typeof text !== 'string' || !text) return [];
  const found: Fund[] = [];
  const add = (index: number, len: number, date: Date | null, guessed = false) => {
    if (date) found.push({ index, end: index + len, date, guessed });
  };
  const klebt = (i: number) => i > 0 && /[\d.\/-]/.test(text[i - 1]) && /\d/.test(text[i - 1] + (text[i - 2] || ''));
  const year = (s: string) => (s.length === 2 ? 2000 + Number(s) : Number(s));
  const hu = language === 'hu';
  let m: RegExpExecArray | null;

  // 2026-05-06 und ungarisch 2026.05.06. · 2026. 05. 06.
  const jmt = hu ? /(\d{4})(?:-|\.\s?)(\d{1,2})(?:-|\.\s?)(\d{1,2})(?!\d)\.?/g : /(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
  while ((m = jmt.exec(text))) if (!klebt(m.index)) add(m.index, m[0].length, makeDate(Number(m[1]), Number(m[2]), Number(m[3])));

  // 06.05.2026 · 6. 5. 2026 · 6/5/2026 · 6-5-2026 (mit Jahr); ohne Jahr nur mit Punkt: 6.5. (ungarisch 05.06. = Monat.Tag.)
  const tmj = /(\d{1,2})(?:(\.)\s?|[/-])(\d{1,2})(?:(?:\.\s?|[/-])(\d{4}|\d{2})(?![\d:]|\.\d)|(\.))/g;
  while ((m = tmj.exec(text))) {
    if (klebt(m.index)) continue;
    const a = Number(m[1]);
    const b = Number(m[3]);
    if (m[4]) add(m.index, m[0].length, makeDate(year(m[4]), b, a));
    else if (m[2] && !/\d/.test(text[m.index + m[0].length] || '')) add(m.index, m[0].length, hu ? withGuessedYear(a, b, ref) : withGuessedYear(b, a, ref), true);
  }

  while ((m = M.tagMonat.exec(text))) {
    if (klebt(m.index)) continue;
    const name = m[2].toLowerCase();
    if (m[3]) add(m.index, m[0].length, makeDate(Number(m[3]), M.monate[name], Number(m[1])));
    else if (!M.kurz.has(name)) add(m.index, m[0].length, withGuessedYear(M.monate[name], Number(m[1]), ref), true);
  }
  if (M.monatTag) {
    while ((m = M.monatTag.exec(text))) {
      const name = m[2].toLowerCase();
      if (m[1]) add(m.index, m[0].length, makeDate(Number(m[1]), M.monate[name], Number(m[3])));
      else if (!M.kurz.has(name)) add(m.index, m[0].length, withGuessedYear(M.monate[name], Number(m[3]), ref), true);
    }
  }
  return ohneUeberlappung(found);
}

const lastPos = (re: RegExp, s: string): number => {
  const m = s.match(re);
  return m ? (m.index ?? -1) : -1;
};

/** Steht das Datum hinter „vor dem“ (ungarisch davor: „15. előtt“)? Dann ist der Tag davor der letzte. */
function vorDemTag(before: string, after: string, M: Muster | null): boolean {
  const verneint = (nicht: RegExp, davor: string) => nicht.test(davor) && !WENN.test(davor);
  if (M?.nachVor) {
    const n = after.match(M.nachVor);
    if (n && !/^\s+\S+\s+(?:nap|hét|hónap|ór)/i.test(after.slice(n[0].length))) return !verneint(M.nicht, before);
  }
  if (UHRZEIT.test(after)) return false;
  for (const [vor, nicht] of [VOR_STANDARD, [M?.vor, M?.nicht]]) {
    const v = vor ? before.match(vor) : null;
    if (!v || !nicht) continue;
    const davor = before.slice(0, (v.index ?? 0) + 1);
    if (!ZEITRAUM.test(davor) && !verneint(nicht, davor)) return true;
  }
  return false;
}

// Das früheste Datum, das am Bezugstag noch nicht vorbei ist; sonst das späteste.
function pickConservative(dates: Date[], ref: Date): Date | null {
  if (!dates.length) return null;
  const today = dayStart(ref);
  const sorted = [...dates].sort((a, b) => a.getTime() - b.getTime());
  return sorted.find((d) => d >= today) || sorted[sorted.length - 1];
}

/**
 * Fristdatum eines Fristtexts.
 * opts.ref    Bezugstag (Standard: jetzt) — für Daten ohne Jahr und „noch nicht vorbei“.
 * opts.language Sprache des Texts (Standard: Deutsch/Englisch wie bisher).
 * opts.aiDate optionales ISO-Datum der KI (deadlineDates[i]). Wird genutzt, wenn es ein gültiger
 *             Kalendertag ist; weicht es vom Datum im Text ab, gilt das frühere noch nicht verstrichene.
 * Rückgabe { date: Date|null, source: 'text'|'ai'|null, guessedYear: boolean }
 */
export function parseDeadlineDate(
  text: string,
  opts: { ref?: Date; aiDate?: unknown; language?: string } = {},
): { date: Date | null; source: 'text' | 'ai' | null; guessedYear: boolean } {
  const ref = opts.ref instanceof Date && !isNaN(opts.ref.getTime()) ? opts.ref : new Date();
  const M = muster(opts.language);
  // Ältere Analysen können in einer anderen App-Sprache entstanden sein → sonst die deutsch/englischen Muster versuchen
  const intl = M && opts.language ? findDatesIntl(text, ref, opts.language) : [];
  const tokens = intl.length ? intl : findDates(text, ref);

  // „vor dem 15.“ → der 14. ist der letzte Tag der Frist
  const vorTag = tokens.map((t, i) => vorDemTag(text.slice(Math.max(i > 0 ? tokens[i - 1].end : 0, t.index - 70), t.index), text.slice(t.end, t.end + 40), M));

  // Rolle je Datum: 'end' (Fristende), 'start' (Beginn/Briefdatum) oder null.
  const roles: ('end' | 'start' | null)[] = tokens.map((t, i) => {
    const from = Math.max(i > 0 ? tokens[i - 1].end : 0, t.index - 40);
    const before = text.slice(from, t.index);
    if (vorTag[i]) return 'end';
    if (M) {
      const nach = text.slice(t.end, t.end + 24);
      if (M.nachEnde?.test(nach)) return 'end';
      if (M.nachAnfang?.test(nach)) return 'start';
    }
    const e = Math.max(lastPos(END_WORDS, before), M ? lastPos(M.ende, before) : -1);
    const s = Math.max(lastPos(START_WORDS, before), M ? lastPos(M.anfang, before) : -1);
    if (e >= 0 && e >= s) return 'end';
    if (s >= 0) return 'start';
    return null;
  });
  // Bereich „A – B“ / „A bis B“: A ist der Beginn, B das Ende.
  for (let i = 1; i < tokens.length; i++) {
    const between = text.slice(tokens[i - 1].end, tokens[i].index);
    if ((between.length <= 12 && RANGE_BEFORE.test(between)) || (M && between.length <= 24 && M.bereich.test(between))) {
      roles[i] = 'end';
      if (roles[i - 1] !== 'end') roles[i - 1] = 'start';
    }
  }

  for (let i = 0; i < tokens.length; i++) {
    const d = tokens[i].date;
    if (vorTag[i] && roles[i] === 'end') tokens[i] = { ...tokens[i], date: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) };
  }

  // Kommt der Termin jedes Jahr wieder und steht kein Jahr dabei, gilt der nächste, nicht der gerade vergangene
  const jaehrlich = kommtWieder(text);
  if (jaehrlich) {
    const heute = dayStart(ref);
    tokens.forEach((t, i) => {
      if (!t.guessed || t.date >= heute) return;
      const [y, m, d] = [t.date.getFullYear() + 1, t.date.getMonth() + 1, t.date.getDate()];
      tokens[i] = { ...t, date: makeDate(y, m, d) ?? makeDate(y, m, d - 1) ?? t.date }; // 29.02. → 28.02.
    });
  }

  let pool = tokens.filter((_, i) => roles[i] === 'end');
  if (!pool.length) pool = tokens.filter((_, i) => roles[i] !== 'start');
  if (!pool.length) pool = tokens;
  const textDate = pickConservative(pool.map((t) => t.date), ref);
  const guessedYear = !!textDate && pool.some((t) => t.date === textDate && t.guessed);

  const aiDate = parseIsoDay(opts.aiDate);
  if (aiDate && textDate) {
    if (isoOf(aiDate) === isoOf(textDate)) return { date: textDate, source: 'text', guessedYear: false };
    // „vor dem 15.“, und die KI nennt den 15.: Es bleibt beim 14., auch wenn der schon vorbei ist
    const vorher = tokens.some((t, i) => vorTag[i] && t.date === textDate);
    if (vorher && isoOf(aiDate) === isoOf(new Date(textDate.getFullYear(), textDate.getMonth(), textDate.getDate() + 1))) return { date: textDate, source: 'text', guessedYear: false };
    // Im Text fehlt das Jahr, und die KI nennt denselben Tag in einem früheren Jahr: Es gilt, was näher am Bezugstag liegt.
    // Liegt das Datum der KI weiter weg, hat sie sich im Jahr geirrt, und bei Gleichstand bleibt es bei der Erinnerung.
    if (guessedYear && !jaehrlich) {
      const morgen = new Date(textDate.getFullYear(), textDate.getMonth(), textDate.getDate() + 1);
      const ki = gleicherTag(aiDate, textDate) ? aiDate
        : vorher && gleicherTag(aiDate, morgen) ? new Date(aiDate.getFullYear(), aiDate.getMonth(), aiDate.getDate() - 1) : null;
      const vorbei = ki ? (daysUntilDeadline(ref, ki) ?? 0) : 0; // Tage seit dem Datum der KI
      if (vorbei > 0 && vorbei < (daysUntilDeadline(textDate, ref) ?? 0)) return { date: ki, source: 'ai', guessedYear: true };
    }
    const chosen = pickConservative([aiDate, textDate], ref);
    return chosen === aiDate
      ? { date: aiDate, source: 'ai', guessedYear: false }
      : { date: textDate, source: 'text', guessedYear };
  }
  if (aiDate) return { date: aiDate, source: 'ai', guessedYear: false };
  if (textDate) return { date: textDate, source: 'text', guessedYear };
  return { date: null, source: null, guessedYear: false };
}

/**
 * Wann erinnern? Normal 3 Kalendertage vorher um 9 Uhr. Ist das schon vorbei, die Frist aber noch
 * nicht: heute 9 Uhr (falls noch nicht 9), sonst morgen 9 Uhr, und ist die Frist HEUTE: in einer Minute.
 * Rückgabe { at: Date, kind: 'early'|'soon' } oder null (Frist vorbei).
 */
export function reminderTimeFor(date: Date, now: Date = new Date()): { at: Date; kind: 'early' | 'soon' } | null {
  if (!(date instanceof Date) || isNaN(date.getTime())) return null;
  const y = date.getFullYear();
  const mo = date.getMonth();
  const d = date.getDate();
  const early = new Date(y, mo, d - 3, 9, 0, 0);
  if (early > now) return { at: early, kind: 'early' };
  const endOfDeadline = new Date(y, mo, d, 23, 59, 59);
  if (now > endOfDeadline) return null;
  const today9 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0);
  if (now < today9) return { at: today9, kind: 'soon' };
  const tomorrow9 = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 9, 0, 0);
  if (tomorrow9 <= endOfDeadline) return { at: tomorrow9, kind: 'soon' };
  return { at: new Date(now.getTime() + 60 * 1000), kind: 'soon' };
}

// Ganze Kalendertage vom Erinnerungstag bis zum Fristtag (0 = Frist am selben Tag). Für den Titel der Erinnerung
// („Frist heute / morgen / in N Tagen“, Mitteilungs-Paket M12): vorher stand immer „Frist in 3 Tagen“, auch wenn die
// Erinnerung bei naher Frist erst am Fristtag kam. Kalendertage statt 24-h-Blöcke (sommerzeitfest).
export function daysUntilDeadline(date: Date, at: Date): number | null {
  if (!(date instanceof Date) || isNaN(date.getTime()) || !(at instanceof Date) || isNaN(at.getTime())) return null;
  const a = Date.UTC(at.getFullYear(), at.getMonth(), at.getDate());
  const b = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((b - a) / 86400000);
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// „15.01.2025“ (de) bzw. „15 Jan 2025“ (en, unmissverständlich) — ohne Intl, überall gleich. Andere Sprachen: Tag, Monat
// als Wort, Jahr in der Schreibweise der Sprache.
export function formatDay(date: Date, language = 'de'): string {
  if (!(date instanceof Date) || isNaN(date.getTime())) return '';
  if (language === 'en') return `${date.getDate()} ${EN_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
  if (language !== 'de') return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

// Für die Anzeige: je Frist das erkannte Datum. [{ text, date, guessedYear }]
export function describeDeadlines(
  analysis: { deadlines?: unknown; deadlineDates?: unknown } | null | undefined,
  ref: Date = new Date(),
  language = 'de',
): { text: string; date: Date | null; guessedYear: boolean }[] {
  const list = Array.isArray(analysis?.deadlines) ? analysis.deadlines : [];
  const ai = Array.isArray(analysis?.deadlineDates) ? analysis.deadlineDates : [];
  return list.map((text: unknown, i: number) => {
    const r = parseDeadlineDate(typeof text === 'string' ? text : '', { ref, aiDate: ai[i], language });
    return { text: typeof text === 'string' ? text : '', date: r.date, guessedYear: r.guessedYear };
  });
}
