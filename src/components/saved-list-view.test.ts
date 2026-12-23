// @vitest-environment view
// Saving and opening in both views, on a file kept as the app keeps it: text, read again each time.
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { type Component } from "vue";
import currency from "../item/fixtures/currency-divine.txt?raw";
import rareGloves from "../item/fixtures/rare-gloves.txt?raw";
import { click, createViewApp, enter, ViewNode } from "./view-nodes";

const calls = vi.hoisted(() => {
  vi.stubGlobal("window", { addEventListener() {} });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
  return { invoke: vi.fn(), openUrl: vi.fn(), changed: new Set<() => void>() };
});
vi.mock("@tauri-apps/api/core", () => ({ invoke: calls.invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: async (_: string, f: () => void) => { calls.changed.add(f); return () => calls.changed.delete(f); } }));
vi.mock("@tauri-apps/plugin-opener", () => ({ openUrl: calls.openUrl }));
beforeAll(() => { vi.stubGlobal("document", { activeElement: null }); });
afterAll(() => { vi.unstubAllGlobals(); });

/** saved.json, as text. */
let file = "[]";
const entries = (): any[] => JSON.parse(file);
beforeEach(() => {
  file = "[]";
  calls.openUrl.mockReset();
  calls.invoke.mockReset();
  calls.invoke.mockImplementation(async (command: string, args: any) => {
    if (command === "saved_list") return { entries: entries().filter((e) => e.kind === args.kind).map(({ data, ...e }) => e), unreadable: 0, source: "saved" };
    if (command === "saved_get") return entries().find((e) => e.id === args.id);
    if (command === "saved_put") file = JSON.stringify([...entries().filter((e) => e.id !== args.entry.id), args.entry]);
    if (command === "saved_rename") file = JSON.stringify(entries().map((e) => (e.id === args.id ? { ...e, name: args.name } : e)));
    if (command === "saved_delete") file = JSON.stringify(entries().filter((e) => e.id !== args.id));
    if (command === "price_leagues") return [{ name: "Standard", displayName: "Standard", hardcore: false, indexed: true }];
    return false;
  });
});

const { default: AdvancedTrading } = await import("./AdvancedTrading.vue");
const { default: CraftingView } = await import("./CraftingView.vue");
const { modData, readItem } = await import("../mod-data");
const { CRAFT_FAMILIES, craftMethods } = await import("../item/craft-catalogue");
const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((resolve) => setTimeout(resolve, 0)); };
async function mount(component: unknown, props: object) {
  const root = new ViewNode("root");
  const app = createViewApp(component as Component, props as any);
  const problems: string[] = [];
  app.config.warnHandler = (message) => problems.push(message);
  app.config.errorHandler = (error) => problems.push(String(error));
  app.mount(root);
  await flush();
  if (!root.all("div", "body").length) await click(root.all("button", "saved-toggle")[0]!);
  return { root, close: () => { expect(problems).toEqual([]); app.unmount(); } };
}
const openCrafts = (copied: string | null) => mount(CraftingView, { item: copied ? readItem(copied) : null, units: ["exalted"], showChances: true });
const openTrades = (copied: string | null) => mount(AdvancedTrading, { item: copied ? readItem(copied) : null, league: "Standard", back: "Close" });

const press = async (root: ViewNode, cls: string, at = 0) => { await click(root.all("button", cls)[at]!); await flush(); };
const rows = (root: ViewNode) => root.all("li", "entry");
const names = (root: ViewNode) => rows(root).map((r) => r.all("strong")[0]!.text);
const saveAs = async (root: ViewNode, name: string) => { await enter(root.all("input", "name")[0]!, name); await press(root.all("form", "save")[0]!, "primary"); };
const asked = (root: ViewNode) => root.all("div", "confirm");
const side = (root: ViewNode) => root.all("div", "side")[0]!;
async function choose(root: ViewNode, name: string) {
  if (root.all("button", "all").length) await press(root, "all");
  for (const f of root.all("button", "family")) if (!f.props["aria-expanded"]) await click(f);
  expect(root.all("button", "family")).toHaveLength(CRAFT_FAMILIES.filter((f) => craftMethods(modData).some((m) => m.family === f.id)).length);
  await click(root.all("button", "method").find((b) => b.all("span", "text")[0]!.children[0]!.text.trim() === name)!);
  await flush();
}
async function chaos(root: ViewNode) {
  await choose(root, "Chaos Orb");
  await press(side(root), "mod-pick");
  await press(root.all("div", "stage")[0]!, "tier");
}

it("a craft is saved with its steps and marks, and opens again without an item, after a restart", async () => {
  let { root, close } = await openCrafts(rareGloves);
  await chaos(root);
  await chaos(root);
  await choose(root, "Orb of Annulment");
  await press(side(root), "mod-pick", 2);
  const before = side(root).text;
  expect(before).toContain("Added");
  expect(before).toContain("To be removed");
  // The name suggested: the item and its main method.
  const suggested = String(root.all("input", "name")[0]!.props.value);
  expect(suggested).toMatch(/: Chaos Orb$/);
  await press(root.all("form", "save")[0]!, "primary");
  expect(names(root)).toEqual([suggested]);
  expect(rows(root)[0]!.text).toContain("2 steps");
  close();

  // No item copied: the list is there from the start.
  ({ root, close } = await openCrafts(null));
  expect(root.all("div", "craft")).toHaveLength(0);
  expect(root.all("form", "save")).toHaveLength(0);
  expect(names(root)).toEqual([suggested]);
  await press(rows(root)[0]!, "open");
  expect(asked(root)).toHaveLength(0);
  expect(side(root).text.replace("saved item", "copied item")).toBe(before);
  await press(side(root), "undo");
  await press(side(root), "undo");
  expect(side(root).text).not.toContain("Added");
  close();
});

it("nothing unsaved is lost without asking, in the crafts", async () => {
  const { root, close } = await openCrafts(rareGloves);
  await chaos(root);
  await saveAs(root, "One");
  await chaos(root);
  const twoSteps = side(root).text;
  await press(rows(root)[0]!, "open");
  // The steps since the save would go: asked, and Cancel keeps them.
  expect(asked(root)[0]!.text).toContain("isn't saved");
  await press(root, "cancel");
  expect(side(root).text).toBe(twoSteps);
  await press(rows(root)[0]!, "open");
  await press(root, "danger");
  expect(side(root).all("ol", "steps")[0]!.children.filter((c) => c.tag === "li")).toHaveLength(1);
  // Saved as it is: opening it again asks nothing.
  await press(rows(root)[0]!, "open");
  expect(asked(root)).toHaveLength(0);
  // Back to the copied item: its own two steps are still there.
  await press(root, "leave");
  const stepsOf = (text: string) => text.slice(text.indexOf("Prefixes"));
  expect(stepsOf(side(root).text)).toBe(stepsOf(twoSteps));
  close();
});

it("rename, replace, the same name twice and delete, each asked when something goes", async () => {
  const { root, close } = await openCrafts(rareGloves);
  await saveAs(root, "Same");
  await new Promise((resolve) => setTimeout(resolve, 3));
  await chaos(root);
  await saveAs(root, "Same");
  expect(names(root)).toEqual(["Same", "Same"]);
  expect(rows(root).map((r) => /(\d) steps?/.exec(r.text)![1])).toEqual(["1", "0"]);

  await press(rows(root)[1]!, "rename");
  await enter(rows(root)[1]!.all("input", "new-name")[0]!, "  Base ");
  await press(rows(root)[1]!, "rename-ok");
  expect(names(root)).toEqual(["Same", "Base"]);

  await press(rows(root)[1]!, "replace");
  expect(entries().find((e) => e.name === "Base").about.steps).toBe(0);
  await press(root, "danger");
  expect(entries().map((e) => e.about.steps)).toEqual([1, 1]);

  await press(rows(root)[0]!, "delete");
  await press(root, "cancel");
  expect(entries()).toHaveLength(2);
  await press(rows(root)[0]!, "delete");
  await press(root, "danger");
  expect(names(root)).toEqual(["Same"]);
  close();
});

it("a trade fills the form again, exchange and league included, and searches nothing", async () => {
  let { root, close } = await openTrades(rareGloves);
  await enter(root.all("select")[0]!, "Standard");
  await enter(root.all("select", "status")[0]!, "any");
  const site = async () => { calls.openUrl.mockReset(); await press(root, "site"); return calls.openUrl.mock.calls[0]![0] as string; };
  const url = await site();
  await saveAs(root, "Gloves to sell");
  close();

  ({ root, close } = await openTrades(null));
  expect(names(root)).toEqual(["Gloves to sell"]);
  await press(rows(root)[0]!, "open");
  expect(root.all("p", "meta")[0]!.text).toContain("Gloves to sell");
  expect(root.all("p", "meta")[0]!.text).toContain("Standard");
  expect(await site()).toBe(url);
  expect(calls.invoke.mock.calls.filter(([c]) => /^trade_/.test(c as string))).toEqual([]);

  // A change, then another entry: asked first.
  await enter(root.all("select", "status")[0]!, "online");
  await press(rows(root)[0]!, "open");
  expect(asked(root)).toHaveLength(1);
  await press(root, "danger");
  expect(await site()).toBe(url);
  // Each view has its own list.
  close();
  ({ root, close } = await openCrafts(null));
  expect(names(root)).toEqual([]);
  close();
});

it("the exchange of a currency is suggested by its name and comes back on its tab", async () => {
  let { root, close } = await openTrades(currency);
  expect(root.all("input", "name")[0]!.props.value).toContain("→ Divine Orb");
  await press(root.all("form", "save")[0]!, "primary");
  close();
  ({ root, close } = await openTrades(rareGloves));
  await press(rows(root)[0]!, "open");
  expect(root.all("button", "tab-exchange")[0]!.props["aria-pressed"]).toBe(true);
  close();
});

it("a damaged entry says so, and leaves the view and the others alone", async () => {
  file = JSON.stringify([
    { id: "a", kind: "craft", name: "Broken", saved: 2, version: 1, about: { label: "?" }, data: { start: "cut" } },
    { id: "b", kind: "craft", name: "No data", saved: 1 },
    { id: "c", kind: "trade", name: "Broken trade", saved: 1, data: 5 },
  ]);
  let { root, close } = await openCrafts(rareGloves);
  const before = side(root).text;
  for (let i = 0; i < 2; i++) {
    await press(rows(root)[i]!, "open");
    expect(root.all("p", "error")[0]!.text).toContain("can't be opened");
    expect(side(root).text).toBe(before);
  }
  close();
  ({ root, close } = await openTrades(null));
  await press(root, "clear");
  await press(rows(root)[0]!, "open");
  expect(root.all("p", "error")[0]!.text).toContain("Broken trade can't be opened");
  close();
  expect(entries()).toHaveLength(3);
});

it("a file that can't be written says so, and nothing is called saved", async () => {
  const { root, close } = await openCrafts(rareGloves);
  const answer = calls.invoke.getMockImplementation()!;
  calls.invoke.mockImplementation(async (command: string, args: any) => { if (command === "saved_put") throw "disk full"; return answer(command, args); });
  await chaos(root);
  await saveAs(root, "Lost");
  expect(root.all("p", "error")[0]!.text).toContain("disk full");
  expect(root.all("p", "done")).toHaveLength(0);
  expect(root.all("input", "name")[0]!.props.value).toBe("Lost");
  // Another window saved one: this list follows.
  file = JSON.stringify([{ id: "z", kind: "craft", name: "From another window", saved: 1 }]);
  for (const f of calls.changed) f();
  await flush();
  expect(names(root)).toEqual(["From another window"]);
  close();
});
