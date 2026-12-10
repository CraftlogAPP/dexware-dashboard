// QR-Code für den Zahlteil der Rechnung (EPC-/GiroCode). GEMEINSAME DATEI: byte-gleich in der App
// (mobile/src/rechnung/qr.ts) und im Dashboard (src/objektdex/rechnung/qr.ts) — ein Test vergleicht beide.
//
// Kleine Übertragung von „QR Code Generator for JavaScript“ (Kazuhiko Arase, MIT-Lizenz,
// https://github.com/kazuhikoarase/qrcode-generator) auf das, was der Zahlteil braucht: Byte-Modus (UTF-8),
// Fehlerkorrektur M, Version 1–13 (EPC069-12: höchstens 331 Byte → Version 13). Maskenwahl wie im Original, damit
// das Ergebnis Modul für Modul gleich ist (Test im Dashboard gegen qrcode-generator 2.0.4).
// Keine Abhängigkeit, kein React — läuft in der App (Hermes), im Browser und in Node.
//
// The MIT License (MIT) — Copyright (c) 2009 Kazuhiko Arase
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice
// and this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
// „QR Code“ ist eine eingetragene Marke der DENSO WAVE INCORPORATED.

/** Fehlerkorrektur M: Kennung im Formatfeld (L=1, M=0, Q=3, H=2). */
const ECL_M = 0;
const PAD0 = 0xec;
const PAD1 = 0x11;

/** Je Version 1–13, Stufe M: [Anzahl, Gesamt-Codewörter, Daten-Codewörter, …] (ISO/IEC 18004 Tabelle 9). */
const RS_M: number[][] = [
  [1, 26, 16],
  [1, 44, 28],
  [1, 70, 44],
  [2, 50, 32],
  [2, 67, 43],
  [4, 43, 27],
  [4, 49, 31],
  [2, 60, 38, 2, 61, 39],
  [3, 58, 36, 2, 59, 37],
  [4, 69, 43, 1, 70, 44],
  [1, 80, 50, 4, 81, 51],
  [6, 58, 36, 2, 59, 37],
  [8, 59, 37, 1, 60, 38],
];
/** Lage der Ausrichtungsmuster je Version 1–13. */
const POS: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
];
export const QR_MAX_VERSION = RS_M.length;

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

function bchDigit(data: number): number {
  let d = 0;
  while (data !== 0) {
    d += 1;
    data >>>= 1;
  }
  return d;
}
function bchTypeInfo(data: number): number {
  let d = data << 10;
  while (bchDigit(d) - bchDigit(G15) >= 0) d ^= G15 << (bchDigit(d) - bchDigit(G15));
  return ((data << 10) | d) ^ G15_MASK;
}
function bchTypeNumber(data: number): number {
  let d = data << 12;
  while (bchDigit(d) - bchDigit(G18) >= 0) d ^= G18 << (bchDigit(d) - bchDigit(G18));
  return (data << 12) | d;
}

function maskFn(p: number): (i: number, j: number) => boolean {
  switch (p) {
    case 0:
      return (i, j) => (i + j) % 2 === 0;
    case 1:
      return (i) => i % 2 === 0;
    case 2:
      return (_i, j) => j % 3 === 0;
    case 3:
      return (i, j) => (i + j) % 3 === 0;
    case 4:
      return (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case 5:
      return (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0;
    case 6:
      return (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    default:
      return (i, j) => (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
  }
}

// ---------------------------------------------------------------------------- Galois-Feld GF(256)
const EXP: number[] = new Array(256);
const LOG: number[] = new Array(256);
for (let i = 0; i < 8; i += 1) EXP[i] = 1 << i;
for (let i = 8; i < 256; i += 1) EXP[i] = EXP[i - 4] ^ EXP[i - 5] ^ EXP[i - 6] ^ EXP[i - 8];
for (let i = 0; i < 255; i += 1) LOG[EXP[i]] = i;
function glog(n: number): number {
  if (n < 1) throw new Error(`glog(${n})`);
  return LOG[n];
}
function gexp(n: number): number {
  while (n < 0) n += 255;
  while (n >= 256) n -= 255;
  return EXP[n];
}

/** Polynom (führende Nullen entfernt, `shift` Nullen angehängt) — wie qrPolynomial im Original. */
function poly(num: number[], shift: number): number[] {
  let offset = 0;
  while (offset < num.length && num[offset] === 0) offset += 1;
  const out: number[] = new Array(num.length - offset + shift).fill(0);
  for (let i = 0; i < num.length - offset; i += 1) out[i] = num[i + offset];
  return out;
}
function polyMultiply(a: number[], b: number[]): number[] {
  const num: number[] = new Array(a.length + b.length - 1).fill(0);
  for (let i = 0; i < a.length; i += 1) {
    for (let j = 0; j < b.length; j += 1) num[i + j] ^= gexp(glog(a[i]) + glog(b[j]));
  }
  return poly(num, 0);
}
function polyMod(a: number[], e: number[]): number[] {
  let cur = a;
  while (cur.length - e.length >= 0) {
    const ratio = glog(cur[0]) - glog(e[0]);
    const num = cur.slice();
    for (let i = 0; i < e.length; i += 1) num[i] ^= gexp(glog(e[i]) + ratio);
    cur = poly(num, 0);
  }
  return cur;
}
function ecPolynomial(len: number): number[] {
  let a = poly([1], 0);
  for (let i = 0; i < len; i += 1) a = polyMultiply(a, poly([1, gexp(i)], 0));
  return a;
}

// ---------------------------------------------------------------------------- Daten
function rsBlocks(version: number): { total: number; data: number }[] {
  const t = RS_M[version - 1];
  const out: { total: number; data: number }[] = [];
  for (let i = 0; i < t.length / 3; i += 1) {
    for (let j = 0; j < t[i * 3]; j += 1) out.push({ total: t[i * 3 + 1], data: t[i * 3 + 2] });
  }
  return out;
}
const dataCapacity = (version: number) => rsBlocks(version).reduce((n, b) => n + b.data, 0);
/** Länge des Längenfelds im Byte-Modus: 8 Bit bis Version 9, sonst 16. */
const lengthBits = (version: number) => (version < 10 ? 8 : 16);

/** Text → UTF-8-Bytes (ohne TextEncoder: in Hermes nicht überall vorhanden). */
export function utf8Bytes(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return out;
}

class Bits {
  buf: number[] = [];
  len = 0;
  put(num: number, length: number): void {
    for (let i = 0; i < length; i += 1) this.putBit(((num >>> (length - i - 1)) & 1) === 1);
  }
  putBit(bit: boolean): void {
    const idx = Math.floor(this.len / 8);
    if (this.buf.length <= idx) this.buf.push(0);
    if (bit) this.buf[idx] |= 0x80 >>> this.len % 8;
    this.len += 1;
  }
}

/** Kleinste Version (1–13), in die die Bytes bei Stufe M passen; 0 = zu lang. */
export function qrVersionFor(byteCount: number): number {
  for (let v = 1; v <= QR_MAX_VERSION; v += 1) {
    if (4 + lengthBits(v) + byteCount * 8 <= dataCapacity(v) * 8) return v;
  }
  return 0;
}

function codewords(bytes: number[], version: number): number[] {
  const blocks = rsBlocks(version);
  const bits = new Bits();
  bits.put(4, 4); // Byte-Modus
  bits.put(bytes.length, lengthBits(version));
  for (const b of bytes) bits.put(b, 8);
  const cap = dataCapacity(version);
  if (bits.len > cap * 8) throw new Error('QR: Text zu lang');
  if (bits.len + 4 <= cap * 8) bits.put(0, 4);
  while (bits.len % 8 !== 0) bits.putBit(false);
  for (;;) {
    if (bits.len >= cap * 8) break;
    bits.put(PAD0, 8);
    if (bits.len >= cap * 8) break;
    bits.put(PAD1, 8);
  }
  let offset = 0;
  let maxDc = 0;
  let maxEc = 0;
  const dc: number[][] = [];
  const ec: number[][] = [];
  for (const blk of blocks) {
    const ecCount = blk.total - blk.data;
    maxDc = Math.max(maxDc, blk.data);
    maxEc = Math.max(maxEc, ecCount);
    const d = bits.buf.slice(offset, offset + blk.data).map((x) => x & 0xff);
    offset += blk.data;
    const rs = ecPolynomial(ecCount);
    const mod = polyMod(poly(d, rs.length - 1), rs);
    const e: number[] = new Array(rs.length - 1);
    for (let i = 0; i < e.length; i += 1) {
      const mi = i + mod.length - e.length;
      e[i] = mi >= 0 ? mod[mi] : 0;
    }
    dc.push(d);
    ec.push(e);
  }
  const out: number[] = [];
  for (let i = 0; i < maxDc; i += 1) for (const d of dc) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < maxEc; i += 1) for (const e of ec) if (i < e.length) out.push(e[i]);
  return out;
}

type Grid = (boolean | null)[][];

function build(version: number, data: number[], test: boolean, mask: number): Grid {
  const n = version * 4 + 17;
  const m: Grid = Array.from({ length: n }, () => new Array<boolean | null>(n).fill(null));
  const probe = (row: number, col: number) => {
    for (let r = -1; r <= 7; r += 1) {
      if (row + r <= -1 || n <= row + r) continue;
      for (let c = -1; c <= 7; c += 1) {
        if (col + c <= -1 || n <= col + c) continue;
        m[row + r][col + c] =
          (0 <= r && r <= 6 && (c === 0 || c === 6)) || (0 <= c && c <= 6 && (r === 0 || r === 6)) || (2 <= r && r <= 4 && 2 <= c && c <= 4);
      }
    }
  };
  probe(0, 0);
  probe(n - 7, 0);
  probe(0, n - 7);
  const pos = POS[version - 1];
  for (const row of pos) {
    for (const col of pos) {
      if (m[row][col] != null) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) m[row + r][col + c] = r === -2 || r === 2 || c === -2 || c === 2 || (r === 0 && c === 0);
      }
    }
  }
  for (let r = 8; r < n - 8; r += 1) if (m[r][6] == null) m[r][6] = r % 2 === 0;
  for (let c = 8; c < n - 8; c += 1) if (m[6][c] == null) m[6][c] = c % 2 === 0;
  // Formatinformation
  const tbits = bchTypeInfo((ECL_M << 3) | mask);
  for (let i = 0; i < 15; i += 1) {
    const mod = !test && ((tbits >> i) & 1) === 1;
    if (i < 6) m[i][8] = mod;
    else if (i < 8) m[i + 1][8] = mod;
    else m[n - 15 + i][8] = mod;
  }
  for (let i = 0; i < 15; i += 1) {
    const mod = !test && ((tbits >> i) & 1) === 1;
    if (i < 8) m[8][n - i - 1] = mod;
    else if (i < 9) m[8][15 - i - 1 + 1] = mod;
    else m[8][15 - i - 1] = mod;
  }
  m[n - 8][8] = !test;
  // Versionsinformation (ab Version 7)
  if (version >= 7) {
    const vbits = bchTypeNumber(version);
    for (let i = 0; i < 18; i += 1) m[Math.floor(i / 3)][(i % 3) + n - 8 - 3] = !test && ((vbits >> i) & 1) === 1;
    for (let i = 0; i < 18; i += 1) m[(i % 3) + n - 8 - 3][Math.floor(i / 3)] = !test && ((vbits >> i) & 1) === 1;
  }
  // Daten einsetzen
  let inc = -1;
  let row = n - 1;
  let bitIndex = 7;
  let byteIndex = 0;
  const fn = maskFn(mask);
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (;;) {
      for (let c = 0; c < 2; c += 1) {
        if (m[row][col - c] == null) {
          let dark = byteIndex < data.length ? ((data[byteIndex] >>> bitIndex) & 1) === 1 : false;
          if (fn(row, col - c)) dark = !dark;
          m[row][col - c] = dark;
          bitIndex -= 1;
          if (bitIndex === -1) {
            byteIndex += 1;
            bitIndex = 7;
          }
        }
      }
      row += inc;
      if (row < 0 || n <= row) {
        row -= inc;
        inc = -inc;
        break;
      }
    }
  }
  return m;
}

/** Strafpunkte einer Maske — wie getLostPoint im Original (nicht ganz die Norm, aber gleiches Ergebnis wie dort). */
function lostPoint(m: Grid): number {
  const n = m.length;
  const dark = (r: number, c: number) => m[r][c] === true;
  let lp = 0;
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n; col += 1) {
      let same = 0;
      const d = dark(row, col);
      for (let r = -1; r <= 1; r += 1) {
        if (row + r < 0 || n <= row + r) continue;
        for (let c = -1; c <= 1; c += 1) {
          if (col + c < 0 || n <= col + c) continue;
          if (r === 0 && c === 0) continue;
          if (d === dark(row + r, col + c)) same += 1;
        }
      }
      if (same > 5) lp += 3 + same - 5;
    }
  }
  for (let row = 0; row < n - 1; row += 1) {
    for (let col = 0; col < n - 1; col += 1) {
      let cnt = 0;
      if (dark(row, col)) cnt += 1;
      if (dark(row + 1, col)) cnt += 1;
      if (dark(row, col + 1)) cnt += 1;
      if (dark(row + 1, col + 1)) cnt += 1;
      if (cnt === 0 || cnt === 4) lp += 3;
    }
  }
  for (let row = 0; row < n; row += 1) {
    for (let col = 0; col < n - 6; col += 1) {
      if (dark(row, col) && !dark(row, col + 1) && dark(row, col + 2) && dark(row, col + 3) && dark(row, col + 4) && !dark(row, col + 5) && dark(row, col + 6)) lp += 40;
    }
  }
  for (let col = 0; col < n; col += 1) {
    for (let row = 0; row < n - 6; row += 1) {
      if (dark(row, col) && !dark(row + 1, col) && dark(row + 2, col) && dark(row + 3, col) && dark(row + 4, col) && !dark(row + 5, col) && dark(row + 6, col)) lp += 40;
    }
  }
  let darkCount = 0;
  for (let col = 0; col < n; col += 1) for (let row = 0; row < n; row += 1) if (dark(row, col)) darkCount += 1;
  lp += (Math.abs((100 * darkCount) / n / n - 50) / 5) * 10;
  return lp;
}

/** QR-Matrix (true = dunkel) für einen Text (UTF-8, Stufe M). Wirft bei mehr als 331 Byte (Version 13). */
export function qrMatrix(text: string): boolean[][] {
  const bytes = utf8Bytes(text);
  const version = qrVersionFor(bytes.length);
  if (!version) throw new Error('QR: Text zu lang');
  const data = codewords(bytes, version);
  let best = 0;
  let min = 0;
  for (let i = 0; i < 8; i += 1) {
    const lp = lostPoint(build(version, data, true, i));
    if (i === 0 || min > lp) {
      min = lp;
      best = i;
    }
  }
  return build(version, data, false, best).map((r) => r.map((x) => x === true));
}

/** QR als SVG (ein Pfad, Ruhezone 4 Module). `px` = Kantenlänge in CSS-Pixeln. */
export function qrSvg(text: string, px = 132): string {
  const m = qrMatrix(text);
  const n = m.length;
  const q = 4;
  let d = '';
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (m[r][c]) d += `M${c + q} ${r + q}h1v1h-1z`;
  }
  const size = n + 2 * q;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR-Code zum Bezahlen"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
