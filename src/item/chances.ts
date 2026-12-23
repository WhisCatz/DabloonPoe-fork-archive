// Chance of each modifier family when a currency adds one modifier: its tiers' spawn weights
// over the weights of everything that can roll (prefixes and suffixes together).

import type { ModFamily } from "./possible-mods";

export interface FamilyChance {
  /** 0 to 1; undefined when the family's weight is unknown. */
  chance?: number;
  /** Some of its tiers have no known weight: the chance leaves them out. */
  partial?: boolean;
}

export interface Chances {
  /** By "kind:type". */
  families: Map<string, FamilyChance>;
  /** Some families have unknown weights: the other chances are a bit too high. */
  incomplete: boolean;
}

export const familyKey = (f: Pick<ModFamily, "kind" | "type">) => `${f.kind}:${f.type}`;

/** null when no weight is known at all. */
export function familyChances(families: ModFamily[]): Chances | null {
  const weightOf = (f: ModFamily) => f.tiers.reduce((sum, t) => sum + (t.weight ?? 0), 0);
  const total = families.reduce((sum, f) => sum + weightOf(f), 0);
  if (total <= 0) return null;
  const result: Chances = { families: new Map(), incomplete: false };
  for (const f of families) {
    const known = f.tiers.filter((t) => t.weight !== undefined);
    if (!known.length) {
      result.incomplete = true;
      result.families.set(familyKey(f), {});
      continue;
    }
    const partial = known.length < f.tiers.length;
    if (partial) result.incomplete = true;
    result.families.set(familyKey(f), { chance: weightOf(f) / total, partial });
  }
  return result;
}

/** One side of a Rare item, for the Chaos Orb. */
export interface ChaosSide {
  /** What can roll on that side (the item's own families are already left out). */
  families: ModFamily[];
  used: number;
  max: number;
  /** Modifiers of that side the orb can remove (fractured ones can't go). */
  removable: number;
}

/**
 * Chaos Orb: it removes one of the removable modifiers at random, then adds one on a side
 * that has room after that. A family's chance is, over each side the removed mod can come from,
 * (share of removable mods on that side) x (its weight / weights of the sides with room then).
 * Only the families of `report` sides are returned. The removed family coming back is ignored.
 */
export function chaosChances(
  sides: { prefix: ChaosSide; suffix: ChaosSide },
  report: ("prefix" | "suffix")[] = ["prefix", "suffix"],
): Chances | null {
  const weightOf = (f: ModFamily) => f.tiers.reduce((sum, t) => sum + (t.weight ?? 0), 0);
  const sideWeight = (side: ChaosSide) => side.families.reduce((sum, f) => sum + weightOf(f), 0);
  const removable = sides.prefix.removable + sides.suffix.removable;
  if (removable === 0) return null;
  const chance = new Map<string, number>();
  for (const from of ["prefix", "suffix"] as const) {
    const odds = sides[from].removable / removable;
    if (odds === 0) continue;
    const open = (["prefix", "suffix"] as const).filter((k) => sides[k].used - (k === from ? 1 : 0) < sides[k].max);
    const total = open.reduce((sum, k) => sum + sideWeight(sides[k]), 0);
    if (total <= 0) continue;
    for (const k of open)
      for (const f of sides[k].families) {
        const key = familyKey(f);
        chance.set(key, (chance.get(key) ?? 0) + (odds * weightOf(f)) / total);
      }
  }
  if (chance.size === 0) return null;
  const result: Chances = { families: new Map(), incomplete: false };
  for (const k of report)
    for (const f of sides[k].families) {
      const known = f.tiers.filter((t) => t.weight !== undefined);
      if (!known.length) {
        result.incomplete = true;
        result.families.set(familyKey(f), {});
        continue;
      }
      const partial = known.length < f.tiers.length;
      if (partial) result.incomplete = true;
      result.families.set(familyKey(f), { chance: chance.get(familyKey(f)) ?? 0, partial });
    }
  return result;
}

/** Both results in one (keys don't overlap: they're on different sides). */
export function mergeChances(a: Chances | null, b: Chances | null): Chances | null {
  if (!a || !b) return a ?? b;
  return { families: new Map([...a.families, ...b.families]), incomplete: a.incomplete || b.incomplete };
}

/** Share of each tier within its family (tier number -> 0 to 1), for the tooltip. */
export function tierShares(family: ModFamily): Map<number, number> {
  const total = family.tiers.reduce((sum, t) => sum + (t.weight ?? 0), 0);
  return new Map(family.tiers.filter((t) => t.weight !== undefined && total > 0).map((t) => [t.tier, t.weight! / total]));
}

/** A family's chance as shown: "≥" when some tiers have no known weight, "≈" when the weights are older than the last patch. */
export const chanceText = (c: FamilyChance | undefined, dated = false) =>
  c?.chance === undefined ? "?" : (c.partial ? "≥ " : dated ? "≈ " : "") + formatChance(c.chance);

export function formatChance(chance: number): string {
  const percent = chance * 100;
  if (percent >= 9.95) return `${Math.round(percent)} %`;
  if (percent >= 0.1) return `${percent.toFixed(1)} %`;
  return "< 0.1 %";
}
