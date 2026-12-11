// Unabhängig prüfen (NACHTRAG-BEWEISKRAFT-2026-12-11): Wer einen WinterDex-Nachweis hat (Versicherung, Gericht,
// Hausverwaltung), prüft ihn ohne Anmeldung auf winterdex.dexware.app/pruefen/ — QR-Code im PDF oder Prüfcode eintippen.
// Die Seite zeigt nur Ja/Nein + Eckdaten (Zeit, Maßnahme, Ort grob), keine Namen und keine Adresse.
// Wortgleich mit der App (mobile/src/lib/pruefen.ts, pruefEintragAbschnitt).
import qrcode from 'qrcode-generator';
import { PRUEF_SEITE } from './types';

/** Link im QR-Code: Code hinter „#“ — er geht so nicht in Server-Protokolle, die Seite liest ihn im Browser. */
export const pruefLink = (code: string) => `https://${PRUEF_SEITE}/#${code}`;

/** QR-Code als SVG ohne Rand, skalierbar (Größe setzt das CSS). Leer bei Fehler. Fehlerkorrektur M. */
export function qrSvg(value: string): string {
  try {
    const qr = qrcode(0, 'M');
    qr.addData(value, 'Byte'); // nur ASCII (Link + Hex-Code)
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  } catch {
    return '';
  }
}

/** CSS für den Prüf-Abschnitt (in den <style>-Block des Berichts). */
export const PRUEF_CSS = `
  .pruef { display: flex; gap: 12px; align-items: flex-start; margin-top: 6px; page-break-inside: avoid; }
  .pruef-qr { width: 23mm; height: 23mm; flex: none; }
  .pruef-qr svg { width: 100%; height: 100%; display: block; }
  .pruef-text { flex: 1; }`;

/** Einzel-Nachweis (eine Fahrt): QR-Code direkt mit dem Prüfcode des Eintrags. Ohne gültigen Prüfcode leer. */
export function pruefEintragAbschnitt(entryHash: string | null | undefined): string {
  if (!entryHash || !/^[0-9a-f]{64}$/.test(entryHash)) return '';
  const svg = qrSvg(pruefLink(entryHash));
  return `<div class="pruef">
      ${svg ? `<div class="pruef-qr">${svg}</div>` : ''}
      <div class="pruef-text small"><b>Unabhängig prüfen, ohne Anmeldung:</b> QR-Code scannen oder auf <b>${PRUEF_SEITE}</b> den
      Prüfcode eingeben. Die Seite zeigt, ob der Eintrag seit der Online-Sicherung unverändert ist (mit Datum, Uhrzeit, Maßnahme,
      ohne Namen und Adresse).</div>
    </div>`;
}
