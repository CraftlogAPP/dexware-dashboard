// Prüf-Apps: Was geschieht mit dem Kartenpunkt eines Orts, wenn im Dashboard die Adresse geändert wird? Gleiche Regel wie die
// Apps (mobile/src/lib/standortAdresse.ts): Der Punkt bleibt, außer jemand wählt ausdrücklich „neu bestimmen“. Vorher verwarf
// jede Änderung am Adressfeld den Punkt ohne Frage — auch einen vor Ort festgelegten, sogar bei einem Tippfehler.
// Das Dashboard sucht selbst keine Adressen (Datenschutz): Mit Häkchen wird der Punkt geleert, und die App setzt ihn, sobald der
// Ort dort gespeichert wird. Ohne Punkt zeigt der Nachweis keinen Abstand statt eines falschen.
// Getestet in tests/pruefen-koordinaten.test.mjs.
import type { FieldDef, FormValues } from '../components/form';

export interface OrtMitPunkt {
  address: string;
  lat: number | null;
  lng: number | null;
}

/** Leerzeichen und Groß-/Kleinschreibung zählen nicht als Änderung (wie die Apps). */
const vergleichbar = (a: string | null | undefined): string => (a ?? '').replace(/\s+/g, '').toLowerCase();

/** Hat der Ort einen Kartenpunkt und ist die Adresse inhaltlich eine andere? Nur dann gibt es etwas zu fragen. */
export function fragtNachKartenpunkt(ort: OrtMitPunkt | null | undefined, neueAdresse: string): boolean {
  if (!ort || ort.lat == null || ort.lng == null) return false;
  const neu = vergleichbar(neueAdresse);
  return neu !== '' && neu !== vergleichbar(ort.address);
}

/** Geänderte Spalten eines Orts: Der Kartenpunkt wird nur mit Häkchen geleert. Ändert `diff` direkt und gibt ihn zurück. */
export function mitKartenpunkt<T extends object>(diff: T, vorher: OrtMitPunkt, eingabe: { address: string; kartenpunkt_neu?: boolean }): T {
  if (eingabe.kartenpunkt_neu === true && fragtNachKartenpunkt(vorher, eingabe.address)) Object.assign(diff, { lat: null, lng: null });
  return diff;
}

export const KARTENPUNKT_FELD = 'kartenpunkt_neu';

/** Adressfeld und darunter die Frage nach dem Kartenpunkt. Sie erscheint erst, wenn die Adresse wirklich eine andere ist. */
export function adressFelder(ort: OrtMitPunkt | 'new'): FieldDef[] {
  const mitPunkt = ort !== 'new' && ort.lat != null && ort.lng != null;
  return [
    {
      key: 'address',
      label: 'Adresse',
      required: true,
      hint: mitPunkt
        ? undefined
        : 'Den Kartenpunkt (für den Abstand im Nachweis) setzt die App aus der Adresse, sobald du den Ort dort einmal öffnest und speicherst.',
    },
    ...(mitPunkt
      ? [
          {
            key: KARTENPUNKT_FELD,
            label: 'Kartenpunkt neu aus der Adresse bestimmen',
            kind: 'checkbox' as const,
            hint: 'Ohne Häkchen bleibt der bisherige Kartenpunkt. Mit Häkchen setzt ihn die App neu, sobald du den Ort dort öffnest und speicherst. Bis dahin steht im Nachweis kein Abstand.',
            showIf: (v: FormValues) => fragtNachKartenpunkt(ort, typeof v.address === 'string' ? v.address : ''),
          },
        ]
      : []),
  ];
}
