import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-import-stations-"));
process.env.DB_PATH = path.join(dir, "t.db");

let db, mod;
beforeAll(async () => {
  db = await import("../db.js");
  mod = await import("../scripts/import-stations.js");
  db.stations.create({ name: "Barcelona-Sants", short: "Sants" });
});

const sample = [
  { code: "71801", name: "Barcelona-Sants", lat: 41.38, lon: 2.14 },
  { code: "60000", name: "Madrid-Puerta de Atocha-Almudena Grandes", lat: 40.41, lon: -3.69 },
];

describe("importStations", () => {
  it("creates missing stations and enriches existing ones", () => {
    expect(mod.importStations(sample)).toEqual({ created: 1, updated: 1, total: 2 });
    const sants = db.stations.list().find((s) => s.name === "Barcelona-Sants");
    expect(sants.code).toBe("71801");
    expect(sants.lat).toBeCloseTo(41.38);
    expect(sants.short).toBe("Sants");
  });
  it("is idempotent", () => {
    const before = db.stations.list().length;
    expect(mod.importStations(sample)).toEqual({ created: 0, updated: 2, total: 2 });
    expect(db.stations.list()).toHaveLength(before);
  });
});
