// Laufzettel — Foto aus dem Browser für den Speicher vorbereiten (Web-Parität 01.12.2026): Der Bucket „pinn“ nimmt nur
// JPEG bis 3 MB. Wie die App (expo-image-manipulator): längste Seite höchstens 1600 px, JPEG; zu groß → Qualität runter.
// Liest nur die Bilddaten (EXIF/Ort fallen beim Neuzeichnen weg — gut für den Datenschutz).

const MAX_SEITE = 1600;
const MAX_BYTES = 3 * 1024 * 1024;

function ladeBild(file: Blob): Promise<HTMLImageElement> {
  return new Promise((ok, nein) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      nein(new Error('Diese Datei ist kein lesbares Bild.'));
    };
    img.src = url;
  });
}

/** Bild → JPEG (≤ 1600 px, ≤ 3 MB). Wirft mit verständlichem Text, wenn es nicht geht. */
export async function fotoFuerSpeicher(file: Blob): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Bitte nur Fotos auswählen.');
  const img = await ladeBild(file);
  const f = Math.min(1, MAX_SEITE / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const w = Math.max(1, Math.round(img.naturalWidth * f));
  const h = Math.max(1, Math.round(img.naturalHeight * f));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Der Browser kann das Bild nicht verkleinern.');
  ctx.drawImage(img, 0, 0, w, h);
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= MAX_BYTES) return blob;
  }
  throw new Error('Das Foto ist zu groß, auch verkleinert.');
}
