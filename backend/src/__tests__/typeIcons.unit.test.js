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

import { cercaniasBadgeSvg, rodaliesBadgeSvg, badgeStyleOf, badgeSvgForType } from "../services/typeIcons.js";

describe("cercaniasBadgeSvg", () => {
  it("draws a line-coloured pill with an open C, a dash and the number", () => {
    const svg = cercaniasBadgeSvg("MA-C7", "#E5232C");
    expect(svg).toContain('rx="50" fill="#E5232C"');
    expect(svg).toContain("<path");
    expect(svg).toContain(">7</text>");
    expect(svg).toContain('aria-label="C-7"');
  });
  it("writes branch letters in lower case", () => {
    expect(cercaniasBadgeSvg("MA-C4A", "#0A2C8C")).toContain(">4a</text>");
  });
  it("falls back to plain text for non-numbered lines", () => {
    expect(cercaniasBadgeSvg("MA-CIVIS", "#E05A9E")).toContain(">CIVIS</text>");
  });
});

describe("rodaliesBadgeSvg", () => {
  it("draws the code on a square of the line colour", () => {
    const svg = rodaliesBadgeSvg("R1", "#4BA6E0");
    expect(svg).toContain('viewBox="0 0 100 100"');
    expect(svg).toContain('fill="#4BA6E0"');
    expect(svg).toContain(">R1</text>");
  });
  it("shows R2 Nord / R2 Sud as R2 with the branch below", () => {
    const n = rodaliesBadgeSvg("R2N", "#8BC53F");
    expect(n).toContain(">R2</text>");
    expect(n).toContain(">Nord</text>");
    expect(rodaliesBadgeSvg("R2S", "#005F2E")).toContain(">Sud</text>");
  });
});

describe("badgeStyleOf", () => {
  it.each([
    [{ code: "MA-C7", name: "Cercanías Madrid C-7" }, { network: "Cercanías Madrid" }, "cercanias"],
    [{ code: "C-1", name: "Cercanías València C-1" }, { network: "Cercanías València" }, "cercanias"],
    [{ code: "R1", name: "R1 Rodalies Barcelona" }, { network: "Rodalies de Catalunya" }, "rodalies"],
    [{ code: "R16", name: "Regional" }, { network: "Rodalies de Catalunya - Regionals" }, "rodalies"],
    [{ code: "RT1", name: "Regional" }, null, "rodalies"],
    [{ code: "CA-T1", name: "Trambahía T1" }, { network: "Cercanías Cádiz" }, "generic"],
    [{ code: "AVE", name: "Alta Velocidad" }, null, "generic"],
    [{ code: "ER02", name: "Media Distancia ER02" }, { network: "Cercanías / Media Distancia València" }, "generic"],
  ])("%o → %s", (type, route, style) => expect(badgeStyleOf(type, route)).toBe(style));

  it("uses the route colour over the type colour", () => {
    const svg = badgeSvgForType({ code: "MA-C8A", name: "Cercanías Madrid C-8a", color: "#8A4FA8" }, { network: "Cercanías Madrid", color: "#8C8C8C" });
    expect(svg).toContain('fill="#8C8C8C"');
  });
});
