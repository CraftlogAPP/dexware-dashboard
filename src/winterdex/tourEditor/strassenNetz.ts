// Straßennetz zum Zeichnen einer Straßen-Tour im Büro (14.12.2026): Wege aus OpenStreetMap (Overpass), daraus ein Graph
// im Browser. Ein Klick rastet an der nächsten Straße ein, zwei Klicks werden ENTLANG der Straße verbunden (kürzester Weg
// im Wegenetz, ohne Einbahn-Regeln — geräumt wird die ganze Straße). Kein Routing-Dienst, nur die Wege selbst.
//
// Dienste wie der Server (WinterDex backend/src/strassen/anbieter.ts): ovp.dresel.systems, bei Störung
// overpass.private.coffee — beide erlauben kommerzielle Nutzung und Abfragen aus dem Browser (CORS „*“, geprüft 14.12.).
// Gesendet wird NUR das Kartenrechteck (Kacheln wie der Server, ≈ 550 × 550 m), keine Namen, keine Kennungen; der Dienst
// sieht dabei die IP-Adresse des Browsers (Datenschutzerklärung WinterDex, Buchstabe j). Rücksicht: höchstens eine Abfrage
// gleichzeitig, jede Kachel nur einmal je Seite, nach einer Störung 30 s Pause; „duplicate_query“ (gleiche Abfrage läuft von dieser IP schon) wird abgewartet.
//
// Seit 15.12.2026 ZUERST aus dem gemeinsamen Speicher des Servers (strassen_netz, RPC strassen_netz_buero — WinterDex
// NACHTRAG-STRASSEN-NETZ-BUERO-2026-12-15): Kacheln, die der Server schon kennt (aus Fahrten oder früherem Zeichnen),
// kommen ohne Overpass — auch wenn Overpass gestört ist. Fehlende merkt der Server vor und holt sie selbst (Worker,
// src/strassen/wunsch.ts); dieses eine Mal lädt sie der Browser wie bisher bei Overpass. Ohne den Nachtrag (Funktion
// fehlt) oder bei einem Fehler: für diese Seite nur noch Overpass wie bisher.
import type { LatLng } from '../routes';
import { $t } from '../../i18n/index.ts';
import '../../i18n/de/wd-tourEditor.ts';

export type LL = LatLng;

/** Kacheln wie der Server (netz.ts ZELLE) — gleiche Rechtecke, gleiche Puffer. */
export const NETZ_ZELLE = { lat: 0.005, lng: 0.0075, pufferLat: 0.0008, pufferLng: 0.0012 };
export const OVERPASS_DIENSTE = ['https://ovp.dresel.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
/** Ausweiche bei Inselstücken: nur Teile des Netzes mit mindestens so vielen Knoten */
export const NETZ_MIN_TEIL = 15;
/** Höchstens so viele Kacheln je Abfrage (≈ 2 × 2 km) — mehr: näher heranzoomen */
export const NETZ_MAX_ZELLEN = 16;

// gleich dem Server (netz.ts): Wege, die keine eigene Straße sind (Gehsteig neben der Straße, Bau, Bahnsteig …)
const HIGHWAY_AUS = '^(proposed|construction|abandoned|disused|razed|platform|corridor|elevator|raceway|bus_stop|emergency_bay|rest_area|services|escape|traffic_island|no|via_ferrata)$';
const FOOTWAY_AUS = '^(sidewalk|crossing|traffic_island)$';

export const zelleVon = (lat: number, lng: number) => `${Math.floor(lat / NETZ_ZELLE.lat)}:${Math.floor(lng / NETZ_ZELLE.lng)}`;

/** Kacheln, die das Rechteck [süd, west, nord, ost] berühren */
export function zellenInBox(s: number, w: number, n: number, e: number): string[] {
  const out: string[] = [];
  for (let a = Math.floor(s / NETZ_ZELLE.lat); a <= Math.floor(n / NETZ_ZELLE.lat); a++)
    for (let b = Math.floor(w / NETZ_ZELLE.lng); b <= Math.floor(e / NETZ_ZELLE.lng); b++) out.push(`${a}:${b}`);
  return out;
}

/** Kacheln im Umkreis randM um den Punkt (Klick: die Straße zum Einrasten liegt höchstens 60 m weg) — 1 bis 4 Kacheln */
export function zellenUm(lat: number, lng: number, randM = 70): string[] {
  const dLat = randM / 110574;
  const dLng = randM / (111320 * Math.cos((lat * Math.PI) / 180));
  return zellenInBox(lat - dLat, lng - dLng, lat + dLat, lng + dLng);
}

const fmt = (x: number) => (Math.round(x * 1e6) / 1e6).toString();

/** Overpass-Abfrage: benachbarte Kacheln einer Reihe als ein Rechteck (wie der Server), nur highway-Wege, keine Flächen. */
export function overpassAbfrage(zellen: readonly string[]): string {
  const reihen = new Map<number, number[]>();
  for (const z of zellen) {
    const [a, b] = z.split(':').map(Number);
    if (!reihen.has(a)) reihen.set(a, []);
    reihen.get(a)!.push(b);
  }
  const boxen: string[] = [];
  for (const [a, bs] of [...reihen].sort((x, y) => x[0] - y[0])) {
    bs.sort((x, y) => x - y);
    let von = bs[0];
    for (let i = 1; i <= bs.length; i++) {
      if (i < bs.length && bs[i] === bs[i - 1] + 1) continue;
      const bis = bs[i - 1];
      boxen.push(
        [a * NETZ_ZELLE.lat - NETZ_ZELLE.pufferLat, von * NETZ_ZELLE.lng - NETZ_ZELLE.pufferLng, (a + 1) * NETZ_ZELLE.lat + NETZ_ZELLE.pufferLat, (bis + 1) * NETZ_ZELLE.lng + NETZ_ZELLE.pufferLng]
          .map(fmt)
          .join(','),
      );
      if (i < bs.length) von = bs[i];
    }
  }
  const teile = boxen.map((b) => `way["highway"]["highway"!~"${HIGHWAY_AUS}"]["footway"!~"${FOOTWAY_AUS}"]["area"!~"^yes$"](${b});`);
  return `[out:json][timeout:25][maxsize:67108864];(${teile.join('')});out body geom qt;`;
}

export interface NetzWeg {
  id: number;
  name: string | null;
  nodes: number[];
  geom: LL[];
}

/** Overpass-Antwort → Wege (Knotennummern und Punkte gleich lang). Kaputt/Fehlermeldung → null. */
export function leseOverpass(json: unknown): NetzWeg[] | null {
  const d = json as { elements?: unknown; remark?: unknown } | null;
  if (!d || typeof d !== 'object' || !Array.isArray(d.elements)) return null;
  if (typeof d.remark === 'string' && /error|timed out|out of memory/i.test(d.remark)) return null;
  const out: NetzWeg[] = [];
  for (const el of d.elements as Record<string, unknown>[]) {
    if (!el || el.type !== 'way' || typeof el.id !== 'number' || !Array.isArray(el.nodes) || !Array.isArray(el.geometry)) continue;
    const tags = (el.tags ?? {}) as Record<string, unknown>;
    if (typeof tags.highway !== 'string' || new RegExp(HIGHWAY_AUS).test(tags.highway)) continue;
    if (typeof tags.footway === 'string' && new RegExp(FOOTWAY_AUS).test(tags.footway)) continue;
    if (tags.area === 'yes') continue;
    const nodes = el.nodes as unknown[];
    const geo = el.geometry as ({ lat?: unknown; lon?: unknown } | null)[];
    if (nodes.length !== geo.length || nodes.length < 2) continue;
    const geom: LL[] = [];
    const ids: number[] = [];
    let ok = true;
    for (let i = 0; i < nodes.length; i++) {
      const g = geo[i];
      if (typeof nodes[i] !== 'number' || !g || typeof g.lat !== 'number' || typeof g.lon !== 'number') {
        ok = false;
        break;
      }
      ids.push(nodes[i] as number);
      geom.push([g.lat, g.lon]);
    }
    if (!ok) continue;
    const name = typeof tags.name === 'string' && tags.name.trim() ? tags.name.trim() : null;
    out.push({ id: el.id, name, nodes: ids, geom });
  }
  return out;
}

// ---------------------------------------------------------------------------- Kacheln aus dem Server-Speicher

/** Format eines Kachel-Datensatzes in strassen_netz.wege (Server netz.ts NETZ_FORMAT) */
export const NETZ_FORMAT = 1;
/** Kennung eines Weg-Stücks aus dem Speicher: negativ (nie gleich einer OSM-Kennung aus Overpass), je Weg und erstem Knoten */
export const speicherWegId = (osmId: number, erster: number) => -(osmId * 2048 + erster) - 1;

/**
 * Antwort von strassen_netz_buero ([{ zelle, wege: { v, w: [[osmId, art, name, ref, extra, i0, knoten[], koordinaten[]]] } }])
 * → gelieferte Kacheln + Wege. Der Server speichert je Kachel nur den Ausschnitt eines Wegs (i0 = Index des ersten Knotens
 * im ganzen Weg); Ausschnitte desselben Wegs aus mehreren Kacheln werden über i0 wieder zusammengesetzt (überlappende
 * Knoten nur einmal). Wie die eigene Overpass-Abfrage: keine Parkplätze und keine Flächen (extra „a“) — außer Fußgänger-
 * zonen/Plätzen (highway=pedestrian, geschlossen): die liefert auch Overpass, solange sie nicht area=yes haben (Vergleich
 * 15.12. mit echten Kacheln: sonst fehlte z. B. ein „Marktplatz“). Kacheln in einem
 * anderen Format (ältere Fassung) oder kaputt zählen als NICHT geliefert — die holt der Browser dann bei Overpass.
 */
export function wegeAusSpeicher(daten: unknown): { zellen: string[]; wege: NetzWeg[] } {
  const zellen: string[] = [];
  const jeWeg = new Map<number, { name: string | null; knoten: Map<number, [number, LL]> }>();
  for (const k of Array.isArray(daten) ? daten : []) {
    const z = (k as { zelle?: unknown })?.zelle;
    const w = (k as { wege?: unknown })?.wege as { v?: unknown; w?: unknown } | null | undefined;
    if (typeof z !== 'string' || !/^-?\d{1,6}:-?\d{1,6}$/.test(z) || !w || w.v !== NETZ_FORMAT || !Array.isArray(w.w)) continue;
    const gut: { id: number; name: string | null; i0: number; kn: number[]; ko: number[] }[] = [];
    let kaputt = false;
    for (const e of w.w as unknown[]) {
      if (!Array.isArray(e) || e.length !== 8) {
        kaputt = true;
        break;
      }
      const [id, art, name, , extra, i0, kn, ko] = e as unknown[];
      if (typeof id !== 'number' || typeof art !== 'string' || typeof extra !== 'string' || typeof i0 !== 'number' || !Array.isArray(kn) || !Array.isArray(ko) || ko.length !== kn.length * 2) {
        kaputt = true;
        break;
      }
      if (art === 'parking' || (extra.includes('a') && art !== 'pedestrian') || kn.length < 1) continue;
      if (!kn.every((x) => typeof x === 'number') || !ko.every((x) => typeof x === 'number')) {
        kaputt = true;
        break;
      }
      gut.push({ id, name: typeof name === 'string' && name.trim() ? name.trim() : null, i0, kn: kn as number[], ko: ko as number[] });
    }
    if (kaputt) continue;
    zellen.push(z);
    for (const g of gut) {
      let x = jeWeg.get(g.id);
      if (!x) jeWeg.set(g.id, (x = { name: g.name, knoten: new Map() }));
      for (let i = 0; i < g.kn.length; i++) if (!x.knoten.has(g.i0 + i)) x.knoten.set(g.i0 + i, [g.kn[i], [g.ko[2 * i] / 1e6, g.ko[2 * i + 1] / 1e6]]);
    }
  }
  const wege: NetzWeg[] = [];
  for (const [id, x] of jeWeg) {
    const idx = [...x.knoten.keys()].sort((a, b) => a - b);
    let von = 0;
    for (let i = 1; i <= idx.length; i++) {
      if (i < idx.length && idx[i] === idx[i - 1] + 1) continue;
      const lauf = idx.slice(von, i);
      if (lauf.length >= 2) {
        wege.push({
          id: speicherWegId(id, lauf[0]),
          name: x.name,
          nodes: lauf.map((j) => x.knoten.get(j)![0]),
          geom: lauf.map((j) => x.knoten.get(j)![1]),
        });
      }
      von = i;
    }
  }
  return { zellen, wege };
}

// ---------------------------------------------------------------------------- Graph, Einrasten, Verbinden

const M_LAT = 110574;
const mLng = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);
/** Abstand in Metern (lokal eben — für Einrasten und Wege von wenigen km genau genug) */
export function abstandM(a: LL, b: LL): number {
  const dy = (a[0] - b[0]) * M_LAT;
  const dx = (a[1] - b[1]) * mLng((a[0] + b[0]) / 2);
  return Math.sqrt(dx * dx + dy * dy);
}

interface Kante {
  zu: number;
  m: number;
  weg: number;
}
interface Seg {
  weg: number;
  na: number;
  nb: number;
}

/** Einrast-Stelle: auf Teilstück seg (Knoten na → nb) bei Anteil t; punkt = Stelle auf der Straße */
export interface Fang {
  seg: number;
  t: number;
  punkt: LL;
  abstand: number;
}

export interface Verbindung {
  punkte: LL[];
  /** Meter je Straßenname entlang des Wegs (für den Namensvorschlag) */
  meterJeName: Map<string, number>;
}

/** Kleiner Binär-Heap (Kosten, Knoten) */
class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size() {
    return this.k.length;
  }
  push(kosten: number, knoten: number) {
    const k = this.k;
    const v = this.v;
    k.push(kosten);
    v.push(knoten);
    let i = k.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= k[i]) break;
      [k[p], k[i]] = [k[i], k[p]];
      [v[p], v[i]] = [v[i], v[p]];
      i = p;
    }
  }
  pop(): [number, number] {
    const k = this.k;
    const v = this.v;
    const top: [number, number] = [k[0], v[0]];
    const lk = k.pop()!;
    const lv = v.pop()!;
    if (k.length) {
      k[0] = lk;
      v[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < k.length && k[l] < k[m]) m = l;
        if (r < k.length && k[r] < k[m]) m = r;
        if (m === i) break;
        [k[m], k[i]] = [k[i], k[m]];
        [v[m], v[i]] = [v[i], v[m]];
        i = m;
      }
    }
    return top;
  }
}

export class StrassenNetz {
  readonly wege = new Map<number, NetzWeg>();
  readonly knoten = new Map<number, LL>();
  private readonly kanten = new Map<number, Kante[]>();
  private readonly segs: Seg[] = [];
  /** steigt bei jeder Änderung (für React) */
  stand = 0;
  /** zusammenhängende Teile des Netzes (für die Ausweiche bei Inselstücken), neu berechnet, wenn sich stand ändert */
  private teile: { stand: number; von: Map<number, number>; groesse: Map<number, number> } | null = null;

  get anzahlWege() {
    return this.wege.size;
  }

  /** Wege hinzufügen (doppelte — aus Nachbar-Kacheln — werden übersprungen). Liefert die Zahl neuer Wege. */
  hinzu(wege: readonly NetzWeg[]): number {
    let neu = 0;
    for (const w of wege) {
      if (this.wege.has(w.id)) continue;
      this.wege.set(w.id, w);
      neu++;
      for (let i = 0; i < w.nodes.length; i++) if (!this.knoten.has(w.nodes[i])) this.knoten.set(w.nodes[i], w.geom[i]);
      for (let i = 1; i < w.nodes.length; i++) {
        const a = w.nodes[i - 1];
        const b = w.nodes[i];
        if (a === b) continue;
        const m = abstandM(w.geom[i - 1], w.geom[i]);
        this.kante(a, b, m, w.id);
        this.kante(b, a, m, w.id);
        this.segs.push({ weg: w.id, na: a, nb: b });
      }
    }
    if (neu) this.stand++;
    return neu;
  }

  private kante(a: number, b: number, m: number, weg: number) {
    let l = this.kanten.get(a);
    if (!l) this.kanten.set(a, (l = []));
    l.push({ zu: b, m, weg });
  }

  /** Größe (Knoten) des zusammenhängenden Teils, zu dem der Knoten gehört */
  teilGroesse(knoten: number): number {
    if (!this.teile || this.teile.stand !== this.stand) {
      const von = new Map<number, number>();
      const groesse = new Map<number, number>();
      for (const start of this.knoten.keys()) {
        if (von.has(start)) continue;
        let n = 0;
        const stapel = [start];
        von.set(start, start);
        while (stapel.length) {
          const x = stapel.pop()!;
          n++;
          for (const e of this.kanten.get(x) ?? []) {
            if (!von.has(e.zu)) {
              von.set(e.zu, start);
              stapel.push(e.zu);
            }
          }
        }
        groesse.set(start, n);
      }
      this.teile = { stand: this.stand, von, groesse };
    }
    const w = this.teile.von.get(knoten);
    return w === undefined ? 0 : (this.teile.groesse.get(w) ?? 0);
  }

  /**
   * Weg von a nach b entlang der Straßen. Erst über die Einrast-Stellen fa/fb (falls da); klappt das nicht (eine liegt
   * auf einem Inselstück ohne Anschluss, z. B. einem einzeln eingezeichneten Radweg-Stück), dann über die nächste Stelle
   * im zusammenhängenden Netz (höchstens ausweichM entfernt) — mit kurzem geraden Stück von a bzw. nach b.
   */
  verbindenPunkte(a: LL, b: LL, fa: Fang | null, fb: Fang | null, ausweichM = 25): Verbindung | null {
    if (fa && fb) {
      const w = this.verbinden(fa, fb);
      if (w) return w;
    }
    const ga = this.fangen(a, ausweichM, false, NETZ_MIN_TEIL);
    const gb = ga && this.fangen(b, ausweichM, false, NETZ_MIN_TEIL);
    if (!ga || !gb) return null;
    const w = this.verbinden(ga, gb);
    return w ? { punkte: glatt([a, ...w.punkte, b]), meterJeName: w.meterJeName } : null;
  }

  /** Nächste Straße zum Punkt, höchstens maxM entfernt (sonst null); nurBenannt: nur Wege mit Namen; minTeil: nur Wege
   *  in einem zusammenhängenden Teil mit mindestens so vielen Knoten */
  fangen(p: LL, maxM: number, nurBenannt = false, minTeil = 0): Fang | null {
    const ky = M_LAT;
    const kx = mLng(p[0]);
    // grobe Vorauswahl im Gradmaß, dann genau in Metern
    const dLat = maxM / ky;
    const dLng = maxM / kx;
    let best: Fang | null = null;
    for (let s = 0; s < this.segs.length; s++) {
      const sg = this.segs[s];
      if (nurBenannt && !this.wege.get(sg.weg)?.name) continue;
      if (minTeil && this.teilGroesse(sg.na) < minTeil) continue;
      const a = this.knoten.get(sg.na)!;
      const b = this.knoten.get(sg.nb)!;
      if (Math.min(a[0], b[0]) - dLat > p[0] || Math.max(a[0], b[0]) + dLat < p[0]) continue;
      if (Math.min(a[1], b[1]) - dLng > p[1] || Math.max(a[1], b[1]) + dLng < p[1]) continue;
      const ax = (a[1] - p[1]) * kx;
      const ay = (a[0] - p[0]) * ky;
      const dx = (b[1] - a[1]) * kx;
      const dy = (b[0] - a[0]) * ky;
      const q = dx * dx + dy * dy;
      const t = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0;
      const x = ax + t * dx;
      const y = ay + t * dy;
      const d = Math.sqrt(x * x + y * y);
      if (d <= maxM && (!best || d < best.abstand)) {
        best = { seg: s, t, punkt: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], abstand: d };
      }
    }
    return best;
  }

  private nameVon(weg: number): string | null {
    return this.wege.get(weg)?.name ?? null;
  }

  /**
   * Name der benannten Straße, die entlang der Linie am häufigsten danebenliegt (höchstens maxM) — für Rad- und Gehwege
   * ohne eigenen Namen neben der Fahrbahn. Nur, wenn mindestens die Hälfte der Proben (alle ~15 m) ihn trifft.
   */
  nameNahe(punkte: readonly LL[], maxM = 20): string | null {
    const proben: LL[] = [];
    let seit = Infinity;
    for (let i = 0; i < punkte.length; i++) {
      if (i) seit += abstandM(punkte[i - 1], punkte[i]);
      if (seit >= 15) {
        proben.push(punkte[i]);
        seit = 0;
      }
    }
    const nimm = proben.length > 60 ? proben.filter((_, i) => i % Math.ceil(proben.length / 60) === 0) : proben;
    const zahl = new Map<string, number>();
    for (const p of nimm) {
      const f = this.fangen(p, maxM, true);
      const n = f ? this.nameVon(this.segs[f.seg].weg) : null;
      if (n) zahl.set(n, (zahl.get(n) ?? 0) + 1);
    }
    let best: string | null = null;
    let bz = 0;
    for (const [n, z] of zahl) if (z > bz) [best, bz] = [n, z];
    return best && bz * 2 >= nimm.length ? best : null;
  }

  /**
   * Weg entlang der Straßen von Einrast-Stelle f1 nach f2 (kürzester Weg im Wegenetz). Kein Weg (Netz nicht verbunden
   * oder Umweg länger als das Vierfache der Luftlinie + 1,5 km) → null: dann verbindet der Aufrufer gerade.
   */
  verbinden(f1: Fang, f2: Fang): Verbindung | null {
    const s1 = this.segs[f1.seg];
    const s2 = this.segs[f2.seg];
    if (!s1 || !s2) return null;
    const meter = new Map<string, number>();
    const zaehle = (weg: number, m: number) => {
      const n = this.nameVon(weg);
      if (n && m > 0) meter.set(n, (meter.get(n) ?? 0) + m);
    };
    // gleiches Teilstück → direkt
    if (f1.seg === f2.seg || (s1.na === s2.nb && s1.nb === s2.na && s1.weg === s2.weg)) {
      zaehle(s1.weg, abstandM(f1.punkt, f2.punkt));
      return { punkte: glatt([f1.punkt, f2.punkt]), meterJeName: meter };
    }
    const grenze = abstandM(f1.punkt, f2.punkt) * 4 + 1500;
    const A = this.knoten.get(s1.na)!;
    const B = this.knoten.get(s1.nb)!;
    const C = this.knoten.get(s2.na)!;
    const D = this.knoten.get(s2.nb)!;
    const kosten = new Map<number, number>();
    const vor = new Map<number, { von: number; weg: number }>(); // von = -1: Start
    const heap = new Heap();
    const start = (n: number, m: number) => {
      if (m < (kosten.get(n) ?? Infinity)) {
        kosten.set(n, m);
        vor.set(n, { von: -1, weg: s1.weg });
        heap.push(m, n);
      }
    };
    start(s1.na, abstandM(f1.punkt, A));
    start(s1.nb, abstandM(f1.punkt, B));
    const ziel = new Map<number, number>([
      [s2.na, abstandM(C, f2.punkt)],
      [s2.nb, abstandM(D, f2.punkt)],
    ]);
    let besteKosten = Infinity;
    let besterKnoten = -1;
    const fertig = new Set<number>();
    let schritte = 0;
    while (heap.size) {
      const [k, n] = heap.pop();
      if (fertig.has(n)) continue;
      if (k >= besteKosten || k > grenze || ++schritte > 300000) break;
      fertig.add(n);
      const zm = ziel.get(n);
      if (zm !== undefined && k + zm < besteKosten) {
        besteKosten = k + zm;
        besterKnoten = n;
      }
      for (const e of this.kanten.get(n) ?? []) {
        const nk = k + e.m;
        if (nk < (kosten.get(e.zu) ?? Infinity)) {
          kosten.set(e.zu, nk);
          vor.set(e.zu, { von: n, weg: e.weg });
          heap.push(nk, e.zu);
        }
      }
    }
    if (besterKnoten < 0) return null;
    const kette: LL[] = [];
    let n = besterKnoten;
    for (let guard = 0; guard < 1e6; guard++) {
      kette.push(this.knoten.get(n)!);
      const v = vor.get(n)!;
      if (v.von === -1) {
        zaehle(v.weg, abstandM(f1.punkt, this.knoten.get(n)!));
        break;
      }
      zaehle(v.weg, abstandM(this.knoten.get(v.von)!, this.knoten.get(n)!));
      n = v.von;
    }
    kette.reverse();
    zaehle(s2.weg, abstandM(this.knoten.get(besterKnoten)!, f2.punkt));
    return { punkte: glatt([f1.punkt, ...kette, f2.punkt]), meterJeName: meter };
  }
}

/** Gleiche Punkte hintereinander (< 0,3 m) weglassen */
export function glatt(p: readonly LL[]): LL[] {
  const out: LL[] = [];
  for (const q of p) if (!out.length || abstandM(out[out.length - 1], q) >= 0.3) out.push(q);
  return out;
}

/** Name mit den meisten Metern — nur, wenn er mindestens 40 % der Strecke trägt (sonst kein Vorschlag) */
export function nameVorschlag(meter: ReadonlyMap<string, number>, gesamtM: number): string | null {
  let best: string | null = null;
  let bm = 0;
  for (const [n, m] of meter) if (m > bm) [best, bm] = [n, m];
  return best && gesamtM > 0 && bm >= 0.4 * gesamtM ? best : null;
}

// ---------------------------------------------------------------------------- Laden (Browser)

export type NetzZustand = 'leer' | 'laedt' | 'da' | 'gestoert';

/** Fehlertext aus einer Overpass-Antwort, die kein JSON ist (der Dienst meldet Fehler auch mit Status 200 als XML/HTML) */
export function overpassFehler(text: string): string {
  const m = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(/Error\s*:\s*(.{0,160})/i);
  return m ? m[1].trim() : text.slice(0, 80);
}

/**
 * Eine Overpass-Abfrage, Dienste der Reihe nach (nie parallel). Alle gestört → Fehler.
 * „duplicate_query“: dieselbe Abfrage gilt von dieser IP als laufend (zweiter Tab, Kollege im selben Büro-Netz, Neuladen —
 * geprüft 14.12.: nach einem Neuladen blieb die abgebrochene Abfrage minutenlang so gesperrt, dieselbe mit einem Kommentar
 * am Ende ging sofort). Darum: 1,5 s warten und unverändert noch einmal, danach mit „/* n *\/“ am Ende (gleiche Abfrage,
 * anderer Text) — höchstens 4 Versuche je Dienst, nie parallel.
 */
export async function ladeWege(
  abfrage: string,
  dienste: readonly string[] = OVERPASS_DIENSTE,
  holen: typeof fetch = (u, i) => fetch(u, i),
  warten: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<NetzWeg[]> {
  let letzter: unknown = null;
  for (const url of dienste) {
    for (let versuch = 0; versuch < 4; versuch++) {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 30000);
      const text0 = versuch < 2 ? abfrage : `${abfrage}\n/* ${versuch - 1} */`;
      try {
        const r = await holen(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: `data=${encodeURIComponent(text0)}`,
          signal: ctl.signal,
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const text = await r.text();
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          const f = overpassFehler(text);
          if (/duplicate_query/i.test(f) && versuch < 3) {
            letzter = new Error(f);
            await warten(1500);
            continue;
          }
          throw new Error(f);
        }
        const wege = leseOverpass(json);
        if (!wege) throw new Error($t('wd.tourEditor.strassenNetz.antwortUnbrauchbar'));
        return wege;
      } catch (e) {
        letzter = e;
        break; // nächster Dienst
      } finally {
        clearTimeout(t);
      }
    }
  }
  throw letzter instanceof Error ? letzter : new Error($t('wd.tourEditor.strassenNetz.strassennetzNichtErreichbar'));
}

/** Pause nach einer Störung (beide Dienste gescheitert) */
export const NETZ_PAUSE_MS = 30000;

/** So viele Kacheln je Abfrage (in einer Innenstadt ≈ 1 MB, 2 s) — kleine Pakete, die Kartenmitte zuerst */
export const NETZ_PAKET = 4;

type ZellStand = 'warte' | 'laedt' | 'da';

/**
 * Lädt Kacheln nach und baut den Graphen: eine Abfrage gleichzeitig, Pakete zu höchstens 4 Kacheln, jede Kachel einmal,
 * nach einer Störung 30 s Pause. Ein Klick (vorne) überholt das Vorladen des Ausschnitts.
 */
export class NetzLader {
  readonly netz = new StrassenNetz();
  private readonly zellen = new Map<string, ZellStand>();
  private schlange: string[][] = [];
  private warter: { zellen: readonly string[]; fertig: (ok: boolean) => void }[] = [];
  private laeuft = false;
  private gestoertBis = 0;
  zustand: NetzZustand = 'leer';
  onAenderung: (() => void) | null = null;

  private readonly laden: (abfrage: string) => Promise<NetzWeg[]>;
  private readonly jetzt: () => number;
  /** Server-Speicher (RPC strassen_netz_buero) — wirft bei Fehler; danach für diese Seite nur noch Overpass */
  private readonly speicher: ((zellen: string[]) => Promise<unknown>) | null;
  private speicherAus = false;
  /** Kacheln aus dem Server-Speicher bzw. von Overpass (für Tests und die Entwickler-Konsole) */
  readonly herkunft = { speicher: 0, overpass: 0 };

  constructor(
    laden: (abfrage: string) => Promise<NetzWeg[]> = (q) => ladeWege(q),
    jetzt: () => number = Date.now,
    speicher: ((zellen: string[]) => Promise<unknown>) | null = null,
  ) {
    this.laden = laden;
    this.jetzt = jetzt;
    this.speicher = speicher;
  }

  hat(zelle: string) {
    return this.zellen.get(zelle) === 'da';
  }

  private melden(z: NetzZustand) {
    this.zustand = z;
    this.onAenderung?.();
  }

  /** Warter, deren Kacheln alle fertig (oder gescheitert) sind, bekommen Bescheid */
  private pruefeWarter() {
    this.warter = this.warter.filter((w) => {
      if (w.zellen.some((z) => this.zellen.get(z) === 'warte' || this.zellen.get(z) === 'laedt')) return true;
      w.fertig(w.zellen.every((z) => this.hat(z)));
      return false;
    });
  }

  /**
   * Sorgt dafür, dass die Kacheln geladen sind. true = alle da (sofort oder nach dem Laden), false = Störung bzw. zu viele.
   * mitte: diese Gegend zuerst; vorne: vor allem anderen laden (Klick).
   */
  sichern(zellen: readonly string[], opt: { mitte?: LL; vorne?: boolean } = {}): Promise<boolean> {
    if (zellen.every((z) => this.hat(z))) return Promise.resolve(true);
    if (this.jetzt() < this.gestoertBis) return Promise.resolve(false);
    const neu = zellen.filter((z) => !this.zellen.has(z)).slice(0, NETZ_MAX_ZELLEN);
    const abst = (z: string) => {
      if (!opt.mitte) return 0;
      const [a, b] = z.split(':').map(Number);
      return abstandM(opt.mitte, [(a + 0.5) * NETZ_ZELLE.lat, (b + 0.5) * NETZ_ZELLE.lng]);
    };
    if (opt.vorne) {
      // auch schon eingereihte Kacheln nach vorne holen
      const vor = zellen.filter((z) => this.zellen.get(z) === 'warte');
      this.schlange = this.schlange.map((p) => p.filter((z) => !vor.includes(z))).filter((p) => p.length);
      const alle = [...neu, ...vor].sort((x, y) => abst(x) - abst(y));
      const pakete: string[][] = [];
      for (let i = 0; i < alle.length; i += NETZ_PAKET) pakete.push(alle.slice(i, i + NETZ_PAKET));
      this.schlange.unshift(...pakete);
    } else {
      const sortiert = neu.slice().sort((x, y) => abst(x) - abst(y));
      for (let i = 0; i < sortiert.length; i += NETZ_PAKET) this.schlange.push(sortiert.slice(i, i + NETZ_PAKET));
    }
    for (const z of neu) this.zellen.set(z, 'warte');
    const p = new Promise<boolean>((fertig) => this.warter.push({ zellen, fertig }));
    this.pruefeWarter();
    void this.pumpe();
    return p;
  }

  private async pumpe() {
    if (this.laeuft) return;
    this.laeuft = true;
    try {
      for (;;) {
        const paket = this.schlange.shift();
        if (!paket) break;
        let offen = paket.filter((z) => this.zellen.get(z) === 'warte');
        if (!offen.length) continue;
        for (const z of offen) this.zellen.set(z, 'laedt');
        this.melden('laedt');
        // zuerst der Server-Speicher; was er nicht hat, kommt wie bisher von Overpass
        if (this.speicher && !this.speicherAus) {
          try {
            const { zellen, wege } = wegeAusSpeicher(await this.speicher(offen));
            const da = new Set(zellen.filter((z) => offen.includes(z)));
            if (wege.length) this.netz.hinzu(wege);
            for (const z of da) this.zellen.set(z, 'da');
            this.herkunft.speicher += da.size;
            offen = offen.filter((z) => !da.has(z));
          } catch {
            this.speicherAus = true; // Nachtrag fehlt, keine Rechte oder Störung → nur noch Overpass
          }
          if (!offen.length) {
            this.pruefeWarter();
            this.melden(this.schlange.length ? 'laedt' : 'da');
            continue;
          }
        }
        try {
          const wege = await this.laden(overpassAbfrage(offen));
          this.netz.hinzu(wege);
          for (const z of offen) this.zellen.set(z, 'da');
          this.herkunft.overpass += offen.length;
        } catch {
          // Störung: dieses Paket und alles Eingereihte verwerfen, 30 s Pause (Rücksicht auf den Dienst)
          for (const z of offen) this.zellen.delete(z);
          for (const p of this.schlange) for (const z of p) if (this.zellen.get(z) === 'warte') this.zellen.delete(z);
          this.schlange = [];
          this.gestoertBis = this.jetzt() + NETZ_PAUSE_MS;
          this.melden('gestoert');
          this.pruefeWarter();
          return;
        }
        this.pruefeWarter();
        this.melden(this.schlange.length ? 'laedt' : 'da');
      }
    } finally {
      this.laeuft = false;
    }
  }
}
