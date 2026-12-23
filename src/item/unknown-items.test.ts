// A game patch comes before the data that describes it: what LazyPoe2 doesn't know yet must stay
// readable, never crash and never be described wrongly.
import { describe, expect, it } from "vitest";
import bundled from "../data/mod-data.json";
import boots from "./fixtures/rare-boots.txt?raw";
import { craftContext, craftMethods, methodStatus } from "./craft-catalogue";
import { canPriceCheck, gemQuery } from "./gem-trade";
import { marketName } from "./market";
import { parseItem } from "./parser";
import { currentModTiers, possibleMods, type ModData } from "./possible-mods";

const data = bundled as unknown as ModData;
const copy = (itemClass: string, rarity: string, name: string, ...sections: string[]) =>
  parseItem([`Item Class: ${itemClass}`, `Rarity: ${rarity}`, name, ...sections.flatMap((s) => ["--------", s])].join("\n"))!;

describe("things a patch added before the data knows them", () => {
  it("reads and searches a gem of an unknown name", () => {
    const gem = copy("Support Gems", "Gem", "Unknown Support Of Tomorrow", "Support\nCategory: Test");
    expect(gem.gem).toEqual({ kind: "support" });
    expect(canPriceCheck(gem)).toBe(true);
    expect((gemQuery(gem) as { query: { type: string } }).query.type).toBe("Unknown Support Of Tomorrow");
    const ctx = craftContext(gem, data);
    for (const method of craftMethods(data)) expect(() => methodStatus(method, ctx)).not.toThrow();
  });

  it("prices an unknown currency only under a name the exchange or the prices know", () => {
    const orb = copy("Stackable Currency", "Currency", "Orb of Tomorrow", "Stack Size: 1/10");
    expect(marketName(orb, data)).toBeUndefined();
    expect(marketName(orb, data, { "Orb of Tomorrow": 2 })).toBe("Orb of Tomorrow");
    expect(marketName(orb, { ...data, exchange: { ...data.exchange, "Orb of Tomorrow": "orb-of-tomorrow" } })).toBe("Orb of Tomorrow");
  });

  it("keeps an unknown modifier as written, and still reads the others", () => {
    const text = boots.replace(/\{ (Prefix|Suffix) Modifier "[^"]*"[^\n]*\n[^\n]+/, '{ Suffix Modifier "of Tomorrow" (Tier: 1) }\n7(5-9)% increased Tomorrow');
    const item = parseItem(text)!;
    const index = item.mods.findIndex((m) => m.name === "of Tomorrow");
    expect(item.mods[index]!.lines).toEqual(["7(5-9)% increased Tomorrow"]);
    const tiers = currentModTiers(item, data);
    expect(tiers[index] ?? []).toEqual([]);
    expect(tiers.filter((t) => t?.length).length).toBeGreaterThan(0);
    const ctx = craftContext(item, data);
    for (const method of craftMethods(data)) expect(() => methodStatus(method, ctx)).not.toThrow();
  });

  it("doesn't know the base: says so rather than guess", () => {
    const amulet = copy("Amulets", "Rare", "Doom Charm\nAmulet Of Tomorrow", "Item Level: 80");
    expect(possibleMods(amulet, data)).toBeUndefined();
    const ctx = craftContext(amulet, data);
    const exalted = craftMethods(data).find((m) => m.name === "Exalted Orb")!;
    expect(methodStatus(exalted, ctx)).toMatchObject({ state: "no", reason: "Unknown base type." });
  });

  it("lists an essence or an idol only the exchange names, without saying it isn't used on an item", () => {
    const exchange = { ...data.exchange, "Essence of Tomorrow": "e", "Tomorrow Essence": "f", "Tomorrow Idol": "i" };
    const methods = craftMethods({ ...data, exchange, generatedAt: "unknown-items" } as unknown as ModData);
    const of = (name: string) => methods.find((m) => m.name === name);
    for (const [name, family] of [["Essence of Tomorrow", "essences"], ["Tomorrow Essence", "essences"], ["Tomorrow Idol", "idols"]] as const) {
      expect(of(name)?.family).toBe(family);
      expect(of(name)?.engine).toMatchObject({ by: "none", why: expect.stringContaining("no verified rule") });
    }
    // Added by 1.0.1, and nothing says yet what it does.
    expect(of("Mark of Silas")).toMatchObject({ family: "other", engine: { by: "none", why: expect.stringContaining("no verified rule") } });
    // A map fragment, not an augment.
    expect(of("Idol of Estazunti")?.family).toBe("other");
  });
});
