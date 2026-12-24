// Leerzustände mit Weg (Qualitätsrunde 01.12.2026, C1 #6): vorher stand nur „Noch keine Standorte angelegt.“ — wer
// zum ersten Mal kommt, sah nicht, wo es weitergeht, und Mitglieder suchten einen Knopf, den nur der Inhaber hat.
// Der Fällig-Block der Übersicht verschwand ganz, wenn nichts fällig war; jetzt sagt eine Zeile, dass alles im
// grünen Bereich ist. Getestet in tests/leerzustaende.test.mjs.
import { DUE_SOON_DAYS } from './due';

/** Leere Orts-Liste (Standorte, Baustellen, Lager, Spielplätze, Objekte) — Inhaber und Verwalter bekommen den Weg, Mitarbeiter wissen, wer anlegt. */
export function OrteLeer({
  plural,
  ersten,
  knopf,
  importKnopf,
  appName,
  verwaltet,
  kannImport,
}: {
  /** „Standorte“ */
  plural: string;
  /** „den ersten“ / „die erste“ / „das erste“ */
  ersten: string;
  /** Text des Anlege-Knopfs, z. B. „＋ Standort anlegen“ */
  knopf: string;
  /** Text des Import-Knopfs, z. B. „Leitern importieren“ */
  importKnopf?: string;
  appName: string;
  /** Inhaber oder Verwalter (legen Orte und Einheiten an) */
  verwaltet: boolean;
  kannImport?: boolean;
}) {
  return (
    <div className="card empty">
      {verwaltet ? (
        <>
          Noch keine {plural}. Leg {ersten} oben mit „{knopf}“ an — oder in der {appName}-App.
          {kannImport && importKnopf ? <> Schon eine Liste? „{importKnopf}“ übernimmt sie aus Excel oder CSV.</> : null}
        </>
      ) : (
        <>Noch keine {plural}. {plural} legen der Inhaber und die Verwalter an — in der {appName}-App oder hier im Dashboard.</>
      )}
    </div>
  );
}

/** Übersicht: nichts fällig — statt eines verschwundenen Blocks ein klarer Satz. `tage` = so weit schaut „bald fällig“ voraus. */
export function NichtsFaellig({ tage = DUE_SOON_DAYS }: { tage?: number }) {
  return (
    <>
      <div className="section-head">
        <h2>Fällige Prüfungen</h2>
      </div>
      <div className="card empty">
        Nichts fällig — alles geprüft, und in den nächsten {tage} Tagen wird keine Prüfung fällig.
      </div>
    </>
  );
}
