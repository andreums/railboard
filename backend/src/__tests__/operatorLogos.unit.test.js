import { describe, it, expect } from "vitest";
import { operatorLogoSvg, colorForOperator } from "../services/operatorLogos.js";

describe("operatorLogoSvg", () => {
  it("renders the operator name on a 265:80 pill", () => {
    const svg = operatorLogoSvg("Renfe");
    expect(svg).toContain('viewBox="0 0 265 80"');
    expect(svg).toContain(">RENFE</text>");
  });
  it("escapes XML in names", () => {
    expect(operatorLogoSvg("A & B <x>")).toContain("A &amp; B &lt;X&gt;");
  });
  it("gives every operator a stable colour", () => {
    expect(colorForOperator("Renfe")).toBe("#7C1D2E");
    expect(colorForOperator("Operador Nuevo")).toBe(colorForOperator("Operador Nuevo"));
  });
});
