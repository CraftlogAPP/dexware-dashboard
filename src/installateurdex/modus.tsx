// AngebotDex-Portal: Angebotsmodus oder Werkstatt-Modus — dieselbe Regel wie die App (lib/werkstatt.ts, Alex 10.11.2026:
// „InstallateurDex WIRD AngebotDex“, Werkstatt-Funktionen hinter einem Schalter). Qualitätsrunde 01.12.2026.
//  • Standard je Betrieb aus den Daten: Werkstatt nur, wenn es echte Anlagen oder Einsätze gibt (Beispieldaten zählen nicht).
//    Bestandsbetriebe sehen das Portal also wie bisher, neue Betriebe den schlanken Angebotsmodus.
//  • Nicht prüfbar (Fehler) → Werkstatt (nichts verschwindet).
//  • Umschalten je Browser und Betrieb gemerkt (wie die App je Gerät). Alle alten Adressen funktionieren in beiden Modi.
//  • Seit Stufe B (Team-Lead/Alex 01.12.2026) heißt „werkstatt“ nur noch: der Zusatz „Anlagen & Wartung“ steht im Menü —
//    die Oberfläche (Start = Angebote, Hauptmenü) ist für alle gleich (Portal.tsx groupsFor).
//  • Stempeluhr (Alex 01.12.2026): neue Zeiten gibt es nicht mehr — vorhandene bleiben als „Zeiten (alt)“ lesbar und exportierbar.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAsync } from '../components/ui';
import { useInst } from './context';
import { readMerk, writeMerk } from './merk';
import { modusAus, modusKey, type PortalModus } from './modusRegel';

export type { PortalModus };

export interface ModusCtx {
  modus: PortalModus;
  /** Gibt es Zeiten aus der früheren Stempeluhr? (Menüpunkt „Zeiten (alt)“) */
  zeitenAlt: boolean;
  /** Ist der Modus aus den Daten schon bestimmt (oder gemerkt)? */
  bereit: boolean;
  setWerkstatt: (on: boolean) => void;
}

const Ctx = createContext<ModusCtx | null>(null);

export function ModusProvider({ children }: { children: ReactNode }) {
  const { data, org } = useInst();
  const key = modusKey(org.id);
  const [gemerkt, setGemerkt] = useState<string | null>(() => readMerk(key));
  // Letztes Ergebnis aus den Daten nur als Vorab-Annahme beim nächsten Laden (kein Umspringen des Menüs);
  // maßgeblich bleibt die frische Prüfung — anders als eine eigene Wahl (gemerkt) wird es jedes Mal neu bestimmt.
  const autoKey = `${key}:auto`;
  const [vorab] = useState<string | null>(() => readMerk(autoKey));
  const spuren = useAsync(() => data.werkstattSpuren(), [data, org.id]);
  const geladen = !spuren.loading;
  const ergebnis = spuren.data;
  useEffect(() => {
    if (geladen && ergebnis) writeMerk(autoKey, ergebnis.werkstatt ? '1' : '0');
  }, [geladen, ergebnis, autoKey]);
  const modus = modusAus(gemerkt, geladen ? (ergebnis ?? null) : vorab === null ? undefined : { werkstatt: vorab === '1' });
  const setWerkstatt = useCallback(
    (on: boolean) => {
      writeMerk(key, on ? '1' : '0');
      setGemerkt(on ? '1' : '0');
    },
    [key],
  );
  const value = useMemo<ModusCtx>(
    () => ({ modus, zeitenAlt: !!ergebnis?.zeiten, bereit: gemerkt !== null || geladen || vorab !== null, setWerkstatt }),
    [modus, ergebnis, gemerkt, geladen, vorab, setWerkstatt],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Außerhalb des Portals (z. B. Einzelseiten-Vorschau): Werkstatt, damit nichts fehlt. */
export function useModus(): ModusCtx {
  return useContext(Ctx) ?? { modus: 'werkstatt', zeitenAlt: false, bereit: true, setWerkstatt: () => {} };
}
