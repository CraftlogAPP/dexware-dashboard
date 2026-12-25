// Prüfung im Büro nachtragen wie in der App (Qualitätsrunde 01.12.2026):
//   • kein Zeitpunkt in der Zukunft — ein Nachtrag gilt einer erfolgten Prüfung; ein Zukunftsdatum verschöbe die
//     Fälligkeit (die nächste Frist rechnet ab dem Prüfzeitpunkt)
//   • Prüfpunkte „Mangel“ werden mit der Prüfung als offene Mängel gespeichert: BueroMaengel.tsx, bueroSpeichern.ts
// Getestet in tests/pruefen-buero-pruefung.test.mjs.

/** Spielraum für Uhren, die ein paar Minuten vorgehen. */
const TOLERANZ_MS = 5 * 60_000;

export function pruefeZeitpunkt(iso: string, jetzt: number = Date.now()): void {
  const t = new Date(iso).getTime();
  if (Number.isFinite(t) && t > jetzt + TOLERANZ_MS) {
    throw new Error('Der Zeitpunkt darf nicht in der Zukunft liegen — ein Nachtrag im Büro gilt einer bereits erfolgten Prüfung.');
  }
}
