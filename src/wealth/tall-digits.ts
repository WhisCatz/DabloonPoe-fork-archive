// Stack counts of a game window that is neither 1080 nor 1440 px high (1081 to 2880, 4K included).
// The game draws its interface in proportion to the window height, but its digits don't fall on
// the same pixels, and shrinking the whole image to 1440 made wrong counts (a digit lost).
// So the 1080 glyph templates are compared with the image brought to their size at every quarter
// of a pixel, looking only at each glyph's strokes and outline: the item art around is ignored.
// A count is kept only when nothing after it can be one more digit; otherwise it is unreadable.
import type { ImageData } from "./glyphs";
import type { SmallGlyphSets } from "./small-digits";
import smallGlyphsJson from "./digits-1080.json";

/** Positions per template pixel, in both directions. */
const Q = 4;
/** Lowest match for the reading to go on with a glyph, and for the whole count to be kept. */
const MIN_SCORE = 0.65;
const MIN_KEPT = 0.75;
/** Share of a glyph's strokes that must be as bright as the count's digits. */
const MIN_STROKES = 0.9;
/** From this share on, one more digit may be hidden in the art after the count. */
const MAX_HIDDEN = 0.7;
/** Unless its outline is missing: the game draws a digit's black outline over the art too. Plain white
 * art (this share of the strokes or more) could still hide anything. */
const MIN_OUTLINED = 0.45;
const PLAIN_WHITE = 0.9;
const MAX_GLYPHS = 7;
/** In-game text sizes between two template sets (normal, large, very large). */
const TEXT_SCALES = [0.92, 1, 1.08, 1.16];
/** The part of the cell looked at, in template pixels, from (4, 4) in the cell. */
const FROM = 4;
const COLS = 66;
const ROWS = 44;
/** Template coordinates start at (6, 6) in the cell: 8 px at 1440. */
const ORIGIN = 6 - FROM;
const STRIDE = COLS * Q;

interface Template {
  glyph: string;
  w: number;
  /** strokes and their outline: offset in the grid, template value */
  at: Int32Array;
  value: Float64Array;
  /** the strokes alone */
  strokeAt: Int32Array;
  stroke: Float64Array;
}
interface TemplateSet { height: number; startX: [number, number]; baseline: [number, number]; templates: Template[] }

const sets: TemplateSet[] = Object.values((smallGlyphsJson as unknown as SmallGlyphSets).sets).map((set) => ({
  height: set.height,
  startX: set.startX,
  baseline: set.baseline,
  templates: Object.entries(set.glyphs).map(([glyph, { w, data }]) => {
    const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const max = Math.max(...raw);
    const at: number[] = [], value: number[] = [], strokeAt: number[] = [], stroke: number[] = [];
    for (let y = 0; y < set.height; y++) for (let x = 0; x < w; x++) {
      const v = raw[y * w + x]!, offset = (y * STRIDE + x) * Q;
      if (v > max * 0.8) { strokeAt.push(offset); stroke.push(v); }
      let near = false;
      for (let j = Math.max(0, y - 1); j <= Math.min(set.height - 1, y + 1); j++)
        for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) if (raw[j * w + i]! > max * 0.5) near = true;
      if (near) { at.push(offset); value.push(v); }
    }
    return { glyph, w, at: Int32Array.from(at), value: Float64Array.from(value), strokeAt: Int32Array.from(strokeAt), stroke: Float64Array.from(stroke) };
  }),
}));

/** The cell's top-left part in template pixels, one every quarter of a pixel (area averages of
 * min(R,G,B)). `scale`: window height / 1080; `text`: size of the text over the templates'. */
function grid(image: ImageData, cellX: number, cellY: number, scale: number, text: number): Float32Array {
  const size = scale * text;
  const left = cellX + FROM * scale, top = cellY + FROM * scale;
  const ax = Math.floor(left), ay = Math.floor(top);
  const w = Math.ceil((COLS + 1) * size) + 3, h = Math.ceil((ROWS + 1) * size) + 3;
  const out = new Float32Array(STRIDE * ROWS * Q).fill(255);
  const sums = new Float64Array((w + 1) * (h + 1));
  const sum = (x: number, y: number) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, o = j * (w + 1) + i;
    return (sums[o]! * (1 - f) + sums[o + 1]! * f) * (1 - g) + (sums[o + w + 1]! * (1 - f) + sums[o + w + 2]! * f) * g;
  };
  for (let channel = 0; channel < 3; channel++) {
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        const px = ax + x, py = ay + y;
        if (px >= 0 && py >= 0 && px < image.width && py < image.height) row += image.data[(py * image.width + px) * 4 + channel]!;
        sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1]! + row;
      }
    }
    for (let y = 0; y < ROWS * Q; y++) for (let x = 0; x < STRIDE; x++) {
      const x0 = left - ax + (x * size) / Q, y0 = top - ay + (y * size) / Q;
      const mean = (sum(x0 + size, y0 + size) - sum(x0, y0 + size) - sum(x0 + size, y0) + sum(x0, y0)) / (size * size);
      const i = y * STRIDE + x;
      if (mean < out[i]!) out[i] = mean;
    }
  }
  return out;
}

/** Pearson correlation over the strokes and outline only. */
function match(g: Float32Array, t: Template, at: number): number {
  const n = t.at.length;
  let a = 0, b = 0, aa = 0, bb = 0, ab = 0;
  for (let i = 0; i < n; i++) {
    const u = g[at + t.at[i]!]!, v = t.value[i]!;
    a += u; b += v; aa += u * u; bb += v * v; ab += u * v;
  }
  const va = aa - (a * a) / n, vb = bb - (b * b) / n;
  return va > 0 && vb > 0 ? (ab - (a * b) / n) / Math.sqrt(va * vb) : 0;
}

/** Brightness of the strokes over the template's. */
function brightness(g: Float32Array, t: Template, at: number): number {
  let u = 0, v = 0;
  for (let i = 0; i < t.strokeAt.length; i++) { u += g[at + t.strokeAt[i]!]!; v += t.stroke[i]!; }
  return u / v;
}

/** Share of the strokes that are bright: a digit is drawn in plain white, so all of them. */
function strokes(g: Float32Array, t: Template, at: number, level: number): number {
  let n = 0;
  for (let i = 0; i < t.strokeAt.length; i++) if (g[at + t.strokeAt[i]!]! >= 0.8 * level * t.stroke[i]!) n++;
  return n / t.strokeAt.length;
}

interface Hit { t: Template; x: number; bottom: number; score: number }

const start = (set: TemplateSet, bottom: number, x: number) => (bottom - (set.height - 1) * Q) * STRIDE + x;

function best(g: Float32Array, set: TemplateSet, x0: number, x1: number, b0: number, b1: number, step = 1): Hit | null {
  let hit: Hit | null = null;
  for (let b = Math.max(b0, (set.height - 1) * Q); b <= Math.min(b1, (ROWS - 1) * Q); b += step)
    for (let x = Math.max(0, x0); x <= x1; x += step) for (const t of set.templates) {
      if (x + t.w * Q > STRIDE) continue;
      const score = match(g, t, start(set, b, x));
      if (!hit || score > hit.score) hit = { t, x, bottom: b, score };
    }
  return hit;
}

function first(g: Float32Array, set: TemplateSet, text: number, step = 1): Hit | null {
  const slack = text === 1 ? 0 : 3;
  const at = (v: number) => Math.round(((v + ORIGIN) * Q) / text);
  return best(g, set, at(set.startX[0] - 1), at(set.startX[1] + 1), at(set.baseline[0] - 1) - slack, at(set.baseline[1] + 1) + slack, step);
}

/** One count: the glyphs seen, whether they are certain, and whether one more may be hidden after them. */
export interface Reading { text: string; sure: boolean; more?: boolean }

function readCount(g: Float32Array, set: TemplateSet, text: number): Reading {
  const slack = Math.max(3, Math.round(set.height / 4)) * Q;
  let read = "", sure = true, level = Infinity, last: Hit | null = null;
  let hit = first(g, set, text);
  while (hit && hit.score >= MIN_SCORE && read.length < MAX_GLYPHS) {
    const at = start(set, hit.bottom, hit.x), own = brightness(g, hit.t, at);
    // The digits of a count are equally white: what is far darker is the end of the count.
    if (last && own < level / 2) break;
    if (hit.score < MIN_KEPT || strokes(g, hit.t, at, own) < MIN_STROKES) sure = false;
    read += hit.t.glyph;
    level = Math.min(level, own);
    last = hit;
    // Templates carry a 1 px margin on each side.
    const next = hit.x + (hit.t.w - 2) * Q;
    hit = best(g, set, next - 2, next + slack, hit.bottom - 1, hit.bottom + 1);
  }
  if (!last) return { text: "", sure: false };
  // One more digit, alone or behind a decimal point, hidden by bright art? Its strokes would
  // all be white: art that could be one makes the count unreadable rather than too short.
  const next = last.x + (last.t.w - 2) * Q;
  for (let b = last.bottom - 1; b <= last.bottom + 1; b++) for (let x = next - 2; x <= next + slack + 3 * Q; x++)
    for (const t of set.templates) {
      if (t.glyph === "." || x + t.w * Q > STRIDE) continue;
      const at = start(set, b, x);
      const white = at >= 0 ? strokes(g, t, at, level) : 0;
      if (white >= PLAIN_WHITE || (white >= MAX_HIDDEN && match(g, t, at) >= MIN_OUTLINED)) return { text: read, sure: false, more: true };
    }
  return { text: read, sure };
}

/**
 * The counts of these cells (their top-left corners in the image), certain or not.
 * `height`: the game window's. The text size is one game setting: the one whose digits fit all
 * the cells best is used for all.
 */
export function readTallCounts(image: ImageData, cells: Array<{ x: number; y: number }>, height: number): Reading[] {
  const scale = height / 1080;
  let choice: { set: TemplateSet; text: number; grids: Float32Array[] } | null = null, most = 0;
  for (const text of TEXT_SCALES) {
    const grids = cells.map((c) => grid(image, c.x, c.y, scale, text));
    for (const set of sets) {
      const fit = grids.reduce((sum, g) => sum + Math.max(0, (first(g, set, text, 2)?.score ?? 0) - 0.7), 0);
      if (fit > most) { most = fit; choice = { set, text, grids }; }
    }
  }
  const { set, text, grids } = choice ?? {};
  return set && text && grids ? grids.map((g) => readCount(g, set, text)) : cells.map(() => ({ text: "", sure: false }));
}
