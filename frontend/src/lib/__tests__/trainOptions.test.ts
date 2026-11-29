import { describe, it, expect } from "vitest";
import { buildPlatformOptions, isBusPlatform, platformLabel } from "../trainOptions";

describe("bus platform", () => {
  it("always offers BUS as a platform", () => {
    expect(buildPlatformOptions({ platformMin: "1", platformMax: "3" } as never)).toEqual(["1", "2", "3", "BUS"]);
    expect(buildPlatformOptions(null, [])).toEqual(["BUS"]);
  });
  it("does not duplicate BUS", () => {
    expect(buildPlatformOptions(null, ["1", "bus"])).toEqual(["1", "bus"]);
  });
  it("recognises and labels it", () => {
    expect(isBusPlatform(" bus ")).toBe(true);
    expect(isBusPlatform("4")).toBe(false);
    expect(platformLabel("BUS")).toBe("BUS (por carretera)");
    expect(platformLabel("4")).toBe("Vía 4");
    expect(platformLabel("")).toBe("— Sin vía —");
  });
});
