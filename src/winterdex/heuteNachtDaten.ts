// Karte „Heute Nacht“ (Wetter-Guide P2, Bauplan 5.3) — Laden + reine Rechnung (Name bewusst nicht heuteNacht.ts: neben
// HeuteNacht.tsx verwechselt Windows/Vite sonst die Dateien, Memory windows-gross-klein). EIN Datenweg für App, Dashboard und
// Dexware-Modul: RPC heute_nacht(p_org) (Vertrag v1, WinterDex/supabase/NACHTRAG-WETTER-KARTE-2026-11-26.sql, G2).
//   · Sichtbar nur, wenn der SERVER es erlaubt (karte_live: karte_modus 'live' oder Betrieb in karte_orgs) — nie im Client
//     entschieden. Fehlt die RPC (Nachtrag nicht eingespielt) oder antwortet sie null (kein Mitglied): keine Karte.
//   · Paywall (Bauplan 2a): die Karte sieht jeder; „ereignisse“ schickt der Server nur mit Pro/Probe (wg_pro_stand) — der
//     Client zeigt sie nur, wenn sie da sind. Ob Mitteilungen aufs Handy kommen, entscheidet ebenfalls nur der Server.
//   · null heißt IMMER „unbekannt“, nie grün. Lage-Satz und Gründe kommen fertig vom Server (texte.ts im Worker); hier
//     stehen nur die festen Sätze aus Bauplan 5.3 (Ampel-Wörter, Morgen-Satz, Zustände, Fußzeile).
//   · Uhrzeiten in der Ortszeit des Betriebs (nachweisZone), nie per toISOString (Datums-Regeln).
// Getestet in tests/wetter-dashboard.test.mjs (Fixture = echte Antwort der PGlite-Probe aus WinterDex wetter-karte.test).
import { sprache } from '../i18n/index.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import { ANBIETER_REIHE, dwdVermerk, istDwdKennung, karteQuelleText, modellName, nennungen, weitereQuellen } from './wetterQuelle';
import { AUSLAND_GUIDE_ARTEN, faehigFuer, serverSaetzeZeigen } from './wetterFaehig';
import { niederschlagZahl, schneeWert, tempWert, usMasse } from '../lib/masse.ts';
import { $t, $gebiet, $modulText } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export type Ampel = 0 | 1 | 2 | 3;
export type HnArt = 'trocken' | 'schnee' | 'schneeregen' | 'regen' | 'gefrierend';

export interface HnStunde {
  ts: string;
  t: number | null;
  mm: number | null;
  schnee_cm: [number, number] | null;
  art: HnArt | null;
  ampel: Ampel | null;
  /** Wetter-Detail (NACHTRAG-WETTER-DETAIL, optional): Glätte-Art der Stunde als Code (ein Buchstabe, später = schwerer); sonst null */
  grund: string | null;
}
export type HnUmfang = 'stellenweise' | 'verbreitet';
/** Eine Phase des Verlaufs (heute_nacht.glaette.phasen) — Texte fertig vom Server (backend/src/wetter/texte.ts). */
export interface HnPhase {
  von: string;
  bis: string;
  g: string;
  titel: string;
  umfang: HnUmfang | null;
  werte: string;
}
/**
 * Wetter-Detail (Worker GD1 + NACHTRAG-WETTER-DETAIL, wie App heuteNacht.ts Glaette): Art der Glätte der nächsten 12 Std. —
 * Art-Zeile, Verlauf in Phasen, Streumittel-Hinweis, Grenze der Rechnung, Erklärung der Umfang-Wörter, Titel je Code.
 * Fehlt (ältere Server-Fassung) → null, die Karte bleibt wie bisher.
 */
export interface HnGlaette {
  g: string | null;
  titel: string | null;
  umfang: HnUmfang | null;
  satz: string | null;
  phasen: HnPhase[];
  streu: string | null;
  grenze: string | null;
  umfang_text: Partial<Record<HnUmfang, string>>;
  arten: Record<string, { titel: string; umfang: HnUmfang | null }>;
}
/** Lage-Art (Heute-Nacht Stufe 2, heute_nacht.lage_art): b bestehende · n neue · bn beide · t Schmelzwasser kann überfrieren. */
export type HnLaCode = 'b' | 'n' | 'bn' | 't';
/**
 * Lage-Art (Worker LA1 + NACHTRAG-WETTER-LAGEART, wie App heuteNacht.ts): welche Lage es ist — bestehende Glätte (Altschnee/
 * Eis bei Dauerfrost, kein Niederschlag), neue Glätte (Schnee, Nässe, Reif) oder Schmelzwasser nach Tauwetter —, mit Satz,
 * Grundlage (Tageswerte der letzten Tage) und dem festen Hinweis „Kontrolle vor Ort“. Alle Texte vom Server; fehlt (ältere
 * Server-Fassung) → null, die Karte bleibt wie bisher.
 */
export interface HnLageArt {
  k: HnLaCode;
  titel: string;
  satz: string | null;
  grundlage: string | null;
  vor_ort: string | null;
  /** Dauerfrost seit so vielen Tagen (nur Information; steht schon im Satz) */
  f: number | null;
}
export interface HnAmtlich {
  typ: number;
  stufe: number;
  von: string | null;
  bis: string | null;
  text: string | null;
  gemeinde: string | null;
}
export interface HnEreignis {
  art: string;
  status: string;
  beginn: string | null;
  ende: string | null;
  menge_klasse: number | null;
  objekte: number | null;
  strecken: number | null;
  gemeinde: string | null;
  mitteilung: { art: string | null; at: string | null; titel: string | null; text: string | null } | null;
}
export interface HeuteNacht {
  v: 1;
  karte_live: boolean;
  stand_at: string | null;
  quelle: 'geosphere' | 'open-meteo' | 'gemischt' | null;
  /**
   * quellen/quelle_text (NACHTRAG-WETTER-STAATLICH Teil A, optional — wie App vc48): Quellwerte der gezeigten Zellen und
   * die fertige Fußzeile vom Server (wg_quelle_text). Fehlen sie (ältere SQL-Fassung), gilt nur `quelle` wie bisher. Für
   * staatliche Daten liefert der Server `quelle` = null — die Quelle steht dann nur in quelle_text.
   */
  quellen: string[];
  quelle_text: string | null;
  /** Wetter im Ausland (optional): Vorhersage-Verfahren laut Server (`ausland.modell`), gezeigt in der Quellenzeile aus fuerLand */
  ausland_modell?: string;
  /** Wetter im Ausland (optional): fertige Nennungen weiterer Quellen laut Server (`ausland.nennungen`) */
  ausland_nennungen?: string[];
  /** Wetter im Ausland (optional): Quellen nur der Mitteilungen (`ausland.nennungen_guide`, z. B. Flughafen-Messungen) — nicht auf der Karte */
  ausland_nennungen_guide?: string[];
  /**
   * Mindestens ein Ort ist mit der Höhe des Wettermodells gerechnet (Orte außerhalb DE/AT/CH, 18.12.2026) — unabhängig davon, wo
   * der Betrieb sitzt. Fehlt bei Betrieben nur mit Orten in DE/AT/CH. Nur für den Satz am Quellen-Hinweis (hoehenHinweis).
   */
  hoehe_modell?: true;
  /** Wetter im Ausland (optional, nur Europa): `ausland.frost` — erste Stunde der nächsten 12 mit höchstens +1 °C, tiefste Temperatur */
  ausland_frost?: { ab: string; t: number };
  /** nur fuerLand: derselbe Wert für die Zeile „Frost möglich“ (frostZeile) */
  frost?: { ab: string; t: number };
  /** nur fuerLand: weitere Quellen hinter dem Satz zum DWD (wetterQuelle.ts weitereQuellen) */
  weitere_quellen?: string[];
  /** nur fuerLand: der Server hat für die Orte keinen einzigen Wert (neuer Ort, Wetterdienst gestört) */
  ohne_werte?: boolean;
  gebiet: { name: string | null; zellen: number; objekte: number; strecken: number; spanne_km: number | null };
  stunden: HnStunde[];
  ampel_gesamt: Ampel | null;
  lage: { satz: string | null; betroffen_orte: string | null };
  morgen: { zeit: string; erwartet: 'ja' | 'nein' | 'knapp' | null; grund: string | null; gesendet_at: string | null; pro: boolean };
  je_ort: Array<{ art: 'objekt' | 'strecke'; ref_id: string; ampel: Ampel | null; grund: string | null }>;
  amtlich: HnAmtlich[] | null;
  ohne_standort_n: number;
  guide_live_arten: string[];
  guide_gestoert_seit: string | null;
  letzte_mitteilung: { art: string | null; at: string | null; geraete: number | null } | null;
  /** nur mit Pro/Probe (Server); sonst null */
  ereignisse: HnEreignis[] | null;
  /** Wetter-Detail (optional, siehe HnGlaette) */
  glaette: HnGlaette | null;
  /** Heute-Nacht Stufe 2 (optional, siehe HnLageArt) */
  lage_art: HnLageArt | null;
}

// ---------------------------------------------------------------------------------------------- Lesen (defensiv)

const istObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const zahl = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : typeof x === 'string' && x.trim() !== '' && Number.isFinite(Number(x)) ? Number(x) : null);
const text = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const ampel = (x: unknown): Ampel | null => {
  const n = zahl(x);
  return n === 0 || n === 1 || n === 2 || n === 3 ? n : null;
};
const ARTEN: readonly HnArt[] = ['trocken', 'schnee', 'schneeregen', 'regen', 'gefrierend'];
/** Fußzeilen-Text vom Server: eine Zeile, höchstens 300 Zeichen (sonst wie bisher aus `quelle`). */
const quellText = (x: unknown): string | null => {
  const t = typeof x === 'string' ? x.replace(/\s+/g, ' ').trim() : '';
  return t && t.length <= 300 ? t : null;
};
const art = (x: unknown): HnArt | null => (typeof x === 'string' && (ARTEN as readonly string[]).includes(x) ? (x as HnArt) : null);

/** Antwort des Servers → Vertrag v1; unbekannte Fassung oder kaputte Antwort → null (dann keine Karte, nie ein Absturz). */
export function heuteNachtLesen(x: unknown): HeuteNacht | null {
  if (!istObj(x) || x.v !== 1) return null;
  const g = istObj(x.gebiet) ? x.gebiet : {};
  const l = istObj(x.lage) ? x.lage : {};
  const m = istObj(x.morgen) ? x.morgen : {};
  const erw = m.erwartet === 'ja' || m.erwartet === 'nein' || m.erwartet === 'knapp' ? m.erwartet : null;
  const q = x.quelle === 'geosphere' || x.quelle === 'open-meteo' || x.quelle === 'gemischt' ? x.quelle : null;
  const lm = istObj(x.letzte_mitteilung) ? x.letzte_mitteilung : null;
  // ausland_modell: dieselbe Angabe im gemerkten Stand dieses Browsers (dort liegt sie schon gelesen)
  const modell = modellName((istObj(x.ausland) ? x.ausland.modell : null) ?? x.ausland_modell);
  const weitere = nennungen((istObj(x.ausland) ? x.ausland.nennungen : null) ?? x.ausland_nennungen);
  const guide = nennungen((istObj(x.ausland) ? x.ausland.nennungen_guide : null) ?? x.ausland_nennungen_guide);
  const frost = frostLesen((istObj(x.ausland) ? x.ausland.frost : null) ?? x.ausland_frost);
  return {
    v: 1,
    karte_live: x.karte_live === true,
    stand_at: text(x.stand_at),
    quelle: q,
    quellen: Array.isArray(x.quellen) ? x.quellen.filter((s): s is string => typeof s === 'string' && s.length <= 40).slice(0, 12) : [],
    quelle_text: quellText(x.quelle_text),
    ...(modell ? { ausland_modell: modell } : null),
    ...(weitere.length ? { ausland_nennungen: weitere } : null),
    ...(guide.length ? { ausland_nennungen_guide: guide } : null),
    ...(frost ? { ausland_frost: frost } : null),
    ...(x.hoehe_modell === true ? { hoehe_modell: true as const } : null),
    gebiet: {
      name: text(g.name),
      zellen: zahl(g.zellen) ?? 0,
      objekte: zahl(g.objekte) ?? 0,
      strecken: zahl(g.strecken) ?? 0,
      spanne_km: zahl(g.spanne_km),
    },
    stunden: (Array.isArray(x.stunden) ? x.stunden : []).filter(istObj).map((s) => {
      const sc = Array.isArray(s.schnee_cm) && s.schnee_cm.length === 2 ? [zahl(s.schnee_cm[0]), zahl(s.schnee_cm[1])] : null;
      return {
        ts: String(s.ts ?? ''),
        t: zahl(s.t),
        mm: zahl(s.mm),
        schnee_cm: sc && sc[0] !== null && sc[1] !== null ? [sc[0], sc[1]] : null,
        art: art(s.art),
        ampel: ampel(s.ampel),
        grund: typeof s.grund === 'string' && /^[a-z]$/.test(s.grund) ? s.grund : null,
      } satisfies HnStunde;
    }).filter((s) => Number.isFinite(Date.parse(s.ts))),
    ampel_gesamt: ampel(x.ampel_gesamt),
    lage: { satz: text(l.satz), betroffen_orte: text(l.betroffen_orte) },
    morgen: { zeit: text(m.zeit) ?? '02:45', erwartet: erw, grund: text(m.grund), gesendet_at: text(m.gesendet_at), pro: m.pro === true },
    je_ort: (Array.isArray(x.je_ort) ? x.je_ort : [])
      .filter(istObj)
      .filter((o) => (o.art === 'objekt' || o.art === 'strecke') && typeof o.ref_id === 'string')
      .map((o) => ({ art: o.art as 'objekt' | 'strecke', ref_id: o.ref_id as string, ampel: ampel(o.ampel), grund: text(o.grund) })),
    amtlich: Array.isArray(x.amtlich)
      ? x.amtlich.filter(istObj).map((a) => ({ typ: zahl(a.typ) ?? 0, stufe: zahl(a.stufe) ?? 0, von: text(a.von), bis: text(a.bis), text: text(a.text), gemeinde: text(a.gemeinde) }))
      : null,
    ohne_standort_n: zahl(x.ohne_standort_n) ?? 0,
    guide_live_arten: Array.isArray(x.guide_live_arten) ? x.guide_live_arten.filter((a): a is string => typeof a === 'string') : [],
    guide_gestoert_seit: text(x.guide_gestoert_seit),
    letzte_mitteilung: lm ? { art: text(lm.art), at: text(lm.at), geraete: zahl(lm.geraete) } : null,
    // Paywall: nur wenn der Server eine Liste schickt (Pro/Probe) — null bleibt null
    ereignisse: Array.isArray(x.ereignisse)
      ? x.ereignisse.filter(istObj).map((e) => {
          const mi = istObj(e.mitteilung) ? e.mitteilung : null;
          return {
            art: String(e.art ?? ''),
            status: String(e.status ?? ''),
            beginn: text(e.beginn),
            ende: text(e.ende),
            menge_klasse: zahl(e.menge_klasse),
            objekte: zahl(e.objekte),
            strecken: zahl(e.strecken),
            gemeinde: text(e.gemeinde),
            mitteilung: mi ? { art: text(mi.art), at: text(mi.at), titel: text(mi.titel), text: text(mi.text) } : null,
          };
        })
      : null,
    glaette: glaetteLesen(x.glaette),
    lage_art: lageArtLesen(x.lage_art),
  };
}

/** Frost-Hinweis lesen (heute_nacht.ausland.frost). Unbrauchbar oder über +1 °C → null */
function frostLesen(x: unknown): { ab: string; t: number } | null {
  const t = istObj(x) ? zahl(x.t) : null;
  return istObj(x) && typeof x.ab === 'string' && Number.isFinite(Date.parse(x.ab)) && t !== null && t <= 1 ? { ab: x.ab, t } : null;
}

const umfangW = (x: unknown): HnUmfang | null => (x === 'stellenweise' || x === 'verbreitet' ? x : null);
/** Server-Text: eine Zeile, höchstens `max` Zeichen (sonst nicht zeigen — nie abgeschnitten raten). */
const zeileW = (x: unknown, max: number): string | null => {
  const t = typeof x === 'string' ? x.replace(/[^\S  ]+/g, ' ').trim() : '';
  return t && t.length <= max ? t : null;
};
/** Wetter-Detail lesen (heute_nacht.glaette) — gleiche Regeln wie App leseGlaette. Unbrauchbar → null. */
export function glaetteLesen(x: unknown): HnGlaette | null {
  if (!istObj(x)) return null;
  const phasen: HnPhase[] = (Array.isArray(x.phasen) ? x.phasen : [])
    .filter(istObj)
    .filter((p) => typeof p.von === 'string' && typeof p.bis === 'string' && Number.isFinite(Date.parse(p.von)) && Number.isFinite(Date.parse(p.bis)))
    .map((p) => ({
      von: p.von as string,
      bis: p.bis as string,
      g: typeof p.g === 'string' && /^([a-z]|-)$/.test(p.g) ? p.g : '-',
      titel: zeileW(p.titel, 60) ?? '',
      umfang: umfangW(p.umfang),
      werte: zeileW(p.werte, 200) ?? '',
    }))
    .filter((p) => !!p.titel)
    .slice(0, 12);
  const code = typeof x.g === 'string' && /^[a-z]$/.test(x.g) ? x.g : null;
  const titel = code ? zeileW(x.titel, 60) : null;
  const u = istObj(x.umfang_text) ? x.umfang_text : {};
  const arten: HnGlaette['arten'] = {};
  if (istObj(x.arten))
    for (const [k, v] of Object.entries(x.arten)) {
      const t = istObj(v) ? zeileW(v.titel, 60) : null;
      if (/^[a-z]$/.test(k) && t) arten[k] = { titel: t, umfang: istObj(v) ? umfangW(v.umfang) : null };
    }
  return {
    g: code && titel ? code : null,
    titel: code ? titel : null,
    umfang: code && titel ? umfangW(x.umfang) : null,
    satz: code && titel ? zeileW(x.satz, 220) : null,
    phasen,
    streu: zeileW(x.streu, 240),
    grenze: zeileW(x.grenze, 160),
    umfang_text: { stellenweise: zeileW(u.stellenweise, 120) ?? undefined, verbreitet: zeileW(u.verbreitet, 120) ?? undefined },
    arten,
  };
}

const LA_CODES: readonly HnLaCode[] = ['b', 'n', 'bn', 't'];
/** Lage-Art lesen (heute_nacht.lage_art). Unbekannter Code oder ohne Titel → null (Karte wie bisher), nie ein Absturz. */
export function lageArtLesen(x: unknown): HnLageArt | null {
  if (!istObj(x) || typeof x.k !== 'string' || !(LA_CODES as readonly string[]).includes(x.k)) return null;
  const titel = zeileW(x.titel, 60);
  if (!titel) return null;
  const f = zahl(x.f);
  return {
    k: x.k as HnLaCode,
    titel,
    satz: zeileW(x.satz, 260),
    grundlage: zeileW(x.grundlage, 260),
    vor_ort: zeileW(x.vor_ort, 200),
    f: f !== null && Number.isInteger(f) && f >= 0 && f <= 60 ? f : null,
  };
}

// ---------------------------------------------------------------------------------------------- Wetter im Ausland (18.12.2026)

/**
 * Was der Server für einen Betrieb außerhalb von DE/AT/CH liefert, zeigt das Dashboard als Vorhersage — ohne alles, was dort
 * nicht gilt: Frühwarnung/Morgen-Satz, amtliche Warnungen, Guide-Arten außer K4/K5/K7/K8 (gleiche Regel wie die App,
 * WinterDex mobile/src/lib/heuteNacht.ts fuerLand). In nicht-deutscher Oberfläche außerdem ohne die deutschen Sätze des
 * Servers (Lage-Satz, Glätte-Art, Verlauf, Lage-Art, Grund je Ort, Wortlaut der Ereignisse, Quellen-Text) — die Codes
 * (Stunden, Ampel) bleiben. Die Quelle bildet das Dashboard selbst, auch in deutscher Oberfläche: Die Vorhersage im Ausland
 * kommt vom Deutschen Wetterdienst → „Datenbasis: Deutscher Wetterdienst (Vorhersage ICON-EU)“, Name aus dem Server-Wert (modellName).
 * Nennt der Server einen anderen Dienst (z. B. Open-Meteo als Reserve), steht dieser da; weitere Quellen stehen so dahinter, wie
 * er sie nennt (weitereQuellen). Ohne einen einzigen Wert: keine Quelle, dafür „Wetter gerade nicht verfügbar“ (ohne_werte).
 * DE/AT/CH (und Deutsch ohne bekanntes Land): dasselbe Objekt unverändert zurück.
 */
export function fuerLand(d: HeuteNacht, land: string | null | undefined): HeuteNacht {
  const f = faehigFuer(land);
  if (f.glaetteWeckung) return d;
  const ohne = d.gebiet.zellen > 0 && d.ampel_gesamt === null && d.stunden.every((s) => s.ampel === null && s.t === null && s.mm === null && s.art === null);
  const weitere = ohne ? [] : weitereQuellen(d.quellen, d.ausland_nennungen);
  const x: HeuteNacht = {
    ...d,
    ...(weitere.length ? { weitere_quellen: weitere } : null),
    ...(ohne ? { ohne_werte: true } : d.ausland_frost ? { frost: d.ausland_frost } : null),
    morgen: { ...d.morgen, erwartet: null, grund: null, gesendet_at: null },
    amtlich: f.amtlicheWarnungen ? d.amtlich : null,
    guide_live_arten: d.guide_live_arten.filter((a) => AUSLAND_GUIDE_ARTEN.includes(a)),
    ereignisse: d.ereignisse && !f.amtlicheWarnungen ? d.ereignisse.filter((e) => e.art !== 'amtlich') : d.ereignisse,
  };
  // Quelle mit Lizenz (CC BY 4.0): im Ausland ist die Karte oft die einzige Stelle im Dashboard, die sie nennt. Ohne Angabe des
  // Servers stammen die Werte dort vom DWD.
  const andere = x.quelle === 'gemischt' || ANBIETER_REIHE.some((a) => a !== 'dwd' && (x.quellen.includes(a) || x.quelle === a));
  const nurOpenMeteo = x.quelle === 'open-meteo' || (!x.quelle && x.quellen.every((q) => q === 'open-meteo'));
  const dwd = !!x.ausland_modell || x.quellen.some(istDwdKennung) || !weitereQuellen(x.quellen, null).length;
  const dwdText = dwd ? dwdVermerk(modellName([x.ausland_modell, ...x.quellen.filter(istDwdKennung)])) : null;
  const quelleText = !andere ? dwdText : nurOpenMeteo ? $t('wd.standortWetterDaten.wetterdaten', { kurz: 'Open-Meteo.com (CC BY 4.0)' }) : null;
  if (serverSaetzeZeigen(land)) return { ...x, quelle_text: andere ? x.quelle_text ?? quelleText : quelleText };
  return {
    ...x,
    lage: { satz: null, betroffen_orte: null },
    quelle_text: quelleText,
    je_ort: x.je_ort.map((o) => ({ ...o, grund: null })),
    ereignisse: x.ereignisse?.map((e) => ({ ...e, mitteilung: e.mitteilung ? { ...e.mitteilung, titel: null, text: null } : null })) ?? null,
    glaette: x.glaette ? { ...x.glaette, titel: null, satz: null, umfang: null, phasen: [], streu: null, grenze: null, umfang_text: {}, arten: {} } : null,
    lage_art: null,
  };
}

/** Antwort von ladeHeuteNacht mit fuerLand (auch der letzte gemerkte Stand); DE/AT/CH unverändert dasselbe Objekt. */
export function ladungFuerLand(l: HnLadung, land: string | null | undefined): HnLadung {
  if (faehigFuer(land).glaetteWeckung) return l;
  if (l.art === 'ok') return { ...l, d: fuerLand(l.d, land) };
  return l.art === 'fehler' && l.alt ? { ...l, alt: { ...l.alt, d: fuerLand(l.alt.d, land) } } : l;
}

// ---------------------------------------------------------------------------------------------- Laden

export type HnLadung =
  /** Antwort da (karte_live sagt, ob gezeigt wird) */
  | { art: 'ok'; d: HeuteNacht; abgerufen: number }
  /** Netz/Server gestört — `alt` = letzter Stand dieses Browsers (≤ 12 Std.), sonst null */
  | { art: 'fehler'; alt: { d: HeuteNacht; abgerufen: number } | null; warLive: boolean }
  /** RPC fehlt (Nachtrag nicht eingespielt), kein Mitglied oder unbekannte Fassung → keine Karte */
  | { art: 'aus' };

const SPEICHER = (org: string) => `winterdex.heuteNacht.${org}`;
/** Merker „Karte war für diesen Betrieb freigegeben“ (ohne Ablauf) — nur dann zeigt ein Fehler überhaupt etwas */
const LIVE = (org: string) => `winterdex.heuteNacht.live.${org}`;
const ALT_MAX_MS = 12 * 3_600_000;

/** PostgREST meldet eine fehlende Funktion mit PGRST202 (bzw. 404) — dann gibt es die Karte (noch) nicht. */
export function rpcFehlt(err: { code?: string; status?: number; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === 'PGRST202' || err.code === '42883' || err.status === 404 || /could not find the function/i.test(err.message ?? '');
}

function merken(org: string, d: HeuteNacht, abgerufen: number) {
  try {
    localStorage.setItem(SPEICHER(org), JSON.stringify({ d, abgerufen }));
    localStorage.setItem(LIVE(org), '1');
  } catch {
    /* privater Modus / voll — die Karte geht trotzdem */
  }
}
function vergessen(org: string) {
  try {
    localStorage.removeItem(SPEICHER(org));
    localStorage.removeItem(LIVE(org));
  } catch {
    /* egal */
  }
}
function warLive(org: string): boolean {
  try {
    return localStorage.getItem(LIVE(org)) === '1';
  } catch {
    return false;
  }
}
export function letzterStand(org: string, jetzt = Date.now()): { d: HeuteNacht; abgerufen: number } | null {
  try {
    const roh = localStorage.getItem(SPEICHER(org));
    if (!roh) return null;
    const x = JSON.parse(roh) as { d?: unknown; abgerufen?: unknown };
    const d = heuteNachtLesen(x.d);
    const ab = zahl(x.abgerufen);
    if (!d || ab === null || jetzt - ab > ALT_MAX_MS || ab > jetzt + 60_000) return null;
    return { d, abgerufen: ab };
  } catch {
    return null;
  }
}

/**
 * heute_nacht(p_org) per POST (supabase.rpc; die RPC schreibt zuletzt_benutzt). Wirft nie. Ein erfolgreicher Stand wird
 * im Browser gemerkt (nur dieser Betrieb, höchstens 12 Std. gezeigt) — damit zeigt die Karte im Funkloch „Stand 16:40,
 * offline“ statt nichts. Ist die Karte für den Betrieb nicht freigegeben, wird nichts gemerkt.
 */
export async function ladeHeuteNacht(sb: SupabaseClient, orgId: string, jetzt = () => Date.now()): Promise<HnLadung> {
  try {
    const { data, error, status } = await sb.rpc('heute_nacht', { p_org: orgId });
    if (error) {
      if (rpcFehlt({ ...error, status })) return { art: 'aus' };
      return { art: 'fehler', alt: letzterStand(orgId, jetzt()), warLive: warLive(orgId) };
    }
    const d = heuteNachtLesen(data);
    if (!d) {
      vergessen(orgId);
      return { art: 'aus' };
    }
    const t = jetzt();
    if (d.karte_live) merken(orgId, d, t);
    else vergessen(orgId);
    return { art: 'ok', d, abgerufen: t };
  } catch {
    return { art: 'fehler', alt: letzterStand(orgId, jetzt()), warLive: warLive(orgId) };
  }
}

/**
 * Ein Abruf für mehrere Stellen derselben Seite (Morgen-Übersicht 02.12.2026: Kopf und Karte lesen dieselbe Antwort): läuft
 * für Client + Betrieb schon ein Abruf bzw. ist einer jünger als 20 s, kommt dieselbe Antwort — sonst wie ladeHeuteNacht.
 */
const geteilt = new WeakMap<SupabaseClient, Map<string, { p: Promise<HnLadung>; at: number }>>();
export const GETEILT_MS = 20_000;
export function ladeHeuteNachtGeteilt(sb: SupabaseClient, orgId: string, jetzt = () => Date.now()): Promise<HnLadung> {
  let je = geteilt.get(sb);
  if (!je) geteilt.set(sb, (je = new Map()));
  const e = je.get(orgId);
  const t = jetzt();
  if (e && t - e.at < GETEILT_MS && t >= e.at) return e.p;
  const p = ladeHeuteNacht(sb, orgId, jetzt);
  je.set(orgId, { p, at: t });
  return p;
}

// ---------------------------------------------------------------------------------------------- Zeit (Ortszeit)

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, o: Intl.DateTimeFormatOptions, key: string): Intl.DateTimeFormat {
  // Gebietsschema im Schlüssel: Nachweise in der Berichtssprache formatieren anders als die Oberfläche
  const loc = $gebiet('de-DE');
  const k = `${loc}|${tz}|${key}`;
  let f = fmtCache.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(loc, { timeZone: tz, ...o });
    fmtCache.set(k, f);
  }
  return f;
}
/** Uhrzeit „19:05“ in der Zone des Betriebs */
export function uhrzeit(ms: number, tz: string): string {
  return fmt(tz, { hour: '2-digit', minute: '2-digit', ...(sprache() === 'de' ? { hourCycle: 'h23' as const } : {}) }, sprache() === 'de' ? 'hm' : 'hm-ort').format(new Date(ms));
}
/** Teile in der Zone: Jahr, Monat, Tag, Stunde, Minute */
export function ortsTeile(ms: number, tz: string): { j: number; mo: number; t: number; h: number; mi: number } {
  const p: Record<string, number> = {};
  for (const x of fmt(tz, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }, 'teile').formatToParts(new Date(ms)))
    if (x.type !== 'literal') p[x.type] = Number(x.value);
  return { j: p.year, mo: p.month, t: p.day, h: p.hour % 24, mi: p.minute };
}
/** Wochentag als Zahl in der Zone (0 = Sonntag … 6 = Samstag) — für Vergleiche (der Name hängt an der Sprache) */
export function wochentagNr(ms: number, tz: string): number {
  const z = ortsTeile(ms, tz);
  return new Date(Date.UTC(z.j, z.mo - 1, z.t)).getUTCDay();
}
/**
 * Stunde(n) einer Spalte: „17“ bzw. „17–19“; mit 12-Std.-Uhr (USA) „5pm“ bzw. „5–7pm“ — „05“ sagte dort nicht, ob morgens
 * oder abends.
 */
export function stundenSpanne(von: number, bis: number | null, tz: string): string {
  const teil = (ms: number) => {
    const s = uhrzeit(ms, tz);
    const m = /^(\d{1,2})\D.*?([ap])\.?\s?m/i.exec(s);
    return m ? { z: String(Number(m[1])), h: `${m[2].toLowerCase()}m` } : { z: s.slice(0, 2), h: '' };
  };
  const a = teil(von);
  if (bis === null) return `${a.z}${a.h}`;
  const b = teil(bis);
  return a.h === b.h ? `${a.z}–${b.z}${b.h}` : `${a.z}${a.h}–${b.z}${b.h}`;
}
/** „Do“ (ohne Punkt) */
export function wochentag(ms: number, tz: string): string {
  return fmt(tz, { weekday: 'short' }, 'wt').format(new Date(ms)).replace(/\.$/, '');
}
/** „19:05“ heute, sonst „Mi 19:05“ */
export function standText(ms: number, jetzt: number, tz: string): string {
  const a = ortsTeile(ms, tz);
  const b = ortsTeile(jetzt, tz);
  const gleich = a.j === b.j && a.mo === b.mo && a.t === b.t;
  return gleich ? uhrzeit(ms, tz) : `${wochentag(ms, tz)} ${uhrzeit(ms, tz)}`;
}

/** Saison 1.10.–30.4. (Ortszeit) — dann ist die Karte immer da, sonst erst ab gelb. */
export function inSaison(jetzt: number, tz: string): boolean {
  const { mo } = ortsTeile(jetzt, tz);
  return mo >= 10 || mo <= 4;
}

/** Titel: 15:00–03:59 „Heute Nacht“, sonst „Heute“ (Bauplan 5.3). */
/** Titel der Karte in der Sprache der Oberfläche (hnTitel bleibt Kennzeichen) */
export function hnTitelText(jetzt: number, tz: string): string {
  return hnTitel(jetzt, tz) === 'Heute' ? $t('wd.heuteNachtDaten.heute') : $t('wd.heuteNachtDaten.heuteNacht');
}

export function hnTitel(jetzt: number, tz: string): 'Heute Nacht' | 'Heute' {
  const { h } = ortsTeile(jetzt, tz);
  return h >= 15 || h < 4 ? 'Heute Nacht' : 'Heute';
}

// ---------------------------------------------------------------------------------------------- Ampel

export interface AmpelAnzeige {
  wort: string;
  /** CSS-Stufe hn-a0 … hn-a3 bzw. hn-au (unbekannt) */
  klasse: string;
  /** kurzes Zeichen zusätzlich zur Farbe (nie nur Farbe) */
  zeichen: string;
}

/** Ampel-Wort (5.3): grün „Glätte unwahrscheinlich“ · gelb „Glätte möglich“ · orange „Glätte wahrscheinlich“ · rot
 * „Eisregen-Gefahr“ (gefrierender Regen in Sicht) bzw. „Starke Glätte“ · morgens bei Lage ab orange „Glätte jetzt“. */
export function ampelAnzeige(a: Ampel | null, opts: { eisregen?: boolean; jetztLage?: boolean } = {}): AmpelAnzeige {
  // gleiches Wort wie die App (heuteNacht.ts ampelWort) — eine Formensprache in App und Dashboard (01.12.)
  if (a === null) return { wort: $t('wd.heuteNachtDaten.glaetteUnbekannt'), klasse: 'hn-au', zeichen: '?' };
  if (a >= 2 && opts.jetztLage) return { wort: $t('wd.heuteNachtDaten.glaetteJetzt'), klasse: `hn-a${a}`, zeichen: '!' };
  if (a === 0) return { wort: $t('wd.heuteNachtDaten.glaetteUnwahrscheinlich'), klasse: 'hn-a0', zeichen: '✓' };
  if (a === 1) return { wort: $t('wd.heuteNachtDaten.glaetteMoeglich'), klasse: 'hn-a1', zeichen: '!' };
  if (a === 2) return { wort: $t('wd.heuteNachtDaten.glaetteWahrscheinlich'), klasse: 'hn-a2', zeichen: '!' };
  return { wort: opts.eisregen ? $t('wd.heuteNachtDaten.eisregenGefahr') : $t('wd.heuteNachtDaten.starkeGlaette'), klasse: 'hn-a3', zeichen: '!' };
}

const ART_RANG: Record<HnArt, number> = { trocken: 0, regen: 1, schneeregen: 2, schnee: 3, gefrierend: 4 };
export const ART_WORT: Record<HnArt, string> = {
  get trocken() { return $t('wd.heuteNachtDaten.trocken'); },
  get regen() { return $t('wd.heuteNachtDaten.regen'); },
  get schneeregen() { return $t('wd.heuteNachtDaten.schneeregen'); },
  get schnee() { return $t('wd.heuteNachtDaten.schnee'); },
  get gefrierend() { return $t('wd.heuteNachtDaten.gefrierenderRegen'); },
};

// ---------------------------------------------------------------------------------------------- Streifen

export interface HnSpalte {
  /** Beginn (ms) */
  von: number;
  /** Stunden in der Spalte (1 oder 2) */
  dauer: 1 | 2;
  t: number | null;
  mm: number | null;
  schnee: [number, number] | null;
  art: HnArt | null;
  ampel: Ampel | null;
  /** Wetter-Detail: höchste Glätte-Art der Stunden (Code) — null ohne Server-Detail */
  grund: string | null;
}

/** höchste Glätte-Art zweier Stunden (Buchstabe = Rang) */
const grundMax = (a: string | null, b: string | null): string | null => (a === null ? b : b === null ? a : a > b ? a : b);

/** Zwei Stunden zusammenlegen: Gefahr wird nie weggemittelt; grün/trocken nur, wenn beide bekannt sind. */
function zusammen(a: HnStunde, b: HnStunde | undefined): HnSpalte {
  const von = Date.parse(a.ts);
  if (!b) return { von, dauer: 1, t: a.t, mm: a.mm, schnee: a.schnee_cm, art: a.art, ampel: a.ampel, grund: a.grund ?? null };
  const amp = (() => {
    const x = [a.ampel, b.ampel];
    const max = Math.max(...x.map((v) => v ?? -1));
    if (max >= 1) return max as Ampel;
    return x.every((v) => v === 0) ? 0 : null;
  })();
  const artW = (() => {
    const x = [a.art, b.art];
    const r = Math.max(...x.map((v) => (v ? ART_RANG[v] : -1)));
    if (r >= 1) return (Object.keys(ART_RANG) as HnArt[]).find((k) => ART_RANG[k] === r)!;
    return x.every((v) => v === 'trocken') ? 'trocken' : null;
  })();
  const ts = [a.t, b.t].filter((v): v is number => v !== null);
  const mm = a.mm === null && b.mm === null ? null : Math.round(((a.mm ?? 0) + (b.mm ?? 0)) * 100) / 100;
  const sc = a.schnee_cm || b.schnee_cm ? ([(a.schnee_cm?.[0] ?? 0) + (b.schnee_cm?.[0] ?? 0), (a.schnee_cm?.[1] ?? 0) + (b.schnee_cm?.[1] ?? 0)].map((v) => Math.round(v * 10) / 10) as [number, number]) : null;
  return { von, dauer: 2, t: ts.length ? Math.min(...ts) : null, mm, schnee: sc, art: artW, ampel: amp, grund: grundMax(a.grund ?? null, b.grund ?? null) };
}

/** Streifen „jetzt + 12 h“: 12 Spalten à 1 Std. (breit) bzw. 6 Spalten à 2 Std. (schmal, Handy). */
export function streifen(stunden: HnStunde[], spalten: 12 | 6): HnSpalte[] {
  const s = stunden.slice(0, 12);
  if (spalten === 12) return s.map((x) => zusammen(x, undefined));
  const out: HnSpalte[] = [];
  for (let i = 0; i < s.length; i += 2) out.push(zusammen(s[i], s[i + 1]));
  return out;
}

const zahlDe = (n: number, stellen = 1) => n.toLocaleString($gebiet('de-DE'), { maximumFractionDigits: stellen, minimumFractionDigits: 0 });
/** Menge einer Spalte: Schnee als Spanne in cm, sonst Niederschlag in mm; trocken/unbekannt leer */
export function mengeText(s: Pick<HnSpalte, 'art' | 'mm' | 'schnee'>): string {
  if (!s.art || s.art === 'trocken') return '';
  if ((s.art === 'schnee' || s.art === 'schneeregen') && s.schnee && s.schnee[1] > 0) {
    const [lo, hi] = s.schnee;
    const e = usMasse() ? 'in' : 'cm';
    return lo === hi ? `${zahlDe(schneeWert(lo))} ${e}` : `${zahlDe(schneeWert(lo))}–${zahlDe(schneeWert(hi))} ${e}`;
  }
  if (s.mm !== null && s.mm > 0) return `${niederschlagZahl(s.mm, zahlDe)} ${usMasse() ? 'in' : 'mm'}`;
  return '';
}
/** „−3°“ / „0°“ / „–“ (unbekannt). Nie „−0°“: −0,3 rundet auf 0 und bekommt kein Minus (wie App tempText). */
export function gradText(t: number | null): string {
  if (t === null || !Number.isFinite(t)) return '–';
  const r = Math.round(tempWert(t));
  return `${r < 0 ? '−' : ''}${Math.abs(r)}°`;
}

/**
 * Frost-Hinweis der Karte außerhalb von DE/AT/CH (wie App frostZeile, 18.12.2026): der Server nennt schon Stunden ab +1 °C —
 * „Frost möglich ab ca. 21:00“. Immer nur „möglich“ und ohne Temperatur; keine Ampelfarbe, keine Mitteilung. Nicht doppelt:
 * null, sobald die Karte schon Glätte zeigt (Ampel ab gelb, Glätte-Art, Lage-Art, laufender Eisregen) oder ein Satz des Servers
 * den Frost nennt. Fehlt die Angabe des Servers, steht nichts da (das heißt NICHT „kein Frost“). Bei mehreren Wetter-Orten des
 * Betriebs (gebiet.zellen) „an mindestens einem Ort“ — die Stunden der Karte können dort milder sein.
 */
export function frostZeile(d: Pick<HeuteNacht, 'frost' | 'lage' | 'glaette' | 'lage_art' | 'ampel_gesamt' | 'ereignisse' | 'gebiet'>, jetzt: number, tz: string): string | null {
  if (!d.frost || (d.ampel_gesamt ?? 0) >= 1 || /frost/i.test(d.lage.satz ?? '')) return null;
  const art = artZeile(d, jetzt);
  if (art || lageArtZeile(d, false, !!art) || aktuelleEreignisse(d.ereignisse, jetzt).zeigen.some((e) => e.art === 'eisregen')) return null;
  const ab = Date.parse(d.frost.ab);
  const zeit = uhrzeit(ab, tz);
  const mehrere = d.gebiet.zellen > 1;
  if (ab > jetzt) return mehrere ? $t('wd.heuteNachtDaten.frostMoeglichAbOrt', { zeit }) : $t('wd.heuteNachtDaten.frostMoeglichAb', { zeit });
  return mehrere ? $t('wd.heuteNachtDaten.frostMoeglichOrt') : $t('wd.heuteNachtDaten.frostMoeglich');
}

/**
 * Hell [Sonnenaufgang, Sonnenuntergang] in Minuten nach Mitternacht, Ortszeit (mit Sommerzeit), je Monat (Jan–Dez) zur
 * Monatsmitte — grob für die Mitte von Deutschland, Österreich und der Schweiz (ca. 48° N, 11° O); gleiche Tabelle wie die
 * App (WinterDex mobile/src/lib/heuteNacht.ts). Nur für das Symbol „trocken“ (Sonne bzw. Mond hinter einer Wolke) — keine
 * Aussage über Bewölkung oder Glätte.
 */
const HELL: readonly (readonly [number, number])[] = [
  [480, 1005], [450, 1050], [390, 1110], [390, 1200], [335, 1245], [315, 1275],
  [330, 1270], [370, 1230], [415, 1165], [455, 1105], [445, 1000], [475, 980],
];
/** Dunkel zu dieser Ortszeit? monat 1–12, minute 0–1439. */
export function istNacht(monat: number, minute: number): boolean {
  const h = HELL[Math.min(12, Math.max(1, Math.round(monat))) - 1];
  return minute < h[0] || minute >= h[1];
}
/** Spalte nachts? Gemessen an ihrer Mitte in der Ortszeit des Betriebs, z. B. 16–18 Uhr im November → 17:00 → Nacht. */
export function spalteNachts(s: Pick<HnSpalte, 'von' | 'dauer'>, tz: string): boolean {
  if (!Number.isFinite(s.von)) return false;
  const o = ortsTeile(s.von + Math.max(1, s.dauer) * 1_800_000, tz);
  return istNacht(o.mo, o.h * 60 + o.mi);
}

// ---------------------------------------------------------------------------------------------- Optik (01.12.2026)
// Alex 30.11.: Karte schöner und auf einen Blick lesbar — gleiche Formensprache wie die App (WinterDex mobile
// HeuteNachtKarte/WetterStreifen): Glätte-Stufe als Farbe + Wort + HÖHE (Pegel im Kopf, Band je Stunde), Temperatur als
// Kurve um die 0-°C-Linie (Frost eisblau). Nur Darstellung dessen, was heute_nacht liefert — keine neuen Daten.

/** Balkenhöhe in px für Band und Pegel: 0 = graue Grundlinie, 1/2/3 steigend, unbekannt = gestrichelt mittelhoch (wie App). */
export function balkenHoehe(a: Ampel | null): number {
  return a === null ? 7 : [3, 7, 11, 15][a];
}

/** Frost so, wie die Zahl dasteht: gerundet ≤ 0 °C („0°“ zählt mit — da kann es glatt werden). */
export function frost(t: number | null): boolean {
  return t !== null && Number.isFinite(t) && Math.round(t) <= 0;
}

/** Alle Spalten trocken → keine Symbol-Reihe (12 gleiche Mond-Symbole sagen nichts), Titel „… trocken“ (wie App). */
export function alleTrocken(sp: Pick<HnSpalte, 'art'>[]): boolean {
  return sp.length > 0 && sp.every((s) => s.art === 'trocken');
}

/** Liegt irgendwo eine Menge vor? Sonst entfällt die Mengen-Reihe (Spalten bleiben gleich hoch). */
export function mitMenge(sp: Pick<HnSpalte, 'art' | 'mm' | 'schnee'>[]): boolean {
  return sp.some((s) => mengeText(s) !== '');
}

/** Alles unbekannt (keine Art, keine Temperatur, keine Stufe)? Dann keine Zeitleiste — nie eine Reihe „? ? ? ?“ (wie App). */
export function streifenLeer(sp: Pick<HnSpalte, 'art' | 't' | 'ampel'>[]): boolean {
  return sp.every((s) => s.art === null && s.t === null && s.ampel === null);
}

/** Gibt es eine Stunde ab „möglich“? Nur dann nennt die kompakte Legende (schmal, wie App) „Glätte:“ mit den Stufen. */
export function mitGefahr(sp: Pick<HnSpalte, 'ampel'>[]): boolean {
  return sp.some((s) => (s.ampel ?? 0) >= 1);
}

export interface Kurve {
  /** Linienstücke (Lücken bei unbekannter Temperatur bleiben Lücken) */
  linien: string[];
  /** Flächen zwischen Kurve und 0-°C-Linie (unten = Frost) */
  flaechen: string[];
  /** y der 0-°C-Linie */
  nullY: number;
}
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Maßstab der Temperaturkurve: immer mit 0 °C, mindestens 6 K Spanne. null = weniger als zwei bekannte Werte. */
function kurvenSkala(werte: ReadonlyArray<number | null>, breite: number, hoehe: number, rand: number): { x: (i: number) => number; y: (t: number) => number } | null {
  const bekannt = werte.filter((t): t is number => t !== null && Number.isFinite(t));
  if (bekannt.length < 2) return null;
  let lo = Math.min(0, ...bekannt);
  let hi = Math.max(0, ...bekannt);
  if (hi - lo < 6) {
    const d = (6 - (hi - lo)) / 2;
    lo -= d;
    hi += d;
  }
  const n = werte.length;
  return { y: (t: number) => rand + ((hi - t) / (hi - lo)) * (hoehe - 2 * rand), x: (i: number) => ((i + 0.5) / n) * breite };
}

/**
 * Tiefster Punkt der Kurve (gleicher Maßstab wie temperaturKurve) — für den Punkt in der Sparkline des Szenen-Streifens.
 * Bei gleichen Werten der erste; null = keine Kurve.
 */
export function tiefsterPunkt(werte: ReadonlyArray<number | null>, breite: number, hoehe: number, rand = 6): { x: number; y: number; t: number } | null {
  const s = kurvenSkala(werte, breite, hoehe, rand);
  if (!s) return null;
  let best = -1;
  werte.forEach((t, i) => {
    if (t !== null && Number.isFinite(t) && (best < 0 || t < (werte[best] as number))) best = i;
  });
  const t = werte[best] as number;
  return { x: r1(s.x(best)), y: r1(s.y(t)), t };
}

/**
 * Temperaturkurve „jetzt + 12 Std.“ als SVG-Pfade (Breite × Höhe in Einheiten der viewBox). Punkte in der Mitte jeder Stunde,
 * glatte Linie ohne Überschwinger (monotone kubische Interpolation, Fritsch–Carlson): sie zeigt nie eine Spitze, die die
 * Stundenwerte nicht haben. Maßstab immer mit 0 °C und mindestens 6 K Spanne (kleine Schwankungen wirken nicht dramatisch).
 * null = weniger als zwei bekannte Werte (dann keine Kurve).
 */
export function temperaturKurve(werte: ReadonlyArray<number | null>, breite: number, hoehe: number, rand = 6): Kurve | null {
  const s = kurvenSkala(werte, breite, hoehe, rand);
  if (!s) return null;
  const { x, y } = s;
  const n = werte.length;
  const nullY = r1(y(0));
  // zusammenhängende Stücke bekannter Werte
  const stuecke: { x: number; y: number }[][] = [];
  let akt: { x: number; y: number }[] = [];
  werte.forEach((t, i) => {
    if (t === null || !Number.isFinite(t)) {
      if (akt.length) stuecke.push(akt);
      akt = [];
    } else akt.push({ x: x(i), y: y(t) });
  });
  if (akt.length) stuecke.push(akt);
  const linien: string[] = [];
  const flaechen: string[] = [];
  for (const p of stuecke) {
    let d: string;
    if (p.length === 1) {
      // einzelner Wert zwischen Lücken: kurzer waagrechter Strich
      const h = breite / n / 4;
      d = `M${r1(p[0].x - h)},${r1(p[0].y)} L${r1(p[0].x + h)},${r1(p[0].y)}`;
      linien.push(d);
      flaechen.push(`M${r1(p[0].x - h)},${nullY} L${r1(p[0].x - h)},${r1(p[0].y)} L${r1(p[0].x + h)},${r1(p[0].y)} L${r1(p[0].x + h)},${nullY} Z`);
      continue;
    }
    const k = p.length;
    const dx = p.slice(1).map((q, i) => q.x - p[i].x);
    const st = p.slice(1).map((q, i) => (q.y - p[i].y) / dx[i]);
    const m = p.map((_, i) => (i === 0 ? st[0] : i === k - 1 ? st[k - 2] : st[i - 1] * st[i] <= 0 ? 0 : (st[i - 1] + st[i]) / 2));
    for (let i = 0; i < k - 1; i++) {
      if (st[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
        continue;
      }
      const a = m[i] / st[i];
      const b = m[i + 1] / st[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        m[i] = t * a * st[i];
        m[i + 1] = t * b * st[i];
      }
    }
    d = `M${r1(p[0].x)},${r1(p[0].y)}`;
    for (let i = 0; i < k - 1; i++) {
      const h = dx[i] / 3;
      d += ` C${r1(p[i].x + h)},${r1(p[i].y + m[i] * h)} ${r1(p[i + 1].x - h)},${r1(p[i + 1].y - m[i + 1] * h)} ${r1(p[i + 1].x)},${r1(p[i + 1].y)}`;
    }
    linien.push(d);
    flaechen.push(`M${r1(p[0].x)},${nullY} L${d.slice(1)} L${r1(p[k - 1].x)},${nullY} Z`);
  }
  return { linien, flaechen, nullY };
}

/** Erste Spalte = laufende Stunde (Ortszeit des Betriebs)? Dann heißt sie „jetzt“ (wie App). */
export function istJetzt(s: Pick<HnSpalte, 'von' | 'dauer'>, jetzt: number): boolean {
  return Number.isFinite(s.von) && s.von <= jetzt && jetzt < s.von + s.dauer * 3_600_000;
}

// ---------------------------------------------------------------------------------------------- Nur Web (01.12.2026)
// Alex 01.12.: unter dem Glätte-Band die VOLLE Legende (alle Stufen, Temperaturkurve, 0-°C-Linie), dazu Überschrift über
// dem Band, ein Kernsatz aus den Stunden und ein Tooltip je Stunde. Nur Darstellung dessen, was heute_nacht liefert: der
// Server schickt je Stunde Stufe, Art, Temperatur und Menge — KEINE Wahrscheinlichkeit in Prozent und KEINEN Grund je
// Stunde (Gründe nur je Ort und für die Frühwarnung). Darum hier keine Prozente und kein erfundener Grund.

/** Kurze Stufen-Wörter wie die App (WetterStreifen.tsx STUFE_KURZ) — kompakte Legende (schmal). */
export const STUFE_WORT_KURZ: readonly string[] = ['keine', 'möglich', 'wahrscheinlich', 'stark'];
/** STUFE_WORT_KURZ in der Sprache der Oberfläche (Anzeige; die Liste selbst bleibt wie in der App) */
export const STUFE_WORT_ANZEIGE: Readonly<Record<number, string>> = { get 0() { return $t('wd.heuteNachtDaten.keine'); }, get 1() { return $t('wd.heuteNachtDaten.moeglich'); }, get 2() { return $t('wd.heuteNachtDaten.wahrscheinlich'); }, get 3() { return $t('wd.heuteNachtDaten.stark'); } };

/**
 * Volle Legende (Web, breit): alle Stufen in der Reihenfolge des Bands, Höhe wie im Band (balkenHoehe). Rot heißt im Kopf
 * „Starke Glätte“ bzw. „Eisregen-Gefahr“ — darum „stark / Eisregen“; unbekannt gestrichelt (nie grün).
 */
export const LEGENDE_STUFEN: ReadonlyArray<{ ampel: Ampel | null; wort: string }> = [
  { ampel: 0, get wort() { return STUFE_WORT_ANZEIGE[0]; } },
  { ampel: 1, get wort() { return STUFE_WORT_ANZEIGE[1]; } },
  { ampel: 2, get wort() { return STUFE_WORT_ANZEIGE[2]; } },
  { ampel: 3, get wort() { return $t('wd.heuteNachtDaten.eisregen', { w: STUFE_WORT_ANZEIGE[3] }); } },
  { ampel: null, get wort() { return $t('wd.heuteNachtDaten.unbekannt'); } },
];

const STUNDE_MS = 3_600_000;

/** Stufen-Wort einer Spalte wie im Kopf (ampelAnzeige): rot mit gefrierendem Regen „Eisregen-Gefahr“, sonst „Starke Glätte“. */
export function spaltenStufe(s: Pick<HnSpalte, 'ampel' | 'art'>): string {
  return ampelAnzeige(s.ampel, { eisregen: s.art === 'gefrierend' }).wort;
}

/** Temperatur mit einer Nachkommastelle für den Tooltip: „−2,4 °C“, nie „−0 °C“, unbekannt null. */
export function temperaturGenau(t: number | null): string | null {
  if (t === null || !Number.isFinite(t)) return null;
  const r = Math.round(tempWert(t) * 10) / 10;
  return `${r < 0 ? '−' : ''}${zahlDe(Math.abs(r))} ${usMasse() ? '°F' : '°C'}`;
}

export interface StundenTipp {
  /** „02:00–03:00“ (Ortszeit des Betriebs) */
  zeit: string;
  /** Stufe als Wort, wie im Kopf */
  stufe: string;
  /** CSS-Stufe hn-a0 … hn-a3 bzw. hn-au */
  klasse: string;
  /** Temperatur · Niederschlag — nur Werte, die der Server liefert */
  werte: string;
  /** Wetter-Detail: „Reif, Luft feucht · stellenweise“ — Titel/Umfang vom Server (glaette.arten); sonst null */
  art: string | null;
}

/**
 * Tooltip einer Spalte (Web): Zeitraum, Stufe, Temperatur (bei 2 Std. die tiefere) und Niederschlag (Art + Menge). Wetter-
 * Detail: die Glätte-Art der Stunde (Code je Stunde, Titel und Umfang vom Server) — ohne Server-Detail keine.
 */
export function stundenTipp(s: HnSpalte, tz: string, arten: HnGlaette['arten'] | null = null): StundenTipp {
  const amp = ampelAnzeige(s.ampel, { eisregen: s.art === 'gefrierend' });
  const t = temperaturGenau(s.t);
  const temp = t === null ? $t('wd.heuteNachtDaten.temperaturUnbekannt') : s.dauer === 2 ? $t('wd.heuteNachtDaten.tiefste', { t }) : t;
  const nieder = s.art === null ? $t('wd.heuteNachtDaten.niederschlagUnbekannt') : s.art === 'trocken' ? $t('wd.heuteNachtDaten.trocken') : [ART_WORT[s.art], mengeText(s)].filter(Boolean).join(' ');
  const a = s.grund && arten ? arten[s.grund] : null;
  return {
    zeit: `${uhrzeit(s.von, tz)}–${uhrzeit(s.von + s.dauer * STUNDE_MS, tz)}`,
    stufe: amp.wort,
    klasse: amp.klasse,
    werte: `${temp} · ${nieder}`,
    art: a ? `${a.titel}${a.umfang ? ` · ${umfangWort(a.umfang)}` : ''}` : null,
  };
}

// ---------------------------------------------------------------------------------------------- Glätte-Art (Wetter-Detail)
// Alex 01.12.: „genauer werden“ — gleiche Regeln wie die App (heuteNacht.ts artZeile/verlauf/umfangErklaerung): Art-Zeile
// immer sichtbar, Verlauf/Streumittel/Grenze aufgeklappt. Sätze fertig vom Server; hier nur Auswahl und Uhrzeiten.

// Zeitabschnitte (Alex 08.12.2026, wie App heuteNacht.ts artZeit/abschnitte): Mittags stand „Schneeglätte · Ab ca. 05:00“
// unter „Heute“ — gemeint war der NÄCHSTE Morgen (die Art kann aus dem Fenster der Frühwarnung bzw. des Vorabends stammen, das
// hinter den 12 Std. liegt). Die Karte gliedert darum nach Zeit: oben die 12 Std., darunter „Nacht auf Mittwoch“. Vorbei ist
// vorbei: stammt die Art nur aus dem Rückblick (schon vorüber), zeigt die Karte sie nicht mehr.

/** Wann die Glätte-Art gilt: in den 12 Std. der Karte · in der kommenden Nacht (eigener Abschnitt) · schon vorbei. */
export type HnArtZeit = 'jetzt' | 'spaeter' | 'vorbei';

/**
 * Wann gilt die Glätte-Art? Die Phasen decken die 12 Std. ab (Server risiko.ts glaetteLage):
 *   Code in einer Phase, die noch läuft → „jetzt“ · nur in Phasen, die vorbei sind (älterer Stand) → „vorbei“ ·
 *   in keiner Phase: der Server beginnt den Satz mit „Ab ca.“, wenn die Art noch kommt („spaeter“), mit „Seit ca.“, wenn sie
 *   nur davor lag („vorbei“). Ohne Phasen bzw. ohne Satz (ältere Server-Fassung) wie bisher „jetzt“.
 */
export function artZeit(d: Pick<HeuteNacht, 'glaette'>, jetzt: number): HnArtZeit {
  const g = d.glaette;
  const ph = g?.phasen ?? [];
  if (!g?.g || !ph.length) return 'jetzt';
  const mitArt = ph.filter((p) => p.g === g.g);
  if (mitArt.some((p) => Date.parse(p.bis) > jetzt)) return 'jetzt';
  if (mitArt.length) return 'vorbei';
  if (/^Ab ca\./.test(g.satz ?? '')) return 'spaeter';
  if (/^Seit ca\./.test(g.satz ?? '')) return 'vorbei';
  return 'jetzt';
}

/** Unter „Nacht auf Mittwoch“ steht der Tag schon in der Überschrift: „Ab ca. Mi 05:00 – …“ → „Ab ca. 05:00 – …“. */
export const ohneWochentag = (s: string): string => s.replace(/^((?:Ab|Seit) ca\.) (?:Mo|Di|Mi|Do|Fr|Sa|So) (\d\d:\d\d)/, '$1 $2');

/** Art-Zeile (Titel, Umfang, Satz, wann) — null ohne Glätte-Art, ohne Server-Detail oder (mit `jetzt`) schon vorbei. */
export function artZeile(
  d: Pick<HeuteNacht, 'glaette'>,
  jetzt?: number
): { titel: string; umfang: HnUmfang | null; satz: string | null; wann: 'jetzt' | 'spaeter' } | null {
  const g = d.glaette;
  if (!g || !g.g || !g.titel) return null;
  const wann = jetzt === undefined ? 'jetzt' : artZeit(d, jetzt);
  return wann === 'vorbei' ? null : { titel: g.titel, umfang: g.umfang, satz: g.satz, wann };
}

const $WOCHENTAG_LANG = () => [$t('wd.heuteNachtDaten.sonntag'), $t('wd.heuteNachtDaten.montag'), $t('wd.heuteNachtDaten.dienstag'), $t('wd.heuteNachtDaten.mittwoch'), $t('wd.heuteNachtDaten.donnerstag'), $t('wd.heuteNachtDaten.freitag'), $t('wd.heuteNachtDaten.samstag')];
let WOCHENTAG_LANG = $WOCHENTAG_LANG();
$modulText(() => (WOCHENTAG_LANG = $WOCHENTAG_LANG()));
/**
 * Zwei Abschnitte, wenn tagsüber (Titel „Heute“, 04:00–14:59) die Glätte-Art erst in der kommenden Nacht gilt:
 *   oben     die 12 Std. der Zeitleiste — „Heute bis 24 Uhr“, „Heute bis 22 Uhr“ bzw. „Bis morgen 2 Uhr“ (statt „Heute“)
 *   spaeter  „Nacht auf Mittwoch“ (Wochentag des nächsten Tages in der Zone des Betriebs)
 * Abends (Titel „Heute Nacht“) gehört die Nacht schon zur Karte: keine Abschnitte, der Satz nennt den Tag. null = keine.
 */
export function abschnitte(az: { wann: 'jetzt' | 'spaeter' } | null | undefined, jetzt: number, tz: string): { oben: string; spaeter: string } | null {
  if (az?.wann !== 'spaeter' || hnTitel(jetzt, tz) !== 'Heute') return null;
  const j = ortsTeile(jetzt, tz);
  const morgen = new Date(Date.UTC(j.j, j.mo - 1, j.t + 1));
  // Ende der Zeitleiste: laufende Stunde + 12 Std. (Minuten der Zone abziehen — auch bei Zonen mit halben Stunden richtig)
  const e = ortsTeile(jetzt - j.mi * 60_000 + 12 * STUNDE_MS, tz);
  const heute = e.j === j.j && e.mo === j.mo && e.t === j.t;
  const oben = heute ? $t('wd.heuteNachtDaten.heuteBisUhr', { h: e.h }) : e.h === 0 ? $t('wd.heuteNachtDaten.heuteBis24Uhr') : $t('wd.heuteNachtDaten.bisMorgenUhr', { h: e.h });
  return { oben, spaeter: $t('wd.heuteNachtDaten.nachtAuf', { w: WOCHENTAG_LANG[morgen.getUTCDay()] }) };
}

/**
 * Kopf der Karte mit Abschnitten (Entwurf Alex 08.12.2026: „Glätte möglich – Nacht auf Mittwoch“ — der Kopf sagt, wann es
 * ernst wird; wie App abschnittKopf). In den 12 Std. ruhig (Stufe < 1 bzw. unbekannt) und nur die Nacht glatt: Kopf „Nacht auf
 * Mittwoch“ mit mindestens „Glätte möglich“, der heutige Teil bekommt die kleine Überschrift „Heute bis 24 Uhr“. Schon heute
 * glatt: Kopf „Heute bis 24 Uhr“ mit der Stufe der 12 Std. Ohne Abschnitte: unverändert (titel null = hnTitel, Ampel wie bisher).
 */
export function abschnittKopf(ab: { oben: string; spaeter: string } | null, a12: Ampel | null, a: Ampel | null): { titel: string | null; ampel: Ampel | null; heute: string | null } {
  if (!ab) return { titel: null, ampel: a, heute: null };
  if (a12 != null && a12 >= 1) return { titel: ab.oben, ampel: a12, heute: null };
  return { titel: ab.spaeter, ampel: a != null && a >= 1 ? a : 1, heute: ab.oben };
}

/** „Stellenweise: an einzelnen Stellen wie Brücken, Schatten und Senken.“ */
export function umfangErklaerung(d: Pick<HeuteNacht, 'glaette'>, u: HnUmfang | null = d.glaette?.umfang ?? null): string | null {
  const t = u ? d.glaette?.umfang_text[u] : null;
  const w = u ? umfangWort(u) : '';
  return u && t ? `${w.charAt(0).toUpperCase()}${w.slice(1)}: ${t}.` : null;
}

/** Umfang als Wort in der eingestellten Sprache (wie App umfangWort) — der Code vom Server („stellenweise“/„verbreitet“) bleibt der Vergleichswert. */
export function umfangWort(u: HnUmfang): string {
  return u === 'verbreitet' ? $t('wd.heuteNachtDaten.umfangVerbreitet') : $t('wd.heuteNachtDaten.umfangStellenweise');
}

export interface HnVerlaufZeile {
  /** „bis 23:00“ · „23:00–03:00“ · „ab 03:00“ · „nächste Stunden“ */
  zeit: string;
  g: string;
  titel: string;
  umfang: HnUmfang | null;
  werte: string;
  /** keine Glätte-Art (Plusgrade, Regen bei Plusgraden, keine Daten) — ruhiger gezeigt */
  ruhig: boolean;
}

/** Verlauf in Zeiträumen (nur, was noch nicht vorbei ist); letzte Phase „ab …“ (sie endet nur am Rand der 12 Std.). */
export function verlauf(d: Pick<HeuteNacht, 'glaette'>, jetzt: number, tz: string): HnVerlaufZeile[] {
  const ph = (d.glaette?.phasen ?? []).filter((p) => Date.parse(p.bis) > jetzt);
  return ph.map((p, i) => {
    const von = Date.parse(p.von);
    const laeuft = von <= jetzt;
    const letzte = i === ph.length - 1;
    const zeit = laeuft && letzte ? $t('wd.heuteNachtDaten.naechsteStunden') : laeuft ? $t('wd.heuteNachtDaten.bis', { uhrzeit: uhrzeit(Date.parse(p.bis), tz) }) : letzte ? $t('wd.heuteNachtDaten.ab', { uhrzeit: uhrzeit(von, tz) }) : `${uhrzeit(von, tz)}–${uhrzeit(Date.parse(p.bis), tz)}`;
    return { zeit, g: p.g, titel: p.titel, umfang: p.umfang, werte: p.werte, ruhig: p.g === '-' || p.umfang === null };
  });
}

/**
 * Kernsatz unter der Überschrift des Bands (Web) — nur aus den Stufen je Stunde, Uhrzeiten in der Ortszeit des Betriebs:
 *   · „Glätte möglich ab 17:00 bis mindestens 04:00“ (eine Stufe; reicht sie bis ans Ende der Leiste, „mindestens“)
 *   · „Zeitweise Glätte möglich ab 17:00 bis ca. 23:00“ (eine Stufe mit Unterbrechung)
 *   · „Glätte möglich ab 02:00, am stärksten 04–06 Uhr, bis ca. 08:00“ (Höhepunkt später)
 *   · „Eisregen-Gefahr ab jetzt bis ca. 05:00, danach Glätte wahrscheinlich bis mindestens 10:00“ (zuerst am stärksten)
 *   · keine Stunde ab „möglich“ → kein Satz (nie eine Entwarnung neben einer Frühwarnung, die bis 10:00 reicht); nur
 *     „3 Std. ohne Einschätzung“, wenn Stunden fehlen; alles unbekannt → null (die Karte sagt es schon)
 * Nie eine Aussage über Stunden ohne Stufe hinaus, nie Prozente.
 */
export function bandKernsatz(sp: ReadonlyArray<Pick<HnSpalte, 'von' | 'dauer' | 'ampel' | 'art'>>, jetzt: number, tz: string): string | null {
  const n = sp.length;
  if (!n || sp.some((s) => !Number.isFinite(s.von))) return null;
  const ende = (i: number) => uhrzeit(sp[i].von + sp[i].dauer * STUNDE_MS, tz);
  const gef = sp.flatMap((s, i) => ((s.ampel ?? 0) >= 1 ? [i] : []));
  if (!gef.length) {
    // ohne Stunde ab „möglich“ kein Satz (das graue Band sagt es; die Frühwarnung kann bis 10:00 über die Leiste hinaus
    // „knapp“/„ja“ melden — nie ein Entwarnungs-Satz daneben); nur Lücken werden genannt
    const offen = sp.reduce((a, s) => a + (s.ampel === null ? s.dauer : 0), 0);
    return offen && offen < sp.reduce((a, s) => a + s.dauer, 0) ? $t('wd.heuteNachtDaten.stdOhneEinschaetzung', { offen }) : null;
  }
  const wort = (i: number) => spaltenStufe(sp[i]);
  const klein = (w: string) => (sprache() === 'de' ? w.replace(/^Starke /, 'starke ') : w.charAt(0).toLowerCase() + w.slice(1));
  const f = gef[0];
  const l = gef[gef.length - 1];
  const a0 = sp[f].ampel as Ampel;
  const max = Math.max(...gef.map((i) => sp[i].ampel as number));
  const ab = f === 0 && istJetzt(sp[0], jetzt) ? $t('wd.heuteNachtDaten.abJetzt') : $t('wd.heuteNachtDaten.ab', { uhrzeit: uhrzeit(sp[f].von, tz) });
  const bis = l === n - 1 ? $t('wd.heuteNachtDaten.bisMindestens', { ende: ende(l) }) : $t('wd.heuteNachtDaten.bisCa', { ende: ende(l) });
  // Läufe der stärksten Stufe (zusammenhängende Stunden)
  const laeufe: [number, number][] = [];
  sp.forEach((s, i) => {
    if (s.ampel !== max) return;
    const letzter = laeufe[laeufe.length - 1];
    if (letzter && letzter[1] === i - 1) letzter[1] = i;
    else laeufe.push([i, i]);
  });
  if (gef.every((i) => sp[i].ampel === a0)) {
    const luecke = sp.slice(f, l + 1).some((s) => s.ampel === 0);
    return `${luecke ? $t('wd.heuteNachtDaten.zeitweise', { klein: klein(wort(f)) }) : wort(f)} ${ab} ${bis}`;
  }
  if (max > a0 || laeufe.length > 1) {
    const spannen = new Intl.ListFormat($gebiet('de-DE'), { type: 'conjunction' }).format(laeufe.slice(0, 2).map(([v, b]) => stundenSpanne(sp[v].von, sp[b].von + sp[b].dauer * STUNDE_MS, tz)));
    return $t('wd.heuteNachtDaten.amStaerkstenUhr', { wort: wort(f), ab, spannen, w: laeufe.length > 2 ? (sprache() === 'de' ? ' u. a.' : ' …') : '', bis });
  }
  // zuerst am stärksten, danach nur noch schwächer
  const e = laeufe[0][1];
  const naechste = gef.find((i) => i > e)!;
  return $t('wd.heuteNachtDaten.bisCaDanach', { wort: wort(f), ab, ende: ende(e), w: naechste === e + 1 ? '' : $t('wd.heuteNachtDaten.zeitweise2'), klein: klein(wort(naechste)), bis });
}

// ---------------------------------------------------------------------------------------------- Sätze

/** Stand älter als 3 Std. → kein „voraussichtlich“ mehr (5.3). */
export const MORGEN_STAND_MAX_MS = 3 * 3_600_000;

/** Minuten „02:45“ → 165 */
const minuten = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Ende des K2-Fensters 10:00 Ortszeit (risiko.ts REGELN.k2.endeMin): ab dann gilt morgen.erwartet schon für MORGEN. */
export const K2_ENDE_MIN = 10 * 60;

export type MorgenTon = 'ja' | 'nein' | 'knapp' | 'gesendet' | 'keine';
export interface MorgenSatz {
  satz: string;
  grund: string | null;
  ton: MorgenTon;
}

/**
 * Morgen-Satz (5.3). Pro: „Frühwarnung 02:45: voraussichtlich ja / voraussichtlich nein / knapp – kann kommen“; danach
 * „Frühwarnung 02:45 gesendet ✓“ bzw. „Um 02:45 keine Frühwarnung gesendet.“ — nur die Tatsache aus glaette_versand, ohne
 * Begründung (ob um 02:45 überhaupt gewertet wurde, weiß die Karte nicht) und nur bis 10:00 (danach ist morgen.erwartet
 * schon die Prognose für den nächsten Morgen). Ohne Pro kommt keine Frühwarnung → neutral „Glätte bis 10:00:
 * voraussichtlich ja …“ (nie eine Ankündigung, die nicht aufs Handy kommt). Ohne Daten oder Stand > 3 Std.: null.
 */
export function morgenSatz(d: HeuteNacht, jetzt: number, tz: string, abgerufen = jetzt): MorgenSatz | null {
  const z = d.morgen.zeit;
  if (d.morgen.gesendet_at) return { satz: $t('wd.heuteNachtDaten.fruehwarnungGesendet', { z }), grund: null, ton: 'gesendet' };
  const stand = d.stand_at ? Date.parse(d.stand_at) : NaN;
  // ohne Daten oder zu alt (auch: im Funkloch gezeigter alter Stand) → kein Satz
  if (!Number.isFinite(stand) || jetzt - stand > MORGEN_STAND_MAX_MS || jetzt - abgerufen > MORGEN_STAND_MAX_MS) return null;
  const { h, mi } = ortsTeile(jetzt, tz);
  const jetztMin = h * 60 + mi;
  const weck = minuten(z) ?? 165;
  // nach der Weckzeit (+ Wiederholungen 30/60 min) bis 10:00: die Prüfung ist gelaufen
  if (jetztMin >= weck + 75 && jetztMin < K2_ENDE_MIN) return d.morgen.pro ? { satz: $t('wd.heuteNachtDaten.umKeineFruehwarnungGesendet', { z }), grund: null, ton: 'keine' } : null;
  if (jetztMin >= weck && jetztMin < weck + 75) return null; // läuft gerade
  // ab 10:00 gilt die Erwartung schon für den nächsten Morgen → „morgen“ (Rundgang 15.12.2026: mittags las sich
  // „Glätte bis 10:00: voraussichtlich ja“ wie eine Aussage über den schon vergangenen Vormittag)
  const vor = d.morgen.pro ? $t('wd.heuteNachtDaten.fruehwarnung', { z }) : jetztMin >= K2_ENDE_MIN ? $t('wd.heuteNachtDaten.glaetteMorgenBis10') : $t('wd.heuteNachtDaten.glaetteBis1000');
  if (d.morgen.erwartet === 'ja') return { satz: $t('wd.heuteNachtDaten.voraussichtlichJa', { vor }), grund: d.morgen.grund, ton: 'ja' };
  if (d.morgen.erwartet === 'knapp') return { satz: $t('wd.heuteNachtDaten.knappKannKommen', { vor }), grund: d.morgen.grund, ton: 'knapp' };
  if (d.morgen.erwartet === 'nein') return { satz: $t('wd.heuteNachtDaten.voraussichtlichNein', { vor }), grund: null, ton: 'nein' };
  return null;
}

const warnt = (m: MorgenSatz | null): boolean => !!m && (m.ton === 'ja' || m.ton === 'knapp');

/**
 * Ampel der Karte. ampel_gesamt umfasst nur jetzt + 12 Std., die Frühwarnung aber bis 10:00 (abends also mehr). Erwartet
 * der Server dort „ja“/„knapp“, ist die Karte nie grün/unbekannt, sondern mindestens gelb („Glätte möglich“) — sonst stünde
 * „✓ Glätte unwahrscheinlich“ über „Frühwarnung 02:45: voraussichtlich ja“.
 */
export function kartenAmpel(d: HeuteNacht, m: MorgenSatz | null): Ampel | null {
  const a = d.ampel_gesamt;
  return warnt(m) && (a === null || a < 1) ? 1 : a;
}

/** Kopf der Karte aus EINER Rechnung (Karte, Bildschirmleser): Morgen-Satz, Ampel-Anzeige, aufgeklappt ab gelb. */
export function kartenKopf(
  d: HeuteNacht,
  jetzt: number,
  tz: string,
  abgerufen = jetzt
): { m: MorgenSatz | null; amp: AmpelAnzeige; gefahr: boolean; kopf: { titel: string | null; heute: string | null } } {
  const m = morgenSatz(d, jetzt, tz, abgerufen);
  const a = kartenAmpel(d, m);
  // Zeitabschnitte (08.12.2026): tagsüber steht die kommende Nacht als eigener Abschnitt unter der Karte (Glätte-Art, darunter
  // die Frühwarnung); der Kopf sagt, wann es ernst wird (abschnittKopf)
  const k = abschnittKopf(abschnitte(artZeile(d, jetzt), jetzt, tz), d.ampel_gesamt, a);
  return {
    m,
    amp: ampelAnzeige(k.ampel, { eisregen: eisregenInSicht(d), jetztLage: glaetteJetzt(d, jetzt, tz) }),
    gefahr: (k.ampel ?? 0) >= 1,
    kopf: { titel: k.titel, heute: k.heute },
  };
}

/**
 * Zusatz zum Morgen-Satz, wenn die Geräte-Zeile nicht zu sehen ist (eingeklappt, Außendienst im Browser, Mitarbeiter):
 * die Frühwarnung kommt nur über die App aufs Handy, nie in den Browser. Nur Pro und nur bei „ja“/„knapp“.
 */
export function morgenHandyHinweis(d: HeuteNacht, m: MorgenSatz | null): string | null {
  return d.morgen.pro && warnt(m) ? $t('wd.heuteNachtDaten.kommtNurUeberDie') : null;
}

const STUFE_WORT: Record<number, string> = { get 1() { return $t('wd.heuteNachtDaten.gelbe'); }, get 2() { return $t('wd.heuteNachtDaten.orange'); }, get 3() { return $t('wd.heuteNachtDaten.rote'); } };
const TYP_WORT: Record<number, string> = { get 3() { return $t('wd.heuteNachtDaten.schneewarnung'); }, get 4() { return $t('wd.heuteNachtDaten.glatteiswarnung'); } };
/** „Amtlich: Gelbe Glatteiswarnung bis Do 09:00 – Graz (GeoSphere Austria)“ — Stufe immer als Wort */
export function amtlichArt(a: Pick<HnAmtlich, 'stufe' | 'typ'>): string {
  return `${STUFE_WORT[a.stufe] ?? ''} ${TYP_WORT[a.typ] ?? $t('wd.heuteNachtDaten.wetterwarnung')}`.trim();
}
export function amtlichZeile(a: HnAmtlich, tz: string): string {
  const art = amtlichArt(a);
  const bisMs = a.bis ? Date.parse(a.bis) : NaN;
  const bis = Number.isFinite(bisMs) ? $t('wd.heuteNachtDaten.bis2', { wochentag: wochentag(bisMs, tz), uhrzeit: uhrzeit(bisMs, tz) }) : '';
  return $t('wd.heuteNachtDaten.amtlichGeosphereAustria', { art, bis, w: a.gemeinde ? ` – ${a.gemeinde}` : '' });
}

/** Betroffene Warn-Orte (Ampel ≥ 1 in 12 Std.) — Zahlen, nie Namen */
export function betroffen(d: HeuteNacht): { objekte: string[]; strecken: number } {
  const o = d.je_ort.filter((x) => (x.ampel ?? 0) >= 1);
  return { objekte: o.filter((x) => x.art === 'objekt').map((x) => x.ref_id), strecken: o.filter((x) => x.art === 'strecke').length };
}

/**
 * Zeile „Betroffen: 14 Objekte · 2 Strecken“ → „noch 8 von 14 betroffenen offen“ → „alle betroffenen Objekte erledigt ✓“.
 * `erledigt` = Objekte mit (nicht storniertem) Einsatz heute; nur tagsüber gezählt (abends gilt die Lage der Nacht).
 */
/** Alle betroffenen Objekte heute erledigt (betroffenZeile „alle betroffenen Objekte erledigt ✓“) — Kennzeichen statt Text */
export function betroffenAllesErledigt(d: HeuteNacht, erledigt: ReadonlySet<string> | null): boolean {
  const b = betroffen(d);
  return !!erledigt && b.objekte.length > 0 && b.objekte.every((id) => erledigt.has(id));
}

export function betroffenZeile(d: HeuteNacht, erledigt: ReadonlySet<string> | null): string | null {
  const b = betroffen(d);
  const n = b.objekte.length;
  if (!n && !b.strecken) return null;
  const teile = [n ? `${n} ${n === 1 ? $t('wd.heuteNachtDaten.objekt') : $t('wd.heuteNachtDaten.objekte', { '#': n })}` : '', b.strecken ? `${b.strecken} ${b.strecken === 1 ? $t('wd.heuteNachtDaten.strassenTour') : $t('wd.heuteNachtDaten.strassenTouren', { '#': b.strecken })}` : ''].filter(Boolean).join(' · ');
  if (erledigt && n) {
    const offen = b.objekte.filter((id) => !erledigt.has(id)).length;
    if (offen === 0) return $t('wd.heuteNachtDaten.alleBetroffenenObjekteErledigt', { w: b.strecken ? $t('wd.heuteNachtDaten.betroffen', { strecken: b.strecken, w: b.strecken === 1 ? $t('wd.heuteNachtDaten.strassenTour') : $t('wd.heuteNachtDaten.strassenTouren', { '#': b.strecken }) }) : '' });
    if (offen < n) return $t('wd.heuteNachtDaten.nochVonBetroffenenOffen', { offen, n });
  }
  return $t('wd.heuteNachtDaten.betroffen2', { teile });
}

/**
 * Fußzeile: „Vorhersage, Stand 19:05 · Datenquelle: GeoSphere Austria · ohne Gewähr“. Liefert der Server `quelle_text`
 * (Wetter staatlich: GeoSphere Austria, Deutscher Wetterdienst, MeteoSchweiz bzw. ersatzweise Open-Meteo.com — nur die
 * Quellen der gezeigten Zellen), steht genau dieser Text da; sonst wie bisher aus `quelle`; fehlen beide, bildet das
 * Dashboard ihn mit derselben Regel aus `quellen` (karteQuelleText, z. B. 'dwd' = ICON-D2 in Deutschland und der Schweiz →
 * „Datenbasis: Deutscher Wetterdienst, eigene Berechnungen“).
 */
export function fussZeile(
  d: Pick<HeuteNacht, 'stand_at' | 'quelle' | 'weitere_quellen' | 'ohne_werte'> & { quelle_text?: string | null; quellen?: readonly string[] | null },
  jetzt: number,
  tz: string,
): string {
  const stand = d.stand_at && Number.isFinite(Date.parse(d.stand_at)) ? $t('wd.heuteNachtDaten.stand', { standText: standText(Date.parse(d.stand_at), jetzt, tz) }) : $t('wd.heuteNachtDaten.standUnbekannt');
  const quelle =
    quellText(d.quelle_text) ??
    (d.quelle === 'geosphere'
      ? $t('wd.heuteNachtDaten.datenquelleGeosphereAustria')
      : d.quelle === 'open-meteo'
        ? $t('wd.heuteNachtDaten.wetterdatenOpenMeteoCom')
        : d.quelle === 'gemischt'
          ? $t('wd.heuteNachtDaten.datenquellenGeosphereAustriaUnd')
          : karteQuelleText(d.quellen) ?? '');
  return [$t('wd.heuteNachtDaten.vorhersage', { stand }), ...(d.ohne_werte ? [] : [quelle, ...(d.weitere_quellen ?? [])]), $t('wd.heuteNachtDaten.ohneGewaehr')].filter(Boolean).join(' · ');
}

/**
 * Hinweis in der Fußzeile, wenn der Server keine Liste amtlicher Warnungen schickt (amtlich null = keine Zelle in Österreich;
 * die Liste gibt es nur mit GeoSphere Austria, G7). Deutschland (DW1, seit 10.12.2026): die Warnungen des Deutschen
 * Wetterdienstes rechnet der Wetter-Lauf für die deutschen Zellen ein — Ampel mindestens in der Farbe der Warnung, Lage-Satz
 * „Amtlich: … (Deutscher Wetterdienst)“, Glätte-Frühwarnung; nur die eigene Mitteilung „Amtliche Warnung“ gibt es allein in
 * Österreich. Schweiz und andere Länder: nicht angebunden.
 */
export function amtlichHinweis(d: HeuteNacht, land: string | null | undefined): string | null {
  if (d.amtlich !== null || d.gebiet.zellen === 0) return null;
  if (land === 'DE') return $t('wd.heuteNachtDaten.amtlicheWarnungenDesDeutschen');
  const wo = land === 'CH' ? $t('wd.heuteNachtDaten.fuerDieSchweiz') : $t('wd.heuteNachtDaten.fuerDiesenStandort');
  return $t('wd.heuteNachtDaten.amtlicheWarnungenNichtAngebunden', { wo });
}

export type HnZustand =
  | 'karte'
  /** Warn-Orte da, aber noch keine Werte (erster Lauf steht aus) */
  | 'neu'
  /** nur Ausland (fuerLand): kein einziger Wert — neuer Ort oder Wetterdienst gestört */
  | 'ohne_werte'
  /** nur Objekte ohne Standort */
  | 'ohne_standort';

export function hnZustand(d: HeuteNacht): HnZustand {
  if (d.gebiet.zellen === 0) return 'ohne_standort';
  if (d.ohne_werte) return 'ohne_werte';
  if (!d.stand_at && d.stunden.every((s) => s.ampel === null && s.t === null)) return 'neu';
  return 'karte';
}

/**
 * Sichtbar? (5.3) Nur wenn der Server es freigibt (karte_live), 1.10.–30.4. immer, sonst erst ab gelb; nie ohne Warn-Ort —
 * Ausnahme: nur Objekte ohne Standort → Hinweis, aber nur für Inhaber/Verwalter (die den Standort eintragen können).
 */
export function hnSichtbar(d: HeuteNacht, jetzt: number, tz: string, darfObjekte: boolean, abgerufen = jetzt): boolean {
  if (!d.karte_live) return false;
  if (d.gebiet.zellen === 0) return darfObjekte && d.ohne_standort_n > 0 && inSaison(jetzt, tz);
  return inSaison(jetzt, tz) || kartenKopf(d, jetzt, tz, abgerufen).gefahr || (amtlichAktuell(d.amtlich, jetzt)?.length ?? 0) > 0;
}

/** Eisregen in den nächsten 12 Std.? (rot heißt dann „Eisregen-Gefahr“) */
export function eisregenInSicht(d: HeuteNacht): boolean {
  return d.stunden.slice(0, 12).some((s) => s.art === 'gefrierend' && (s.ampel ?? 0) >= 1);
}

/** „Glätte jetzt“: morgens (04:00–11:59) und die laufende Stunde ab orange */
export function glaetteJetzt(d: HeuteNacht, jetzt: number, tz: string): boolean {
  const { h } = ortsTeile(jetzt, tz);
  return h >= 4 && h < 12 && (d.stunden[0]?.ampel ?? 0) >= 2;
}

/** Ein Satz für Bildschirmleser (5.3): Titel, Lage, Tiefstwert, Ampel, Morgen-Satz */
export function vorleseSatz(d: HeuteNacht, jetzt: number, tz: string, abgerufen = jetzt): string {
  const { m, amp, kopf } = kartenKopf(d, jetzt, tz, abgerufen);
  const titel = kopf.titel ?? hnTitelText(jetzt, tz);
  const ts = d.stunden.slice(0, 12).map((s) => s.t).filter((t): t is number => t !== null);
  const tmin = ts.length ? Math.round(tempWert(Math.min(...ts))) : null;
  const teile = [
    `${titel}: ${kopf.heute && d.lage.satz ? `${kopf.heute}: ` : ''}${d.lage.satz ? d.lage.satz.replace(/\.$/, '') : $t('wd.heuteNachtDaten.wetterlage')}.`,
    tmin !== null ? $t('wd.heuteNachtDaten.tiefsteTemperaturGrad', { w: tmin < 0 ? $t('wd.heuteNachtDaten.minus') : '', abs: Math.abs(tmin) }) : '',
    `${amp.wort}.`,
    m ? `${m.satz.replace(' ✓', '')}.` : '',
  ];
  const frost = frostZeile(d, jetzt, tz);
  if (frost) teile.splice(1, 0, `${frost}.`);
  return teile.filter(Boolean).join(' ');
}

const EREIGNIS_WORT: Record<string, string> = {
  get schnee() { return $t('wd.heuteNachtDaten.schneefall'); },
  get eisregen() { return $t('wd.heuteNachtDaten.gefrierenderRegen2'); },
  get schnee_ende() { return $t('wd.heuteNachtDaten.schneefallVorbei'); },
  get amtlich() { return $t('wd.heuteNachtDaten.amtlicheWarnung'); },
};
const $MENGE_KLASSE = () => [...(usMasse() ? ['0–0.4 in', '0.4–1.2 in', '1.2–2 in', '2–4 in'] : ['0–1 cm', '1–3 cm', '3–5 cm', '5–10 cm']), $t('wd.heuteNachtDaten.ueber10Cm')];
let MENGE_KLASSE = $MENGE_KLASSE();
$modulText(() => (MENGE_KLASSE = $MENGE_KLASSE()));

// ---------------------------------------------------------------------------------------------- Nur Aktuelles (27.11.)
// Alex 27.11.: Auf der Übersicht stand am Freitag noch die amtliche Warnung vom Donnerstag („Gelbe Schneewarnung von Do,
// 26.11. 00:00 bis Do, 26.11. 14:00“): Das Ereignis lief am Server bis Fr 08:00 weiter (Folgewarnung), die Karte zeigte
// dazu den Wortlaut der ersten Mitteilung von Do 07:12. Die Karte zeigt deshalb nur, was jetzt noch gilt bzw. heute/die
// kommende Nacht betrifft; der volle Verlauf (30 Tage) bleibt auf der Seite „Alle Mitteilungen“. Reine Rechnung, Zeiten in
// der Ortszeit des Betriebs (ortsTeile), nie per toISOString.

/** Ereignis ohne Gültigkeitsende und ohne Zustand „läuft“/„angekündigt“: höchstens so lange nach Beginn bzw. Mitteilung aktuell. */
export const EREIGNIS_ALT_MS = 24 * 3_600_000;
/** Der Wortlaut einer Mitteilung gilt als aktuell, wenn sie heute (Ortszeit) oder vor höchstens 12 Std. kam. */
export const WORTLAUT_FRISCH_MS = 12 * 3_600_000;
/** „Schneefall vorbei“ (K7) bleibt nach dem Ende noch so lange stehen (wie das 6-Std.-Fenster des Servers). */
export const VORBEI_ZEIGEN_MS = 6 * 3_600_000;

const ms = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const x = Date.parse(iso);
  return Number.isFinite(x) ? x : null;
};
const gleicherTag = (a: number, b: number, tz: string): boolean => {
  const x = ortsTeile(a, tz);
  const y = ortsTeile(b, tz);
  return x.j === y.j && x.mo === y.mo && x.t === y.t;
};

/** Amtliche Warnungen, die noch gelten (Ende in der Zukunft; ohne Ende: wie vom Server, der nur laufende schickt). */
export function amtlichAktuell(liste: HnAmtlich[] | null, jetzt: number): HnAmtlich[] | null {
  if (!liste) return liste;
  return liste.filter((a) => {
    const bis = ms(a.bis);
    return bis === null || bis > jetzt;
  });
}

/** Wortlaut der letzten Mitteilung noch aktuell? (heute gesendet oder ≤ 12 Std.; nie aus der Zukunft) */
export function wortlautFrisch(e: HnEreignis, jetzt: number, tz: string): boolean {
  const at = ms(e.mitteilung?.at);
  if (at === null || at > jetzt + 5 * 60_000) return false;
  return jetzt - at <= WORTLAUT_FRISCH_MS || gleicherTag(at, jetzt, tz);
}

/**
 * Gehört das Ereignis auf die Übersicht?
 *   · beendet → nur mit frischer „Schneefall vorbei“-Mitteilung (K7, ≤ 6 Std.); sonst gilt nichts mehr davon (auch eine
 *     vorzeitig aufgehobene amtliche Warnung nicht)
 *   · Gültigkeitsende vorbei → nein (z. B. amtliche Warnung abgelaufen, auch wenn der Server sie noch als laufend führt)
 *   · läuft / angekündigt → ja (der Server sagt, dass es gilt)
 *   · sonst: mit Ende in der Zukunft ja, ohne Ende nur, wenn Beginn bzw. letzte Mitteilung ≤ 24 Std. zurückliegen
 */
export function ereignisAktuell(e: HnEreignis, jetzt: number): boolean {
  const ende = ms(e.ende);
  const at = ms(e.mitteilung?.at);
  const atOk = at !== null && at <= jetzt + 5 * 60_000;
  if (e.status === 'beendet') return e.mitteilung?.art === 'K7' && atOk && jetzt - at <= VORBEI_ZEIGEN_MS;
  if (ende !== null && ende <= jetzt) return false;
  if (e.status === 'laeuft' || e.status === 'angekuendigt' || ende !== null) return true;
  const bezug = Math.max(atOk ? at : -Infinity, ms(e.beginn) ?? -Infinity);
  return Number.isFinite(bezug) && jetzt - bezug <= EREIGNIS_ALT_MS;
}

/** Ereignisse für die Übersicht: nur aktuelle (Reihenfolge des Servers) und wie viele weggelassen wurden. */
export function aktuelleEreignisse(liste: HnEreignis[] | null, jetzt: number): { zeigen: HnEreignis[]; ausgeblendet: number } {
  if (!liste) return { zeigen: [], ausgeblendet: 0 };
  const zeigen = liste.filter((e) => ereignisAktuell(e, jetzt));
  return { zeigen, ausgeblendet: liste.length - zeigen.length };
}

/**
 * Satz zur Höhe hinter der Fußzeile (nur aufgeklappt, wie App hoehenHinweis): für jeden Betrieb mit einem Ort außerhalb
 * DE/AT/CH, auch wenn er selbst in DE/AT/CH sitzt — dann sagt der Satz dazu, dass nur die Objekte außerhalb gemeint sind.
 * null = kein solcher Ort oder gerade keine Werte.
 */
export const hoehenHinweis = (d: Pick<HeuteNacht, 'hoehe_modell' | 'ohne_werte'>, land: string | null | undefined): string | null =>
  !d.hoehe_modell || d.ohne_werte ? null : faehigFuer(land).glaetteWeckung ? $t('wd.heuteNachtDaten.hoeheWettermodellSitzDach') : $t('wd.heuteNachtDaten.hoeheWettermodell');

/** Quellen unter den Mitteilungen im Ausland: die der Kartenwerte (nennungen) und die der Mitteilungen (nennungen_guide), ohne Doppelte */
export function quellenDerMitteilungen(d: Pick<HeuteNacht, 'quellen' | 'ausland_nennungen' | 'ausland_nennungen_guide'>): string[] {
  return [...new Set([...weitereQuellen(d.quellen, d.ausland_nennungen), ...(d.ausland_nennungen_guide ?? [])])];
}

/**
 * Quelle direkt am Eisregen-Ereignis (K5) der Karte: nur dort fließen Messungen ein (nennungen_guide). Die Fußzeile der Karte
 * nennt sie nicht, sie gehört zu den Werten. null = DE/AT/CH, anderes Ereignis oder keine solche Quelle.
 */
export function ereignisQuelle(e: Pick<HnEreignis, 'art'>, d: Pick<HeuteNacht, 'ausland_nennungen_guide'>, land: string | null | undefined): string | null {
  return e.art === 'eisregen' && !faehigFuer(land).glaetteWeckung && d.ausland_nennungen_guide?.length ? d.ausland_nennungen_guide.join(' · ') : null;
}

/**
 * Ereignis des Wetter-Guides (nur Pro) als Zeile — bevorzugt der gesendete Wortlaut (Server, ohne Namen), aber nur, wenn er
 * aktuell ist (wortlautFrisch); sonst die Zeile aus den heutigen Werten des Ereignisses. Ein Beginn vor heute steht nicht
 * mehr da (läuft schon), nur noch das Ende.
 */
export function ereignisZeile(e: HnEreignis, jetzt: number, tz: string): string {
  if (e.mitteilung?.titel && e.mitteilung.text && wortlautFrisch(e, jetzt, tz)) {
    const um = e.mitteilung.at && Number.isFinite(Date.parse(e.mitteilung.at)) ? ` (${standText(Date.parse(e.mitteilung.at), jetzt, tz)})` : '';
    return `${e.mitteilung.titel}${um}: ${e.mitteilung.text}`;
  }
  const t = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? standText(Date.parse(iso), jetzt, tz) : null);
  const beginn = ms(e.beginn);
  const von = beginn !== null && beginn < jetzt && !gleicherTag(beginn, jetzt, tz) ? null : t(e.beginn);
  const bis = t(e.ende);
  const menge = e.menge_klasse !== null && MENGE_KLASSE[e.menge_klasse] ? $t('wd.heuteNachtDaten.caMenge', { menge: MENGE_KLASSE[e.menge_klasse] }) : '';
  const orte = e.objekte ? `${e.objekte} ${e.objekte === 1 ? $t('wd.heuteNachtDaten.objekt') : $t('wd.heuteNachtDaten.objekte', { '#': e.objekte })}${e.gemeinde ? ` (${e.gemeinde})` : ''}` : e.gemeinde ?? '';
  return [EREIGNIS_WORT[e.art] ?? $t('wd.heuteNachtDaten.wetterereignis'), von ? $t('wd.heuteNachtDaten.abCa', { von }) : '', bis ? $t('wd.heuteNachtDaten.bisCa2', { bis }) : '', menge, orte].filter(Boolean).join(' · ');
}

/** Objekte mit Einsatz heute (Ortszeit) — nur tagsüber (04:00–14:59) gezählt, sonst null (abends zählt die Nacht). */
export function erledigtHeute(ops: ReadonlyArray<{ property_id: string; started_at: string; canceled: boolean }> | null | undefined, jetzt: number, tz: string): Set<string> | null {
  if (!ops) return null;
  const j = ortsTeile(jetzt, tz);
  if (j.h < 4 || j.h >= 15) return null;
  const out = new Set<string>();
  for (const o of ops) {
    if (o.canceled) continue;
    const ms = Date.parse(o.started_at);
    if (!Number.isFinite(ms) || ms > jetzt + 60_000) continue;
    const t = ortsTeile(ms, tz);
    if (t.j === j.j && t.mo === j.mo && t.t === j.t) out.add(o.property_id);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- Heute-Nacht Stufe 2 (02.12.2026)
// Alex 02.12.: Bei Dauerfrost ohne Neuschnee steht jeden Tag „Glätte möglich“ — richtig, aber Rauschen. Die Karte sagt darum,
// WELCHE Lage es ist (Lage-Art vom Server), verbindet sie mit dem, was vor Ort heute schon erledigt bzw. kontrolliert wurde,
// schlägt bei großer Kälte passende Streumittel vor und wird lebendiger (Szenen-Streifen mit Temperaturverlauf). Gleiche
// Regeln wie die App (WinterDex mobile/src/lib/heuteNacht.ts).

/** Lage-Art der Karte — null ohne Server-Detail bzw. bei zu altem Stand (offline > 12 Std., wie die Art-Zeile). */
export function lageArtZeile(d: Pick<HeuteNacht, 'lage_art'>, zuAlt = false, artDa = false): HnLageArt | null {
  if (zuAlt || !d.lage_art) return null;
  // Alex 08.12.2026 („verständlicher“): „Neue Glätte“ sagt dasselbe wie die Art-Zeile (Schnee, Reif, Nässe …) und hat meist
  // keinen eigenen Satz — dann stand nur „Ob dort noch Eis liegt …“ (gehört zu altem Eis) darunter. Nur noch mit eigenem Satz
  // und ohne Art-Zeile; bestehende Glätte und Schmelzwasser bleiben (eigene Lage). Wie App lageArtZeile.
  if (d.lage_art.k === 'n' && (artDa || !d.lage_art.satz)) return null;
  return d.lage_art;
}

/** Szene des Streifens (dekorativ): was heute Nacht das Wetter prägt. */
export type HnSzene = 'schnee' | 'naesse' | 'reif' | 'sterne' | 'frost' | 'ruhig';
const SZ_SCHNEE: ReadonlySet<string> = new Set(['s', 'n']);
const SZ_NASS: ReadonlySet<string> = new Set(['w', 'u', 'q', 'r', 'p']);

/**
 * Szene aus Glätte-Art, Lage-Art und den nächsten 12 Stunden (Vorrang von oben):
 *   schnee  Glätte-Art s/n oder eine Stunde Schnee/Schneeregen ab „möglich“ · naesse  Glätte-Art w/u/q/r/p oder Lage-Art
 *   „Schmelzwasser“ · Reif bei klarer Nacht: nachts sterne, tagsüber reif · reif  Reif, Luft feucht · frost  trockener Frost
 *   oder bestehende Glätte · sonst nachts und trocken sterne, sonst ruhig (keine Teilchen — nie Sterne zu Regen).
 * Nacht = Ortszeit des Betriebs (istNacht, wie das Trocken-Symbol der Spalten).
 */
export function szeneArt(d: Pick<HeuteNacht, 'glaette' | 'lage_art' | 'stunden'>, jetzt: number, tz: string): HnSzene {
  // nur eine Art, die in den 12 Std. gilt (08.12.2026: mittags Regen, die Schneeglätte erst morgen früh → kein Schneefall jetzt)
  const g = artZeit(d, jetzt) === 'jetzt' ? (d.glaette?.g ?? null) : null;
  const naechste = d.stunden
    .filter((s) => {
      const t = Date.parse(s.ts);
      return Number.isFinite(t) && t + STUNDE_MS > jetzt;
    })
    .slice(0, 12);
  if ((g && SZ_SCHNEE.has(g)) || naechste.some((s) => (s.art === 'schnee' || s.art === 'schneeregen') && (s.ampel ?? 0) >= 1)) return 'schnee';
  if ((g && SZ_NASS.has(g)) || d.lage_art?.k === 't') return 'naesse';
  const o = ortsTeile(jetzt, tz);
  const nacht = istNacht(o.mo, o.h * 60 + o.mi);
  if (g === 'k') return nacht ? 'sterne' : 'reif';
  if (g === 'm') return 'reif';
  if (g === 'f' || d.lage_art?.k === 'b') return 'frost';
  const trocken = naechste.length > 0 && naechste.every((s) => s.art === 'trocken');
  return nacht && trocken ? 'sterne' : 'ruhig';
}

/**
 * Läuft die Animation? Nur im Bild, nur bei sichtbarem Tab, nie bei „Bewegung reduzieren“ (prefers-reduced-motion). Die
 * Animation selbst ist endlich (3 Durchläufe à 4 s, index.css) und startet nur neu, wenn die Karte wieder sichtbar wird
 * oder die Szene wechselt.
 */
export function szeneLaeuft(z: { sichtbar: boolean; tabSichtbar: boolean; reduziert: boolean }): boolean {
  return z.sichtbar && z.tabSichtbar && !z.reduziert;
}

const ABSTUMPFEND = ['Splitt', 'Granulat'] as const;
const TAUEND = ['Salz', 'Sole'] as const;
const $VORGABEN = () => $t('wd.heuteNachtDaten.oertlicheVorgabenZuStreumitteln');
let VORGABEN = $VORGABEN();
$modulText(() => (VORGABEN = $VORGABEN()));
/**
 * Vorschlag unter dem Streumittel-Hinweis des Servers (nur wenn er da ist, d. h. Tiefstwert ≤ −8 °C): Bezug auf die
 * Streumittel, die der Betrieb hinterlegt hat (org.streumittel_aus = ausgeblendete; null = unbekannt). Abstumpfend = Splitt,
 * Granulat; tauend = Salz, Sole. Keine Rechtsaussage — nur der Hinweis auf örtliche Vorgaben.
 */
export function streuVorschlag(streuDa: boolean, aus: readonly string[] | null | undefined): string | null {
  if (!streuDa) return null;
  const unbekannt = $t('wd.heuteNachtDaten.vorschlagAbstumpfendeMittelWie', { VORGABEN });
  if (!aus) return unbekannt;
  const weg = new Set(aus);
  const abst = ABSTUMPFEND.filter((m) => !weg.has(m));
  const tau = TAUEND.filter((m) => !weg.has(m));
  if (abst.length) return $t('wd.heuteNachtDaten.beiDirHinterlegtDamit', { join: abst.join(' und '), VORGABEN });
  const rest = $t('wd.heuteNachtDaten.fuerDieseKaelteAbstumpfende');
  if (tau.length === 2) return $t('wd.heuteNachtDaten.beiDirSindNur', { rest, VORGABEN });
  if (tau.length === 1) return $t('wd.heuteNachtDaten.beiDirIstNur', { w: tau[0], rest, VORGABEN });
  return unbekannt;
}

/** Einsatz-Metadaten für den Kontroll-Status (fetchOperationMeta): Aktion und Streumittel optional. */
export interface HnOp {
  property_id: string;
  started_at: string;
  canceled: boolean;
  action?: string | null;
  grit_material?: string | null;
}
export interface HnKontrollStand {
  /** betroffene Objekte (Ampel ≥ 1) */
  betroffen: number;
  /** davon mit (nicht storniertem) Einsatz im Zeitraum der Karte (heute bzw. diese Nacht) */
  erledigt: number;
  /** nach dem jeweils LETZTEN Einsatz: gestreut (auch geräumt + gestreut), nur geräumt, kontrolliert ohne Maßnahme */
  gestreut: number;
  geraeumt: number;
  kontrolliert: number;
  strecken: number;
}

/**
 * Zeitraum, für den die Karte gerade steht, als Schlüssel (Ortszeit des Betriebs, nie toISOString). Richtet sich allein nach dem
 * Namen der Karte (hnTitel): „Heute“ = der Ortstag, „Heute Nacht“ = die laufende Nacht, nach Mitternacht noch die vom Vorabend.
 */
function kartenZeitraum(ms: number, tz: string, name: ReturnType<typeof hnTitel>): string {
  const o = ortsTeile(ms, tz);
  if (name === 'Heute') return `tag ${o.j}-${o.mo}-${o.t}`;
  if (hnTitel(ms, tz) !== 'Heute Nacht') return 'tagsüber';
  const abend = new Date(Date.UTC(o.j, o.mo - 1, o.h < 12 ? o.t - 1 : o.t));
  return `nacht ${abend.getUTCFullYear()}-${abend.getUTCMonth() + 1}-${abend.getUTCDate()}`;
}

/**
 * Kontroll-Status der betroffenen Objekte. Heißt die Karte „Heute“, zählt der Ortstag des Betriebs ab 00:00. Heißt sie „Heute
 * Nacht“, zählen nur Einsätze dieser Nacht (ab 15 Uhr, nach Mitternacht ab 15 Uhr des Vortags): Wer um 5:30 gestreut hat, hat
 * die neue Glätte vom Abend noch nicht erledigt (24.12.2026, ersetzt die Festlegung vom 02.12.). Gleiche Regel wie die App. Je
 * Objekt zählt der LETZTE Einsatz. null = nichts zu sagen (keine Einsätze geladen, keine betroffenen Objekte).
 */
export function kontrollStand(d: HeuteNacht, ops: ReadonlyArray<HnOp> | null | undefined, jetzt: number, tz: string): HnKontrollStand | null {
  if (!ops) return null;
  const b = betroffen(d);
  if (!b.objekte.length) return null;
  const ziel = new Set(b.objekte);
  const name = hnTitel(jetzt, tz);
  const zeitraum = kartenZeitraum(jetzt, tz, name);
  const letzter = new Map<string, { at: number; aktion: string | null }>();
  for (const o of ops) {
    if (o.canceled || !ziel.has(o.property_id)) continue;
    const ms = Date.parse(o.started_at);
    if (!Number.isFinite(ms) || ms > jetzt + 60_000 || kartenZeitraum(ms, tz, name) !== zeitraum) continue;
    const alt = letzter.get(o.property_id);
    if (!alt || alt.at < ms) letzter.set(o.property_id, { at: ms, aktion: typeof o.action === 'string' ? o.action : null });
  }
  const st: HnKontrollStand = { betroffen: b.objekte.length, erledigt: letzter.size, gestreut: 0, geraeumt: 0, kontrolliert: 0, strecken: b.strecken };
  for (const x of letzter.values()) {
    if (x.aktion === 'gritted' || x.aktion === 'cleared_gritted') st.gestreut++;
    else if (x.aktion === 'cleared') st.geraeumt++;
    else if (x.aktion === 'checked_no_action') st.kontrolliert++;
  }
  return st;
}

/**
 * Zeile für den Chef: „7 von 12 betroffenen Objekten heute erledigt oder kontrolliert“ (alle: „Alle 12 betroffenen Objekte
 * heute erledigt ✓“) und darunter „4 gestreut · 2 geräumt · 1 kontrolliert ohne Maßnahme“ (nur Teile > 0). Noch keines
 * erledigt → null (dann wie bisher „Betroffen: …“).
 */
export function kontrollZeile(st: HnKontrollStand): { zeile: string; unter: string | null; alle: boolean } | null {
  if (!st.erledigt || !st.betroffen) return null;
  const alle = st.erledigt >= st.betroffen;
  const str = st.strecken ? $t('wd.heuteNachtDaten.betroffen', { strecken: st.strecken, w: st.strecken === 1 ? $t('wd.heuteNachtDaten.strassenTour') : $t('wd.heuteNachtDaten.strassenTouren', { '#': st.strecken }) }) : '';
  const zeile = alle
    ? st.betroffen === 1
      ? $t('wd.heuteNachtDaten.dasBetroffeneObjektIst', { str })
      : $t('wd.heuteNachtDaten.alleBetroffenenObjekteHeute', { betroffen: st.betroffen, str, '#': st.betroffen })
    : $t('wd.heuteNachtDaten.vonBetroffenenObjektenHeute', { erledigt: st.erledigt, betroffen: st.betroffen });
  const teile = [
    st.gestreut ? $t('wd.heuteNachtDaten.gestreut', { gestreut: st.gestreut }) : '',
    st.geraeumt ? $t('wd.heuteNachtDaten.geraeumt', { geraeumt: st.geraeumt }) : '',
    st.kontrolliert ? $t('wd.heuteNachtDaten.kontrolliertOhneMassnahme', { kontrolliert: st.kontrolliert }) : '',
  ].filter(Boolean);
  return { zeile, unter: teile.length ? teile.join(' · ') : null, alle };
}
