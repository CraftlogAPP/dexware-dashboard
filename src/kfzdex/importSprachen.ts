// KfzDex-Import in anderen Sprachen (24.12.2026): Überschriften, Fahrzeugtypen, „aktiv“, Datum und Intervall einer Liste, die
// nicht deutsch ist — und der Vergleich von Kennzeichen und Namen in kyrillischer Schrift. Deutsch läuft wie bisher über
// lib/tableImport.ts und lib/importValues.ts; hier steht nur, was dort nicht erkannt wird. Test: tests/i18n-kd.test.mjs.
import { $deutsch, $gebiet, $sprache } from '../i18n/index.ts';
import { kopfForm } from '../i18n/spalten.ts';
import { dayIso, dayText, monthsFromCell } from '../lib/importValues';
import { cmpKey, pickOption, type OptionPick } from '../lib/tableImport';
import { fmtDate } from '../lib/format';
import type { VehicleType } from './types';

// ---------------------------------------------------------------------------- Überschriften
/** Übliche Spaltennamen in Fuhrpark-Listen → deutsche Überschrift. Nur eindeutige Wörter (kein „Nome“, „Име“, „Jméno“). */
const UEBLICH: Readonly<Record<string, readonly string[]>> = {
  Kennzeichen: [
    'Registration', 'Registration number', 'Reg number', 'Reg no', 'Registration plate', 'Number plate', 'Licence plate', 'License plate', 'Plate',
    'Immatriculation', 'Numéro d’immatriculation', 'Plaque', 'Plaque d’immatriculation', 'Targa', 'Kenteken', 'Kentekenplaat',
    'Registreringsnummer', 'Regnr', 'Regnummer', 'Skiltnummer', 'Nummerplade', 'Nummerplaat', 'Rekisterinumero', 'Rekisteritunnus',
    'Numer rejestracyjny', 'Nr rejestracyjny', 'Rejestracja', 'Registrační značka', 'SPZ', 'RZ', 'Rendszám', 'Număr de înmatriculare', 'Număr înmatriculare', 'Nr. înmatriculare',
    'Регистрационен номер', 'Рег. номер', 'Рег. №',
  ],
  Marke: ['Make', 'Brand', 'Manufacturer', 'Marque', 'Marca', 'Merk', 'Märke', 'Fabrikat', 'Merke', 'Mærke', 'Merkki', 'Marka', 'Značka', 'Márka', 'Marcă', 'Марка'],
  Modell: ['Model', 'Modèle', 'Modello', 'Malli', 'Modelo', 'Модел'],
  Typ: [
    'Type', 'Vehicle type', 'Type de véhicule', 'Tipo', 'Tipo di veicolo', 'Soort', 'Voertuigtype', 'Soort voertuig', 'Fordonstyp', 'Kjøretøytype', 'Køretøjstype', 'Ajoneuvotyyppi', 'Tyyppi',
    'Rodzaj', 'Typ pojazdu', 'Rodzaj pojazdu', 'Typ vozidla', 'Druh vozidla', 'Járműtípus', 'Típus', 'Tip', 'Tip vehicul', 'Tipul vehiculului', 'Тип', 'Вид', 'Вид превозно средство',
  ],
  Erstzulassung: [
    'First registration', 'Date of first registration', 'First registered', 'Première immatriculation', 'Date de première immatriculation', 'Mise en circulation', 'Prima immatricolazione', 'Data prima immatricolazione',
    'Eerste toelating', 'Datum eerste toelating', 'Första registrering', 'Första registreringsdatum', 'Første registrering', 'Første gang registrert', 'Førstegangsregistrering', 'Ensirekisteröinti',
    'Pierwsza rejestracja', 'Data pierwszej rejestracji', 'První registrace', 'Datum první registrace', 'Első forgalomba helyezés', 'Első nyilvántartásba vétel', 'Prima înmatriculare', 'Data primei înmatriculări', 'Първа регистрация',
  ],
  Fahrer: [
    'Driver', 'Driver name', 'Full name', 'Conducteur', 'Chauffeur', 'Nom complet', 'Conducente', 'Autista', 'Nome e cognome', 'Bestuurder', 'Förare', 'Sjåfør', 'Fører', 'Chauffør', 'Kuljettaja',
    'Kierowca', 'Imię i nazwisko', 'Řidič', 'Jméno a příjmení', 'Sofőr', 'Gépkocsivezető', 'Járművezető', 'Conducător auto', 'Șofer', 'Nume și prenume', 'Шофьор', 'Водач', 'Име и фамилия',
  ],
  Nachname: ['Surname', 'Last name', 'Family name', 'Nom', 'Nom de famille', 'Cognome', 'Achternaam', 'Efternamn', 'Etternavn', 'Efternavn', 'Sukunimi', 'Nazwisko', 'Příjmení', 'Vezetéknév', 'Nume', 'Nume de familie', 'Фамилия'],
  Vorname: ['First name', 'Given name', 'Prénom', 'Voornaam', 'Förnamn', 'Fornavn', 'Etunimi', 'Imię', 'Křestní jméno', 'Keresztnév', 'Utónév', 'Prenume', 'Собствено име'],
  'Führerscheinklassen': [
    'Licence categories', 'Licence category', 'License classes', 'License class', 'Licence classes', 'Driving licence categories', 'Catégories de permis', 'Catégorie de permis', 'Categorie patente', 'Categoria patente',
    'Rijbewijscategorieën', 'Rijbewijscategorie', 'Körkortsbehörighet', 'Körkortsbehörigheter', 'Førerkortklasser', 'Førerkortklasse', 'Kørekortkategorier', 'Kørekortkategori', 'Ajokorttiluokat', 'Ajokorttiluokka',
    'Kategorie prawa jazdy', 'Kategoria prawa jazdy', 'Skupiny ŘP', 'Skupiny řidičského oprávnění', 'Skupiny řidičského průkazu', 'Jogosítványkategóriák', 'Vezetői engedély kategóriái', 'Categorii permis', 'Categoria permisului', 'Категории',
  ],
  Aktiv: ['Active', 'Actif', 'Attivo', 'Actief', 'Aktív', 'Aktywny', 'Aktivní', 'Aktiivinen', 'Activ', 'Активен'],
};
const UEBLICH_FORM: ReadonlyMap<string, string> = new Map(Object.entries(UEBLICH).flatMap(([de, w]) => w.map((x): [string, string] => [kopfForm(x), de])));

/**
 * Überschrift in einer anderen Sprache → deutsche, damit die Erkennung (Felder des Imports, deutsch) sie findet: zuerst die
 * eigenen (Vorlage und Fuhrpark-Liste in der Sprache der Oberfläche), dann übliche Spaltennamen. Sonst unverändert.
 */
export function kopfDeutsch(eigene: () => readonly string[], ueberschrift: string): string {
  const k = kopfForm(ueberschrift);
  if (!k) return ueberschrift;
  if ($sprache() !== 'de') {
    const i = eigene().findIndex((x) => kopfForm(x) === k);
    if (i >= 0) return $deutsch(() => [...eigene()])[i];
  }
  return UEBLICH_FORM.get(k) ?? ueberschrift;
}

// ---------------------------------------------------------------------------- Fahrzeugtyp
const TYP_WOERTER: Readonly<Record<VehicleType, readonly string[]>> = {
  pkw: [
    'car', 'passenger car', 'company car', 'estate car', 'voiture', 'voiture particulière', 'véhicule particulier', 'autovettura', 'automobile', 'personenauto', 'personbil', 'henkilöauto',
    'samochód osobowy', 'osobowy', 'osobní automobil', 'osobní auto', 'osobní', 'személyautó', 'személygépkocsi', 'autoturism', 'лек автомобил', 'лека кола',
  ],
  transporter: [
    'van', 'panel van', 'light van', 'fourgon', 'fourgonnette', 'utilitaire', 'camionnette', 'furgone', 'bestelwagen', 'bestelbus', 'bestelauto', 'skåpbil', 'transportbil', 'varebil', 'kassevogn', 'pakettiauto',
    'samochód dostawczy', 'dostawczy', 'furgon', 'dodávka', 'kisteherautó', 'furgonetă', 'utilitară', 'dubă', 'бус', 'микробус', 'ван', 'лекотоварен',
    // Busse wie das deutsche „Bus“
    'autocar', 'autobus', 'autokar', 'autobuz', 'autóbusz', 'автобус',
  ],
  lkw: [
    'truck', 'lorry', 'hgv', 'camion', 'poids lourd', 'autocarro', 'vrachtwagen', 'vrachtauto', 'lastbil', 'kuorma-auto', 'ciężarówka', 'samochód ciężarowy', 'ciężarowy', 'nákladní automobil', 'nákladní auto', 'nákladní',
    'teherautó', 'tehergépkocsi', 'autocamion', 'камион', 'товарен автомобил',
  ],
  anhaenger: [
    'trailer', 'semi-trailer', 'remorque', 'semi-remorque', 'rimorchio', 'semirimorchio', 'aanhanger', 'aanhangwagen', 'oplegger', 'släp', 'släpvagn', 'tilhenger', 'henger', 'påhængsvogn', 'anhænger', 'peräkärry', 'perävaunu', 'przyczepa', 'naczepa',
    'přívěs', 'návěs', 'pótkocsi', 'utánfutó', 'remorcă', 'semiremorcă', 'ремарке', 'полуремарке',
    // Wohnwagen wie im Deutschen
    'caravan', 'caravane', 'karavan', 'karaván', 'каравана', 'roulotte', 'rulotă', 'husvagn', 'campingvogn', 'asuntovaunu', 'lakókocsi',
  ],
  stapler: [
    'forklift', 'fork-lift', 'forklift truck', 'fork-lift truck', 'lift truck', 'chariot élévateur', 'carrello elevatore', 'muletto', 'heftruck', 'vorkheftruck', 'gaffeltruck', 'motviktstruck', 'trukki', 'haarukkatrukki',
    'wózek widłowy', 'vysokozdvižný vozík', 'targonca', 'emelőtargonca', 'villástargonca', 'stivuitor', 'motostivuitor', 'мотокар', 'високоповдигач',
  ],
  sonstig: [
    'other', 'tractor', 'motorcycle', 'motorbike', 'excavator', 'autre', 'tracteur', 'moto', 'altro', 'trattore', 'overig', 'overige', 'motorfiets', 'övrigt', 'annet', 'andet', 'muu', 'traktori', 'inne', 'inny', 'ciągnik', 'ostatní', 'jiné',
    'egyéb', 'altele', 'altul', 'друго', 'трактор',
  ],
};
const TYP_FORM = (Object.entries(TYP_WOERTER) as [VehicleType, readonly string[]][]).flatMap(([t, w]) => w.map((x) => ({ t, w: kopfForm(x) })));
/** Die einzelnen Wörter einer Zelle: kurze wie „car“ und „van“ stecken auch in „carrello“ und „karavan“ */
const einzelWoerter = (raw: string): Set<string> => new Set(raw.normalize('NFKC').split(/[^\p{L}\p{N}]+/u).map(kopfForm));

/**
 * Fahrzeugtyp aus einer Zelle. Deutsche Oberfläche: wie bisher, nur bisher Unbekanntes wird zusätzlich in anderen Sprachen
 * gesucht. Andere Oberfläche: die Wörter der Sprachen gehen vor („nákladní auto“ ist ein Lkw, nicht „Auto“).
 */
export function typAusZelle(raw: string, options: readonly { value: string; label: string }[], synonyme: Readonly<Record<string, readonly string[]>>, ersatz: string): OptionPick {
  const de = pickOption(raw, options, synonyme, ersatz);
  const k = kopfForm(raw);
  if (!k || de.how === 'exact' || de.how === 'synonym' || ($sprache() === 'de' && de.how === 'contains')) return de;
  const eigen = options.find((o) => kopfForm(o.label) === k);
  if (eigen) return { value: eigen.value, how: 'exact' };
  const genau = TYP_FORM.find((x) => x.w === k);
  if (genau) return { value: genau.t, how: 'synonym' };
  const einzeln = einzelWoerter(raw);
  const teil = TYP_FORM.filter((x) => (x.w.length > 3 ? k.includes(x.w) : einzeln.has(x.w))).sort((a, b) => b.w.length - a.w.length)[0];
  if (teil) return { value: teil.t, how: 'contains' };
  return de.how === 'empty' ? { value: ersatz, how: 'unknown' } : de;
}

// ---------------------------------------------------------------------------- aktiv / inaktiv
const JA = new Set(['active', 'actif', 'active', 'attivo', 'attiva', 'actief', 'aktív', 'aktywny', 'aktywna', 'aktivní', 'aktiivinen', 'activ', 'activă', 'активен', 'активна', 'oui', 'sì', 'si', 'tak', 'ano', 'kyllä', 'igen', 'da', 'да', 'y'].map(kopfForm));
const NEIN = new Set(
  ['inactive', 'inactif', 'inattivo', 'inattiva', 'inactief', 'niet actief', 'inaktív', 'nem aktív', 'nieaktywny', 'nieaktywna', 'neaktivní', 'passiivinen', 'ei aktiivinen', 'inactiv', 'inactivă', 'неактивен', 'неактивна', 'non', 'nee', 'nej', 'nei', 'ei', 'nie', 'ne', 'nem', 'nu', 'не'].map(kopfForm),
);
/** „Aktiv“-Spalte in anderen Sprachen (nur, was die deutsche Erkennung nicht kennt); eigene = die Wörter der Oberfläche */
export function aktivAusZelle(raw: string, eigene: readonly [string, string]): boolean | null {
  const k = kopfForm(raw);
  if (!k) return null;
  if (JA.has(k) || kopfForm(eigene[0]) === k) return true;
  if (NEIN.has(k) || kopfForm(eigene[1]) === k) return false;
  return null;
}

// ---------------------------------------------------------------------------- Datum und Intervall
/** Datum in der Schreibweise der Oberfläche: „15/03/2021“, „15-03-2021“, „2021. 03. 15.“; englisch-amerikanisch Monat zuerst. */
export function tagAusZelle(raw: string): string | null {
  const de = dayIso(raw);
  if (de || $sprache() === 'de') return de;
  const z = /^(\d{1,4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,4})\s*(?:\.|г\.?)?$/.exec(raw.trim());
  if (!z) return null;
  const [, a, b, c] = z;
  if (a.length === 4) return dayIso(`${a}-${b}-${c}`);
  return $gebiet('de-DE') === 'en-US' ? dayIso(`${b}.${a}.${c}`) : dayIso(`${a}.${b}.${c}`);
}

/** Kalendertag für Vorschau und Vorlage: deutsch „15.03.2021“, sonst in der Schreibweise der Oberfläche */
export const tagText = (iso: string): string => ($sprache() === 'de' ? dayText(iso) : fmtDate(iso));

const JAHR = /^(year|yr|an|anno|jaar|ar|vuo|rok|lat|let|ev|годин)/;
const MONAT = /^(month|mo$|mois|mes|maand|man|kuu|kk$|mies|honap|ho$|lun|месец|мес)/;
const KUERZER = /^(week|weken|semaine|settiman|veck|uge|uke|viikko|tydzien|tygodn|tyden|tydn|het|saptaman|седмиц|day|jour|giorn|dag|paiv|dni|dzien|den|nap|zi|ден|дни)/;
/**
 * „6 months“, „every 12 months“, „1 an“, „6 miesięcy“ → Monate. Zuerst die Wörter der anderen Sprachen: Die deutsche
 * Erkennung läse bei „1 year“ nur die Zahl. Wochen und Tage gibt es nicht als Intervall (wie bei „4 Wochen“).
 * Eine reine Zahl zählt in der Einheit der Überschrift („Turnus (Jahre)“).
 */
export function monateAusZelle(raw: string, max: number, ueberschrift = ''): number | null {
  const z = /^\D{0,20}?(\d{1,3})\s*(\p{L}{2,})\.?$/u.exec(raw.trim().normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase());
  if (z && KUERZER.test(z[2])) return null;
  const n = z ? Number(z[1]) * (JAHR.test(z[2]) ? 12 : MONAT.test(z[2]) ? 1 : NaN) : NaN;
  if (Number.isNaN(n)) return monthsFromCell(raw, max, ueberschrift);
  return n >= 1 && n <= max ? n : null;
}

// ---------------------------------------------------------------------------- Vergleichen
/** Kyrillische Buchstaben auf Kennzeichen sehen aus wie lateinische und meinen dasselbe Schild („СА 1234 ВТ“ = „CA 1234 BT“) */
const KYR = 'АВЕКМНОРСТУХ';
const LAT = 'ABEKMHOPCTYX';
export const lateinisch = (plate: string): string => plate.toUpperCase().replace(/[АВЕКМНОРСТУХ]/g, (z) => LAT[KYR.indexOf(z)]);

/** Vergleichsform eines Textes: lateinisch wie bisher (cmpKey), andere Schriften mit ihren Buchstaben (cmpKey ließe nichts übrig) */
export const vergleichsform = (s: string): string =>
  /[Ͱ-ӿ]/.test(s)
    ? s
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
    : cmpKey(s);
