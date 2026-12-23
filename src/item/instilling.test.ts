import { describe, expect, it } from "vitest";
import raw from "../data/instilling.json";
import { modData, readItem } from "../mod-data";
import distorted from "./fixtures/distorted-amulet.txt?raw";
import rareGloves from "./fixtures/rare-gloves.txt?raw";
import { TRADE_DATA } from "./advanced-trade";
import { craftContext, craftMethods, INSTILLING, methodStatus, searchMethods } from "./craft-catalogue";
import { INSTIL_REPLACES, newSession, startCraft, type CraftState } from "./craft-simulation";
import {
  emotionMaterials, INSTIL_PASSIVES, instilledLimit, instilledOn, INSTILLING_EMOTIONS, INSTILLING_SOURCE, isRavenTouched, localInstilled, otherOrders, readInstilled, searchPassives, withEmotions,
} from "./instilling";
import { openCraft, packCraft } from "./saved-work";

const passive = (name: string) => INSTIL_PASSIVES.find((p) => p.name === name)!;
const amulet = (more = "", rarity = "Rare\nTest Charm") =>
  `Item Class: Amulets\nRarity: ${rarity}\nGold Amulet\n--------\nItem Level: 75\n--------\n${more}{ Prefix Modifier "Virile" (Tier: 3) — Life }\n+92(85-99) to maximum Life`;
const method = craftMethods(modData).find((m) => m.name === INSTILLING)!;
const statusOf = (copy: string, name = INSTILLING) => methodStatus(craftMethods(modData).find((m) => m.name === name)!, craftContext(readItem(copy)!, modData));
function open(state: CraftState) {
  const ctx = craftContext(state.item, modData, [], state.assumptions);
  const stage = startCraft(method, methodStatus(method, ctx), ctx, state);
  if (stage.type !== "instil") throw new Error(stage.type);
  return stage;
}
function instil(state: CraftState, name: string) {
  const end = open(state).next(passive(name));
  if (end.type !== "done") throw new Error(end.type);
  return end;
}
const start = (copy: string) => newSession(readItem(copy)!).start;

describe("the recipes", () => {
  it("are the 963 passives of GGG's tree, and every one the trade site lists as instilled", () => {
    const listed = TRADE_DATA.stats.filter(([id, , groups]) => id.startsWith("stat_2954116742|") && groups.some((g) => TRADE_DATA.statGroups[g]!.id === "enchant"));
    const ours = new Map(INSTIL_PASSIVES.map((p) => [p.skill, `Allocates ${p.name}`]));
    const site = new Map(listed.map(([id, text]) => [Number(id.split("|")[1]), text]));
    expect([...site].filter(([skill, text]) => ours.get(skill) !== text)).toEqual([]);
    // Added by patch 1.0.1: the trade site lists them later than the tree.
    expect([...ours.values()].filter((text) => ![...site.values()].includes(text) && !/Infinite Incantation|Harmony of Elements|Prospero's Pact/.test(text))).toEqual([]);
    expect(INSTIL_PASSIVES).toHaveLength(963);
    expect(INSTILLING_SOURCE).toMatchObject({ version: "1.0.1", commit: expect.stringMatching(/^[0-9a-f]{40}$/), date: expect.stringMatching(/^\d{4}-\d\d-\d\d$/) });
  });
  it("each have an effect and three known emotions, in an order no other passive has", () => {
    expect(INSTIL_PASSIVES.filter((p) => !p.effect.trim() || /[[\]|]/.test(p.effect)).map((p) => p.name)).toEqual([]);
    expect(INSTIL_PASSIVES.filter((p) => p.emotions.length !== 3 || p.emotions.some((e) => !e)).map((p) => p.name)).toEqual([]);
    expect(new Set(INSTIL_PASSIVES.map((p) => p.emotions.join())).size).toBe(963);
    expect(INSTIL_PASSIVES.filter((p) => withEmotions(p.emotions).length !== 1).map((p) => p.name)).toEqual([]);
  });
  it("only use emotions the game says instil amulets, and all of them", () => {
    const said = craftMethods(modData).filter((m) => /Instil Amulets/.test(m.directions ?? "")).map((m) => m.name);
    expect([...INSTILLING_EMOTIONS].sort()).toEqual(said.sort());
    expect(new Set(INSTIL_PASSIVES.flatMap((p) => p.emotions))).toEqual(new Set(INSTILLING_EMOTIONS));
  });
  it("follow patch 1.0.1: new passives, and the changed effects", () => {
    expect(passive("Infinite Incantation")).toMatchObject({ emotions: ["Liquid Despair", "Diluted Liquid Ire", "Diluted Liquid Guilt"], effect: "6% increased Cast Speed per Spell Echoed Recently, up to 30%" });
    expect(passive("Harmony of Elements").emotions).toEqual(["Liquid Despair", "Diluted Liquid Guilt", "Liquid Paranoia"]);
    expect(passive("Explosives Expert").effect).toBe("15% reduced Trap Detonation Time\n40% increased Critical Damage Bonus with Traps");
    expect(passive("Potent Incantation").effect).toBe("25% increased Spell Damage\n25% increased Mana Cost Efficiency while on Low Mana");
    expect(passive("Adaptive Skin").effect).toMatch(/^\+2% /);
    expect(passive("Burnout").effect).toContain("+1 to Level of all Fire Skills");
    expect(passive("Firestarter").effect).toContain("-15% to Fire Resistance");
    for (const [name, kind] of [["Flamewalker", "Fire"], ["Frostwalker", "Cold"], ["Stormwalker", "Lightning"]] as const)
      expect(passive(name).effect).toContain(`5% reduced Movement Speed Penalty from using ${kind} Skills while moving`);
  });
  it("stay small", () => expect(JSON.stringify(raw).length).toBeLessThan(200_000));
});

describe("finding a passive", () => {
  it("by name, by effect, in the three languages, names first", () => {
    expect(searchPassives(INSTIL_PASSIVES, "cataclysm")[0]).toMatchObject({ name: "Cataclysm", emotions: ["Liquid Envy", "Concentrated Liquid Suffering", "Concentrated Liquid Isolation"] });
    expect(searchPassives(INSTIL_PASSIVES, "secours auxiliaire").map((p) => p.name)).toEqual(["Succour"]);
    expect(searchPassives(INSTIL_PASSIVES, "socorro").map((p) => p.name)).toEqual(["Succour"]);
    expect(searchPassives(INSTIL_PASSIVES, "aftershock molten").map((p) => p.name)).toContain("Cataclysm");
    expect(searchPassives(INSTIL_PASSIVES, "zzzz")).toEqual([]);
    expect(searchPassives(INSTIL_PASSIVES, "devastation").filter((p) => p.name === "Devastation")).toHaveLength(2);
    // The method answers the passive's name too.
    expect(searchMethods(craftMethods(modData), "Cataclysm").map((m) => m.name)).toContain(INSTILLING);
  });
  it("by emotions: the order counts", () => {
    const { emotions } = passive("Cataclysm");
    expect(withEmotions(emotions).map((p) => p.name)).toEqual(["Cataclysm"]);
    expect(withEmotions(emotions.slice(0, 1)).every((p) => p.emotions[0] === "Liquid Envy")).toBe(true);
    const reversed = [...emotions].reverse();
    expect(withEmotions(reversed).map((p) => p.name)).not.toContain("Cataclysm");
    expect(otherOrders(reversed).map((p) => p.name)).toContain("Cataclysm");
    expect(withEmotions(["Liquid Unknown"])).toEqual([]);
    expect(otherOrders(["Liquid Unknown", "x", "y"])).toEqual([]);
  });
});

describe("reading an instilled passive", () => {
  it("from the item's enchantment, whatever its language or apostrophe", () => {
    expect(instilledOn(readItem(amulet("Allocates Succour (enchant)\n--------\n"))!)).toMatchObject([{ index: 0, name: "Succour", passives: [{ name: "Succour" }] }]);
    expect(readInstilled("Attribue Secours auxiliaire")!.passives.map((p) => p.name)).toEqual(["Succour"]);
    expect(readInstilled("Asigna Socorro")!.passives.map((p) => p.name)).toEqual(["Succour"]);
    expect(readInstilled("Allocates Zarokh’s Gift")!.passives.map((p) => p.name)).toEqual(["Zarokh's Gift"]);
    expect(localInstilled("Allocates Succour", "fr")).toBe("Attribue Secours auxiliaire");
    expect(readInstilled("+10 to Strength")).toBeUndefined();
  });
  it("tells homonyms and names it doesn't know, without failing", () => {
    expect(readInstilled("Allocates Strike True")!.passives).toHaveLength(2);
    expect(readInstilled("Allocates Something New")).toEqual({ name: "Something New", passives: [] });
    expect(localInstilled("Allocates Something New", "fr")).toBeUndefined();
  });
  it("leaves the passives a Distorted Amulet allocates by itself", () => {
    const item = readItem(distorted)!;
    expect(instilledOn(item)).toEqual([]);
    const { state } = instil(newSession(item).start, "Cataclysm");
    expect(state.item.allocations).toEqual(item.allocations);
    expect(state.item.enchants).toEqual(["Allocates Cataclysm"]);
  });
});

describe("the simulated step", () => {
  it("adds the passive for its three emotions, and nothing else", () => {
    const before = start(amulet());
    const { state, materials, log } = instil(before, "Cataclysm");
    expect(state).toEqual({ ...before, item: { ...before.item, enchants: ["Allocates Cataclysm"] } });
    expect(materials).toEqual([{ name: "Liquid Envy", count: 1 }, { name: "Concentrated Liquid Suffering", count: 1 }, { name: "Concentrated Liquid Isolation", count: 1 }]);
    expect(log[log.length - 1]!.vars).toEqual({ first: "Liquid Envy", second: "Concentrated Liquid Suffering", third: "Concentrated Liquid Isolation" });
    const twice = INSTIL_PASSIVES.find((p) => new Set(p.emotions).size === 2)!;
    expect(emotionMaterials(twice).map((m) => m.count).sort()).toEqual([1, 2]);
  });
  it("every passive can be instilled", () => {
    const stage = open(start(amulet()));
    expect(INSTIL_PASSIVES.filter((p) => stage.next(p).type !== "done").map((p) => p.name)).toEqual([]);
  });
  it("replaces the one there, even unknown, and says it is a deduction", () => {
    for (const name of ["Succour", "Something New"]) {
      const { state, log } = instil(start(amulet(`Allocates ${name} (enchant)\n--------\n`)), "Cataclysm");
      expect(state.item.enchants).toEqual(["Allocates Cataclysm"]);
      expect(state.notes).toEqual([INSTIL_REPLACES]);
      expect(log[0]).toMatchObject({ mod: `Allocates ${name}` });
    }
    expect(open(start(amulet("Allocates Succour (enchant)\n--------\n"))).next(passive("Succour")).type).toBe("blocked");
  });
  it("is refused on a Corrupted amulet, instilled or not, with the reason", () => {
    for (const before of ["", "Allocates Succour (enchant)\n--------\n"]) {
      expect(statusOf(amulet(before)).state).toBe("yes");
      const state = start(`${amulet(before)}\n--------\nCorrupted`);
      const ctx = craftContext(state.item, modData);
      const status = methodStatus(method, ctx);
      expect(status).toEqual({ state: "no", reason: expect.stringContaining("A Corrupted amulet can't be instilled") });
      expect(startCraft(method, status, ctx, state)).toEqual({ type: "blocked", reason: status.reason });
    }
  });
  it("is refused on a Mirrored or Sanctified amulet, copied, made in the simulation or saved, without calling it official", () => {
    const refusal = "A Mirrored or Sanctified amulet can't be instilled, according to a recent player guide. LazyPoe2 found no official text stating it.";
    const refused = (state: CraftState) => {
      const ctx = craftContext(state.item, modData);
      const status = methodStatus(method, ctx);
      expect(status).toEqual({ state: "no", reason: refusal });
      expect(startCraft(method, status, ctx, state)).toEqual({ type: "blocked", reason: refusal });
    };
    for (const state of ["Mirrored", "Sanctified"])
      for (const before of ["", "Allocates Succour (enchant)\n--------\n"]) {
        const copy = `${amulet(before)}\n--------\n${state}`;
        refused(start(copy));
        // Saved with Instilling open, then opened again: its enchantments stay, a new one is refused.
        const saved = JSON.parse(JSON.stringify(packCraft(newSession(readItem(copy)!), { method: INSTILLING, omens: [], marks: [] })));
        const opened = openCraft(saved, 1, modData)!.session.start;
        expect(opened.item.enchants).toHaveLength(before ? 1 : 0);
        refused(opened);
        // By an emotion alone: the same reason.
        expect(statusOf(copy, "Liquid Envy")).toMatchObject({ state: "no", reason: refusal });
      }
    const instilled = instil(start(amulet()), "Cataclysm").state;
    refused({ ...instilled, item: { ...instilled.item, sanctified: true } });
    // Corrupted too: the reason more guides give.
    expect(statusOf(`${amulet()}\n--------\nCorrupted\n--------\nMirrored`).reason).toContain("A Corrupted amulet");
  });
  it("other enchantments stay, and an item that can have more keeps its passives until it is full", () => {
    const item = { ...readItem(amulet())!, enchants: ["(10-15)% increased Rarity of Items found"] };
    item.mods = [{ kind: "unique", tags: [], lines: ["Can have 3 additional Instilled Modifiers"] }];
    expect(instilledLimit(item)).toBe(4);
    let state = newSession(item).start;
    for (const name of ["Cataclysm", "Succour", "Abasement", "Acceleration"]) state = instil(state, name).state;
    expect(state.item.enchants).toHaveLength(5);
    expect(state.notes).toEqual([]);
    const which = open(state).next(passive("Adaptive Skin"));
    if (which.type !== "text") throw new Error(which.type);
    expect(which.options).toHaveLength(4);
    const end = which.next(1);
    expect(end.type === "done" && end.state.item.enchants).toEqual(["(10-15)% increased Rarity of Items found", "Allocates Cataclysm", "Allocates Adaptive Skin", "Allocates Abasement", "Allocates Acceleration"]);
  });
  it("is for amulets and Raven-Touched items; what isn't established is said", () => {
    expect(statusOf(amulet()).state).toBe("yes");
    expect(statusOf(`${amulet()}\n--------\nUnidentified`)).toMatchObject({ state: "maybe", reason: expect.stringContaining("Not established") });
    expect(statusOf(rareGloves)).toMatchObject({ state: "no", reason: expect.stringContaining("Only amulets") });
    const helmet = { ...readItem(rareGloves)!, runes: ["Helmets: Raven-Touched"] };
    expect([isRavenTouched(helmet), methodStatus(method, craftContext(helmet, modData)).state]).toEqual([true, "yes"]);
    // The guides only speak of amulets.
    for (const state of ["corrupted", "mirrored", "sanctified"]) expect(methodStatus(method, craftContext({ ...helmet, [state]: true }, modData)).state).toBe("maybe");
    // An emotion alone: sent to the method.
    expect(statusOf(amulet(), "Liquid Envy").reason).toContain("see Instilling");
    expect(statusOf(`${amulet()}\n--------\nCorrupted`, "Liquid Envy").reason).toContain("A Corrupted amulet can't be instilled");
    expect(statusOf(rareGloves, "Liquid Envy").reason).toBe("It has no modifier for this item type.");
  });
});
