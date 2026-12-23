// WinterDex — geänderte Adresse und der Standort des Objekts (24.12.2026). Bis dahin blieb im Dashboard nach einer Änderung der
// Adresse ohne Hinweis der alte Standort stehen: Wetter, Glätte-Frühwarnung und „… m vom Objekt“ galten weiter für den alten Ort.
// Die App fragt in dem Fall nach (PropertyFormScreen: „Standort behalten“ / „Neu bestimmen“), denn der alte Standort kann auch
// vor Ort aufgenommen sein, und dann war nur die Adresse falsch geschrieben. Woher ein Standort kommt, speichert WinterDex nicht.
//   gleich  — nur Leerzeichen, Satzzeichen, Groß/Klein: der Standort bleibt
//   klein   — gleiche Straße, Hausnummer und Ort, nur anders geschrieben oder ein Zusatz dabei: der Standort bleibt, außer die
//             Suche findet das Haus mehr als WEIT_WEG_M davon entfernt. Dann entscheidet der Mensch, mit dem Abstand vor Augen.
//   anders  — alles andere: Häkchen im Formular (vorgewählt). Findet die Suche nichts, ist der Standort leer (ein falscher ist
//             schlimmer als keiner), und das wird gesagt. Der Server holt ihn nach, sobald er die Adresse genau findet.
// Im Zweifel „anders“: Dort sieht man das Häkchen, bei „klein“ geschieht es still.
// Reine Funktionen (Suche und Rückfrage kommen als Funktion herein) — testbar in Node.

import { LAND_SPRACHEN, PLZ_FORM, fremdOrt, hausnummerFremd, strassenNameFremd, strassenSchluesselFremd } from './geoFremd';
import { addressPlace, type LocateResult } from './geo';
import { HAUS_RADIUS_M, abstandM, hausnummerSchluessel, strassenName, strassenSchluessel, type HausPunkt } from './hausGenau';

export type AdressWechsel = 'gleich' | 'klein' | 'anders';

/** Ab hier passen Standort und Adresse nicht mehr zusammen (so weit dürfen auch Treffer desselben Hauses auseinanderliegen). */
export const WEIT_WEG_M = HAUS_RADIUS_M;

/** Wörter zum Vergleichen: klein, ohne Akzente, „Hauptstr.“ = „Hauptstraße“, „St.“ = „Sankt“ */
const woerter = (s: string): string[] =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/str\.|str\b/g, 'strasse ')
    .replace(/\bst\.\s*/g, 'sankt ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const enthaelt = (alle: readonly string[], teil: readonly string[]) => teil.every((w) => alle.includes(w));

/** Angaben im Haus, keine Straße: „Stiege 2“, „Top 4“, „Apt 3“, „scala B 2“ … (nur wichtig, wenn daneben eine Straße steht) */
const ZUSATZ = new Set(
  ('stiege stg top tuer haus block whg wohnung eingang etage stock bauteil gebaeude halle tor ' + // de
    'apt apartment unit flat floor suite building gate ' + // en
    'bat batiment escalier esc etage appartement appt porte ' + // fr
    'scala int interno piano palazzina ' + // it
    'm lok lokal mieszkanie klatka pietro budynek ' + // pl
    'byt vchod patro poschodi ' + // cs
    'ep epulet lepcsohaz ajto emelet ' + // hu
    'bl bloc sc scara ap apartament et ' + // ro
    'вх вход ет етаж ап бл блок ' + // bg
    'toegang verdieping ' + // nl
    'rappu as talo ' + // fi
    'trappa lgh uppgang port ' + // sv
    'oppgang leilighet inngang opgang lejlighed sal').split(' '), // nb, da
);

interface Zerlegt {
  /** „8010“, „00-950“ …; null = keine PLZ mit Ort erkannt */
  zip: string | null;
  place: string[];
  /** „hauptstrasse|5“ — Teile mit Hausnummer, ohne Zusätze im Haus */
  haeuser: Set<string>;
  /** Teile ohne Nummer („rathausplatz“) */
  namen: Set<string>;
}

const dach = (land?: string | null) => !land || land === 'DE' || land === 'AT' || land === 'CH';
const NUR_NUMMER = /^\d{1,6}\s*\p{L}?$/u;

function zerlegen(address: string, land?: string | null): Zerlegt {
  const a = address.replace(/[\r\n]+/g, ', ');
  const ort = dach(land) ? addressPlace(a) : fremdOrt(a, land!);
  const roh = a.split(',').map((t) => t.replace(/\s+/g, ' ').trim());
  // PLZ und alles dahinter gehört zum Ort; davor im selben Teil kann noch die Straße stehen („Hauptstraße 5 8010 Graz“)
  const teile: string[] = [];
  for (const t of roh) {
    const i = ort ? t.toLowerCase().lastIndexOf(ort.zip.toLowerCase()) : -1;
    const vor = (i < 0 ? t : t.slice(0, i).replace(/(?:^|\s)[A-Z]{1,3}\s*-\s*$/, '')).trim();
    if (vor) teile.push(vor);
  }
  // „12, rue de Rivoli“ und „Via Roma, 1“ gehören zusammen
  for (let i = 0; i < teile.length; i++) {
    if (!NUR_NUMMER.test(teile[i])) continue;
    if (i > 0 && !/\d/.test(teile[i - 1])) teile.splice(i - 1, 2, `${teile[i - 1]} ${teile[i]}`);
    else if (i + 1 < teile.length && !/\d/.test(teile[i + 1])) teile.splice(i, 2, `${teile[i]} ${teile[i + 1]}`);
  }
  const haeuser = new Map<string, boolean>();
  const namen = new Set<string>();
  for (const t of teile) {
    const nr = dach(land) ? hausnummerSchluessel(t) : hausnummerFremd(t, land!);
    const name = dach(land) ? strassenName(t) : strassenNameFremd(t, land!);
    const key = name ? (dach(land) ? strassenSchluessel(name) : strassenSchluesselFremd(name, LAND_SPRACHEN[land!] ?? [])) : '';
    if (nr) haeuser.set(`${key}|${nr}`, !name || ZUSATZ.has(woerter(name)[0] ?? ''));
    else if (key) namen.add(key);
  }
  const strassen = [...haeuser].filter(([, zusatz]) => !zusatz).map(([k]) => k);
  return {
    zip: ort ? ort.zip.toUpperCase().replace(/[^0-9A-Z]/g, '') : null,
    place: ort ? woerter(ort.place) : [],
    haeuser: new Set(strassen.length ? strassen : haeuser.keys()),
    namen,
  };
}

const teilmenge = (a: Set<string>, b: Set<string>) => a.size > 0 && b.size > 0 && ([...a].every((x) => b.has(x)) || [...b].every((x) => a.has(x)));

/** Wie sehr hat sich die Adresse geändert? land = Land des Betriebs (PLZ-Form und Straßennamen wie bei der Suche). */
export function adressWechsel(alt: string, neu: string, land?: string | null): AdressWechsel {
  const wa = woerter(alt);
  const wn = woerter(neu);
  if (wa.join(' ') === wn.join(' ')) return 'gleich';
  if (!dach(land) && !PLZ_FORM[land!]) return 'anders';
  const a = zerlegen(alt, land);
  const n = zerlegen(neu, land);
  // Ort: PLZ und Name müssen passen („8200 Gleisdorf“ und „8200 Albersdorf“ sind zwei Orte). Fehlt die PLZ auf einer Seite, darf
  // dort nichts stehen, was nicht auch in der anderen Adresse steht („Schulweg 3 Graz“ → „Schulweg 3, 4020 Linz“).
  if (a.zip && n.zip) {
    if (a.zip !== n.zip || !(enthaelt(a.place, n.place) || enthaelt(n.place, a.place))) return 'anders';
  } else if (!(enthaelt(wa, wn) || enthaelt(wn, wa))) return 'anders';
  // Straße mit Hausnummer; nur wenn beide keine Nummer haben, zählt der Name allein
  if (a.haeuser.size || n.haeuser.size) return teilmenge(a.haeuser, n.haeuser) ? 'klein' : 'anders';
  return teilmenge(a.namen, n.namen) ? 'klein' : 'anders';
}

export interface AltesObjekt {
  address: string;
  lat: number | null;
  lng: number | null;
}

const punktVon = (o: AltesObjekt | null): HausPunkt | null => (o && o.lat != null && o.lng != null ? { lat: o.lat, lng: o.lng } : null);

/** Häkchen „Standort neu aus der Adresse bestimmen“ zeigen? Nur wenn ein Standort da ist und die Adresse eine andere wurde. */
export function neuBestimmenZeigen(alt: AltesObjekt | null, neueAdresse: string, land?: string | null): boolean {
  return !!punktVon(alt) && neueAdresse.trim() !== '' && adressWechsel(alt!.address, neueAdresse, land) === 'anders';
}

export interface StandortErgebnis {
  /** Punkt = setzen · null = leeren · undefined = nicht anfassen */
  location: HausPunkt | null | undefined;
  /** Das Objekt hat nach dem Speichern keinen Standort, und das soll man jetzt erfahren (sonst null) */
  fehlt: 'noPlace' | 'notFound' | null;
}

/**
 * Standort beim Speichern des Formulars.
 * @param alt           das Objekt, wie es war (null = wird neu angelegt)
 * @param neuBestimmen  Häkchen im Formular (zählt nur bei „anders“)
 * @param suche         Adresse → Standort (geo.ts locateAddress)
 * @param frage         Rückfrage mit dem Abstand in Metern: true = Standort aus der Adresse, false = bisherigen behalten
 */
export async function standortBeimSpeichern({
  alt,
  adresse,
  land,
  neuBestimmen,
  suche,
  frage,
}: {
  alt: AltesObjekt | null;
  adresse: string;
  land?: string | null;
  neuBestimmen: boolean;
  suche: (adresse: string, land?: string | null) => Promise<LocateResult>;
  frage: (abstandInM: number) => Promise<boolean>;
}): Promise<StandortErgebnis> {
  const punkt = punktVon(alt);
  if (!punkt) {
    const r = await suche(adresse, land);
    if (r.point) return { location: r.point, fehlt: null };
    // Ohne Standort war das Objekt schon vorher: nur bei neuem Objekt oder neuer Adresse melden, nicht bei jeder Notiz
    const gemeldet = !!alt && adressWechsel(alt.address, adresse, land) === 'gleich';
    return { location: undefined, fehlt: gemeldet ? null : r.why };
  }
  const wechsel = adressWechsel(alt!.address, adresse, land);
  if (wechsel === 'gleich' || (wechsel === 'anders' && !neuBestimmen)) return { location: undefined, fehlt: null };
  const r = await suche(adresse, land);
  if (wechsel === 'klein') {
    if (!r.point) return { location: undefined, fehlt: null };
    const weg = abstandM(punkt, r.point);
    return { location: weg > WEIT_WEG_M && (await frage(weg)) ? r.point : undefined, fehlt: null };
  }
  return r.point ? { location: r.point, fehlt: null } : { location: null, fehlt: r.why };
}
