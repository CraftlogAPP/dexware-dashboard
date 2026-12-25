// Touren (12.12.2026, Alex): Eine Tour ist eine Strecke mit markierten Straßen-Abschnitten. Alles zwischen den Abschnitten
// ist Anfahrt (grau, wird nicht gewertet). Alte Strecken ohne Abschnitte = Tour mit einer Straße (unverändert).
// Reine Rechnung ohne React Native — getestet mit node scripts/test-strassen-tour.js. (lib/tour.ts = Objekt-Tour, etwas anderes.)
//
// Datenmodell (route.abschnitte, Server prüft dasselbe in route_abschnitte_bi):
//   [{name, von, bis}] — Indizes in route.path (inklusive), aufsteigend, ohne Überlappung, je mindestens 2 Punkte.
//   Nur die Straßen stehen drin; alles andere am Pfad ist Anfahrt.
//
// Fahren: EIN Nachweis (route_run) für die ganze Tour mit Abschnittsliste (route_run.abschnitte). Welche Straße wann
// gefahren wurde, erkennt die App selbst (Korridor 25 m wie die Abdeckung, lib/geo coverage = Server wd_route_coverage).
// Ein Punkt kann zu mehreren Straßen gehören (Kreuzung, gemeinsames Stück) — er zählt für jede.
// Zeitraum je Straße: vom ersten bis zum letzten Punkt der ECHTEN Befahrungen (ab 80 m bzw. halber Länge). Kreuzen
// (~50 m Korridor) verschiebt so nie Beginn oder Ende.
// Status je Straße: ab TOUR_GEFAHREN_PCT „gefahren“ — GPS verliert an Straßenenden/Einmündungen erfahrungsgemäß bis
// ~10–15 %; darunter, aber echt befahren: „teilweise“; sonst „nicht gefahren“. Der Fahrer kann eine erkannte Straße beim
// Abschluss als „nicht geräumt“ markieren (nur durchgefahren) — sie zählt dann 0 % (nie mehr, nur weniger).

import { CORRIDOR_M, coverage, distM, flatTrack, type LatLng, pathLengthM, samplePath, simplify, type Track, type TrackPoint } from './geo';

// ------------------------------------------------------------------------------------------------ Texte (Mehrsprachigkeit)
/**
 * Alle Anzeige-Texte und -Formate dieser Datei (Mehrsprachigkeit 16.12.2026). Standard = Deutsch, wie bisher — die
 * Büro-Ansicht übernimmt die Datei 1:1 und bleibt deutsch. Die App setzt andere Sprachen mit setzeStrassenTourTexte()
 * (src/i18n/kopien/strassenTour.ts). Keine Importe hier (die Büro-Ansicht hat kein i18n).
 */
export const STRASSEN_TOUR_TEXTE = {
  nameBeispiel: 'z. B. Oberes Gemeindeviertel', // i18n-ok: Standardtext der Büro-Kopie (App: i18n/kopien/strassenTour.ts)
  nameErsatz: 'Neue Straßen-Tour', // i18n-ok: Standardtext der Büro-Kopie
  nameDoppelt: (name: string) => `Es gibt schon eine Straßen-Tour „${name}“. Du kannst den Namen trotzdem nehmen.`, // i18n-ok: Standardtext der Büro-Kopie
  /** Platzhalter-Namen (kein echter Name): „Straße 3“, „Zusätzliche Straße 2“ — andere Sprachen ergänzen ihr Muster */
  platzhalter: [/^(Zusätzliche )?Straße( \d+)?$/] as readonly RegExp[],
  /** Name einer neu aufgenommenen Straße ohne Straßennamen */
  strasse: (n: number) => `Straße ${n}`, // i18n-ok: Standardtext der Büro-Kopie
  zusatzStrasse: (n: number) => `Zusätzliche Straße ${n}`, // i18n-ok: Standardtext der Büro-Kopie
  offeneZusatz: (name: string | undefined, seit: string) =>
    `Die zusätzliche Straße${name ? ` „${name}“` : ''} (seit ${seit} Uhr) ist noch offen – sie endet jetzt. Im nächsten Schritt kannst du sie wieder entfernen.`, // i18n-ok: Standardtext der Büro-Kopie
  abweichungZusatz: (n: number, liste: string) => `${n === 1 ? '1 zusätzliche Straße' : `${n} zusätzliche Straßen`}${liste}`, // i18n-ok: Standardtext der Büro-Kopie
  abweichungFehlend: (n: number, liste: string) => `${n === 1 ? '1 Straße' : `${n} Straßen`} nicht gefahren${liste}`, // i18n-ok: Standardtext der Büro-Kopie
  /** Zusatz am Namen einer neuen Tour („neu 13.12.“) und das Muster, das einen früheren Zusatz erkennt */
  neuTag: (d: Date) => `neu ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.`, // i18n-ok: Standardtext der Büro-Kopie
  neuMuster: /\s*\(neu[^)]*\)\s*$/ as RegExp,
  status: {
    gefahren: 'gefahren',
    teilweise: 'teilweise gefahren',
    offen: 'nicht gefahren', // i18n-ok: Standardtext der Büro-Kopie
    ausgelassen: 'nicht geräumt (Angabe Fahrer)', // i18n-ok: Standardtext der Büro-Kopie
  } as Record<StrassenStatus, string>,
  strassen: (n: number) => `${n} ${n === 1 ? 'Straße' : 'Straßen'}`, // i18n-ok: Standardtext der Büro-Kopie
  /** „3 von 7 Straßen“ (strassen = strassenWort(gesamt)) */
  vonStrassen: (g: number, strassen: string) => `${g} von ${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  prozent: (pct: number) => `${pct.toLocaleString('de-DE')} %`,
  notizKurz: (vonStrassen: string, rest: string) => `Straßen-Tour: ${vonStrassen} gefahren${rest}.`, // i18n-ok: Standardtext der Büro-Kopie
  uhr: (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
  du: 'Du',
  jemand: 'Jemand aus dem Team', // i18n-ok: Standardtext der Büro-Kopie
  /** „, 3 von 7 Straßen“ hinter einem Lauf */
  laufStrassen: (vonStrassen: string) => `, ${vonStrassen}`,
  laufUnterbrochen: (wer: string, zuletzt: string, strassen: string) => `Unterbrochen – ${wer}, zuletzt ${zuletzt} Uhr${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  laufFertig: (wer: string, von: string, bis: string, strassen: string) => `Fertig – ${wer}, ${von}–${bis} Uhr${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  laufAbgebrochen: (wer: string, von: string) => `Abgebrochen – ${wer}, ${von} Uhr`, // i18n-ok: Standardtext der Büro-Kopie
  laufBeendetOffen: (wer: string, von: string, bis: string, strassen: string) => `Beendet (nicht gespeichert) – ${wer}, ${von}–${bis} Uhr${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  laufFrei: (wer: string, seit: string, strassen: string) => `Freie Fahrt läuft – ${wer} seit ${seit} Uhr${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  laufTour: (wer: string, seit: string, strassen: string) => `Läuft gerade – ${wer} seit ${seit} Uhr${strassen}`, // i18n-ok: Standardtext der Büro-Kopie
  doppelstart: (wer: string, seit: string, strassen: string) => `${wer} fährt diese Straßen-Tour gerade (seit ${seit} Uhr${strassen}). Trotzdem starten?`, // i18n-ok: Standardtext der Büro-Kopie
  zeitspanne: (von: string, bis: string) => `${von}–${bis} Uhr`, // i18n-ok: Standardtext der Büro-Kopie
  meter: (m: number) => (m >= 1000 ? `${(Math.round(m / 100) / 10).toLocaleString('de-DE')} km` : `${Math.round(m)} m`),
  anfahrt: 'Anfahrt', // i18n-ok: Standardtext der Büro-Kopie
  zusatzZeile: (meter: string) => `zusätzlich, vom Fahrer markiert · ${meter}`, // i18n-ok: Standardtext der Büro-Kopie
  anfahrtZeile: (meter: string) => `zählt nicht · ${meter}`, // i18n-ok: Standardtext der Büro-Kopie
};

/** Texte setzen (App: Sprache gewechselt) — nur die genannten, der Rest bleibt */
export function setzeStrassenTourTexte(teil: Partial<typeof STRASSEN_TOUR_TEXTE>): void {
  Object.assign(STRASSEN_TOUR_TEXTE, teil);
}

// ------------------------------------------------------------------------------------------------ Grenzwerte
/** Ab so viel Abdeckung zählt eine Straße als „gefahren“ (siehe Kopf) */
export const TOUR_GEFAHREN_PCT = 80;
/** So lange (s) außerhalb des Korridors → danach beginnt eine neue Befahrung derselben Straße */
export const BESUCH_LUECKE_S = 60;
/** Eine Befahrung zählt ab so viel befahrener Strecke (m) … */
export const BESUCH_MIN_M = 80;
/** … bzw. bei kurzen Straßen ab diesem Anteil ihrer Länge */
export const BESUCH_MIN_ANTEIL = 0.5;
/** Anfahrt-Stücke erst ab dieser Länge (kürzere = Zittern am Korridor-Rand) */
export const ANFAHRT_MIN_M = 25;
/** Höchstens so viele Straßen je Tour (Server prüft dasselbe) */
export const TOUR_MAX_ABSCHNITTE = 200;
/** Name einer Straße: höchstens so viele Zeichen (Server kürzt genauso) */
export const TOUR_NAME_MAX = 80;
/** Vorlage höchstens so viele Punkte (Server: route.path ≤ 20.000) */
export const TOUR_MAX_PUNKTE = 20000;

const M_GRAD = 111195;
const rad = (d: number) => (d * Math.PI) / 180;
const r1 = (n: number) => Math.round(n * 10) / 10;

// ------------------------------------------------------------------------------------------------ Datenmodell
export interface TourAbschnitt {
  name: string;
  /** erster Punkt (Index in route.path) */
  von: number;
  /** letzter Punkt (inklusive) */
  bis: number;
}

/** Name säubern: Leerraum zusammenfassen, Steuerzeichen weg, höchstens TOUR_NAME_MAX Zeichen */
export function abschnittName(raw: unknown, ersatz: string): string {
  const s = typeof raw === 'string' ? raw.replace(/[\s\u0000-\u001f]+/g, ' ').trim().slice(0, TOUR_NAME_MAX).trim() : '';
  return s || ersatz;
}

// ------------------------------------------------------------------------------------------------ Name der Straßen-Tour
/** Name einer Straßen-Tour: höchstens so viele Zeichen (wie das Namensfeld) */
export const TOUR_TITEL_MAX = 120;
/** Beispiel im leeren Namensfeld (Alex 12.12.2026) */
export const TOUR_NAME_BEISPIEL = STRASSEN_TOUR_TEXTE.nameBeispiel;
/** Ersatzname, falls trotzdem nichts eingegeben ist (z. B. Fortsetzen einer alten Aufnahme) */
export const TOUR_NAME_ERSATZ = STRASSEN_TOUR_TEXTE.nameErsatz;
/** Nur Platzhalter, kein echter Name („Straße 3“, „Zusätzliche Straße 2“) */
const platzhalterName = (n: string) => STRASSEN_TOUR_TEXTE.platzhalter.some((re) => re.test(n));

/**
 * Vorschlag für den Namen einer neuen Straßen-Tour (Alex 12.12.2026): erste – letzte Straße („Hauptstraße – Kirchengasse“),
 * bei einer Straße ihr Name. Die Namen kommen per GPS (lib/strassenName; ohne Straßennamen der Ortsteil) — Platzhalter
 * wie „Straße 3“ zählen nicht. Ohne echten Namen → '' (dann steht das Beispiel im Feld).
 * grossIn (Mehrsprachigkeit 17.12.2026): Googles Geocoder liefert manche Straßen klein („bástya utca“ in Ungarn). Mit einer
 * Sprache beginnt der Vorschlag groß (ein Titel; frei änderbar). Nur der Vorschlag — die Straßennamen selbst bleiben, wie sie
 * kommen (cs „náměstí Míru“, pl „ul. …“ sind dort richtig klein), gespeicherte Namen werden nie geändert. Aufrufer:
 * wetterFaehig tourNameGrossIn() (DE/AT/CH/LI und Land unbekannt: undefined = Zeichen für Zeichen wie bisher).
 */
export function tourNameVorschlag(namen: readonly (string | null | undefined)[], grossIn?: string): string {
  const echt = namen.map((n) => abschnittName(n, '')).filter((n) => n && !platzhalterName(n));
  if (!echt.length) return '';
  const erste = echt[0];
  const letzte = echt[echt.length - 1];
  const v = (erste === letzte ? erste : `${erste} – ${letzte}`).slice(0, TOUR_TITEL_MAX).trim();
  return grossIn ? grossAmAnfang(v, grossIn) : v;
}

/** Erster Buchstabe groß, wenn er ein Kleinbuchstabe ist (sonst unverändert, z. B. „'s-Gravendijkwal“, „3. utca“, „Ring“) */
export function grossAmAnfang(s: string, sprache: string): string {
  const erstes = Array.from(s)[0];
  if (!erstes) return s;
  let gross: string;
  try {
    gross = erstes.toLocaleUpperCase(sprache);
  } catch {
    gross = erstes.toUpperCase();
  }
  return gross !== erstes && erstes === erstes.toLowerCase() ? gross + s.slice(erstes.length) : s;
}

/** Gibt es schon eine Tour mit diesem Namen? (Groß/klein und Leerzeichen egal; die eigene zählt nicht) — nur ein Hinweis */
export function tourNameDoppelt(name: string, touren: readonly { id: string; name: string }[], eigeneId?: string): boolean {
  const n = name.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de-DE');
  return !!n && touren.some((t) => t.id !== eigeneId && t.name.replace(/\s+/g, ' ').trim().toLocaleLowerCase('de-DE') === n);
}
export const tourNameDoppeltText = (name: string) => STRASSEN_TOUR_TEXTE.nameDoppelt(name.trim());

/**
 * Abschnitte einer Vorlage lesen (vom Server oder aus dem Zwischenspeicher). Ungültig oder leer → null (= alte Strecke,
 * eine Straße). Gleiche Regeln wie der Server (route_abschnitte_bi): ganze Zahlen, 0 ≤ von < bis < Punkte, aufsteigend,
 * ohne Überlappung (gemeinsamer Randpunkt erlaubt), höchstens TOUR_MAX_ABSCHNITTE.
 */
export function leseAbschnitte(raw: unknown, punkte: number): TourAbschnitt[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > TOUR_MAX_ABSCHNITTE) return null;
  const out: TourAbschnitt[] = [];
  let vorBis = -1;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i] as any;
    if (!a || typeof a !== 'object') return null;
    const von = a.von;
    const bis = a.bis;
    if (!Number.isInteger(von) || !Number.isInteger(bis) || von < 0 || bis >= punkte || bis <= von || von < vorBis) return null;
    out.push({ name: abschnittName(a.name, `Straße ${i + 1}`), von, bis }); // i18n-ok: gleicher Ersatzname wie der Server (route_abschnitte_bi), der Namen vergleicht
    vorBis = bis;
  }
  return out;
}

export const istTour = (r: { abschnitte?: readonly TourAbschnitt[] | null } | null | undefined): boolean => !!r?.abschnitte?.length;

/** Straßen einer Strecke: Tour → ihre Abschnitte; alte Strecke → eine Straße über alles (Name = Streckenname) */
export function tourStrassen(r: { name: string; path: readonly LatLng[]; abschnitte?: readonly TourAbschnitt[] | null }): TourAbschnitt[] {
  if (r.abschnitte?.length) return r.abschnitte.slice();
  return r.path.length >= 2 ? [{ name: r.name, von: 0, bis: r.path.length - 1 }] : [];
}

export const abschnittPfad = (path: readonly LatLng[], a: TourAbschnitt): LatLng[] => path.slice(a.von, a.bis + 1) as LatLng[];

/** Anfahrt-Stücke der Vorlage (Karte: grau gestrichelt) = alles zwischen den Straßen */
export function anfahrtPfade(path: readonly LatLng[], abschnitte: readonly TourAbschnitt[] | null | undefined): LatLng[][] {
  if (!abschnitte?.length) return [];
  const out: LatLng[][] = [];
  let ab = 0;
  for (const a of abschnitte) {
    if (a.von > ab) out.push(path.slice(ab, a.von + 1) as LatLng[]);
    ab = a.bis;
  }
  if (ab < path.length - 1) out.push(path.slice(ab) as LatLng[]);
  return out.filter((s) => s.length >= 2);
}

/**
 * Karte/PDF eines Tour-Nachweises: Straßen (Vorlage) und Anfahrt-Verbindungen (grau gestrichelt) aus der Straßenliste
 * des Nachweises (von/bis je Straße, vom Server) und der eingefrorenen Linie. Passt etwas nicht → null (dann wie bisher
 * die ganze Linie als Vorlage).
 */
export function tourTeileAusNachweis(
  path: readonly LatLng[] | null | undefined,
  abschnitte: readonly TourEintrag[] | null | undefined
): { plans: LatLng[][]; anfahrt: LatLng[][] } | null {
  if (!path || path.length < 2 || !abschnitte?.length) return null;
  const str = abschnitte.filter((a): a is TourStrasseErgebnis => a.art === 'strasse').sort((a, b) => a.nr - b.nr);
  if (!str.length) return null;
  const ab: TourAbschnitt[] = [];
  let vorBis = -1;
  for (const s of str) {
    const { von, bis } = s;
    if (!Number.isInteger(von) || !Number.isInteger(bis) || von! < 0 || bis! >= path.length || bis! <= von! || von! < vorBis) return null;
    ab.push({ name: s.name, von: von!, bis: bis! });
    vorBis = bis!;
  }
  return { plans: ab.map((a) => abschnittPfad(path, a)), anfahrt: anfahrtPfade(path, ab) };
}

/** Länge je Straße (m) */
export const abschnittLaengen = (path: readonly LatLng[], abschnitte: readonly TourAbschnitt[]): number[] =>
  abschnitte.map((a) => pathLengthM(abschnittPfad(path, a)));

/**
 * Länge der Straßen einer Straßen-Tour ohne Anfahrt (13.12.2026: „1 Straße · 190 m“ statt der ganzen Aufzeichnung mit
 * Anfahrt, z. B. 780 m). Alte Strecke ohne Straßenliste → null (dort gilt weiter die Länge der Linie).
 */
export function strassenLaengeM(r: { name: string; path: readonly LatLng[]; abschnitte?: readonly TourAbschnitt[] | null }): number | null {
  if (!istTour(r) || r.path.length < 2) return null;
  return Math.round(abschnittLaengen(r.path, tourStrassen(r)).reduce((a, b) => a + b, 0));
}

// ------------------------------------------------------------------------------------------------ Anlegen: Aufzeichnung
/** Straße beim Anlegen (oder Zusatz-Straße beim Fahren): Sekunden ab Start; bis null = läuft noch (endet mit der Tour) */
export interface TourMarke {
  von: number;
  bis: number | null;
  name?: string;
  /** Ort beim Start (für den Straßennamen) */
  ort?: LatLng;
  /** vom Streu-Schalter „Ja, ich streue“ selbst gesetzt (nicht von Hand) — sehr kurze fallen beim Abschluss weg */
  auto?: boolean;
}

/** Marken säubern (aus der Sicherung): Zahlen, aufsteigend, höchstens eine offene (die letzte) */
export function leseMarken(raw: unknown): TourMarke[] {
  if (!Array.isArray(raw)) return [];
  const out: TourMarke[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object' || !Number.isFinite((m as any).von)) continue;
    const bis = Number.isFinite((m as any).bis) ? Math.max((m as any).von, (m as any).bis) : null;
    const ort = Array.isArray((m as any).ort) && Number.isFinite((m as any).ort[0]) && Number.isFinite((m as any).ort[1]) ? ([(m as any).ort[0], (m as any).ort[1]] as LatLng) : undefined;
    out.push({ von: (m as any).von, bis, name: typeof (m as any).name === 'string' ? (m as any).name : undefined, ort, ...((m as any).auto === true ? { auto: true } : {}) });
  }
  out.sort((a, b) => a.von - b.von);
  // nur die letzte darf offen sein; überlappende kürzen
  for (let i = 0; i < out.length - 1; i++) {
    const naechste = out[i + 1].von;
    if (out[i].bis == null || out[i].bis! > naechste) out[i] = { ...out[i], bis: naechste };
  }
  return out;
}

/** Läuft gerade eine Straße (letzte Marke offen)? */
export const strasseLaeuft = (marken: readonly TourMarke[]): boolean => marken.length > 0 && marken[marken.length - 1].bis == null;

/**
 * Fahren: beim „Tour beenden“ eine noch offene Zusatz-Straße nennen (vergessenes „Straße fertig“, Prüfbericht 12.12.
 * Punkt 4) — sie endet mit der Tour und lässt sich im Abschluss wieder entfernen. Keine offen → ''.
 */
export function offeneZusatzSatz(marken: readonly TourMarke[], uhrzeit: (sek: number) => string): string {
  if (!strasseLaeuft(marken)) return '';
  const m = marken[marken.length - 1];
  return STRASSEN_TOUR_TEXTE.offeneZusatz(m.name, uhrzeit(m.von));
}

/** Abschluss: Zusatz-Straße entfernen (Marke mit diesem Start) — die Fahrt dort zählt dann wie die übrige Anfahrt */
export const zusatzEntfernen = (marken: readonly TourMarke[], von: number): TourMarke[] => marken.filter((m) => m.von !== von);

/** „Straße starten“: neue offene Marke (läuft schon eine, bleibt alles, wie es ist); auto = vom Streu-Schalter */
export function strasseStarten(marken: readonly TourMarke[], tS: number, ort?: LatLng, auto = false): TourMarke[] {
  if (strasseLaeuft(marken)) return marken.slice();
  return [...marken, { von: Math.max(0, tS), bis: null, ort, ...(auto ? { auto: true } : {}) }];
}

/** „Straße fertig“: offene Marke schließen (keine offen → unverändert) */
export function strasseFertig(marken: readonly TourMarke[], tS: number): TourMarke[] {
  if (!strasseLaeuft(marken)) return marken.slice();
  const out = marken.slice();
  const m = out[out.length - 1];
  out[out.length - 1] = { ...m, bis: Math.max(m.von, tS) };
  return out;
}

/** Name einer Marke setzen (Rückwärts-Geocoding kommt später an) */
export function markeBenennen(marken: readonly TourMarke[], von: number, name: string): TourMarke[] {
  return marken.map((m) => (m.von === von && !m.name ? { ...m, name } : m));
}

interface FlachPunkt {
  p: LatLng;
  t: number;
  seg: number;
}
function flach(track: Track): FlachPunkt[] {
  const out: FlachPunkt[] = [];
  track.forEach((seg, s) => {
    if (!Array.isArray(seg)) return;
    for (const p of seg) if (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) out.push({ p: [p[0], p[1]], t: Number.isFinite(p[2]) ? p[2] : 0, seg: s });
  });
  return out;
}

/** Zu welcher Marke gehört eine Zeit? (-1 = keine) */
function markeBei(marken: readonly TourMarke[], t: number, endeS: number): number {
  for (let i = marken.length - 1; i >= 0; i--) {
    const m = marken[i];
    if (t >= m.von && t <= (m.bis ?? endeS)) return i;
  }
  return -1;
}

/**
 * Vorlage aus einer Tour-Aufzeichnung: Pfad = die ganze Fahrt (vereinfacht), Abschnitte = die Straßen zwischen „Straße
 * starten“ und „Straße fertig“ (offene endet mit der Tour). Jede Straße wird für sich vereinfacht, damit ihre Ränder genau
 * bleiben. Keine Straße markiert → wie bisher eine Strecke ohne Abschnitte (abschnitte = null).
 */
export function tourAusAufzeichnung(track: Track, marken: readonly TourMarke[], toleranzM = 4): { path: LatLng[]; abschnitte: TourAbschnitt[] | null } {
  const pts = flach(track);
  const endeS = pts.length ? pts[pts.length - 1].t : 0;
  const zu = pts.map((x) => markeBei(marken, x.t, endeS));
  if (!zu.some((z) => z >= 0)) return { path: simplify(flatTrack(track), toleranzM), abschnitte: null };
  // Stücke gleicher Zugehörigkeit
  const stuecke: { marke: number; punkte: LatLng[] }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const letztes = stuecke[stuecke.length - 1];
    if (letztes && letztes.marke === zu[i]) letztes.punkte.push(pts[i].p);
    else stuecke.push({ marke: zu[i], punkte: [pts[i].p] });
  }
  const path: LatLng[] = [];
  const abschnitte: TourAbschnitt[] = [];
  let nr = 0;
  for (const s of stuecke) {
    const vereinfacht = s.punkte.length > 2 ? simplify(s.punkte, toleranzM) : s.punkte.slice();
    const von = path.length;
    path.push(...vereinfacht);
    if (s.marke >= 0 && vereinfacht.length >= 2) {
      nr++;
      abschnitte.push({ name: abschnittName(marken[s.marke].name, STRASSEN_TOUR_TEXTE.strasse(nr)), von, bis: path.length - 1 });
    }
  }
  if (path.length > TOUR_MAX_PUNKTE) return { path: simplify(flatTrack(track), toleranzM * 3), abschnitte: null };
  return { path, abschnitte: abschnitte.length ? abschnitte : null };
}

/** Lücken (> 40 m, Pause/kein GPS) INNERHALB der Straßen — nur dort verbindet die Vorlage gerade; in der Anfahrt egal */
export function luekenInStrassen(track: Track, marken: readonly TourMarke[] | null): { n: number; m: number } {
  const segs = track.filter((s) => s.length);
  let n = 0;
  let m = 0;
  const pts = flach(track);
  const endeS = pts.length ? pts[pts.length - 1].t : 0;
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1][segs[i - 1].length - 1];
    const b = segs[i][0];
    const d = distM(a[0], a[1], b[0], b[1]);
    if (d <= 40) continue;
    // ohne Marken: alles zählt (wie bisher); mit Marken nur, wenn beide Enden in derselben Straße liegen
    if (marken && marken.length) {
      const za = markeBei(marken, a[2], endeS);
      if (za < 0 || za !== markeBei(marken, b[2], endeS)) continue;
    }
    n++;
    m += d;
  }
  return { n, m };
}

// ------------------------------------------------------------------------------------------------ Anlegen: aus Strecken
export interface TourBaustein {
  name: string;
  path: readonly LatLng[];
  abschnitte?: readonly TourAbschnitt[] | null;
}

/**
 * Tour aus vorhandenen Strecken zusammenstellen (Reihenfolge wie gewählt). Jede Strecke wird so gedreht, dass sie am
 * näheren Ende anschließt; die Verbindung dazwischen ist Anfahrt (gerade Linie, grau). Eine Tour als Baustein bringt
 * ihre Straßen mit. Zu viele Punkte → null.
 */
export function tourAusStrecken(bausteine: readonly TourBaustein[]): { path: LatLng[]; abschnitte: TourAbschnitt[] } | null {
  const path: LatLng[] = [];
  const abschnitte: TourAbschnitt[] = [];
  for (const b of bausteine) {
    if (!b.path || b.path.length < 2) continue;
    let p = b.path.slice() as LatLng[];
    let strassen = tourStrassen({ name: b.name, path: p, abschnitte: b.abschnitte ?? null });
    if (path.length) {
      const [la, ln] = path[path.length - 1];
      const zumAnfang = distM(la, ln, p[0][0], p[0][1]);
      const zumEnde = distM(la, ln, p[p.length - 1][0], p[p.length - 1][1]);
      if (zumEnde < zumAnfang) {
        const n = p.length;
        p = p.slice().reverse();
        strassen = strassen.map((a) => ({ name: a.name, von: n - 1 - a.bis, bis: n - 1 - a.von })).reverse();
      }
    }
    const off = path.length;
    path.push(...p);
    for (const a of strassen) abschnitte.push({ name: a.name, von: a.von + off, bis: a.bis + off });
  }
  if (!abschnitte.length || path.length > TOUR_MAX_PUNKTE || abschnitte.length > TOUR_MAX_ABSCHNITTE) return null;
  return { path, abschnitte };
}

/** Straße umbenennen (Tour-Übersicht) — leer → bleibt, wie er war */
export function abschnittUmbenennen(abschnitte: readonly TourAbschnitt[], nr: number, name: string): TourAbschnitt[] {
  return abschnitte.map((a, i) => (i === nr ? { ...a, name: abschnittName(name, a.name) } : a));
}

// ------------------------------------------------------------------------------------------------ Fahren: Abgleich
interface StrasseVorb {
  name: string;
  /** Bereich in der Vorlage (Indizes) — geht mit in den Nachweis, der Server prüft ihn gegen die aktuelle Vorlage */
  von: number;
  bis: number;
  path: LatLng[];
  samples: LatLng[];
  laengeM: number;
}

/** Einmal je Fahrt vorbereitet: Tastpunkte aller Straßen in einem Raster (Zelle = Korridor) */
export interface TourRechner {
  strassen: StrasseVorb[];
  korridor: number;
  lat0: number;
  lng0: number;
  kx: number;
  raster: Map<string, number[]>;
  sx: Float64Array[];
  sy: Float64Array[];
}

export function tourRechner(path: readonly LatLng[], abschnitte: readonly TourAbschnitt[], korridor = CORRIDOR_M): TourRechner {
  const vorb: StrasseVorb[] = abschnitte.map((a) => {
    const p = abschnittPfad(path, a).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]));
    return { name: a.name, von: a.von, bis: a.bis, path: p, samples: p.length >= 2 ? samplePath(p) : [], laengeM: p.length >= 2 ? pathLengthM(p) : 0 };
  });
  const erster = vorb.find((s) => s.samples.length)?.samples[0] ?? ([0, 0] as LatLng);
  const lat0 = erster[0];
  const lng0 = erster[1];
  const kx = Math.cos(rad(lat0));
  const raster = new Map<string, number[]>();
  const sx: Float64Array[] = [];
  const sy: Float64Array[] = [];
  vorb.forEach((s, si) => {
    const x = new Float64Array(s.samples.length);
    const y = new Float64Array(s.samples.length);
    s.samples.forEach(([la, ln], ti) => {
      x[ti] = (ln - lng0) * kx * M_GRAD;
      y[ti] = (la - lat0) * M_GRAD;
      const key = `${Math.floor(x[ti] / korridor)}:${Math.floor(y[ti] / korridor)}`;
      const z = raster.get(key);
      if (z) z.push(si, ti);
      else raster.set(key, [si, ti]);
    });
    sx.push(x);
    sy.push(y);
  });
  return { strassen: vorb, korridor, lat0, lng0, kx, raster, sx, sy };
}

/** Alle Tastpunkte im Korridor um (lat, lng): cb(Straße, Tastpunkt). true = mindestens einer getroffen. */
function treffer(R: TourRechner, lat: number, lng: number, cb: (si: number, ti: number) => void): boolean {
  const x = (lng - R.lng0) * R.kx * M_GRAD;
  const y = (lat - R.lat0) * M_GRAD;
  const gx = Math.floor(x / R.korridor);
  const gy = Math.floor(y / R.korridor);
  const k2 = R.korridor * R.korridor;
  let drin = false;
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++) {
      const z = R.raster.get(`${gx + dx}:${gy + dy}`);
      if (!z) continue;
      for (let k = 0; k < z.length; k += 2) {
        const si = z[k];
        const ti = z[k + 1];
        const ex = R.sx[si][ti] - x;
        const ey = R.sy[si][ti] - y;
        if (ex * ex + ey * ey <= k2) {
          drin = true;
          cb(si, ti);
        }
      }
    }
  return drin;
}

/** Ab so viel befahrener Strecke zählt eine Befahrung (bzw. eine Straße gilt als „angefangen“) */
export const besuchSchwelleM = (laengeM: number) => Math.min(BESUCH_MIN_M, BESUCH_MIN_ANTEIL * laengeM);

/** Tour-Prozent: Abdeckung je Straße nach Länge gewichtet (Server rechnet genauso) */
export function tourPct(pcts: readonly number[], laengen: readonly number[]): number {
  let s = 0;
  let l = 0;
  pcts.forEach((p, i) => {
    const w = Math.max(0, laengen[i] ?? 0);
    s += p * w;
    l += w;
  });
  return l > 0 ? r1(s / l) : 0;
}

// ------------------------------------------------------------------------------------------------ Live (während der Fahrt)
/**
 * Laufender Stand — nur um die NEUEN Punkte ergänzt (Akku: alle 10 s nur das Neue, nicht die ganze Spur). Ersetzte Spur
 * (Fortsetzen, Ende gekürzt, Ausreißer entfernt) → von vorn.
 */
export interface TourLive {
  seg: number;
  n: number;
  segRef: TrackPoint[] | null;
  gedeckt: Uint8Array[];
  anzahl: number[];
  aus: LatLng[][];
  offen: LatLng[];
  vorher: LatLng | null;
  vorherDrin: boolean;
  /** Straßen am letzten Punkt (für „Jetzt: …“) */
  hier: number[];
}

export function tourLiveNeu(R: TourRechner): TourLive {
  return {
    seg: 0,
    n: 0,
    segRef: null,
    gedeckt: R.strassen.map((s) => new Uint8Array(s.samples.length)),
    anzahl: R.strassen.map(() => 0),
    aus: [],
    offen: [],
    vorher: null,
    vorherDrin: false,
    hier: [],
  };
}

function schliesseAnfahrt(L: TourLive) {
  if (L.offen.length >= 2 && pathLengthM(L.offen) >= ANFAHRT_MIN_M) L.aus.push(L.offen);
  L.offen = [];
}

/** Neue Punkte übernehmen. Liefert denselben Stand (ergänzt) oder — bei ersetzter Spur — einen neu gerechneten. */
export function tourLiveWeiter(R: TourRechner, L: TourLive, track: Track): TourLive {
  if (L.segRef && (track[L.seg] !== L.segRef || L.segRef.length < L.n)) return tourLiveWeiter(R, tourLiveNeu(R), track);
  if (!L.segRef && (L.seg !== 0 || L.n !== 0)) return tourLiveWeiter(R, tourLiveNeu(R), track);
  for (let s = L.seg; s < track.length; s++) {
    const seg = track[s];
    if (!Array.isArray(seg)) continue;
    if (s !== L.seg || !L.segRef) {
      if (L.segRef) schliesseAnfahrt(L);
      L.seg = s;
      L.n = 0;
      L.segRef = seg;
      L.vorher = null;
      L.vorherDrin = false;
    }
    for (let i = L.n; i < seg.length; i++) {
      const p = seg[i];
      const pt: LatLng = [p[0], p[1]];
      const hier: number[] = [];
      const drin = treffer(R, p[0], p[1], (si, ti) => {
        if (hier[hier.length - 1] !== si && !hier.includes(si)) hier.push(si);
        if (!L.gedeckt[si][ti]) {
          L.gedeckt[si][ti] = 1;
          L.anzahl[si]++;
        }
      });
      if (!drin) {
        if (!L.offen.length && L.vorher && L.vorherDrin) L.offen.push(L.vorher);
        L.offen.push(pt);
      } else if (L.offen.length) {
        L.offen.push(pt);
        schliesseAnfahrt(L);
      }
      L.vorher = pt;
      L.vorherDrin = drin;
      L.hier = hier;
    }
    L.n = seg.length;
  }
  return L;
}

export interface TourLiveStrasse {
  nr: number;
  name: string;
  pct: number;
  /** ab TOUR_GEFAHREN_PCT */
  gefahren: boolean;
  /** schon ein echtes Stück befahren (nicht nur gekreuzt) → offene Stücke rot */
  begonnen: boolean;
}

export interface TourBild {
  strassen: TourLiveStrasse[];
  gefahren: number;
  gesamt: number;
  /** ganze Tour in % (nach Länge gewichtet) */
  pct: number;
  /** Straße, auf der das Fahrzeug gerade ist (die am wenigsten gefahrene, falls mehrere) */
  jetzt: number | null;
  /** als Nächstes: nächste noch nicht gefahrene Straße in Tour-Reihenfolge */
  naechste: number | null;
  /** offene Stücke der angefangenen Straßen (rot) */
  missed: LatLng[][];
  /** Anfahrt: außerhalb aller Straßen (grau gestrichelt, zählt nicht) */
  anfahrt: LatLng[][];
  /** ändert sich nur, wenn sich am Bild etwas ändert (dann neu zeichnen) */
  schluessel: string;
}

const pctVon = (n: number, gesamt: number) => (gesamt ? Math.round((1000 * n) / gesamt) / 10 : 0);

function offeneStuecke(samples: readonly LatLng[], gedeckt: Uint8Array): LatLng[][] {
  const out: LatLng[][] = [];
  let lauf: LatLng[] = [];
  for (let i = 0; i < samples.length; i++) {
    if (gedeckt[i]) {
      if (lauf.length >= 2) out.push(lauf);
      lauf = [];
    } else lauf.push(samples[i]);
  }
  if (lauf.length >= 2) out.push(lauf);
  return out;
}

/** Nächste offene Straße: nach der aktuellen (bzw. nach der letzten gefahrenen) in Tour-Reihenfolge, dann von vorn */
export function naechsteStrasse(gefahren: readonly boolean[], jetzt: number | null): number | null {
  const n = gefahren.length;
  if (!n) return null;
  let start: number;
  if (jetzt != null) start = jetzt + 1;
  else {
    let letzte = -1;
    gefahren.forEach((g, i) => {
      if (g) letzte = i;
    });
    start = letzte + 1;
  }
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!gefahren[i] && i !== jetzt) return i;
  }
  return null;
}

export function tourBild(R: TourRechner, L: TourLive): TourBild {
  const strassen: TourLiveStrasse[] = R.strassen.map((s, si) => {
    const pct = pctVon(L.anzahl[si], s.samples.length);
    const gedecktM = s.samples.length ? (L.anzahl[si] / s.samples.length) * s.laengeM : 0;
    return { nr: si, name: s.name, pct, gefahren: pct >= TOUR_GEFAHREN_PCT, begonnen: L.anzahl[si] > 0 && gedecktM >= besuchSchwelleM(s.laengeM) };
  });
  const missed: LatLng[][] = [];
  strassen.forEach((b, si) => {
    if (b.begonnen) missed.push(...offeneStuecke(R.strassen[si].samples, L.gedeckt[si]));
  });
  const anfahrt = L.offen.length >= 2 ? [...L.aus, L.offen] : L.aus.slice();
  let jetzt: number | null = null;
  if (L.vorherDrin && L.hier.length) jetzt = L.hier.reduce((best, si) => (strassen[si].pct < strassen[best].pct ? si : best), L.hier[0]);
  const naechste = naechsteStrasse(
    strassen.map((s) => s.gefahren),
    jetzt
  );
  const gefahren = strassen.filter((b) => b.gefahren).length;
  return {
    strassen,
    gefahren,
    gesamt: strassen.length,
    pct: tourPct(
      strassen.map((s) => s.pct),
      R.strassen.map((s) => s.laengeM)
    ),
    jetzt,
    naechste,
    missed,
    anfahrt,
    schluessel: `${L.anzahl.join(',')}|${strassen.map((b) => (b.begonnen ? 1 : 0)).join('')}|${L.aus.length}|${L.offen.length}|${jetzt ?? '-'}`,
  };
}

// ------------------------------------------------------------------------------------------------ Auswertung (beim Beenden)
export type StrassenStatus = 'gefahren' | 'teilweise' | 'offen' | 'ausgelassen';

export interface TourStrasseErgebnis {
  art: 'strasse';
  nr: number;
  name: string;
  /** Bereich in der Vorlage — der Server nimmt die Angaben der App nur, wenn Nummer, Bereich und Name passen */
  von?: number;
  bis?: number;
  status: StrassenStatus;
  /** ISO — nur wenn echt befahren */
  beginn?: string;
  ende?: string;
  pct: number;
  befahrungen: number;
  ausgelassen?: boolean;
}
export interface TourZusatzErgebnis {
  art: 'zusatz';
  name: string;
  beginn: string;
  ende: string;
  m: number;
}
export interface TourAnfahrtErgebnis {
  art: 'anfahrt';
  beginn: string;
  ende: string;
  m: number;
}
export type TourEintrag = TourStrasseErgebnis | TourZusatzErgebnis | TourAnfahrtErgebnis;

export interface TourErgebnis {
  strassen: TourStrasseErgebnis[];
  zusatz: TourZusatzErgebnis[];
  anfahrt: TourAnfahrtErgebnis[];
  /** Karte: Anfahrt-Stücke (grau) und Zusatz-Straßen */
  anfahrtPfade: LatLng[][];
  zusatzPfade: LatLng[][];
  /** je Zusatz-Straße der Start ihrer Marke (Sekunden) — zum Entfernen im Abschluss (zusatzEntfernen) */
  zusatzMarke: number[];
  /** nicht befahrene Stücke aller Straßen (rot); „nicht geräumt“ = ganze Straße */
  missed: LatLng[][];
  pct: number;
  gefahren: number;
  gesamt: number;
  anfahrtM: number;
}

export const statusVon = (pct: number, befahrungen: number, ausgelassen = false): StrassenStatus =>
  ausgelassen ? 'ausgelassen' : pct >= TOUR_GEFAHREN_PCT ? 'gefahren' : befahrungen > 0 ? 'teilweise' : 'offen';

interface Besuch {
  von: number;
  bis: number;
  gedecktM: number;
}

/**
 * Zu welcher Straße gehört ein Punkt im Korridor MEHRERER Straßen (Ecke, Kreuzung)? Die mit dem kleinsten Abstand zur
 * Linie. -1 = Punkt liegt nur bei einer (oder keiner) Straße, -2 = gleich nah (≤ 1 m) — beides zählt für jede Straße.
 * Nur für die Uhrzeiten (Beginn/Ende) — die Abdeckung rechnet weiter jeden Punkt im Korridor (wie der Server).
 */
function heimStrassen(R: TourRechner, pts: readonly FlachPunkt[], paare: readonly number[][]): Int32Array {
  const heim = new Int32Array(pts.length).fill(-1);
  // Wie viele verschiedene Straßen trifft jeder Punkt? (paare je Straße der Reihe nach → zuletzt = schon gezählt)
  const anzahl = new Uint8Array(pts.length);
  const zuletzt = new Int32Array(pts.length).fill(-1);
  paare.forEach((pr, si) => {
    for (let k = 0; k < pr.length; k += 2) {
      const i = pr[k];
      if (zuletzt[i] === si) continue;
      zuletzt[i] = si;
      if (anzahl[i] < 255) anzahl[i]++;
    }
  });
  const xy = (p: LatLng): [number, number] => [(p[1] - R.lng0) * R.kx * M_GRAD, (p[0] - R.lat0) * M_GRAD];
  const linien = new Map<number, [number, number][]>();
  const linie = (si: number) => {
    let l = linien.get(si);
    if (!l) linien.set(si, (l = R.strassen[si].path.map(xy)));
    return l;
  };
  const abstand = (si: number, x: number, y: number) => {
    const l = linie(si);
    let best = Infinity;
    for (let k = 0; k < l.length; k++) {
      const [ax, ay] = l[k];
      const [bx, by] = k + 1 < l.length ? l[k + 1] : l[k];
      const dx = bx - ax;
      const dy = by - ay;
      const q = dx * dx + dy * dy;
      const u = q ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / q)) : 0;
      const ex = ax + u * dx - x;
      const ey = ay + u * dy - y;
      best = Math.min(best, ex * ex + ey * ey);
    }
    return Math.sqrt(best);
  };
  for (let i = 0; i < pts.length; i++) {
    if (anzahl[i] < 2) continue;
    const [x, y] = xy(pts[i].p);
    const naehe: [number, number][] = [];
    treffer(R, pts[i].p[0], pts[i].p[1], (si) => {
      if (!naehe.some((n) => n[0] === si)) naehe.push([si, abstand(si, x, y)]);
    });
    naehe.sort((a, b) => a[1] - b[1]);
    heim[i] = naehe.length >= 2 && naehe[1][1] - naehe[0][1] <= 1 ? -2 : naehe[0][0];
  }
  return heim;
}

/**
 * Tour auswerten: je Straße Status, Zeitraum, Abdeckung (wie der Server: lib/geo coverage auf der ganzen Spur); dazu
 * Zusatz-Straßen (manuell „Straße starten/fertig“) und Anfahrt-Stücke mit Uhrzeit. ausgelassen = vom Fahrer als „nicht
 * geräumt“ markierte Straßen (zählen 0 %).
 */
export function tourAuswerten(
  R: TourRechner,
  track: Track,
  startedAtIso: string,
  zusatzMarken: readonly TourMarke[] = [],
  ausgelassen: ReadonlySet<number> = new Set()
): TourErgebnis {
  const startMs = Date.parse(startedAtIso);
  const iso = (t: number) => new Date(startMs + t * 1000).toISOString();
  const pts = flach(track);
  const endeS = pts.length ? pts[pts.length - 1].t : 0;
  const paare: number[][] = R.strassen.map(() => []);
  const drin = new Uint8Array(pts.length);
  for (let i = 0; i < pts.length; i++)
    if (
      treffer(R, pts[i].p[0], pts[i].p[1], (si, ti) => {
        paare[si].push(i, ti);
      })
    )
      drin[i] = 1;
  const heim = heimStrassen(R, pts, paare);

  // Abdeckung je Straße wie der Server (lib/geo coverage = wd_route_coverage auf der ganzen Spur)
  const covs = R.strassen.map((s) => (s.path.length >= 2 && pts.length ? coverage(s.path, track) : null));
  const strassen: TourStrasseErgebnis[] = R.strassen.map((s, si) => {
    const cov = covs[si];
    const pctRoh = cov?.pct ?? 0;
    const pr = paare[si];
    let befahrungen = 0;
    let beginn: string | undefined;
    let ende: string | undefined;
    if (pr.length && s.samples.length >= 2) {
      const stempel = new Int32Array(s.samples.length).fill(-1);
      const besuche: Besuch[] = [];
      let b: Besuch | null = null;
      let zaehl = 0;
      let letzter = -1;
      const proTast = s.laengeM / s.samples.length;
      for (let k = 0; k < pr.length; k += 2) {
        const i = pr[k];
        const ti = pr[k + 1];
        if (i !== letzter) {
          if (!b || pts[i].t - pts[b.bis].t > BESUCH_LUECKE_S) {
            if (b) besuche.push(b);
            b = { von: i, bis: i, gedecktM: 0 };
            zaehl = 0;
          }
          b.bis = i;
          letzter = i;
        }
        if (stempel[ti] !== besuche.length) {
          stempel[ti] = besuche.length;
          zaehl++;
          b!.gedecktM = zaehl * proTast;
        }
      }
      if (b) besuche.push(b);
      const echte = besuche.filter((x) => x.gedecktM >= besuchSchwelleM(s.laengeM));
      befahrungen = echte.length;
      const basis = echte.length ? echte : pctRoh >= TOUR_GEFAHREN_PCT ? besuche : [];
      if (basis.length) {
        // An Ecken liegt ein Punkt im Korridor zweier Straßen: für Beginn/Ende zählt er nur zur näheren (sonst überlappen
        // die Uhrzeiten benachbarter Straßen um einige Sekunden). Abdeckung und Befahrungen bleiben unverändert.
        const a = basis[0];
        const z = basis[basis.length - 1];
        let ib = a.von;
        while (ib < a.bis && heim[ib] >= 0 && heim[ib] !== si) ib++;
        let ie = z.bis;
        while (ie > z.von && heim[ie] >= 0 && heim[ie] !== si) ie--;
        if (basis.length === 1 && ib > ie) {
          ib = a.von;
          ie = z.bis;
        }
        beginn = iso(pts[ib].t);
        ende = iso(pts[ie].t);
      }
    }
    // „nicht geräumt“ gilt nur für befahrene Straßen (gefahren/teilweise) — eine nicht gefahrene bleibt „nicht gefahren“
    // (rot) und wird nie zum grauen „nicht geräumt“ (Prüfbericht 12.12. Punkt 8; Server gleich, NACHTRAG-TOUREN)
    const aus = ausgelassen.has(si) && statusVon(pctRoh, befahrungen) !== 'offen';
    const pct = aus ? 0 : pctRoh;
    const status = statusVon(pct, befahrungen, aus);
    return {
      art: 'strasse',
      nr: si,
      name: s.name,
      von: s.von,
      bis: s.bis,
      status,
      ...(beginn && status !== 'offen' ? { beginn, ende } : {}),
      pct,
      befahrungen,
      ...(aus ? { ausgelassen: true } : {}),
    };
  });

  // Zusatz-Straßen (manuell): Punkte in ihrem Zeitraum
  const marken = zusatzMarken.filter((m) => Number.isFinite(m.von));
  const inZusatz = (t: number) => marken.some((m) => t >= m.von && t <= (m.bis ?? endeS));
  const zusatz: TourZusatzErgebnis[] = [];
  const zusatzPfade: LatLng[][] = [];
  const zusatzMarke: number[] = [];
  marken.forEach((m, k) => {
    const sel = pts.filter((x) => x.t >= m.von && x.t <= (m.bis ?? endeS));
    if (sel.length < 2) return;
    let mm = 0;
    for (let i = 1; i < sel.length; i++) if (sel[i].seg === sel[i - 1].seg) mm += distM(sel[i - 1].p[0], sel[i - 1].p[1], sel[i].p[0], sel[i].p[1]);
    // Streu-Schalter „Ja“: an Kreuzungen kurz außerhalb der Tour-Straße → keine „zusätzliche Straße“ von ein paar Metern
    if (m.auto && mm < ZUSATZ_AUTO_MIN_M) return;
    zusatz.push({ art: 'zusatz', name: abschnittName(m.name, STRASSEN_TOUR_TEXTE.zusatzStrasse(k + 1)), beginn: iso(sel[0].t), ende: iso(sel[sel.length - 1].t), m: Math.round(mm) });
    zusatzPfade.push(sel.map((x) => x.p));
    zusatzMarke.push(m.von);
  });

  // Anfahrt: außerhalb aller Straßen und Zusatz-Zeiträume, zusammenhängend je Teilstück der Aufzeichnung
  const anfahrt: TourAnfahrtErgebnis[] = [];
  const anfahrtPfade: LatLng[][] = [];
  let lauf: number[] = [];
  const schliesse = () => {
    const aussen = lauf.filter((i) => !drin[i] && !inZusatz(pts[i].t));
    if (aussen.length && lauf.length >= 2) {
      const pfad = lauf.map((i) => pts[i].p);
      const m = pathLengthM(pfad);
      if (m >= ANFAHRT_MIN_M) {
        anfahrt.push({ art: 'anfahrt', beginn: iso(pts[aussen[0]].t), ende: iso(pts[aussen[aussen.length - 1]].t), m: Math.round(m) });
        anfahrtPfade.push(pfad);
      }
    }
    lauf = [];
  };
  for (let i = 0; i < pts.length; i++) {
    const aussen = !drin[i] && !inZusatz(pts[i].t);
    const neuesTeil = i > 0 && pts[i].seg !== pts[i - 1].seg;
    if (neuesTeil) schliesse();
    if (aussen) {
      // Randpunkt davor (in einer Straße) mitnehmen — die Linie schließt sonst nicht an
      if (!lauf.length && i > 0 && !neuesTeil) lauf.push(i - 1);
      lauf.push(i);
    } else if (lauf.length) {
      lauf.push(i);
      schliesse();
    }
  }
  schliesse();

  const laengen = R.strassen.map((s) => s.laengeM);
  const missed: LatLng[][] = [];
  R.strassen.forEach((s, si) => {
    if (s.path.length < 2) return;
    if (strassen[si].status === 'ausgelassen') missed.push(s.path.slice());
    else missed.push(...(covs[si] ? covs[si]!.missed : [s.path.slice()]));
  });
  return {
    strassen,
    zusatz,
    anfahrt,
    anfahrtPfade,
    zusatzPfade,
    zusatzMarke,
    missed,
    pct: tourPct(
      strassen.map((s) => s.pct),
      laengen
    ),
    gefahren: strassen.filter((s) => s.status === 'gefahren').length,
    gesamt: strassen.length,
    anfahrtM: anfahrt.reduce((m, a) => m + a.m, 0),
  };
}

// ------------------------------------------------------------------------------------------------ Streu-Schalter (13.12.2026)
/**
 * Live-Schalter beim Fahren einer Straßen-Tour (Alex 13.12.2026: „wenn er eine Straße sieht, die kein Glatteis oder Schnee
 * hat, muss er die Tour nicht fälschen oder abbrechen — eine Schaltfläche, immer live: streut er gerade oder nicht; die
 * manuelle Umstellung überschreibt die automatische Tour“):
 *  - auto: wie bisher — die Straßen der Tour zählen von selbst, alles andere ist Anfahrt.
 *  - an („Ja, ich streue“): Zeitmarken wie bei „aus“. Erst beim Beenden macht zusatzAusStreuZeit daraus zusätzliche
 *    Straßen — aus den GPS-Punkten mit ihren Zeitstempeln, die AUSSERHALB der Tour-Straßen liegen. So stimmt es auch bei
 *    gesperrtem Bildschirm (die Punkte kommen dann vom Standort-Dienst, es läuft kein Takt in der App; Prüfbericht 13.12.).
 *  - aus („Nur durchfahren“): Zeitmarken (OhneMarke). Tour-Straßen, die überwiegend in dieser Zeit befahren wurden, sind
 *    im Abschluss als „nicht geräumt (Angabe Fahrer)“ vorbelegt — der Server nimmt das für befahrene Straßen an.
 */
export type StreuModus = 'auto' | 'an' | 'aus';
export const leseStreuModus = (v: unknown): StreuModus => (v === 'an' || v === 'aus' ? v : 'auto');

/** Kürzere zusätzliche Stücke vom Streu-Schalter zählen nicht (Kreuzung, GPS-Zittern) */
export const ZUSATZ_AUTO_MIN_M = 40;

/** „Nur durchfahren“: Sekunden ab Start; bis null = läuft noch */
export interface OhneMarke {
  von: number;
  bis: number | null;
}
export function leseOhne(raw: unknown): OhneMarke[] {
  if (!Array.isArray(raw)) return [];
  const out: OhneMarke[] = [];
  for (const m of raw) {
    if (!m || typeof m !== 'object' || !Number.isFinite((m as any).von)) continue;
    out.push({ von: (m as any).von, bis: Number.isFinite((m as any).bis) ? Math.max((m as any).von, (m as any).bis) : null });
  }
  out.sort((a, b) => a.von - b.von);
  for (let i = 0; i < out.length - 1; i++) {
    const naechste = out[i + 1].von;
    if (out[i].bis == null || out[i].bis! > naechste) out[i] = { ...out[i], bis: naechste };
  }
  return out;
}
export const ohneLaeuft = (o: readonly OhneMarke[]): boolean => o.length > 0 && o[o.length - 1].bis == null;
export function ohneStarten(o: readonly OhneMarke[], tS: number): OhneMarke[] {
  return ohneLaeuft(o) ? o.slice() : [...o, { von: Math.max(0, tS), bis: null }];
}
export function ohneBeenden(o: readonly OhneMarke[], tS: number): OhneMarke[] {
  if (!ohneLaeuft(o)) return o.slice();
  const out = o.slice();
  const m = out[out.length - 1];
  out[out.length - 1] = { ...m, bis: Math.max(m.von, tS) };
  return out;
}

/** Lücke zwischen zwei Stücken abseits der Tour, die noch als EINE zusätzliche Straße gilt (Kreuzung einer Tour-Straße) */
export const ZUSATZ_LUECKE_S = 12;

/**
 * „Ja, ich streue“: zusätzliche Straßen aus den Punkten in den an-Zeiträumen, die außerhalb aller Tour-Straßen liegen —
 * zusammenhängend je Teilstück der Aufzeichnung, kurze Kreuzungen (≤ ZUSATZ_LUECKE_S) überbrückt, Stücke unter
 * ZUSATZ_AUTO_MIN_M fallen weg. Zeiten, die schon eine von Hand gesetzte Zusatz-Straße abdeckt, zählen nicht doppelt.
 * Ergebnis: geschlossene Marken (von/bis = erster/letzter Punkt), Ort = Punkt in der Mitte (für den Straßennamen).
 */
export function zusatzAusStreuZeit(R: TourRechner, track: Track, an: readonly OhneMarke[], vorhanden: readonly TourMarke[] = []): TourMarke[] {
  if (!an.length) return [];
  const pts = flach(track);
  if (pts.length < 2) return [];
  const endeS = pts[pts.length - 1].t;
  const inAn = (t: number) => an.some((m) => t >= m.von && t <= (m.bis ?? endeS));
  const schonDa = (t: number) => vorhanden.some((m) => t >= m.von && t <= (m.bis ?? endeS));
  const out: TourMarke[] = [];
  let lauf: FlachPunkt[] = [];
  const schliesse = () => {
    if (lauf.length >= 2) {
      let m = 0;
      for (let i = 1; i < lauf.length; i++) if (lauf[i].seg === lauf[i - 1].seg) m += distM(lauf[i - 1].p[0], lauf[i - 1].p[1], lauf[i].p[0], lauf[i].p[1]);
      if (m >= ZUSATZ_AUTO_MIN_M) out.push({ von: lauf[0].t, bis: lauf[lauf.length - 1].t, ort: lauf[lauf.length >> 1].p });
    }
    lauf = [];
  };
  for (const x of pts) {
    const zaehlt = inAn(x.t) && !schonDa(x.t) && !treffer(R, x.p[0], x.p[1], () => {});
    if (!zaehlt) {
      // kurze Unterbrechung (Kreuzung einer Tour-Straße) schließt das Stück noch nicht
      if (lauf.length && x.t - lauf[lauf.length - 1].t > ZUSATZ_LUECKE_S) schliesse();
      continue;
    }
    if (lauf.length && (x.seg !== lauf[lauf.length - 1].seg || x.t - lauf[lauf.length - 1].t > ZUSATZ_LUECKE_S + 2)) schliesse();
    lauf.push(x);
  }
  schliesse();
  return out;
}

/**
 * Tour-Straßen (Nummern), die überwiegend „nur durchgefahren“ wurden: mehr ihrer Tastpunkte NUR in „Nur durchfahren“-Zeit
 * befahren als außerhalb, und außerhalb nicht schon gefahren (≥ TOUR_GEFAHREN_PCT). Ohne Marken: keine.
 */
export function durchfahreneStrassen(R: TourRechner, track: Track, ohne: readonly OhneMarke[]): number[] {
  if (!ohne.length) return [];
  const pts = flach(track);
  if (!pts.length) return [];
  const endeS = pts[pts.length - 1].t;
  const inOhne = (t: number) => ohne.some((m) => t >= m.von && t <= (m.bis ?? endeS));
  const mit = R.strassen.map((x) => new Uint8Array(x.samples.length));
  const oh = R.strassen.map((x) => new Uint8Array(x.samples.length));
  for (const x of pts) {
    const ziel = inOhne(x.t) ? oh : mit;
    treffer(R, x.p[0], x.p[1], (si, ti) => {
      ziel[si][ti] = 1;
    });
  }
  const out: number[] = [];
  R.strassen.forEach((x, si) => {
    const n = x.samples.length;
    if (!n) return;
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      if (mit[si][i]) a++;
      else if (oh[si][i]) b++;
    }
    if (b > 0 && b >= a && (100 * a) / n < TOUR_GEFAHREN_PCT) out.push(si);
  });
  return out;
}

// ------------------------------------------------------------------------------------------------ Abweichung → neue Straßen-Tour
/**
 * Alex 13.12.2026: „Am Ende fragt die App: Deine Fahrt ist von deiner normalen Route abgewichen — willst du sie als neue
 * Straßen-Tour speichern?“ Abweichung = zusätzliche Straßen gefahren, oder Straßen der Tour gar nicht gefahren (während
 * andere gefahren wurden). „Nicht geräumt“ ist KEINE Abweichung — die Straße wurde ja gefahren.
 */
export interface TourAbweichung {
  /** Straßen der Tour, die nicht gefahren wurden */
  fehlend: string[];
  /** zusätzlich gefahrene Straßen */
  zusatz: string[];
}
export function tourAbweichung(e: TourErgebnis | null | undefined): TourAbweichung | null {
  if (!e) return null;
  const gefahren = e.strassen.some((x) => x.status !== 'offen');
  if (!gefahren) return null; // nichts von der Straßen-Tour gefahren: keine neue anbieten
  const fehlend = e.strassen.filter((x) => x.status === 'offen').map((x) => x.name);
  const zusatz = e.zusatz.map((z) => z.name);
  return fehlend.length || zusatz.length ? { fehlend, zusatz } : null;
}

/** Ein Satz für die Rückfrage: „2 zusätzliche Straßen (Bahnstraße, Feldweg), 1 Straße nicht gefahren (Hauptplatz)“ */
export function abweichungSatz(a: TourAbweichung): string {
  const liste = (n: string[]) => (n.length ? ` (${n.slice(0, 3).join(', ')}${n.length > 3 ? ' …' : ''})` : '');
  const teile: string[] = [];
  if (a.zusatz.length) teile.push(STRASSEN_TOUR_TEXTE.abweichungZusatz(a.zusatz.length, liste(a.zusatz)));
  if (a.fehlend.length) teile.push(STRASSEN_TOUR_TEXTE.abweichungFehlend(a.fehlend.length, liste(a.fehlend)));
  return teile.join(', ');
}

/**
 * Name der neuen Tour: „<alter Name> (neu 13.12.)“ — mit Tag, damit eine weitere Abwandlung nicht „(neu) (neu)“ heißt;
 * ein früherer Zusatz „(neu …)“ fällt weg. Länge wie beim Anlegen begrenzt.
 */
export function neueTourName(alt: string, heute: Date = new Date()): string {
  const basis = (alt.trim() || STRASSEN_TOUR_TEXTE.nameErsatz).replace(STRASSEN_TOUR_TEXTE.neuMuster, '').trim() || STRASSEN_TOUR_TEXTE.nameErsatz;
  const tag = STRASSEN_TOUR_TEXTE.neuTag(heute);
  return `${basis.slice(0, TOUR_NAME_MAX - tag.length - 3)} (${tag})`;
}

/**
 * Neue Straßen-Tour so, wie gefahren: befahrene Straßen der Tour (auch „nicht geräumt“) mit ihrem Verlauf aus der Vorlage
 * und die zusätzlichen Straßen aus der Spur — in der Reihenfolge, in der sie gefahren wurden. Verbindungen = Anfahrt.
 * Nichts zum Speichern → null.
 */
export function tourAusFahrt(R: TourRechner, e: TourErgebnis, toleranzM = 4): { path: LatLng[]; abschnitte: TourAbschnitt[] } | null {
  const teile: { t: number; name: string; path: LatLng[] }[] = [];
  for (const x of e.strassen) {
    if (x.status === 'offen') continue;
    const p = R.strassen[x.nr]?.path;
    if (!p || p.length < 2) continue;
    teile.push({ t: x.beginn ? Date.parse(x.beginn) : Number.MAX_SAFE_INTEGER - (R.strassen.length - x.nr), name: x.name, path: p.slice() as LatLng[] });
  }
  e.zusatz.forEach((z, i) => {
    const roh = e.zusatzPfade[i];
    if (!roh || roh.length < 2) return;
    const p = roh.length > 2 ? simplify(roh, toleranzM) : roh.slice();
    if (p.length >= 2) teile.push({ t: Date.parse(z.beginn), name: z.name, path: p as LatLng[] });
  });
  teile.sort((a, b) => a.t - b.t);
  return tourAusStrecken(teile.map((x) => ({ name: x.name, path: x.path, abschnitte: [{ name: x.name, von: 0, bis: x.path.length - 1 }] })));
}

// ------------------------------------------------------------------------------------------------ Nachweis (route_run.abschnitte)
/** Für den Server: Straßen (Name/Abdeckung/Status rechnet er selbst nach), Zusatz-Straßen, Anfahrt */
export function abschnitteFuerNachweis(e: TourErgebnis): TourEintrag[] {
  return [
    ...e.strassen.map((s): TourStrasseErgebnis => ({
      art: 'strasse',
      nr: s.nr,
      name: s.name,
      ...(s.von != null && s.bis != null ? { von: s.von, bis: s.bis } : {}),
      status: s.status,
      ...(s.beginn ? { beginn: s.beginn, ende: s.ende } : {}),
      pct: s.pct,
      befahrungen: s.befahrungen,
      ...(s.ausgelassen ? { ausgelassen: true } : {}),
    })),
    ...e.zusatz,
    ...e.anfahrt,
  ];
}

const isoOk = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v));
const zahl = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Abschnittsliste eines Nachweises lesen (Server, Warteschlange) — Unbrauchbares fällt weg; nichts → null */
export function leseNachweisAbschnitte(raw: unknown): TourEintrag[] | null {
  if (!Array.isArray(raw) || !raw.length) return null;
  const out: TourEintrag[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const a = x as any;
    if (a.art === 'strasse' && Number.isInteger(a.nr)) {
      const status: StrassenStatus = ['gefahren', 'teilweise', 'offen', 'ausgelassen'].includes(a.status) ? a.status : statusVon(zahl(a.pct), zahl(a.befahrungen));
      out.push({
        art: 'strasse',
        nr: a.nr,
        name: abschnittName(a.name, `Straße ${a.nr + 1}`), // i18n-ok: gleicher Ersatzname wie der Server (NACHTRAG-TOUREN), der Namen vergleicht
        ...(Number.isInteger(a.von) && Number.isInteger(a.bis) ? { von: a.von, bis: a.bis } : {}),
        status,
        ...(isoOk(a.beginn) && isoOk(a.ende) ? { beginn: a.beginn, ende: a.ende } : {}),
        pct: zahl(a.pct),
        befahrungen: zahl(a.befahrungen),
        ...(a.ausgelassen === true ? { ausgelassen: true } : {}),
      });
    } else if ((a.art === 'zusatz' || a.art === 'anfahrt') && isoOk(a.beginn) && isoOk(a.ende)) {
      // i18n-ok: gleicher Ersatzname wie der Server (NACHTRAG-TOUREN)
      if (a.art === 'zusatz') out.push({ art: 'zusatz', name: abschnittName(a.name, 'Zusätzliche Straße'), beginn: a.beginn, ende: a.ende, m: zahl(a.m) });
      else out.push({ art: 'anfahrt', beginn: a.beginn, ende: a.ende, m: zahl(a.m) });
    }
  }
  return out.length ? out : null;
}

// ------------------------------------------------------------------------------------------------ Texte (einfache Sprache)
export const STATUS_TEXT: Record<StrassenStatus, string> = {
  get gefahren() {
    return STRASSEN_TOUR_TEXTE.status.gefahren;
  },
  get teilweise() {
    return STRASSEN_TOUR_TEXTE.status.teilweise;
  },
  get offen() {
    return STRASSEN_TOUR_TEXTE.status.offen;
  },
  get ausgelassen() {
    return STRASSEN_TOUR_TEXTE.status.ausgelassen;
  },
};

export const strassenWort = (n: number) => STRASSEN_TOUR_TEXTE.strassen(n);

/** „3 von 7 Straßen · 46 %“ */
export const fortschrittText = (gefahren: number, gesamt: number, pct: number) =>
  `${STRASSEN_TOUR_TEXTE.vonStrassen(gefahren, strassenWort(gesamt))} · ${STRASSEN_TOUR_TEXTE.prozent(pct)}`;

/** Kurzzeile einer Tour für Listen: „7 Straßen · 3,2 km“ (alte Strecke: „1 Straße · 800 m“) */
export const tourKurz = (strassen: number, laenge: string) => `${strassenWort(strassen)} · ${laenge}`;

/** Kurzfassung für die Notiz (Server noch ohne Touren): „Tour: 6 von 7 Straßen gefahren; Schulgasse (nicht gefahren).“ */
export function tourNotizKurz(e: readonly TourEintrag[]): string {
  const s = e.filter((x): x is TourStrasseErgebnis => x.art === 'strasse');
  if (!s.length) return '';
  const g = s.filter((x) => x.status === 'gefahren').length;
  const nicht = s.filter((x) => x.status !== 'gefahren').map((x) => `${x.name} (${STATUS_TEXT[x.status]})`);
  return STRASSEN_TOUR_TEXTE.notizKurz(STRASSEN_TOUR_TEXTE.vonStrassen(g, strassenWort(s.length)), nicht.length ? `; ${nicht.slice(0, 10).join(', ')}${nicht.length > 10 ? ' …' : ''}` : '');
}

// ------------------------------------------------------------------------------------------------ Team: „läuft gerade“
/** beendet_offen = automatisch beendet (Stillstand/Dauer), Nachweis noch nicht gespeichert (Prüfbericht 12.12. Punkt 14) */
export type TourLaufStatus = 'laeuft' | 'unterbrochen' | 'fertig' | 'abgebrochen' | 'beendet_offen';

/** Eintrag aus tour_lauf_stand (NACHTRAG-TOUREN) — keine Orte, keine Spur */
export interface TourLauf {
  id: string;
  routeId: string | null;
  /** meine eigene Fahrt (auf diesem oder einem anderen Gerät) */
  ich: boolean;
  name: string | null;
  art: 'tour' | 'frei';
  gestartet: string;
  herzschlag: string;
  fertig: number;
  gesamt: number;
  status: TourLaufStatus;
  beendet: string | null;
}

/** Herzschlag während der Fahrt (ms) — der Server meldet „unterbrochen“ nach 45 Min. ohne (Auto-Ende nach 40 Min.) */
export const TOUR_HERZSCHLAG_MS = 5 * 60 * 1000;

const LAUF_STATI: TourLaufStatus[] = ['laeuft', 'unterbrochen', 'fertig', 'abgebrochen', 'beendet_offen'];

/** Antwort des Servers lesen — Unbrauchbares fällt weg */
export function leseTourLaeufe(raw: unknown): TourLauf[] {
  if (!Array.isArray(raw)) return [];
  const out: TourLauf[] = [];
  for (const x of raw) {
    if (!x || typeof x !== 'object') continue;
    const a = x as Record<string, unknown>;
    if (typeof a.id !== 'string' || typeof a.gestartet !== 'string' || !Number.isFinite(Date.parse(a.gestartet))) continue;
    out.push({
      id: a.id,
      routeId: typeof a.route_id === 'string' ? a.route_id : null,
      ich: a.ich === true,
      name: typeof a.name === 'string' && a.name.trim() ? a.name.trim() : null,
      art: a.art === 'frei' ? 'frei' : 'tour',
      gestartet: a.gestartet,
      herzschlag: typeof a.herzschlag === 'string' && Number.isFinite(Date.parse(a.herzschlag)) ? a.herzschlag : a.gestartet,
      fertig: typeof a.fertig === 'number' && Number.isFinite(a.fertig) ? a.fertig : 0,
      gesamt: typeof a.gesamt === 'number' && Number.isFinite(a.gesamt) ? a.gesamt : 0,
      status: LAUF_STATI.includes(a.status as TourLaufStatus) ? (a.status as TourLaufStatus) : 'laeuft',
      beendet: typeof a.beendet === 'string' ? a.beendet : null,
    });
  }
  return out;
}

/** Drossel der Fahrt-Seite: melden, wenn sich die Zahl fertiger Straßen geändert hat oder der Herzschlag fällig ist */
export function sollMelden(letzte: { ms: number; fertig: number } | null, jetztMs: number, fertig: number): boolean {
  if (!letzte) return true;
  return fertig !== letzte.fertig || jetztMs - letzte.ms >= TOUR_HERZSCHLAG_MS;
}

/** Uhrzeit „05:34“ (Gerätezeit, wie überall in der App) */
export const uhr = (iso: string) => STRASSEN_TOUR_TEXTE.uhr(iso);

const wer = (l: Pick<TourLauf, 'ich' | 'name'>) => (l.ich ? STRASSEN_TOUR_TEXTE.du : l.name || STRASSEN_TOUR_TEXTE.jemand);

/** „Läuft gerade – Mathias seit 05:34, 3 von 7 Straßen“ · „Unterbrochen – Mathias, zuletzt 05:50“ ·
 *  „Beendet (nicht gespeichert) – Mathias, 05:34–06:20 Uhr“ */
export function laufText(l: TourLauf): string {
  const T = STRASSEN_TOUR_TEXTE;
  const strassen = l.art === 'tour' && l.gesamt > 0 ? T.laufStrassen(T.vonStrassen(l.fertig, strassenWort(l.gesamt))) : '';
  if (l.status === 'unterbrochen') return T.laufUnterbrochen(wer(l), uhr(l.herzschlag), strassen);
  if (l.status === 'fertig') return T.laufFertig(wer(l), uhr(l.gestartet), uhr(l.beendet ?? l.herzschlag), strassen);
  if (l.status === 'abgebrochen') return T.laufAbgebrochen(wer(l), uhr(l.gestartet));
  if (l.status === 'beendet_offen') return T.laufBeendetOffen(wer(l), uhr(l.gestartet), uhr(l.beendet ?? l.herzschlag), strassen);
  return (l.art === 'frei' ? T.laufFrei : T.laufTour)(wer(l), uhr(l.gestartet), strassen);
}

/** Läuft diese Tour gerade bei jemand anderem? (für „Trotzdem starten?“) — unterbrochene zählen nicht */
export const laeuftBeiAnderen = (laeufe: readonly TourLauf[], routeId: string): TourLauf | null =>
  laeufe.find((l) => l.routeId === routeId && l.status === 'laeuft' && !l.ich) ?? null;

export const doppelstartText = (l: TourLauf) =>
  STRASSEN_TOUR_TEXTE.doppelstart(
    l.name || STRASSEN_TOUR_TEXTE.jemand,
    uhr(l.gestartet),
    l.gesamt ? STRASSEN_TOUR_TEXTE.laufStrassen(STRASSEN_TOUR_TEXTE.vonStrassen(l.fertig, strassenWort(l.gesamt))) : ''
  );

/** Heute gefahren: aus dem Nachweis — „Mathias, 05:34–06:10, 7 von 7 Straßen ✓“ (alte Strecke ohne Liste: ohne Straßen) */
export function heuteText(r: { performerName?: string; startedAt: string; endedAt: string; abschnitte?: readonly TourEintrag[] | null }): string {
  const s = (r.abschnitte ?? []).filter((x): x is TourStrasseErgebnis => x.art === 'strasse');
  const g = s.filter((x) => x.status === 'gefahren').length;
  const teile = [
    r.performerName?.trim() || null,
    STRASSEN_TOUR_TEXTE.zeitspanne(uhr(r.startedAt), uhr(r.endedAt)),
    s.length ? `${STRASSEN_TOUR_TEXTE.vonStrassen(g, strassenWort(s.length))}${g === s.length ? ' ✓' : ''}` : null,
  ];
  return teile.filter(Boolean).join(', ');
}

/** Straßen gefahren/gesamt eines Nachweises (null = alte Fahrt ohne Liste) */
export function nachweisZahlen(abschnitte: readonly TourEintrag[] | null | undefined): { gefahren: number; gesamt: number } | null {
  const s = (abschnitte ?? []).filter((x): x is TourStrasseErgebnis => x.art === 'strasse');
  return s.length ? { gefahren: s.filter((x) => x.status === 'gefahren').length, gesamt: s.length } : null;
}

/**
 * Heute gefahrene Tour: alle Straßen, erst ein Teil oder unbekannt (die Straßenliste der Fahrt ist nicht geladen: ohne Netz, schwaches
 * Netz). Unbekannt heißt kein Haken und kein Grün, sonst bleiben Straßen liegen (25.12.2026). Eine Strecke ohne Straßen gilt als gefahren.
 */
export function heuteStand(
  tour: { abschnitte?: readonly TourAbschnitt[] | null },
  fahrt: { abschnitte?: readonly TourEintrag[] | null; strassenFehlen?: true }
): { art: 'alle' | 'teil' | 'unbekannt'; g: number; n: number } {
  const z = nachweisZahlen(fahrt.abschnitte);
  if (z) return { art: z.gefahren < z.gesamt ? 'teil' : 'alle', g: z.gefahren, n: z.gesamt };
  return { art: fahrt.strassenFehlen && istTour(tour) ? 'unbekannt' : 'alle', g: 0, n: 0 };
}

/** Tour bearbeiten/pausieren/löschen: Inhaber + Verwalter alle, Mitarbeiter ihre eigenen (Server: NACHTRAG-TOUREN) */
export const darfTourBearbeiten = (rolle: 'owner' | 'admin' | 'worker' | null, erstelltVon: string | undefined, ich: string | undefined): boolean =>
  rolle === 'owner' || rolle === 'admin' || (!!erstelltVon && !!ich && erstelltVon === ich);

/** Neueste nicht stornierte Fahrt je Tour (Fahrten absteigend nach Start sortiert) */
export function letzteFahrtJeTour<T extends { routeId?: string; canceled: boolean; startedAt: string }>(fahrten: readonly T[]): Map<string, T> {
  const out = new Map<string, T>();
  for (const f of fahrten) if (f.routeId && !f.canceled && !out.has(f.routeId)) out.set(f.routeId, f);
  return out;
}

// ------------------------------------------------------------------------------------------------ Straßennamen (Anlegen)
/**
 * Straßenname aus einer Adresse (expo-location reverseGeocodeAsync): Straße, sonst der Ortsname, wenn er nicht nur eine
 * Hausnummer ist (Android liefert in „name“ oft „12“). Nichts Brauchbares → null (dann „Straße 3“).
 */
export function strassenNameAusAdresse(a: { street?: string | null; name?: string | null; district?: string | null } | null | undefined): string | null {
  if (!a) return null;
  const s = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
  const street = s(a.street);
  if (street && !/^\d+[a-z]?$/i.test(street)) return street.slice(0, TOUR_NAME_MAX);
  const name = s(a.name);
  if (name && !/^\d/.test(name) && !/^unnamed/i.test(name)) return name.slice(0, TOUR_NAME_MAX);
  const district = s(a.district);
  return district ? district.slice(0, TOUR_NAME_MAX) : null;
}

/** Mitte einer markierten Straße (nach gefahrener Länge) — dort wird der Name nachgeschlagen, nicht an der Kreuzung am Anfang */
export function markeMitte(track: Track, m: TourMarke): LatLng | null {
  const pts = flach(track);
  const endeS = pts.length ? pts[pts.length - 1].t : 0;
  const sel = pts.filter((x) => x.t >= m.von && x.t <= (m.bis ?? endeS));
  if (!sel.length) return m.ort ?? null;
  if (sel.length === 1) return sel[0].p;
  const d: number[] = [0];
  for (let i = 1; i < sel.length; i++) d.push(d[i - 1] + distM(sel[i - 1].p[0], sel[i - 1].p[1], sel[i].p[0], sel[i].p[1]));
  const halb = d[d.length - 1] / 2;
  const i = d.findIndex((x) => x >= halb);
  return sel[Math.max(0, i)].p;
}

// ------------------------------------------------------------------------------------------------ Nachweis: Zeilen (App + PDF)
export interface NachweisZeile {
  art: 'strasse' | 'zusatz' | 'anfahrt';
  /** Straßenname bzw. „Anfahrt“ */
  titel: string;
  /** ISO-Zeitraum (nur echt befahren / Anfahrt) */
  beginn?: string;
  ende?: string;
  /** „gefahren“, „nicht gefahren“, „zusätzlich, vom Fahrer markiert · 320 m“, „zählt nicht · 1,2 km“ */
  text: string;
  status?: StrassenStatus;
  /** grau darstellen (Anfahrt) */
  grau: boolean;
  /** Straße mit Abdeckung in % (nur „teilweise“) */
  pct?: number;
}

const meterText = (m: number) => STRASSEN_TOUR_TEXTE.meter(m);

/**
 * Abschnittsliste eines Tour-Nachweises als Zeilen: alles mit Uhrzeit chronologisch (Straßen, zusätzliche Straßen, Anfahrt
 * grau), danach die nicht gefahrenen Straßen in Tour-Reihenfolge. So liest es sich wie ein Fahrtenbuch.
 */
export function nachweisZeilen(abschnitte: readonly TourEintrag[] | null | undefined): NachweisZeile[] {
  if (!abschnitte?.length) return [];
  const mitZeit: NachweisZeile[] = [];
  const ohneZeit: NachweisZeile[] = [];
  for (const a of abschnitte) {
    if (a.art === 'strasse') {
      const z: NachweisZeile = {
        art: 'strasse',
        titel: a.name,
        text: STATUS_TEXT[a.status],
        status: a.status,
        grau: false,
        ...(a.status === 'teilweise' ? { pct: a.pct } : {}),
        ...(a.beginn && a.ende && a.status !== 'offen' && a.status !== 'ausgelassen' ? { beginn: a.beginn, ende: a.ende } : {}),
      };
      (z.beginn ? mitZeit : ohneZeit).push(z);
    } else if (a.art === 'zusatz') {
      // vom Fahrer selbst markiert (nicht Teil der Tour) — Meter rechnet der Server aus der Spur (NACHTRAG-TOUREN)
      mitZeit.push({ art: 'zusatz', titel: a.name, beginn: a.beginn, ende: a.ende, text: STRASSEN_TOUR_TEXTE.zusatzZeile(meterText(a.m)), grau: false });
    } else {
      mitZeit.push({ art: 'anfahrt', titel: STRASSEN_TOUR_TEXTE.anfahrt, beginn: a.beginn, ende: a.ende, text: STRASSEN_TOUR_TEXTE.anfahrtZeile(meterText(a.m)), grau: true });
    }
  }
  mitZeit.sort((x, y) => Date.parse(x.beginn!) - Date.parse(y.beginn!) || (x.art === 'anfahrt' ? -1 : 1));
  return [...mitZeit, ...ohneZeit];
}
