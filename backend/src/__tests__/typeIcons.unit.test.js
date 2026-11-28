import { describe, it, expect } from "vitest";
import { lineBadgeSvg } from "../services/typeIcons.js";

describe("lineBadgeSvg", () => {
  it("draws the code on the type colour", () => {
    const svg = lineBadgeSvg("R15", "#9A8A6E");
    expect(svg).toContain('fill="#9A8A6E"');
    expect(svg).toContain(">R15</text>");
  });
  it("widens for long codes", () => {
    const short = lineBadgeSvg("MD", "#000").match(/viewBox="0 0 (\d+)/)[1];
    const long = lineBadgeSvg("AM-C1", "#000").match(/viewBox="0 0 (\d+)/)[1];
    expect(Number(long)).toBeGreaterThan(Number(short));
  });
  it("falls back to a safe colour and escapes text", () => {
    const svg = lineBadgeSvg("<x>", "javascript:alert(1)");
    expect(svg).toContain('fill="#2E4DA7"');
    expect(svg).toContain("&lt;X&gt;");
  });
});
