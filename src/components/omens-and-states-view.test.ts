// @vitest-environment view
// Opposite omens in both crafting views, and the state filters of the price check.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { nextTick, type Component } from "vue";
import AdvancedCrafting from "./AdvancedCrafting.vue";
import ItemView from "./ItemView.vue";
import TradePanel from "./TradePanel.vue";
import { click, createViewApp, ViewNode } from "./view-nodes";
import { parseItem } from "../item/parser";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";

const sent = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout });
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return [] as any[];
});
vi.mock("@tauri-apps/api/core", async (original) => ({
  ...(await original<object>()),
  invoke: async (command: string, args: any) => { if (command === "trade_search") { sent.push(args.query); return { id: "x", total: 0, result: [] }; } return []; },
}));
beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

function open(view: Component, props: object) {
  const root = new ViewNode("root");
  const app = createViewApp(view, props as any);
  const problems: string[] = [];
  app.config.errorHandler = (error) => problems.push(String(error));
  app.mount(root);
  return { root, problems, close: () => app.unmount() };
}
const on = (nodes: ViewNode[]) => nodes.map((b) => b.hasClass("active") || String(b.props.class).includes("active"));

it("Advanced Crafting: the opposite omen goes off, an omen that does nothing can't be clicked", async () => {
  const { root, problems, close } = open(AdvancedCrafting as Component, { item: parseItem(rareGloves)!, units: ["exalted"] });
  for (const family of root.all("button", "family")) await click(family);
  await click(root.all("button", "method").find((b) => b.all("span", "text")[0]!.children[0]!.text.trim() === "Chaos Orb")!);
  const omens = () => root.all("button", "omen");
  const one = (word: string) => omens().find((b) => b.text.includes(word))!;
  await click(one("Sinistral"));
  await click(one("Whittling"));
  await click(one("Dextral"));
  expect(["Sinistral", "Dextral", "Whittling"].map((w) => one(w).props["aria-pressed"])).toEqual([false, true, true]);
  expect(problems).toEqual([]);
  close();
});

it("the simple view: the same rule", async () => {
  const { root, problems, close } = open(ItemView as Component, { item: parseItem(rareGloves)!, currencyBar: true, defaultCurrencies: ["chaos"] });
  await nextTick();
  const omens = () => root.all("button", "omen");
  expect(omens()).toHaveLength(3);
  await click(omens()[0]!);
  await click(omens()[1]!);
  expect(on(omens())).toEqual([false, true, false]);
  expect(problems).toEqual([]);
  close();
});

const lastFilters = () => sent[sent.length - 1].query.filters.misc_filters?.filters;
const choose = async (select: ViewNode, value: string) => { (select.props["onUpdate:modelValue"] as (v: string) => void)(value); await nextTick(); };

it("the price check starts with every item, in every preset, and keeps the state chosen by hand", async () => {
  const item = { ...parseItem(rareGloves)!, mirrored: true };
  const { root, problems, close } = open(TradePanel as Component, { item, league: "Standard" });
  const selects = root.all("div", "states")[0]!.all("select");
  expect(selects).toHaveLength(4);
  await nextTick();
  expect(lastFilters()).toBeUndefined();
  const presets = root.all("div", "presets")[0]!.all("button");
  expect(presets).toHaveLength(5);
  for (const button of presets) {
    await click(button);
    await click(root.all("button", "primary")[0]!);
    expect([button.text, lastFilters()]).toEqual([button.text, undefined]);
  }
  await choose(selects[1]!, "true");
  await choose(selects[3]!, "false");
  await click(presets[1]!);
  await click(root.all("button", "primary")[0]!);
  expect(lastFilters()).toEqual({ mirrored: { option: "true" }, fractured_item: { option: "false" } });
  expect(problems).toEqual([]);
  close();
});

it("a gem: Corrupted ones are in too, and can be filtered by hand", async () => {
  const gem = parseItem("Item Class: Skill Gems\nRarity: Gem\nRepulsion\n--------\nLevel: 13\n--------\nCorrupted")!;
  const { root, problems, close } = open(TradePanel as Component, { item: gem, league: "Standard" });
  await nextTick();
  expect(lastFilters()).toEqual({ gem_level: { min: 13, max: 13 } });
  const selects = root.all("div", "states")[0]!.all("select");
  expect(selects).toHaveLength(1);
  await choose(selects[0]!, "false");
  await click(root.all("button", "primary")[0]!);
  expect(lastFilters()).toEqual({ gem_level: { min: 13, max: 13 }, corrupted: { option: "false" } });
  expect(problems).toEqual([]);
  close();
});
