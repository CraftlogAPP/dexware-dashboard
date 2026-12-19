// Wetter-Hinweis in der Karte „Heute kein Einsatz nötig“ (Alex 19.12.2026: „wenn keine Glätte oder Schnee herrscht, was sagt
// das Objekt?“). Entscheidung: Die App gibt KEIN Objekt von selbst frei („keine Befahrung nötig“ wäre bei Reif ein Haftungs-
// risiko) — sie zeigt nur der Leitung, dass laut Wetterdaten derzeit keine Glätte erwartet wird; festhalten tut die Leitung
// selbst. Gleiche Quelle und Stufe wie der Kopf der Übersicht (heute_nacht → kopfLage, Stufe hn-a0 „Glätte unwahrscheinlich“,
// abends schon „möglich“, wenn für die Nacht etwas erwartet wird), nur wo es den Wetter-Guide gibt (wetterFaehig) und nur mit
// frischem Stand. Jede andere Stufe, keine Daten, alter Stand: nichts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudSun } from 'lucide-react';
import { useAsync, useLiveRefresh } from '../components/ui';
import { useOrgOptional } from '../components/OrgContext';
import { faehigFuer } from './wetterFaehig';
import { ladeHeuteNachtGeteilt, ladungFuerLand } from './heuteNachtDaten';
import { kopfLage } from './morgenDaten';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

/** Die Zeile selbst (rein, auch für die Vorschau) */
export function WetterLageZeile() {
  return (
    <span className="small wd-kein-wetter" style={{ display: 'flex', gap: 6, alignItems: 'flex-start', marginTop: 6 }}>
      <CloudSun className="i" aria-hidden style={{ flex: 'none', width: 16, height: 16, marginTop: 1 }} />
      <span>{$t('wd.WetterLageHinweis.text')}</span>
    </span>
  );
}

export function WetterLageHinweis({ client, orgId, tz }: { client: SupabaseClient; orgId: string; tz: string }) {
  const land = useOrgOptional()?.data?.org.land ?? null;
  const wetter = faehigFuer(land).wetterGuide;
  const hn = useAsync(async () => (wetter ? ladeHeuteNachtGeteilt(client, orgId) : null), [client, orgId, wetter]);
  useLiveRefresh([hn.refresh], 10 * 60_000);
  const l = hn.data ? ladungFuerLand(hn.data, land) : null;
  // nur frischer Stand der Karte — bei Abruffehler kein „keine Glätte“ aus alten Daten
  if (!l || l.art !== 'ok' || !l.d.karte_live) return null;
  const lage = kopfLage(l.d, Date.now(), tz, l.abgerufen);
  return lage.klasse === 'hn-a0' ? <WetterLageZeile /> : null;
}
