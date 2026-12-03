// Objekteinsätze (Kundenwunsch Abrechnung, 03.12.2026): Viele Betriebe rechnen je Anfahrt ab („Anfahrtspauschale je
// Objekteinsatz“, „Streumittelpauschale je Streueinsatz“). In WinterDex legt aber jeder Mitarbeiter seinen eigenen Einsatz
// an — und wer nacheinander Verschiedenes macht (erst Hand, dann Fahrzeug), legt nacheinander zwei an. Darum fasst die
// Excel-Liste Einsätze zu Objekteinsätzen zusammen:
//   • gleiches Objekt, und
//   • zeitlich überschneidend ODER höchstens OBJEKTEINSATZ_LUECKE_MIN Minuten auseinander (Ende des einen bis Beginn des
//     nächsten; die Kette zählt: A–B–C mit je kleiner Lücke = ein Objekteinsatz) — egal wie viele Mitarbeiter
//   • Einsätze ohne Ende zählen mit ihrem Beginn als Ende; unplausibles Ende (vor dem Beginn) ebenso
//   • Stornos zählen nie
//   • „mit Streuen“: mindestens ein Einsatz der Gruppe hat „Gestreut“ oder „Geräumt + gestreut“
// Nummer je Objekt fortlaufend im Zeitraum (1, 2, …) in zeitlicher Reihenfolge — so lässt sich in der Einzelliste nach
// Objekt + Nummer filtern, und die höchste Nummer eines Objekts = seine Objekteinsätze.
// Bewusst ohne Laufzeit-Imports: Node-Tests laden die Datei direkt.

/** Höchstens so viele Minuten Pause zwischen zwei Einsätzen am selben Objekt → derselbe Objekteinsatz. Einzige Stelle. */
export const OBJEKTEINSATZ_LUECKE_MIN = 30;

export interface GruppenEinsatz {
  id: string;
  property_id: string;
  started_at: string;
  ended_at?: string | null;
  action: string;
  canceled?: boolean | null;
}

export interface Objekteinsatz {
  propertyId: string;
  /** fortlaufend je Objekt im Zeitraum, ab 1 */
  nr: number;
  /** Einsatz-IDs der Gruppe in zeitlicher Reihenfolge */
  ids: string[];
  beginnMs: number;
  endeMs: number;
  mitStreuen: boolean;
}

const STREUEN = new Set(['gritted', 'cleared_gritted']);

/** Ende eines Einsatzes für die Gruppierung: ohne / nicht lesbar / vor dem Beginn → der Beginn. */
function endeMs(op: GruppenEinsatz, beginn: number): number {
  const e = op.ended_at ? Date.parse(op.ended_at) : NaN;
  return Number.isFinite(e) && e > beginn ? e : beginn;
}

/**
 * Objekteinsätze aller gültigen Einsätze (Stornos werden übergangen). nrVon: Einsatz-ID → Nummer des Objekteinsatzes.
 * Einsätze mit nicht lesbarem Beginn bilden je einen eigenen Objekteinsatz (nie still weg).
 */
export function objekteinsaetze(ops: readonly GruppenEinsatz[]): { gruppen: Objekteinsatz[]; nrVon: Map<string, number> } {
  const luecke = OBJEKTEINSATZ_LUECKE_MIN * 60_000;
  const jeObjekt = new Map<string, Array<{ op: GruppenEinsatz; b: number; e: number }>>();
  for (const op of ops) {
    if (op.canceled) continue;
    const b = Date.parse(op.started_at);
    const liste = jeObjekt.get(op.property_id) ?? [];
    liste.push({ op, b, e: Number.isFinite(b) ? endeMs(op, b) : b });
    jeObjekt.set(op.property_id, liste);
  }
  const gruppen: Objekteinsatz[] = [];
  const nrVon = new Map<string, number>();
  for (const [propertyId, liste] of jeObjekt) {
    liste.sort((x, y) => (Number.isFinite(x.b) ? x.b : Infinity) - (Number.isFinite(y.b) ? y.b : Infinity) || (x.op.id < y.op.id ? -1 : x.op.id > y.op.id ? 1 : 0));
    let akt: Objekteinsatz | null = null;
    let nr = 0;
    for (const { op, b, e } of liste) {
      if (!akt || !Number.isFinite(b) || !Number.isFinite(akt.endeMs) || b > akt.endeMs + luecke) {
        akt = { propertyId, nr: ++nr, ids: [], beginnMs: b, endeMs: e, mitStreuen: false };
        gruppen.push(akt);
      } else if (e > akt.endeMs) {
        akt.endeMs = e;
      }
      akt.ids.push(op.id);
      if (STREUEN.has(op.action)) akt.mitStreuen = true;
      nrVon.set(op.id, akt.nr);
    }
  }
  return { gruppen, nrVon };
}

/** Zählung je Objekt: Objekteinsätze und davon mit Streuen. */
export function objekteinsatzZahlen(gruppen: readonly Objekteinsatz[]): Map<string, { anzahl: number; mitStreuen: number }> {
  const m = new Map<string, { anzahl: number; mitStreuen: number }>();
  for (const g of gruppen) {
    const z = m.get(g.propertyId) ?? { anzahl: 0, mitStreuen: 0 };
    z.anzahl++;
    if (g.mitStreuen) z.mitStreuen++;
    m.set(g.propertyId, z);
  }
  return m;
}

export const OBJEKTEINSATZ_REGEL = `Einsätze am selben Objekt, die sich zeitlich überschneiden oder höchstens ${OBJEKTEINSATZ_LUECKE_MIN} Minuten auseinanderliegen (Ende des einen bis Beginn des nächsten), zählen als EIN Objekteinsatz – egal wie viele Mitarbeiter. „Mit Streuen“: mindestens ein Einsatz davon „Gestreut“ oder „Geräumt + gestreut“. Einsätze ohne Ende zählen mit ihrem Beginn, Stornos nicht. Blatt „Einsätze“, Spalte „Objekteinsatz-Nr.“: laufende Nummer je Objekt im Zeitraum.`;
