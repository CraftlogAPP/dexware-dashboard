// Glätte-Vorschlag in der Einsatz-Steuerung (Alex 19.12.2026 „bau beide“): Sagen die Wetterdaten „Glätte wahrscheinlich“ (oder
// stärker) und ist noch kein Einsatz angeordnet, steht oben „Glätte wahrscheinlich ab ca. 03:00 Uhr“ mit einem Knopf, der das
// Formular „Einsatz anordnen“ vorbereitet (alle Objekte, Beginn = erste Stunde ab orange). Abschicken muss die Leitung selbst —
// es klingelt nichts von allein (glaette-weckung: im Zweifel nicht). Gleiche Quelle/Stufe wie der Kopf der Übersicht
// (heute_nacht → kopfLage), nur mit Wetter-Guide (wetterFaehig) und frischem Stand; sonst nichts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { CloudSnow } from 'lucide-react';
import { useAsync, useLiveRefresh } from '../components/ui';
import { useOrgOptional } from '../components/OrgContext';
import { faehigFuer } from './wetterFaehig';
import { ladeHeuteNachtGeteilt, ladungFuerLand, type HeuteNacht } from './heuteNachtDaten';
import { kopfLage } from './morgenDaten';
import { beginnVorschlaege, uhr } from './einsatzDaten';
import { anordnenVorbereiten, zeitIndexFuer } from './AnordnenSprung';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

/** Erste Stunde ab Stufe 2 („wahrscheinlich“), die noch nicht vorbei ist; null = keine */
export function glaetteAb(d: Pick<HeuteNacht, 'stunden'>, jetzt: number): number | null {
  for (const s of d.stunden) {
    const t = Date.parse(s.ts);
    if (!Number.isFinite(t) || t + 3_600_000 <= jetzt) continue;
    if ((s.ampel ?? 0) >= 2) return t;
  }
  return null;
}

export function GlaetteVorschlag({ client, orgId, tz, laeuft }: { client: SupabaseClient; orgId: string; tz: string; laeuft: boolean }) {
  const land = useOrgOptional()?.data?.org.land ?? null;
  const wetter = faehigFuer(land).wetterGuide;
  const hn = useAsync(async () => (wetter && !laeuft ? ladeHeuteNachtGeteilt(client, orgId) : null), [client, orgId, wetter, laeuft]);
  useLiveRefresh([hn.refresh], 10 * 60_000);
  if (laeuft) return null;
  const l = hn.data ? ladungFuerLand(hn.data, land) : null;
  if (!l || l.art !== 'ok' || !l.d.karte_live) return null;
  const jetzt = Date.now();
  const lage = kopfLage(l.d, jetzt, tz, l.abgerufen);
  if ((lage.klasse !== 'hn-a2' && lage.klasse !== 'hn-a3') || !lage.wort) return null;
  return <GlaetteVorschlagZeile wort={lage.wort} ab={glaetteAb(l.d, jetzt)} jetzt={jetzt} tz={tz} />;
}

/** Die Zeile selbst (rein, auch für die Vorschau) */
export function GlaetteVorschlagZeile({ wort, ab, jetzt, tz }: { wort: string; ab: number | null; jetzt: number; tz: string }) {
  const spaeter = ab != null && ab > jetzt + 10 * 60_000;
  const zeiten = beginnVorschlaege(jetzt, tz);
  const idx = spaeter && ab != null ? zeitIndexFuer(zeiten, ab) : 0;
  const beginn = zeiten[idx]?.ab ?? null;
  return (
    <div className="wd-einsatz-vorschlag" style={{ borderLeft: '3px solid var(--amber)', padding: '6px 0 6px 10px', margin: '8px 0' }}>
      <strong style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <CloudSnow className="i" aria-hidden style={{ flex: 'none' }} />
        {spaeter && ab != null ? $t('wd.GlaetteVorschlag.ab', { wort, uhr: uhr(ab, tz) }) : wort}
      </strong>
      <p className="muted small" style={{ margin: '2px 0 6px' }}>
        {$t('wd.GlaetteVorschlag.text')}
      </p>
      <button type="button" className="btn small" onClick={() => anordnenVorbereiten({ ab: beginn })}>
        {beginn == null ? $t('wd.GlaetteVorschlag.knopfJetzt') : $t('wd.GlaetteVorschlag.knopfAb', { uhr: uhr(beginn, tz) })}
      </button>
    </div>
  );
}
