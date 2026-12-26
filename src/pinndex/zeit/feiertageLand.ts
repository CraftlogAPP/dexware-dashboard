// KOPIE aus Laufzettel/mobile/src/lib/feiertageLand.ts (Stand 26.12.2026, e8137681) — nur dort ändern und hierher kopieren.
// Landesweite gesetzliche Feiertage außerhalb von DE/AT/CH (23.12.2026) — DE/AT/CH stehen in lib/zeitLogic feiertage().
// Quelle: Uebergabe-Claude/2026-12-24/international/recht/feiertage.json (je Land am Gesetz geprüft, Belege in FEIERTAGE-2027.md).
// Ungarn fehlt mit Absicht: Dort verschiebt eine Verordnung einzelne Arbeitstage, für 2027 gab es am 23.12.2026 noch keine.
// Regionale Feiertage fehlen (z. B. Ostermontag in England, Ortspatron in Italien, Karfreitag im Elsass).
//
// frei = an diesen Tagen gibt das Arbeitsrecht selbst frei, das Tagessoll ist 0. An allen anderen Tagen hängt frei vom Vertrag
// oder vom Betrieb ab: Die App zeigt den Namen, das Soll bleibt, bis der Chef „An Feiertagen kein Soll“ einschaltet.
// umstellbar = der Tag ist frei, solange niemand etwas anderes vereinbart hat (Italien: Beschäftigte dürfen die Arbeit am Feiertag
// ablehnen, Kassationsgericht 8958/2021). Der Chef kann den Schalter dort ausschalten.
// Namen in der Sprache des Landes.
//
// Nicht erfasst: In Belgien und Luxemburg gibt es für einen Feiertag am Sonntag einen Ersatztag, den der Betrieb festlegt. In Polen
// senkt ein Feiertag am Samstag die Monatsarbeitszeit um 8 Stunden (2027: 1. Mai und 25. Dezember).
//
// Regeln: 'MM-TT' fester Tag · 'O+1' Tage ab westlichem Ostern · 'X+1' Tage ab orthodoxem Ostern · 'M5#1' erster und 'M5#-1'
// letzter Montag im Mai · 'S06-20' Samstag ab dem 20.06. · 'IE-FEB' erster Montag im Februar, außer der 1. ist ein Freitag ·
// 'NL-KONING' 27.04., am Sonntag der 26.04. Ohne Importe aus React Native (läuft in den Node-Tests).

// i18n-ok: amtliche Namen in der Sprache des Landes, werden nicht übersetzt
interface LandTage {
  /** 'alle' oder die Regeln der Tage, an denen das Arbeitsrecht frei gibt */
  frei: 'alle' | readonly string[];
  /** frei ist nur die Voreinstellung, der Chef kann es ausschalten */
  umstellbar?: true;
  /** landesweite Ersatztage, wenn ein Feiertag auf das Wochenende fällt (BG: nicht für die Osterfeiertage) */
  ersatz?: true;
  tage: readonly (readonly [regel: string, name: string])[];
}

const LISTE: Readonly<Record<string, LandTage>> = {
  GB: { frei: [], ersatz: true, tage: [['01-01', 'New Year’s Day'], ['O-2', 'Good Friday'], ['M5#1', 'Early May bank holiday'], ['M5#-1', 'Spring bank holiday'], ['12-25', 'Christmas Day'], ['12-26', 'Boxing Day']] },
  IE: { frei: [], tage: [['01-01', 'New Year’s Day'], ['IE-FEB', 'St. Brigid’s Day'], ['03-17', 'St. Patrick’s Day'], ['O+1', 'Easter Monday'], ['M5#1', 'First Monday in May'], ['M6#1', 'First Monday in June'], ['M8#1', 'First Monday in August'], ['M10#-1', 'Last Monday in October'], ['12-25', 'Christmas Day'], ['12-26', 'St. Stephen’s Day']] },
  FR: { frei: ['05-01'], tage: [['01-01', 'Jour de l’An'], ['O+1', 'Lundi de Pâques'], ['05-01', 'Fête du Travail'], ['05-08', 'Victoire 1945'], ['O+39', 'Ascension'], ['O+50', 'Lundi de Pentecôte'], ['07-14', 'Fête nationale'], ['08-15', 'Assomption'], ['11-01', 'Toussaint'], ['11-11', 'Armistice 1918'], ['12-25', 'Noël']] },
  BE: { frei: 'alle', tage: [['01-01', 'Nouvel An'], ['O+1', 'Lundi de Pâques'], ['05-01', 'Fête du Travail'], ['O+39', 'Ascension'], ['O+50', 'Lundi de Pentecôte'], ['07-21', 'Fête nationale'], ['08-15', 'Assomption'], ['11-01', 'Toussaint'], ['11-11', 'Armistice'], ['12-25', 'Noël']] },
  LU: { frei: 'alle', tage: [['01-01', 'Nouvel An'], ['O+1', 'Lundi de Pâques'], ['05-01', 'Premier Mai'], ['05-09', 'Journée de l’Europe'], ['O+39', 'Ascension'], ['O+50', 'Lundi de Pentecôte'], ['06-23', 'Célébration de l’anniversaire du Grand-Duc'], ['08-15', 'Assomption'], ['11-01', 'Toussaint'], ['12-25', 'Premier jour de Noël'], ['12-26', 'Deuxième jour de Noël']] },
  IT: { frei: 'alle', umstellbar: true, tage: [['01-01', 'Capodanno'], ['01-06', 'Epifania'], ['O+1', 'Lunedì dell’Angelo'], ['04-25', 'Anniversario della Liberazione'], ['05-01', 'Festa del Lavoro'], ['06-02', 'Festa della Repubblica'], ['08-15', 'Assunzione'], ['10-04', 'San Francesco d’Assisi'], ['11-01', 'Ognissanti'], ['12-08', 'Immacolata Concezione'], ['12-25', 'Natale'], ['12-26', 'Santo Stefano']] },
  NL: { frei: [], tage: [['01-01', 'Nieuwjaarsdag'], ['O-2', 'Goede Vrijdag'], ['O+0', 'Eerste paasdag'], ['O+1', 'Tweede paasdag'], ['NL-KONING', 'Koningsdag'], ['05-05', 'Bevrijdingsdag'], ['O+39', 'Hemelvaartsdag'], ['O+49', 'Eerste pinksterdag'], ['O+50', 'Tweede pinksterdag'], ['12-25', 'Eerste kerstdag'], ['12-26', 'Tweede kerstdag']] },
  SE: { frei: [], tage: [['01-01', 'Nyårsdagen'], ['01-06', 'Trettondedag jul'], ['O-2', 'Långfredagen'], ['O+0', 'Påskdagen'], ['O+1', 'Annandag påsk'], ['05-01', 'Första maj'], ['O+39', 'Kristi himmelsfärdsdag'], ['O+49', 'Pingstdagen'], ['06-06', 'Nationaldagen'], ['S06-20', 'Midsommardagen'], ['S10-31', 'Alla helgons dag'], ['12-25', 'Juldagen'], ['12-26', 'Annandag jul']] },
  NO: { frei: 'alle', tage: [['01-01', 'Nyttårsdag'], ['O-3', 'Skjærtorsdag'], ['O-2', 'Langfredag'], ['O+0', 'Første påskedag'], ['O+1', 'Annen påskedag'], ['05-01', '1. mai'], ['05-17', '17. mai'], ['O+39', 'Kristi himmelfartsdag'], ['O+49', 'Første pinsedag'], ['O+50', 'Annen pinsedag'], ['12-25', 'Første juledag'], ['12-26', 'Annen juledag']] },
  DK: { frei: [], tage: [['01-01', 'Nytårsdag'], ['O-3', 'Skærtorsdag'], ['O-2', 'Langfredag'], ['O+0', 'Første påskedag'], ['O+1', 'Anden påskedag'], ['O+39', 'Kristi himmelfartsdag'], ['O+49', 'Første pinsedag'], ['O+50', 'Anden pinsedag'], ['12-25', 'Første juledag'], ['12-26', 'Anden juledag']] },
  FI: { frei: ['05-01', '12-06'], tage: [['01-01', 'Uudenvuodenpäivä'], ['01-06', 'Loppiainen'], ['O-2', 'Pitkäperjantai'], ['O+0', 'Pääsiäispäivä'], ['O+1', 'Toinen pääsiäispäivä'], ['05-01', 'Vapunpäivä'], ['O+39', 'Helatorstai'], ['O+49', 'Helluntai'], ['S06-20', 'Juhannuspäivä'], ['S10-31', 'Pyhäinpäivä'], ['12-06', 'Itsenäisyyspäivä'], ['12-25', 'Joulupäivä'], ['12-26', 'Toinen joulupäivä']] },
  PL: { frei: 'alle', tage: [['01-01', 'Nowy Rok'], ['01-06', 'Święto Trzech Króli'], ['O+0', 'Pierwszy dzień Wielkiej Nocy'], ['O+1', 'Drugi dzień Wielkiej Nocy'], ['05-01', 'Święto Państwowe'], ['05-03', 'Święto Narodowe Trzeciego Maja'], ['O+49', 'Pierwszy dzień Zielonych Świątek'], ['O+60', 'Dzień Bożego Ciała'], ['08-15', 'Wniebowzięcie Najświętszej Maryi Panny'], ['11-01', 'Wszystkich Świętych'], ['11-11', 'Narodowe Święto Niepodległości'], ['12-24', 'Wigilia Bożego Narodzenia'], ['12-25', 'Pierwszy dzień Bożego Narodzenia'], ['12-26', 'Drugi dzień Bożego Narodzenia']] },
  CZ: { frei: 'alle', tage: [['01-01', 'Nový rok'], ['O-2', 'Velký pátek'], ['O+1', 'Velikonoční pondělí'], ['05-01', 'Svátek práce'], ['05-08', 'Den vítězství'], ['07-05', 'Den slovanských věrozvěstů Cyrila a Metoděje'], ['07-06', 'Den upálení mistra Jana Husa'], ['09-28', 'Den české státnosti'], ['10-28', 'Den vzniku samostatného československého státu'], ['11-17', 'Den boje za svobodu a demokracii a Mezinárodní den studentstva'], ['12-24', 'Štědrý den'], ['12-25', '1. svátek vánoční'], ['12-26', '2. svátek vánoční']] },
  RO: { frei: 'alle', tage: [['01-01', 'Anul Nou'], ['01-02', 'Anul Nou (a doua zi)'], ['01-06', 'Botezul Domnului - Boboteaza'], ['01-07', 'Soborul Sfântului Proroc Ioan Botezătorul'], ['01-24', 'Ziua Unirii Principatelor Române'], ['X-2', 'Vinerea Mare'], ['X+0', 'Prima zi de Paști'], ['X+1', 'A doua zi de Paști'], ['05-01', '1 Mai'], ['06-01', '1 Iunie'], ['X+49', 'Prima zi de Rusalii'], ['X+50', 'A doua zi de Rusalii'], ['08-15', 'Adormirea Maicii Domnului'], ['11-30', 'Sfântul Apostol Andrei'], ['12-01', '1 Decembrie'], ['12-25', 'Prima zi de Crăciun'], ['12-26', 'A doua zi de Crăciun']] },
  BG: { frei: 'alle', ersatz: true, tage: [['01-01', 'Нова година'], ['03-03', 'Ден на Освобождението на България'], ['X-2', 'Велики петък'], ['X-1', 'Велика събота'], ['X+0', 'Великден'], ['X+1', 'Великден (понеделник)'], ['05-01', 'Ден на труда'], ['05-06', 'Гергьовден'], ['05-24', 'Ден на светите братя Кирил и Методий'], ['09-06', 'Ден на Съединението'], ['09-22', 'Ден на Независимостта на България'], ['12-24', 'Бъдни вечер'], ['12-25', 'Рождество Христово'], ['12-26', 'Рождество Христово (втори ден)']] },
  LI: { frei: 'alle', tage: [['01-01', 'Neujahr'], ['01-06', 'Heilige Drei Könige'], ['O+1', 'Ostermontag'], ['05-01', '1. Mai'], ['O+39', 'Christi Himmelfahrt (Auffahrt)'], ['O+50', 'Pfingstmontag'], ['O+60', 'Fronleichnam'], ['08-15', 'Maria Himmelfahrt'], ['09-08', 'Maria Geburt'], ['11-01', 'Allerheiligen'], ['12-08', 'Maria Empfängnis'], ['12-25', 'Weihnacht'], ['12-26', 'St. Stephanstag']] },
};

/** Belgien: Das Arbeitszeitbuch erscheint dort auch auf Niederländisch (i18n/bericht), dann mit den niederländischen Namen. */
const BELGIEN_NL: Readonly<Record<string, string>> = { '01-01': 'Nieuwjaar', 'O+1': 'Paasmaandag', '05-01': 'Feest van de arbeid', 'O+39': 'Hemelvaartsdag', 'O+50': 'Pinkstermaandag', '07-21': 'Nationale feestdag', '08-15': 'Tenhemelopneming', '11-01': 'Allerheiligen', '11-11': 'Wapenstilstand', '12-25': 'Kerstmis' };

export interface LandFeiertag {
  name: string;
  /** Arbeitsrecht gibt frei → Tagessoll 0 */
  frei: boolean;
}

/** Gibt es für das Land eine Liste? (DE/AT/CH: lib/zeitLogic feiertage) */
export const hatLandFeiertage = (land: string | null | undefined): land is string => !!land && Object.prototype.hasOwnProperty.call(LISTE, land);
/** Gibt das Arbeitsrecht an allen gelisteten Tagen frei? */
export const alleTageFrei = (land: string | null | undefined): boolean => hatLandFeiertage(land) && LISTE[land].frei === 'alle';
/** Gibt es im Land Tage, an denen schon das Gesetz frei gibt? */
export const einzelneTageFrei = (land: string | null | undefined): boolean => hatLandFeiertage(land) && LISTE[land].frei !== 'alle' && LISTE[land].frei.length > 0;
/** Darf der Chef entscheiden, ob Feiertage ein Soll haben? Sonst bestimmt es das Gesetz. */
export const feiertagSollWaehlbar = (land: string | null | undefined): boolean => hatLandFeiertage(land) && (LISTE[land].frei !== 'alle' || LISTE[land].umstellbar === true);

// Kalendertage lokal wie in zeitLogic (nie über toISOString)
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const wochenende = (d: Date) => d.getDay() % 6 === 0;

/** Ostersonntag der westlichen Kirchen */
export function osterSonntag(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day);
}
/** Ostersonntag der orthodoxen Kirchen (Rumänien, Bulgarien): julianisch gerechnet, bis 2099 13 Tage später im heutigen Kalender */
export function osterOrthodox(y: number): Date {
  const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7;
  return plus(new Date(y, Math.floor((d + e + 114) / 31) - 1, ((d + e + 114) % 31) + 1), 13);
}

function regelTag(regel: string, y: number): Date {
  if (regel === 'IE-FEB') return new Date(y, 1, 1).getDay() === 5 ? new Date(y, 1, 1) : regelTag('M2#1', y);
  if (regel === 'NL-KONING') return new Date(y, 3, 27).getDay() === 0 ? new Date(y, 3, 26) : new Date(y, 3, 27);
  const ostern = /^([OX])([+-]\d+)$/.exec(regel);
  if (ostern) return plus(ostern[1] === 'O' ? osterSonntag(y) : osterOrthodox(y), Number(ostern[2]));
  const montag = /^M(\d+)#(-?1)$/.exec(regel);
  if (montag) {
    const monat = Number(montag[1]);
    if (montag[2] === '1') return plus(new Date(y, monat - 1, 1), (8 - new Date(y, monat - 1, 1).getDay()) % 7);
    const letzter = new Date(y, monat, 0);
    return plus(letzter, -((letzter.getDay() + 6) % 7));
  }
  const fest = /^(S?)(\d\d)-(\d\d)$/.exec(regel);
  if (!fest) throw new Error(`Feiertag: unbekannte Regel ${regel}`);
  const d = new Date(y, Number(fest[2]) - 1, Number(fest[3]));
  return fest[1] ? plus(d, 6 - d.getDay()) : d; // S = Samstag ab diesem Tag
}

/**
 * Landesweite Feiertage eines Jahres (JJJJ-MM-TT → Name, frei), leer für ein Land ohne Liste. nl = niederländische Namen
 * (Belgien), ersatzName = Beschriftung eines Ersatztags. Fallen zwei Feiertage auf einen Tag, stehen beide Namen da.
 */
export function landFeiertage(land: string, y: number, ersatzName: (name: string) => string, nl = false): Map<string, LandFeiertag> {
  const out = new Map<string, LandFeiertag>();
  if (!hatLandFeiertage(land)) return out;
  const l = LISTE[land];
  const setzen = (d: Date, name: string, frei: boolean) => {
    const da = out.get(key(d));
    out.set(key(d), da ? { name: `${da.name} / ${name}`, frei: da.frei || frei } : { name, frei });
  };
  const tage = l.tage.map(([regel, name]) => ({ regel, d: regelTag(regel, y), name: (nl && land === 'BE' && BELGIEN_NL[regel]) || name, frei: l.frei === 'alle' || l.frei.includes(regel) }));
  tage.forEach((t) => setzen(t.d, t.name, t.frei));
  if (l.ersatz)
    for (const t of tage) {
      if (!wochenende(t.d) || t.regel.startsWith('X')) continue;
      let d = plus(t.d, 1);
      while (wochenende(d) || out.has(key(d))) d = plus(d, 1);
      setzen(d, ersatzName(t.name), t.frei);
    }
  return out;
}
