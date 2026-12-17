// Ganzjahres-Paket WinterDex + ObjektDex und Kombi-Preis im Browser (Paddle, Alex 28.11.2026: „gleich zum Start“).
// Erscheint nur mit beiden Schaltern (src/lib/ganzjahr.ts GANZJAHR_PAKET_LIVE + OBJEKTDEX_OEFFENTLICH), mit eingetragenem
// Angebot (registry paddleKasse.paket/kombi) und wenn die Suite-Funktion `paket` für DIESES Konto sagt, was passt
// (paketWebAngebot): Paket nur ohne laufendes Abo in beiden Apps, Kombi nur bei bestätigtem Jahresabo der anderen App.
// Pro entscheidet danach trotzdem der Server (suite-status/paket_lage) — ein Kauf an dieser Karte vorbei gibt kein Pro.
// Gekauft wird im RevenueCat-Projekt winterdex (dort hängt Paddle); der Webhook ordnet Paket bzw. Kombi beiden Apps zu.
import type { Session } from '@supabase/supabase-js';
import { useAsync } from './ui';
import { PaddleKasse, type GekauftInfo } from './PaddleKasse';
import type { KasseKonfig } from '../lib/paddleKasse';
import type { WebPlan } from '../apps/registry';
import { KOMBI_WEB_PAKET, PAKET_PREISE, paketWebAngebot } from '../lib/ganzjahr';
import { ladePaketStand } from '../lib/paketStand';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/** Tarif-Texte (Titel/Reihenfolge) — Preise kommen aus dem RevenueCat-Angebot */
const PAKET_PLAENE: WebPlan[] = [
  { pkg: '$rc_annual', get title() { return $t('rahmen.components.GanzjahrKasse.paketProJahr'); }, price: PAKET_PREISE.jahr, get per() { return $t('rahmen.components.GanzjahrKasse.proJahr'); }, get note() { return $t('rahmen.components.GanzjahrKasse.winterdexProObjektdexPro'); }, best: true, get tag() { return $t('rahmen.components.GanzjahrKasse.ganzesJahr'); } },
  { pkg: '$rc_monthly', get title() { return $t('rahmen.components.GanzjahrKasse.paketProMonat'); }, price: PAKET_PREISE.monat, get per() { return $t('rahmen.components.GanzjahrKasse.proMonat'); }, get note() { return $t('rahmen.components.GanzjahrKasse.monatlichKuendbar'); } },
  { pkg: 'team_annual', get title() { return $t('rahmen.components.GanzjahrKasse.paketTeamJahr'); }, price: PAKET_PREISE.teamJahr, get per() { return $t('rahmen.components.GanzjahrKasse.proJahr'); }, get note() { return $t('rahmen.components.GanzjahrKasse.bis50MitarbeiterJe'); } },
  { pkg: 'team_monthly', get title() { return $t('rahmen.components.GanzjahrKasse.paketTeamMonat'); }, price: PAKET_PREISE.teamMonat, get per() { return $t('rahmen.components.GanzjahrKasse.proMonat'); }, get note() { return $t('rahmen.components.GanzjahrKasse.bis50MitarbeiterJe'); } },
];

export function GanzjahrKasse({
  appId,
  appName,
  konf,
  dexId,
  email,
  session,
  onGekauft,
  land = null,
}: {
  appId: string;
  appName: string;
  konf: KasseKonfig;
  dexId: string;
  email: string;
  session: Session | null | undefined;
  onGekauft: (info: GekauftInfo) => void;
  /** Land des Betriebs (ISO) für den Hinweis „Abrechnung in deiner Landeswährung“ (Update 2, U24) */
  land?: string | null;
}) {
  const stand = useAsync(() => ladePaketStand(appId, session), [appId, session?.access_token]);
  const a = paketWebAngebot(appId, stand.data ?? null);
  const andere = appId === 'winterdex' ? 'ObjektDex' : 'WinterDex';
  return (
    <>
      {a.kombi && konf.kombi ? (
        <PaddleKasse
          appName={appName}
          gruppe={$t('rahmen.components.GanzjahrKasse.kombiPreisFuerJahreskunden', { appName, w: a.kombi === 'team' ? $t('rahmen.components.GanzjahrKasse.team') : $t('rahmen.components.GanzjahrKasse.pro'), andere })}
          lead={$t('rahmen.components.GanzjahrKasse.duHastImJahresabo', { andere, w: a.kombi === 'team' ? $t('rahmen.components.GanzjahrKasse.team2') : '' })}
          hinweis={$t('rahmen.components.GanzjahrKasse.derPreisGiltSolange', { andere, appName })}
          produkt={$t('rahmen.components.GanzjahrKasse.zumKombiPreis', { appName, w: a.kombi === 'team' ? $t('rahmen.components.GanzjahrKasse.team') : $t('rahmen.components.GanzjahrKasse.pro') })}
          plaene={[]}
          nurPakete={[KOMBI_WEB_PAKET[a.kombi]]}
          // Kauf-Bestätigung über die Kombi-Berechtigung im Projekt winterdex (hängt NIE an pro): WinterDex-Kombi `kombi`,
          // ObjektDex-Kombi `kombi_objektdex` (je Pro und Team) — mit „pro“ käme nach dem Kauf nie die Bestätigung
          berechtigung={appId === 'objektdex' ? 'kombi_objektdex' : 'kombi'}
          konf={{ ...konf, offering: konf.kombi }}
          dexId={dexId}
          email={email}
          onGekauft={onGekauft}
          land={land}
        />
      ) : null}
      {a.paket && konf.paket ? (
        <PaddleKasse
          appName={appName}
          gruppe={$t('rahmen.components.GanzjahrKasse.ganzjahresPaketWinterdexObjektde')}
          lead={$t('rahmen.components.GanzjahrKasse.einAboProIn')}
          hinweis={$t('rahmen.components.GanzjahrKasse.giltFuerDeinKonto')}
          produkt={$t('rahmen.components.GanzjahrKasse.dasGanzjahresPaketWinterdex')}
          plaene={PAKET_PLAENE}
          berechtigung="ganzjahr"
          konf={{ ...konf, offering: konf.paket }}
          dexId={dexId}
          email={email}
          onGekauft={onGekauft}
          land={land}
        />
      ) : null}
    </>
  );
}
