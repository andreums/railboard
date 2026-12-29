import { describe, expect, it } from "vitest";
import { isSafeSvg } from "../services/logoImport.js";

describe("isSafeSvg", () => {
  it("acepta comentarios antes de <svg>, también con guiones dentro", () => {
    expect(isSafeSvg('<?xml version="1.0"?>\n<!-- logo - v2 -- final -->\n<!-- otro -->\n<svg></svg>')).toBe(true);
  });
  it("rechaza enseguida una cabecera preparada para atascar la expresión regular", () => {
    const start = Date.now();
    expect(isSafeSvg("<!---->".repeat(5000) + "x")).toBe(false);
    expect(Date.now() - start).toBeLessThan(500);
  });
});
