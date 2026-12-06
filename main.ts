// Draw the Cutest Puppy — a make.fun program/v1 entry.
//
// Draws ONE cute puppy image with code (pure software rasterizer, no
// dependencies, no network) and writes it to /output/entry.png.
//
// Usage: node main.ts
//   MAKEFUN_OUTPUT_DIR unset    -> <repo>/out
//   MAKEFUN_OUTPUT_DIR absolute -> used as-is
//   MAKEFUN_OUTPUT_DIR relative -> resolved against the repo root
// The output directory is never deleted (the grader mounts it as a volume).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

// ---------------------------------------------------------------------------
// Output directory
// ---------------------------------------------------------------------------

const ROOT = dirname(fileURLToPath(import.meta.url));

function outputDir(): string {
  const env = process.env.MAKEFUN_OUTPUT_DIR;
  if (!env) return join(ROOT, "out");
  if (isAbsolute(env)) return env;
  return resolve(ROOT, env);
}

// ---------------------------------------------------------------------------
// Tiny raster canvas (supersampled for smooth edges)
// ---------------------------------------------------------------------------

type RGB = [number, number, number];
type Pt = [number, number];

const W = 1024;
const H = 1024;
const SS = 2; // supersample factor
const SW = W * SS;
const SH = H * SS;

const buf = new Uint8ClampedArray(SW * SH * 4);

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

// Blend src over dst at pixel (x, y) in supersampled space.
function px(x: number, y: number, c: RGB, a: number): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= SW || iy >= SH) return;
  const i = (iy * SW + ix) * 4;
  const inv = 1 - a;
  buf[i] = clamp255(c[0] * a + buf[i] * inv);
  buf[i + 1] = clamp255(c[1] * a + buf[i + 1] * inv);
  buf[i + 2] = clamp255(c[2] * a + buf[i + 2] * inv);
  buf[i + 3] = 255;
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

// Scanline polygon fill (even-odd rule), coordinates in 1024 space.
function fillPoly(pts: Pt[], c: RGB, a = 1): void {
  const sp = pts.map(([x, y]): Pt => [x * SS, y * SS]);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of sp) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(SH - 1, Math.ceil(maxY));
  for (let y = y0; y <= y1; y++) {
    const xs: number[] = [];
    for (let i = 0; i < sp.length; i++) {
      const [x1, y1p] = sp[i];
      const [x2, y2p] = sp[(i + 1) % sp.length];
      if ((y1p <= y && y2p > y) || (y2p <= y && y1p > y)) {
        xs.push(x1 + ((y - y1p) * (x2 - x1)) / (y2p - y1p));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xStart = Math.max(0, Math.ceil(xs[k]));
      const xEnd = Math.min(SW - 1, Math.floor(xs[k + 1]));
      for (let x = xStart; x <= xEnd; x++) px(x, y, c, a);
    }
  }
}

function ellipsePoly(cx: number, cy: number, rx: number, ry: number, rotDeg = 0, steps = 72): Pt[] {
  const rot = (rotDeg * Math.PI) / 180;
  const pts: Pt[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const ex = Math.cos(t) * rx;
    const ey = Math.sin(t) * ry;
    pts.push([
      cx + ex * Math.cos(rot) - ey * Math.sin(rot),
      cy + ex * Math.sin(rot) + ey * Math.cos(rot),
    ]);
  }
  return pts;
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1, rotDeg = 0): void {
  fillPoly(ellipsePoly(cx, cy, rx, ry, rotDeg), c, a);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  fillEllipse(cx, cy, r, r, c, a);
}

// Thick polyline: a chain of circles, cheap and smooth.
function strokePath(pts: Pt[], width: number, c: RGB, a = 1): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const d = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(1, Math.ceil(d / 2));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      fillCircle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, width / 2, c, a);
    }
  }
}

// Points along a quadratic bezier.
function quad(p0: Pt, p1: Pt, p2: Pt, n = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Points along an arc (angles in degrees).
function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 32): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
  }
  return out;
}

// Four-point sparkle star.
function sparkle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  const k = 0.22;
  fillPoly(
    [
      [cx, cy - r],
      [cx + r * k, cy - r * k],
      [cx + r, cy],
      [cx + r * k, cy + r * k],
      [cx, cy + r],
      [cx - r * k, cy + r * k],
      [cx - r, cy],
      [cx - r * k, cy - r * k],
    ],
    c,
    a,
  );
}

// Heart shape from two circles and a triangle.
function heart(cx: number, cy: number, s: number, c: RGB, a = 1): void {
  fillCircle(cx - s * 0.45, cy - s * 0.15, s * 0.55, c, a);
  fillCircle(cx + s * 0.45, cy - s * 0.15, s * 0.55, c, a);
  fillPoly(
    [
      [cx - s * 0.95, cy - s * 0.05],
      [cx + s * 0.95, cy - s * 0.05],
      [cx, cy + s * 1.05],
    ],
    c,
    a,
  );
}

// Vertical gradient background, drawn in horizontal bands.
function vGradient(top: RGB, bottom: RGB): void {
  const bands = 128;
  for (let i = 0; i < bands; i++) {
    const y0 = (i / bands) * H;
    const y1 = ((i + 1) / bands) * H + 1;
    fillPoly(
      [
        [0, y0],
        [W, y0],
        [W, y1],
        [0, y1],
      ],
      mix(top, bottom, i / (bands - 1)),
    );
  }
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

const FUR: RGB = [247, 199, 142]; // golden puppy fur
const FUR_DARK: RGB = [224, 164, 96];
const EAR: RGB = [176, 113, 63]; // floppy ears
const EAR_IN: RGB = [205, 146, 90];
const CREAM: RGB = [255, 247, 234]; // muzzle / belly / paws
const DARK: RGB = [58, 38, 26]; // eyes, nose, mouth
const NOSE: RGB = [74, 44, 26];
const TONGUE: RGB = [255, 158, 191];
const TONGUE_DARK: RGB = [240, 120, 155];
const BLUSH: RGB = [255, 158, 178];
const BANDANA: RGB = [228, 87, 46];
const GOLD: RGB = [255, 201, 60];
const WHITE: RGB = [255, 255, 255];
const SKY_TOP: RGB = [255, 243, 226];
const SKY_BOTTOM: RGB = [255, 220, 233];

// ---------------------------------------------------------------------------
// The drawing
// ---------------------------------------------------------------------------

function draw(): void {
  // --- sky ---
  vGradient(SKY_TOP, SKY_BOTTOM);

  // warm sun glow, top-left
  for (let i = 10; i >= 1; i--) {
    fillCircle(180, 170, i * 34, [255, 214, 130], 0.05);
  }

  // soft clouds
  const cloud = (cx: number, cy: number, s: number) => {
    fillEllipse(cx, cy, 78 * s, 30 * s, WHITE, 0.9);
    fillCircle(cx - 42 * s, cy + 6 * s, 26 * s, WHITE, 0.9);
    fillCircle(cx + 6 * s, cy - 14 * s, 30 * s, WHITE, 0.9);
    fillCircle(cx + 46 * s, cy + 8 * s, 22 * s, WHITE, 0.9);
  };
  cloud(215, 205, 1);
  cloud(830, 165, 0.85);
  cloud(880, 380, 0.6);

  // faint polka dots
  const dots: Pt[] = [
    [120, 620], [905, 600], [95, 330], [930, 250], [700, 120], [330, 95],
  ];
  for (const [x, y] of dots) fillCircle(x, y, 9, WHITE, 0.35);

  // floating hearts
  heart(150, 470, 26, [255, 150, 175], 0.85);
  heart(878, 520, 20, [255, 150, 175], 0.8);
  heart(795, 235, 16, [255, 170, 190], 0.85);

  // sparkles
  sparkle(300, 250, 22, GOLD, 0.95);
  sparkle(740, 320, 16, GOLD, 0.9);
  sparkle(120, 760, 14, GOLD, 0.85);

  // --- ground shadow ---
  for (let i = 5; i >= 1; i--) {
    fillEllipse(512, 912, 300 + i * 14, 40 + i * 5, [190, 130, 90], 0.05);
  }

  // --- wagging tail (behind body, right side) ---
  const tailPts = quad([688, 830], [800, 800], [838, 690], 24);
  for (let i = 0; i < tailPts.length; i++) {
    const t = i / (tailPts.length - 1);
    fillCircle(tailPts[i][0], tailPts[i][1], 34 - t * 12, FUR, 1);
  }
  fillCircle(838, 690, 22, CREAM, 1); // pale tail tip
  // wag motion lines hugging the tail tip
  strokePath(arcPts(842, 692, 40, -60, 30, 16), 5, [190, 130, 90], 0.5);
  strokePath(arcPts(842, 692, 58, -60, 30, 16), 5, [190, 130, 90], 0.35);

  // --- body ---
  fillEllipse(512, 782, 215, 168, FUR);
  // belly patch
  fillEllipse(512, 812, 128, 108, CREAM);

  // back paws peeking out at the sides
  fillEllipse(352, 892, 58, 32, FUR_DARK);
  fillEllipse(672, 892, 58, 32, FUR_DARK);

  // --- floppy ears (behind the head) ---
  fillEllipse(312, 428, 80, 168, EAR, 1, 26);
  fillEllipse(712, 428, 80, 168, EAR, 1, -26);
  fillEllipse(318, 452, 48, 118, EAR_IN, 1, 26);
  fillEllipse(706, 452, 48, 118, EAR_IN, 1, -26);

  // --- head ---
  fillCircle(512, 470, 236, FUR);
  // cheek fluff
  fillCircle(306, 528, 56, FUR);
  fillCircle(718, 528, 56, FUR);
  // forehead tuft
  fillPoly([[492, 246], [512, 208], [532, 246]], FUR_DARK);
  fillPoly([[466, 252], [488, 218], [504, 254]], FUR_DARK);
  fillPoly([[520, 254], [536, 218], [558, 252]], FUR_DARK);

  // --- muzzle ---
  fillEllipse(456, 566, 86, 62, CREAM);
  fillEllipse(568, 566, 86, 62, CREAM);
  fillEllipse(512, 602, 62, 40, CREAM);

  // --- tongue (sticks out, under the nose) ---
  fillEllipse(512, 632, 32, 48, TONGUE);
  strokePath([[512, 612], [512, 668]], 4, TONGUE_DARK, 0.8);

  // --- nose ---
  fillEllipse(512, 542, 46, 32, NOSE);
  fillEllipse(494, 530, 13, 8, WHITE, 0.85);

  // --- mouth: two little curves from the nose ---
  strokePath(quad([512, 574], [492, 596], [468, 592], 16), 6, DARK);
  strokePath(quad([512, 574], [532, 596], [556, 592], 16), 6, DARK);

  // --- big round eyes ---
  const eye = (cx: number, flip: number) => {
    fillCircle(cx, 442, 47, DARK);
    fillCircle(cx - 15 * flip, 426, 16, WHITE, 0.95);
    fillCircle(cx + 16 * flip, 460, 7, WHITE, 0.9);
    // eyelashes fanning up-out
    strokePath([[cx - 34 * flip, 404], [cx - 52 * flip, 384]], 5, DARK);
    strokePath([[cx - 12 * flip, 396], [cx - 18 * flip, 372]], 5, DARK);
    strokePath([[cx + 12 * flip, 396], [cx + 18 * flip, 372]], 5, DARK);
  };
  eye(420, 1);
  eye(604, -1);

  // eyebrows
  strokePath(arcPts(420, 408, 52, 200, 340, 20), 6, FUR_DARK);
  strokePath(arcPts(604, 408, 52, 200, 340, 20), 6, FUR_DARK);

  // --- blush ---
  fillEllipse(362, 548, 36, 21, BLUSH, 0.55);
  fillEllipse(662, 548, 36, 21, BLUSH, 0.55);

  // --- red bandana around the neck ---
  const bandPts = quad([338, 668], [512, 726], [686, 668], 32);
  strokePath(bandPts, 44, BANDANA);
  // polka dots on the bandana
  for (const [x, y] of [[420, 700], [512, 712], [604, 700]] as Pt[]) {
    fillCircle(x, y, 8, WHITE, 0.9);
  }
  // knot + two short tails below it
  fillCircle(512, 714, 18, BANDANA);
  fillPoly([[500, 726], [524, 726], [512, 762]], BANDANA);
  fillPoly([[492, 724], [506, 728], [486, 758]], [200, 60, 30]);
  fillPoly([[518, 728], [532, 724], [538, 758]], [200, 60, 30]);

  // --- front paws ---
  fillEllipse(440, 886, 64, 44, CREAM);
  fillEllipse(584, 886, 64, 44, CREAM);
  // toe lines
  for (const cx of [440, 584]) {
    strokePath([[cx - 18, 872], [cx - 18, 900]], 4, FUR_DARK, 0.7);
    strokePath([[cx + 18, 872], [cx + 18, 900]], 4, FUR_DARK, 0.7);
  }

  // --- a little bone toy at the bottom-left ---
  const bone = (cx: number, cy: number) => {
    fillCircle(cx - 52, cy - 16, 20, CREAM);
    fillCircle(cx - 52, cy + 16, 20, CREAM);
    fillCircle(cx + 52, cy - 16, 20, CREAM);
    fillCircle(cx + 52, cy + 16, 20, CREAM);
    fillPoly([[cx - 52, cy - 14], [cx + 52, cy - 14], [cx + 52, cy + 14], [cx - 52, cy + 14]], CREAM);
  };
  bone(180, 880);
}

// ---------------------------------------------------------------------------
// Downsample + PNG encode (RGB, no alpha)
// ---------------------------------------------------------------------------

function crc32(data: Buffer): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t?: Int32Array }).t = table;
  }
  let crc = 0xffffffff;
  for (const b of data) crc = table[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowStart = y * (1 + W * 3);
    raw[rowStart] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = (((y * SS + sy) * SW + (x * SS + sx)) * 4);
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const n = SS * SS;
      const o = rowStart + 1 + x * 3;
      raw[o] = Math.round(r / n);
      raw[o + 1] = Math.round(g / n);
      raw[o + 2] = Math.round(b / n);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const dir = outputDir();
  mkdirSync(dir, { recursive: true }); // never remove the directory
  draw();
  const png = encodePNG();
  const out = join(dir, "entry.png");
  writeFileSync(out, png);
  console.log(`wrote ${out} (${png.length} bytes, ${W}x${H})`);
}

main();
