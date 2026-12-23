// Patch 1.0.1 in the bundled data: GGG's notes (pathofexile2.com/community/post/24252) and poe2db's pages.
import { describe, expect, it } from "vitest";
import bundled from "../data/mod-data.json";
import { isNewer } from "../mod-data";
import { craftContext, craftMethods, methodStatus, methodTargets, anvilRecipes } from "./craft-catalogue";
import { parseItem } from "./parser";
import { resolveFrench } from "./french";
import { bloodforgedMods, currentModTiers, possibleMods, weightOf, weightsDated, type ModData } from "./possible-mods";
import { utilityData } from "./utility-crafting";

const data = bundled as unknown as ModData;
/** While scripts/patch-1.0.1.json is laid over an older RePoE. The daily data update runs these tests: once RePoE
 *  has the patch, its own ids, weights and values decide. */
const overlaid = data.source !== "RePoE PoE2";
const copy = (itemClass: string, rarity: string, name: string, ...sections: string[]) =>
  parseItem([`Item Class: ${itemClass}`, `Rarity: ${rarity}`, name, ...sections.flatMap((s) => ["--------", s])].join("\n"))!;
const rare = (itemClass: string, base: string, ...mods: string[]) => copy(itemClass, "Rare", `Doom Test\n${base}`, "Item Level: 82", ...(mods.length ? [mods.join("\n")] : []));
const byId = (id: string) => data.mods.find((m) => m.id === id)!;

describe("rings and amulets", () => {
  const DAMAGE = { 1: ["(12-14)", "(8-12)"], 2: ["(15-18)", "(13-17)"], 3: ["(19-23)", "(18-22)"], 4: ["(24-28)", "(23-28)"] } as const;
  it("have GGG's new ranges, with the old ones remembered", () => {
    for (const kind of ["Fire", "Cold", "Lightning", "Chaos"])
      for (const [tier, [now, was]] of Object.entries(DAMAGE))
        expect(byId(`${kind}DamagePercent${tier}`)).toMatchObject({ text: `${now}% increased ${kind} Damage`, was: `${was}% increased ${kind} Damage` });
    expect([1, 2, 3, 4, 5, 6].map((n) => byId(`SpellDamage${n}`).text.split("%")[0])).toEqual(["(14-18)", "(19-23)", "(24-28)", "(29-34)", "(35-41)", "(42-48)"]);
  });
  it("find the tier of a value below today's range", () => {
    const ring = rare("Rings", "Ruby Ring", '{ Prefix Modifier "Searing" (Tier: 6) — Damage, Elemental, Fire }', "9(8-12)% increased Fire Damage");
    expect(currentModTiers(ring, data)[0]!.find((t) => t.name === "Searing")).toMatchObject({ text: "(12-14)% increased Fire Damage" });
  });
  it.runIf(overlaid)("use the weights GGG announced, shown as approximate", () => {
    const weight = (base: string, id: string) => weightOf(base, data)(byId(id));
    expect([weight("Ruby Ring", "FireDamagePercent1"), weight("Ruby Ring", "ChaosDamagePercent4")]).toEqual([750, 750]);
    const regen = data.mods.filter((m) => m.groups.includes("LifeRegeneration") && m.spawn.some(([tag, w]) => tag === "ring" && w));
    expect(regen.length).toBeGreaterThan(3);
    for (const m of regen) expect([weightOf("Ruby Ring", data)(m), weightOf("Crimson Amulet", data)(m), weightOf("Rawhide Belt", data)(m)]).toEqual([800, 800, 1000]);
    expect([weightsDated("Ruby Ring", data), weightsDated("Crimson Amulet", data), weightsDated("Rawhide Belt", data)]).toEqual([true, true, false]);
  });
});

it("knows the Enriched amulets, in the three languages", () => {
  for (const [name, fr, es] of [["Enriched Crimson Amulet", "Amulette pourpre enrichie", "Amuleto carmesí enriquecido"], ["Enriched Bloodstone Amulet", "Amulette de pierre de sang enrichie", "Amuleto de piedra de sangre enriquecido"]] as const) {
    expect(possibleMods(rare("Amulets", name), data)?.prefixes.length).toBe(possibleMods(rare("Amulets", "Crimson Amulet"), data)?.prefixes.length);
    expect(data.fr!.bases[fr]).toBe(name);
    expect(data.es!.bases[es]).toBe(name);
  }
  const french = parseItem(["Classe d'objet: Amulettes", "Rareté: Rare", "Charme funeste", "Amulette pourpre enrichie", "--------", "Niveau de l'objet: 82"].join("\n"))!;
  expect(resolveFrench(french, data).baseType).toBe("Enriched Crimson Amulet");
});

describe("the new essences", () => {
  const method = (name: string) => craftMethods(data).find((m) => m.name === name)!;
  const damage = '{ Prefix Modifier "Glinting" (Tier: 9) — Damage, Physical, Attack }\nAdds 1 to 4 Physical Damage';
  const sword = () => rare("One Hand Swords", "Shortsword", damage);
  it("add their suffix to the weapons they name only", () => {
    expect(methodTargets(method("Bloodbound Essence")).map((t) => t.side)).toEqual(["suffix"]);
    expect(methodTargets(method("Essence of the Sanguar")).map((t) => t.side)).toEqual(["suffix"]);
    const wand = rare("Wands", "Withered Wand", '{ Suffix Modifier "of the Pupil" (Tier: 8) — Attribute }\n+7(5-8) to Intelligence');
    expect(methodStatus(method("Bloodbound Essence"), craftContext(sword(), data)).state).toBe("yes");
    expect(methodStatus(method("Essence of the Sanguar"), craftContext(wand, data)).state).toBe("yes");
    expect(methodStatus(method("Bloodbound Essence"), craftContext(wand, data))).toMatchObject({ state: "no", reason: expect.any(String) });
    expect(methodStatus(method("Essence of the Sanguar"), craftContext(sword(), data))).toMatchObject({ state: "no", reason: expect.any(String) });
  });
  it("say what isn't used on an item", () => expect(method("Mark of Silas")).toMatchObject({ family: "other", effect: expect.stringContaining("Castle") }));
});

it("the Bat Idol goes into boots and sceptres", () => {
  const bat = utilityData.augments.find((a) => a.name === "Bat Idol")!;
  expect(bat.effects.map((e) => `${e.bonded ? "bonded " : ""}${e.text.split(":")[0]}`)).toEqual(["Boots", "Sceptres", "bonded Boots", "bonded Sceptres"]);
  // Words separated by a line break on the page aren't stuck together.
  expect(utilityData.augments.flatMap((a) => a.effects).filter((e) => /your[a-z]*maximum|'ve[A-Z]/.test(e.text))).toEqual([]);
});

it("sceptres can roll the two Puppet Master suffixes", () => {
  const family = possibleMods(rare("Sceptres", "Rattling Sceptre"), data)!.suffixes.find((f) => f.type === "MinionGainPuppetMasterOnCommand")!;
  expect(family.allTiers.map((t) => [t.name, t.level])).toEqual([["of the Master", 75], ["of Manipulation", 55]]);
});

it.runIf(overlaid)("a Bloodvial of Eldra has modifiers for shields, bucklers and foci", () => {
  const marks = (itemClass: string, base: string) => bloodforgedMods(rare(itemClass, base), data)!.suffixes.map((f) => f.type).sort();
  const all = ["AdditionalTotems", "CooldownRecovery", "EnemyCriticalMultiplier", "MaximumBlockChance"];
  const first = (itemClass: string) => Object.entries(data.bases).find(([, b]) => b.itemClass === itemClass)![0];
  for (const c of [["Bucklers", "Buckler"], ["Shields", "TowerShield"], ["Shields", "Targe"], ["Shields", "CrestShield"]] as const) expect(marks(c[0], first(c[1]))).toEqual(all);
  expect(marks("Foci", first("Focus"))).toEqual(all.slice(0, 3));
  expect(marks("Sceptres", "Rattling Sceptre")).toEqual(["AlliesGainRage", "PuppeteerEffect"]);
});

it.runIf(overlaid)("Prospero's Coins: the two effects named twice in the notes stay apart, and an old coin keeps its values", () => {
  expect(byId("AssassinCoinWeaponMasteryConsideration1").text).toBe("+(13-15)% to Block chance");
  expect(byId("AssassinCoinWeaponMasteryConsideration2").text).toBe("(8-12)% increased Spirit");
  expect(byId("AssassinCoinGraspOfTheVoid1").text).toBe("(50-60)% increased damage with Shades");
  expect(byId("AssassinCoinGraspOfTheVoid2").text).toBe("(25-30)% increased Cooldown Recovery Rate");
  expect(byId("AssassinCoinHulkingForm1").text).toBe("Hulking Form");
  // GGG's notes, where poe2db says 12% and (25-35)%.
  expect(byId("AssassinCoinRupturetheSoul1").text).toContain("have a 10% chance to explode");
  expect(byId("AssassinCoinLucidDreaming1").text).toBe("Remnants you create have (30-35)% increased effect");
});

describe("Runeforging", () => {
  const of = (unique: string) => anvilRecipes().filter((r) => r.inputUnique === unique).map((r) => `${r.input} > ${r.output}`);
  it("has the eight new uniques, and Pragmatism's level 65 base", () => {
    expect(of("Redbeak")).toEqual(["Shortsword > Runeforged Shortsword"]);
    expect(of("Bluetongue")).toEqual(["Shortsword > Runeforged Shortsword"]);
    expect(of("Greentusk")).toEqual(["Sanctuary Sword > Runeforged Sanctuary Sword"]);
    expect(of("Edge of Confluence")).toEqual(["Arced Blade > Runeforged Arced Blade"]);
    expect(of("Winter's Bite")).toEqual(["Glass Shank > Runeforged Glass Shank"]);
    expect(of("Seske's Spoon")).toEqual(["Crone Knife > Runeforged Crone Knife"]);
    expect(of("Viper's Pledge")).toEqual(["Bloodletting Dagger > Runeforged Bloodletting Dagger"]);
    expect(of("Ancestral Arbalest")).toEqual(["Piercing Crossbow > Runeforged Piercing Crossbow"]);
    expect(of("Pragmatism")).toEqual(["Maji Platemail > Runemastered Maji Platemail"]);
    expect(data.bases["Runemastered Maji Platemail"]).toMatchObject({ level: 65, props: { armour: 232, evasion: 211 } });
  });
  it("every recipe but the known exceptions starts from the base it is named after, and makes a known base", () => {
    const plain = anvilRecipes().filter((r) => !r.inputUnique && !r.oreInput);
    expect(plain.filter((r) => r.output.replace(/^Rune(forged|mastered) /, "") !== r.input).length).toBeLessThan(10);
    expect(anvilRecipes().filter((r) => r.inputUnique && !r.oreInput && !data.bases[r.output]).map((r) => r.output)).toEqual([]);
  });
  it("Exquisite Vest: 340 Evasion and no more Energy Shield", () => expect(data.bases["Runeforged Exquisite Vest"]!.props).toEqual({ evasion: 340 }));
  it.runIf(overlaid)("doesn't choose between the two damages of a Runeforged Shortsword", () => expect(data.bases["Runeforged Shortsword"]!.props).toEqual({ attacksPerSecond: 1.55 }));
});

it("data built later from an older game version doesn't replace this one", () => {
  const now = { version: "1.0.1", generatedAt: "2026-12-24T00:00:00Z" };
  expect(isNewer({ version: "1.0.0.5.3", generatedAt: "2026-12-25T06:17:00Z" }, now)).toBe(false);
  expect(isNewer({ version: "1.0.1", generatedAt: "2026-12-25T06:17:00Z" }, now)).toBe(true);
  expect(isNewer({ version: "1.0.1.1", generatedAt: "2026-12-23T00:00:00Z" }, now)).toBe(true);
  expect(isNewer({ version: "1.0.1", generatedAt: "2026-12-23T00:00:00Z" }, now)).toBe(false);
});
