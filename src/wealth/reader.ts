// Fixed Currency layout and frame data: upstream MIT notices accompany these files.
import layout from "./currency-layout.json";
import frames from "./frames.json";
import digits from "./digits.json";
import { correlation, extractGlyphs, type ImageData } from "./glyphs";
import { parseCounter, type Count } from "./count";
import { recognizedEmpty } from "./empty";
import { readSmallCount, type SmallReadContext } from "./small-digits";
import { readTallCounts } from "./tall-digits";
import { isNewSize } from "./new-size";

export interface ReadSlot { slot: string; name: string | null; count: Count; frameScore: number }
/** With its cell in the image, in pixels. */
export interface PlacedSlot extends ReadSlot { x: number; y: number; size: number }
const decode = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const templates = Object.entries(digits).map(([name, data]) => [name, decode(data)] as const);
/** A cell's frame before patch 1.0.1, then since: the patch redrew the tab, its slots didn't move. */
const rings = frames.map((f) => ({ width: f.width, height: f.height, ring: decode(f.data) }));
type Frame = (typeof rings)[number];

/** A correlation score is a similarity measure, not a calibrated probability. `centred`: around the
 * averages, so that an even area is worth nothing. */
function frameScore(image: ImageData, frame: Frame, x: number, y: number, scale: number, centred = false): number {
  let ab = 0, aa = 0, bb = 0, a = 0, b = 0, n = 0;
  for (let fy = 0; fy < frame.height; fy += 2) for (let fx = 0; fx < frame.width; fx += 2) {
    if (fx >= 12 && fy >= 12 && fx < frame.width - 12 && fy < frame.height - 12) continue;
    // Ignore the corner occupied by the quantity.
    if (fx < 64 && fy < 30) continue;
    const px = Math.round(x + fx * scale), py = Math.round(y + fy * scale);
    if (px < 0 || py < 0 || px >= image.width || py >= image.height) return 0;
    const i = (py * image.width + px) * 4;
    const v = 0.114 * image.data[i]! + 0.587 * image.data[i + 1]! + 0.299 * image.data[i + 2]!;
    const t = frame.ring[fy * frame.width + fx]!;
    ab += v * t; aa += v * v; bb += t * t; a += v; b += t; n++;
  }
  if (centred) { ab -= (a * b) / n; aa -= (a * a) / n; bb -= (b * b) / n; }
  return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 0;
}

/** Real tabs, old and new, have 0.4 or more in nine cells of ten; another stash tab 0.1 in half of them. */
const MIN_CONTRAST = 0.3;
/** Window heights read; wealth.rs refuses the others before the capture. */
const MIN_HEIGHT = 1080;
const MAX_HEIGHT = 2880;

interface Place { x: number; y: number; score: number; /** The cell shows the frame's own lights and darks, not only an even dark area. */ framed: boolean }

/** Where the cells are, looking for this frame. */
function locate(image: ImageData, frame: Frame, scale: number): Place[] {
  let offset = { x: 0, y: 0, score: 0 };
  for (let oy = -12; oy <= 12; oy += 2) for (let ox = -12; ox <= 12; ox += 2) {
    let score = 0;
    for (const index of [0, 4, 20, 35, 47]) {
      const [dx, dy] = layout.signature[index]!;
      score += frameScore(image, frame, Math.round((layout.origin[0]! + dx!) * scale) + ox,
        Math.round((layout.origin[1]! + dy!) * scale) + oy, scale);
    }
    if (score > offset.score) offset = { x: ox, y: oy, score };
  }
  return layout.signature.map(([dx, dy]) => {
    const x = Math.round((layout.origin[0]! + dx!) * scale) + offset.x;
    const y = Math.round((layout.origin[1]! + dy!) * scale) + offset.y;
    let best = { x, y, score: 0, framed: false };
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const score = frameScore(image, frame, x + ox, y + oy, scale);
      if (score > best.score) best = { x: x + ox, y: y + oy, score, framed: false };
    }
    best.framed = frameScore(image, frame, best.x, best.y, scale, true) >= MIN_CONTRAST;
    return best;
  });
}

const found = (places: Place[]) => places.filter((p) => p.score >= 0.8 && p.framed).length;
const total = (places: Place[]) => places.reduce((sum, p) => sum + p.score, 0);

/**
 * A second look at the counts of a 1080 or 1440 window, by the reader of the other heights: it reads
 * digits drawn over bright art, and sees the ones a darker or softer image makes the first reader lose
 * (170 read 1). A count is kept when the second look is certain of it, or sees the same digits
 * and no place for one more.
 */
function checkCounts(rows: PlacedSlot[], places: Place[], image: ImageData, height: number) {
  const cells = rows.filter((row, index) => row.name && places[index]!.score >= 0.8 && !isEmpty(row.count));
  const same = (a: Count, b: Count) => a.kind !== "unknown" && JSON.stringify(a) === JSON.stringify(b);
  readTallCounts(image, cells, height).forEach(({ text, sure, more }, i) => {
    const row = cells[i]!, first = row.count, second = parseCounter(text.replace(/\.+$/, ""));
    if (same(first, second) && !more) return;
    // Certain, against nothing or against a count that only lost digits.
    row.count = sure && (first.kind === "unknown" || digitsOf(second).includes(digitsOf(first))) ? second : { kind: "unknown" };
  });
}
const isEmpty = (count: Count) => count.kind === "exact" && count.value === 0;
const digitsOf = (count: Count) => (count.kind === "exact" ? String(count.value) : count.kind === "approximate" ? String(count.lower) : "");

export function readCurrency(image: ImageData): PlacedSlot[] {
  const game = image.game ?? image;
  if (game.height < MIN_HEIGHT || game.height > MAX_HEIGHT || game.width < game.height * 1.5 || image.data.length !== image.width * image.height * 4)
    throw new Error("Unsupported game dimensions: the window must be 1080 to 2880 px high and wide enough (16:9, 16:10 or ultrawide), at the default UI scale.");
  const scale = game.height / 1440;
  // The frame that fits the tab best, both kept: captures from before the patch still read the same.
  const positions = rings.map((frame) => locate(image, frame, scale)).reduce((a, b) => (total(b) > total(a) ? b : a));
  if (found(positions) < positions.length * 0.8)
    throw new Error("Currency tab layout not found. Open the tab in the game, with nothing over it.");
  // 1080 and 1440 have their own readers below. Every other height: see tall-digits.ts.
  const readable = (index: number) => positions[index]!.score >= 0.8 && layout.signature[index]!.join() in layout.slots;
  const tall = !isNewSize(game) ? null
    : readTallCounts(image, positions.filter((_, index) => readable(index)), game.height);
  let tallIndex = 0;
  const small: SmallReadContext = {};
  const rows = layout.signature.map(([dx, dy], index): PlacedSlot => {
    const slot = `${dx},${dy}`;
    const name = (layout.slots as Record<string, string>)[slot] ?? null;
    const pos = positions[index]!;
    let count: Count = { kind: "unknown" };
    const cell = { slot, name, frameScore: pos.score, x: pos.x, y: pos.y, size: Math.round(rings[0]!.width * scale) };
    if (tall) {
      if (readable(index)) {
        const { text, sure } = tall[tallIndex++]!;
        if (sure) count = parseCounter(text);
      }
      return { ...cell, count };
    }
    if (name && pos.score >= 0.8) {
      if (recognizedEmpty(image, slot, pos.x, pos.y)) {
        return { ...cell, count: { kind: "exact", value: 0 } };
      }
      if (scale === 0.75) {
        count = parseCounter(readSmallCount(image, pos.x + Math.round(8 * scale), pos.y + Math.round(8 * scale), Math.round(64 * scale), Math.round(44 * scale), scale, small));
        return { ...cell, count };
      }
      const glyphs = extractGlyphs(image, pos.x + Math.round(8 * scale), pos.y + Math.round(8 * scale), Math.round(64 * scale), Math.round(44 * scale), undefined, scale);
      let text = "", rejected = !glyphs.length;
      for (const glyph of glyphs) {
        if (glyph === ".") { text += "."; continue; }
        const ranked = templates.map(([digit, template]) => ({ digit, score: correlation(glyph, template) })).sort((a,b) => b.score-a.score);
        if (ranked[0]!.score < 0.75 || ranked[0]!.score - ranked[1]!.score < 0.06) { rejected = true; break; }
        text += ranked[0]!.digit;
      }
      if (!rejected) count = parseCounter(text);
    }
    return { ...cell, count };
  });
  if (!tall) checkCounts(rows, positions, image, game.height);
  return rows.filter((row) => row.name !== null);
}
