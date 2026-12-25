// Bearbeiten-Formulare: womit das Speichern vergleicht (nurGeaendert.ts geaendertSeit). Das ist der Stand beim Öffnen und alles, was seitdem
// hinausging, ohne dass eine Antwort kam: Es kann trotzdem gespeichert sein. Stellt jemand den Wert danach zurück, muss auch das hinaus.

import { useRef } from 'react';

/** `id` = die bearbeitete Zeile. Kommt `senden` ohne Fehler zurück, ist das Gesendete vergessen. */
export function useStaende<T extends object>() {
  const gesendet = useRef(new Map<string, T[]>());
  return async (id: string, offen: T, neu: T, senden: (staende: readonly T[]) => Promise<void>) => {
    const vorher = gesendet.current.get(id) ?? [];
    gesendet.current.set(id, [...vorher, neu]);
    await senden([offen, ...vorher]);
    gesendet.current.delete(id);
  };
}
