// GGG's 1.0.1 notes: "Existing items can be updated by using a Divine Orb."
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import bundled from "../data/mod-data.json";
import { chanceText } from "./chances";
import { craftContext, craftMethods, methodStatus } from "./craft-catalogue";
import { atHighest } from "./craft-method-goal";
import { newSession, startCraft } from "./craft-simulation";
import { parseItem } from "./parser";
import { clearModCaches, currentModTiers, currentRanges, weightsDated, type ModData } from "./possible-mods";
import { tradeRows } from "./trade";

const real = bundled as unknown as ModData;
const TEXT = "% increased Fire Damage";
const data: ModData = { ...real, mods: real.mods.map((m) => (m.name === "Blistering" ? { ...m, text: `(19-23)${TEXT}`, was: `(18-22)${TEXT}` } : m)) };
const ring = (line: string) => parseItem(["Item Class: Rings", "Rarity: Rare", "Doom Loop", "Ruby Ring", "--------", "Item Level: 80", "--------", '{ Prefix Modifier "Blistering" (Tier: 4) — Damage, Elemental, Fire }', line].join("\n"))!;
beforeEach(clearModCaches);
afterEach(clearModCaches);

describe("a modifier whose range a patch changed", () => {
  it("keeps its tier, its value and its search with an old roll, however the copy shows the range", () => {
    for (const line of [`18(18-22)${TEXT}`, `18(19-23)${TEXT}`]) {
      const item = ring(line);
      expect(currentModTiers(item, data)[0]?.find((t) => t.name === "Blistering")).toMatchObject({ tier: 4, text: `(19-23)${TEXT}` });
      expect(tradeRows(item, data).rows.find((r) => r.key === "m0l0")).toMatchObject({ value: 18, tier: 4 });
      expect(currentRanges(item, data)).toEqual([[`18(19-23)${TEXT}`]]);
    }
  });
  it("trusts a range the data doesn't know: the game may be newer", () => {
    expect(currentRanges(ring(`25(25-30)${TEXT}`), data)).toEqual([[`25(25-30)${TEXT}`]]);
  });
  it("rerolls in the new range with a Divine Orb, and says so", () => {
    const item = ring(`22(18-22)${TEXT}`);
    expect(atHighest(item.mods[0]!.lines)).toBe(true);
    expect(atHighest(currentRanges(item, data)[0]!)).toBe(false);
    const ctx = craftContext(item, data);
    const divine = craftMethods(data).find((m) => m.name === "Divine Orb")!;
    const stage = startCraft(divine, methodStatus(divine, ctx), ctx, newSession(item).start);
    const end = stage.type === "confirm" ? stage.next() : stage;
    if (end.type !== "done") throw new Error(end.type);
    expect(end.state.item.mods[0]!.lines).toEqual([`(19-23)${TEXT}`]);
    expect(end.state.notes.join()).toContain("A patch changed the range");
  });
});

it("shows chances as approximate while poe2db's weights are older than the patch", () => {
  const page = real.weights!.bases["Ruby Ring"]!;
  const dated = { ...real, weights: { ...real.weights!, dated: [page] } };
  expect(weightsDated("Ruby Ring", dated)).toBe(true);
  expect(weightsDated("Ruby Ring", { ...real, weights: { ...real.weights!, dated: [] } })).toBe(false);
  expect(chanceText({ chance: 0.05 }, true)).toBe("≈ 5.0 %");
  expect(chanceText({ chance: 0.05, partial: true }, true)).toBe("≥ 5.0 %");
  expect(chanceText({}, true)).toBe("?");
});
