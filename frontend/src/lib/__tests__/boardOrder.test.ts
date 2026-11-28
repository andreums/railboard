import { describe, it, expect } from "vitest";
import { departureOrderKey, signedMinutesFrom } from "../boardOrder";

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(2026, 10, 28, h, m, 0, 0);
  return d;
};

describe("signedMinutesFrom", () => {
  it("wraps across midnight to the nearest occurrence", () => {
    expect(signedMinutesFrom("05:54", at("21:17"))).toBe(517);
    expect(signedMinutesFrom("21:10", at("21:17"))).toBe(-7);
    expect(signedMinutesFrom("00:10", at("23:50"))).toBe(20);
  });
});

describe("departureOrderKey", () => {
  const now = at("21:24");
  const sort = (list: [string, string][]) =>
    [...list].sort((a, b) => departureOrderKey(a[0], a[1], now) - departureOrderKey(b[0], b[1], now));

  it("keeps a delayed, not-yet-departed train at the top", () => {
    const sorted = sort([
      ["21:59", "21:59"],
      ["05:57", "05:57"],
      ["21:17", "21:33"], // retrasado: programado 21:17, estima 21:33
      ["21:29", "21:29"],
    ]);
    expect(sorted.map((x) => x[0])).toEqual(["21:17", "21:29", "21:59", "05:57"]);
  });

  it("sends trains that already left to the next day", () => {
    const sorted = sort([["21:10", "21:10"], ["21:30", "21:30"]]);
    expect(sorted.map((x) => x[0])).toEqual(["21:30", "21:10"]);
  });

  it("orders next-morning trains after tonight's", () => {
    const sorted = sort([["06:00", "06:00"], ["23:15", "23:15"], ["11:56", "11:56"]]);
    expect(sorted.map((x) => x[0])).toEqual(["23:15", "06:00", "11:56"]);
  });
});
