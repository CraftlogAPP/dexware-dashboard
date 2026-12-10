// Was die Abo-Seite (src/components/AboPage.tsx) über den Tarif sagt — als reine Funktion ohne React, damit
// tests/suite-bestand.test.mjs die Entscheidung und die Texte prüfen kann.
//
// Suite-Umstellung 26.11.2026 (Alex): Das Suite-Abo umfasst nur noch die Apps aus SUITE_APPS (registry). In Apps mit
// suiteNurBestand gilt eine Suite nur noch als Bestand (Abo vom Stichtag, ohne Unterbrechung) — die Seite sagt das so,
// verkauft dort keine Suite und wirbt dort nicht mit ihr. Apps mit notInSuite erwähnen die Suite nur als „nicht Teil“.
//
// Paddle-Kasse live (WinterDex, 26.11.2026): Kann der Nutzer hier im Browser kaufen (kasseAn), sagt der Free-Text das und
// der Block „Abo verwalten oder kündigen“ behauptet nicht mehr „Abos laufen über Google Play“ (verwalten = 'neutral').
// Ohne Kasse: Texte wie bisher. Geprüft in tests/paddle-kasse.test.mjs [7c].
//
// Einzel-Apps im Browser (02.12.2026, lib/einzelKasse.ts): Ein im Browser gekauftes Pro/Team dieser App (Suite-Server
// app_web) zählt als eigenes Pro — Name der Stufe, „im Browser gekauft“, verwalten bei Paddle. Geprüft in
// tests/einzel-kasse.test.mjs.
import { inSuite, SUITE_APPS, SUITE_STICHTAG, suiteAppNamen, type AppConfig } from '../apps/registry';
import type { AboInfo, EntitlementInfo } from './abo';

export interface AboAnzeige {
  suiteActive: boolean;
  /** eigenes Pro-Abo oder Pro dieser App laut Suite-Server (Sammel-App/Dankeschön-Code) */
  proActive: boolean;
  /** Pro nur über den Betrieb (org_pro_active: Inhaber-Abo, Rechnung, Kommunal-Lizenz, Bonus) */
  viaOrg: boolean;
  /** Suite gilt hier nur als Bestand (App mit suiteNurBestand) */
  bestand: boolean;
  /** Details des höchsten Tarifs (Store-Abo), sonst null */
  current: EntitlementInfo | null;
  planName: string;
  text: string;
  /** Hinweis, wenn ein Suite-Abo besteht, hier aber nicht gilt — sonst null */
  suiteNichtHierText: string | null;
  /**
   * Hinweis, wenn kein Tarif erkannt wurde, der Suite-Server aber nicht geantwortet hat — „Free“ ist dann nur geraten
   * (ein Bestandskunde soll nicht glauben, er müsse neu kaufen). Die Abo-Seite zeigt dann keine Kauf-Kacheln. Sonst null.
   */
  suiteUnklarText: string | null;
  /**
   * Inhalt des Blocks „Abo verwalten oder kündigen“: 'paddle' = im Browser gekauftes Abo (Paddle), 'neutral' = Free ohne
   * Tarif bei eingeschalteter Kasse (kein „Abos laufen über Google Play“ neben „Direkt hier kaufen“), 'paket' = Pro kommt aus
   * dem Außenanlagen-Paket (Google Play oder Paddle, hier nicht unterscheidbar: beide Wege nennen), sonst 'play' wie bisher.
   */
  verwalten: 'paddle' | 'play' | 'neutral' | 'paket';
}

/** Datum wie überall auf der Abo-Seite: TT.MM.JJJJ */
export function fmtAboDatum(iso: string): string {
  return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Eine Zeile unter „Prüf-Paket (Dexware Suite)“ im Web-Kauf (Anzahl aus der registry, seit 26.11.2026: 9 Apps). */
export function suiteLead(): string {
  return `Pro in allen ${SUITE_APPS.length} Prüf-Apps mit einem Abo`;
}

export function aboAnzeige(
  app: Pick<AppConfig, 'name' | 'notInSuite' | 'suiteNurBestand'>,
  info: AboInfo,
  org: {
    orgPro: boolean;
    bonusUntil: string | null;
    /** Paddle-Kasse an UND dieses Konto darf dort kaufen (Inhaber bzw. Konto ohne Betrieb) — dann „hier im Browser“ */
    kasseAn?: boolean;
    /** Prüf-Paket kann hier im Browser gekauft werden (Prüf-Apps, lib/pruefpaket.ts) — Free-Text nennt das (02.12.2026) */
    pruefpaketImBrowser?: boolean;
    /** Pro/Team dieser App im Browser gekauft (Suite-Server app_web, lib/einzelKasse.ts): Name der Stufe und Ablauf */
    webPro?: { name: string; bis: string | null } | null;
    /** Außenanlagen-Paket läuft (Suite-Server, nur SpielDex): Pro/Team kommt dann daraus, nicht aus der Dexware-App */
    aussenPaket?: 'pro' | 'team' | null;
  },
  jetzt: number = Date.now(),
): AboAnzeige {
  const suiteActive = !!info.suite?.active || info.suiteBackendActive;
  // Pro dieser App aus der Sammel-App „Dexware“ bzw. per Dankeschön-Code (Suite-Server, nur bei Apps mit suiteNurBestand bekannt)
  // Im Browser gekauft (Paddle) geht vor: suite-status meldet es mit &app auch als app_pro (sonst stünde „Dexware-App“ da)
  const webPro = !info.pro?.active && org.webPro ? org.webPro : null;
  const appProServer = !info.pro?.active && !webPro ? info.appProBackend : null;
  const proActive = !!info.pro?.active || !!webPro || !!appProServer;
  const bestand = suiteActive && !!app.suiteNurBestand;
  const bonusActive = !!org.bonusUntil && Date.parse(org.bonusUntil) > jetzt;

  // Suite deckt Pro mit ab — angezeigt werden die Details des höchsten Tarifs.
  const current = suiteActive ? (info.suite?.active ? info.suite : null) : info.pro?.active ? info.pro : null;
  const viaOrg = !suiteActive && !proActive && org.orgPro;
  // Ganzjahres-Paket WinterDex + ObjektDex (28.11.2026): in DIESER App gekauft (Store-Produkt *_ganzjahr_*) oder in der
  // anderen App (Suite-Server 'paket'); Kombi-Preis nur ObjektDex (Suite-Server 'kombi')
  const paketHier = !!info.pro?.active && /(^|_)ganzjahr(_|:|$)/i.test(info.pro.productId ?? '');
  const paket = paketHier || appProServer === 'paket';
  const planName = suiteActive
    ? bestand
      ? 'Dexware Suite (Bestandsschutz)'
      : 'Prüf-Paket (Dexware Suite)'
    : proActive
      ? paket
        ? 'Ganzjahres-Paket (WinterDex + ObjektDex)'
        : appProServer === 'kombi'
          ? `${app.name} Pro (Kombi-Preis)`
          : webPro
            ? webPro.name
            : appProServer && org.aussenPaket
              ? `${app.name} ${org.aussenPaket === 'team' ? 'Team' : 'Pro'} (Außenanlagen-Paket)`
              : `${app.name} Pro`
      : viaOrg
        ? `${app.name} Pro (für deinen Betrieb)`
        : 'Free';

  const text = suiteActive
    ? bestand
      ? `Dein Suite-Abo aus der Zeit vor der Umstellung am ${SUITE_STICHTAG} gilt hier weiter (Bestandsschutz), solange es ohne Unterbrechung läuft. Das heutige Prüf-Paket (Dexware Suite) umfasst ${app.name} nicht mehr — ${app.name} hat seitdem ein eigenes Abo.`
      : `Das Prüf-Paket (Dexware Suite) schaltet Pro in allen ${SUITE_APPS.length} Prüf-Apps frei (${suiteAppNamen()}) — auch in dieser.`
    : viaOrg
      ? `Pro gilt für deinen Betrieb — freigeschaltet über das Abo des Inhabers, auf Rechnung, eine Kommunal-Lizenz oder einen Bonus${bonusActive ? ` (Freischaltung/Bonus bis ${fmtAboDatum(org.bonusUntil!)})` : ''}. Ein eigenes Abo ist nicht nötig.`
      : proActive
        ? paket
          ? `Dein Ganzjahres-Paket ist aktiv — Pro in WinterDex und ObjektDex für dein Konto mit derselben E-Mail-Adresse${
              !paketHier && info.appProBackendExpires ? ` (bis ${fmtAboDatum(info.appProBackendExpires)})` : ''}.${
              paketHier ? '' : ' Verwalten und kündigen kannst du es dort, wo du es gekauft hast: in Google Play unter der App, in der du es abgeschlossen hast, bzw. bei einem Kauf im Browser über den Link in der Bestätigungs-Mail von Paddle.'}`
          : appProServer === 'kombi'
            ? `${app.name} läuft zum Kombi-Preis — solange dein ${app.name === 'WinterDex' ? 'ObjektDex' : 'WinterDex'}-Jahresabo läuft${info.appProBackendExpires ? ` (bis ${fmtAboDatum(info.appProBackendExpires)})` : ''}. Verwalten und kündigen: in Google Play bzw. bei einem Kauf im Browser über den Link in der Bestätigungs-Mail von Paddle.`
            : webPro
              ? `${webPro.name} hast du im Browser gekauft (Zahlungspartner Paddle)${webPro.bis ? ` — gilt bis ${fmtAboDatum(webPro.bis)}` : ''}.`
              : appProServer && org.aussenPaket
                ? `${app.name} ${org.aussenPaket === 'team' ? 'Team' : 'Pro'} ist für dein Konto freigeschaltet — über das Außenanlagen-Paket${info.appProBackendExpires ? ` (bis ${fmtAboDatum(info.appProBackendExpires)})` : ''}.`
                : appProServer
                  ? `${app.name} Pro ist für dein Konto freigeschaltet — ${appProServer === 'gutschein' ? 'mit einem eingelösten Dankeschön-Code' : 'über die Dexware-App'}${info.appProBackendExpires ? ` (bis ${fmtAboDatum(info.appProBackendExpires)})` : ''}.`
                  : `Dein Pro-Abo für ${app.name} ist aktiv.`
        : !inSuite(app)
          ? org.kasseAn
            ? `Du nutzt ${app.name} im Free-Tarif. Pro schließt du hier im Browser oder in der ${app.name}-App (Android) ab. ${app.name} gehört nicht zum Prüf-Paket (Dexware Suite) – ${app.name} hat ein eigenes Abo.`
            : `Du nutzt ${app.name} im Free-Tarif. Pro schließt du in der ${app.name}-App am Handy ab (Google Play). ${app.name} gehört nicht zum Prüf-Paket (Dexware Suite) – ${app.name} hat ein eigenes Abo.`
          : org.kasseAn
            ? `Du nutzt ${app.name} im Free-Tarif. Pro schließt du hier im Browser oder in der ${app.name}-App (Android) ab, das Prüf-Paket in der ${app.name}-App am Handy (Google Play)${org.pruefpaketImBrowser ? ' oder ebenfalls hier im Browser' : ''}.`
            : `Du nutzt ${app.name} im Free-Tarif. Pro oder das Prüf-Paket schließt du in der ${app.name}-App am Handy ab (Google Play)${org.pruefpaketImBrowser ? ', das Prüf-Paket auch hier im Browser' : ''}.`;
  const free = !suiteActive && !proActive && !viaOrg;
  const verwalten: AboAnzeige['verwalten'] =
    current?.store === 'paddle' || (webPro && !current)
      ? 'paddle'
      : appProServer && org.aussenPaket && !current
        ? 'paket'
        : free && org.kasseAn
          ? 'neutral'
          : 'play';

  const suiteNichtHierText =
    !suiteActive && info.suiteNichtHier
      ? `Du hast das Prüf-Paket (Dexware Suite) — es gilt aber nicht für ${app.name}: Seit dem ${SUITE_STICHTAG} gehört ${app.name} nicht mehr dazu und hat ein eigenes Abo. Suite-Abos, die am ${SUITE_STICHTAG} schon bestanden, gelten hier weiter, solange sie ohne Unterbrechung laufen. Dein Prüf-Paket umfasst ${suiteAppNamen()}. Fragen dazu? Schreib uns an support@dexware.app.`
      : null;

  const suiteUnklarText =
    !suiteActive && !proActive && !viaOrg && info.suiteBackendUnknown && !app.notInSuite
      ? `Ob an deinem Konto ${app.suiteNurBestand ? 'ein Dexware-Suite-Abo' : 'ein Prüf-Paket (Dexware Suite)'} hängt, konnten wir gerade nicht prüfen (Suite-Server nicht erreichbar).${
          app.suiteNurBestand
            ? ` Ein Suite-Abo, das am ${SUITE_STICHTAG} schon bestand, gilt in ${app.name} weiter, solange es ohne Unterbrechung läuft.`
            : ''
        } Bitte lade die Seite später neu, bevor du ein Abo abschließt.`
      : null;

  return { suiteActive, proActive, viaOrg, bestand, current, planName, text, suiteNichtHierText, suiteUnklarText, verwalten };
}
