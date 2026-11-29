import { describe, it, expect } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-sector-"));
process.env.DB_PATH = path.join(dir, "t.db");
const db = await import("../db.js");

describe("sector needs a platform", () => {
  it("drops the sector when there is no platform or it is BUS", () => {
    expect(db.sectorFor("", "C")).toBe("-");
    expect(db.sectorFor("-", "C")).toBe("-");
    expect(db.sectorFor("BUS", "A")).toBe("-");
    expect(db.sectorFor("3", "C")).toBe("C");
  });
  it("is enforced when creating and updating trains", () => {
    const t = db.createTrain({ number: "1", origin: "A", destination: "B", scheduled_time: "10:00", platform: "", sector: "C" });
    expect(t.sector).toBe("-");
    expect(db.updateTrain(t.id, { platform: "4", sector: "B" }).sector).toBe("B");
    expect(db.updateTrain(t.id, { platform: "" }).sector).toBe("-");
  });
});
