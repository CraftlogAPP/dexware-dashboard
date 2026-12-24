// TourDex-Orte: Standort und Adresse gehören zusammen. Wird im Dashboard die Adresse geändert, gehört der gespeicherte Standort
// noch zur alten. Vorher blieb er still stehen, und TourDex rechnete die Kilometer weiter von dort. Jetzt fragt das Formular wie
// die App (src/lib/ortStandort.ts): behalten oder neu bestimmen, ohne Vorauswahl. Das Dashboard sucht selbst keine Adressen, darum
// wird bei „neu bestimmen“ der Standort geleert (0/0 = keiner), und gesetzt wird er in der App.
// Getestet in tests/tourdex-orte.test.mjs.
import type { FieldDef, FormValues } from '../components/form';

export interface OrtStand {
  address?: string;
  latitude: number;
  longitude: number;
}

/** 0/0 heißt in TourDex „kein Standort“ (so legt das Dashboard neue Orte an). */
export const hatStandort = (p: Pick<OrtStand, 'latitude' | 'longitude'>): boolean => p.latitude !== 0 || p.longitude !== 0;

/** Leerzeichen und Groß-/Kleinschreibung zählen nicht als Änderung (wie die App). */
const vergleichbar = (a: string | null | undefined): string => (a ?? '').replace(/\s+/g, '').toLowerCase();

/** Hat der Ort einen Standort und ist die Adresse inhaltlich eine andere? Nur dann gibt es etwas zu fragen. */
export function fragtNachStandort(ort: OrtStand, neueAdresse: unknown): boolean {
  const neu = vergleichbar(typeof neueAdresse === 'string' ? neueAdresse : '');
  return hatStandort(ort) && neu !== '' && neu !== vergleichbar(ort.address);
}

/** Die Frage unter dem Adressfeld; für neue Orte und Orte ohne Standort gibt es keine. */
export function standortFrage(ort: OrtStand | 'new'): FieldDef[] {
  if (ort === 'new' || !hatStandort(ort)) return [];
  return [
    {
      key: 'standort',
      label: 'Standort des Orts',
      kind: 'select',
      required: true,
      options: [
        { value: 'behalten', label: 'Standort behalten' },
        { value: 'neu', label: 'Neu bestimmen' },
      ],
      hint: 'Der gespeicherte Standort gehört noch zur alten Adresse, und TourDex rechnet damit die Kilometer. Bei „Neu bestimmen“ hat der Ort erst einmal keinen Standort: Öffne ihn dann in der App und tippe einen Adressvorschlag an, oder wähle vor Ort „Aktuellen Standort verwenden“.',
      showIf: (v) => fragtNachStandort(ort, v.address),
    },
  ];
}

/** Zusatz zum Speichern: leert den Standort nur, wenn danach gefragt und „Neu bestimmen“ gewählt wurde. */
export function standortAenderung(ort: OrtStand, v: FormValues): { latitude?: 0; longitude?: 0 } {
  return v.standort === 'neu' && fragtNachStandort(ort, v.address) ? { latitude: 0, longitude: 0 } : {};
}
