import { expect, it, vi } from "vitest";
import type { Count } from "./count";
import type { PlacedSlot } from "./reader";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.stubGlobal("window", { addEventListener: vi.fn() });
const { shortPrice, stashLabels } = await import("./stash-labels");

const quote = { values: { "Chaos Orb": 0.05, "Exalted Orb": 0.01, "Divine Orb": 1 }, units: { exalted: 0.01, divine: 1 } };
const stash = { width: 936, height: 1080, x: 100, y: 10, game: { width: 2560, height: 1440 } };
const slot = (name: string, count: Count, x: number): PlacedSlot => ({ slot: `${x},0`, name, count, frameScore: 1, x, y: 200, size: 92 });

it("writes each stack's price inside its own cell, on screen", () => {
  const { labels, total, unreadable, unpriced } = stashLabels([
    slot("Chaos Orb", { kind: "exact", value: 10 }, 40),
    slot("Divine Orb", { kind: "exact", value: 3 }, 121),
    slot("Exalted Orb", { kind: "exact", value: 0 }, 202),
    slot("Exalted Orb", { kind: "unknown" }, 283),
    slot("Mirror of Kalandra", { kind: "exact", value: 1 }, 364),
    slot("Exalted Orb", { kind: "approximate", lower: 21600, upperExclusive: 21700 }, 445),
  ], stash, quote, ["exalted", "divine"], true);
  // An empty slot has no label; what isn't known is said, and stays out of the total.
  expect(labels.map((l) => l.text)).toEqual(["50 ex", "3 div", "?", "–", "216 div+"]);
  expect(labels.map((l) => !!l.best)).toEqual([false, false, false, false, true]);
  expect(labels.map((l) => l.muted)).toEqual([false, false, true, true, false]);
  expect([unreadable, unpriced]).toEqual([1, 1]);
  expect(total).toBeCloseTo(219.5);
  expect(labels[1]).toMatchObject({ x: 228, y: 217, height: 78, cell: 78 });
});

it("keeps to one of the chosen units", () => {
  expect(shortPrice(0.5, ["exalted", "divine"], quote.units)).toBe("50 ex");
  expect(shortPrice(2, ["exalted", "divine"], quote.units)).toBe("2 div");
  expect(shortPrice(2, ["exalted"], quote.units)).toBe("200 ex");
  expect(shortPrice(2, ["chaos"], quote.units)).toBe("");
});
