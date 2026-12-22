// 1:1-Kopie aus der App (mobile/src/lib/namensVorschlag.ts) – hier nichts ändern, tests/web-erststart.test.mjs vergleicht.
// Vorschlag für den Betriebsnamen im Erststart (22.12.2026): Wer sich mit Google oder Apple anmeldet, hat dort seinen Namen
// hinterlegt — er steht schon im Konto (user_metadata). Vorher stand hier ein leeres Pflichtfeld; ein Drittel der neuen
// Google-Konten kam nie darüber hinaus. Der Name bleibt ein Vorschlag im Feld: sichtbar, änderbar, später in den Einstellungen
// auch. Kein Raten aus der E-Mail-Adresse, nichts wird irgendwohin geschickt. Rein testbar: scripts/test-namens-vorschlag.js.

/** Längste sinnvolle Vorgabe – ein langer Firmenname passt, eingefügter Fließtext nicht */
const MAX = 60;

// Bewusst ohne \p{…} (Hermes, wie components/ui.tsx und i18n/index.ts): Symbole nach Bereichen, Buchstabe = hat Groß/klein.
/** Emojis samt Hautton, Flaggen und Verbindungszeichen, dazu Pfeile und Zierzeichen (☎ ★ ❄ ⚡) */
const istSymbol = (c: number): boolean =>
  (c >= 0x1f000 && c <= 0x1faff) || (c >= 0x2190 && c <= 0x2bff) || (c >= 0xfe00 && c <= 0xfe0f) || c === 0x200d || c === 0x20e3;
const istBuchstabe = (z: string): boolean => z.toLowerCase() !== z.toUpperCase() || (z.codePointAt(0) ?? 0) >= 0x0590;

/** Name aus den Konto-Angaben, aufgeräumt; '' = kein brauchbarer Vorschlag (dann bleibt das Feld leer) */
export function namensVorschlag(meta: unknown): string {
  if (!meta || typeof meta !== 'object') return '';
  const m = meta as Record<string, unknown>;
  for (const roh of [m.full_name, m.name]) {
    if (typeof roh !== 'string') continue;
    const zeichen = Array.from(roh).filter((z) => !istSymbol(z.codePointAt(0) ?? 0));
    const s = zeichen.join('').replace(/\s+/g, ' ').trim();
    // eine Adresse, eine Nummer oder ein einzelner Buchstabe ist kein Betriebsname
    if (s.length < 3 || s.length > MAX || s.includes('@') || zeichen.filter(istBuchstabe).length < 2) continue;
    return s;
  }
  return '';
}
