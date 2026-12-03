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

/** Tarif-Texte (Titel/Reihenfolge) — Preise kommen aus dem RevenueCat-Angebot */
const PAKET_PLAENE: WebPlan[] = [
  { pkg: '$rc_annual', title: 'Paket Pro · Jahr', price: PAKET_PREISE.jahr, per: 'pro Jahr', note: 'WinterDex Pro + ObjektDex Pro', best: true, tag: 'Ganzes Jahr' },
  { pkg: '$rc_monthly', title: 'Paket Pro · Monat', price: PAKET_PREISE.monat, per: 'pro Monat', note: 'monatlich kündbar' },
  { pkg: 'team_annual', title: 'Paket Team · Jahr', price: PAKET_PREISE.teamJahr, per: 'pro Jahr', note: 'bis 50 Mitarbeiter je App' },
  { pkg: 'team_monthly', title: 'Paket Team · Monat', price: PAKET_PREISE.teamMonat, per: 'pro Monat', note: 'bis 50 Mitarbeiter je App' },
];

export function GanzjahrKasse({
  appId,
  appName,
  konf,
  dexId,
  email,
  session,
  onGekauft,
}: {
  appId: string;
  appName: string;
  konf: KasseKonfig;
  dexId: string;
  email: string;
  session: Session | null | undefined;
  onGekauft: (info: GekauftInfo) => void;
}) {
  const stand = useAsync(() => ladePaketStand(appId, session), [appId, session?.access_token]);
  const a = paketWebAngebot(appId, stand.data ?? null);
  const andere = appId === 'winterdex' ? 'ObjektDex' : 'WinterDex';
  return (
    <>
      {a.kombi && konf.kombi ? (
        <PaddleKasse
          appName={appName}
          gruppe={`${appName} ${a.kombi === 'team' ? 'Team' : 'Pro'} – Kombi-Preis für ${andere}-Jahreskunden`}
          lead={`Du hast ${andere}${a.kombi === 'team' ? ' Team' : ''} im Jahresabo`}
          hinweis={`Der Preis gilt, solange dein ${andere}-Jahresabo läuft. Endet es, läuft ${appName} bis zum Ende des bezahlten Jahres weiter und wird dann nicht zum Kombi-Preis verlängert – wir sagen dir 30 Tage vorher Bescheid. Gilt für dein Konto mit derselben E-Mail-Adresse in beiden Apps.`}
          produkt={`${appName} ${a.kombi === 'team' ? 'Team' : 'Pro'} zum Kombi-Preis`}
          plaene={[]}
          nurPakete={[KOMBI_WEB_PAKET[a.kombi]]}
          // Kauf-Bestätigung über die Kombi-Berechtigung im Projekt winterdex (hängt NIE an pro): WinterDex-Kombi `kombi`,
          // ObjektDex-Kombi `kombi_objektdex` (je Pro und Team) — mit „pro“ käme nach dem Kauf nie die Bestätigung
          berechtigung={appId === 'objektdex' ? 'kombi_objektdex' : 'kombi'}
          konf={{ ...konf, offering: konf.kombi }}
          dexId={dexId}
          email={email}
          onGekauft={onGekauft}
        />
      ) : null}
      {a.paket && konf.paket ? (
        <PaddleKasse
          appName={appName}
          gruppe="Ganzjahres-Paket: WinterDex + ObjektDex"
          lead="Ein Abo, Pro in beiden Apps – günstiger als zwei Einzel-Abos"
          hinweis="Gilt für dein Konto mit derselben E-Mail-Adresse in WinterDex und ObjektDex – im Browser und in beiden Apps."
          produkt="Das Ganzjahres-Paket (WinterDex + ObjektDex)"
          plaene={PAKET_PLAENE}
          berechtigung="ganzjahr"
          konf={{ ...konf, offering: konf.paket }}
          dexId={dexId}
          email={email}
          onGekauft={onGekauft}
        />
      ) : null}
    </>
  );
}
