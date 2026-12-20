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
import { $t, $gebiet } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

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
  return new Date(iso).toLocaleDateString($gebiet('de-DE'), { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Eine Zeile unter „Prüf-Paket (Dexware Suite)“ im Web-Kauf (Anzahl aus der registry, seit 26.11.2026: 9 Apps). */
export function suiteLead(): string {
  return $t('rahmen.lib.aboAnzeige.proInAllenPruef', { length: SUITE_APPS.length });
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
      ? $t('rahmen.lib.aboAnzeige.dexwareSuiteBestandsschutz')
      : $t('rahmen.lib.aboAnzeige.pruefPaketDexwareSuite')
    : proActive
      ? paket
        ? $t('rahmen.lib.aboAnzeige.ganzjahresPaketWinterdexObjektde')
        : appProServer === 'kombi'
          ? $t('rahmen.lib.aboAnzeige.proKombiPreis', { name: app.name })
          : webPro
            ? webPro.name
            : appProServer && org.aussenPaket
              ? $t('rahmen.lib.aboAnzeige.aussenanlagenPaket', { name: app.name, w: org.aussenPaket === 'team' ? $t('rahmen.lib.aboAnzeige.team') : $t('rahmen.lib.aboAnzeige.pro') })
              : $t('rahmen.lib.aboAnzeige.pro2', { name: app.name })
      : viaOrg
        ? $t('rahmen.lib.aboAnzeige.proFuerDeinenBetrieb', { name: app.name })
        : $t('rahmen.lib.aboAnzeige.free');

  const text = suiteActive
    ? bestand
      ? $t('rahmen.lib.aboAnzeige.deinSuiteAboAus', { SUITE_STICHTAG, name: app.name, name2: app.name })
      : $t('rahmen.lib.aboAnzeige.dasPruefPaketDexware', { length: SUITE_APPS.length, suiteAppNamen: suiteAppNamen() })
    : viaOrg
      ? $t('rahmen.lib.aboAnzeige.proGiltFuerDeinen', { w: bonusActive ? $t('rahmen.lib.aboAnzeige.freischaltungBonusBis', { fmtAboDatum: fmtAboDatum(org.bonusUntil!) }) : '' })
      : proActive
        ? paket
          ? $t('rahmen.lib.aboAnzeige.deinGanzjahresPaketIst', { w: !paketHier && info.appProBackendExpires ? $t('rahmen.lib.aboAnzeige.bis', { fmtAboDatum: fmtAboDatum(info.appProBackendExpires) }) : '', w2: paketHier ? '' : $t('rahmen.lib.aboAnzeige.verwaltenUndKuendigenKannst') })
          : appProServer === 'kombi'
            ? $t('rahmen.lib.aboAnzeige.laeuftZumKombiPreis', { name: app.name, w: app.name === 'WinterDex' ? $t('rahmen.lib.aboAnzeige.objektdex') : $t('rahmen.lib.aboAnzeige.winterdex'), w2: info.appProBackendExpires ? $t('rahmen.lib.aboAnzeige.bis', { fmtAboDatum: fmtAboDatum(info.appProBackendExpires) }) : '' })
            : webPro
              ? $t('rahmen.lib.aboAnzeige.hastDuImBrowser', { name: webPro.name, w: webPro.bis ? $t('rahmen.lib.aboAnzeige.giltBis', { fmtAboDatum: fmtAboDatum(webPro.bis) }) : '' })
              : appProServer && org.aussenPaket
                ? $t('rahmen.lib.aboAnzeige.istFuerDeinKonto', { name: app.name, w: org.aussenPaket === 'team' ? $t('rahmen.lib.aboAnzeige.team') : $t('rahmen.lib.aboAnzeige.pro'), w2: info.appProBackendExpires ? $t('rahmen.lib.aboAnzeige.bis', { fmtAboDatum: fmtAboDatum(info.appProBackendExpires) }) : '' })
                : appProServer
                  ? $t('rahmen.lib.aboAnzeige.proIstFuerDein', { name: app.name, w: appProServer === 'gutschein' ? $t('rahmen.lib.aboAnzeige.mitEinemEingeloestenDankeschoen') : appProServer === 'weihnachten' ? $t('rahmen.lib.aboAnzeige.mitDeinemWeihnachtsgeschenk') : $t('rahmen.lib.aboAnzeige.ueberDieDexwareApp'), w2: info.appProBackendExpires ? $t('rahmen.lib.aboAnzeige.bis', { fmtAboDatum: fmtAboDatum(info.appProBackendExpires) }) : '' })
                  : $t('rahmen.lib.aboAnzeige.deinProAboFuer', { name: app.name })
        : !inSuite(app)
          ? org.kasseAn
            ? $t('rahmen.lib.aboAnzeige.duNutztImFree', { name: app.name, name2: app.name, name3: app.name, name4: app.name })
            : $t('rahmen.lib.aboAnzeige.duNutztImFree2', { name: app.name, name2: app.name, name3: app.name, name4: app.name })
          : org.kasseAn
            ? $t('rahmen.lib.aboAnzeige.duNutztImFree3', { name: app.name, name2: app.name, name3: app.name, w: org.pruefpaketImBrowser ? $t('rahmen.lib.aboAnzeige.oderEbenfallsHierIm') : '' })
            : $t('rahmen.lib.aboAnzeige.duNutztImFree4', { name: app.name, name2: app.name, w: org.pruefpaketImBrowser ? $t('rahmen.lib.aboAnzeige.dasPruefPaketAuch') : '' });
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
      ? $t('rahmen.lib.aboAnzeige.duHastDasPruef', { name: app.name, SUITE_STICHTAG, name2: app.name, SUITE_STICHTAG2: SUITE_STICHTAG, suiteAppNamen: suiteAppNamen() })
      : null;

  const suiteUnklarText =
    !suiteActive && !proActive && !viaOrg && info.suiteBackendUnknown && !app.notInSuite
      ? $t('rahmen.lib.aboAnzeige.obAnDeinemKonto', { w: app.suiteNurBestand ? $t('rahmen.lib.aboAnzeige.einDexwareSuiteAbo') : $t('rahmen.lib.aboAnzeige.einPruefPaketDexware'), w2: app.suiteNurBestand
            ? $t('rahmen.lib.aboAnzeige.einSuiteAboDas', { SUITE_STICHTAG, name: app.name })
            : '' })
      : null;

  return { suiteActive, proActive, viaOrg, bestand, current, planName, text, suiteNichtHierText, suiteUnklarText, verwalten };
}
