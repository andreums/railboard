import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";

// BD y uploads temporales antes de importar db.js
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-type-logos-"));
process.env.DB_PATH = path.join(dir, "t.db");
process.env.UPLOADS_DIR = path.join(dir, "uploads");

let db, icons, products;
beforeAll(async () => {
  db = await import("../db.js");
  icons = await import("../services/typeIcons.js");
  products = await import("../services/productLogos.js");
  db.trainTypes.create({ code: "MA-C7", name: "Cercanías Madrid C-7", color: "#E5232C" });
});

const get = () => db.trainTypes.list().find((t) => t.code === "MA-C7");

describe("removed type logos", () => {
  it("generates missing logos", () => {
    icons.ensureTypeIcons();
    products.ensureProductLogos();
    expect(get().logo_url).toBe("/uploads/product-ma-c7.svg");
    expect(get().destination_icon_url).toBe("/uploads/line-ma-c7.svg");
  });

  it("does not regenerate a logo removed on purpose", () => {
    db.trainTypes.update(get().id, { logo_url: "", destination_icon_url: "" });
    icons.ensureTypeIcons();
    products.ensureProductLogos();
    expect(get().logo_url).toBe("");
    expect(get().destination_icon_url).toBe("");
  });

  it("restores the generated logo", () => {
    const url = icons.writeTypeIcon(get(), []);
    expect(url).toBe("/uploads/line-ma-c7.svg");
    expect(fs.existsSync(path.join(dir, "uploads", "line-ma-c7.svg"))).toBe(true);
  });
});
