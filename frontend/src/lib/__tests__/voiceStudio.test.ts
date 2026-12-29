import { describe, it, expect } from "vitest";
import { assignProfile, formatPronunciations, parsePronunciations } from "../voiceStudio";

describe("voice studio", () => {
  it("assigns a profile without touching other languages; valencian uses the catalan voice", () => {
    expect(assignProfile({ es: "x", fr: "piper:fr" }, { id: "clasica", voices: { es: "a", ca: "b" } })).toEqual({
      es: "piper:clasica.es", ca: "piper:clasica.ca", va: "piper:clasica.ca", fr: "piper:fr",
    });
  });
  it("reads and writes pronunciations, ignoring incomplete lines", () => {
    const table = parsePronunciations("AVE = a uve e\nsin signo\n = nada\nIryo=Irio");
    expect(table).toEqual({ AVE: "a uve e", Iryo: "Irio" });
    expect(formatPronunciations(table)).toBe("AVE = a uve e\nIryo = Irio");
  });
});
