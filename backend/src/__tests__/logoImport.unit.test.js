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
    expect(counts).toMatchObject({ types: 1, lines: 1, operators: 1 });
    const names = new AdmZip(buffer).getEntries().map((e) => e.entryName).sort();
    expect(names).toEqual(["LEEME.txt", "lines/R15.svg", "manifest.json", "operators/Renfe.png", "types/R15.png"]);
    const report = await mod.importLogoPackage(buffer);
    expect(report.types).toEqual(["R15"]);
    expect(report.operators).toEqual(["Renfe"]);
    expect(report.skipped).toEqual([]);
  });
});

describe("paquete con definiciones de tipos y operadores", () => {
  it("el export incluye en el manifest el nombre y el color de cada tipo y los operadores", () => {
    const { buffer } = mod.exportLogoPackage();
    const manifest = JSON.parse(new AdmZip(buffer).getEntry("manifest.json").getData().toString("utf8"));
    expect(manifest.format).toBe(1);
    expect(manifest.definitions.types).toContainEqual({ code: "R15", name: "Regional Exprés", color: "#000" });
    expect(manifest.definitions.operators).toContain("Renfe");
    expect(manifest.types.R15.logo).toBe("types/R15.png");
  });

  it("al importar crea los tipos y operadores que faltan y les pone el logo", async () => {
    const manifest = {
      definitions: {
        types: [{ code: "TGV", name: "Train à Grande Vitesse", color: "#1d4ed8" }],
        operators: ["SNCF"],
      },
      types: { TGV: { logo: "types/TGV.png" } },
      operators: { SNCF: "operators/SNCF.png" },
    };
    const report = await mod.importLogoPackage(zipOf({
      "manifest.json": JSON.stringify(manifest),
      "types/TGV.png": PNG,
      "operators/SNCF.png": PNG,
    }));
    expect(report.created).toMatchObject({ types: ["TGV"], operators: ["SNCF"] });
    expect(report.types).toContain("TGV");
    expect(report.operators).toContain("SNCF");
    const tgv = db.trainTypes.list().find((t) => t.code === "TGV");
    expect(tgv.name).toBe("Train à Grande Vitesse");
    expect(tgv.color).toBe("#1d4ed8");
    expect(tgv.logo_url).toMatch(/^\/uploads\//);
  });

  it("no cambia el nombre ni el color de lo que ya existe", async () => {
    const report = await mod.importLogoPackage(zipOf({
      "manifest.json": JSON.stringify({ definitions: { types: [{ code: "r15", name: "Otro nombre", color: "#fff" }], operators: ["renfe"] } }),
    }));
    expect(report.created).toMatchObject({ types: [], operators: [] });
    const r15 = db.trainTypes.list().find((t) => t.code === "R15");
    expect(r15.name).toBe("Regional Exprés");
    expect(r15.color).toBe("#000");
  });

  it("un color no válido usa el predeterminado y un código vacío se omite", async () => {
    const report = await mod.importLogoPackage(zipOf({
      "manifest.json": JSON.stringify({ definitions: { types: [{ code: "ICE", name: "ICE", color: "rojo;<script>" }, { code: "", name: "Sin código" }] } }),
    }));
    expect(report.created.types).toEqual(["ICE"]);
    expect(db.trainTypes.list().find((t) => t.code === "ICE").color).toBe("#7c1d2e");
    expect(report.skipped.some((x) => /Código o nombre no válido/.test(x.reason))).toBe(true);
  });
});

describe("estaciones, destinos e iconos", () => {
  it("se exportan y se importan; destinos e iconos se crean si faltan, estaciones solo si existen", async () => {
    db.stations.create({ name: "Tarragona", organization_id: null });
    const first = await mod.importLogoPackage(zipOf({
      "stations/Tarragona.png": PNG,
      "stations/Inventada.png": PNG,
      "places/Aeropuerto.svg": SVG_OK,
      "icons/Avión.svg": SVG_OK,
    }));
    expect(first.stations).toEqual(["Tarragona"]);
    expect(first.skipped.map((s) => s.reason).join(" | ")).toMatch(/No existe la estación "Inventada"/);
    expect(first.created.places).toEqual(["Aeropuerto"]);
    expect(first.created.icons).toEqual(["Avión"]);
    expect(db.stations.list().find((s) => s.name === "Tarragona").logo_url).toMatch(/^\/uploads\/import-stations-tarragona-/);

    // Exporta y vuelve a importar el mismo paquete: el manifest lleva las rutas y no crea duplicados.
    const { buffer, counts } = mod.exportLogoPackage();
    expect(counts).toMatchObject({ stations: 1, places: 1, icons: 1 });
    const manifest = JSON.parse(new AdmZip(buffer).getEntry("manifest.json").getData().toString("utf8"));
    expect(Object.keys(manifest.stations)).toEqual(["Tarragona"]);
    expect(Object.keys(manifest.places)).toEqual(["Aeropuerto"]);
    expect(Object.keys(manifest.icons)).toEqual(["Avión"]);
    const again = await mod.importLogoPackage(buffer);
    expect(again.created.places).toEqual([]);
    expect(again.created.icons).toEqual([]);
    expect(again.places).toEqual(["Aeropuerto"]);
    expect(db.places.list().filter((p) => p.name === "Aeropuerto")).toHaveLength(1);
  });
});
