// Monatsrückblick im Dashboard (Alex 02.12.2026): Laden (Einsätze + Strecken-Fahrten eines Monats und des Vormonats, schmale
// Spalten, nur dieser Betrieb, seitenweise bis zur leeren Seite) und das Bild als PNG zum Herunterladen. Rechnung und Bild
// kommen aus monatsRueckblick.ts — Zeichen für Zeichen gleich wie in der App. Kein neuer Server-Teil.
// Getestet in tests/morgen-rueckblick.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  RB_BREITE,
  RB_HOEHE,
  RB_ZONE,
  einsaetzeIm,
  monatPlus,
  monatsGrenzen,
  rbDateiname,
  rueckblickRechnen,
  rueckblickSvg,
  type RbEinsatz,
  type RbFahrt,
  type RbMonat,
  type Rueckblick,
  rbMengeMetrisch,
  setzeMonatsRueckblickTexte,
  zahlText,
} from './monatsRueckblick';
import { gebiet, modulText, sprache } from '../i18n/index.ts';
import { streckeWert, usMasse, usStreuWert } from '../lib/masse.ts';
import { STREUMITTEL, streumittelName } from './streumittel';
import { imBericht, type BerichtsBetrieb } from '../i18n/bericht.ts';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

// ---- Texte des Bilds in der Sprache, die gerade gilt (Mehrsprachigkeit 17.12.2026) — Gegenstück zur App
// (mobile/src/i18n/kopien/monatsRueckblick.ts). Die Kopie monatsRueckblick.ts bleibt zeichengleich mit der App; hier wird ihre
// Text-Tabelle gesetzt: beim Laden und bei jedem Sprachwechsel (modulText — auch im Bericht über imBericht). Deutsch: die
// Standardtexte der Kopie, Zeichen für Zeichen wie bisher. Strecken in km wie in allen Nachweisen des Dashboards; Zahlen
// und Uhrzeit im Gebietsschema der Sprache.

/** Gestreute Menge in den USA (Update 2, lb/gal): „1,411 lb + 63.4 gal“ — Summen in kg/l, gespeichert metrisch */
function rbMengeUS(kg: number, l: number): string | null {
  const teile: string[] = [];
  if (kg > 0) teile.push(`${zahlText(usStreuWert(kg, 'kg'), 1)} lb`);
  if (l > 0) teile.push(`${zahlText(usStreuWert(l, 'l'), 1)} gal`);
  return teile.length ? teile.join(' + ') : null;
}

/** Tausender- und Dezimalzeichen über Intl (wie die App); nichts Lesbares → wie Deutsch */
function rbTrenner(): { tausender: string; komma: string } {
  try {
    const s = (12345.6).toLocaleString(gebiet('de-DE'), { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: true });
    const m = /^12(\D?)345(\D)6$/.exec(s);
    return m ? { tausender: m[1] || '.', komma: m[2] } : { tausender: '.', komma: ',' };
  } catch {
    return { tausender: '.', komma: ',' };
  }
}

/** „03:12“ → Uhrzeit im Gebietsschema der Sprache (12/24 h) */
function rbUhrzeit(zeit: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(zeit);
  if (!m) return zeit;
  try {
    return new Date(2000, 0, 1, Number(m[1]), Number(m[2])).toLocaleTimeString(gebiet('de-DE'), { hour: 'numeric', minute: '2-digit' });
  } catch {
    return zeit;
  }
}

/** Streumittel im Satz wie die App (N2, App 6e688d5): gespeicherter Schlüssel (Splitt, Salz …) → Name der Sprache, klein wie ein
 *  Wort im Satz („mostly sand“); freier Text des Betriebs bleibt, wie er ist. Nur in der Tabelle der anderen Sprachen. */
function mittelText(m: string): string {
  if (!(STREUMITTEL as readonly string[]).includes(m)) return m;
  const name = streumittelName(m);
  try {
    return name.toLocaleLowerCase(gebiet('de-DE'));
  } catch {
    return name.toLowerCase();
  }
}

/** Text-Tabelle der Kopie in der Sprache, die gerade gilt (Deutsch: Standard der Kopie, unverändert) */
export function rueckblickTexteSetzen(): void {
  if (sprache() === 'de') {
    setzeMonatsRueckblickTexte({});
    return;
  }
  setzeMonatsRueckblickTexte({
    monate: [$t('wd.rueckblickDaten.januar'), $t('wd.rueckblickDaten.februar'), $t('wd.rueckblickDaten.maerz'), $t('wd.rueckblickDaten.april'), $t('wd.rueckblickDaten.mai'), $t('wd.rueckblickDaten.juni'), $t('wd.rueckblickDaten.juli'), $t('wd.rueckblickDaten.august'), $t('wd.rueckblickDaten.september'), $t('wd.rueckblickDaten.oktober'), $t('wd.rueckblickDaten.november'), $t('wd.rueckblickDaten.dezember')],
    massnahmeKurz: { cleared: $t('wd.rueckblickDaten.geraeumt'), gritted: $t('wd.rueckblickDaten.gestreut'), cleared_gritted: $t('wd.rueckblickDaten.geraeumtGestreut'), checked_no_action: $t('wd.rueckblickDaten.kontrolliert') },
    ...rbTrenner(),
    km: (km) => (usMasse() ? `${zahlText(streckeWert(km), 1)} mi` : `${zahlText(km, 1)} km`),
    menge: (kg, l) => (usMasse() ? rbMengeUS(kg, l) : rbMengeMetrisch(kg, l)),
    titel: (monat, wir) => (wir ? $t('wd.rueckblickDaten.euer', { monat }) : $t('wd.rueckblickDaten.dein', { monat })),
    vergleichGleich: (vormonat) => $t('wd.rueckblickDaten.genausoVieleEinsaetzeWie', { vormonat }),
    vergleichMehr: (zahl, vormonat) => $t('wd.rueckblickDaten.mehrAlsIm', { zahl, vormonat }),
    vergleichWeniger: (zahl, vormonat) => $t('wd.rueckblickDaten.wenigerAlsIm', { zahl, vormonat }),
    massnahme: (name, prozent) => $t('wd.rueckblickDaten.t', { name, prozent }),
    objekte: (n) => (n === 1 ? $t('wd.rueckblickDaten.objektBetreut') : $t('wd.rueckblickDaten.objekteBetreut', { '#': n })),
    gefahren: $t('wd.rueckblickDaten.gefahren'),
    naechte: (n) => (n === 1 ? $t('wd.rueckblickDaten.nachtImEinsatz') : $t('wd.rueckblickDaten.naechteImEinsatz', { '#': n })),
    tage: (n) => (n === 1 ? $t('wd.rueckblickDaten.einsatztag') : $t('wd.rueckblickDaten.einsatztage', { '#': n })),
    uhr: (zeit) => $t('wd.rueckblickDaten.uhr', { rbUhrzeit: rbUhrzeit(zeit) }),
    fruehester: $t('wd.rueckblickDaten.fruehesterStart'),
    fahrten: (n) => (n === 1 ? $t('wd.rueckblickDaten.fahrt') : $t('wd.rueckblickDaten.fahrten', { '#': n })),
    unterzeileStand: (jahr, tag, monat) => $t('wd.rueckblickDaten.stand', { jahr, tag, monat }),
    unterzeile: (jahr) => $t('wd.rueckblickDaten.mitWinterdex', { jahr }),
    satzKopf: (titel, jahr, zahl, n) =>
      n === 1 ? $t('wd.rueckblickDaten.mitWinterdexEinsatzDokumentiert', { titel, jahr, zahl }) : $t('wd.rueckblickDaten.mitWinterdexEinsaetzeDokumentier', { titel, jahr, zahl, '#': n }),
    satzKopfStand: (titel, jahr, tag, monat, zahl, n) =>
      n === 1
        ? $t('wd.rueckblickDaten.mitWinterdexStandEinsatz', { titel, jahr, tag, monat, zahl })
        : $t('wd.rueckblickDaten.mitWinterdexStandEinsaetze', { titel, jahr, tag, monat, zahl, '#': n }),
    satzMassnahme: (massnahme) => $t('wd.rueckblickDaten.amHaeufigsten', { massnahme }),
    satzMenge: (menge, mittel) => (mittel ? $t('wd.rueckblickDaten.gestreutMeist', { menge, mittel: mittelText(mittel) }) : $t('wd.rueckblickDaten.gestreut2', { menge })),
    teilen: (monat, zahl, n, adresse) =>
      n === 1
        ? $t('wd.rueckblickDaten.meinImWinterdienstEinsatz', { monat, zahl, adresse })
        : $t('wd.rueckblickDaten.meinImWinterdienstEinsaetze', { monat, zahl, adresse, '#': n }),
    bildKopf: $t('wd.rueckblickDaten.monatsrueckblick'),
    dokumentiert: (n) => (n === 1 ? $t('wd.rueckblickDaten.einsatzDokumentiert') : $t('wd.rueckblickDaten.einsaetzeDokumentiert', { '#': n })),
    davonFahrten: (zahl, n) => (n === 1 ? $t('wd.rueckblickDaten.davonFahrt', { zahl }) : $t('wd.rueckblickDaten.davonFahrten', { zahl, '#': n })),
    jeTag: $t('wd.rueckblickDaten.einsaetzeJeTag'),
    tageSpanne: (tage) => $t('wd.rueckblickDaten.t1', { tage }),
    amHaeufigsten: $t('wd.rueckblickDaten.amHaeufigsten2'),
    gestreut: (mittel) => (mittel ? $t('wd.rueckblickDaten.gestreutMeist2', { mittel: mittelText(mittel) }) : $t('wd.rueckblickDaten.gestreut')),
    meist: (mittel) => $t('wd.rueckblickDaten.meist', { mittel: mittelText(mittel) }),
    fuss: $t('wd.rueckblickDaten.dokumentiertMitWinterdex'),
  });
}
rueckblickTexteSetzen();
modulText(rueckblickTexteSetzen);

/** f in der Berichtssprache des Betriebs (Bild und Satz zum Teilen); ohne Betrieb in der Sprache der Oberfläche */
export function rbImBericht<T>(org: BerichtsBetrieb | null | undefined, f: () => T): T {
  return org ? (imBericht(org, f) as T) : f();
}

/** Das Bild als SVG-Text in der Berichtssprache des Betriebs */
export const rueckblickSvgFuer = (org: BerichtsBetrieb | null | undefined, r: Rueckblick, o: { wir?: boolean } = {}): string =>
  rbImBericht(org, () => rueckblickSvg(r, o));

const SEITE = 1000;

/** Adresse „?monat=2026-11“ → Monat (nur gültige, nicht in der Zukunft, höchstens 12 zurück) */
export function monatAusAdresse(s: string | null, jetzt: RbMonat): RbMonat | null {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? '');
  if (!m) return null;
  const mo = { j: Number(m[1]), m: Number(m[2]) };
  if (mo.m < 1 || mo.m > 12) return null;
  const i = (x: RbMonat) => x.j * 12 + x.m;
  return i(mo) > i(jetzt) || i(mo) < i(monatPlus(jetzt, -12)) ? null : mo;
}

async function alleZeilen<T>(sb: SupabaseClient, tabelle: 'operation' | 'route_run', spalten: string, org: string, von: number, bis: number): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0, seite = 0; ; seite++) {
    if (seite >= 200) throw new Error($t('wd.rueckblickDaten.zuVieleEintraegeFuer'));
    const { data, error } = await sb
      .from(tabelle)
      .select(spalten)
      .eq('org_id', org)
      .gte('started_at', new Date(von).toISOString())
      .lt('started_at', new Date(bis).toISOString())
      .order('started_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + SEITE - 1);
    if (error) throw error;
    const got = (data as T[] | null) ?? [];
    if (got.length === 0) break;
    out.push(...got);
    from += got.length;
  }
  return out;
}

const tabelleFehlt = (e: unknown): boolean => {
  const x = e as { code?: string; message?: string } | null;
  return !!x && (x.code === '42P01' || x.code === 'PGRST205' || /does not exist|could not find the table/i.test(x.message ?? ''));
};

/** Rückblick eines Monats (mit Vergleich zum Vormonat). Wirft bei Netz-/Serverfehlern (LoadGuard zeigt sie). */
export async function ladeRueckblick(sb: SupabaseClient, orgId: string, mo: RbMonat, jetzt = Date.now(), tz: string = RB_ZONE): Promise<Rueckblick> {
  const von = monatsGrenzen(monatPlus(mo, -1), tz).von;
  const bis = monatsGrenzen(mo, tz).bis;
  const [ops, fahrten] = await Promise.all([
    alleZeilen<RbEinsatz>(sb, 'operation', 'id, property_id, started_at, action, grit_material, grit_amount, canceled', orgId, von, bis),
    alleZeilen<RbFahrt>(sb, 'route_run', 'id, started_at, action, grit_material, grit_amount, canceled, track_length_m', orgId, von, bis).catch((e) => {
      if (tabelleFehlt(e)) return [] as RbFahrt[];
      throw e;
    }),
  ]);
  return rueckblickRechnen(mo, ops, fahrten, { vormonat: einsaetzeIm(monatPlus(mo, -1), ops, fahrten, tz), stand: jetzt, tz });
}

/** Das Bild als PNG (1080 × 1350) — SVG über ein Bild in eine Leinwand. Browser-Schrift statt Webfont (geht im SVG-Bild nicht). */
export async function rueckblickPng(r: Rueckblick, opts: { wir?: boolean; org?: BerichtsBetrieb | null } = {}): Promise<Blob> {
  const svg = rueckblickSvgFuer(opts.org, r, { wir: opts.wir });
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const bild = new Image();
    bild.decoding = 'async';
    await new Promise<void>((ok, fehler) => {
      bild.onload = () => ok();
      bild.onerror = () => fehler(new Error($t('wd.rueckblickDaten.bildKonnteNichtErstellt')));
      bild.src = url;
    });
    const c = document.createElement('canvas');
    c.width = RB_BREITE;
    c.height = RB_HOEHE;
    const ctx = c.getContext('2d');
    if (!ctx) throw new Error($t('wd.rueckblickDaten.bildKonnteNichtErstellt'));
    ctx.drawImage(bild, 0, 0, RB_BREITE, RB_HOEHE);
    const fehlerText = $t('wd.rueckblickDaten.bildKonnteNichtErstellt');
    return await new Promise<Blob>((ok, fehler) => c.toBlob((b) => (b ? ok(b) : fehler(new Error(fehlerText))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** PNG herunterladen: „winterdex-rueckblick-2026-11.png“ */
export async function rueckblickHerunterladen(r: Rueckblick, opts: { wir?: boolean; org?: BerichtsBetrieb | null } = {}): Promise<void> {
  const blob = await rueckblickPng(r, opts);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = rbDateiname(r.monat);
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
