// Ganzjahres-Brücke WinterDex → ObjektDex/SpielDex/BaumDex (Plan: dexware-suite/docs/ganzjahr-2026-11-24.md, 5.2–5.5).
// Reine Logik ohne React und ohne Server — tests/ganzjahr-uebernahme.test.mjs lädt die Datei direkt.

/**
 * SCHALTER: Ist ObjektDex öffentlich im Play Store?
 *   false (jetzt): Der Eintrag „Nach dem Winter weitermachen“ im WinterDex-Bereich ist unsichtbar (Navigation UND Adresse).
 *                  Die Übernahme im ObjektDex-Bereich bleibt per Direktlink /app/objektdex/aus-winterdex erreichbar
 *                  (der Bereich selbst bleibt `unlisted` in apps/registry.ts).
 *   true:          erst umlegen, wenn ObjektDex in Produktion ist (Plan Punkt 1) — dann auch `unlisted` bei ObjektDex
 *                  entfernen und ObjektDex in suite.js (unter `extern`, eigenes Abo — seit 26.11.2026 nicht im
 *                  Suite-Abo) und apps.json aufnehmen.
 */
export const OBJEKTDEX_OEFFENTLICH = false;

/** Übernahme WinterDex → ObjektDex im Dashboard (Stufe 1, Plan 5.6) */
export const UEBERNAHME_PFAD = '/app/objektdex/aus-winterdex';

/** Ganzjahres-Nachweis je Objekt (Winterdienst aus WinterDex + Objektbetreuung aus ObjektDex in einem PDF) */
export const JAHRESNACHWEIS_PFAD = '/app/objektdex/jahresnachweis';

/** ObjektDex bei Google Play — für den Team-Text nach der Übernahme (ObjektDex gibt es nur für Android). */
export const OBJEKTDEX_PLAY_LINK = 'https://play.google.com/store/apps/details?id=com.objektdex.app';

export type Betriebstyp = 'gemeinde' | 'galabau' | 'hausbetreuung' | 'unbekannt';
export type BrueckenApp = 'objektdex' | 'spieldex' | 'baumdex';

/** Für Vergleiche: klein, Umlaute ausgeschrieben, ß → ss (wie norm() der Importe). */
function klein(s: string): string {
  return s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

// Schlagwörter aus Plan 5.4. Kurze Wörter nur am Wortanfang („Stadt Graz“ ja, „Neustadt“ nein; „Markt …“ ja,
// „Supermarkt“ nein; „Amt“ nur als eigenes Wort bzw. „Bauamt“, nie „gesamt“).
const GEMEINDE = /gemeinde|bauhof|wirtschaftshof|kommun|\bstadt|\bmarkt|\bamt\b|bauamt|\.gv\.at\b|\bgde@/;
const HAUSBETREUUNG = /hausbetreu|hausmeister|hauswart|hausverwalt|immobil|facility|objekt|reinigung|wohn/;
const GALABAU = /garten|galabau|gruen|landschaft|baumpflege|forst|winterdienst|raeum|lohnunternehm|agrar|erdbau|bagger/;

/**
 * Betriebstyp grob schätzen — NUR für Reihenfolge der Kacheln und die BaumDex-Kachel, nie zum Ausblenden der Seite
 * (Plan 5.4). Quelle: Betriebsname und E-Mail des Inhabers, auf dem Gerät, ohne Server.
 * Reihenfolge der Prüfung: Gemeinde vor Hausbetreuung vor GaLaBau/Winterdienst — „Hausbetreuung & Winterdienst Huber“
 * ist eine Hausbetreuung („Winterdienst“ steht bei fast allen WinterDex-Kunden im Namen).
 */
export function betriebstyp(name: string | null | undefined, email: string | null | undefined): Betriebstyp {
  const text = klein(`${name ?? ''} ${email ?? ''}`);
  if (GEMEINDE.test(text)) return 'gemeinde';
  if (HAUSBETREUUNG.test(text)) return 'hausbetreuung';
  if (GALABAU.test(text)) return 'galabau';
  return 'unbekannt';
}

/** Höchstens 3 Kacheln je Typ (Plan 5.2/5.4). BaumDex fehlt nur bei Hausbetreuung. */
export function kacheln(typ: Betriebstyp): BrueckenApp[] {
  switch (typ) {
    case 'gemeinde':
      return ['spieldex', 'objektdex', 'baumdex'];
    case 'galabau':
      return ['objektdex', 'baumdex', 'spieldex'];
    case 'hausbetreuung':
      return ['objektdex', 'spieldex'];
    default:
      return ['objektdex', 'spieldex', 'baumdex'];
  }
}

const UTM = 'utm_source=winterdex&utm_medium=dashboard&utm_campaign=nach-dem-winter';

/** Website der App mit Herkunft (messbar, Plan 5.5/5.9) — im Browser/iPhone nie ein Play-Link. */
export function websiteLink(app: BrueckenApp): string {
  return `https://${app}.dexware.app/?${UTM}`;
}

/** Kommunal-Paket (nur bei Typ Gemeinde) */
export const KOMMUNAL_LINK = `https://dexware.app/kommunal/?${UTM}`;

// --- Ganzjahres-Paket WinterDex + ObjektDex (Entscheidung Alex 28.11.2026) -------------------------------------------

/**
 * SCHALTER: Ganzjahres-Paket bewerben (Info-Block auf der Abo-Seite von WinterDex und ObjektDex). Erst am ObjektDex-
 * Launchtag auf true (Uebergabe-Claude/2026-11-28/ganzjahres-paket/LAUNCH.md) — zusammen mit OBJEKTDEX_OEFFENTLICH.
 * Wer das Paket oder den Kombi-Preis HAT, sieht das unabhängig vom Schalter auf der Abo-Seite (src/lib/aboAnzeige.ts).
 * Kauf im Browser (GanzjahrKasse, Paddle) nur mit eingetragenem Angebot (registry paddleKasse.paket/kombi); dann nennt der
 * Info-Text auch „hier im Browser“ (Parameter imBrowser, 01.12.2026), sonst nur die Apps (Google Play).
 */
export const GANZJAHR_PAKET_LIVE = false;

/** Preise laut Play (inkl. MwSt., Stand 28.11.2026) — nur für den Info-Text; in den Apps kommen sie aus dem Store. */
export const PAKET_PREISE = {
  jahr: '119,99 €', monat: '27,99 €', teamJahr: '179,99 €', teamMonat: '43,99 €',
  // Kombi = Paketpreis − eigener Abopreis (Alex 28.11. ~17:35): in ObjektDex für WinterDex-Jahreskunden, in WinterDex für ObjektDex-Jahreskunden
  kombiObjektdex: '49,99 €', kombiObjektdexTeam: '79,99 €', kombiWinterdex: '39,99 €', kombiWinterdexTeam: '59,99 €',
} as const;

/** Info-Text für Free-Konten auf der Abo-Seite (WinterDex/ObjektDex), sonst null. */
export function paketInfoText(
  appId: string,
  stand: { suiteActive: boolean; proActive: boolean; viaOrg: boolean },
  schalter: { live: boolean; objektdex: boolean } = { live: GANZJAHR_PAKET_LIVE, objektdex: OBJEKTDEX_OEFFENTLICH },
  /** Kasse für Paket/Kombi auf dieser Seite sichtbar (AboPage: dieselbe Bedingung wie für <GanzjahrKasse>) */
  imBrowser = false,
): string | null {
  if (!schalter.live || !schalter.objektdex) return null;
  if (appId !== 'winterdex' && appId !== 'objektdex') return null;
  if (stand.suiteActive || stand.proActive || stand.viaOrg) return null;
  const kombi = appId === 'winterdex'
    ? `Schon ObjektDex-Jahreskunde? Dann bekommst du WinterDex Pro in der WinterDex-App zum Kombi-Preis von ${PAKET_PREISE.kombiWinterdex} im Jahr (Team: ${PAKET_PREISE.kombiWinterdexTeam}).`
    : `Schon WinterDex-Jahreskunde? Dann bekommst du ObjektDex Pro in der ObjektDex-App zum Kombi-Preis von ${PAKET_PREISE.kombiObjektdex} im Jahr (Team: ${PAKET_PREISE.kombiObjektdexTeam}).`;
  return `Ganzjahres-Paket: WinterDex + ObjektDex – Pro in beiden Apps für ${PAKET_PREISE.jahr} im Jahr oder ${PAKET_PREISE.monat} im Monat (Team bis 50 Mitarbeiter: ${PAKET_PREISE.teamJahr} im Jahr oder ${PAKET_PREISE.teamMonat} im Monat). Abschluss in der WinterDex- oder ObjektDex-App (Google Play)${imBrowser ? " oder hier im Browser (Zahlung über Paddle)" : ""}; es gilt für dein Konto mit derselben E-Mail-Adresse in beiden Apps. ${kombi}`;
}

// --- Ganzjahres-Paket/Kombi im Browser (Paddle, Alex 28.11.2026: „gleich zum Start“) -----------------------------------

/** Stand des eigenen Kontos laut Suite-Funktion `paket` (nur die Felder, die das Dashboard braucht). */
export interface PaketWebStand {
  angebot: string;
  kombiStufe: 'pro' | 'team' | null;
  eigenesPro: boolean;
  anderesPro: boolean;
}

/** Antwort der Funktion `paket` lose prüfen; Unsinn → null. */
export function paketWebStandAus(body: unknown): PaketWebStand | null {
  const b = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : null;
  if (!b || typeof b.angebot !== 'string') return null;
  const o = (v: unknown) => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});
  return {
    angebot: b.angebot,
    kombiStufe: b.kombi_stufe === 'team' ? 'team' : b.kombi_stufe === 'pro' ? 'pro' : null,
    eigenesPro: o(b.eigenes).pro === true,
    anderesPro: o(b.andere).pro === true,
  };
}

/**
 * Was darf die Abo-Seite im Browser zusätzlich verkaufen? (Pro entscheidet trotzdem der Server.)
 *  · Paket nur, wenn KEIN Abo in einer der beiden Apps läuft — Paddle kann ein laufendes Google-Play-Abo nicht verrechnen,
 *    der Kunde würde doppelt zahlen (in der App wird gewechselt, dort mit Gutschrift).
 *  · Kombi nur, wenn der Server ein bezahltes Jahresabo der ANDEREN App bestätigt (angebot 'kombi') und hier kein eigenes Abo
 *    läuft; die Stufe (Pro/Team) gibt der Server vor.
 *  · Ohne Server-Antwort nichts (nie „blind“ verkaufen); nur WinterDex/ObjektDex; nur mit beiden Schaltern.
 */
export function paketWebAngebot(
  appId: string,
  stand: PaketWebStand | null,
  schalter: { live: boolean; objektdex: boolean } = { live: GANZJAHR_PAKET_LIVE, objektdex: OBJEKTDEX_OEFFENTLICH },
): { paket: boolean; kombi: 'pro' | 'team' | null } {
  const nichts = { paket: false, kombi: null };
  if (!schalter.live || !schalter.objektdex || (appId !== 'winterdex' && appId !== 'objektdex') || !stand) return nichts;
  if (stand.eigenesPro) return nichts;
  if (stand.angebot === 'kombi') return { paket: false, kombi: stand.kombiStufe ?? 'pro' };
  if (stand.angebot === 'paket' && !stand.anderesPro) return { paket: true, kombi: null };
  return nichts;
}

/** Paket-Kennungen der Kombi-Stufe im RevenueCat-Angebot (Kombi Pro = $rc_annual, Kombi Team = team_annual). */
export const KOMBI_WEB_PAKET: Record<'pro' | 'team', string> = { pro: '$rc_annual', team: 'team_annual' };
