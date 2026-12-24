import { describe, it, expect } from "vitest";
// @ts-expect-error Node-only fixture harness
import { existsSync, readFileSync } from "node:fs";
import { readCurrency } from "./reader";
import type { ImageData } from "./glyphs";
import layout from "./currency-layout.json";
import frames from "./frames.json";
import empties from "./empty-templates.json";
import digits from "./digits-1080.json";

declare const process: { env: Record<string, string | undefined> };

const decode = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

/** What wealth.rs sends for a window that isn't 1080 or 1440: its top-left part. */
function part(image: ImageData): ImageData {
  const width = Math.min(image.width, Math.floor(image.height * 0.65)), height = Math.floor(image.height * 0.75);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) data.set(image.data.subarray(y * image.width * 4, (y * image.width + width) * 4), y * width * 4);
  return { width, height, data, game: { width: image.width, height: image.height } };
}

/** The image at another height: averages when smaller, between two pixels when larger. */
function resized(image: ImageData, height: number): ImageData {
  const width = Math.round((image.width * height) / image.height);
  const axis = (from: number, to: number) => Array.from({ length: to }, (_, i) => {
    const r = from / to;
    if (r < 1) {
      const c = (i + 0.5) * r - 0.5, f = Math.floor(c);
      return [[Math.max(0, f), 1 - (c - f)], [Math.min(from - 1, f + 1), c - f]] as [number, number][];
    }
    const out: [number, number][] = [];
    for (let k = Math.floor(i * r); k < Math.min(from, Math.ceil((i + 1) * r - 1e-9)); k++) out.push([k, (Math.min((i + 1) * r, k + 1) - Math.max(i * r, k)) / r]);
    return out;
  });
  const xs = axis(image.width, width), ys = axis(image.height, height);
  const rows = new Float32Array(width * image.height * 3), data = new Uint8Array(width * height * 4);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < width; x++) for (const [k, q] of xs[x]!) for (let c = 0; c < 3; c++)
    rows[(y * width + x) * 3 + c]! += image.data[(y * image.width + k) * 4 + c]! * q;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) {
    let v = 0;
    for (const [k, q] of ys[y]!) v += rows[(k * width + x) * 3 + c]! * q;
    data[(y * width + x) * 4 + c] = Math.round(v);
  }
  return { width, height, data };
}

/** A drawn Currency tab: every frame, then these counts by slot, white on a dark cell. `art`
 * paints white from this template pixel of the slot's count on. */
function drawn(width: number, height: number, counts: Record<string, string>, art: Record<string, number> = {}, frame = 0): ImageData {
  const data = new Uint8Array(width * height * 4), scale = height / 1440, ring = decode(frames[frame]!.data), size = frames[frame]!.width;
  const put = (x: number, y: number, v: number) => data.fill(v, (y * width + x) * 4, (y * width + x) * 4 + 3);
  for (const [dx, dy] of layout.signature) {
    const slot = `${dx},${dy}`, x0 = Math.round((layout.origin[0]! + dx!) * scale), y0 = Math.round((layout.origin[1]! + dy!) * scale);
    for (let y = 0; y < Math.round(size * scale); y++) for (let x = 0; x < Math.round(size * scale); x++) {
      const fx = Math.min(size - 1, Math.round(x / scale)), fy = Math.min(size - 1, Math.round(y / scale));
      const inside = fx >= 12 && fy >= 12 && fx < size - 12 && fy < size - 12;
      put(x0 + x, y0 + y, inside ? 20 : ring[fy * size + fx]!);
    }
    // Template pixels: 1080 px high, counted from (6, 6) in the cell.
    const k = height / 1080, set = digits.sets.normal, glyphs = set.glyphs as Record<string, { w: number; data: string }>;
    let left = 7;
    for (const char of counts[slot] ?? "") {
      const { w, data: raw } = glyphs[char]!, values = decode(raw);
      for (let y = 0; y < Math.round(set.height * k); y++) for (let x = 0; x < Math.round(w * k); x++) {
        const v = values[Math.min(set.height - 1, Math.floor(y / k)) * w + Math.min(w - 1, Math.floor(x / k))]!;
        const px = x0 + Math.round((6 + left) * k) + x, py = y0 + Math.round((6 + 19 - set.height) * k) + y;
        if (v > data[(py * width + px) * 4]!) put(px, py, v);
      }
      left += w - 1;
    }
    if (art[slot] !== undefined) for (let y = Math.round(8 * k); y < Math.round(50 * k); y++) for (let x = Math.round((6 + art[slot]) * k); x < Math.round(55 * k); x++) put(x0 + x, y0 + y, 255);
  }
  return { width, height, data };
}

describe("windows that are neither 1080 nor 1440 px high", { timeout: 60_000 }, () => {
  const counts = { "0,0": "135", "81,0": "16", "0,90": "3268", "450,90": "4", "720,207": "50", "540,207": "869" };
  const read = (image: ImageData) => Object.fromEntries(readCurrency(image).filter((r) => r.count.kind !== "unknown").map((r) => [r.slot, r.count.kind === "exact" ? String(r.count.value) : "K"]));

  it.each([[3840, 2160], [5120, 2160], [1920, 1200], [2560, 1377], [5120, 2880]])("reads %i × %i, the whole image or the part captured", (width, height) => {
    const image = resized(drawn(Math.round((width * 2160) / height), 2160, counts), height);
    expect(read(part(image))).toEqual(counts);
    if (width === 3840) expect(read(image)).toEqual(counts);
  });
  it("never shortens a count whose next digit may be hidden by white art", () => {
    // Art right after the "1" of 16, and after the "4": both could go on. 135 is untouched.
    const found = read(part(drawn(3840, 2160, counts, { "81,0": 12, "450,90": 15 })));
    expect(found).toEqual({ "0,0": "135", "0,90": "3268", "720,207": "50", "540,207": "869" });
  });
  it("leaves empty slots unknown: their templates are 1080 and 1440 only", () => {
    expect(readCurrency(part(drawn(3840, 2160, {}))).every((r) => r.count.kind === "unknown")).toBe(true);
  });
  it.each([[1920, 1079], [5120, 2881], [2160, 2160]])("refuses %i × %i", (width, height) => {
    expect(() => readCurrency({ width: 1, height: 1, data: new Uint8Array(4), game: { width, height } })).toThrow(/dimensions/);
  });
});

/** The placeholder of an empty slot, painted from its template (every fourth pixel, as compared). */
function paintEmpty(image: ImageData, slot: string, at = slot) {
  const { data: raw } = [...empties].reverse().find((e) => e.slot === slot && e.height === image.height)!;
  const pixels = decode(raw), [dx, dy] = at.split(",").map(Number) as [number, number];
  const x0 = layout.origin[0]! + dx, y0 = layout.origin[1]! + dy;
  for (let y = 0; y < 76; y++) for (let x = 0; x < 76; x++) for (let c = 0; c < 3; c++)
    image.data[((y0 + 8 + y) * image.width + x0 + 8 + x) * 4 + c] = pixels[((y >> 2) * 19 + (x >> 2)) * 3 + c]!;
}

// The tab as patch 1.0.1 draws it: its frame, measured on a real 1440 capture, and its empty slots.
describe("the Currency tab of patch 1.0.1", { timeout: 60_000 }, () => {
  const counts = { "0,0": "135", "81,0": "16", "0,90": "3268", "450,90": "4", "720,207": "50", "540,207": "869" };
  // Drawn this way, the other slots have their frame covered by their neighbours'.
  const empty = ["162,0", "162,360", "270,90", "360,90", "405,180"];
  const read = (image: ImageData) => Object.fromEntries(readCurrency(image).filter((r) => r.count.kind !== "unknown").map((r) => [r.slot, r.count.kind === "exact" ? String(r.count.value) : "K"]));

  it.each([[1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160]])("reads its counts at %i × %i, the whole image or the stash part", (width, height) => {
    const image = drawn(width, height, counts, {}, 1);
    expect(read(image)).toEqual(counts);
    expect(read(part(image))).toEqual(counts);
  });
  it("says zero for a slot's own empty picture only", () => {
    const image = drawn(2560, 1440, counts, {}, 1);
    for (const slot of empty) paintEmpty(image, slot);
    // Another slot's picture proves nothing here, and a plain dark cell nothing at all.
    paintEmpty(image, "270,90", "639,0");
    const zeros = Object.fromEntries(empty.map((slot) => [slot, "0"]));
    expect(read(image)).toEqual({ ...counts, ...zeros });
    expect(read(part(image))).toEqual({ ...counts, ...zeros });
  });
  it("is still refused with half of it covered", () => {
    const image = drawn(2560, 1440, counts, {}, 1);
    for (let y = 0; y < 1440; y++) image.data.fill(8, (y * 2560 + 330) * 4, (y * 2560 + 900) * 4);
    expect(() => readCurrency(image)).toThrow(/layout/);
  });
  it("says where each cell is", () => {
    const row = readCurrency(drawn(2560, 1440, counts, {}, 1)).find((r) => r.slot === "81,90")!;
    expect([row.x, row.y, row.size]).toEqual([121, 283, 92]);
  });
  // Real captures of one stash, after and before the patch: private, never committed. WEALTH_FIXTURES as below.
  it.skipIf(!process.env.WEALTH_FIXTURES || !existsSync(`${process.env.WEALTH_FIXTURES}/wealth-patch101.bgra`)).each([["patch101", 1237, []], ["before101", 1265, ["450,0"]]])("reads the named slots of the real capture %s, and no wrong count once resized or darker", { timeout: 300_000 }, (name, width, unreadable) => {
    const prefix = `${process.env.WEALTH_FIXTURES}/wealth-${name}`;
    const expected = JSON.parse(readFileSync(`${prefix}-expected.json`, "utf8")).slots as Record<string, number>;
    const image: ImageData = { width, height: 1440, data: new Uint8Array(readFileSync(`${prefix}.bgra`)), game: { width: 2560, height: 1440 } };
    expect(Object.fromEntries(readCurrency(image).map((r) => [r.slot, r.count.kind === "exact" ? r.count.value : null]))).toEqual({ ...expected, ...Object.fromEntries(unreadable.map((slot) => [slot, null])) });
    for (const height of [1080, 1200, 1377, 1440, 2160, 2880]) for (const gain of [0.8, 1, 1.3]) {
      const other = resized(image, height);
      other.data = other.data.map((v, i) => (i % 4 === 3 ? v : Math.min(255, Math.round(v * gain))));
      const rows = readCurrency({ ...other, game: { width: Math.round((height * 16) / 9), height } });
      expect(rows.filter((r) => r.count.kind !== "unknown" && !(r.count.kind === "exact" && r.count.value === expected[r.slot]))).toEqual([]);
      expect(rows.filter((r) => r.count.kind === "exact").length).toBeGreaterThanOrEqual(20);
    }
  });
});

describe("Currency image reader", () => {
  it("rejects unknown dimensions and an obscured layout", () => {
    expect(() => readCurrency({ width: 866, height: 1014, data: new Uint8Array() })).toThrow(/dimensions/);
    expect(() => readCurrency({ width: 1920, height: 1080, data: new Uint8Array(1920*1080*4) })).toThrow(/layout/);
  });
  it.skipIf(!process.env.WEALTH_FIXTURES)("measures public reference images without interpreting rejected counters as zero", { timeout: 120_000 }, () => {
    expect(() => readCurrency({ width:1920, height:1080, data:new Uint8Array(readFileSync(`${process.env.WEALTH_FIXTURES}/wealth-non-currency.bgra`)) })).toThrow(/layout/);
    for (const [name, width, height] of [["currency",1920,1080],["currency_art_near_count",2560,1440],["currency_art_under_count",2560,1440],["1080_currency_text_large",1920,1080],["1080_currency_text_verylarge",1920,1080],["1440_currency_text_large",2560,1440],["1440_currency_text_verylarge",2560,1440]] as const) {
      const prefix = `${process.env.WEALTH_FIXTURES}/wealth-${name}`;
      const expected = JSON.parse(readFileSync(`${prefix}-expected.json`, "utf8")).slots as Record<string, number>;
      const result = readCurrency({ width, height, data: new Uint8Array(readFileSync(`${prefix}.bgra`)) });
      let errors = 0, accepted = 0;
      for (const slot of result) if (slot.count.kind === "exact") {
        accepted++;
        if (slot.count.value !== expected[slot.slot]) errors++;
      }
      console.info({ name, accepted, rejected: result.length-accepted, errors });
      expect(errors).toBe(0);
      expect(result.filter(s => s.count.kind === "exact" && s.count.value === 0).length).toBeGreaterThan(0);
      expect(accepted).toBeGreaterThan(8);
      // Resized, not a real capture at that height: no wrong count, and most of them read.
      if (height === 1440) for (const other of [1200, 1439, 2160]) {
        const rows = readCurrency(part(resized({ width, height, data: new Uint8Array(readFileSync(`${prefix}.bgra`)) }, other)));
        const exact = rows.filter((r) => r.count.kind === "exact");
        const wrong = rows.filter((r) => r.count.kind !== "unknown" && !(r.count.kind === "exact" && r.count.value === expected[r.slot]));
        console.info({ name, resizedTo: other, accepted: exact.length, rejected: rows.length - exact.length, errors: wrong.length });
        expect(wrong).toEqual([]);
        expect(exact.length).toBeGreaterThan(20);
      }
      if (name === "currency") {
        const masked = new Uint8Array(readFileSync(`${prefix}.bgra`));
        // Public fixture only: hide the first counter while leaving other slots readable.
        for (let y=150; y<178; y++) for (let x=35; x<95; x++) {
          const offset=(y*width+x)*4;
          masked[offset]=0; masked[offset+1]=0; masked[offset+2]=0;
        }
        const obscured = readCurrency({ width, height, data: masked });
        expect(obscured.find(s => s.slot === "0,0")!.count.kind).toBe("unknown");
      }
    }
  });
});
