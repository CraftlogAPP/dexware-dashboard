// Sprache, Zeitzone und Formate der öffentlichen Kunden-Seiten (/nachweis, /abmelden) — reine Rechnungen, ohne React.
//
// DEUTSCH BLEIBT ZEICHENGLEICH: Bei Sprache „de“ ruft jede Funktion genau die bisherigen Helfer auf (fmtDate/fmtTime/
// fmtDateTime, tagText, tagUeberschrift, zeitraumWahl, weatherLabel, gritLabel, quelleFuer, zonenHinweis) — unabhängig vom
// Land. Für Betriebe in DE/AT/CH (und ohne Land) bleiben Sprache UND Zeitzone wie bisher (Wien/Berlin/Zürich).
//
// Sprache (14: de, en, fr, it, nl, fi, sv, nb, da, pl, hu, cs, ro, bg): ?l=<code> in der Adresse erzwingt; sonst
// betrieb.sprache (ISO 639-1 vom Server: Berichtssprache, sonst Landessprache; „fr-CH“ → fr, „no“/„nn“ → nb; unbekannte
// Sprache → Englisch); sonst aus dem Land (DE/AT/CH/LI oder unbekannt → Deutsch, sonst Englisch).
// Zeitzone: betrieb.zone (IANA, wenn der Browser sie kennt); sonst aus dem Land (Tabelle unten); DE/AT/CH bzw. ohne Land wie
// bisher (nachweisZone); USA/Kanada/unbekanntes Land ohne Zone → UTC (ehrlich benannt statt einer geratenen Ortszeit).
// Englisch: Datums-/Uhrzeitform nach dem Land des Betriebs (wie die App im Nachweis: en-US/en-CA/en-GB/en-IE …, sonst
// en-GB), Maße imperial nur für Betriebe in den USA (°F, in, mph). Außerhalb der MEZ-Zonen steht das Zonen-Kürzel an jeder
// Uhrzeit (EST, EET, GMT …).
// Weitere Sprachen: Gebietsschema <sprache>-<LAND> des Betriebs, wenn Intl es kennt (fr-CH, fr-BE, fr-CA, nl-BE, sv-FI,
// it-CH …), sonst das übliche der Sprache (fr-FR, nb-NO, …); immer 24-Stunden-Uhr und metrisch. Zonen-Kürzel wie Englisch
// (außerhalb der MEZ-Zonen an jeder Uhrzeit) — als Buchstaben-Kürzel, wenn die Sprache eines kennt (CET, EET), sonst „UTC+2“.
// Getestet in tests/kunden-sprache.test.mjs (Deutsch) und tests/kunden-sprachen.test.mjs (Englisch unverändert, 12 weitere).

import { fmtDate, fmtDateTime, fmtTime } from '../lib/format';
import { gritLabel, quelleFuer, weatherLabel } from '../winterdex/labels';
import { streuMengeText } from '../winterdex/streuUS';
import { NACHWEIS_TZ, nachweisZone, utcVersatzMin, zonenHinweis } from '../winterdex/nachweisZeit';
import type { OperationAction, WeatherSnapshot } from '../winterdex/types';
import { anbieterAus, ANBIETER_REIHE, auslandTeile, nurOpenMeteo, type WetterAnbieter } from '../winterdex/wetterQuelle';
import {
  KUNDEN_TEXTE,
  SPRACHEN,
  WETTER_VERMERKE,
  kundenText,
  kundenTextNebenZahl,
  type Sprache,
  type TextSchluessel,
  type WeitereSprache,
  type WetterVermerke,
} from './kundenTexte';
import { tagIn, tagText, tagUeberschrift, zeitraumWahl, type GpsStand, type ZeitraumWahl } from './nachweisDaten';

export type { Sprache } from './kundenTexte';

/** Länder mit deutschsprachigem Nachweis, wenn der Betrieb keine Sprache nennt. */
const DEUTSCH_LAENDER = new Set(['DE', 'AT', 'CH', 'LI']);

/** Zeitzone je Land, wenn der Betrieb keine nennt (Länder mit einer Zeitzone). USA/Kanada fehlen bewusst → UTC. */
export const LAND_ZONE: Readonly<Record<string, string>> = {
  DE: 'Europe/Berlin',
  AT: 'Europe/Vienna',
  CH: 'Europe/Zurich',
  LI: 'Europe/Vaduz',
  FI: 'Europe/Helsinki',
  SE: 'Europe/Stockholm',
  NO: 'Europe/Oslo',
  DK: 'Europe/Copenhagen',
  PL: 'Europe/Warsaw',
  HU: 'Europe/Budapest',
  CZ: 'Europe/Prague',
  RO: 'Europe/Bucharest',
  BG: 'Europe/Sofia',
  IT: 'Europe/Rome',
  FR: 'Europe/Paris',
  BE: 'Europe/Brussels',
  LU: 'Europe/Luxembourg',
  GB: 'Europe/London',
  IE: 'Europe/Dublin',
  EE: 'Europe/Tallinn',
  LV: 'Europe/Riga',
  LT: 'Europe/Vilnius',
  NL: 'Europe/Amsterdam',
  HR: 'Europe/Zagreb',
  SI: 'Europe/Ljubljana',
  SK: 'Europe/Bratislava',
  IS: 'Atlantic/Reykjavik',
};

/** Zonen mit MEZ/MESZ wie bisher — dort ohne Zonen-Kürzel an den Uhrzeiten (der Fuß nennt die Zone). */
export const MEZ_ZONEN: ReadonlySet<string> = new Set(['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Vaduz']);

/** Englische Ländernamen (wie die App, typen.landName.*) für „All times in local time, Finland (…)“. */
const LAND_NAME_EN: Readonly<Record<string, string>> = {
  DE: 'Germany', AT: 'Austria', CH: 'Switzerland', LI: 'Liechtenstein', BE: 'Belgium', BG: 'Bulgaria', CA: 'Canada',
  CZ: 'Czechia', DK: 'Denmark', EE: 'Estonia', FI: 'Finland', FR: 'France', GB: 'United Kingdom', HR: 'Croatia',
  HU: 'Hungary', IE: 'Ireland', IS: 'Iceland', IT: 'Italy', LT: 'Lithuania', LU: 'Luxembourg', LV: 'Latvia',
  NL: 'Netherlands', NO: 'Norway', PL: 'Poland', RO: 'Romania', SE: 'Sweden', SI: 'Slovenia', SK: 'Slovakia', US: 'United States',
};

/** Englisch-Varianten mit eigenen Formaten (wie die App, i18n/format.ts EN_REGIONEN); andere Länder → britisches Englisch. */
const EN_REGIONEN = new Set(['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'ZA', 'IN', 'SG']);

const landVon = (land: unknown): string | null => (typeof land === 'string' && /^[A-Za-z]{2}$/.test(land.trim()) ? land.trim().toUpperCase() : null);

/** Sprache aus einem Sprach-Code („fr“, „FR“, „fr-CH“, „pl_PL“; „no“/„nn“ → Norwegisch Bokmål) — null, wenn keine der 14. */
export function spracheAusCode(code: unknown): Sprache | null {
  if (typeof code !== 'string') return null;
  const haupt = code.trim().toLowerCase().split(/[-_]/)[0];
  const s = haupt === 'no' || haupt === 'nn' ? 'nb' : haupt;
  return (SPRACHEN as readonly string[]).includes(s) ? (s as Sprache) : null;
}

/** „?l=<code>“ (eine der 14 Sprachen) aus dem Adress-Teil hinter „?“ — null, wenn nicht (gültig) angegeben. */
export function spracheAusLink(search: string | null | undefined): Sprache | null {
  try {
    return spracheAusCode(new URLSearchParams(search ?? '').get('l'));
  } catch {
    return null;
  }
}

/** Sprache der Nachweis-Seite: Link (?l=) → Berichtssprache des Betriebs (unbekannt → Englisch) → Land des Betriebs → Deutsch. */
export function kundenSprache(betrieb: { sprache?: unknown; land?: unknown } | null | undefined, search?: string | null): Sprache {
  const perLink = spracheAusLink(search);
  if (perLink) return perLink;
  const s = typeof betrieb?.sprache === 'string' ? betrieb.sprache.trim() : '';
  if (s) return spracheAusCode(s) ?? 'en';
  const land = landVon(betrieb?.land);
  return !land || DEUTSCH_LAENDER.has(land) ? 'de' : 'en';
}

/** Kennt der Browser diese IANA-Zeitzone? */
export function zoneGueltig(zone: unknown): zone is string {
  if (typeof zone !== 'string' || !/^[A-Za-z][A-Za-z0-9_+\-/]{1,63}$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/**
 * Zeitzone des Betriebs für Uhrzeiten und Kalendertage: betrieb.zone (gültig) → Land (Tabelle) → wie bisher.
 * DE/AT/CH und ohne Land: genau nachweisZone (Wien/Berlin/Zürich, sonst Wien) — auch wenn der Server eine MEZ-Zone mitschickt
 * (z. B. „Europe/Vienna“ für einen Betrieb in DE): der deutsche Hinweis nennt dann weiter dieselbe Zone wie bisher.
 * Anderes Land ohne Eintrag → UTC.
 */
export function kundenZone(betrieb: { zone?: unknown; land?: unknown } | null | undefined): string {
  const roh = betrieb?.land;
  const ohneLand = roh === undefined || roh === null || roh === '';
  const bisher = ohneLand || (typeof roh === 'string' && roh in NACHWEIS_TZ);
  const zone = betrieb?.zone;
  if (zoneGueltig(zone) && !(bisher && MEZ_ZONEN.has(zone))) return zone;
  if (ohneLand) return nachweisZone(undefined);
  if (typeof roh === 'string' && roh in NACHWEIS_TZ) return nachweisZone(roh);
  const land = landVon(roh);
  if (!land) return nachweisZone(undefined);
  return LAND_ZONE[land] ?? 'UTC';
}

/** Übliches Gebietsschema je Sprache, wenn Intl <sprache>-<LAND> des Betriebs nicht kennt (oder kein Land da ist). */
const SPRACH_GEBIET: Readonly<Record<WeitereSprache, string>> = {
  fr: 'fr-FR',
  it: 'it-IT',
  nl: 'nl-NL',
  fi: 'fi-FI',
  sv: 'sv-SE',
  nb: 'nb-NO',
  da: 'da-DK',
  pl: 'pl-PL',
  hu: 'hu-HU',
  cs: 'cs-CZ',
  ro: 'ro-RO',
  bg: 'bg-BG',
};

/** Kennt Intl dieses Gebietsschema selbst (fr-CH ja; fr-AT nein — dafür hätte es nur „fr“)? */
function intlKennt(tag: string): boolean {
  try {
    return new Intl.DateTimeFormat(tag).resolvedOptions().locale === tag;
  } catch {
    return false;
  }
}

/**
 * Gebietsschema für Intl: Deutsch immer de-DE (wie bisher); Englisch nach Land des Betriebs, ohne Land nach der Zone;
 * weitere Sprachen <sprache>-<LAND>, wenn Intl es kennt, sonst das übliche der Sprache (SPRACH_GEBIET).
 */
export function kundenLocale(sprache: Sprache, land: unknown, zone: string): string {
  if (sprache === 'de') return 'de-DE';
  const l = landVon(land);
  if (sprache === 'en') {
    if (l) return EN_REGIONEN.has(l) ? `en-${l}` : 'en-GB';
    return zone.startsWith('America/') ? 'en-US' : 'en-GB';
  }
  return l && intlKennt(`${sprache}-${l}`) ? `${sprache}-${l}` : SPRACH_GEBIET[sprache];
}

// ---------------------------------------------------------------------------------------------------- Wetter-Quellen
const CC = 'CC BY 4.0';
/** Quellenvermerke auf Englisch — Wortlaut wie die App (WinterDex mobile/src/i18n/en/wetter.ts). Weitere Sprachen: texte/<code>.ts. */
const VERMERK_EN: WetterVermerke = {
  geosphere: `Data source: GeoSphere Austria – data.hub.geosphere.at (${CC})`,
  dwd: `Data basis: Deutscher Wetterdienst, own calculations (${CC})`,
  meteoschweiz: `Source: MeteoSwiss (${CC})`,
  'open-meteo': `Weather data: Open-Meteo.com (${CC})`,
  nichtBeteiligt: 'Evaluated by WinterDex; the organisations named are not involved.',
};
/** … für einen Betrieb in den USA amerikanisch (Wortliste der App; tests/i18n-en-varianten.test.mjs [6]) */
const VERMERK_EN_US: WetterVermerke = { ...VERMERK_EN, nichtBeteiligt: 'Evaluated by WinterDex; the organizations named are not involved.' };

/** Quellen-Zeile im Fuß (alle Sprachen außer Deutsch, das quelleFuer aus labels.ts nutzt). */
function quelleText(vermerk: WetterVermerke, ws: readonly unknown[]): string {
  if (nurOpenMeteo(ws)) return vermerk['open-meteo'];
  const da = new Set<WetterAnbieter>();
  const extra: string[] = [];
  for (const w of ws) {
    if (!w || typeof w !== 'object') continue;
    const aus = auslandTeile(w); // Wert von außerhalb DE/AT/CH (18.12.2026)
    if (aus) {
      const dwd = aus.modell ? vermerk.dwd.replace('Deutscher Wetterdienst', `Deutscher Wetterdienst (${aus.modell})`) : vermerk.dwd;
      for (const x of [...aus.anbieter.map((a) => (a === 'dwd' ? dwd : vermerk[a])), ...aus.weitere]) if (!extra.includes(x)) extra.push(x);
      continue;
    }
    const qt = (w as { quelle_text?: unknown }).quelle_text;
    const sv = typeof qt === 'string' ? qt.replace(/\s+/g, ' ').trim() : '';
    if (sv && sv.length <= 300) {
      if (!extra.includes(sv)) extra.push(sv); // Vermerk des Servers: unverändert (fester Wortlaut der Quelle)
    } else for (const a of anbieterAus((w as { source?: unknown }).source)) da.add(a);
  }
  const fest = ANBIETER_REIHE.filter((a) => da.has(a)).map((a) => vermerk[a]);
  return `${[...fest, ...extra.filter((e) => !fest.includes(e))].join(' · ')}. ${vermerk.nichtBeteiligt}`;
}

const runde = (x: number, stellen: number) => Math.round(x * 10 ** stellen) / 10 ** stellen;

/** Gibt es diesen Schlüssel (zusammengesetzt, z. B. „streumittel.Salz“)? */
const hatText = (k: string): k is TextSchluessel => Object.prototype.hasOwnProperty.call(KUNDEN_TEXTE.de, k);

// ---------------------------------------------------------------------------------------------------- Format
export interface KundenFormat {
  sprache: Sprache;
  zone: string;
  locale: string;
  imperial: boolean;
  /** Text aus der Tabelle (mit werte.n in der Mehrzahl-Form dieser Zahl) */
  t: (schluessel: TextSchluessel, werte?: Readonly<Record<string, string | number>>) => string;
  /** Text neben einer Zahl, die selbst nicht im Text steht (Kennzahl „22“ + „zlecenia“) — Mehrzahl-Form nach dieser Zahl */
  tNebenZahl: (schluessel: TextSchluessel, zahl: number, werte?: Readonly<Record<string, string | number>>) => string;
  /** Datum eines Zeitpunkts („02.12.2026“ / „2 Dec 2026“) */
  datum: (iso: string) => string;
  /** Datum + Uhrzeit („02.12.2026, 05:10 Uhr“ / „2 Dec 2026, 05:10 EET“) */
  datumZeit: (iso: string) => string;
  /** Kalendertag JJJJ-MM-TT als Text („01.10.2026“ / „1 Oct 2026“) */
  tag: (tag: string) => string;
  /** Überschrift eines Tages („Mittwoch, 02.12.2026“ / „Wednesday, 2 December 2026“) */
  tagUeberschrift: (tag: string) => string;
  /** Uhrzeit von–bis eines Einsatzes („05:10–05:34 Uhr“ / „5:10 AM–5:34 AM EST“) */
  spanne: (beginn: string, ende?: string | null) => string;
  /** Kennzahl „letzter Einsatz“ („02.12., 11:40 Uhr“ / „2 Dec, 11:40“) */
  letzter: (iso: string) => string;
  /** Hinweis „Alle Uhrzeiten in Ortszeit …“ */
  zonenHinweis: (land: unknown, zeitpunkte: readonly number[]) => string;
  massnahme: (a: OperationAction) => string;
  gps: (g: GpsStand) => string;
  streumittel: (material: string, menge: string | null) => string;
  wetter: (w: WeatherSnapshot | null | undefined) => string;
  quelle: (ws: readonly unknown[]) => string;
  zeitraumWahl: (heute: string) => ZeitraumWahl[];
}

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function dtf(locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const k = `${locale}|${JSON.stringify(o)}`;
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(locale, o);
    fmtCache.set(k, f);
  }
  return f;
}

/** Zonen-Kürzel zu einem Zeitpunkt („EST“, „EET“, „GMT“) — leer in den MEZ-Zonen (wie bisher ohne Kürzel). */
export function zonenKuerzel(zone: string, locale: string, ms: number): string {
  if (MEZ_ZONEN.has(zone) || !Number.isFinite(ms)) return '';
  try {
    return dtf(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

/** Abstand zu UTC als Text („UTC+2“, „UTC−3:30“) — leer, wenn nicht bestimmbar. */
function utcText(zone: string, ms: number): string {
  const min = utcVersatzMin(zone, ms);
  if (!Number.isFinite(min)) return '';
  const h = Math.trunc(Math.abs(min) / 60);
  const m = Math.abs(min) % 60;
  return `UTC${min < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** Buchstaben-Kürzel einer Zone („EET“; weitere Sprachen auch „SEČ“) — nicht „GMT+2“, „UTC+2“ oder „Гринуич+2“. */
const istKuerzel = (k: string, en: boolean) => (en ? /^[A-Z]{2,5}$/.test(k) : /^\p{Lu}{2,5}$/u.test(k));

/** Zonen-Angabe im Hinweis („EET = UTC+2“, ohne Buchstaben-Kürzel der Sprache nur „UTC+2“) — alle Sprachen außer Deutsch. */
function versatzText(zone: string, locale: string, ms: number, en: boolean): string {
  const utc = utcText(zone, ms);
  if (!utc) return '';
  let kurz = '';
  try {
    kurz = dtf(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(new Date(ms)).find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    /* ohne Kürzel */
  }
  return istKuerzel(kurz, en) && kurz !== 'UTC' ? `${kurz} = ${utc}` : utc;
}

/** Formate und Texte einer Seite. Deutsch = bisherige Helfer, unverändert; Englisch wie seit der Zweisprachigkeit. */
export function kundenFormat(sprache: Sprache, land: unknown, zone: string): KundenFormat {
  const en = sprache === 'en';
  // Betrieb in den USA: Englisch amerikanisch (Schreibweise wie die App, Datum über das Gebiet en-US) und Fuß/Meilen
  const usa = en && landVon(land) === 'US';
  const t = (s: TextSchluessel, w?: Readonly<Record<string, string | number>>) => kundenText(sprache, s, w, usa);
  const tNebenZahl = (s: TextSchluessel, n: number, w?: Readonly<Record<string, string | number>>) => kundenTextNebenZahl(sprache, s, n, w, usa);
  const locale = kundenLocale(sprache, land, zone);
  const imperial = usa;
  const kuerzel = (iso: string) => {
    const ms = Date.parse(iso);
    let k = zonenKuerzel(zone, locale, ms);
    // weitere Sprachen: Buchstaben-Kürzel (CET, EET, SEČ) oder „UTC+2“ statt „GMT+2“ / „Гринуич+2“
    if (k && !en && sprache !== 'de' && !istKuerzel(k, false)) k = utcText(zone, ms) || k;
    return k ? ` ${k}` : '';
  };
  const massnahme = (a: OperationAction) => {
    const k = `massnahme.${a}`;
    return hatText(k) ? t(k) : a;
  };
  const gps = (g: GpsStand) => {
    const k = `gps.${g}`;
    return hatText(k) ? t(k) : g;
  };

  if (sprache === 'de') {
    return {
      sprache,
      zone,
      locale,
      imperial: false,
      t,
      tNebenZahl,
      datum: (iso) => fmtDate(iso, zone),
      datumZeit: (iso) => `${fmtDateTime(iso, zone)}${kuerzel(iso)}`,
      tag: tagText,
      tagUeberschrift,
      spanne: (beginn, ende) =>
        // wie bisher: über Mitternacht das Ende mit Datum (sonst „23:50–00:20“ wie rückwärts)
        `${fmtTime(beginn, zone).replace(' Uhr', '')}${
          ende ? `–${fmtDate(ende, zone) !== fmtDate(beginn, zone) ? `${fmtDate(ende, zone)}, ` : ''}${fmtTime(ende, zone)}` : ' Uhr'
        }${kuerzel(ende ?? beginn)}`,
      letzter: (iso) => `${fmtDate(iso, zone).slice(0, 6)}, ${fmtTime(iso, zone)}${kuerzel(iso)}`,
      zonenHinweis: (l, zeitpunkte) => (zone === 'UTC' ? t('zeit.alleUtc') : zonenHinweis(zone, typeof l === 'string' ? l : null, zeitpunkte)),
      massnahme,
      gps,
      streumittel: gritLabel,
      wetter: weatherLabel,
      quelle: (ws) => quelleFuer(ws),
      zeitraumWahl,
    };
  }

  const zahl = (n: number, stellen = 1) => new Intl.NumberFormat(locale, { maximumFractionDigits: stellen }).format(n);
  const datum = (iso: string) => dtf(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone }).format(new Date(iso));
  // Englisch: 12-Stunden-Länder „5:10 AM“, sonst „05:10“; weitere Sprachen immer 24 Stunden („05:10“, „05.10“, „05 h 10“)
  const zwoelf = en && /^h1[12]$/.test(dtf(locale, { hour: 'numeric', timeZone: 'UTC' }).resolvedOptions().hourCycle ?? '');
  const uhr: Intl.DateTimeFormatOptions = en ? { hour: zwoelf ? 'numeric' : '2-digit', minute: '2-digit' } : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  const zeit = (iso: string) => dtf(locale, { ...uhr, timeZone: zone }).format(new Date(iso));
  const kalender = (tag: string, o: Intl.DateTimeFormatOptions) => {
    const x = tag.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return x ? dtf(locale, { ...o, timeZone: 'UTC' }).format(new Date(Date.UTC(+x[1], +x[2] - 1, +x[3], 12))) : tag;
  };
  // Überschriften/Monats-Knöpfe beginnen groß („Mercredi 2 décembre 2026“, „Grudzień 2026“) — Englisch ist es schon
  const gross = (s: string) => (en ? s : s.charAt(0).toLocaleUpperCase(locale) + s.slice(1));
  const monat = (y: number, m: number) =>
    gross(dtf(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15, 12))));
  const landName = (l: unknown) => {
    const x = landVon(l);
    if (!x || !LAND_NAME_EN[x]) return null;
    if (en) return LAND_NAME_EN[x];
    try {
      return new Intl.DisplayNames([locale], { type: 'region' }).of(x) ?? null; // „Finlande“, „Suomi“, „Финландия“
    } catch {
      return null;
    }
  };
  const vermerk = sprache === 'en' ? (usa ? VERMERK_EN_US : VERMERK_EN) : WETTER_VERMERKE[sprache];
  return {
    sprache,
    zone,
    locale,
    imperial,
    t,
    tNebenZahl,
    datum,
    datumZeit: (iso) => `${datum(iso)}, ${zeit(iso)}${kuerzel(iso)}`,
    tag: (tag) => kalender(tag, { day: 'numeric', month: 'short', year: 'numeric' }),
    tagUeberschrift: (tag) => gross(kalender(tag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })),
    spanne: (beginn, ende) =>
      `${zeit(beginn)}${ende ? `–${tagIn(ende, zone) !== tagIn(beginn, zone) ? `${datum(ende)}, ` : ''}${zeit(ende)}` : ''}${kuerzel(ende ?? beginn)}`,
    letzter: (iso) => `${dtf(locale, { day: 'numeric', month: 'short', timeZone: zone }).format(new Date(iso))}, ${zeit(iso)}${kuerzel(iso)}`,
    zonenHinweis: (l, zeitpunkte) => {
      if (zone === 'UTC') return t('zeit.alleUtc');
      const name = landName(l);
      const versatz = [...new Set(zeitpunkte.filter(Number.isFinite).map((ms) => versatzText(zone, locale, ms, en)))].filter(Boolean);
      return t('zeit.alleOrtszeit', { land: name ? `, ${name}` : '', zone, versatz: versatz.length ? `, ${versatz.join(' / ')}` : '' });
    },
    massnahme,
    gps,
    streumittel: (material, menge) => {
      if (!material) return '—';
      const k = `streumittel.${material}`;
      const name = hatText(k) ? t(k) : material; // freie Eingabe: unverändert
      return menge ? `${name} (${streuMengeText(menge, imperial, (x) => zahl(x, 2))})` : name; // USA: lb/gal
    },
    wetter: (w) => {
      if (!w) return '—';
      const teile: string[] = [];
      if (typeof w.temp_c === 'number') teile.push(imperial ? `${zahl(runde((w.temp_c * 9) / 5 + 32, 1))} °F` : `${zahl(w.temp_c)} °C`);
      if (typeof w.snowfall_cm === 'number' && w.snowfall_cm > 0) {
        teile.push(t('wetter.schneefall', { wert: imperial ? `${zahl(runde(w.snowfall_cm / 2.54, 1))} in` : `${zahl(w.snowfall_cm)} cm` }));
      } else if (typeof w.precip_mm === 'number' && w.precip_mm > 0) {
        teile.push(t('wetter.niederschlag', { wert: imperial ? `${zahl(runde(w.precip_mm / 25.4, 2), 2)} in` : `${zahl(w.precip_mm)} mm` }));
      }
      if (typeof w.wind_kmh === 'number' && w.wind_kmh >= 20) {
        teile.push(t('wetter.wind', { wert: imperial ? `${zahl(Math.round(w.wind_kmh / 1.609344), 0)} mph` : `${zahl(w.wind_kmh)} km/h` }));
      }
      return teile.length ? teile.join(' · ') : '—';
    },
    quelle: (ws) => quelleText(vermerk, Array.isArray(ws) ? ws : [ws]),
    zeitraumWahl: (heute) => {
      const [y, m] = heute.split('-').map(Number);
      const sy = m >= 10 ? y : y - 1;
      const vm = m === 1 ? 12 : m - 1;
      const vy = m === 1 ? y - 1 : y;
      return zeitraumWahl(heute).map((w) => ({
        ...w,
        label:
          w.id === 'saison'
            ? t('zeitraum.saison', { saison: `${sy}/${String((sy + 1) % 100).padStart(2, '0')}` })
            : w.id === 'monat'
              ? monat(y, m)
              : w.id === 'vormonat'
                ? monat(vy, vm)
                : t('zeitraum.eigen'),
      }));
    },
  };
}
