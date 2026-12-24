import { describe, expect, it } from "vitest";
import { estimateBallpark, relaxPicks, type RateSnapshot } from "./ballpark";
import type { Listing } from "./trade-listing";
import type { Picks, TradeRows } from "./trade";

const listing = (amount: number, currency: string): Listing => ({
  id: `${amount}-${currency}`,
  amount,
  currency,
  seller: "Seller",
  account: "Seller#1",
  indexed: "2026-12-23T00:00:00Z",
});

const snapshot: RateSnapshot = {
  values: { "Divine Orb": 1, "Chaos Orb": 0.05, "Exalted Orb": 0.01 },
  units: { divine: 1, chaos: 0.05, exalted: 0.01 },
};

describe("estimateBallpark", () => {
  it("returns trimmed IQR and median in Chaos for typical mid-tier listings", () => {
    const listings = [2, 5, 8, 8, 9, 10, 11, 12, 13, 14].map((n) => listing(n, "chaos"));
    const est = estimateBallpark(listings, snapshot)!;
    expect(est.count).toBe(10);
    expect(est.lowSample).toBe(false);
    expect(est.range).toBe("8–12 Chaos");
    expect(est.median).toBe("9.5 Chaos");
  });

  it("ignores extreme low and high outliers when 5+ listings exist", () => {
    // 1 exalt price-fixer + 300 divine meme listing around 4-8 div market
    const listings = [
      listing(1, "exalted"),
      listing(4, "divine"),
      listing(5, "divine"),
      listing(6, "divine"),
      listing(8, "divine"),
      listing(300, "divine"),
    ];
    const est = estimateBallpark(listings, snapshot)!;
    expect(est.range).toBe("4.8–6.5 Divine");
    expect(est.median).toBe("5.5 Divine");
  });

  it("flags low sample size when fewer than 4 listings exist", () => {
    const est = estimateBallpark([listing(4, "divine"), listing(8, "divine")], snapshot)!;
    expect(est.lowSample).toBe(true);
    expect(est.median).toBe("6 Divine");
  });

  it("falls back to most common currency when poe.ninja snapshot is missing", () => {
    const est = estimateBallpark([listing(5, "exalted"), listing(7, "exalted"), listing(9, "exalted")], null)!;
    expect(est.range).toBe("6–8 Exalted");
    expect(est.median).toBe("7 Exalted");
  });

  it("returns null for empty or unpriced listings", () => {
    expect(estimateBallpark([], snapshot)).toBeNull();
  });
});

describe("relaxPicks", () => {
  it("lowers ticked numeric min bounds by 15% and clears max while leaving unticked and socket rows alone", () => {
    const found = {
      rows: [
        { key: "dps", group: "weapon", label: "Total DPS", target: { kind: "equipment", id: "dps" }, value: 500 },
        { key: "s", group: "socket", label: "Sockets", target: { kind: "equipment", id: "rune_sockets" }, value: 2 },
        { key: "unticked", group: "suffix", label: "Life", target: { kind: "stat", id: "explicit.stat_1" }, value: 100 },
      ],
    } as unknown as TradeRows;
    const picks: Picks = {
      dps: { checked: true, min: 500, max: 600 },
      s: { checked: true, min: 2 },
      unticked: { checked: false, min: 100 },
    };
    const relaxed = relaxPicks(found, picks);
    expect(relaxed.dps).toEqual({ checked: true, min: 425 });
    expect(relaxed.s).toEqual({ checked: true, min: 2 });
    expect(relaxed.unticked).toEqual({ checked: false, min: 100 });
  });
});
