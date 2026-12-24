// Local statistical ballpark price estimator from live trade listings + poe.ninja rates.
// Pure math (trimmed interquartile range + median): instant, offline, zero AI calls.

import type { Listing } from "./trade-listing";
import { currencyName } from "./listing";
import type { PriceUnit } from "../prices";
import type { Picks, TradeRows } from "./trade";

export interface RateSnapshot {
  values: Record<string, number>;
  units: Partial<Record<PriceUnit, number>>;
}

export interface Ballpark {
  /** Formatted typical range, e.g. "8–12 Chaos" or "6 Divine". */
  range: string;
  /** Formatted median, e.g. "9.5 Chaos". */
  median: string;
  /** Number of priced listings used in the estimate. */
  count: number;
  /** True when fewer than 4 priced listings were available. */
  lowSample: boolean;
}

const CURRENCY_FULL_NAME: Record<string, string> = {
  divine: "Divine Orb",
  exalted: "Exalted Orb",
  chaos: "Chaos Orb",
  annul: "Orb of Annulment",
  regal: "Regal Orb",
  alch: "Orb of Alchemy",
  aug: "Orb of Augmentation",
  transmute: "Orb of Transmutation",
  vaal: "Vaal Orb",
  chance: "Orb of Chance",
  mirror: "Mirror of Kalandra",
  "greater-exalted": "Greater Exalted Orb",
  "perfect-exalted": "Perfect Exalted Orb",
  "greater-chaos": "Greater Chaos Orb",
  "perfect-chaos": "Perfect Chaos Orb",
};

/** Value of 1 unit of `currency` in the snapshot's primary currency, or undefined if unknown. */
function rateOf(currency: string, snapshot: RateSnapshot | null | undefined): number | undefined {
  if (!snapshot) return undefined;
  if (currency === "divine" || currency === "chaos" || currency === "exalted") {
    const u = snapshot.units[currency];
    if (u && u > 0) return u;
  }
  const full = CURRENCY_FULL_NAME[currency];
  const v = full ? snapshot.values[full] : undefined;
  return v && v > 0 ? v : undefined;
}

/** Linear-interpolated quantile on a sorted ascending array (p in [0, 1]). */
function quantile(sorted: number[], p: number): number {
  if (sorted.length === 1) return sorted[0]!;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

/** Clean display number: whole numbers at >= 10, at most 1 decimal below 10. */
export function fmtPrice(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0";
  if (n >= 10) return String(Math.round(n));
  const rounded = Math.round(n * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** Computes a trimmed median & P25–P75 ballpark from fetched trade listings. */
export function estimateBallpark(listings: Listing[], snapshot?: RateSnapshot | null): Ballpark | null {
  const priced = listings.filter((l) => l.amount !== undefined && l.amount > 0 && l.currency);
  if (!priced.length) return null;

  // Try converting all listings into the snapshot's common currency.
  const converted: number[] = [];
  for (const l of priced) {
    const r = rateOf(l.currency, snapshot);
    if (r !== undefined) converted.push(l.amount! * r);
  }

  let unitLabel: string;
  let values: number[];

  if (converted.length >= Math.max(2, Math.ceil(priced.length * 0.6)) && snapshot) {
    values = converted.sort((a, b) => a - b);
    const trimmed = values.length >= 5 ? values.slice(1, -1) : values;
    const medPrimary = quantile(trimmed, 0.5);
    const divRate = snapshot.units.divine;
    const chaosRate = snapshot.units.chaos;
    const exRate = snapshot.units.exalted;

    // Pick the cleanest display unit for the median value.
    let divisor = 1;
    if (divRate && divRate > 0 && medPrimary / divRate >= 0.85) {
      divisor = divRate;
      unitLabel = "Divine";
    } else if (chaosRate && chaosRate > 0 && medPrimary / chaosRate >= 1) {
      divisor = chaosRate;
      unitLabel = "Chaos";
    } else if (exRate && exRate > 0) {
      divisor = exRate;
      unitLabel = "Exalted";
    } else {
      divisor = divRate && divRate > 0 ? divRate : 1;
      unitLabel = divRate ? "Divine" : currencyName(priced[0]!.currency);
    }
    values = values.map((v) => v / divisor);
  } else {
    // Fallback when poe.ninja snapshot isn't loaded: use the most frequent currency in the listings.
    const counts = new Map<string, number>();
    for (const l of priced) counts.set(l.currency, (counts.get(l.currency) ?? 0) + 1);
    const main = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    values = priced.filter((l) => l.currency === main).map((l) => l.amount!).sort((a, b) => a - b);
    unitLabel = currencyName(main);
  }

  const trimmed = values.length >= 5 ? values.slice(1, -1) : values;
  const low = quantile(trimmed, 0.25);
  const med = quantile(trimmed, 0.5);
  const high = quantile(trimmed, 0.75);

  const lowStr = fmtPrice(low);
  const highStr = fmtPrice(high);
  const medStr = fmtPrice(med);

  return {
    range: lowStr === highStr ? `${medStr} ${unitLabel}` : `${lowStr}–${highStr} ${unitLabel}`,
    median: `${medStr} ${unitLabel}`,
    count: values.length,
    lowSample: values.length < 4,
  };
}

/**
 * Relaxes every ticked numeric minimum bound by `factor` (default 0.85 = -15%) and clears max
 * bounds so a strict search with few/no results finds comparable listings.
 */
export function relaxPicks(found: TradeRows, picks: Picks, factor = 0.85): Picks {
  const next: Picks = {};
  for (const r of found.rows) {
    const p = picks[r.key];
    if (!p) continue;
    if (!p.checked || r.flag || r.group === "socket") {
      next[r.key] = { ...p };
      continue;
    }
    if (p.min !== undefined && Number.isFinite(p.min)) {
      const relaxed = p.min > 0 ? p.min * factor : p.min / factor;
      const rounded = Math.abs(r.value) < 10 ? Math.floor(relaxed * 10) / 10 : Math.floor(relaxed);
      next[r.key] = { checked: true, min: p.min > 0 ? Math.max(1, rounded) : rounded };
    } else {
      next[r.key] = { checked: true };
    }
  }
  return next;
}
