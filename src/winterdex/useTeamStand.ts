// Team-Stand des Betriebs für Übersicht, Objektliste und Objekt-Tour: jede Minute still neu, solange der Tab sichtbar ist.
// Bis 24.12.2026 fiel jede gescheiterte Abfrage auf die Einsätze von heute zurück. Nach Neuschnee stand dann „Alle Objekte
// erledigt ✓“ da, obwohl Objekte wieder fällig waren. Jetzt gilt der letzte Stand mit Hinweis weiter; ohne ihn ist er unbekannt.
import { useRef } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAsync, useLiveRefresh } from '../components/ui';
import { standText } from './heuteNachtDaten';
import { ladeTeamStand, standDanach, type StandLadung, type TeamStand } from './morgenDaten';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';
import '../i18n/de/wd-pages.ts';

export interface TeamStandLage {
  /** null = noch nicht geladen, unbekannt, am Server nicht vorhanden oder ohne Anmeldung (Beispieldaten) */
  stand: TeamStand | null;
  /** ließ sich nicht laden: weder „erledigt“ noch „offen“ noch „kein Einsatz angeordnet“ behaupten */
  unbekannt: boolean;
  /** Zeitpunkt des gezeigten Stands, wenn sich seither kein neuer laden ließ (sonst null) */
  altSeit: number | null;
  laedt: boolean;
  refresh: () => void;
}

export function useTeamStand(client: SupabaseClient | null, orgId: string | null | undefined): TeamStandLage {
  const bisher = useRef<{ orgId: string; ladung: StandLadung } | null>(null);
  const s = useAsync(async () => {
    if (!client || !orgId) return null;
    const neu = await ladeTeamStand(client, orgId);
    const ladung = standDanach(bisher.current?.orgId === orgId ? bisher.current.ladung : null, neu, Date.now());
    bisher.current = { orgId, ladung };
    return ladung;
  }, [client, orgId]);
  useLiveRefresh([s.refresh], 60_000);
  const l = s.data;
  return {
    stand: l?.art === 'ok' ? l.stand : null,
    unbekannt: l?.art === 'fehler',
    altSeit: l?.art === 'ok' && l.alt ? l.geladen : null,
    laedt: s.loading,
    refresh: s.refresh,
  };
}

/** „Gerade nicht abrufbar – Stand 05:12.“ bzw. ohne letzten Stand der Ladefehler; null = Stand ist frisch */
export function standHinweis({ unbekannt, altSeit }: Pick<TeamStandLage, 'unbekannt' | 'altSeit'>, tz: string, jetzt = Date.now()): string | null {
  if (unbekannt) return $t('wd.api.einsaetzeKonntenNichtGeladen');
  return altSeit === null ? null : $t('wd.pages.Mitteilungen.geradeNichtAbrufbarStand', { standText: standText(altSeit, jetzt, tz) });
}
