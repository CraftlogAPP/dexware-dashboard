// Wetter-Guide im Dashboard (Bauplan P4-Teil „Team-Seite“, G8, 5.4) — Laden + feste Texte. Reine Rechnung bis auf die
// zwei Abrufe; getestet in tests/wetter-dashboard.test.mjs.
//
// Mitteilungsarten (G8): NUR JE GERÄT — jede Person stellt sie auf ihrem Handy ein (App → set_push_arten mit dem eigenen
// Push-Token). Der Browser hat keinen Push-Token, Inhaber können Mitarbeitern keine Arten vorgeben (Arbeitsrecht 5.4).
// Je Betrieb gibt es nur die Uhrzeit der Frühwarnung (org.glaette_morgen_zeit, glaetteZeit.ts). Deshalb ruft das Dashboard
// set_push_arten bewusst NICHT auf, sondern zeigt:
//   · wetter_guide_geraete(p_org) — nur Inhaber/Verwalter: je Mitglied aktiv | bekommt_keine | zustellung_fehlgeschlagen
//     (keine Uhrzeiten, keine Plattform, keine Tokens; „ausgeschaltet“ und „kein Handy“ werden nicht unterschieden),
//     seit NACHTRAG-NACHTS-WECKEN (03.12.2026) je Mitglied „nachts“: weckt WinterDex diese Person nachts? (Schalter
//     „Nachts wecken“ in der App; true/false, null = kein Handy) — fehlt das Feld (älterer Server), steht nichts da
//   · die letzten 10 Mitteilungen aus wetter_push — nur die freigegebenen Spalten (select('*') scheitert absichtlich)
// Fehlt der Nachtrag (NACHTRAG-WETTER-GUIDE), bleibt die Karte wie bisher (nur Uhrzeit).
import type { SupabaseClient } from '@supabase/supabase-js';
import { ladeHeuteNacht, rpcFehlt } from './heuteNachtDaten';
import { guideImAusland } from './wetterFaehig';
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type GeraetStatus = 'aktiv' | 'bekommt_keine' | 'zustellung_fehlgeschlagen';
export interface GuideGeraete {
  pro: boolean;
  aktiv: number;
  gesamt: number;
  /** nachts: weckt WinterDex diese Person nachts („Nachts wecken“)? null = kein Handy bzw. älterer Server (dann keine Angabe) */
  mitglieder: Array<{ name: string; rolle: string; status: GeraetStatus; nachts: boolean | null }>;
}
export interface GuideMitteilung {
  id: number;
  kart: string;
  titel: string | null;
  text: string | null;
  geraete: number | null;
  status: string;
  erstellt_at: string;
  gesendet_at: string | null;
}
export interface GuideStand {
  /** Nachtrag WETTER-GUIDE eingespielt (wetter_push lesbar) */
  live: boolean;
  /** null = nicht Inhaber/Verwalter oder nicht ladbar */
  geraete: GuideGeraete | null;
  /** null = gerade nicht ladbar */
  mitteilungen: GuideMitteilung[] | null;
}

/** Spalten, die der Server für Mitglieder freigibt (NACHTRAG-WETTER-GUIDE, grant select (…)) */
export const PUSH_SPALTEN = 'id, kart, titel, text, geraete, status, erstellt_at, gesendet_at';

const GERAET_STATUS: readonly GeraetStatus[] = ['aktiv', 'bekommt_keine', 'zustellung_fehlgeschlagen'];

export function geraeteLesen(x: unknown): GuideGeraete | null {
  if (typeof x !== 'object' || x === null) return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.mitglieder)) return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  return {
    pro: o.pro === true,
    aktiv: n(o.aktiv),
    gesamt: n(o.gesamt),
    mitglieder: o.mitglieder
      .filter((m): m is Record<string, unknown> => typeof m === 'object' && m !== null)
      .map((m) => ({
        name: typeof m.name === 'string' ? m.name : '—',
        rolle: typeof m.rolle === 'string' ? m.rolle : 'worker',
        status: (GERAET_STATUS as readonly unknown[]).includes(m.status) ? (m.status as GeraetStatus) : 'bekommt_keine',
        nachts: typeof m.nachts === 'boolean' ? m.nachts : null,
      })),
  };
}

/** Tabelle fehlt (Nachtrag nicht eingespielt) — PostgREST: PGRST205 / 42P01 */
const tabelleFehlt = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === 'PGRST205' || e.code === '42P01' || /could not find the table|does not exist/i.test(e.message ?? ''));

/** Wirft nie. `darf` = Inhaber/Verwalter (nur dann die Geräte-Übersicht — der Server prüft die Rolle selbst noch einmal). */
export async function ladeWetterGuide(sb: SupabaseClient, orgId: string, darf: boolean): Promise<GuideStand> {
  const [push, ger] = await Promise.all([
    Promise.resolve(
      sb.from('wetter_push').select(PUSH_SPALTEN).eq('org_id', orgId).order('erstellt_at', { ascending: false }).limit(10),
    ).catch((e: unknown) => ({ data: null, error: { message: String(e) } })),
    darf
      ? Promise.resolve(sb.rpc('wetter_guide_geraete', { p_org: orgId })).catch((e: unknown) => ({ data: null, error: { message: String(e) }, status: 0 }))
      : Promise.resolve(null),
  ]);
  const pe = (push as { error: { code?: string; message?: string } | null }).error;
  if (tabelleFehlt(pe)) return { live: false, geraete: null, mitteilungen: null };
  const ge = ger as { data: unknown; error: { code?: string; message?: string } | null; status?: number } | null;
  if (ge?.error && rpcFehlt({ ...ge.error, status: ge.status })) return { live: false, geraete: null, mitteilungen: null };
  const rows = (push as { data: unknown }).data;
  return {
    live: true,
    geraete: ge && !ge.error ? geraeteLesen(ge.data) : null,
    mitteilungen: !pe && Array.isArray(rows) ? (rows as GuideMitteilung[]) : null,
  };
}

/**
 * Wetter-Guide für diesen Betrieb freigegeben? Erst dann zeigt das Dashboard Wetter-Guide-Teile (Geräte, Mitteilungen):
 * Testbetrieb in karte_orgs bzw. Karte live (karte_live) oder Mitteilungsarten live geschaltet (guide_live_arten).
 * Vorher (Schatten/Testbetrieb) sehen Kunden nichts Neues — die Freischaltung macht Alex (Einbau Schritt 5).
 */
export async function guideFreigegeben(sb: SupabaseClient, orgId: string): Promise<boolean> {
  const l = await ladeHeuteNacht(sb, orgId);
  return l.art === 'ok' && (l.d.karte_live || l.d.guide_live_arten.length > 0);
}

/** Nur die Geräte-Übersicht (Karte „Heute Nacht“: „Wetter-Guide aktiv auf X von Y Handys“). Wirft nie; null = nicht da. */
export async function ladeGeraete(sb: SupabaseClient, orgId: string): Promise<GuideGeraete | null> {
  try {
    const { data, error } = await sb.rpc('wetter_guide_geraete', { p_org: orgId });
    return error ? null : geraeteLesen(data);
  } catch {
    return null;
  }
}

/** Begriffe (G10): Wetter-Guide = Oberbegriff; K2 Glätte-Frühwarnung; K1 Vorabend-Lage */
export const ART_NAME: Record<string, string> = {
  get K1() { return $t('wd.wetterGuide.vorabendLage'); },
  get K2() { return $t('wd.wetterGuide.glaetteFruehwarnung'); },
  get K4() { return $t('wd.wetterGuide.schneeKommt'); },
  get K5() { return $t('wd.wetterGuide.achtungGlatteis'); },
  get K7() { return $t('wd.wetterGuide.schneefallVorbei'); },
  get K8() { return $t('wd.wetterGuide.updateSchneefall'); },
  get K9() { return $t('wd.wetterGuide.amtlicheWarnung'); },
  get K10() { return $t('wd.wetterGuide.schneeWecker'); },
  get TEST() { return $t('wd.wetterGuide.test'); },
};
export const STATUS_WORT: Record<string, string> = {
  get gesendet() { return $t('wd.wetterGuide.gesendet'); },
  get vorgemerkt() { return $t('wd.wetterGuide.wirdGesendet'); },
  get fehler() { return $t('wd.wetterGuide.nichtGesendetFehler'); },
  get keine_geraete() { return $t('wd.wetterGuide.keinHandyAngemeldet'); },
};
export const GERAET_WORT: Record<GeraetStatus, string> = {
  get aktiv() { return $t('wd.wetterGuide.aktiv'); },
  get bekommt_keine() { return $t('wd.wetterGuide.bekommtKeine'); },
  get zustellung_fehlgeschlagen() { return $t('wd.wetterGuide.zustellungFehlgeschlagen'); },
};

/** Haftung (Bauplan 5.4, wortgleich mit der App) */
const $HAFTUNG = () => $t('wd.wetterGuide.derWetterGuideIst');
export let HAFTUNG = $HAFTUNG();
$modulText(() => (HAFTUNG = $HAFTUNG()));
/**
 * Namensnennung CC BY 4.0, wortgleich mit dem Quellenverzeichnis im WinterDex-Impressum (winterdex-web, Fassung B1 vom
 * 27.11.2026, veröffentlicht mit dem Umschalten [G-U1]): Vorhersagen für Orte in Deutschland und der Schweiz aus dem
 * DWD-Modell ICON-D2, Messwerte, Straßenwetter (SWSMOS), amtliche Warnungen und Schnee-Wecker in Deutschland vom DWD, Messwerte in der Schweiz von MeteoSchweiz,
 * Österreich GeoSphere Austria; Open-Meteo nur noch für Momentwerte im Einsatz, ersatzweise und in älteren Nachweisen.
 * Letzte Zeile: Copernicus-Vermerk für die Höhen (WorldDEM-30/GLO-30), wortgleich mit dem Impressum (Stufe A0) — mit der
 * Höhenkorrektur hk1 rechnet die Bewertung ab [G-U1] mit diesen Höhen. Die Karte „Heute Nacht“ nennt ihre Quelle in der
 * eigenen Fußzeile (Server quelle_text, sonst quelle — heuteNachtDaten.ts fussZeile). Gemeindegrenzen (BKG, über den DWD):
 * Pflicht-Vermerk für die Gemeinde-Zuordnung der Orte in Deutschland (Schnee-Wecker), wortgleich mit dem Impressum.
 */
const $QUELLEN = () => [
  $t('wd.wetterGuide.datenquelleGeosphereAustriaData'),
  $t('wd.wetterGuide.datenbasisDeutscherWetterdienstE'),
  $t('wd.wetterGuide.gemeindegrenzenGeobasisDeBkg'),
  $t('wd.wetterGuide.quelleMeteoschweizOpendatadocsMe'),
  $t('wd.wetterGuide.wetterdatenOpenMeteoCom'),
  $t('wd.wetterGuide.hoehenangabenFuerDieWetterberech'),
];
export let QUELLEN = $QUELLEN();
$modulText(() => (QUELLEN = $QUELLEN()));
/** Eine Zeile unter der Mitteilungsliste (die Mitteilungen des Schnee-Weckers stammen auch vom DWD bzw. von MeteoSchweiz) */
const $QUELLEN_ZEILE = () => $t('wd.wetterGuide.datenquellenGeosphereAustriaDate');
export let QUELLEN_ZEILE = $QUELLEN_ZEILE();
$modulText(() => (QUELLEN_ZEILE = $QUELLEN_ZEILE()));

/**
 * Betriebe in Deutschland (org.land = 'DE', 16.12.2026): Vorhersage, Messwerte, Straßenwetter und amtliche Warnungen kommen
 * dort vom Deutschen Wetterdienst — deshalb steht der DWD zuerst (samt Gemeindegrenzen), GeoSphere Austria danach mit dem
 * Zusatz, wofür sie in Deutschland noch dient (Schnee-Wecker; Wetterverlauf mit Pro im GeoSphere-Gitter). Die
 * Vermerke von DWD, BKG, MeteoSchweiz, Open-Meteo und Copernicus bleiben wortgleich mit dem Impressum. Alle anderen Länder
 * (AT, CH, unbekannt) sehen Zeichen für Zeichen QUELLEN bzw. QUELLEN_ZEILE.
 */
const $GEOSPHERE_DE = () => $t('wd.wetterGuide.datenquelleGeosphereAustriaData2');
let GEOSPHERE_DE = $GEOSPHERE_DE();
$modulText(() => (GEOSPHERE_DE = $GEOSPHERE_DE()));
/** erst beim Aufruf zusammengestellt — die Liste folgt so dem Sprachwechsel (QUELLEN/GEOSPHERE_DE werden je Sprache neu gesetzt) */
const quellenDe = (): readonly string[] => [QUELLEN[1], QUELLEN[2], GEOSPHERE_DE, QUELLEN[3], QUELLEN[4], QUELLEN[5]];
const $QUELLEN_ZEILE_DE = () => $t('wd.wetterGuide.datenbasisDeutscherWetterdienstE2');
let QUELLEN_ZEILE_DE = $QUELLEN_ZEILE_DE();
$modulText(() => (QUELLEN_ZEILE_DE = $QUELLEN_ZEILE_DE()));

/**
 * Betriebe außerhalb von DE/AT/CH (18.12.2026): dort rechnet der Wetter-Guide nur mit Vorhersagen des Deutschen
 * Wetterdienstes (CC BY 4.0; welches Verfahren, steht an der Karte) — keine Dienste nennen, deren Daten dort nicht verwendet werden, und klar sagen: keine
 * amtliche Warnung des Landes (wortgleich mit der App, heuteNacht.quellen.textAusland).
 */
const $QUELLEN_ZEILE_AUSLAND = () => $t('wd.wetterGuide.datenbasisDwdAusland');
let QUELLEN_ZEILE_AUSLAND = $QUELLEN_ZEILE_AUSLAND();
$modulText(() => (QUELLEN_ZEILE_AUSLAND = $QUELLEN_ZEILE_AUSLAND()));

const $QUELLEN_ZEILE_AUSLAND_MESSUNG = () => $t('wd.wetterGuide.datenbasisDwdAuslandMessung');
let QUELLEN_ZEILE_AUSLAND_MESSUNG = $QUELLEN_ZEILE_AUSLAND_MESSUNG();
$modulText(() => (QUELLEN_ZEILE_AUSLAND_MESSUNG = $QUELLEN_ZEILE_AUSLAND_MESSUNG()));

/** Quellen unter „Hinweis und Datenquellen“ je Land des Betriebs (org.land, ISO-Code): 'DE' → DWD zuerst, sonst QUELLEN. */
export function quellenFuer(land: string | null | undefined): readonly string[] {
  return land === 'DE' ? quellenDe() : QUELLEN;
}
/** Quellenzeile unter der Mitteilungsliste je Land des Betriebs: 'DE' → DWD zuerst, Ausland → DWD, sonst QUELLEN_ZEILE. */
export function quellenZeileFuer(land: string | null | undefined, messungen = false): string {
  return land === 'DE' ? QUELLEN_ZEILE_DE : guideImAusland(land) ? (messungen ? QUELLEN_ZEILE_AUSLAND_MESSUNG : QUELLEN_ZEILE_AUSLAND) : QUELLEN_ZEILE;
}

/** Wie die Arten je Handy eingestellt werden (G8) — Dashboard schaltet nichts */
const $ARTEN_HINWEIS = () => $t('wd.wetterGuide.welcheMitteilungenEinHandy');
export let ARTEN_HINWEIS = $ARTEN_HINWEIS();
$modulText(() => (ARTEN_HINWEIS = $ARTEN_HINWEIS()));

/** „Bekommt keine“ unterscheidet bewusst nicht zwischen „kein Handy“ und „ausgeschaltet“ */
const $GERAETE_HINWEIS = () => $t('wd.wetterGuide.bekommtKeineHeisstKein');
export let GERAETE_HINWEIS = $GERAETE_HINWEIS();
$modulText(() => (GERAETE_HINWEIS = $GERAETE_HINWEIS()));

/** „Nachts wecken“ (03.12.2026): was „weckt nachts: nein“ bedeutet — die Person stellt das selbst in der App ein */
const $NACHTS_HINWEIS = () => $t('wd.wetterGuide.wecktNachtsNeinHeisst');
export let NACHTS_HINWEIS = $NACHTS_HINWEIS();
$modulText(() => (NACHTS_HINWEIS = $NACHTS_HINWEIS()));
/** Wort je Mitglied; null → nichts anzeigen */
export const nachtsWort = (n: boolean | null): string | null => (n === null ? null : n ? $t('wd.wetterGuide.wecktNachtsJa') : $t('wd.wetterGuide.wecktNachtsNein'));

export type Bewertung = 'nicht' | 'betriebsvereinbarung';

/**
 * Vorlage „Mitarbeiter-Info“ (Bauplan 5.4) mit Betrieb und Anschrift. `bewertung`: Leistungsbewertung „nicht“ oder „nur
 * nach Betriebsvereinbarung vom …“ (Datum frei; leer → Platzhalter „…“).
 */
export function mitarbeiterInfo(betrieb: string, anschrift: string | null, bewertung: Bewertung, bvDatum = ''): string {
  const wer = [betrieb.trim(), anschrift?.trim()].filter(Boolean).join(', ');
  const bew = bewertung === 'nicht' ? 'nicht' : $t('wd.wetterGuide.nurNachBetriebsvereinbarungVom', { w: bvDatum.trim() || '…' });
  return (
    $t('wd.wetterGuide.winterdexSpeichertBeimDokumentie') +
    $t('wd.wetterGuide.beimStreckeFahrenDen') +
    $t('wd.wetterGuide.objektZBEnde') +
    $t('wd.wetterGuide.versicherungenVerantwortlichEine', { w: wer || '…', bew }) +
    // Seite heißt ab App 0.7.15 (vc47) „Mitteilungen“ — eine veröffentlichte App mit „Einstellungen → Wetter-Guide“ gab es nie
    $t('wd.wetterGuide.wetterHinweiseAufIhrem')
  );
}
