import { useEffect, useState } from 'react';
import { APPS } from '../apps/registry';
import { getClient } from '../lib/supabaseClients';
import { fristenPruefung, nameUngeprueft } from './adapters';
import { pruefeApp, type AppStand, type GeprueftListe } from './stand';
import type { DueResult } from './types';

export interface DueChecksState {
  /** Nur Apps mit gefundenen Fälligkeiten (count > 0). */
  results: Record<string, DueResult>;
  totalCount: number;
  /** true bis alle App-Checks abgeschlossen sind (Badges erscheinen davor schon). */
  loading: boolean;
  /** Apps mit persistierter Anmeldung — null solange die Session-Prüfung läuft. */
  signedInCount: number | null;
  /** Anzahl der Apps mit Backend, deren Anmeldung geprüft wird. */
  appCount: number;
  /** Anmelde-Status je App-Id (nur Apps mit Backend enthalten). */
  sessions: Record<string, boolean>;
  /** true sobald der Anmelde-Status aller Apps feststeht. */
  sessionsChecked: boolean;
  /** Namen der angemeldeten Apps: geprüft, nicht geladen, ohne Fristen-Prüfung (vollständig erst nach dem Laden) */
  liste: GeprueftListe;
  /** Namen der angemeldeten Apps mit Fristen-Prüfung, sobald der Anmelde-Status feststeht */
  mitFristen: string[];
}

/** Apps mit eigenem Login (Supabase-Backend) — deren Anmeldung wird geprüft. */
const BACKEND_APPS = APPS.filter((a) => a.status === 'dashboard' && a.supabase && !a.unlisted);

/**
 * Prüft appübergreifend die Fälligkeiten aller Apps mit Supabase-Backend +
 * Adapter. Nutzt den gecachten Client je App (getClient) — kein paralleler
 * GoTrue-Client auf denselben storageKey. Ohne persistierte Session wird die App
 * übersprungen. Eine App, die nicht lädt oder hier keine Fristen-Prüfung hat, steht in `liste`:
 * Startseite und Glocke nennen sie, statt sie als geprüft mitzuzählen (stand.ts).
 * Ergebnisse landen einzeln im State, sobald sie da sind (nicht blockierend).
 */
export function useDueChecks(): DueChecksState {
  const [results, setResults] = useState<Record<string, DueResult>>({});
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<Record<string, boolean>>({});
  const [sessionsChecked, setSessionsChecked] = useState(false);
  const [staende, setStaende] = useState<Record<string, AppStand>>({});

  useEffect(() => {
    let mounted = true;
    const apps = BACKEND_APPS;
    if (apps.length === 0) {
      setLoading(false);
      setSessionsChecked(true);
      return;
    }
    let remaining = apps.length;
    let sessionsRemaining = apps.length;

    for (const app of apps) {
      const markSession = (hasSession: boolean) => {
        if (!mounted) return;
        setSessions((prev) => ({ ...prev, [app.id]: hasSession }));
        sessionsRemaining -= 1;
        if (sessionsRemaining === 0) setSessionsChecked(true);
      };

      void pruefeApp(getClient(app), fristenPruefung(app.id), markSession).then(({ stand, result }) => {
        if (!mounted) return;
        setStaende((prev) => ({ ...prev, [app.id]: stand }));
        if (result && result.count > 0) setResults((prev) => ({ ...prev, [app.id]: result }));
        remaining -= 1;
        if (remaining === 0) setLoading(false);
      });
    }

    return () => {
      mounted = false;
    };
  }, []);

  const totalCount = Object.values(results).reduce((n, r) => n + r.count, 0);
  const signedIn = Object.values(sessions).filter(Boolean).length;
  const namen = (stand: AppStand) => BACKEND_APPS.filter((a) => staende[a.id] === stand).map((a) => a.name);
  return {
    results,
    totalCount,
    loading,
    signedInCount: sessionsChecked ? signedIn : null,
    appCount: BACKEND_APPS.length,
    sessions,
    sessionsChecked,
    liste: { geprueft: namen('geprueft'), fehler: namen('fehler'), ohne: BACKEND_APPS.filter((a) => staende[a.id] === 'ohne').map(nameUngeprueft) },
    mitFristen: sessionsChecked ? BACKEND_APPS.filter((a) => sessions[a.id] && fristenPruefung(a.id)).map((a) => a.name) : [],
  };
}
