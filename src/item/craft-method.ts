// "Method 1", the guided craft of Advanced Crafting (experimental): from the item as it is and the
// item wanted (craft-method-goal.ts), the next thing to do and why. It follows the 12 steps of a
// players' chart ("Crafting Basics"), adapted to patch 1.0. Nothing is remembered between two calls:
// the item alone says where the craft is, so an item already begun works too. No crafting rule is
// written here: what a method can do, and its chances, come from the crafting engine (methodStatus).

import { craftContext, craftMethods, familiesClash, methodStatus, type CraftContext } from "./craft-catalogue";
import {
  acceptedTiers, atHighest, GOAL_SLOTS, goalChoices, goalProblems, orbLevel, readMods, said, SLOT_LABELS, tierInReach, wantedFamily,
  type GoalSlot, type MethodGoal, type Said,
} from "./craft-method-goal";
import { boneFor, type CurrencyOutcome } from "./currency";
import { isDesecrated, isFractured, isUnrevealed, maxAffixes, type ParsedItem } from "./parser";
import { currentRanges, type AffixKind, type ModData } from "./possible-mods";

/** Marks the texts shown through t(): i18n-sources.test.ts reads them. */
const say = (text: string) => text;
const names = (slots: GoalSlot[]) => slots.map((s) => SLOT_LABELS[s]).join(", ");

export interface PlanAction {
  /** The method of Advanced Crafting to open, and the omens to turn on. */
  method: string;
  omens: string[];
  note?: Said;
  /** Wanted modifiers it can remove, out of how many; `chance`: of losing one, when the engine knows it. */
  risk?: { slots: GoalSlot[]; of: number; chance?: number };
  /** The game's rule isn't established. */
  unconfirmed?: Said;
}
export interface MethodPlan {
  /** guide: something to do. done: the goal is reached. restart: this item can't get there. stuck: no advice. */
  state: "guide" | "done" | "restart" | "stuck";
  /** Step of the chart, 1 to 12. */
  step: number;
  /** Index in item.mods of each wanted modifier the item already has. */
  got: Partial<Record<GoalSlot, number>>;
  /** Advised first, if wanted. */
  before?: PlanAction;
  action?: PlanAction;
  others: PlanAction[];
  why: Said[];
  expected?: Said;
  failed?: Said;
  /** Chance of the result hoped for, when the engine gives it (Fracturing Orb). */
  chance?: number;
}

const TIE = say("Which modifier goes when several share the lowest level isn't confirmed: LazyPoe2 counts it as random.");
const WITH_SIDE = say("Not confirmed: that Omen of Whittling and an Erasure omen work together. LazyPoe2 combines both texts: the lowest level modifier of that side.");
/** Said at steps 3 to 5: what differs from the chart. */
export const FRACTURE_CHANGE = say("The chart hides a Desecrated modifier to fracture at 1 in 3. Since patch 1.0 it doesn't count any more, so this plan adds three fillers, skips step 4 and fractures at 1 in 4.");
const REACHED = say("BIG MOD 1, at a tier you accept.");
const ANY_FILLER = say("Nothing to redo: any modifier will do as a filler.");
const CHEAP_FILLER = say("Cheaper, and enough for a filler.");
const ONE_OF = say("One of these, at a tier you accept: {slots}.");
const BY_LUCK = say("An Orb of Annulment is left. It picks at random among what it can remove: this is where luck decides.");
const LIGHT_FAILED = say("It can't remove another modifier. Check first that the omen is active in the game.");
const LOST_ONE = say("If a wanted modifier goes, the plan looks for it again. If it is BIG MOD 2, the craft goes back to step 7.");
const FINAL_FREE = say("A free slot for FINAL MOD, and every other modifier untouched.");
const LOCK_RESULT = say("FINAL MOD if it is offered. Otherwise the highest level T1 modifier you don't want: it is the lock.");
const BIG_FIRST = say("BIG MOD 1 comes first: it is the one to fracture.");

const LORD_OMENS: Record<string, string> = { Ulaman: "Omen of the Sovereign", Amanamu: "Omen of the Liege", Kurgal: "Omen of the Blackblooded" };
/** The grades of an orb, best first. */
const graded = (name: string) => [`Perfect ${name}`, `Greater ${name}`, name];
const EXALTED = graded("Exalted Orb");
const ANNUL = "Orb of Annulment";
const LIGHT = "Omen of Light";
const WHITTLING = "Omen of Whittling";
const sideOmen = (kind: AffixKind, what: string) => `Omen of ${kind === "prefix" ? "Sinistral" : "Dextral"} ${what}`;

export function planMethod(item: ParsedItem, goal: MethodGoal, data: ModData): MethodPlan {
  const plan = (state: MethodPlan["state"], step: number, more: Partial<MethodPlan> = {}): MethodPlan => ({ state, step, got: {}, others: [], why: [], ...more });
  const problems = goalProblems(goal, item, data);
  if (problems.length) return plan("stuck", 1, { why: problems });
  const choices = goalChoices(item, data)!;
  const methods = new Map(craftMethods(data).map((m) => [m.name, m]));

  // --- What the engine says of a method, on the item or on the item without one modifier.
  const contexts = new Map<ParsedItem, CraftContext>();
  function contextOf(on: ParsedItem): CraftContext {
    let ctx = contexts.get(on);
    if (!ctx) contexts.set(on, (ctx = craftContext(on, data)));
    return ctx;
  }
  function outcomeOf(on: ParsedItem, name: string, omens: string[] = []): CurrencyOutcome | undefined {
    const method = methods.get(name);
    if (!method) return undefined;
    const ctx = contextOf(on);
    const status = methodStatus(method, { ...ctx, currency: { ...ctx.currency, omens } });
    return status.state === "yes" ? status.outcome : undefined;
  }
  const fewer = new Map<number, ParsedItem>();
  function without(index: number): ParsedItem {
    let left = fewer.get(index);
    if (!left) fewer.set(index, (left = { ...item, mods: item.mods.filter((_, i) => i !== index) }));
    return left;
  }
  const gives = (outcome: CurrencyOutcome | undefined, slot: GoalSlot) => {
    const wanted = goal[slot]!;
    return !!(wanted.kind === "prefix" ? outcome?.prefixes : outcome?.suffixes)?.some((f) => f.type === wanted.type && f.tiers.some((x) => x.tier <= wanted.tier));
  };
  /** The highest grade that can give the most of these modifiers; undefined when none gives any. */
  function best(list: string[], slots: GoalSlot[], omens: string[] = [], on: ParsedItem[] = [item]): string | undefined {
    const scores = list.map((name) => slots.filter((s) => on.some((x) => gives(outcomeOf(x, name, omens), s))).length);
    const top = Math.max(...scores);
    return top > 0 ? list[scores.indexOf(top)] : undefined;
  }
  const usable = (list: string[]) => list.find((name) => outcomeOf(item, name));

  // --- What the item has of the goal.
  const mods = readMods(item, data, choices);
  const chosen = GOAL_SLOTS.filter((s) => goal[s]);
  const familyOf = (slot: GoalSlot) => wantedFamily(goal[slot]!, choices)!;
  /** FINAL MOD only comes from a bone. An item has one Desecrated modifier: no other wanted one may take its place. */
  const boneOnly = !!goal.final && !!familyOf("final").abyssal;
  const got: MethodPlan["got"] = {};
  for (const slot of chosen) {
    const { kind, type, tier } = goal[slot]!;
    const match = mods.find((m) => m.kind === kind && m.family === type && m.tier !== undefined && m.tier <= tier && !(slot !== "final" && boneOnly && isDesecrated(item.mods[m.index]!)));
    if (match) got[slot] = match.index;
  }
  const slotAt = (index: number) => chosen.find((s) => got[s] === index);
  const slotsAt = (indexes: number[]) => indexes.flatMap((i) => slotAt(i) ?? []);
  const unmet = chosen.filter((s) => got[s] === undefined);
  /** Neither wanted nor Fractured. */
  const junk = mods.map((m) => m.index).filter((i) => !slotAt(i) && !isFractured(item.mods[i]!));
  const fractured = mods.map((m) => m.index).filter((i) => isFractured(item.mods[i]!));
  const unrevealed = junk.some((i) => isUnrevealed(item.mods[i]!));
  const desecrated = junk.find((i) => isDesecrated(item.mods[i]!) && !isUnrevealed(item.mods[i]!));

  /** An action, with the wanted modifiers it could remove. */
  function act(method: string, omens: string[] = [], more: Partial<PlanAction> = {}): PlanAction {
    const outcome = outcomeOf(item, method, omens);
    const slots = slotsAt(outcome?.removable ?? []);
    const chance = outcome?.removeChance;
    return { method, omens, ...(slots.length ? { risk: { slots, of: outcome!.removable!.length, chance: chance === undefined ? undefined : Math.min(1, chance * slots.length) } } : {}), ...more };
  }
  const guide = (step: number, action: PlanAction, more: Partial<MethodPlan>): MethodPlan => plan("guide", step, { got, action, ...more });
  const stuck = (step: number): MethodPlan => plan("stuck", step, { got, why: [said(say("Method 1 has no safe advice for the item as it is now. Go on by hand below: the plan follows as soon as the item changes."))] });
  const hasLight = !!outcomeOf(item, ANNUL, [LIGHT]);
  /** The one removal that can't cost anything else. */
  const light = (step: number, why: Said[], expected: Said) => guide(step, act(ANNUL, [LIGHT]), { why, expected, failed: said(LIGHT_FAILED) });

  // --- Step 12: everything wanted is there.
  if (!unmet.length) {
    const why = [said(say("Every modifier you wanted is on the item. Method 1 stops here."))];
    if (junk.length) why.push(said(say("Other modifiers are left on the item. They aren't part of your goal, and removing one at random could cost a wanted one.")));
    return plan("done", 12, { got, why, others: desecrated !== undefined && hasLight ? [act(ANNUL, [LIGHT], { note: said(say("Optional: removes the Desecrated modifier left, and nothing else.")) })] : [] });
  }

  /** Before the fracture only: a Divine Orb leaves Fractured values. */
  function divine(): PlanAction | undefined {
    if (got.big1 === undefined || isFractured(item.mods[got.big1]!) || !outcomeOf(item, "Divine Orb")) return undefined;
    const highest = atHighest(currentRanges(item, data)[got.big1]!);
    if (highest) return undefined;
    return act("Divine Orb", [], { note: highest === undefined
      ? said(say("The value of BIG MOD 1 isn't known here. If it isn't the highest in the game, reroll it before the fracture: a Divine Orb no longer changes it afterwards."))
      : said(say("BIG MOD 1 isn't at its highest value. If you want better, reroll it before the fracture: a Divine Orb no longer changes it afterwards.")) });
  }

  // --- Step 2: BIG MOD 1 on a Normal or Magic item. Step 3: the Regal Orb.
  if (item.rarity === "Normal") {
    const orb = best(graded("Orb of Transmutation"), ["big1"]);
    if (!orb) return stuck(2);
    return guide(2, act(orb), {
      why: [said(say("The item has to be Magic first. This orb adds one modifier, which can already be BIG MOD 1."))],
      expected: said(REACHED),
      failed: said(say("Any other result is fine: the next step deals with it.")),
    });
  }
  if (item.rarity === "Magic" && got.big1 !== undefined) {
    const orb = best(graded("Regal Orb"), unmet) ?? usable(graded("Regal Orb"));
    if (!orb) return stuck(3);
    return guide(3, act(orb), {
      before: divine(),
      others: orb === "Regal Orb" ? [] : [act("Regal Orb", [], { note: said(CHEAP_FILLER) })],
      why: [said(say("Only a Rare item can be fractured. The chart doesn't show it: a Regal Orb makes the item Rare and adds a first filler.")), said(FRACTURE_CHANGE)],
      expected: said(say("A Rare item with BIG MOD 1 and a filler.")),
      failed: said(ANY_FILLER),
    });
  }
  if (item.rarity === "Magic") {
    const orb = best(graded("Orb of Augmentation"), ["big1"]);
    if (orb)
      return guide(2, act(orb), {
        why: [said(say("On a Magic item, Augmentation then Annulment is a cheaper way to look for a modifier than Perfect Chaos or Exalted Orbs. It stops working once the item is Rare."))],
        expected: said(REACHED),
        failed: said(say("Remove the result with an Orb of Annulment and try again.")),
      });
    if (!usable([ANNUL])) return stuck(2);
    const side = sideOmen(goal.big1!.kind, "Annulment");
    return guide(2, act(ANNUL), {
      others: mods.length > 1 && outcomeOf(item, ANNUL, [side]) ? [act(ANNUL, [side], { note: said(say("Surer: only the side BIG MOD 1 needs.")) })] : [],
      why: [said(say("Another modifier takes the place of BIG MOD 1: it has to go before you try again."))],
      expected: said(say("The slot of BIG MOD 1 is free.")),
      failed: said(say("If the other modifier goes instead, use another Orb of Annulment.")),
    });
  }

  // --- Looking for modifiers on a Rare item ------------------------------------------------------
  const roomOn = (on: ParsedItem, kind: AffixKind) => on.mods.filter((m) => m.kind === kind).length < maxAffixes(on, kind);
  /** Whether a wanted modifier has its place once the item is without one of its modifiers. */
  function freedBy(gone: number, slot: GoalSlot): boolean {
    const left = without(gone);
    // A bone also waits for the Desecrated modifier to go: only the slot and the families count here.
    if (familyOf(slot).abyssal) return roomOn(left, goal[slot]!.kind) && !mods.some((m) => m.index !== gone && m.family && familiesClash(m.family, goal[slot]!.type, data));
    return EXALTED.some((e) => gives(outcomeOf(left, e), slot));
  }
  const inTheWay = (slots: GoalSlot[]) => junk.filter((i) => slots.some((s) => freedBy(i, s)));

  /** The Annulment most likely to free a useful place before it costs a wanted modifier. */
  function annul(step: number, slots: GoalSlot[], more: Partial<MethodPlan>, chaos: PlanAction[] = []): MethodPlan {
    const useful = inTheWay(slots);
    const options = [[], [sideOmen("prefix", "Annulment")], [sideOmen("suffix", "Annulment")], [LIGHT]].flatMap((omens) => {
      const removable = outcomeOf(item, ANNUL, omens)?.removable ?? [];
      const hits = removable.filter((i) => useful.includes(i)).length;
      return hits ? [{ omens, lost: slotsAt(removable).length / removable.length, hits: hits / removable.length }] : [];
    }).sort((a, b) => b.hits / (b.hits + b.lost) - a.hits / (a.hits + a.lost) || b.hits - a.hits || a.omens.length - b.omens.length);
    if (!options.length) return stuck(step);
    const plain = options.slice(1).filter((o) => !o.omens.length).map((o) => act(ANNUL, o.omens));
    return guide(step, act(ANNUL, options[0]!.omens), { others: [...plain, ...chaos], ...more });
  }

  /** Adds while a wanted modifier has a place, then replaces the lowest level one. */
  function seek(slots: GoalSlot[], step: number, first: Said[] = []): MethodPlan {
    const expected = said(ONE_OF, { slots: names(slots) });
    const orb = best(EXALTED, slots);
    if (orb) {
      const kinds = [...new Set(slots.filter((s) => gives(outcomeOf(item, orb), s)).map((s) => goal[s]!.kind))];
      const omen = sideOmen(kinds[0]!, "Exaltation");
      return guide(step, act(orb), {
        others: kinds.length === 1 && roomOn(item, kinds[0] === "prefix" ? "suffix" : "prefix") && outcomeOf(item, orb, [omen]) ? [act(orb, [omen], { note: said(say("Only adds on the side that is missing something.")) })] : [],
        why: [...first, said(say("There is a free slot: an Exalted Orb adds a modifier and removes nothing. Omen of Whittling comes later, it only acts on Chaos Orbs."))],
        expected,
        failed: said(say("The plan fills the free slots first, then replaces what you don't want.")),
      });
    }
    const useful = inTheWay(slots);
    // Exalted and Chaos Orbs have the same minimum levels, grade by grade.
    const chaos = best(EXALTED, slots, [], useful.map(without))?.replace("Exalted", "Chaos");
    if (!chaos) return stuck(step);
    const removedWith = (omens: string[]) => outcomeOf(item, chaos, omens)?.removable ?? [];
    const plain = removedWith([WHITTLING]);
    const safe = [[WHITTLING], ...(["prefix", "suffix"] as const).map((k) => [WHITTLING, sideOmen(k, "Erasure")])]
      .find((omens) => { const removable = removedWith(omens); return removable.length > 0 && removable.every((i) => useful.includes(i)); });
    const atRisk = slotsAt(plain);
    if (safe)
      return guide(step, act(chaos, safe, safe.length > 1 ? { unconfirmed: said(WITH_SIDE) } : plain.length > 1 ? { unconfirmed: said(TIE) } : {}), {
        why: [
          ...first,
          said(say("No slot is free for what is missing. With Omen of Whittling, a Chaos Orb removes the lowest level modifier (its level, not its tier), then adds another.")),
          safe.length === 1
            ? said(say("What would go now is a modifier you don't want."))
            : atRisk.length
              ? said(say("Alone, Omen of Whittling could remove {slots}: the Erasure omen keeps it to the other side."), { slots: names(atRisk) })
              : said(say("Alone, Omen of Whittling would act where nothing is missing: the Erasure omen points it to the right side.")),
        ],
        expected,
        failed: said(say("Read the plan again before each Chaos Orb: the lowest level modifier may be another one.")),
      });
    const { modLevels = [] } = contextOf(item).currency;
    return annul(step === 9 ? 10 : step, slots, {
      why: [
        ...first,
        atRisk.length
          ? said(say("Don't use Omen of Whittling now: it could remove {slots}, which has the lowest level or shares it."), { slots: names(atRisk) })
          : said(say("Omen of Whittling wouldn't remove a modifier that is in the way now.")),
        ...(plain.some((i) => modLevels[i] === undefined) ? [said(say("The level of one modifier isn't known: it may be the lowest too."))] : []),
        said(BY_LUCK),
      ],
      expected: said(say("A modifier you don't want goes, and an Exalted Orb can fill its slot.")),
      failed: said(LOST_ONE),
    }, plain.some((i) => useful.includes(i)) ? [act(chaos, [WHITTLING], { unconfirmed: said(TIE) })] : []);
  }

  const boneKind = boneFor(contextOf(item).itemClass)?.kind;
  const bones = ["Ancient", "Preserved", "Gnawed"].map((grade) => `${grade} ${boneKind}`);
  function reveal(step: number): MethodPlan {
    const bone = usable(bones);
    if (!bone) return stuck(step);
    const ECHOES = "Omen of Abyssal Echoes";
    return guide(step, act(bone), {
      others: outcomeOf(item, bone, [ECHOES]) ? [act(bone, [ECHOES], { note: said(say("Lets you reroll the options once.")) })] : [],
      why: [said(say("The Desecrated modifier isn't revealed yet: reveal it at the Well of Souls. No other bone is used."))],
      expected: step === 11 ? said(say("FINAL MOD, if it is offered.")) : said(LOCK_RESULT),
      failed: said(say("Pick any option: Omen of Light with an Orb of Annulment then removes it, and nothing else.")),
    });
  }
  /** A bone on the side of FINAL MOD, when it has a free slot: on a full side, it would replace a modifier. */
  function desecrate(step: number, more: Partial<MethodPlan>): MethodPlan | undefined {
    const { kind } = goal.final!;
    if (!roomOn(item, kind)) return undefined;
    const omens = [sideOmen(kind, "Necromancy")];
    const list = bones.filter((b) => outcomeOf(item, b, omens));
    const bone = step === 11 ? best(list, ["final"], omens) : list[0];
    if (!bone) return undefined;
    // His omen guarantees one of a lord's modifiers, and FINAL MOD is one of them.
    const lord = LORD_OMENS[familyOf("final").lord ?? ""];
    const active = step === 11 && lord && gives(outcomeOf(item, bone, [...omens, lord]), "final") ? [...omens, lord] : omens;
    const cheaper = list.find((b) => b !== bone && b.startsWith("Preserved") && (step !== 11 || gives(outcomeOf(item, b, active), "final")));
    return guide(step, act(bone, active), { ...more, others: cheaper ? [act(cheaper, active, { note: said(say("Cheaper, but it can offer lower level modifiers.")) })] : [] });
  }

  const missing = unmet.filter((s) => s !== "final");
  const lost = fractured.filter((i) => !slotAt(i));
  const restart = (why: Said): MethodPlan => plan("restart", 1, { got, why: [why, said(say("A Fractured modifier can't be removed: start again with another base."))] });

  // --- Step 11: only FINAL MOD is missing.
  if (!missing.length) {
    if (unrevealed) return reveal(11);
    if (desecrated !== undefined && hasLight)
      return light(11, [said(say("Only FINAL MOD is missing. Omen of Light makes sure the Orb of Annulment removes the Desecrated modifier and nothing else."))], said(FINAL_FREE));
    const bring = desecrate(11, {
      why: [said(say("Only FINAL MOD is missing. A bone with a Necromancy omen adds on its side only, and you pick among the options offered."))],
      expected: said(say("FINAL MOD, if it is offered.")),
      failed: said(say("Pick any option, remove it with Omen of Light and an Orb of Annulment, then try again.")),
    });
    if (bring) return bring;
    if (!boneOnly && best(EXALTED, ["final"])) return seek(["final"], 11);
    if (lost.length && !inTheWay(["final"]).length) return restart(said(say("The Fractured modifier isn't one you want, and it takes the place of one.")));
    return annul(11, ["final"], {
      why: [said(say("Only FINAL MOD is missing, and a modifier you don't want is in its place.")), said(BY_LUCK)],
      expected: said(FINAL_FREE),
      failed: said(LOST_ONE),
    });
  }

  if (lost.length) return restart(said(say("The Fractured modifier isn't one you want, or its tier is too low.")));

  // --- Steps 2, 3 and 5: nothing is Fractured yet.
  if (!fractured.length) {
    if (hasLight && mods.some((m) => m.family === goal.big1!.type && isDesecrated(item.mods[m.index]!)))
      return light(2, [said(say("BIG MOD 1 is Desecrated here, and a Desecrated modifier can't be fractured: it has to come from an orb."))], said(say("The slot of BIG MOD 1 is free.")));
    if (got.big1 === undefined) {
      const orb = best(EXALTED, ["big1"]);
      const chaos = best(EXALTED, ["big1"], [], [item, ...mods.map((m) => without(m.index))])?.replace("Exalted", "Chaos") ?? "Chaos Orb";
      const canChaos = !!outcomeOf(item, chaos);
      // An Exalted Orb removes nothing: first when a wanted modifier is there.
      if (orb && (!canChaos || Object.keys(got).length)) return seek(["big1"], 2, [said(BIG_FIRST)]);
      if (!canChaos) return stuck(2);
      return guide(2, act(chaos), {
        others: orb ? [act(orb, [], { note: said(say("Adds without removing anything, while there is a free slot.")) })] : [],
        why: [said(BIG_FIRST), said(say("The item is already Rare, so Augmentation no longer works on it: a Chaos Orb replaces a modifier at random."))],
        expected: said(REACHED),
        failed: said(say("Try again, or start from a Magic item of the same base, as the chart does.")),
      });
    }
    const fracture = outcomeOf(item, "Fracturing Orb");
    if (fracture) {
      const others = slotsAt(fracture.fracturable ?? []).filter((s) => s !== "big1");
      return guide(5, act("Fracturing Orb"), {
        before: divine(),
        chance: fracture.fractureChance,
        why: [
          said(say("A Fractured modifier can't be removed any more: everything else can then be changed without losing it.")),
          said(FRACTURE_CHANGE),
          ...(others.length ? [said(say("Also on the item: {slots}. If one of them is fractured instead, the plan goes on from it."), { slots: names(others) })] : []),
        ],
        expected: said(say("BIG MOD 1 is Fractured.")),
        failed: said(say("If a filler is fractured, this item is lost for the plan: start again with another base.")),
      });
    }
    const orb = best(EXALTED, missing) ?? usable(EXALTED);
    if (orb)
      return guide(3, act(orb), {
        before: divine(),
        others: orb === "Exalted Orb" ? [] : [act("Exalted Orb", [], { note: said(CHEAP_FILLER) })],
        why: [said(say("The Fracturing Orb needs four modifiers that aren't Desecrated: add fillers until there are four, no more.")), said(FRACTURE_CHANGE)],
        expected: said(say("One more filler.")),
        failed: said(ANY_FILLER),
      });
    if (hasLight) return light(3, [said(say("The item is full, and its Desecrated modifier doesn't count for the Fracturing Orb: it takes the place of a filler."))], said(say("A free slot for a filler.")));
    return stuck(3);
  }

  // --- Steps 6 and 7: a wanted modifier is Fractured, a BIG MOD is missing.
  const anchor: Said[] = got.big1 !== undefined && fractured.includes(got.big1) ? [] : [said(say("{slots} is Fractured instead of BIG MOD 1: it holds the item just as well, so the plan goes on from it."), { slots: names(slotsAt(fractured)) })];
  const pivots = missing.filter((s) => s === "big1" || s === "big2");
  if (pivots.length) {
    const kept = chosen.filter((s) => got[s] !== undefined && !fractured.includes(got[s]!));
    if (junk.length && !kept.length) {
      const chaos = best(EXALTED, pivots, [], junk.map(without))?.replace("Exalted", "Chaos");
      const many = junk.length > 1;
      return guide(many ? 6 : 7, act(ANNUL), {
        others: !many && chaos && outcomeOf(item, chaos) ? [act(chaos, [], { note: said(say("Removes and adds in one go: compare the prices.")) })] : [],
        why: [...anchor, many
          ? said(say("The fillers did their work. The Fractured modifier stays, so an Orb of Annulment only removes what you don't want."))
          : said(say("Exalted Orb then Annulment does what a Chaos Orb does, sometimes for less. Only the unwanted modifier can go."))],
        expected: many ? said(say("One filler less. Go on until only the Fractured modifier is left.")) : said(say("Only the Fractured modifier is left.")),
        failed: said(say("Nothing you want can be removed here.")),
      });
    }
    return seek(pivots, 7, [...anchor, kept.length
      ? said(say("Already on the item: {slots}. The plan avoids emptying the item, which could remove it."), { slots: names(kept) })
      : said(say("The second BIG MOD comes before the others, while nothing else can be lost."))]);
  }

  // --- Steps 8 to 10: the lock, then the NICE MODS.
  if (unrevealed) return reveal(8);
  if (goal.final && got.final === undefined) {
    const wrong = desecrated !== undefined && hasLight ? badLock(desecrated) : undefined;
    if (wrong) return light(8, [...anchor, wrong, said(say("Omen of Light makes sure the Orb of Annulment only removes the Desecrated modifier."))], said(say("The Desecrated modifier is gone, the others stay.")));
    const lock = desecrated === undefined && desecrate(8, {
      why: [...anchor, said(say("The lock: a bad modifier of high level keeps the slot of FINAL MOD. While it is there it can't be added again, Omen of Whittling goes for lower ones first, and Omen of Light can remove it later without touching the rest."))],
      expected: said(LOCK_RESULT),
      failed: said(say("If nothing suits, pick any option: Omen of Light with an Orb of Annulment removes it, then try again.")),
    });
    if (lock) return lock;
  }
  return seek(missing, 9, anchor);

  /** Why the Desecrated modifier isn't a good lock. */
  function badLock(index: number): Said | undefined {
    const { kind, family: type } = mods.find((m) => m.index === index)!;
    if (kind !== goal.final!.kind) return said(say("The Desecrated modifier isn't on the side of FINAL MOD: it takes the place of another one."));
    const clash = missing.find((s) => type && familiesClash(type, goal[s]!.type, data));
    if (clash) return said(say("The Desecrated modifier keeps {slot} from being added by an orb: it is no good as a lock."), { slot: SLOT_LABELS[clash] });
    const level = contextOf(item).currency.modLevels?.[index];
    const family = type && wantedFamily({ kind, type }, choices);
    if (level === undefined || !family) return said(say("LazyPoe2 can't compare the level of this Desecrated modifier with the others: Omen of Whittling could remove it."));
    // Below what the Chaos Orbs add, it would always be the lowest.
    const min = [orbLevel("exalted", "perfect"), orbLevel("exalted", "greater")].find((n) => missing.every((s) => acceptedTiers(goal[s]!, familyOf(s), item).some((x) => x.level >= n))) ?? 0;
    const top = Math.max(...family.allTiers.filter((x) => tierInReach(family, x, item)).map((x) => x.level));
    return level < Math.max(min, top) ? said(say("This lock is too low (level {level}): take a T1 of high level, or Omen of Whittling will remove it first."), { level }) : undefined;
  }
}
