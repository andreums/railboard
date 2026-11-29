import { describe, it, expect } from "vitest";
import { activeNotices, noticeKey, noticeText } from "../notices";

describe("notices", () => {
  const cfg = { notice_es: "  Los trenes a Puertollano salen de Atocha Cercanías ", notice_en: "Trains to Puertollano depart from Atocha Cercanías", notice_ca: "" };

  it("builds the config key per language", () => {
    expect(noticeKey("eu")).toBe("notice_eu");
  });

  it("trims the text and returns empty when missing", () => {
    expect(noticeText(cfg, "es")).toBe("Los trenes a Puertollano salen de Atocha Cercanías");
    expect(noticeText(cfg, "ca")).toBe("");
    expect(noticeText(null, "es")).toBe("");
  });

  it("lists non-empty notices, display languages first", () => {
    expect(activeNotices(cfg, ["en", "es"]).map((n) => n.lang)).toEqual(["en", "es"]);
    expect(activeNotices(cfg, ["ca"]).map((n) => n.lang)).toEqual(["es", "en"]);
    expect(activeNotices({}, ["es"])).toEqual([]);
  });
});
