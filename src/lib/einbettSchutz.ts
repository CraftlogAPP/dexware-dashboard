// Schutz gegen Einbetten des Dashboards in fremde Seiten (Clickjacking).
//
// GitHub Pages kann keine Kopfzeilen setzen (kein X-Frame-Options, keine CSP mit frame-ancestors — im <meta> wirkt
// frame-ancestors nicht). Deshalb im Skript: Läuft das Dashboard in einem iframe einer ANDEREN Herkunft, wird es nicht
// angezeigt (nur ein Link „in eigenem Fenster öffnen“). Erlaubt bleiben:
//   · gleiche Herkunft (eigene Seiten dürfen sich einbetten),
//   · localhost/127.0.0.1 (Vite-Dev-Server — der Store-Bild-Generator bettet die Vorschau in einen 390-px-iframe ein).

/** true = in einem fremden iframe (nicht anzeigen). Reine Funktion mit Übergabe, damit sie ohne Browser testbar ist. */
export function istFremdEingebettet(w: { self: unknown; top: unknown; location: { hostname: string; origin: string } }, topOrigin: () => string): boolean {
  if (w.self === w.top) return false;
  if (w.location.hostname === 'localhost' || w.location.hostname === '127.0.0.1') return false;
  try {
    // Fremde Herkunft: Zugriff auf top.location wirft (SecurityError) → eingebettet
    return topOrigin() !== w.location.origin;
  } catch {
    return true;
  }
}

export function fremdEingebettet(): boolean {
  try {
    return istFremdEingebettet(window, () => window.top!.location.origin);
  } catch {
    return false;
  }
}
