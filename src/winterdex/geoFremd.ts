// WinterDex — Standort aus der Adresse für Betriebe AUSSERHALB DE/AT/CH (Mehrsprachigkeit, 17.12.2026). Die App rechnet auch
// dort die Adresse in einen Kartenpunkt um (Geräte-Geocoder); das Dashboard nutzt denselben Dienst wie für DE/AT/CH
// (Nominatim/OpenStreetMap über die Warteschlange in geo.ts, ≥ 1,1 s Abstand) und dieselbe Strenge wie hausGenau.ts:
// ein Standort kommt nur ins Objekt, wenn PLZ, Straße UND Hausnummer passen und alle solchen Treffer höchstens 150 m
// auseinanderliegen. Sonst stünde ein falscher Abstand dauerhaft im versiegelten Nachweis; ohne Standort legt ihn die App
// beim ersten Einsatz vor Ort fest. Unterschiede zu DE/AT/CH:
//  - gesucht wird nur im Land des Betriebs (countrycodes). Eine 5-stellige PLZ ist in Frankreich, Italien, Finnland oder
//    den USA genauso üblich wie in Deutschland, das Land lässt sich nicht aus der PLZ ablesen.
//  - PLZ-Form je Land: „00-950“ (PL), „110 00“ (CZ/SK/SE), 6-stellig (RO), „1012 AB“ (NL), mit Buchstaben (GB/IE/CA).
//    USA, Kanada, Großbritannien, Irland: PLZ hinter dem Ort, ein Bundesstaat/eine Provinz davor bleibt im Suchtext.
//  - Straßennamen in jeder Schrift und mit den üblichen Abkürzungen der Landessprachen („St“ = „Street“, „ul.“ fällt weg,
//    „P.zza“ = „Piazza“, „бул.“ = „булевард“). Verglichen wird weiter auf Gleichheit, nie auf Teiltreffer.
//  - Namen der Treffer in der Sprache der Oberfläche, danach in den Landessprachen (accept-language).
// Ein Land ohne Eintrag in PLZ_FORM bekommt keine Suche (Standort dann in der App vor Ort). DE/AT/CH laufen unverändert
// über geo.ts/hausGenau.ts.
// Bewusst ohne Import der Länder-Tabelle (appRecht/lib/laender.ts lädt die Ländergrenzen, ~300 KB, nur bei Bedarf): die
// Sprachen in LAND_SPRACHEN prüft tests/geo-fremd.test.mjs gegen die Tabelle.
// Reine Funktionen (kein Netz, kein window) — testbar in Node.

import { HAUS_RADIUS_M, ORTSTEIL_KEYS, STRASSEN_KEYS, abstandM, trefferPunkt, type HausPunkt, type Treffer } from './hausGenau';

interface PlzForm {
  /** Muster der PLZ ohne Länderkürzel (Groß-/Kleinschreibung egal) */
  muster: string;
  /** Stellung der PLZ: vor dem Ort („00-950 Warszawa“), dahinter („London SW1A 2AA“) oder beides üblich (Rumänien) */
  stellung: 'vor' | 'nach' | 'beide';
  /** Bundesstaat/Provinz als Kürzel vor der PLZ („IL 62704“, „ON M5V 3L9“) */
  staat?: true;
  /** PLZ mit Buchstaben (Vergleich über Buchstaben und Ziffern, sonst nur Ziffern) */
  buchstaben?: true;
}

const VOR = (muster: string): PlzForm => ({ muster, stellung: 'vor' });
const P4 = VOR('\\d{4}');
const P5 = VOR('\\d{5}');
const P32 = VOR('\\d{3} ?\\d{2}');

/** PLZ-Form je Land (alle Länder der App außer DE/AT/CH). */
export const PLZ_FORM: Readonly<Record<string, PlzForm>> = {
  BE: P4,
  BG: P4,
  DK: P4,
  HU: P4,
  LI: P4,
  LU: P4,
  LV: P4,
  NO: P4,
  SI: P4,
  EE: P5,
  FI: P5,
  FR: P5,
  HR: P5,
  IT: P5,
  LT: P5,
  CZ: P32,
  SE: P32,
  SK: P32,
  IS: VOR('\\d{3}'),
  PL: VOR('\\d{2}-\\d{3}'),
  NL: { muster: '\\d{4} ?[A-Z]{2}', stellung: 'vor', buchstaben: true },
  RO: { muster: '\\d{6}', stellung: 'beide' },
  US: { muster: '\\d{5}(?:-\\d{4})?', stellung: 'nach', staat: true },
  CA: { muster: '[A-Z]\\d[A-Z] ?\\d[A-Z]\\d', stellung: 'nach', staat: true, buchstaben: true },
  GB: { muster: '[A-Z]{1,2}\\d[A-Z\\d]? ?\\d[A-Z]{2}', stellung: 'nach', buchstaben: true },
  IE: { muster: '[A-Z]\\d[\\dW] ?[\\dA-Z]{4}', stellung: 'nach', buchstaben: true },
};

/** Amtssprachen je Land (ISO 639-1) — wie appRecht/lib/laender.ts „sprachen“ (Test prüft die Gleichheit). */
export const LAND_SPRACHEN: Readonly<Record<string, readonly string[]>> = {
  BE: ['nl', 'fr', 'de'],
  BG: ['bg'],
  CA: ['en', 'fr'],
  CZ: ['cs'],
  DK: ['da'],
  EE: ['et'],
  FI: ['fi', 'sv'],
  FR: ['fr'],
  GB: ['en'],
  HR: ['hr'],
  HU: ['hu'],
  IE: ['en'],
  IS: ['is'],
  IT: ['it', 'de'],
  LI: ['de'],
  LT: ['lt'],
  LU: ['fr', 'de', 'lb'],
  LV: ['lv'],
  NL: ['nl'],
  NO: ['nb'],
  PL: ['pl'],
  RO: ['ro'],
  SE: ['sv'],
  SI: ['sl'],
  SK: ['sk'],
  US: ['en'],
};

/** Sprachen für die Namen der Treffer: zuerst die der Oberfläche (so tippt man die Adresse meist), dann die des Landes. */
export function suchSprachen(land: string, oberflaeche: string): string[] {
  return [...new Set([oberflaeche, ...(LAND_SPRACHEN[land] ?? [])].filter(Boolean))];
}

/**
 * Abkürzungen und Füllwörter in Straßennamen je Sprache (klein, ohne Akzente). Beide Seiten (Eingabe und Treffer) laufen
 * durch dieselbe Tafel; Ziel ist eine gemeinsame Kurzform, '' = Wort fällt weg. Eine Kurzform darf in keiner anderen
 * Sprache desselben Landes wieder umgesetzt werden (prüft der Test — sonst passten „Ave“ und „Avenue“ in Kanada nicht).
 */
export const ABKUERZUNGEN: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  en: {
    street: 'st', saint: 'st', road: 'rd', avenue: 'av', ave: 'av', boulevard: 'bd', blvd: 'bd', lane: 'ln', drive: 'dr',
    court: 'ct', place: 'pl', square: 'sq', crescent: 'cres', terrace: 'ter', terr: 'ter', highway: 'hwy', parkway: 'pkwy',
    circle: 'cir', trail: 'trl', mount: 'mt', fort: 'ft', close: 'cl', gardens: 'gdns', north: 'n', south: 's', east: 'e',
    west: 'w', northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw',
  },
  fr: {
    avenue: 'av', ave: 'av', boulevard: 'bd', bld: 'bd', boul: 'bd', bvd: 'bd', rue: 'r', place: 'pl', chemin: 'ch',
    chem: 'ch', impasse: 'imp', route: 'rte', allee: 'all', faubourg: 'fbg', square: 'sq', saint: 'st', sainte: 'ste',
    cours: 'crs', quai: 'qu', passage: 'pass', residence: 'res', bis: '',
  },
  nl: { straat: 'str', laan: 'ln', plein: 'pl', sint: 'st', burgemeester: 'burg' },
  de: { strasse: 'str', sankt: 'st', doktor: 'dr', professor: 'prof', nr: '' },
  it: {
    via: 'v', viale: 'vle', piazza: 'pza', pzza: 'pza', piazzale: 'ple', corso: 'cso', largo: 'lgo', vicolo: 'vlo',
    localita: 'loc', frazione: 'fraz', san: 's', santa: 's', santo: 's', sant: 's', n: '', nr: '', num: '',
  },
  pl: {
    ulica: '', ul: '', aleja: 'al', aleje: 'al', plac: 'pl', osiedle: 'os', swietego: 'sw', swietej: 'sw', generala: 'gen',
    nr: '',
  },
  cs: { ulice: '', ul: '', namesti: 'nam', trida: 'tr', nabrezi: 'nabr' },
  sk: { ulica: '', ul: '', namestie: 'nam', trieda: 'tr', nabrezie: 'nabr' },
  hu: { utca: 'u', korut: 'krt', sugarut: 'sgt' },
  ro: {
    strada: 'str', bulevardul: 'bd', bulevard: 'bd', bdul: 'bd', blvd: 'bd', calea: 'cal', soseaua: 'sos', splaiul: 'spl',
    aleea: 'al', piata: 'pta', intrarea: 'intr', int: 'intr', nr: '',
  },
  bg: { улица: '', ул: '', булевард: 'бул', площад: 'пл', квартал: 'кв' },
  nb: { gate: 'gt', gata: 'gt' },
};

/** Zusammengezogene Wörter: „Hauptstr.“ = „Hauptstraße“ (de), „Kalverstr.“ = „Kalverstraat“ (nl). */
const ENDUNGEN: Readonly<Record<string, readonly [RegExp, string][]>> = {
  de: [[/^(\p{L}{2,})(?:strasse|str)$/u, '$1str']],
  nl: [[/^(\p{L}{2,})(?:straat|str)$/u, '$1str']],
};

/** Abkürzungen mit Punkt mitten im Wort (it: „P.zza“, „C.so“, „V.le“, „L.go“, „V.lo“, „P.le“) — vor dem Zerlegen. */
const MIT_PUNKT: Readonly<Record<string, readonly [RegExp, string][]>> = {
  it: [[/(?<!\p{L})([pcvl])\.\s?(zz?a|so|le|go|lo)(?!\p{L})/gu, '$1$2']],
};

const ohneAkzente = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ł/g, 'l')
    .replace(/ø/g, 'o')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/đ/g, 'd')
    .replace(/ð/g, 'd')
    .replace(/þ/g, 'th')
    .replace(/ı/g, 'i');

/** Vergleichsschlüssel eines Straßennamens (Gleichheit, kein Teiltreffer) — Buchstaben aller Schriften bleiben. */
export function strassenSchluesselFremd(s: string, sprachen: readonly string[]): string {
  let t = s.normalize('NFC').toLowerCase().replace(/ß/g, 'ss');
  for (const sp of sprachen) for (const [re, neu] of MIT_PUNKT[sp] ?? []) t = t.replace(re, neu);
  const woerter = ohneAkzente(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  let out = '';
  for (const w of woerter) {
    let k: string | undefined;
    for (const sp of sprachen) {
      k = ABKUERZUNGEN[sp]?.[w];
      if (k !== undefined) break;
    }
    if (k === undefined) {
      k = w;
      for (const sp of sprachen) for (const [re, neu] of ENDUNGEN[sp] ?? []) k = k.replace(re, neu);
    }
    out += k;
  }
  return out;
}

/** Für Orts-Vergleiche: klein, ohne Akzente, Wörter aus Buchstaben/Ziffern aller Schriften. */
const ortSchluessel = (s: string) =>
  ohneAkzente(s.normalize('NFC').toLowerCase().replace(/ß/g, 'ss'))
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ');

/** PLZ als Vergleichsschlüssel: nur Ziffern (Formen ohne Buchstaben, „LV-1050“ = „1050“; USA nur die 5 Ziffern vor ZIP+4),
 *  sonst Buchstaben/Ziffern groß („SW1A 2AA“ = „sw1a2aa“). */
export function plzSchluessel(land: string, s: string): string {
  if (!PLZ_FORM[land]?.buchstaben) {
    const z = s.replace(/\D/g, '');
    return land === 'US' ? z.slice(0, 5) : z;
  }
  return s.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/**
 * Hausnummer in einer Straßenangabe. Ein Buchstabe gehört dazu („Am Berg 4 a“ = „4a“) — in USA/Kanada/GB/Irland nur ohne
 * Leerzeichen („12A“): dort ist „10500 W Main St“ die Nummer 10500 an der West Main Street.
 */
const nummerMuster = (land: string) =>
  PLZ_FORM[land]?.stellung === 'nach'
    ? /(?:^|\s)(\d{1,6})(\p{L})?(?=\s*(?:$|[/\-–,;]|\s))/iu
    : /(?:^|\s)(\d{1,6})\s*(\p{L})?(?=\s*(?:$|[/\-–,;]|\s))/iu;

/** Erste Hausnummer: „Via Roma 12“ → „12“, „10500 W Main St“ → „10500“, „ul. Marszałkowska 10/12“ → „10“, „5а“ → „5а“. */
export function hausnummerFremd(strasse: string, land: string): string | null {
  const m = nummerMuster(land).exec(strasse);
  return m ? `${Number(m[1])}${(m[2] ?? '').toLowerCase()}` : null;
}

/** Straßenname ohne Hausnummer: „Via Roma 12“ → „Via Roma“, „350 5th Ave“ → „5th Ave“. */
export function strassenNameFremd(strasse: string, land: string): string | null {
  const m = nummerMuster(land).exec(strasse);
  let name = m ? strasse.slice(0, m.index) : strasse;
  if (m && !name.trim()) name = strasse.slice(m.index + m[0].length);
  name = name.replace(/[\s,;/\-–]+$/u, '').replace(/^[\s,;/\-–]+/u, '').trim();
  return name && /\p{L}{2,}/u.test(name) ? name : null;
}

/** Hausnummer(n) eines Nominatim-Treffers („12a“, „12 A“, „10;12“, „846/1“ → „846“, „10500“). */
function trefferNummern(v: unknown): string[] {
  if (typeof v !== 'string') return [];
  return v
    .split(/[;,]/)
    .map((t) => /^\s*(\d{1,6})\s*(\p{L})?(?![\p{L}\p{N}])/iu.exec(t))
    .filter((m): m is RegExpExecArray => !!m)
    .map((m) => `${Number(m[1])}${(m[2] ?? '').toLowerCase()}`);
}

export interface FremdOrt {
  land: string;
  /** PLZ wie geschrieben (Leerraum vereinheitlicht) */
  zip: string;
  /** PLZ als Vergleichsschlüssel (plzSchluessel) */
  zipKey: string;
  place: string;
  /** Bundesstaat/Provinz-Kürzel (USA/Kanada), sonst null */
  staat: string | null;
  /** „Via Roma 12“ — der Teil vor Ort/PLZ (davor stehende Teile wie Namen fallen weg); null = keiner */
  strasse: string | null;
  hausnummer: string | null;
  /** Suchtext für Nominatim: nur Straße Hausnummer, PLZ/Ort (und Bundesstaat) */
  q: string;
}

const teile = (s: string) =>
  s
    .split(',')
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

const NUR_NUMMER = /^\d{1,6}\s*\p{L}?$/u;

/** Straße aus den Teilen vor Ort/PLZ: der letzte Teil; „Via Roma, 1“ und „12, rue de Rivoli“ wieder zusammen. */
function strasseAus(t: string[], i: number, land: string): string | null {
  if (i < 0 || !t[i]) return null;
  let s = t[i];
  if (i >= 1 && NUR_NUMMER.test(s) && !/\d/.test(t[i - 1])) s = `${t[i - 1]} ${s}`;
  else if (i >= 1 && !/\d/.test(s) && NUR_NUMMER.test(t[i - 1])) s = `${t[i - 1]} ${s}`;
  // USA/Kanada/GB/Irland: Wohnungsangaben hinten weg („123 Main St Apt 4“, „… #4“) — sie stehen in keinem Straßennamen
  if (PLZ_FORM[land]?.stellung === 'nach') s = s.replace(/\s*(?:\b(?:apt|apartment|unit|suite|flat|floor)\b\.?|#)\s*[\p{L}\p{N}-]*$/iu, '');
  s = s.trim().slice(0, 120);
  return s || null;
}

function ortVorn(address: string, form: PlzForm): { zip: string; place: string; davor: string } | null {
  const re = new RegExp(`(?:^|[\\s,])(?:[A-Z]{1,3}\\s*-\\s*)?(${form.muster})\\s+([^\\s,\\d][^,]*)`, 'giu');
  let last: RegExpExecArray | null = null;
  for (let m = re.exec(address); m; m = re.exec(address)) last = m;
  if (!last) return null;
  const place = last[2].replace(/\s+/g, ' ').trim();
  if (!/\p{L}{2,}/u.test(place)) return null;
  return { zip: last[1].replace(/\s+/g, ' '), place, davor: address.slice(0, last.index + (/^[\s,]/.test(last[0]) ? 1 : 0)) };
}

function ortHinten(address: string, form: PlzForm): { zip: string; place: string; staat: string | null; t: string[]; strIdx: number } | null {
  const t = teile(address);
  const re = new RegExp(`(?:^|\\s)(${form.muster})$`, 'iu');
  for (let i = t.length - 1; i >= 0; i--) {
    const m = re.exec(t[i]);
    if (!m) continue;
    let vor = t[i].slice(0, m.index).trim();
    let j = i - 1;
    let staat: string | null = null;
    if (form.staat) {
      const s = /(?:^|\s)([A-Z]{2})$/.exec(vor);
      if (s) {
        staat = s[1];
        vor = vor.slice(0, s.index).trim();
      } else if (!vor && j >= 0 && /^[A-Z]{2}$/.test(t[j])) {
        staat = t[j];
        j--;
      } else {
        // ausgeschrieben („Springfield, Illinois 62704“, „…, Illinois, 62704“): zwischen Ort und PLZ, wenn davor ein Ort ohne
        // Ziffern und davor die Straße mit Nummer steht (sonst ist es der Ort: „123 Main St, Springfield 62704“)
        const kandidat = vor || t[j] || '';
        const ortIdx = vor ? j : j - 1;
        if (kandidat && !/\d/.test(kandidat) && ortIdx >= 1 && !/\d/.test(t[ortIdx]) && /\d/.test(t[ortIdx - 1])) {
          staat = kandidat;
          if (vor) vor = '';
          else j--;
        }
      }
    }
    const place = vor || t[j] || '';
    if (!/\p{L}{2,}/u.test(place)) return null;
    return { zip: m[1].replace(/\s+/g, ' '), place, staat, t, strIdx: vor ? j : j - 1 };
  }
  return null;
}

/**
 * PLZ, Ort, Straße und Suchtext einer Adresse im Land des Betriebs (nicht DE/AT/CH). null = keine PLZ mit Ort in der
 * Adresse oder ein Land ohne bekannte PLZ-Form — dann wird kein Standort gesucht.
 */
export function fremdOrt(address: string, land: string): FremdOrt | null {
  const form = PLZ_FORM[land];
  if (!form) return null;
  const a = address.replace(/[\r\n]+/g, ', ');
  const vorn = form.stellung !== 'nach' ? ortVorn(a, form) : null;
  if (vorn) {
    const t = teile(vorn.davor);
    const strasse = strasseAus(t, t.length - 1, land);
    return fertig(land, vorn.zip, vorn.place, null, strasse, `${vorn.zip} ${vorn.place}`);
  }
  const hinten = form.stellung !== 'vor' ? ortHinten(a, form) : null;
  if (hinten) {
    const strasse = strasseAus(hinten.t, hinten.strIdx, land);
    const ort = `${hinten.place}, ${hinten.staat ? `${hinten.staat} ` : ''}${hinten.zip}`;
    return fertig(land, hinten.zip, hinten.place, hinten.staat, strasse, ort);
  }
  return null;
}

function fertig(land: string, zip: string, place: string, staat: string | null, strasse: string | null, ort: string): FremdOrt {
  return {
    land,
    zip,
    zipKey: plzSchluessel(land, zip),
    place,
    staat,
    strasse,
    hausnummer: strasse ? hausnummerFremd(strasse, land) : null,
    q: `${strasse ? `${strasse}, ` : ''}${ort}`,
  };
}

const ORT_KEYS = ['city', 'town', 'village', 'municipality', 'hamlet', 'suburb', 'city_district', 'locality'];

/** PLZ gleich — oder keine PLZ im Treffer und der Ort stimmt (wie hausGenau.ts trefferPasst). */
function plzOderOrt(hit: Treffer, ort: FremdOrt): boolean {
  const a = hit.address ?? {};
  if (a.postcode) return a.postcode.split(/[;,]/).some((p) => plzSchluessel(ort.land, p) === ort.zipKey);
  const want = ortSchluessel(ort.place);
  return ORT_KEYS.some((k) => {
    const have = ortSchluessel(a[k] ?? '');
    return have.length >= 3 && (` ${want} `.includes(` ${have} `) || ` ${have} `.includes(` ${want} `));
  });
}

/** Zweisprachige Namen („Rue de la Loi - Wetstraat“, „Via Roma - Romstraße“): jede Hälfte zählt für sich. */
const namensTeile = (v: string) => [v, ...v.split(/\s+[-–/]\s+/u)];

function strasseStimmt(hit: Treffer, want: string, sprachen: readonly string[]): boolean {
  const a = hit.address ?? {};
  const voll = (keys: readonly string[]) => keys.map((k) => a[k]).filter((v): v is string => typeof v === 'string' && !!v.trim());
  const strassen = voll(STRASSEN_KEYS);
  const namen = strassen.length ? strassen : voll(ORTSTEIL_KEYS);
  return namen.flatMap(namensTeile).some((v) => strassenSchluesselFremd(v, sprachen) === want);
}

/**
 * Standort fürs Objekt aus einer Nominatim-Antwort (format=jsonv2, addressdetails=1): nur hausgenau und eindeutig (wie
 * hausGenau.ts hausgenauerPunkt), sonst null.
 */
export function fremdPunkt(list: unknown, ort: FremdOrt): HausPunkt | null {
  if (!ort.hausnummer || !ort.strasse) return null;
  const sprachen = LAND_SPRACHEN[ort.land] ?? [];
  const name = strassenNameFremd(ort.strasse, ort.land);
  const want = name ? strassenSchluesselFremd(name, sprachen) : '';
  if (want.length < 3) return null;
  const haus = (Array.isArray(list) ? (list as Treffer[]) : []).filter(
    (h) => h && trefferPunkt(h) && plzOderOrt(h, ort) && strasseStimmt(h, want, sprachen) && trefferNummern(h.address?.house_number).includes(ort.hausnummer!),
  );
  if (!haus.length) return null;
  for (let i = 0; i < haus.length; i++)
    for (let j = i + 1; j < haus.length; j++) if (abstandM(trefferPunkt(haus[i])!, trefferPunkt(haus[j])!) > HAUS_RADIUS_M) return null;
  return trefferPunkt(haus[0]);
}
