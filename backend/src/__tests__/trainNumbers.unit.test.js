import { describe, it, expect } from "vitest";
import { nextTrainNumber, seriesStep } from "../services/trainNumbers.js";

describe("seriesStep", () => {
  it("uses the common step of the reference numbers", () => {
    expect(seriesStep(["18021", "18031", "18041"])).toBe(10);
    expect(seriesStep(["14101", "14103", "14105"])).toBe(2);
  });
  it("keeps parity when there is no usable step", () => {
    expect(seriesStep(["18121"])).toBe(2);
    expect(seriesStep(["100", "101"])).toBe(2);
  });
});

describe("nextTrainNumber", () => {
  it("prefers reference numbers that are still free", () => {
    expect(nextTrainNumber(["18121", "18123"], new Set(["18121"]))).toBe("18123");
  });

  it("continues the series once the references are used up", () => {
    const used = new Set(["18021", "18031", "18041"]);
    const n = nextTrainNumber(["18021", "18031", "18041"], used, () => 0.99);
    expect(used.has(n)).toBe(false);
    expect(Number(n) % 10).toBe(1); // mismo paso de 10
  });

  it("never repeats across many generations", () => {
    const refs = ["18121", "18123"];
    const used = new Set();
    for (let i = 0; i < 200; i++) used.add(nextTrainNumber(refs, used));
    expect(used.size).toBe(200);
    // todos impares, como las referencias (paridad = sentido)
    expect([...used].every((n) => Number(n) % 2 === 1)).toBe(true);
  });

  it("keeps the width of the reference numbers", () => {
    const n = nextTrainNumber(["00451"], new Set(["00451"]));
    expect(n).toHaveLength(5);
    expect(n).toBe("00453");
  });

  it("works without reference numbers", () => {
    const n = nextTrainNumber([], new Set());
    expect(n).toMatch(/^\d{5}$/);
  });
});
