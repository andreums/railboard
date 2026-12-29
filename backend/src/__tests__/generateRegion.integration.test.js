import { describe, it, expect, beforeAll, afterAll } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";

const H = { Authorization: `Basic ${Buffer.from("admin:railboard").toString("base64")}`, "X-Organization-Id": "1", "X-Requested-With": "railboard" };
let request, regions, db;

beforeAll(async () => {
  process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "rb-genreg-")), "t.db");
  const express = (await import("express")).default;
  const routes = (await import("../routes.js")).default;
  const { runMigrations } = await import("../migrations.js");
  db = await import("../db.js");
  const { ensureBootstrapAdmin } = await import("../services/users.js");
  runMigrations(db.db);
  ensureBootstrapAdmin();
  regions = await import("../services/regions.js");
  const app = express();
  app.use(express.json());
  app.use("/api", routes);
  request = (await import("supertest")).default(app);
});
afterAll(() => { delete process.env.DB_PATH; });

const generate = (body = {}) => request.post("/api/generate-random-train").set(H).send(body);
const clear = () => request.delete("/api/trains").set(H).set("X-Confirm", "yes");
const touches = (t, region) =>
  regions.routeStationRegions({ stations: [t.origin, ...(t.stops || []), t.destination] }).includes(region);

// Generan muchos trenes: en las máquinas de integración continua pasan de los 5 s por defecto.
describe("generar trenes de una región", { timeout: 30_000 }, () => {
  it("/regions lista primero las comunidades autónomas", async () => {
    const res = await request.get("/api/regions");
    expect(res.status).toBe(200);
    expect(res.body.slice(0, 3)).toEqual(expect.arrayContaining(["Andalucía"]));
    expect(res.body).toContain("Comunitat Valenciana");
    expect(res.body).toContain("Larga Distancia"); // las redes antiguas siguen disponibles
  });

  it("todos los trenes pasan por la región pedida y mezclan productos y destinos", async () => {
    await clear();
    const trains = [];
    for (let i = 0; i < 40; i++) {
      const res = await generate({ region: "Galicia" });
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      trains.push(res.body);
    }
    for (const t of trains) expect(touches(t, "Galicia"), `${t.origin} → ${t.destination}`).toBe(true);
    expect(new Set(trains.map((t) => t.destination)).size).toBeGreaterThan(8);
    expect(new Set(trains.map((t) => t.train_type_id)).size).toBeGreaterThan(2);
  });

  it("una región que ninguna ruta toca no inventa trenes", async () => {
    const res = await generate({ region: "Región inexistente" });
    expect(res.status).toBe(400);
  });

  it("los trenes históricos salen, pero poco, salvo que se pida esa región", async () => {
    const historic = new Set(db.operators.list().filter((o) => /hist[oó]ric/i.test(o.name)).map((o) => o.id));
    const share = async (body) => {
      let n = 0;
      for (let round = 0; round < 8; round++) {
        await clear();
        for (let i = 0; i < 10; i++) {
          const res = await generate(body);
          expect(res.status, `${res.status} ${res.text} headers=${JSON.stringify(res.headers)} body=${JSON.stringify(body)}`).toBe(201);
          if (historic.has(res.body.operator_id)) n++;
        }
      }
      return n / 80;
    };
    expect(await share({})).toBeLessThan(0.15);
    expect(await share({ region: "Históricos Renfe" })).toBeGreaterThan(0.8);
  });

  it("dos tandas seguidas comparten pocos números de tren", async () => {
    const batch = async () => {
      await clear();
      const out = [];
      for (let i = 0; i < 15; i++) out.push((await generate({ region: "Comunitat Valenciana" })).body.number);
      return out;
    };
    const a = await batch();
    const b = await batch();
    expect(new Set(a).size).toBe(15);
    expect(b.filter((n) => a.includes(n)).length / 15).toBeLessThan(0.4);
  });
});
