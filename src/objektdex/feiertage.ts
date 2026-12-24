// Gesetzliche Feiertage für „Am letzten Arbeitstag davor“ (Abfuhrkalender, 24.12.2026): Deutschland je Bundesland und Österreich.
// Quelle sind nur die Feiertagsgesetze (Fundstelle steht bei jedem Gebiet). Wer nichts wählt, für den sind wie bisher nur der
// 25. Dezember und Neujahr frei. Gilt ein Feiertag nur in einem Teil der Gemeinden, gibt es zwei Einträge zur Wahl: Geraten wird nie.
// Diese Datei ist im Dashboard dieselbe (src/objektdex/feiertage.ts). Getestet mit scripts/test-feiertage.mjs.
import { addDays, type Day, isoDow } from './turnus';

/** '' = nur 25.12. und 01.01. */
export type Gebiet = string;

/** Überall frei, auch ohne Auswahl */
const IMMER = ['01-01', '12-25'];
/** In allen 16 Bundesländern. Der 3. Oktober gilt nach Art. 2 Abs. 2 Einigungsvertrag, auch wo das Landesgesetz ihn nicht nennt (BW). */
const BUND = ['O-2', 'O+1', '05-01', 'O+39', 'O+50', '10-03', '12-26'];

/** Welcher Zusatz unterscheidet zwei Einträge desselben Landes? Die Texte stehen in i18n (abfuhr.feier.…). */
export type Zusatz = 'ohneHimmelfahrt' | 'mitHimmelfahrt' | 'augsburg' | 'ohneFronleichnam' | 'mitFronleichnam';
interface Eintrag {
  /** Eigenname, in jeder Sprache gleich. Österreich steht unter seinem übersetzten Landesnamen. */
  name: string;
  zusatz?: Zusatz;
  /** 'MM-TT' fester Tag · 'O+39' Tage nach Ostersonntag · 'BUSS' Mittwoch vor dem letzten Sonntag vor dem 1. Advent · 'JJJJ-MM-TT' nur in diesem Jahr */
  tage: string[];
}
const DREIKOENIG = '01-06', FRONLEICHNAM = 'O+60', HIMMELFAHRT = '08-15', REFORMATION = '10-31', ALLERHEILIGEN = '11-01', FRAUENTAG = '03-08';

export const GEBIETE: Record<string, Eintrag> = {
  // Arbeitsruhegesetz § 7 Abs. 2 (der Karfreitag ist seit BGBl. I Nr. 22/2019 für niemanden mehr dabei)
  AT: { name: 'Österreich', tage: [DREIKOENIG, 'O+1', '05-01', 'O+39', 'O+50', FRONLEICHNAM, HIMMELFAHRT, '10-26', ALLERHEILIGEN, '12-08', '12-26'] },
  // Gesetz über die Sonntage und Feiertage (FTG) § 1
  'DE-BW': { name: 'Baden-Württemberg', tage: [...BUND, DREIKOENIG, FRONLEICHNAM, ALLERHEILIGEN] },
  // Feiertagsgesetz (FTG) Art. 1: Mariä Himmelfahrt nur in Gemeinden mit überwiegend katholischer Bevölkerung (1.708 von 2.056)
  'DE-BY-MH': { name: 'Bayern', zusatz: 'mitHimmelfahrt', tage: [...BUND, DREIKOENIG, FRONLEICHNAM, HIMMELFAHRT, ALLERHEILIGEN] },
  'DE-BY': { name: 'Bayern', zusatz: 'ohneHimmelfahrt', tage: [...BUND, DREIKOENIG, FRONLEICHNAM, ALLERHEILIGEN] },
  // Art. 1 Abs. 2: Friedensfest am 8. August nur in der Stadt Augsburg
  'DE-BY-A': { name: 'Bayern', zusatz: 'augsburg', tage: [...BUND, DREIKOENIG, FRONLEICHNAM, '08-08', HIMMELFAHRT, ALLERHEILIGEN] },
  // Gesetz über die Sonn- und Feiertage § 1 Abs. 1; Nr. 11 „der 17. Juni 2028“ einmalig (GVBl. 2024 S. 460)
  'DE-BE': { name: 'Berlin', tage: [...BUND, FRAUENTAG, '2028-06-17'] },
  // Feiertagsgesetz (FTG) § 2 Abs. 1
  'DE-BB': { name: 'Brandenburg', tage: [...BUND, REFORMATION] },
  // Gesetz über die Sonn-, Gedenk- und Feiertage § 2 Abs. 1
  'DE-HB': { name: 'Bremen', tage: [...BUND, REFORMATION] },
  // Feiertagsgesetz § 1
  'DE-HH': { name: 'Hamburg', tage: [...BUND, REFORMATION] },
  // Hessisches Feiertagsgesetz (HFeiertagsG) § 1 Abs. 1
  'DE-HE': { name: 'Hessen', tage: [...BUND, FRONLEICHNAM] },
  // Feiertagsgesetz Mecklenburg-Vorpommern (FTG M-V) § 2 Abs. 1; Frauentag seit GVOBl. M-V 2022 S. 427
  'DE-MV': { name: 'Mecklenburg-Vorpommern', tage: [...BUND, FRAUENTAG, REFORMATION] },
  // Niedersächsisches Gesetz über die Feiertage (NFeiertagsG) § 2 Abs. 1
  'DE-NI': { name: 'Niedersachsen', tage: [...BUND, REFORMATION] },
  // Feiertagsgesetz NW § 2 Abs. 1
  'DE-NW': { name: 'Nordrhein-Westfalen', tage: [...BUND, FRONLEICHNAM, ALLERHEILIGEN] },
  // Landesgesetz über den Schutz der Sonn- und Feiertage (LFtG) § 2 Abs. 1
  'DE-RP': { name: 'Rheinland-Pfalz', tage: [...BUND, FRONLEICHNAM, ALLERHEILIGEN] },
  // Gesetz über die Sonn- und Feiertage (SFG) § 2 Abs. 1: Mariä Himmelfahrt im ganzen Land
  'DE-SL': { name: 'Saarland', tage: [...BUND, FRONLEICHNAM, HIMMELFAHRT, ALLERHEILIGEN] },
  // SächsSFG § 1 Abs. 1: Fronleichnam nur in den Gemeinden der Fronleichnamsverordnung vom 4. Mai 1993
  'DE-SN': { name: 'Sachsen', zusatz: 'ohneFronleichnam', tage: [...BUND, REFORMATION, 'BUSS'] },
  'DE-SN-FL': { name: 'Sachsen', zusatz: 'mitFronleichnam', tage: [...BUND, FRONLEICHNAM, REFORMATION, 'BUSS'] },
  // Feiertagsgesetz Sachsen-Anhalt (FeiertG LSA) § 2
  'DE-ST': { name: 'Sachsen-Anhalt', tage: [...BUND, DREIKOENIG, REFORMATION] },
  // Gesetz über Sonn- und Feiertage (SFTG) § 2 Abs. 1
  'DE-SH': { name: 'Schleswig-Holstein', tage: [...BUND, REFORMATION] },
  // ThürFGtG § 2 Abs. 1; Fronleichnam nach § 10 Abs. 1 nur dort, wo er 1994 begangen wurde
  'DE-TH': { name: 'Thüringen', zusatz: 'ohneFronleichnam', tage: [...BUND, '09-20', REFORMATION] },
  'DE-TH-FL': { name: 'Thüringen', zusatz: 'mitFronleichnam', tage: [...BUND, FRONLEICHNAM, '09-20', REFORMATION] },
};
export const istGebiet = (g: unknown): g is Gebiet => typeof g === 'string' && Object.prototype.hasOwnProperty.call(GEBIETE, g);

/** Ostersonntag (gregorianisch, Meeus/Jones/Butcher) */
export function osterSonntag(jahr: number): Day {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return `${jahr}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}
/** Buß- und Bettag: Mittwoch vor dem 23. November */
function bussTag(jahr: number): Day {
  let d = `${jahr}-11-22`;
  while (isoDow(d) !== 3) d = addDays(d, -1);
  return d;
}

const jahre = new Map<string, Set<Day>>();
/** Alle freien Tage eines Jahres. Ein unbekanntes Gebiet (aus einer neueren Fassung) gilt wie „nichts gewählt“. */
export function feiertage(jahr: number, gebiet: Gebiet = ''): ReadonlySet<Day> {
  const key = `${jahr}|${gebiet}`;
  let s = jahre.get(key);
  if (!s) {
    s = new Set();
    for (const r of [...IMMER, ...(istGebiet(gebiet) ? GEBIETE[gebiet].tage : [])]) {
      if (r === 'BUSS') s.add(bussTag(jahr));
      else if (r.startsWith('O')) s.add(addDays(osterSonntag(jahr), Number(r.slice(1))));
      else if (r.length === 10) {
        if (r.startsWith(`${jahr}-`)) s.add(r);
      } else s.add(`${jahr}-${r}`);
    }
    jahre.set(key, s);
  }
  return s;
}
export const istFeiertag = (d: Day, gebiet: Gebiet = ''): boolean => feiertage(Number(d.slice(0, 4)), gebiet).has(d);
