// Fotos, die eine App als reines Base64 (ohne „data:“-Kopf) in der Datenbank ablegt (CraftDex photoBase64,
// DokuDex imageBase64), anzeigen und groß öffnen.
//  · datenBild: rohes Base64 → Daten-Adresse; eine schon vollständige Daten-Adresse bleibt, wie sie ist.
//  · oeffneDatenBild: Chrome/Edge sperren das Öffnen einer data:-Adresse in einem neuen Tab (leere Seite
//    „about:blank#blocked“) → das Bild wird als Blob-Adresse geöffnet.

export function datenBild(b64: string, typ = 'image/jpeg'): string {
  const s = b64.trim();
  return s.startsWith('data:') ? s : `data:${typ};base64,${s}`;
}

export function oeffneDatenBild(e: { preventDefault(): void }, src: string): void {
  e.preventDefault();
  void fetch(src)
    .then((r) => r.blob())
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    })
    .catch((err: unknown) => console.warn('Foto konnte nicht geöffnet werden', err));
}
