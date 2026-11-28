import { describe, it, expect } from "vitest";
import { computeBoardLayout } from "../boardLayout";

describe("computeBoardLayout", () => {
  it("16:9 shows 8 trains + header in 9 equal lines", () => {
    const l = computeBoardLayout(1920, 1080);
    expect(l.trainRows).toBe(8);
    expect(l.lineHeight).toBeCloseTo(100 / 9);
  });

  it("upper-row columns fill exactly 100% of the width", () => {
    for (const [w, h] of [[1920, 1080], [1280, 720], [1080, 1920], [2560, 1080]]) {
      const { col } = computeBoardLayout(w, h);
      const sum = col.time + col.station + col.margin + col.product + col.number + col.platform;
      expect(sum).toBeCloseTo(100, 6);
    }
  });

  it("header blocks align with columns (logo = time, clock on the right)", () => {
    const l = computeBoardLayout(1920, 1080);
    expect(l.header.logo).toBe(l.col.time);
    expect(l.header.logo + l.header.title + l.header.clock).toBeCloseTo(100, 6);
    // the platform column must fit inside the clock block so "Vía" sits over it
    expect(l.col.platform).toBeLessThan(l.header.clock);
  });

  it("reference 16:9 widths", () => {
    const { col } = computeBoardLayout(1920, 1080);
    expect(col.time).toBeCloseTo(11.17, 2);
    expect(col.platform).toBeCloseTo(10, 3);
    expect(col.product + col.number).toBeCloseTo(18.2, 1);
  });

  it("portrait screens get more rows", () => {
    expect(computeBoardLayout(1080, 1920).trainRows).toBeGreaterThan(7);
  });
});
