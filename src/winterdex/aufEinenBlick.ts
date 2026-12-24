// „Auf einen Blick“ im Winterdienst-Nachweis (PDF), Optik-Schliff 09.12.2026: vier Zahlen über der Einsatz-Tabelle wie auf
// der Kunden-Link-Seite — Einsätze im Zeitraum, Tage mit Einsatz, davon vor Ort per GPS bestätigt, letzter Einsatz. Wer
// prüft (Hausverwaltung, Eigentümer), sieht in drei Sekunden, was die Tabelle Zeile für Zeile belegt. Nur eine
// Zusammenfassung: Tabelle, Prüftext und Fuß (der Beweisinhalt) bleiben Wort für Wort.
//
// DIESE DATEI GIBT ES ZWEIMAL, ZEICHENGLEICH: WinterDex mobile/src/pdf/aufEinenBlick.ts und dexware-dashboard
// src/winterdex/aufEinenBlick.ts — App- und Dashboard-PDF zeigen dieselbe Zeile. Bewusst ohne Importe, damit
// mobile/scripts/paritaet-dashboard.js beide einzeln übersetzen und vergleichen kann. Änderung → beide Dateien.

/** Ein GPS-Stempel (Beginn oder Ende) mit dem Abstand, den der Server zum hinterlegten Objekt-Standort gerechnet hat. */
export interface BlickStempel {
  lat?: number | null;
  abstandM?: number | null;
  genauM?: number | null;
  fake?: boolean | null;
}

export interface BlickEinsatz {
  /** Beginn (ISO) */
  beginn: string;
  /** zählt zu „Einsätze im Zeitraum“ (nicht storniert, nicht vom Server abgelehnt) */
  zaehlt: boolean;
  /** Beginn- und End-Stempel */
  stempel: BlickStempel[];
}

export interface BlickZahlen {
  einsaetze: number;
  tage: number;
  vorOrt: number;
  /** Beginn des letzten Einsatzes (ISO) */
  letzter: string | null;
}

/**
 * Vor Ort per GPS bestätigt: mindestens ein Stempel ohne Fake-GPS höchstens max(100 m, 2 × Genauigkeit) vom Objekt — dieselbe
 * Grenze wie die roten Hinweise im PDF und wie „vor Ort per GPS bestätigt“ auf der Kunden-Link-Seite. Seit 24.12.2026 zählt
 * ein Stempel nur bei höchstens ±100 m Genauigkeit: Bei ungefährem Standort (±2000 m) galt sonst alles bis 4 km als vor Ort
 * (NACHTRAG-GPS-GENAUIGKEIT-2026-12-24.sql). Ohne vom Server gerechneten Abstand (z. B. noch nicht übertragen): nicht bestätigt.
 */
export function vorOrtBestaetigt(stempel: BlickStempel[]): boolean {
  return stempel.some(
    (s) => s.lat != null && s.fake !== true && s.abstandM != null && (s.genauM ?? 0) <= 100 && s.abstandM <= Math.max(100, 2 * (s.genauM ?? 0))
  );
}

/** Zahlen der Zeile. `tag` = Kalendertag eines Zeitpunkts in derselben Zeitzone wie die Tabelle. */
export function blickZahlen(ops: BlickEinsatz[], tag: (iso: string) => string): BlickZahlen {
  const gezaehlt = ops.filter((o) => o.zaehlt);
  let letzter: string | null = null;
  for (const o of gezaehlt) {
    const t = Date.parse(o.beginn);
    if (Number.isFinite(t) && (letzter === null || t > Date.parse(letzter))) letzter = o.beginn;
  }
  return {
    einsaetze: gezaehlt.length,
    tage: new Set(gezaehlt.map((o) => tag(o.beginn))).size,
    vorOrt: gezaehlt.filter((o) => vorOrtBestaetigt(o.stempel)).length,
    letzter,
  };
}

/**
 * HTML der Zeile (leer ohne gezählten Einsatz). Inline-Stile, damit App und Dashboard sie ohne eigenes CSS gleich zeigen;
 * `farbe` = dünnes Band oben (App-Blau bzw. Pro-Akzentfarbe). `zeit` formatiert den letzten Einsatz wie die Tabelle.
 */
export function aufEinenBlickHtml(
  ops: BlickEinsatz[],
  fmt: { tag: (iso: string) => string; zeit: (iso: string) => string },
  farbe: string
): string {
  const z = blickZahlen(ops, fmt.tag);
  if (z.einsaetze === 0) return '';
  // „letzter Einsatz“ etwas breiter: Datum mit Uhrzeit bleibt auf A4 in einer Zeile
  const kachel = (zahl: string, text: string, breite = 1) =>
    `<div style="flex:${breite};border:1.5px solid #AFC1D2;border-top:3px solid ${farbe};border-radius:8px;padding:6px 10px">` +
    `<div style="font-size:15px;font-weight:800;color:#0C1B2A">${zahl}</div>` +
    `<div style="font-size:10px;color:#4A5F73">${text}</div></div>`;
  return (
    '<div style="margin:0 0 14px;page-break-inside:avoid;break-inside:avoid">' +
    '<div style="font-size:10px;font-weight:700;color:#4A5F73;margin-bottom:4px">Auf einen Blick</div>' +
    '<div style="display:flex;gap:8px">' +
    kachel(String(z.einsaetze), z.einsaetze === 1 ? 'Einsatz' : 'Einsätze') +
    kachel(String(z.tage), z.tage === 1 ? 'Tag mit Einsatz' : 'Tage mit Einsatz') +
    kachel(`${z.vorOrt} von ${z.einsaetze}`, 'vor Ort per GPS bestätigt') +
    kachel(z.letzter ? fmt.zeit(z.letzter) : '—', 'letzter Einsatz', 1.5) +
    '</div></div>'
  );
}
