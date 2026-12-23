import { describe, expect, it } from "vitest";
import modData from "../data/mod-data.json";
import runeforging from "../data/runeforging.json";
import rareGloves from "./fixtures/rare-gloves.txt?raw";
import magicSword from "./fixtures/magic-sword.txt?raw";
import normalFlask from "./fixtures/normal-flask.txt?raw";
import normalRelic from "./fixtures/normal-relic.txt?raw";
import uniqueBelt from "./fixtures/unique-belt.txt?raw";
import { anvilRecipes, CATALOGUE, CRAFT_FAMILIES, craftContext, craftMethods, methodOmens, methodStatus, methodTargets, omenTargets, searchMethods } from "./craft-catalogue";
import { CURRENCIES, LEGACY_OMENS, omensFor, REFORGE_MATERIALS } from "./currency";
import { parseItem } from "./parser";
import type { ModData } from "./possible-mods";
import { SPECIALISED_CURRENCIES } from "./specialised-crafting";
import { thaumaturgicFluxes, utilityData } from "./utility-crafting";

const data = modData as unknown as ModData;
const methods = craftMethods(data);
const byName = new Map(methods.map((m) => [m.name, m]));
const method = (name: string) => byName.get(name)!;
const status = (name: string, text: string, omens: string[] = []) => methodStatus(method(name), craftContext(parseItem(text)!, data, omens));

it("only offers a gem what works on gems", () => {
  const gem = craftContext(parseItem("Item Class: Skill Gems\nRarity: Gem\nRepulsion\n--------\nLevel: 13\nQuality: +5%\n--------\nSockets: G G G")!, data);
  const works = methods.filter((m) => ["yes", "maybe"].includes(methodStatus(m, gem).state));
  expect(new Set(works.map((m) => m.family))).toEqual(new Set(["gems", "special"]));
  expect(methodStatus(method("Vaal Orb"), gem)).toMatchObject({ state: "info" });
});

describe("every crafting method can be reached", () => {
  it("lists the 684 entries of the 15 economy catalogues", () => {
    const listed = CATALOGUE.entries.filter((e) => e.category);
    expect(listed).toHaveLength(684);
    expect(new Set(listed.map((e) => e.category)).size).toBe(15);
    expect(listed.filter((e) => !byName.has(e.name)).map((e) => e.name)).toEqual([]);
  });
  it("lists every crafting name the app's data and rules hold", () => {
    const names = [
      ...data.essences.map((e) => e.name),
      ...Object.keys(data.omens),
      ...utilityData.augments.map((a) => a.name),
      ...utilityData.catalysts.map((c) => c.name),
      ...SPECIALISED_CURRENCIES,
      ...thaumaturgicFluxes,
      ...Object.values(REFORGE_MATERIALS).flatMap((grades) => Object.values(grades).flat()),
      ...runeforging.recipes.flatMap((r) => r.materials.map((m) => m.name)),
      ...CURRENCIES.filter((c) => !["essence", "alloy", "emotion", "desecrate", "reforge"].includes(c.id)).map((c) => c.name),
      // Waystones are items to craft, not something used to craft.
      ...Object.keys(data.exchange!).filter((n) => !/^Waystone \(Tier \d+\)$/.test(n)),
    ];
    expect([...new Set(names)].filter((n) => !byName.has(n))).toEqual([]);
  });
  it("lists each once, in a family that is shown, and finds each by its name", () => {
    expect(byName.size).toBe(methods.length);
    const families = new Set<string>(CRAFT_FAMILIES.map((f) => f.id));
    expect(methods.filter((m) => !families.has(m.family))).toEqual([]);
    expect(CRAFT_FAMILIES.filter((f) => f.id !== "new" && !methods.some((m) => m.family === f.id))).toEqual([]);
    expect(methods.filter((m) => !searchMethods(methods, m.name).includes(m)).map((m) => m.name)).toEqual([]);
  });
  it("only offers the bones the game has", () => {
    expect(methods.filter((m) => m.family === "desecration").map((m) => m.name).sort()).toEqual([
      "Altered Collarbone", "Ancient Collarbone", "Ancient Jawbone", "Ancient Rib", "Gnawed Collarbone", "Gnawed Jawbone", "Gnawed Rib",
      "Preserved Collarbone", "Preserved Cranium", "Preserved Jawbone", "Preserved Rib", "Preserved Vertebrae",
    ]);
  });
  it("never offers what GGG removed as a current method", () => {
    const removed = methods.filter((m) => m.family === "removed");
    expect(removed.map((m) => m.name).sort()).toEqual([...LEGACY_OMENS, "Omen of Recombination"].sort());
    for (const m of removed) expect(methodStatus(m, craftContext(parseItem(rareGloves)!, data)).state).toBe("info");
    for (const m of methods) expect(methodOmens(m).filter((o) => LEGACY_OMENS.has(o.name))).toEqual([]);
  });
  it("says what every entry does or why it isn't simulated", () => {
    const silent = methods.filter((m) => m.engine.by === "none" && !m.engine.why);
    expect(silent).toEqual([]);
    expect(anvilRecipes()).toHaveLength(760);
  });
});

describe("whether a method works on the item", () => {
  it("gives a reason each time it doesn't, on every kind of item", () => {
    for (const text of [rareGloves, magicSword, normalFlask, normalRelic, uniqueBelt]) {
      const ctx = craftContext(parseItem(text)!, data);
      expect(methods.filter((m) => { const s = methodStatus(m, ctx); return (s.state === "no" || s.state === "info") && !s.reason; }).map((m) => m.name)).toEqual([]);
    }
  });
  it("agrees with the crafting rules", () => {
    expect(status("Chaos Orb", rareGloves).state).toBe("yes");
    expect(status("Exalted Orb", rareGloves).reason).toMatch(/^No free affix/);
    expect(status("Greater Essence of the Body", rareGloves).reason).toMatch(/Needs a Magic item|no modifier for this item type/);
    expect(status("Preserved Rib", rareGloves).state).toBe("yes");
    expect(status("Preserved Jawbone", rareGloves).reason).toBe("This bone is for another item type.");
    expect(status("Scarlet Hide", rareGloves).state).toBe("yes");
    expect(status("Crimson Iron", rareGloves).reason).toBe("This material is for another item type.");
    expect(status("Orb of Transmutation", normalRelic).reason).toBe("Crafting isn't shown for relics.");
    expect(status("Chaos Orb", rareGloves + "\n--------\nCorrupted").reason).toMatch(/Corrupted/);
  });
  it("lists for each omen the methods it changes, and the reverse", () => {
    for (const m of methods.filter((x) => x.engine.by === "omen")) {
      const targets = omenTargets(m, data);
      expect(targets.length).toBeGreaterThan(0);
      // The lords' omens depend on the item type: checked without one.
      for (const target of targets) expect(methodOmens(target).map((o) => o.name)).toContain(m.name);
    }
    expect(omensFor("chaos").length).toBe(3);
    expect(status("Omen of Whittling", rareGloves).state).toBe("yes");
    expect(status("Omen of Dextral Exaltation", rareGloves).state).toBe("no");
  });
  it("finds methods by what they give, not only by name", () => {
    expect(searchMethods(methods, "maximum life essence").length).toBeGreaterThan(2);
    expect(methodTargets(method("Crimson Iron"))[0].text).toBe("Weapons and quivers");
  });
});
