// The Currency tab under a screen read (Alt + B): what each stack is worth, written in its own cell.
// The tab's cells carry no name to read, only a count: the slot says which currency it is.
import { formatPrice, PRICE_UNITS } from "../prices";
import type { PlacedSlot } from "./reader";
import type { Quote } from "./history";

/** What wealth.rs says of the image it kept: its size, the game window's, and its place on screen. */
export interface Stash { width: number; height: number; x: number; y: number; game: { width: number; height: number } }

export interface CellLabel { x: number; y: number; height: number; text: string; muted: boolean; best?: boolean; /** The cell's width: the price goes at its bottom. */ cell?: number }

/** An amount in one unit, a cell being narrow: divines from 1 up when chosen, else the first unit chosen. */
export function shortPrice(value: number, units: string[], rates: Quote["units"]): string {
  const known = PRICE_UNITS.filter((u) => units.includes(u.id) && rates[u.id]! > 0);
  const unit = known.find((u) => u.id === "divine" && value >= rates.divine!) ?? known[0];
  return unit && value > 0 ? `${formatPrice(value / rates[unit.id]!)} ${unit.short}` : "";
}

export interface TabLabels {
  labels: CellLabel[];
  /** The stacks read and priced, in the league's primary currency. */
  total: number;
  unreadable: number;
  unpriced: number;
}

/**
 * One label for each stack: its price, "?" when its count can't be read, "–" when poe.ninja has no
 * price. Nothing on an empty slot.
 */
export function stashLabels(rows: PlacedSlot[], stash: Stash, quote: Pick<Quote, "values" | "units">, units: string[], best: boolean): TabLabels {
  const out: TabLabels = { labels: [], total: 0, unreadable: 0, unpriced: 0 };
  const values: (number | undefined)[] = [];
  for (const { name, count, x, y, size } of rows) {
    if (count.kind === "exact" && count.value === 0) continue;
    const each = name ? quote.values[name] : undefined;
    const amount = count.kind === "exact" ? count.value : count.kind === "approximate" ? count.lower : 0;
    const value = each && each > 0 && amount ? each * amount : undefined;
    const price = value && shortPrice(value, units, quote.units);
    if (count.kind === "unknown") out.unreadable++;
    else if (!price) out.unpriced++;
    if (price) out.total += value!;
    values.push(price ? value : undefined);
    // "21.6K" is only the start of the count: at least this price.
    const text = price ? `${price}${count.kind === "approximate" ? "+" : ""}` : count.kind === "unknown" ? "?" : "–";
    // Inside the frame: the cells nearly touch.
    const frame = Math.round(size * 0.08);
    out.labels.push({ x: stash.x + x + frame, y: stash.y + y + frame, height: size - 2 * frame, cell: size - 2 * frame, text, muted: !price });
  }
  const priced = values.filter((v) => v !== undefined);
  if (best && priced.length > 1) {
    const highest = Math.max(...priced);
    out.labels.forEach((label, i) => (label.best = values[i] === highest));
  }
  return out;
}
