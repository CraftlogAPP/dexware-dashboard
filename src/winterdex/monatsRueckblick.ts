// Monatsrückblick „Dein November mit WinterDex“ (Alex 02.12.2026: „eher Monatsrückblick“ statt nur Saison). Reine Rechnung
// und das teilbare Bild als SVG-Text — Zeichen für Zeichen GLEICH in der App (mobile/src/lib/monatsRueckblick.ts) und im
// Dashboard (src/winterdex/monatsRueckblick.ts); scripts/test-rueckblick.js vergleicht beide Dateien und rechnet mit beiden.
// Keine Importe: läuft in React Native, im Browser und in Node.
// Mehrsprachigkeit (16.12.2026): alle sichtbaren Wörter stehen in der Text-Tabelle (RbTexte, Abschnitt „Texte“), Standard
// Deutsch wie bisher; die App setzt andere Sprachen über setzeMonatsRueckblickTexte (src/i18n/kopien/monatsRueckblick.ts).
//
// Regeln (verbindlich):
//  - Monatsgrenzen in der Zeit des Betriebs (Wien = Berlin = Zürich), nie in der Zeitzone des Geräts und nie über
//    toISOString().slice(0, 10): ein Einsatz am 1.12. um 00:30 gehört zum Dezember (wie monthly-report, prevMonthBerlin).
//  - Einsätze = nicht stornierte Objekt-Einsätze + nicht stornierte Strecken-Fahrten (beides ist ein Nachweis).
//  - Im Bild NUR Betriebszahlen: keine Namen, keine Adressen, keine Objektnamen, kein GPS (Datenschutz). Dezent das
//    WinterDex-Zeichen und „winterdex.dexware.app“ (Werbung ohne Anzeigen).
//  - Leerer Monat → kein Bild (die Seiten zeigen dann einen ruhigen Satz).
//  - Streumenge (Alex 03.12.2026): grit_amount ist freier Text — gelesen mit DENSELBEN Regeln wie der Monatsbericht im
//    Dashboard (src/winterdex/streumenge.ts). Nur nicht stornierte Einsätze/Fahrten mit „gestreut“ (gritted,
//    cleared_gritted). Im Bild nur kg (ab 1.000 kg als t) und getrennt Liter; g/m² nie summiert; nicht Lesbares nur
//    gezählt, nie geraten. Keine lesbare Menge → keine Zeile (nie „0 kg“).

export const RB_ZONE = 'Europe/Vienna';
export const RB_BREITE = 1080;
export const RB_HOEHE = 1350;
export const RB_ADRESSE = 'winterdex.dexware.app';

/** Objekt-Einsatz (Spalten wie in der Datenbank, Tabelle operation) */
export interface RbEinsatz {
  started_at: string;
  action?: string | null;
  grit_material?: string | null;
  /** Menge als freier Text („12,5 kg“, „ca. 10 kg“, „30 l“, „20 g/m²“) */
  grit_amount?: string | null;
  canceled?: boolean | null;
  property_id?: string | null;
}
/** Strecken-Fahrt (Tabelle route_run) — Länge vom Server (track_length_m) */
export interface RbFahrt {
  started_at: string;
  action?: string | null;
  grit_material?: string | null;
  grit_amount?: string | null;
  canceled?: boolean | null;
  track_length_m?: number | null;
}
/** Kalendermonat, m = 1–12 */
export interface RbMonat {
  j: number;
  m: number;
}

export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']; // i18n-ok: deutscher Standard der Kopie-Datei

// ------------------------------------------------------------------------------------------------ Zeit des Betriebs

const formate = new Map<string, Intl.DateTimeFormat | null>();
/** Jahr, Monat, Tag, Stunde, Minute in der Zone (Uhr des Geräts nur, wenn die Zone unbekannt ist). */
export function rbTeile(ms: number, tz: string = RB_ZONE): { j: number; m: number; t: number; h: number; min: number } {
  let f = formate.get(tz);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('de-DE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    } catch {
      f = null;
    }
    formate.set(tz, f);
  }
  if (f) {
    // „02.12.2026, 07:45“ (gleiches Muster wie heuteNacht.ts ortsTeile — auf den Geräten erprobt)
    const r = /(\d{1,2})\.(\d{1,2})\.(\d{4})\D+(\d{1,2}):(\d{2})/.exec(f.format(new Date(ms)));
    if (r) return { j: Number(r[3]), m: Number(r[2]), t: Number(r[1]), h: Number(r[4]) % 24, min: Number(r[5]) };
  }
  const d = new Date(ms);
  return { j: d.getFullYear(), m: d.getMonth() + 1, t: d.getDate(), h: d.getHours(), min: d.getMinutes() };
}

/** Mitternacht am Tag j-m-t in der Zone als Zeitpunkt (ms) — auch an Tagen der Zeitumstellung richtig. */
export function ortsMitternacht(j: number, m: number, t: number, tz: string = RB_ZONE): number {
  const ziel = Date.UTC(j, m - 1, t);
  let ms = ziel;
  // zweimal angleichen: der Versatz am geschätzten Zeitpunkt kann sich durch die Umstellung noch ändern
  for (let i = 0; i < 3; i++) {
    const p = rbTeile(ms, tz);
    const gezeigt = Date.UTC(p.j, p.m - 1, p.t, p.h, p.min);
    const diff = gezeigt - ziel;
    if (diff === 0) break;
    ms -= diff;
  }
  return ms;
}

/** Monat, in dem der Zeitpunkt in der Zone liegt */
export function monatVon(ms: number, tz: string = RB_ZONE): RbMonat {
  const p = rbTeile(ms, tz);
  return { j: p.j, m: p.m };
}
/** n Monate weiter (negativ = zurück) */
export function monatPlus(mo: RbMonat, n: number): RbMonat {
  const i = mo.j * 12 + (mo.m - 1) + n;
  return { j: Math.floor(i / 12), m: (i % 12 + 12) % 12 + 1 };
}
export const monatGleich = (a: RbMonat, b: RbMonat): boolean => a.j === b.j && a.m === b.m;
/** „2026-11“ — Schlüssel für Speicher und Dateinamen (aus den Zahlen, nie aus toISOString) */
export const monatSchluessel = (mo: RbMonat): string => `${mo.j}-${String(mo.m).padStart(2, '0')}`;
export const monatsName = (mo: RbMonat): string => TEXTE.monate[mo.m - 1] ?? '';

/** Grenzen [von, bis) des Monats als Zeitpunkte (ms) — Mitternacht am 1. in der Zone des Betriebs */
export function monatsGrenzen(mo: RbMonat, tz: string = RB_ZONE): { von: number; bis: number } {
  const n = monatPlus(mo, 1);
  return { von: ortsMitternacht(mo.j, mo.m, 1, tz), bis: ortsMitternacht(n.j, n.m, 1, tz) };
}

/**
 * Wann die Karte „Dein November“ auf der Startseite steht: vom 1. bis zum 7. des Folgemonats (Zeit des Betriebs).
 * Liefert den Monat des Rückblicks, sonst null.
 */
export function rueckblickFaellig(jetzt: number, tz: string = RB_ZONE): RbMonat | null {
  const p = rbTeile(jetzt, tz);
  return p.t <= 7 ? monatPlus({ j: p.j, m: p.m }, -1) : null;
}

// ------------------------------------------------------------------------------------------------ Streumenge lesen
// Kleine Kopie der Lese-Logik aus dem Dashboard (src/winterdex/streumenge.ts: EINHEITEN, leseZahl, leseStreumenge) —
// gleiche Regeln wie streumenge.ts. Diese Datei darf keine Importe haben; tests/morgen-rueckblick.test.mjs (Dashboard)
// und scripts/test-rueckblick.js (App, mit Dashboard-Pfad) prüfen beide Leser mit denselben Beispielen.

export type RbStreuEinheit = 'kg' | 'l' | 'g/m²';

/** Einheiten-Schreibweisen → Einheit + Faktor (alles klein, Punkt am Ende entfernt) */
const RB_EINHEITEN: Record<string, [RbStreuEinheit, number]> = {
  kg: ['kg', 1],
  kilo: ['kg', 1],
  kilos: ['kg', 1],
  kilogramm: ['kg', 1],
  t: ['kg', 1000],
  to: ['kg', 1000],
  tonne: ['kg', 1000],
  tonnen: ['kg', 1000],
  g: ['kg', 0.001],
  gramm: ['kg', 0.001],
  l: ['l', 1],
  ltr: ['l', 1],
  liter: ['l', 1],
  ml: ['l', 0.001],
  'g/m²': ['g/m²', 1],
  'g/m2': ['g/m²', 1],
  'g/qm': ['g/m²', 1],
  'g/m^2': ['g/m²', 1],
  'gr/m²': ['g/m²', 1],
  'gr/m2': ['g/m²', 1],
};

/** Zahl deutsch oder versehentlich englisch: „12,5“ · „1.500“ · „1.500,5“ · „12.5“ · „0.125“; sonst null */
export function rbLeseZahl(s: string): number | null {
  const t = s.trim();
  let n: number;
  if (/^\d+(,\d+)?$/.test(t)) n = Number(t.replace(',', '.'));
  else if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) n = Number(t.replace(/\./g, '').replace(',', '.'));
  else if (/^\d+\.\d{1,2}$/.test(t)) n = Number(t); // „12.5“: Punkt als Komma (1–2 Stellen danach)
  else if (/^0\.\d+$/.test(t)) n = Number(t); // „0.125“
  else return null;
  return Number.isFinite(n) ? n : null;
}

/** „12,5 kg“ → { menge: 12.5, einheit: 'kg' }; leer oder nicht eindeutig lesbar → null */
export function rbLeseStreumenge(text: string | null | undefined): { menge: number; einheit: RbStreuEinheit } | null {
  if (typeof text !== 'string') return null;
  let t = text.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  // „ca.“, „circa“, „etwa“, „~“, „rund“ vorne erlaubt
  t = t.replace(/^(ca\.?|circa|etwa|rund|ungefähr|~)\s*/i, '');
  const m = /^(\d[\d.,]*)\s*([a-zA-Zäöü²^/0-9.]+)$/.exec(t);
  if (!m) return null;
  const zahl = rbLeseZahl(m[1]);
  if (zahl === null || zahl < 0) return null;
  const e = RB_EINHEITEN[m[2].toLowerCase().replace(/\.$/, '')];
  if (!e) return null;
  return { menge: Math.round(zahl * e[1] * 1000) / 1000, einheit: e[0] };
}

// ------------------------------------------------------------------------------------------------ Rechnung

export interface Rueckblick {
  monat: RbMonat;
  /** Objekt-Einsätze + Strecken-Fahrten (ohne Stornos) */
  einsaetze: number;
  fahrten: number;
  /** verschiedene Objekte mit Einsatz */
  objekte: number;
  /** gefahrene Strecken-Kilometer (Server-Länge der Fahrten) */
  km: number;
  /** Nächte mit Einsatz (Beginn 20:00–05:59; eine Nacht zählt einmal) */
  naechte: number;
  /** Tage mit Einsatz */
  tage: number;
  /** frühester Beginn am Morgen (00:00–11:59) als „03:12“, sonst null */
  fruehester: string | null;
  /** häufigste Maßnahme mit Anteil in Prozent */
  massnahme: { action: string; prozent: number } | null;
  /** häufigstes Streumittel (nur bei gestreut), z. B. „Splitt“ */
  streumittel: string | null;
  /**
   * Gestreute Menge (nur gestreut, ohne Stornos): kg und Liter getrennt summiert (auf 0,1 gerundet), g/m² nie;
   * nichtLesbar = Angaben, die sich nicht eindeutig lesen ließen (nicht summiert). null = keine lesbare Menge.
   * (Im App-Zwischenspeicher von vor dem 03.12.2026 fehlt das Feld — Leser prüfen daher nur auf „vorhanden“.)
   */
  streumenge: { kg: number; l: number; nichtLesbar: number } | null;
  /** Einsätze im Vormonat (null = unbekannt) */
  vormonat: number | null;
  /** Einsätze je Kalendertag (Index 0 = der 1.) — für den kleinen Monatsverlauf im Bild */
  jeTag: number[];
  /** laufender Monat: gezählt bis zu diesem Tag (dann kein Vergleich mit dem Vormonat); abgeschlossen = null */
  bisTag: number | null;
}

/** Kurze Wörter für das Bild (die App-Wörter sind für das Protokoll gedacht) — Anzeige über TEXTE.massnahmeKurz */
export const MASSNAHME_KURZ: Record<string, string> = {
  cleared: 'Geräumt', // i18n-ok: deutscher Standard der Kopie-Datei
  gritted: 'Gestreut', // i18n-ok: deutscher Standard der Kopie-Datei
  cleared_gritted: 'Geräumt + gestreut', // i18n-ok: deutscher Standard der Kopie-Datei
  checked_no_action: 'Kontrolliert', // i18n-ok: deutscher Standard der Kopie-Datei
};
// bei Gleichstand gewinnt die „größere“ Maßnahme
const MASSNAHME_RANG = ['cleared_gritted', 'cleared', 'gritted', 'checked_no_action'];

const zeitVon = (iso: string | null | undefined): number | null => {
  if (typeof iso !== 'string') return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
};
const zwei = (n: number): string => String(n).padStart(2, '0');
/** Streumittel ist freier Text: nur Buchstaben, Ziffern und wenige Zeichen ins Bild (der SVG-Leser der App kennt keine &amp;-Folgen) */
const streumittelSauber = (s: string): string | null =>
  s.replace(/[^A-Za-z0-9À-ÖØ-öø-ÿ .+/-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || null;

/** Einsätze eines Monats zählen (nur nicht stornierte im Monat) — auch für den Vergleich mit dem Vormonat */
export function einsaetzeIm(mo: RbMonat, ops: readonly RbEinsatz[], fahrten: readonly RbFahrt[], tz: string = RB_ZONE): number {
  const { von, bis } = monatsGrenzen(mo, tz);
  const drin = (x: { started_at: string; canceled?: boolean | null }) => {
    const t = zeitVon(x.started_at);
    return !x.canceled && t != null && t >= von && t < bis;
  };
  return ops.filter(drin).length + fahrten.filter(drin).length;
}

/**
 * Rückblick für einen Monat. ops/fahrten dürfen mehr enthalten (z. B. zwei Monate) — gezählt wird nur, was im Monat
 * beginnt. vormonat: Zahl der Einsätze im Vormonat, null = unbekannt (dann kein Vergleich).
 */
export function rueckblickRechnen(
  mo: RbMonat,
  ops: readonly RbEinsatz[],
  fahrten: readonly RbFahrt[],
  opts: { tz?: string; vormonat?: number | null; stand?: number } = {}
): Rueckblick {
  const tz = opts.tz ?? RB_ZONE;
  const { von, bis } = monatsGrenzen(mo, tz);
  const laufend = opts.stand != null && Number.isFinite(opts.stand) && opts.stand < bis;
  const objekte = new Set<string>();
  const tage = new Set<string>();
  const naechte = new Set<string>();
  const massnahmen = new Map<string, number>();
  const streu = new Map<string, number>();
  let kg = 0;
  let liter = 0;
  let nichtLesbar = 0;
  let einsaetze = 0;
  let anzFahrten = 0;
  let meter = 0;
  let frueh: number | null = null;
  const tageImMonat = Math.round((bis - von) / 86_400_000);
  const jeTag: number[] = Array.from({ length: Math.max(28, Math.min(31, tageImMonat)) }, () => 0);
  const zaehle = (x: { started_at: string; canceled?: boolean | null; action?: string | null; grit_material?: string | null; grit_amount?: string | null }): number | null => {
    if (x.canceled) return null;
    const t = zeitVon(x.started_at);
    if (t == null || t < von || t >= bis) return null;
    einsaetze++;
    const p = rbTeile(t, tz);
    tage.add(`${p.t}`);
    if (p.t >= 1 && p.t <= jeTag.length) jeTag[p.t - 1]++;
    // Nacht 20:00–05:59: Schlüssel = Datum des Abends (nach Mitternacht der Vortag)
    if (p.h >= 20) naechte.add(`${p.j}-${p.m}-${p.t}`);
    else if (p.h < 6) {
      const v = rbTeile(ortsMitternacht(p.j, p.m, p.t, tz) - 3600_000, tz);
      naechte.add(`${v.j}-${v.m}-${v.t}`);
    }
    if (p.h < 12) {
      const minute = p.h * 60 + p.min;
      if (frueh == null || minute < frueh) frueh = minute;
    }
    const a = typeof x.action === 'string' && MASSNAHME_KURZ[x.action] ? x.action : null;
    if (a) massnahmen.set(a, (massnahmen.get(a) ?? 0) + 1);
    const g = typeof x.grit_material === 'string' ? x.grit_material.trim() : '';
    if (g && a !== 'cleared' && a !== 'checked_no_action') streu.set(g, (streu.get(g) ?? 0) + 1);
    // Menge nur bei „gestreut“; g/m² ist eine Angabe je Fläche und wird nie summiert
    if ((a === 'gritted' || a === 'cleared_gritted') && typeof x.grit_amount === 'string' && x.grit_amount.trim()) {
      const menge = rbLeseStreumenge(x.grit_amount);
      if (!menge) nichtLesbar++;
      else if (menge.einheit === 'kg') kg += menge.menge;
      else if (menge.einheit === 'l') liter += menge.menge;
    }
    return t;
  };
  for (const o of ops) {
    if (zaehle(o) != null && typeof o.property_id === 'string' && o.property_id) objekte.add(o.property_id);
  }
  for (const f of fahrten) {
    if (zaehle(f) == null) continue;
    anzFahrten++;
    const l = typeof f.track_length_m === 'number' && Number.isFinite(f.track_length_m) && f.track_length_m > 0 ? f.track_length_m : 0;
    meter += l;
  }
  let massnahme: Rueckblick['massnahme'] = null;
  const summe = [...massnahmen.values()].reduce((s, n) => s + n, 0);
  if (summe > 0) {
    const best = [...massnahmen.entries()].sort((a, b) => b[1] - a[1] || MASSNAHME_RANG.indexOf(a[0]) - MASSNAHME_RANG.indexOf(b[0]))[0];
    massnahme = { action: best[0], prozent: Math.round((best[1] / summe) * 100) };
  }
  const streuBest = [...streu.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const f = frueh as number | null;
  const kgR = Math.round(kg * 10) / 10;
  const lR = Math.round(liter * 10) / 10;
  return {
    monat: { j: mo.j, m: mo.m },
    einsaetze,
    fahrten: anzFahrten,
    objekte: objekte.size,
    km: Math.round(meter / 100) / 10,
    naechte: naechte.size,
    tage: tage.size,
    fruehester: f == null ? null : `${zwei(Math.floor(f / 60))}:${zwei(f % 60)}`,
    massnahme,
    streumittel: streuBest ? streumittelSauber(streuBest[0]) : null,
    streumenge: kgR > 0 || lR > 0 ? { kg: kgR, l: lR, nichtLesbar } : null,
    vormonat: opts.vormonat ?? null,
    jeTag,
    bisTag: laufend ? rbTeile(Math.max(von, opts.stand as number), tz).t : null,
  };
}

// ------------------------------------------------------------------------------------------------ Texte

/**
 * Alle sichtbaren Wörter und Sätze. Standard = Deutsch, Zeichen für Zeichen wie bisher und wie das Dashboard (das die Datei
 * 1:1 übernimmt). Ohne Importe: andere Sprachen setzt die App über setzeMonatsRueckblickTexte
 * (src/i18n/kopien/monatsRueckblick.ts); setzeMonatsRueckblickTexte({}) stellt wieder Deutsch ein.
 * n = Anzahl (Einzahl/Mehrzahl), zahl = dieselbe Anzahl fertig geschrieben (zahlText).
 */
export interface RbTexte {
  /** Monatsnamen Januar … Dezember */
  monate: readonly string[];
  /** kurze Maßnahme-Wörter für das Bild (Schlüssel wie MASSNAHME_KURZ) */
  massnahmeKurz: Readonly<Record<string, string>>;
  /** Tausender-Trennzeichen und Dezimalzeichen in zahlText */
  tausender: string;
  komma: string;
  /** Strecke in km → „86,4 km“ */
  km: (km: number) => string;
  /** Gestreute Menge aus den Summen in kg und l; null = keine lesbare Menge. Standard: rbMengeMetrisch („1,8 t“, „640 kg + 240 l“) */
  menge: (kg: number, l: number) => string | null;
  /** „Dein November“ bzw. „Euer November“ (wir = Mitarbeiter) */
  titel: (monat: string, wir: boolean) => string;
  vergleichGleich: (vormonat: string) => string;
  vergleichMehr: (zahl: string, vormonat: string) => string;
  vergleichWeniger: (zahl: string, vormonat: string) => string;
  /** „Geräumt + gestreut · 62 %“ */
  massnahme: (name: string, prozent: number) => string;
  objekte: (n: number) => string;
  gefahren: string;
  naechte: (n: number) => string;
  tage: (n: number) => string;
  /** Uhrzeit „03:12“ → „03:12 Uhr“ */
  uhr: (zeit: string) => string;
  fruehester: string;
  fahrten: (n: number) => string;
  unterzeileStand: (jahr: number, tag: number, monat: string) => string;
  unterzeile: (jahr: number) => string;
  satzKopf: (titel: string, jahr: number, zahl: string, n: number) => string;
  satzKopfStand: (titel: string, jahr: number, tag: number, monat: string, zahl: string, n: number) => string;
  satzMassnahme: (massnahme: string) => string;
  satzMenge: (menge: string, mittel: string | null) => string;
  teilen: (monat: string, zahl: string, n: number, adresse: string) => string;
  bildKopf: string;
  dokumentiert: (n: number) => string;
  davonFahrten: (zahl: string, n: number) => string;
  jeTag: string;
  /** Achse des Monatsverlaufs „1.–30.“ */
  tageSpanne: (tage: number) => string;
  amHaeufigsten: string;
  gestreut: (mittel: string | null) => string;
  meist: (mittel: string) => string;
  fuss: string;
}

// Deutscher Standard der Kopie-Datei (das Dashboard hat kein src/i18n); Übersetzung über setzeMonatsRueckblickTexte
const RB_TEXTE_DE: RbTexte = {
  monate: MONATE,
  massnahmeKurz: MASSNAHME_KURZ,
  tausender: '.',
  komma: ',',
  km: (km) => `${zahlText(km, 1)} km`,
  menge: (kg, l) => rbMengeMetrisch(kg, l),
  titel: (monat, wir) => `${wir ? 'Euer' : 'Dein'} ${monat}`, // i18n-ok: deutscher Standard der Kopie-Datei
  vergleichGleich: (vm) => `Genauso viele Einsätze wie im ${vm}`, // i18n-ok: deutscher Standard der Kopie-Datei
  vergleichMehr: (zahl, vm) => `${zahl} mehr als im ${vm}`, // i18n-ok: deutscher Standard der Kopie-Datei
  vergleichWeniger: (zahl, vm) => `${zahl} weniger als im ${vm}`, // i18n-ok: deutscher Standard der Kopie-Datei
  massnahme: (name, prozent) => `${name} · ${prozent} %`,
  objekte: (n) => (n === 1 ? 'Objekt betreut' : 'Objekte betreut'), // i18n-ok: deutscher Standard der Kopie-Datei
  gefahren: 'gefahren', // i18n-ok: deutscher Standard der Kopie-Datei
  naechte: (n) => (n === 1 ? 'Nacht im Einsatz' : 'Nächte im Einsatz'), // i18n-ok: deutscher Standard der Kopie-Datei
  tage: (n) => (n === 1 ? 'Einsatztag' : 'Einsatztage'), // i18n-ok: deutscher Standard der Kopie-Datei
  uhr: (zeit) => `${zeit} Uhr`, // i18n-ok: deutscher Standard der Kopie-Datei
  fruehester: 'frühester Start', // i18n-ok: deutscher Standard der Kopie-Datei
  fahrten: (n) => (n === 1 ? 'Fahrt' : 'Fahrten'), // i18n-ok: deutscher Standard der Kopie-Datei
  unterzeileStand: (jahr, tag, monat) => `${jahr} · Stand ${tag}. ${monat}`, // i18n-ok: deutscher Standard der Kopie-Datei
  unterzeile: (jahr) => `${jahr} · mit WinterDex`, // i18n-ok: deutscher Standard der Kopie-Datei
  // i18n-ok: deutscher Standard der Kopie-Datei
  satzKopf: (titel, jahr, zahl, n) => `${titel} ${jahr} mit WinterDex: ${zahl} ${n === 1 ? 'Einsatz' : 'Einsätze'} dokumentiert`,
  satzKopfStand: (titel, jahr, tag, monat, zahl, n) =>
    // i18n-ok: deutscher Standard der Kopie-Datei
    `${titel} ${jahr} mit WinterDex (Stand ${tag}. ${monat}): ${zahl} ${n === 1 ? 'Einsatz' : 'Einsätze'} dokumentiert`,
  satzMassnahme: (ma) => `am häufigsten ${ma}`, // i18n-ok: deutscher Standard der Kopie-Datei
  satzMenge: (menge, mittel) => `${menge} gestreut${mittel ? `, meist ${mittel}` : ''}`, // i18n-ok: deutscher Standard der Kopie-Datei
  teilen: (monat, zahl, n, adresse) =>
    // i18n-ok: deutscher Standard der Kopie-Datei
    `Mein ${monat} im Winterdienst: ${zahl} ${n === 1 ? 'Einsatz' : 'Einsätze'} dokumentiert – mit WinterDex. ${adresse}`,
  bildKopf: 'MONATSRÜCKBLICK', // i18n-ok: deutscher Standard der Kopie-Datei
  dokumentiert: (n) => (n === 1 ? 'Einsatz dokumentiert' : 'Einsätze dokumentiert'), // i18n-ok: deutscher Standard der Kopie-Datei
  davonFahrten: (zahl, n) => `davon ${zahl} ${n === 1 ? 'Fahrt' : 'Fahrten'}`, // i18n-ok: deutscher Standard der Kopie-Datei
  jeTag: 'Einsätze je Tag', // i18n-ok: deutscher Standard der Kopie-Datei
  tageSpanne: (tage) => `1.–${tage}.`,
  amHaeufigsten: 'Am häufigsten', // i18n-ok: deutscher Standard der Kopie-Datei
  gestreut: (mittel) => (mittel ? `Gestreut · meist ${mittel}` : 'Gestreut'), // i18n-ok: deutscher Standard der Kopie-Datei
  meist: (mittel) => `meist ${mittel}`, // i18n-ok: deutscher Standard der Kopie-Datei
  fuss: 'Dokumentiert mit WinterDex', // i18n-ok: deutscher Standard der Kopie-Datei
};

const TEXTE: RbTexte = { ...RB_TEXTE_DE };

/** Texte setzen (fehlende Teile = Deutsch); setzeMonatsRueckblickTexte({}) = wieder Deutsch. */
export function setzeMonatsRueckblickTexte(teil: Partial<RbTexte>): void {
  Object.assign(TEXTE, RB_TEXTE_DE, teil);
}

/** Zahl deutsch: 1.234 · 86,4 (eine Nachkommastelle, ab 100 ohne) — ohne Intl, damit App und Node gleich schreiben */
export function zahlText(n: number, nachkomma = 0): string {
  if (!Number.isFinite(n)) return '–';
  const s = nachkomma > 0 && Math.abs(n) < 100 ? (Math.round(n * 10) / 10).toFixed(1) : String(Math.round(n));
  const [ganz, rest] = s.split('.');
  const neg = ganz.startsWith('-');
  const z = (neg ? ganz.slice(1) : ganz).replace(/\B(?=(\d{3})+(?!\d))/g, TEXTE.tausender);
  const r = rest && rest !== '0' ? `${TEXTE.komma}${rest}` : '';
  return `${neg ? '−' : ''}${z}${r}`;
}
export const kmText = (km: number): string => TEXTE.km(km);

/** „640 kg“ · „12,5 kg“ · ab 1.000 kg „1,8 t“ (ab 100 t ohne Komma) */
export function kgText(kg: number): string {
  // gerundet entscheiden: 999,6 kg stünde sonst als „1.000 kg“ da
  return Math.round(kg) >= 1000 ? `${zahlText(kg / 1000, 1)} t` : `${zahlText(kg, 1)} kg`;
}

/** Menge metrisch: „1,8 t“ · „640 kg + 240 l“ · „240 l“; nichts → null (nie „0 kg“) */
export function rbMengeMetrisch(kg: number, l: number): string | null {
  const teile: string[] = [];
  if (kg > 0) teile.push(kgText(kg));
  if (l > 0) teile.push(`${zahlText(l, 1)} l`);
  return teile.length ? teile.join(' + ') : null;
}

/** Gestreute Menge über die Text-Tabelle (Standard metrisch, USA lb/gal); keine lesbare Menge → null */
export function streumengeText(r: Pick<Rueckblick, 'streumenge'>): string | null {
  const s = r.streumenge;
  if (!s) return null;
  return TEXTE.menge(s.kg, s.l);
}

/** „Dein November“ (Inhaber/Verwalter) bzw. „Euer November“ (Mitarbeiter — es sind die Zahlen des Betriebs) */
export function rbTitel(mo: RbMonat, wir = false): string {
  return TEXTE.titel(monatsName(mo), wir);
}

/** Vergleich mit dem Vormonat: „12 mehr als im Oktober“ / „5 weniger als im Oktober“ / „genauso viele wie im Oktober“ */
export function vergleichText(r: Pick<Rueckblick, 'einsaetze' | 'vormonat' | 'monat' | 'bisTag'>): { text: string; richtung: 1 | -1 | 0 } | null {
  if (r.bisTag != null || r.vormonat == null || r.vormonat <= 0 || r.einsaetze <= 0) return null;
  const vm = monatsName(monatPlus(r.monat, -1));
  const d = r.einsaetze - r.vormonat;
  if (d === 0) return { text: TEXTE.vergleichGleich(vm), richtung: 0 };
  return { text: (d > 0 ? TEXTE.vergleichMehr : TEXTE.vergleichWeniger)(zahlText(Math.abs(d)), vm), richtung: d > 0 ? 1 : -1 };
}

/** „Geräumt + gestreut · 62 %“ (+ „meist Splitt“ in eigener Zeile) */
export function massnahmeText(r: Pick<Rueckblick, 'massnahme'>): string | null {
  if (!r.massnahme) return null;
  return TEXTE.massnahme(TEXTE.massnahmeKurz[r.massnahme.action] ?? r.massnahme.action, r.massnahme.prozent);
}

export interface Kachel {
  wert: string;
  text: string;
}
/**
 * Bis zu 4 Kacheln unter der großen Zahl — was es im Monat gab, in fester Reihenfolge. Keine Null-Kacheln. „Einsatztage“
 * nur, wenn sie sich von den Nächten unterscheiden (team-lead 02.12.: „14 Nächte“ neben „14 Einsatztage“ wirkte doppelt) —
 * sonst rückt der früheste Start nach.
 */
export function kacheln(r: Rueckblick): Kachel[] {
  const k: Kachel[] = [];
  if (r.objekte > 0) k.push({ wert: zahlText(r.objekte), text: TEXTE.objekte(r.objekte) });
  // „gefahren“ statt „Strecken gefahren“ (seit 1.0.6 heißen die Vorlagen Straßen-Touren; die km zählen alle Fahrten)
  if (r.km > 0) k.push({ wert: kmText(r.km), text: TEXTE.gefahren });
  if (r.naechte > 0) k.push({ wert: zahlText(r.naechte), text: TEXTE.naechte(r.naechte) });
  if (r.tage > 0 && r.tage !== r.naechte) k.push({ wert: zahlText(r.tage), text: TEXTE.tage(r.tage) });
  if (r.fruehester) k.push({ wert: TEXTE.uhr(r.fruehester), text: TEXTE.fruehester });
  if (r.fahrten > 0 && r.km <= 0) k.push({ wert: zahlText(r.fahrten), text: TEXTE.fahrten(r.fahrten) });
  return k.slice(0, 4);
}

/** Unter dem Titel: „2026 · mit WinterDex“ bzw. im laufenden Monat „2026 · Stand 15. Dezember“ */
export function unterzeile(r: Pick<Rueckblick, 'monat' | 'bisTag'>): string {
  return r.bisTag != null ? TEXTE.unterzeileStand(r.monat.j, r.bisTag, monatsName(r.monat)) : TEXTE.unterzeile(r.monat.j);
}

/** Ein Satz für Bildschirmleser und als Begleittext beim Teilen (nur Zahlen, keine Namen) */
export function rueckblickSatz(r: Rueckblick, wir = false): string {
  const teile = [
    r.bisTag != null
      ? TEXTE.satzKopfStand(rbTitel(r.monat, wir), r.monat.j, r.bisTag, monatsName(r.monat), zahlText(r.einsaetze), r.einsaetze)
      : TEXTE.satzKopf(rbTitel(r.monat, wir), r.monat.j, zahlText(r.einsaetze), r.einsaetze),
    ...kacheln(r).map((k) => `${k.wert} ${k.text}`),
  ];
  const ma = massnahmeText(r);
  if (ma) teile.push(TEXTE.satzMassnahme(ma.replace(' · ', ', ')));
  const menge = streumengeText(r);
  if (menge) teile.push(TEXTE.satzMenge(menge, r.streumittel));
  const v = vergleichText(r);
  if (v) teile.push(v.text.charAt(0).toLowerCase() + v.text.slice(1));
  return `${teile.join(', ')}.`;
}

/** Begleittext beim Teilen (Bild + Text) */
export function teilenText(r: Rueckblick): string {
  return TEXTE.teilen(monatsName(r.monat), zahlText(r.einsaetze), r.einsaetze, RB_ADRESSE);
}

/** Dateiname des Bilds: „winterdex-rueckblick-2026-11.png“ */
export const rbDateiname = (mo: RbMonat): string => `winterdex-rueckblick-${monatSchluessel(mo)}.png`;

// ------------------------------------------------------------------------------------------------ Bild (SVG)

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** WinterDex-Zeichen (Flocke auf Eisblau, wie das App-Symbol scripts/gen-icons.js) — 100 × 100, Ursprung oben links */
function zeichen(): string {
  const arm =
    '<line x1="0" y1="0" x2="0" y2="-31" stroke="#FFFFFF" stroke-width="5.4" stroke-linecap="round"/>' +
    '<line x1="0" y1="-13" x2="-7.5" y2="-19.5" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round"/>' +
    '<line x1="0" y1="-13" x2="7.5" y2="-19.5" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round"/>' +
    '<line x1="0" y1="-23" x2="-5.4" y2="-27.6" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round"/>' +
    '<line x1="0" y1="-23" x2="5.4" y2="-27.6" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round"/>';
  const arme = [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})">${arm}</g>`).join('');
  return (
    '<rect x="0" y="0" width="100" height="100" rx="24" fill="url(#rbIcon)"/>' +
    `<g transform="translate(50,50) scale(0.78)">${arme}<circle cx="0" cy="0" r="5.6" fill="#FFFFFF"/></g>`
  );
}

/** Große, blasse Flocke als Schmuck (nur Linien) */
function schmuckFlocke(): string {
  const arm =
    '<line x1="0" y1="0" x2="0" y2="-31" stroke-width="2.2"/>' +
    '<line x1="0" y1="-13" x2="-7.5" y2="-19.5" stroke-width="1.8"/><line x1="0" y1="-13" x2="7.5" y2="-19.5" stroke-width="1.8"/>' +
    '<line x1="0" y1="-23" x2="-5.4" y2="-27.6" stroke-width="1.5"/><line x1="0" y1="-23" x2="5.4" y2="-27.6" stroke-width="1.5"/>';
  return [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})">${arm}</g>`).join('');
}

export interface SvgOptionen {
  /** Schriftfamilie (App: „sans-serif“ = Roboto; Browser: Systemschrift) */
  schrift?: string;
  /** Mitarbeiter: „Euer November“ */
  wir?: boolean;
}

/**
 * Das Bild „Dein November mit WinterDex“ als SVG-Text (1080 × 1350, Hochformat 4:5 für Messenger und soziale Netze).
 * Feste Markenfarben (Nacht → Eisblau), unabhängig von hell/dunkel — es ist ein Bild. Nur Zahlen, keine Namen.
 */
export function rueckblickSvg(r: Rueckblick, o: SvgOptionen = {}): string {
  const W = RB_BREITE;
  const H = RB_HOEHE;
  const X = 96;
  const ff = esc(o.schrift ?? "Roboto, 'Segoe UI', system-ui, -apple-system, sans-serif"); // i18n-ok: Schriftnamen
  const t = (x: number, y: number, size: number, fill: string, inhalt: string, extra = '') =>
    `<text x="${x}" y="${y}" font-family="${ff}" font-size="${size}" fill="${fill}"${extra}>${esc(inhalt)}</text>`;
  const teile: string[] = [];
  teile.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    '<defs>',
    '<linearGradient id="rbGrund" x1="0" y1="0" x2="0.35" y2="1">',
    '<stop offset="0" stop-color="#06182B"/><stop offset="0.55" stop-color="#0A2D50"/><stop offset="1" stop-color="#0369A1"/>',
    '</linearGradient>',
    '<linearGradient id="rbIcon" x1="0" y1="0" x2="0.4" y2="1">',
    '<stop offset="0" stop-color="#38BDF8"/><stop offset="0.52" stop-color="#0284C7"/><stop offset="1" stop-color="#0A2540"/>',
    '</linearGradient>',
    '</defs>',
    `<rect x="0" y="0" width="${W}" height="${H}" fill="url(#rbGrund)"/>`,
    // Schmuck: große blasse Flocke rechts oben, kleine Punkte
    `<g transform="translate(900,250) scale(5.2)" stroke="#FFFFFF" stroke-opacity="0.07" stroke-linecap="round" fill="none">${schmuckFlocke()}</g>`,
    '<g fill="#FFFFFF" fill-opacity="0.16"><circle cx="760" cy="96" r="4"/><circle cx="980" cy="520" r="3"/><circle cx="640" cy="420" r="2.5"/><circle cx="1010" cy="760" r="3.5"/><circle cx="70" cy="1150" r="3"/></g>'
  );
  // Kopf: Zeichen + Wortmarke
  teile.push(`<g transform="translate(${X},72) scale(0.72)">${zeichen()}</g>`);
  teile.push(t(X + 92, 124, 44, '#FFFFFF', 'WinterDex', ' font-weight="700"')); // i18n-ok: Marke
  // Titel
  teile.push(t(X, 236, 28, '#7DD3FC', TEXTE.bildKopf, ' font-weight="700" letter-spacing="6"'));
  teile.push(t(X, 326, 88, '#FFFFFF', rbTitel(r.monat, o.wir), ' font-weight="800"'));
  teile.push(t(X, 380, 34, '#BAE6FD', unterzeile(r), ' fill-opacity="0.85"'));
  // Große Zahl
  // ab 1.000 kleiner, damit die Zahl nie in den Monatsverlauf läuft
  const gross = zahlText(r.einsaetze);
  teile.push(t(X - 6, 572, gross.length > 3 ? 140 : 190, '#FFFFFF', gross, ' font-weight="800"'));
  teile.push(t(X, 632, 38, '#E0F2FE', TEXTE.dokumentiert(r.einsaetze), ' font-weight="700"'));
  if (r.fahrten > 0 && r.fahrten < r.einsaetze)
    teile.push(t(X, 676, 28, '#93C5E8', TEXTE.davonFahrten(zahlText(r.fahrten), r.fahrten)));
  // Monatsverlauf rechts neben der großen Zahl: ein Balken je Tag (ab 3 Einsätzen; nur Zahlen, keine Orte)
  if (r.einsaetze >= 3 && r.jeTag.length) {
    const max = Math.max(...r.jeTag, 1);
    const bx = 560;
    const schritt = (W - X - bx) / r.jeTag.length;
    const bb = Math.max(4, Math.round(schritt * 0.62));
    teile.push(
      r.jeTag
        .map((n, i) => {
          const h = n > 0 ? Math.max(8, Math.round((n / max) * 130)) : 3;
          return `<rect x="${Math.round(bx + i * schritt)}" y="${578 - h}" width="${bb}" height="${h}" rx="2" fill="${n > 0 ? '#7DD3FC' : '#FFFFFF'}" fill-opacity="${n > 0 ? '0.9' : '0.18'}"/>`;
        })
        .join(''),
      t(bx, 616, 22, '#93C5E8', TEXTE.jeTag),
      t(W - X, 616, 22, '#93C5E8', TEXTE.tageSpanne(r.jeTag.length), ' text-anchor="end"')
    );
  }
  // Vergleich mit dem Vormonat (Plakette mit Pfeil)
  const v = vergleichText(r);
  if (v) {
    const breite = Math.round(70 + v.text.length * 14.2);
    teile.push(`<rect x="${X}" y="700" width="${breite}" height="56" rx="28" fill="#FFFFFF" fill-opacity="0.12"/>`);
    const pfeil =
      v.richtung > 0
        ? `<path d="M ${X + 22} 738 L ${X + 32} 718 L ${X + 42} 738 Z" fill="#7DD3FC"/>`
        : v.richtung < 0
          ? `<path d="M ${X + 22} 718 L ${X + 32} 738 L ${X + 42} 718 Z" fill="#7DD3FC"/>`
          : `<rect x="${X + 22}" y="724" width="20" height="5" rx="2.5" fill="#7DD3FC"/>`;
    teile.push(pfeil, t(X + 54, 738, 28, '#E0F2FE', v.text, ' font-weight="600"'));
  }
  // Kacheln 2 × 2 (ungerade Zahl: die letzte über die ganze Breite — keine leere Lücke)
  const kw = (W - 2 * X - 24) / 2;
  const ks = kacheln(r);
  ks.forEach((k, i) => {
    const kx = X + (i % 2) * (kw + 24);
    const ky = 784 + Math.floor(i / 2) * 140;
    const breit = i === ks.length - 1 && i % 2 === 0;
    teile.push(`<rect x="${kx}" y="${ky}" width="${breit ? W - 2 * X : kw}" height="120" rx="24" fill="#FFFFFF" fill-opacity="0.09"/>`);
    teile.push(t(kx + 28, ky + 62, 50, '#FFFFFF', k.wert, ' font-weight="800"'));
    teile.push(t(kx + 28, ky + 100, 26, '#BAE6FD', k.text));
  });
  // Häufigste Maßnahme (breite Zeile)
  const ma = massnahmeText(r);
  if (ma) {
    teile.push(`<rect x="${X}" y="1064" width="${W - 2 * X}" height="104" rx="24" fill="#FFFFFF" fill-opacity="0.09"/>`);
    teile.push(t(X + 28, 1102, 24, '#BAE6FD', TEXTE.amHaeufigsten));
    teile.push(t(X + 28, 1146, 36, '#FFFFFF', ma, ' font-weight="700"'));
    const menge = streumengeText(r);
    if (menge) {
      // rechte Spalte: „Gestreut · meist Splitt“ über „1,8 t“. Die Mengen-Schrift wird kleiner, wenn sie sonst in die
      // Maßnahme liefe (Breite grob geschätzt: 0,56 × Schriftgröße je Zeichen, fett; 32 Abstand).
      const frei = W - 2 * X - 56 - 32 - ma.length * 0.56 * 36;
      const groesse = Math.max(22, Math.min(36, Math.floor(frei / (menge.length * 0.56))));
      teile.push(t(W - X - 28, 1102, 24, '#BAE6FD', TEXTE.gestreut(r.streumittel), ' text-anchor="end"'));
      teile.push(t(W - X - 28, 1146, groesse, '#FFFFFF', menge, ' font-weight="700" text-anchor="end"'));
    } else if (r.streumittel) teile.push(t(W - X - 28, 1146, 26, '#BAE6FD', TEXTE.meist(r.streumittel), ' text-anchor="end"'));
  }
  // Fuß: dezenter Hinweis auf WinterDex
  teile.push(`<rect x="${X}" y="1214" width="${W - 2 * X}" height="2" fill="#FFFFFF" fill-opacity="0.18"/>`);
  teile.push(t(X, 1268, 28, '#BAE6FD', TEXTE.fuss));
  teile.push(t(W - X, 1268, 28, '#FFFFFF', RB_ADRESSE, ' font-weight="700" text-anchor="end"'));
  teile.push('</svg>');
  return teile.join('');
}
