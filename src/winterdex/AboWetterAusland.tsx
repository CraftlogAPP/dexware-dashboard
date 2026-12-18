// Wetter im Ausland auf der Abo-Seite (Alex 18.12.2026): dieselben Pro-Grenzen wie in DE/AT/CH — die Karte „Heute Nacht“ sieht
// jeder, Mitteilungen aufs Handy gibt es mit Pro (entscheidet der Server). Gezeigt nur außerhalb von DE/AT/CH und erst, wenn
// der Server Karte, Schnee (K4) und Eisregen (K5) für diesen Betrieb freigegeben hat (wetterFaehig mitteilungenImAusland);
// bis dahin, bei Fehlern und in DE/AT/CH steht hier nichts. Wortlaut wie die Kaufseite der App (kauf.grund.wetterAusland).
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAsync } from '../components/ui';
import { ladeHeuteNachtGeteilt } from './heuteNachtDaten';
import { mitteilungenImAusland } from './wetterFaehig';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export default function AboWetterAusland({ sb, orgId, land }: { sb: SupabaseClient; orgId: string; land: string | null | undefined }) {
  const l = useAsync(() => ladeHeuteNachtGeteilt(sb, orgId), [sb, orgId]).data;
  if (l?.art !== 'ok' || !mitteilungenImAusland(land, l.d.karte_live, l.d.guide_live_arten)) return null;
  return <div className="info-box">{$t('wd.AboWetterAusland.text')}</div>;
}
