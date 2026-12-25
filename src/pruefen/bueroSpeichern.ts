// Prüfung im Büro nachtragen: Reihenfolge beim Speichern, ohne Anzeige (die steht in BueroMaengel.tsx).
// Wiederholen ist unschädlich: feste Kennungen, und nach einem Teil-Erfolg kommen nur noch die Mängel dran.
// Getestet in tests/pruefen-buero-pruefung.test.mjs.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { FormValues } from '../components/form';
import { einmalAnlegen, ersterStandGespeichert, type Versuch } from '../lib/einmal';
import { wordsOf, type PruefConfig } from './config';

export interface BueroMangel {
  id: string;
  title: string;
  description: string | null;
  severity: string;
  blocked: boolean;
  /** Orts-Modus: betroffene Einheit; null = Ort allgemein */
  einheit: string | null;
}
export type Punkt = { id: string; label: string };
export type Einheit = { value: string; label: string };

export interface Auftrag {
  /** Vom Formular: feste Kennung der neuen Prüfung */
  versuch: Versuch;
  /** Eingaben des Formulars. Steht die Prüfung schon, bleibt es beim ersten Stand (Prüfungen sind unveränderlich). */
  eingabe: FormValues;
  /** Punkte auf „Mangel“ */
  punkte: Punkt[];
  /** Orts-Modus: Einheiten des Orts zur Auswahl */
  einheiten?: () => Promise<Einheit[]>;
  pruefung: (id: string) => Promise<void>;
  /** Muss alle oder keinen speichern */
  maengel: (inspectionId: string, liste: BueroMangel[]) => Promise<void>;
}

/** Stand eines geöffneten Formulars über mehrere Versuche */
export interface BueroStand {
  id: string;
  /** Die Prüfung steht, diese Mängel fehlen noch. null = die Prüfung steht noch nicht */
  offene: BueroMangel[] | null;
  /** Womit die Prüfung hinausging */
  gesendet: { a: Auftrag; liste: BueroMangel[] } | null;
}
export const neuerStand = (id: string): BueroStand => ({ id, offene: null, gesendet: null });

/** `einstufen` fragt Einstufung und Sperre je Punkt ab und wirft bei „Zurück“. */
export async function bueroSpeichern(sb: SupabaseClient, cfg: PruefConfig, v: BueroStand, a: Auftrag, einstufen: () => Promise<BueroMangel[]>): Promise<void> {
  if (!v.offene) {
    const liste = a.punkte.length > 0 ? await einstufen() : [];
    const erster = a.versuch.gesendet;
    const anlegen = async (id: string) => {
      const vorher = v.gesendet;
      v.gesendet = { a, liste };
      try {
        await a.pruefung(id);
      } catch (e) {
        if ((e as { code?: string } | null)?.code === '23505') v.gesendet = vorher; // am Server steht der frühere Versuch
        throw e;
      }
    };
    await einmalAnlegen(sb, 'inspection', a.versuch, a.eingabe, anlegen, async (id) => {
      a.versuch.gesendet = erster; // gespeichert ist und bleibt der erste Stand
      // Seine Mängel gehören dazu, sonst stünde das Teil auf „Geprüft“
      const g = v.gesendet;
      if (g?.liste.length) await g.a.maengel(id, g.liste);
      throw new Error(ersterStandGespeichert());
    });
    v.offene = liste;
  }
  const stand = v.gesendet?.a ?? a;
  if (v.offene.length > 0) {
    try {
      await stand.maengel(v.id, v.offene);
    } catch (e) {
      const W = wordsOf(cfg);
      throw new Error(
        `Die ${W.insp.one} ist gespeichert, ${v.offene.length === 1 ? `der ${W.defect.one}` : `die ${W.defect.many}`} noch nicht. Bitte noch einmal speichern. (${e instanceof Error ? e.message : String(e)})`,
        { cause: e },
      );
    }
    v.offene = [];
  }
  // Seit die Prüfung steht, wurde noch etwas geändert (etwa ein weiterer Punkt auf „Mangel“): nicht still weglassen
  if (JSON.stringify(stand.eingabe) !== JSON.stringify(a.eingabe)) throw new Error(ersterStandGespeichert());
}
