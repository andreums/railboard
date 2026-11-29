import { describe, it, expect, beforeAll } from "vitest";
import os from "os";
import fs from "fs";
import path from "path";
import AdmZip from "adm-zip";

// BD temporal antes de importar db.js
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rb-logo-import-"));
process.env.DB_PATH = path.join(dir, "t.db");
process.env.UPLOADS_DIR = path.join(dir, "uploads");

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const SVG_OK = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
const SVG_BAD = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';

let db, mod;
beforeAll(async () => {
  db = await import("../db.js");
  mod = await import("../services/logoImport.js");
  db.trainTypes.create({ code: "R15", name: "Regional Exprés", color: "#000" });
  db.operators.create({ name: "Renfe" });
});

const zipOf = (files) => {
  const z = new AdmZip();
  for (const [name, content] of Object.entries(files)) z.addFile(name, Buffer.isBuffer(content) ? content : Buffer.from(content));
  return z.toBuffer();
};

describe("isSafeSvg", () => {
  it("accepts plain SVG and rejects scripts, handlers and external refs", () => {
    expect(mod.isSafeSvg(SVG_OK)).toBe(true);
    expect(mod.isSafeSvg(SVG_BAD)).toBe(false);
    expect(mod.isSafeSvg('<svg onload="x()"></svg>')).toBe(false);
    expect(mod.isSafeSvg('<svg><image href="https://evil.test/x.png"/></svg>')).toBe(false);
    expect(mod.isSafeSvg('<svg><use href="#a"/></svg>')).toBe(true);
    expect(mod.isSafeSvg("<html></html>")).toBe(false);
  });
});

describe("importLogoPackage", () => {
  it("applies files by folder convention", async () => {
    const report = await mod.importLogoPackage(zipOf({ "types/R15.png": PNG, "lines/r15.svg": SVG_OK, "operators/Renfe.png": PNG }));
    expect(report.types).toEqual(["R15"]);
    expect(report.lines).toEqual(["R15"]);
    expect(report.operators).toEqual(["Renfe"]);
    const t = db.trainTypes.list().find((x) => x.code === "R15");
    expect(t.logo_url).toMatch(/^\/uploads\/import-types-r15-[0-9a-f]+\.png$/);
    expect(t.destination_icon_url).toMatch(/\.svg$/);
  });

  it("supports a manifest and reports unknown targets and unsafe files", async () => {
    const report = await mod.importLogoPackage(zipOf({
      "manifest.json": JSON.stringify({ types: { R15: { logo: "files/rex.png" }, NOPE: { logo: "files/rex.png" } } }),
      "files/rex.png": PNG,
      "lines/R15.svg": SVG_BAD,
    }));
    expect(report.types).toEqual(["R15"]);
    expect(report.skipped.map((s) => s.reason).join(" | ")).toMatch(/No existe el tipo "NOPE"/);
    expect(report.skipped.map((s) => s.reason).join(" | ")).toMatch(/SVG sin scripts/);
  });

  it("never uses zip paths for output (zip-slip)", async () => {
    const report = await mod.importLogoPackage(zipOf({ "types/../../evil.png": PNG }));
    expect(report.types).toEqual([]);
  });

  it("rejects non-zip input", async () => {
    await expect(mod.importLogoPackage(Buffer.from("hola"))).rejects.toThrow(/zip/);
  });
});

describe("exportLogoPackage", () => {
  it("exports current logos in the importer layout and round-trips", async () => {
    await mod.importLogoPackage(zipOf({ "types/R15.png": PNG, "lines/R15.svg": SVG_OK, "operators/Renfe.png": PNG }));
    const { buffer, counts } = mod.exportLogoPackage();
    expect(counts).toEqual({ types: 1, lines: 1, operators: 1 });
    const names = new AdmZip(buffer).getEntries().map((e) => e.entryName).sort();
    expect(names).toEqual(["LEEME.txt", "lines/R15.svg", "operators/Renfe.png", "types/R15.png"]);
    const report = await mod.importLogoPackage(buffer);
    expect(report.types).toEqual(["R15"]);
    expect(report.operators).toEqual(["Renfe"]);
    expect(report.skipped).toEqual([]);
  });
});
