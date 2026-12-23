// Angaben, die das Gesetz in Großbritannien und Irland im Prüfbericht verlangt — Anzeige wie in der App
// (mobile/src/lib/berichtAngaben.ts):
//   GB: Lifting Operations and Lifting Equipment Regulations 1998, Schedule 1
//   IE: S.I. No. 299 of 2007, Schedule 1 Part E
// Nur bei der wiederkehrenden Prüfung und nur bei Hebezeug (Zurrmittel fallen dort nicht darunter). Alle anderen Länder
// sehen nichts davon. Erfasst werden sie in der App; sie liegen in `measurements` der Prüfung unter „bericht.…“ und zählen
// nie als Messwert (pruefen/rows.ts → ohneBericht).
// Ohne React und mit Dateiendungen: Die Tests laden diese Datei direkt mit Node.
import { landVon } from '../pruefen/abstand.ts';
import { PLAN_TERMIN, planTag } from '../pruefen/due.ts';
import { fmtDate, kindInfo, nextExpertDate, type Inspection, type LiftingItem } from './types.ts';

export type AngabenLand = 'GB' | 'IE';

const FELDER = ['anlass', 'vorige', 'naechste', 'sicher', 'belastung', 'unzugaenglich', 'auftraggeber', 'anschrift', 'arbeit', 'qualifikation', 'gefahr', 'bis', 'reparatur'] as const;
type Feld = (typeof FELDER)[number];
/**
 * anlass: siehe ANLASS · vorige: JJJJ-MM-TT oder „erste“ · naechste: Termin laut Prüfplan (nur GB) · sicher: „ja“ (nur GB) ·
 * unzugaenglich: nur IE · arbeit: „angestellt“ oder „selbst“ (nur GB) · gefahr: „jetzt“, „spaeter“ oder „keine“ · bis: JJJJ-MM-TT
 */
export type Angaben = Partial<Record<Feld, string>>;

const ANLASS: Readonly<Record<string, string>> = {
  aufbau: 'Erste Prüfung nach dem Einbau oder nach dem Aufbau an einem neuen Ort',
  monate6: 'Regelmäßige Prüfung, alle 6 Monate',
  monate12: 'Regelmäßige Prüfung, alle 12 Monate',
  pruefplan: 'Prüfung nach einem Prüfplan',
  ereignis: 'Prüfung nach einem außergewöhnlichen Ereignis',
  erstbenutzung: 'Prüfung vor der ersten Benutzung',
  reparatur: 'Prüfung nach einer Reparatur oder Änderung',
  regelmaessig: 'Regelmäßige Prüfung',
};

/** Verlangt das Land des Betriebs diese Angaben für diese Prüfung? Sonst null. */
export function angabenLand(land: unknown, i: Pick<Inspection, 'type'>, kind: string | null | undefined): AngabenLand | null {
  const l = landVon({ land });
  if ((l !== 'GB' && l !== 'IE') || i.type !== 'expert') return null;
  return kind && kindInfo(kind).lashing ? null : l;
}

export function angabenLesen(m: Record<string, unknown> | null | undefined): Angaben {
  const a: Angaben = {};
  for (const f of FELDER) {
    const v = String(m?.[f === 'naechste' ? PLAN_TERMIN : `bericht.${f}`] ?? '').trim();
    if (v) a[f] = v;
  }
  return a;
}

/** Fehlt eine Pflichtangabe? Das Gesetz lässt offen: Herstelldatum, vorige Prüfung (nur Irland) und die Belastungsprobe. */
export function angabenLuecke(land: AngabenLand, a: Angaben, mangel: boolean): boolean {
  return (
    !a.anlass ||
    (land === 'GB' && ((a.anlass === 'pruefplan' && !a.naechste) || !a.vorige || !a.arbeit)) ||
    (mangel && (!a.gefahr || (a.gefahr === 'spaeter' && !a.bis) || (a.gefahr !== 'keine' && !a.reparatur))) ||
    !a.auftraggeber ||
    !a.anschrift ||
    !a.qualifikation
  );
}

/** Alle Angaben einer Prüfung als [Bezeichnung, Wert], in der Reihenfolge des Gesetzes. Lücken stehen da als „nicht angegeben“. */
export function angabenZeilen(
  land: AngabenLand,
  i: Pick<Inspection, 'measurements' | 'started_at'>,
  dazu: { mangel: boolean; kind?: string; betrieb?: string },
): [string, string][] {
  const a = angabenLesen(i.measurements);
  const fehlt = 'nicht angegeben';
  const tag = (iso: string | undefined) => {
    const d = iso ? planTag(iso) : null;
    return d ? fmtDate(d) : undefined;
  };
  const z: [string, string | undefined][] = [
    ['Anlass der Prüfung', a.anlass && ANLASS[a.anlass]],
    ['Vorige Prüfung', a.vorige === 'erste' ? 'Erste Prüfung dieses Teils' : (tag(a.vorige) ?? (land === 'IE' ? 'unbekannt' : undefined))],
  ];
  if (land === 'GB')
    z.push([
      'Sicher zu benutzen',
      a.sicher !== 'ja' ? 'nicht bestätigt' : a.anlass === 'aufbau' ? 'Das Teil ist richtig eingebaut und kann sicher benutzt werden' : 'Das Teil kann sicher benutzt werden',
    ]);
  if (dazu.mangel) {
    z.push([
      'Gefahr durch den Mangel',
      a.gefahr === 'jetzt'
        ? 'Der Mangel ist schon jetzt eine Gefahr für Personen'
        : a.gefahr === 'keine'
          ? 'Der Mangel ist und wird keine Gefahr für Personen'
          : a.gefahr === 'spaeter'
            ? `Der Mangel kann zur Gefahr für Personen werden, spätestens am: ${tag(a.bis) ?? fehlt}`
            : undefined,
    ]);
    if (a.gefahr !== 'keine') z.push(['Nötige Reparatur, Erneuerung oder Änderung', a.reparatur]);
  }
  z.push(['Nächste Prüfung spätestens am', tag(a.naechste) ?? fmtDate(nextExpertDate(new Date(i.started_at), land, dazu.kind))]);
  z.push(['Belastungsprobe', a.belastung ?? 'keine']);
  if (land === 'IE') z.push(['Teile, die nicht zugänglich waren', a.unzugaenglich ?? 'keine']);
  z.push(['Auftraggeber: Name und Anschrift', a.auftraggeber]);
  if (land === 'IE' || a.arbeit === 'angestellt') z.push(['Arbeitgeber der prüfenden Person', dazu.betrieb && [dazu.betrieb.trim(), a.anschrift].filter(Boolean).join('\n')]);
  else z.push(['Angestellt oder selbständig', a.arbeit === 'selbst' ? 'Selbständig' : undefined]);
  z.push(['Geschäftsanschrift der prüfenden Person', a.anschrift], ['Qualifikation', a.qualifikation]);
  return z.map(([text, wert]) => [text, wert?.trim() || fehlt]);
}

/** Wurde bei dieser Prüfung ein Mangel gefunden? */
export const hatMangel = (i: Pick<Inspection, 'id' | 'checklist'>, defects: readonly { inspection_id?: string | null }[] = []): boolean =>
  defects.some((d) => d.inspection_id === i.id) || Object.values(i.checklist ?? {}).includes('defect');

/** Fehlt im Bericht etwas, das nicht unter „bericht.…“ steht: Betrieb, Prüfort, Tragfähigkeit oder prüfende Person? */
export const stammdatenLuecke = (betrieb: string | null | undefined, ort: string | null | undefined, teil: Pick<LiftingItem, 'wll_kg'> | undefined, pruefer: string | null | undefined): boolean =>
  !betrieb?.trim() || !ort?.trim() || !teil?.wll_kg || !pruefer?.trim();

/**
 * Ausführlicher Rechtssatz mit den Vorschriften zum Bericht selbst. Er steht nur in Berichten, in denen keine Pflichtangabe
 * fehlt. Recht wird nie übersetzt.
 */
export const RECHTSSATZ_VOLL: Readonly<Record<AngabenLand, string>> = {
  GB: 'Basis (Great Britain): Lifting Operations and Lifting Equipment Regulations 1998 (LOLER), regulation 9 (thorough examination and inspection), regulation 10 (reports and defects) and Schedule 1 (information to be contained in a report of a thorough examination).',
  IE: 'Basis: Safety, Health and Welfare at Work (General Application) Regulations 2007 (S.I. No. 299 of 2007), regulation 52 (examination and testing of lifting equipment), regulation 53 (reports by competent persons) and Schedule 1, Part B (periods of thorough examination) and Part E (information to be contained in the report).',
};
