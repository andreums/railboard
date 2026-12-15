import { describe, it, expect } from "vitest";
import { productLabel } from "../productNames";
import { commuterLine } from "../tts";

describe("nombre del producto en los paneles", () => {
  it("EMD y MD se rotulan enteros, como en la megafonía", () => {
    expect(productLabel("EMD", "Euromed")).toBe("Euromed");
    expect(productLabel("MD", "Media Distancia")).toBe("Media Distancia");
    expect(productLabel("AVE", "AVE")).toBe("AVE");
  });
  it("si no cabe, se deja la sigla", () => {
    expect(productLabel("MD", "Media Distancia", 8)).toBe("MD");
    expect(productLabel("EMD", "Euromed", 7)).toBe("Euromed");
    expect(productLabel("", "Regional")).toBe("Regional");
  });
  it("línea de Cercanías y Rodalies", () => {
    expect(commuterLine({ type_name: "Cercanías Madrid C-4A", type_code: "MA-C4A" })).toBe("C-4a");
    expect(commuterLine({ type_name: "R1 Rodalies Barcelona", type_code: "R1" })).toBe("R1");
  });
});
