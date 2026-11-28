import { describe, it, expect } from "vitest";
import { minutesSince, hasLeft } from "../services/autoDepart.js";

const at = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2026, 10, 28, h, m, 0, 0);
};
const train = (o) => ({ status: "Scheduled", scheduled_time: "21:30", expected_time: "21:30", ...o });

describe("minutesSince", () => {
  it("is positive after the time and negative before it", () => {
    expect(minutesSince("21:30", at("21:35"))).toBe(5);
    expect(minutesSince("21:30", at("21:20"))).toBe(-10);
  });
  it("wraps across midnight", () => {
    expect(minutesSince("23:55", at("00:05"))).toBe(10);
    expect(minutesSince("05:57", at("21:26"))).toBe(-511);
  });
});

describe("hasLeft", () => {
  it("keeps a train until its time has passed", () => {
    expect(hasLeft(train(), at("21:29"))).toBe(false);
    expect(hasLeft(train(), at("21:30"))).toBe(false);
    expect(hasLeft(train(), at("21:31"))).toBe(true);
  });

  it("uses the expected time for delayed trains", () => {
    const t = train({ status: "Delayed", scheduled_time: "21:17", expected_time: "21:33" });
    expect(hasLeft(t, at("21:26"))).toBe(false);
    expect(hasLeft(t, at("21:34"))).toBe(true);
  });

  it("uses the scheduled time for cancelled trains", () => {
    const t = train({ status: "Cancelled", scheduled_time: "21:30", expected_time: "21:50" });
    expect(hasLeft(t, at("21:31"))).toBe(true);
  });

  it("does not treat tomorrow's trains as departed", () => {
    // 11:56 de mañana visto a las 21:26 → no es "hace 9 h"
    expect(hasLeft(train({ scheduled_time: "11:56", expected_time: "11:56" }), at("21:26"))).toBe(false);
    expect(hasLeft(train({ scheduled_time: "05:57", expected_time: "05:57" }), at("21:26"))).toBe(false);
  });

  it("ignores trains already departed or arrived", () => {
    expect(hasLeft(train({ status: "Departed" }), at("21:40"))).toBe(false);
    expect(hasLeft(train({ status: "Arrived" }), at("21:40"))).toBe(false);
  });
});
