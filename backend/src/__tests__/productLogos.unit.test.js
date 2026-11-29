import { describe, it, expect } from "vitest";
import { familyOf, displayCode, productLogoSvg, productSvgForType } from "../services/productLogos.js";

describe("familyOf", () => {
  it.each([
    [{ code: "AVE", name: "Alta Velocidad" }, "highSpeed"],
    [{ code: "AVANT", name: "Avant" }, "highSpeed"],
    [{ code: "EMD", name: "Euromed" }, "highSpeed"],
    [{ code: "MD", name: "Media Distancia" }, "midDistance"],
    [{ code: "R15", name: "Regional Exprés" }, "regionalExpress"],
    [{ code: "RT1", name: "Regional" }, "regional"],
    [{ code: "MA-C4A", name: "Cercanías Madrid C-4A" }, "commuter"],
    [{ code: "R2N", name: "R2 Nord" }, "rodalies"],
    [{ code: "CA-T1", name: "Trambahía T1" }, "tram"],
  ])("%o → %s", (type, family) => expect(familyOf(type)).toBe(family));
});

describe("productLogoSvg", () => {
  it("drops the network prefix from commuter codes", () => {
    expect(displayCode("MA-C4A")).toBe("C4A");
    expect(displayCode("C-1")).toBe("C-1");
  });
  it("shows the service name and the commuter network", () => {
    const svg = productLogoSvg({ code: "MA-C1", name: "Cercanías Madrid C-1" });
    expect(svg).toContain(">C1</text>");
    expect(svg).toContain(">Cercanías</text>");
    expect(svg).toContain(">Madrid</text>");
    expect(svg).toContain('viewBox="0 0 265 80"');
  });
  it("escapes XML", () => {
    expect(productLogoSvg({ code: "<X>", name: "" })).toContain("&lt;X&gt;");
  });
});

describe("productSvgForType", () => {
  it("uses the line badge for commuter and Rodalies types", () => {
    expect(productSvgForType({ code: "MA-C1", name: "Cercanías Madrid C-1" }, { network: "Cercanías Madrid", color: "#4FB0E5" })).toContain('rx="50" fill="#4FB0E5"');
    expect(productSvgForType({ code: "R4", name: "R4" }, { network: "Rodalies de Catalunya", color: "#F4A236" })).toContain('viewBox="0 0 100 100"');
  });
  it("keeps the family pill for other services", () => {
    expect(productSvgForType({ code: "AVE", name: "Alta Velocidad" })).toContain('viewBox="0 0 265 80"');
  });
});
