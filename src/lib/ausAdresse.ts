import { useState } from 'react';

/**
 * Auswahl, die mit einem Wert aus der Adresse beginnt (Kachel „Nicht bestanden“, „Bericht für diesen Standort“) und
 * danach frei geändert werden kann. Wechselt die Adresse, während die Seite offen bleibt, gilt wieder die Adresse:
 * Bis 24.12.2026 blieb der Filter der Kachel stehen, wenn man danach im Menü „Geräte“ wählte.
 */
export function useAusAdresse<T extends string>(ausAdresse: T): [T, (wert: T) => void] {
  const [stand, setStand] = useState({ ausAdresse, wert: ausAdresse });
  if (stand.ausAdresse !== ausAdresse) setStand({ ausAdresse, wert: ausAdresse });
  return [stand.ausAdresse === ausAdresse ? stand.wert : ausAdresse, (wert) => setStand({ ausAdresse, wert })];
}
