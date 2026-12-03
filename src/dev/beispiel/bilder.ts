// Beispiel-Zugang (NUR Dev-Server, siehe docs/beispiel-zugang.md): kleine Beispielbilder ohne Bilddateien — ein PNG-Kodierer
// in wenigen Zeilen (unkomprimierte Deflate-Blöcke, CRC32/Adler32) malt Flächen mit Muster (Wand, Boden, Fliesen, Zähler …)
// und auf Wunsch einen „Schaden“ (Riss, Fleck, Kratzer). Ergebnis: data:image/png;base64,… — erlaubt für die Bildanzeige
// (lib/imgSrc: nur Rasterbilder), läuft im Browser und in Node (Tests), ohne Netz.

type Rgb = [number, number, number];

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function adler32(b: Uint8Array): number {
  let a = 1;
  let s = 0;
  for (const x of b) {
    a = (a + x) % 65521;
    s = (s + a) % 65521;
  }
  return ((s << 16) | a) >>> 0;
}
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** Bytes hintereinander (ohne Spread — große Felder sprengen sonst die Argument-Grenze) */
function verbinde(teile: (Uint8Array | number[])[]): Uint8Array {
  const n = teile.reduce((s, t) => s + t.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const t of teile) {
    out.set(t, o);
    o += t.length;
  }
  return out;
}

function chunk(typ: string, data: Uint8Array): Uint8Array {
  const body = verbinde([[...typ].map((c) => c.charCodeAt(0)), data]);
  return verbinde([u32(data.length), body, u32(crc32(body))]);
}

function png(w: number, h: number, px: (x: number, y: number) => Rgb): string {
  const raw = new Uint8Array(h * (w * 3 + 1));
  let o = 0;
  for (let y = 0; y < h; y++) {
    raw[o++] = 0; // Filter „keiner“
    for (let x = 0; x < w; x++) {
      const [r, g, b] = px(x, y);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
    }
  }
  // zlib: Kopf + unkomprimierte Blöcke (je ≤ 65535 Byte) + Adler32
  const z: (Uint8Array | number[])[] = [[0x78, 0x01]];
  for (let i = 0; i < raw.length; i += 65535) {
    const part = raw.subarray(i, Math.min(raw.length, i + 65535));
    const last = i + 65535 >= raw.length ? 1 : 0;
    z.push([last, part.length & 255, part.length >>> 8, ~part.length & 255, (~part.length >>> 8) & 255], part);
  }
  z.push(u32(adler32(raw)));
  const ihdr = verbinde([u32(w), u32(h), [8, 2, 0, 0, 0]]);
  const bytes = verbinde([[137, 80, 78, 71, 13, 10, 26, 10], chunk('IHDR', ihdr), chunk('IDAT', verbinde(z)), chunk('IEND', new Uint8Array(0))]);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `data:image/png;base64,${btoa(bin)}`;
}

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const shade = (c: Rgb, f: number): Rgb => [clamp(c[0] * f), clamp(c[1] * f), clamp(c[2] * f)];
/** fester Zufall je Pixel (gleiches Bild bei jedem Laden) */
const noise = (x: number, y: number, s: number) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + s * 37.719) * 43758.5453;
  return n - Math.floor(n);
};

export type Muster = 'wand' | 'boden' | 'fliesen' | 'fenster' | 'zaehler' | 'kueche' | 'dokument' | 'schuhe' | 'jacke';
export type Schaden = 'riss' | 'fleck' | 'kratzer' | null;

const BASIS: Record<Muster, Rgb> = {
  wand: [232, 226, 214],
  boden: [176, 132, 92],
  fliesen: [226, 232, 234],
  fenster: [205, 222, 232],
  zaehler: [62, 66, 70],
  kueche: [214, 210, 202],
  dokument: [246, 244, 238],
  schuhe: [110, 86, 70],
  jacke: [70, 104, 140],
};

/** Beispielfoto 160 × 120 (4:3) mit Muster und optional Schaden. */
export function bild(muster: Muster, schaden: Schaden = null, saat = 1): string {
  const W = 160;
  const H = 120;
  const base = BASIS[muster];
  return png(W, H, (x, y) => {
    let c: Rgb = shade(base, 0.94 + 0.12 * noise(x, y, saat));
    const lichtx = 1.06 - (Math.hypot(x - 40, y - 20) / 220) * 0.25;
    c = shade(c, lichtx);
    if (muster === 'boden' && y % 20 === 0) c = shade(c, 0.7);
    if (muster === 'boden' && (x + (Math.floor(y / 20) % 2) * 37) % 74 === 0) c = shade(c, 0.78);
    if (muster === 'fliesen' && (x % 24 === 0 || y % 24 === 0)) c = [190, 196, 198];
    if (muster === 'fenster' && (Math.abs(x - 80) < 3 || Math.abs(y - 60) < 3 || x < 6 || x > 153 || y < 6 || y > 113)) c = [245, 245, 245];
    if (muster === 'kueche' && y > 70) c = shade([120, 128, 132], 0.95 + 0.1 * noise(x, y, saat));
    if (muster === 'zaehler') {
      const inFenster = x > 30 && x < 130 && y > 42 && y < 70;
      if (inFenster) c = [236, 236, 230];
      if (inFenster && x > 34 && (x - 34) % 16 < 10 && y > 47 && y < 65 && noise(Math.floor((x - 34) / 16), y, saat) > 0.35) c = [30, 30, 30];
      if (Math.hypot(x - 80, y - 95) < 9) c = [200, 40, 40];
    }
    if (muster === 'dokument' && y > 14 && y % 10 < 2 && x > 18 && x < 142 - (y % 30)) c = [150, 150, 150];
    if (muster === 'schuhe' && Math.hypot((x - 80) / 1.8, y - 70) > 34) c = [236, 232, 224];
    if (muster === 'jacke' && (Math.abs(x - 80) > 46 + y * 0.1 || y < 18)) c = [236, 232, 224];
    if (schaden === 'riss') {
      const linie = 20 + x * 0.55 + Math.sin(x / 7) * 6;
      if (x > 30 && x < 140 && Math.abs(y - linie) < 1.4) c = shade(c, 0.45);
    }
    if (schaden === 'fleck') {
      const d = Math.hypot((x - 104) / 1.3, y - 46);
      if (d < 18 + 4 * noise(x, y, 9)) c = shade([150, 120, 70], 0.95 + 0.1 * noise(x, y, 3));
    }
    if (schaden === 'kratzer') {
      for (const k of [0, 6, 11]) if (Math.abs(y - (95 - x * 0.45 + k)) < 0.9 && x > 40 && x < 130) c = shade(c, 1.35);
    }
    return c;
  });
}
