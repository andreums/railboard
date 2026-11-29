import { describe, it, expect } from "vitest";
import { pickScheduledOffset } from "../services/scheduleOffsets.js";

// Generador pseudoaleatorio reproducible
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

describe("pickScheduledOffset", () => {
  it("follows the line headway when it fits", () => {
    const m = pickScheduledOffset({ sameLine: [10], headwayMin: 20, rand: seeded(3) });
    expect(m).toBeGreaterThanOrEqual(27);
    expect(m).toBeLessThanOrEqual(33);
  });

  it("never piles long-headway trains on the same minute", () => {
    const rand = seeded(7);
    const all = [];
    const byLine = { MD: [], EMD: [], AVE: [] };
    for (let i = 0; i < 18; i++) {
      const line = ["MD", "EMD", "AVE"][i % 3];
      const m = pickScheduledOffset({ sameLine: byLine[line], others: all, headwayMin: 240, rand });
      byLine[line].push(m);
      all.push(m);
    }
    expect(new Set(all).size).toBe(all.length);
    // cada línea respeta su separación (60 % de la frecuencia)
    for (const offsets of Object.values(byLine)) {
      const sorted = [...offsets].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) expect(sorted[i] - sorted[i - 1]).toBeGreaterThanOrEqual(144);
    }
  });

  it("keeps a minimum gap with other trains", () => {
    const others = Array.from({ length: 40 }, (_, i) => 3 + i * 4);
    const m = pickScheduledOffset({ others, headwayMin: 60, rand: seeded(11) });
    expect(others.every((o) => Math.abs(o - m) >= 2)).toBe(true);
  });
});
