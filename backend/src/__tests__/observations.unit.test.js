import { describe, it, expect } from "vitest";
import { pickObservation, OBSERVATION_CHANCE } from "../services/observations.js";

/** rng determinista que devuelve la secuencia dada (y luego 0). */
const seq = (...values) => { let i = 0; return () => (i < values.length ? values[i++] : 0); };

describe("pickObservation", () => {
  it("most scheduled trains carry no observation", () => {
    let withObs = 0;
    for (let i = 0; i < 2000; i++) if (pickObservation({ status: "Scheduled" })) withObs++;
    const share = withObs / 2000;
    expect(share).toBeGreaterThan(OBSERVATION_CHANCE.Scheduled - 0.05);
    expect(share).toBeLessThan(OBSERVATION_CHANCE.Scheduled + 0.05);
  });

  it("never chains several phrases", () => {
    for (let i = 0; i < 500; i++) {
      const o = pickObservation({ status: "Delayed", stops: ["A", "B", "C"], destination: "D" });
      expect(o.includes(" · ")).toBe(false);
    }
  });

  it("fills route templates with the train's real stops", () => {
    const stops = ["Vila-seca", "Reus", "Alcover"];
    const seen = new Set();
    for (let i = 0; i < 3000; i++) {
      const o = pickObservation({ status: "Scheduled", stops, destination: "Lleida Pirineus" });
      if (/\{(a|b|stop|dest)\}/.test(o)) throw new Error(`plantilla sin rellenar: ${o}`);
      if (o.startsWith("Por obras, trayecto por carretera")) seen.add(o);
    }
    expect(seen.size).toBeGreaterThan(0);
    for (const o of seen) expect(o).toMatch(/entre (Vila-seca|Reus|Alcover) y (Reus|Alcover|Lleida Pirineus)/);
  });

  it("skips route templates when the train has no stops", () => {
    for (let i = 0; i < 1000; i++) {
      const o = pickObservation({ status: "Scheduled", stops: [], destination: "" });
      expect(/\{|\}/.test(o)).toBe(false);
    }
  });

  it("always gives a cancellation reason in every language when it shows one", () => {
    for (const language of ["es", "ca", "en", "fr", "eu", "gl"]) {
      const o = pickObservation({ language, status: "Cancelled", rng: seq(0, 0) });
      expect(o).toBeTruthy();
      expect(o).not.toBe("undefined");
    }
  });
});
